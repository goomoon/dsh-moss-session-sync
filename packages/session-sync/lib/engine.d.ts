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
 * Selection convergence: `sync.json` is a whole-set snapshot, not a grow-only
 * union like `archived.json`, because a union could never express closing
 * sync. Two rules make the snapshot convergent without any oscillation:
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
 * Archive policy: the harness archive set (sessions hidden from every
 * grouping surface) is machine-local and grow-only, so each workspace's
 * `archived.json` carries the union of every machine's archive marks.
 * Imports apply the repo's marks to locally held sessions; exports union
 * this machine's marks back. The grow-only contract on both sides makes the
 * union convergent — the repo file is a CRDT, never a merge conflict. An
 * archived session is retired from git: its artifact is deleted from the repo
 * (the local copy stays untouched). The archive list stays separate from
 * `sync.json` because it only decides what is hidden, while the selection
 * decides what is synchronized, and an id can be marked archived by a machine
 * that never selected it.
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
import type { LocalSelection, PortableSession, SyncState } from './format.ts';
import type { SessionSyncSettings } from './settings.ts';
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
    /** The registry-global archived-session ids (the hide-from-every-surface set). */
    archivedSessionIds(): readonly SessionId[];
    /** Durably archive one session (idempotent; rejects sessions the machine does not hold). */
    archiveSession(id: SessionId): Promise<void>;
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
    /** Read this machine's sync anchor; `undefined` before its first cycle. */
    readState(): Promise<SyncState | undefined>;
    /** Persist this machine's sync anchor (written after a successful push). */
    writeState(state: SyncState): Promise<void>;
    /** Read this machine's selection mirror; `undefined` before the plugin ever ran. */
    readLocalSelection(): Promise<LocalSelection | undefined>;
    /** Persist this machine's selection mirror (the user's own selection). */
    writeLocalSelection(selection: LocalSelection): Promise<void>;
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
export type SyncRunResultState = 'synced' | 'unclosed' | 'error';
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
    /** Sessions this machine newly marked archived from the repo's archive lists. */
    archived: number;
    /** Archived sessions' repo artifacts deleted this cycle (git space reclaim). */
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
    /** Registry-global archived ids. */
    archivedIds: readonly string[];
    /** Archived ids the repo's archive lists mark. */
    repoArchivedIds: readonly string[];
}
/**
 * Decide one cycle's selection work from the repo's snapshot, this machine's
 * selection, and the anchor they last agreed on. Pure and total: the cycle
 * feeds the decision to the mirror write and the repo writes, so the
 * convergence rules stay testable on their own.
 * @param input - the repo's ids, the local set, the anchor, and both archive sets.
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
/**
 * Run one complete sync cycle and report what it changed. Git failures
 * reject the cycle (the caller records them on the status view); per-session
 * failures land in {@link SyncRunResult.errors} and never stop the rest.
 * @param deps - services, settings, filesystem, and git surfaces.
 * @returns the cycle's outcome counters.
 */
export declare function runSyncCycle(deps: SyncEngineDeps): Promise<SyncRunResult>;
/** Re-export the repo layout vocabulary for consumers of the engine's results. */
export { ARCHIVE_NAME, MANIFEST_NAME, SYNC_RECORD_LIMIT, WORKSPACES_DIR } from './format.ts';
