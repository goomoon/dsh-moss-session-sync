/**
 * Sync engine: the one-cycle orchestration over the persistence and workspace
 * services, the repo filesystem, and git. Every cycle follows the same order —
 * fetch and reset to the remote state, read the repo selection (`sync.json`),
 * mirror it into this machine's own selection, import the selected artifacts
 * for workspaces this machine can match, export this machine's selected
 * sessions, publish the selection, sweep what it retired, then commit and
 * push. Per-session failures are contained and reported; only git failures
 * reject the cycle.
 *
 * Selection policy: **a session synchronizes because the user selected it in
 * the session row's "..." menu.** The selection is the plugin's own state — no
 * harness pin set is read or written — and `sync.json` carries it across
 * machines as a whole snapshot. Both directions run through that one gate: a
 * session the snapshot lists is exported by the machine that holds it and
 * imported by every machine that can place it.
 *
 * Placement policy: **a repo workspace is matched to a local one by name.**
 * Each `workspaces/<key>/manifest.json` records a stable key and the
 * workspace's display name; a machine resolves that name against its own
 * workspace titles and stamps the matched workspace's directory into the
 * imported session header, which is the only way the harness will attach a
 * session to a workspace (it validates the stored header `cwd` against the
 * workspace path, and neither is rewritable afterwards). Exactly one match
 * imports; zero matches (including a rename on either side — renames are not
 * adapted to) and several matches both defer the workspace's sessions to the
 * pending list, where they wait for the user to create a matching local
 * workspace. Nothing is ever imported without a placement.
 *
 * Selection convergence: `sync.json` is a whole-set snapshot because a union
 * could never express closing sync. Two rules make the snapshot convergent
 * without any oscillation:
 *
 * - **A local edit publishes; otherwise this machine adopts.** Each machine
 *   keeps a sync anchor (the selection it actually applied last cycle plus the
 *   ids it owns, under the harness home). When the local selection differs
 *   from that anchor the user edited it here, so this machine publishes its own
 *   set; when the local set still equals the anchor the repo changed
 *   elsewhere, so this machine adopts the repo's set. The publish keeps every
 *   id the repo holds that this machine never tracked — another machine's
 *   selection for a workspace this one does not have must not fall to a local
 *   edit — while the ids it did own and just dropped are exactly what leaves
 *   the repo. The anchor records what was applied and only after the push: a
 *   selection the remote never accepted is not held state, so the next cycle
 *   republishes it instead of reading its absence as a local removal.
 * - **Before its first completed cycle a machine only adopts.** An empty local
 *   selection on a fresh machine is not a deliberate "close everything", so it
 *   publishes nothing and sweeps nothing: the repo's selection stays
 *   authoritative until this machine has actually seen it. A selection such a
 *   machine already holds is the exception — it is a real local edit made
 *   before the plugin ever ran, so it publishes.
 *
 * Conflict policy: session logs are append-only event streams, so two
 * machines that both extended one session can diverge. When one log is a
 * prefix of the other the longer log wins (the append-only contract makes
 * the shared prefix authoritative); a true divergence preserves the remote
 * tail as a conflict copy and continues — no data is silently dropped.
 * A divergent export never overwrites the repo artifact: alternating
 * overwrites would destroy the repo's one stable log each cycle, so the
 * repo keeps the artifact it already holds and the divergent local tail
 * travels only into the conflict copy.
 *
 * Open-turn policy: a log that ends mid-turn (no closing `turn/end`) is
 * either live on its owning machine right now, or crashed and awaiting the
 * harness's interrupted-turn repair the next time it is loaded. Neither is a
 * safe artifact to publish or to consume: an exported mid-turn snapshot is a
 * truncated copy that a remote machine imports, loads, and has the harness
 * REPAIR (synthetic `step/end` + `turn/end {interrupted}` closers) —
 * permanently diverging its local log from the real continuation the owning
 * machine keeps writing. Exports therefore skip mid-turn logs (the closed
 * log ships on a later cycle), and imports skip mid-turn artifacts (they
 * are stale snapshots from an older plugin; the owning machine replaces them
 * with its closed log).
 *
 * Archive policy: harness archiving is a machine-local hide-only operation,
 * exactly like the harness default. The sync engine neither reads nor writes
 * `archived.json`; old archive files in the repo are left untouched and do
 * not affect selection, import, export, or cleanup.
 *
 * Record policy: every real transfer appends one record to the session's
 * `records.json` — which machine, when, which direction, how many events, how
 * it ended — so the dialog the row menu opens can show a per-session history
 * that includes other machines' transfers. Records are merged by
 * `(host, at, direction)` and capped, so re-reading a file never duplicates
 * them and the file stays a convergent CRDT like the archive list.
 *
 * Projection policy: session list rows render projection values (title,
 * subagent grouping, …) from the harness projection cache, which folds only
 * on live events and cold reads — the import path triggers neither. Every
 * import (create and extend) therefore pre-warms the cache for that session.
 * Warm-up is fail-soft: a lost warm-up costs a fallback title, never data.
 * @module dsh-moss-session-sync/engine
 */
import { SessionId } from '@deepseek-ai/dsh-session';
import type { SessionEvent, SessionHeader } from '@deepseek-ai/dsh-session';
import type { LocalSelection, PortableSession, SessionDeletionEntry, SyncState } from './format.ts';
import type { SessionSyncSettings } from './settings.ts';
import type { AttachmentDecisions, ImageRef } from './attachments.ts';
/** Persistence service surface the engine drives. */
export interface SyncPersistence {
    /** Inspect one complete logical session, or `undefined` when absent. */
    inspect(id: SessionId): Promise<PortableSession | undefined>;
    /** Create and durably materialize one complete logical session. */
    create(session: PortableSession): Promise<void>;
    /** Durably append one contiguous event batch. */
    append(id: SessionId, events: readonly SessionEvent[]): Promise<void>;
    /** List every materialized session header. */
    list(): Promise<SessionHeader[]>;
    /** Replace one stored session's whole log (used by conflict resolution). */
    replace?(session: PortableSession): Promise<void>;
    /** Delete one stored session when it is safe to do so. */
    deleteSession?(id: SessionId): Promise<'deleted' | 'busy' | 'absent'>;
}
/** Workspace entity surface the engine attaches imported sessions to. */
export interface SyncWorkspace {
    /** Stable local workspace id (the key-assignment table's join key). */
    readonly id: string;
    /** Display title — the name a repo manifest is matched against. */
    readonly title: string;
    /** Canonical directory path (stamped into an imported session's header). */
    readonly path: string;
    /** Account one session in this workspace's durable order. */
    attachSession(id: SessionId): Promise<void>;
}
/** Workspace registry surface the engine matches repo workspaces against. */
export interface SyncWorkspaceRegistry {
    /** Every locally registered workspace. */
    list(): SyncWorkspace[];
    /** Resolve an existing workspace by canonical path without creating one. */
    resolveByPath(path: string): Promise<SyncWorkspace | undefined>;
    /** Legacy archive surface; the sync engine no longer reads or writes it. */
    archivedSessionIds?(): readonly SessionId[];
    /** Legacy archive surface; the sync engine no longer reads or writes it. */
    archiveSession?(id: SessionId): Promise<void>;
}
/**
 * Projection-cache surface the engine pre-warms. Session list rows render
 * projection values (title, subagent grouping, …) from the harness
 * projection cache — a cold session's row reads the cache table only, never
 * the log. Imported sessions bypass the live session store, so nothing
 * folds their projections and no cache row exists until the session is
 * opened (cold read) — the list would show the fallback title. Pre-warming
 * after import folds the stored log into the cache so list rows carry the
 * values immediately.
 */
export interface SyncProjectionCache {
    /** Fold one persisted session's projections from its stored log and write the cache back. */
    warm(id: SessionId): Promise<void>;
}
/** Repo worktree and machine-local filesystem surface. Repo paths use `/` separators. */
export interface SyncFilesystem {
    /** Hostname of this machine (names conflict copies, records, and publications). */
    hostname: string;
    /** Read a repo-relative file's text; `undefined` when absent. */
    readRepoFile(rel: string): Promise<string | undefined>;
    /** Write a repo-relative file's text, creating parent directories. */
    writeRepoFile(rel: string, content: string): Promise<void>;
    /** Delete a repo-relative file; resolves whether a file was actually removed. */
    deleteRepoFile(rel: string): Promise<boolean>;
    /** Delete a repo-relative directory; resolves whether a directory was actually removed. */
    deleteRepoDir(rel: string): Promise<boolean>;
    /** List directory names inside a repo-relative directory; empty when absent. */
    listDirs(rel: string): Promise<string[]>;
    /** List file names inside a repo-relative directory; empty when absent. */
    listFiles(rel: string): Promise<string[]>;
    /** Read a repo-relative binary file; `undefined` when absent. */
    readRepoBytes?(rel: string): Promise<Uint8Array | undefined>;
    /** Write a repo-relative binary file, creating parent directories. */
    writeRepoBytes?(rel: string, content: Uint8Array): Promise<void>;
    /** Read this machine's stored attachment object; `undefined` when absent. */
    readLocalAttachment?(id: string): Promise<Uint8Array | undefined>;
    /** Write this machine's stored attachment object. */
    writeLocalAttachment?(id: string, content: Uint8Array): Promise<void>;
    /** Read this machine's sync anchor; `undefined` before its first cycle. */
    readState(): Promise<SyncState | undefined>;
    /** Persist this machine's sync anchor (written after a successful push). */
    writeState(state: SyncState): Promise<void>;
    /** Read this machine's selection mirror; `undefined` before the plugin ever ran. */
    readLocalSelection(): Promise<LocalSelection | undefined>;
    /** Persist this machine's selection mirror (the user's own selection). */
    writeLocalSelection(selection: LocalSelection): Promise<void>;
    /** Read this machine's unserialized deletion tombstones. */
    readPendingDeletions?(): Promise<SessionDeletionEntry[]>;
    /** Persist this machine's unserialized deletion tombstones. */
    writePendingDeletions?(entries: readonly SessionDeletionEntry[]): Promise<void>;
    /** Delete this machine's attachment object; missing objects are a no-op. */
    deleteLocalAttachment?(id: string): Promise<void>;
}
/** Git surface of one cycle: ensure → fetch → reset → add → commit → push. */
export interface SyncGit {
    /** Clone or initialize the worktree. */
    ensure(): Promise<void>;
    /** Fetch the remote branch (empty remote is a no-op). */
    fetch(): Promise<void>;
    /** Reset the worktree to the fetched remote state. */
    resetHard(): Promise<void>;
    /** Stage every worktree change. */
    addAll(): Promise<void>;
    /** Commit staged changes (nothing staged is a no-op). */
    commit(message: string): Promise<void>;
    /** Push the branch, creating it upstream on the first push. */
    push(): Promise<void>;
}
/** Everything one cycle needs. */
export interface SyncEngineDeps {
    /** Resolved plugin settings. */
    settings: SessionSyncSettings;
    /** Session persistence service. */
    persistence: SyncPersistence;
    /** Workspace registry; without it nothing can be placed or exported. */
    workspaces?: SyncWorkspaceRegistry;
    /** Projection cache; imports warm it when present (fail-soft either way). */
    projectionCache?: SyncProjectionCache;
    /** Repo worktree and machine-local filesystem. */
    fs: SyncFilesystem;
    /** Git command surface. */
    git: SyncGit;
    /** Warning sink for contained failures. */
    logger: {
        warn(message: string): void;
    };
    /** Clock, for selection timestamps and records; defaults to the system clock. */
    now?: () => Date;
    /** Whether a session currently has a running agent on this machine. */
    isSessionRunning?: (id: SessionId) => boolean;
}
/** One repo workspace whose sessions this machine could not place. */
export interface PendingWorkspace {
    /** Stable repo key of the workspace. */
    key: string;
    /** Workspace display name no local workspace matched. */
    name: string;
    /** Selected session ids waiting under that workspace. */
    sessionIds: string[];
    /** Local workspaces carrying that title; 0 means none, more than 1 is ambiguous. */
    matches: number;
}
/** Outcome counters of one completed cycle. */
/** Outcome the export pass reached for one session this cycle. */
export type SyncRunResultState = 'synced' | 'unclosed' | 'error' | 'conflict' | 'awaiting-images';
export interface SyncRunResult {
    /** Sessions imported (created or extended) this cycle. */
    imported: number;
    /**
     * Sessions whose log gained foreign events this cycle — the machine-switch
     * boundary. The service arms a one-shot switch notice for each (subagent
     * sessions excluded): the first user chat after this import tells the model
     * that history came from another machine and the local working directory is
     * authoritative.
     */
    importedIds: string[];
    /** Sessions whose repo artifact was updated from local state. */
    pushed: number;
    /** Permanent tombstones known after merging the repo and this machine. */
    tombstones: number;
    /** Local sessions deleted by this cycle after their tombstones were applied. */
    localDeleted: number;
    /** Local sessions whose deletion is still waiting for the session to close. */
    localDeletePending: number;
    /** Deleted sessions' repo artifacts removed this cycle. */
    deleted: number;
    /** Repo artifacts deleted this cycle because the selection no longer covers them. */
    deletedUnselected: number;
    /** Repo workspaces whose selected sessions this machine could not place. */
    pending: PendingWorkspace[];
    /** Repo entries this cycle mirrored into the local selection. */
    adopted: string[];
    /** Local entries this cycle removed from the local selection because the repo dropped them. */
    dropped: string[];
    /** Selection entries this cycle published to the repo (defined only when it published). */
    publishedSelection?: string[];
    /** Repo-relative conflict-copy paths written this cycle. */
    conflicts: string[];
    /** Contained per-session failure messages (never cycle-fatal). */
    errors: string[];
    /** Export outcome of this cycle per session id (absent = not held / not exported). */
    sessionOutcomes: Record<string, SyncRunResultState>;
}
/** One cycle's selection decision: what this machine mirrors, publishes, and retires. */
export interface SelectionDecision {
    /** Whether this machine's own selection edits are published this cycle. */
    publish: boolean;
    /** Whether this cycle retires artifacts from the repo. */
    canSweep: boolean;
    /** The repo's selection (its whole entry list; empty when the repo has none). */
    selectedIds: string[];
    /** Session ids this machine mirrors into its local selection. */
    adoptedIds: string[];
    /** Session ids this machine drops from its local selection. */
    droppedIds: string[];
    /** Session ids the repo's selection holds after this cycle. */
    publishedIds: string[];
    /** Artifact session ids this cycle retires from git. */
    retiredIds: string[];
    /** Session ids this machine owns after this cycle (the next anchor's `ownedIds`). */
    ownedIds: string[];
}
/** What a cycle knows about the selection when it decides. */
export interface SelectionInput {
    /** This machine's current selection. */
    localIds: readonly string[];
    /** The repo's selected session ids, or `undefined` when the worktree carries none yet. */
    repoIds: readonly string[] | undefined;
    /** This machine's anchor, or `undefined` before its first cycle. */
    anchor: SyncState | undefined;
    /** Permanent deleted-session ids; these override selections and imports. */
    deletedIds?: readonly string[];
}
/**
 * Decide one cycle's selection work from the repo's snapshot, this machine's
 * selection, and the anchor they last agreed on. Pure and total: the cycle
 * feeds the decision to the mirror write and the repo writes, so the
 * convergence rules stay testable on their own.
 * @param input - the repo's ids, the local set, the anchor, and deletion tombstones.
 * @returns the selection this cycle mirrors, publishes, and retires.
 */
export declare function decideSelectionSync(input: SelectionInput): SelectionDecision;
/** Relation between two candidate logs of one session. */
export type LogRelation = 'equal' | 'local-prefix' | 'remote-prefix' | 'divergent';
/**
 * Compare two candidate logs of one session by the append-only contract.
 * @param local - this machine's decoded log.
 * @param remote - the repo artifact's decoded log.
 * @returns their relation.
 */
export declare function compareLogs(local: readonly SessionEvent[], remote: readonly SessionEvent[]): LogRelation;
/**
 * This machine's most recent session title, folded from its own log. The
 * harness stores titles as `session/title` events rather than header fields,
 * so a selection entry's display title is derived here (structurally, without
 * importing the title package). Subagent sessions and sessions that were never
 * titled simply carry no title.
 * @param events - the session's logical log.
 * @returns the latest title text, or an empty string when the log carries none.
 */
export declare function foldTitle(events: readonly SessionEvent[]): string;
/**
 * Build the stable repo key of one local workspace. The key is minted once and
 * then remembered per workspace id, so renaming a workspace rewrites only its
 * manifest name and never moves its artifacts. A workspace this machine has
 * never exported either reuses the key the repo already publishes under its
 * current name (which is how two machines converge on one directory) or mints
 * a fresh, name-derived key.
 * @param input - local workspace id and title, remembered assignments, repo keys by name, the keys claimed by other workspaces this cycle, and every key the repo already holds.
 * @returns the key to use.
 */
export declare function assignWorkspaceKey(input: {
    workspaceId: string;
    name: string;
    remembered: ReadonlyMap<string, string>;
    repoKeysByName: ReadonlyMap<string, string>;
    claimed: ReadonlySet<string>;
    existing: ReadonlySet<string>;
}): string;
/** Raised when an export needs the user to choose how images are transferred. */
export declare class AttachmentConfirmationRequiredError extends Error {
    /** The image references that still need an explicit choice. */
    readonly refs: ImageRef[];
    /** @param refs - image refs that have neither a recorded choice nor a repo copy. */
    constructor(refs: ImageRef[]);
}
/** Whether either this machine or the cloud repo holds the original bytes. */
export declare function attachmentOriginalAvailable(deps: SyncEngineDeps, ref: ImageRef): Promise<boolean>;
/**
 * Image references that must be explicitly confirmed before a session can be
 * exported. A recorded placeholder choice, a recorded original choice whose
 * bytes are available, and an original already present in the repo all count
 * as confirmed. Everything else (including a missing local original, which
 * must still be explicitly turned into a placeholder) needs a user choice.
 * @param deps - sync engine surfaces.
 * @param events - the local session's events.
 * @param decisions - decisions already recorded in the repo.
 */
export declare function pendingAttachmentConfirmation(deps: SyncEngineDeps, events: readonly SessionEvent[], decisions: AttachmentDecisions): Promise<ImageRef[]>;
export declare function prepareExportSession(deps: SyncEngineDeps, local: PortableSession, decisions: AttachmentDecisions, errors: string[]): Promise<PortableSession>;
export declare function ensureLocalAttachments(deps: SyncEngineDeps, events: readonly SessionEvent[]): Promise<void>;
/**
 * Run one complete sync cycle and report what it changed. Git failures
 * reject the cycle (the caller records them on the status view); per-session
 * failures land in {@link SyncRunResult.errors} and never stop the rest.
 * @param deps - services, settings, filesystem, and git surfaces.
 * @returns the cycle's outcome counters.
 */
/** Optional input supplied by a manual sync confirmation. */
export interface SyncCycleInput {
    /** Image choices collected before the cycle; merged into the repo registry. */
    attachmentDecisions?: AttachmentDecisions;
}
export declare function runSyncCycle(deps: SyncEngineDeps, input?: SyncCycleInput): Promise<SyncRunResult>;
/** Re-export the repo layout vocabulary for consumers of the engine's results. */
export { ARCHIVE_NAME, MANIFEST_NAME, SYNC_RECORD_LIMIT, WORKSPACES_DIR } from './format.ts';
