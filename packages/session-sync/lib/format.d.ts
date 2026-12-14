/**
 * Portable repository format (v2) for session sync. The git worktree stores
 * one plaintext JSONL artifact per session under `workspaces/<key>/`. The
 * first line is this plugin's own versioned envelope; every remaining line is
 * one logical Session event. The envelope stores the workspace's stable repo
 * key instead of a machine path: importing machines resolve that key's
 * manifest name to a local workspace and stamp its directory into the header,
 * so one repo serves hosts whose projects live at different absolute paths.
 *
 * Layout:
 * ```text
 * sync.json                                  { version, updatedAt, host, entries: [...] }
 * workspaces/<key>/manifest.json             { version, key, name, updatedAt }
 * workspaces/<key>/session-<id>.jsonl
 * workspaces/<key>/session-<id>.records.json { version, records: [...] }
 * workspaces/<key>/archived.json             { version, sessionIds: [...] }
 * conflicts/<key>/<stem>-<host>.jsonl
 * ```
 *
 * `sync.json` is the cross-machine synchronization selection: exactly the
 * sessions listed there are exported, on every machine. It is written as a
 * whole snapshot rather than merged, because closing sync has to propagate and
 * a union could never express a removal. Entries carry the workspace key, the
 * workspace **name** (the only join key machines match on), a display title,
 * and the adding host/time, so any machine can render the full selection tree
 * without importing anything first — the artifact header itself carries no
 * title.
 *
 * `manifest.json` is where a workspace's stable key meets its current display
 * name. Machines match a repo workspace to a local one by comparing
 * `manifest.name` with the local workspace title; the key never changes, so a
 * rename only rewrites the name here.
 *
 * An archived session is retired from git: the engine deletes its
 * `session-<id>.jsonl` (the local log is untouched) while its id stays in the
 * workspace's grow-only `archived.json`, which is how machines that still hold
 * the session learn to hide it.
 *
 * The artifact deliberately does not copy the JSONL backend's header, packed
 * rows, compression, or generation layout. Those are private storage choices;
 * this format uses only the public logical Session types.
 * @module dsh-moss-session-sync/format
 */
import { SessionId, SessionLogOffset } from '@deepseek-ai/dsh-session';
import type { SessionEvent, SessionHeader } from '@deepseek-ai/dsh-session';
/** Version of the per-session portable artifact written by this plugin. */
export declare const SYNC_ARTIFACT_VERSION = 2;
/** Selection-snapshot version this plugin writes and accepts (`sync.json`). */
export declare const SYNC_SELECTION_VERSION = 2;
/** Per-workspace manifest version this plugin writes and accepts. */
export declare const SYNC_MANIFEST_VERSION = 2;
/** Per-session sync-record version this plugin writes and accepts. */
export declare const SYNC_RECORDS_VERSION = 2;
/** Machine-local sync-anchor version this plugin writes and accepts. */
export declare const SYNC_STATE_VERSION = 2;
/** Machine-local selection-mirror version this plugin writes and accepts. */
export declare const SYNC_LOCAL_SELECTION_VERSION = 2;
/** Repo directory holding per-workspace session artifacts. */
export declare const WORKSPACES_DIR = "workspaces";
/** File name of one workspace's manifest inside its directory. */
export declare const MANIFEST_NAME = "manifest.json";
/** Repo directory holding divergent-log copies (never imported). */
export declare const CONFLICTS_DIR = "conflicts";
/** Archive-list version this plugin writes and accepts. */
export declare const SYNC_ARCHIVE_VERSION = 1;
/** File name of one workspace's archived-session list inside its directory. */
export declare const ARCHIVE_NAME = "archived.json";
/** Version of the repo-level deletion-tombstone file (`deletions.json`). */
export declare const SYNC_DELETIONS_VERSION = 1;
/** File name of the repo-level deletion-tombstone file. */
export declare const DELETIONS_NAME = "deletions.json";
/** File name of this machine's unconfirmed deletion queue (under the plugin home, not the repo). */
export declare const PENDING_DELETIONS_NAME = "pending-deletions.json";
/** File name of the repo-level synchronization selection. */
export declare const SELECTION_NAME = "sync.json";
/** How many sync records one session keeps; the oldest are dropped. */
export declare const SYNC_RECORD_LIMIT = 20;
/** One workspace manifest: the stable repo key and the current display name. */
export interface WorkspaceManifest {
    /** Stable repo directory key, minted once and never rewritten. */
    key: string;
    /** Display name the local workspace title is matched against. */
    name: string;
    /** ISO-8601 instant this manifest was last written. */
    updatedAt: string;
}
/** One session selected for synchronization, as the repo snapshot records it. */
export interface SyncSelectionEntry {
    /** Selected session id. */
    id: SessionId;
    /** Repo key of the workspace the session belongs to. */
    key: string;
    /** Workspace display name on the adding machine — the matching join key. */
    workspaceName: string;
    /** Session title at the last publish, for rendering without an import. */
    title: string;
    /** ISO-8601 instant the session was added to the selection. */
    addedAt: string;
    /** Hostname that added it (diagnostics and display). */
    addedBy: string;
}
/** Decoded `sync.json`: the authoritative cross-machine synchronization selection. */
export interface SyncSelection {
    /** Hostname that published this revision (diagnostics only). */
    host: string;
    /** ISO-8601 instant that machine published it (diagnostics only). */
    updatedAt: string;
    /** Selected sessions, in stored order. */
    entries: SyncSelectionEntry[];
}
/** One permanent deletion tombstone, shared by every machine through `deletions.json`. */
export interface SessionDeletionEntry {
    /** Deleted session id; the cross-machine key. */
    id: SessionId;
    /** ISO-8601 instant the deletion was requested. */
    deletedAt: string;
    /** Hostname that requested the deletion (diagnostics only). */
    deletedBy: string;
    /** Repo workspace key, when known (display and cleanup hint only). */
    workspaceKey?: string;
    /** Workspace display name, when known. */
    workspaceName?: string;
    /** Session title, when known. */
    title?: string;
}
/** Direction of one recorded synchronization of a session. */
export type SyncRecordDirection = 'push' | 'pull';
/** Outcome of one recorded synchronization of a session. */
export type SyncRecordResult = 'ok' | 'conflict';
/** One machine's record of synchronizing one session. */
export interface SessionSyncRecord {
    /** Hostname that performed the synchronization. */
    host: string;
    /** ISO-8601 instant it happened. */
    at: string;
    /** Whether that machine uploaded its log or downloaded one. */
    direction: SyncRecordDirection;
    /** Logical events carried by that transfer. */
    events: number;
    /** How the transfer ended. */
    result: SyncRecordResult;
}
/** Decoded `session-<id>.records.json`: one session's sync history, newest kept. */
export interface SessionSyncRecords {
    /** Records in stored order (oldest first). */
    records: SessionSyncRecord[];
}
/**
 * Machine-local synchronization anchor. `syncedIds` is the selection this
 * machine last agreed with the repo, and `ownedIds` the entries it may remove;
 * together they separate "you edited the selection here" from "another machine
 * edited the repo". `firstSeen` records whether this machine ever completed a
 * cycle: before that, an empty local selection means a fresh machine, not a
 * deliberate "close everything", so nothing may be published or swept.
 * `workspaceKeys` is the local workspace-id → repo-key table that keeps a repo
 * directory stable when its workspace is renamed.
 */
export interface SyncState {
    /** Whether this machine has completed at least one cycle. */
    firstSeen: boolean;
    /** Session ids of the last synced selection (sorted on write). */
    syncedIds: SessionId[];
    /** Session ids this machine may drop from the selection (sorted on write). */
    ownedIds: SessionId[];
    /** Local workspace-id → repo key assignments. */
    workspaceKeys: WorkspaceKeyAssignment[];
    /** ISO-8601 instant this state was written. */
    updatedAt: string;
    /** Hostname that wrote it (diagnostics only). */
    host: string;
}
/** One local workspace's stable repo directory key. */
export interface WorkspaceKeyAssignment {
    /** Local workspace id (a stable uuid). */
    workspaceId: string;
    /** Repo directory key holding that workspace's artifacts. */
    key: string;
}
/** Machine-local mirror of the selection this machine currently holds. */
export interface LocalSelection {
    /** Selected session ids (sorted on write). */
    sessionIds: SessionId[];
}
/** Parsed portable artifact: the header plus its decoded event log. */
export interface PortableSession {
    /** Header with `cwd` already rewritten to the importing machine's path. */
    meta: SessionHeader;
    /** Exact number of leading events inherited from a fork parent. */
    inheritedEventCount: SessionLogOffset;
    /** Contiguous decoded events in seq order starting at 0. */
    events: SessionEvent[];
}
/**
 * Session ids in the repo must satisfy this pattern before any import.
 *
 * DSH 0.2.1 writes `session-<uuid>`; DSH 0.2.2-rc.x writes a bare `<uuid>`.
 * Both forms are accepted so a repo written by either side stays readable, and
 * the character class (`A-Z a-z 0-9 -`) still rejects `.` and `/`, so path
 * traversal through a crafted id remains impossible.
 */
export declare const SESSION_ID_PATTERN: RegExp;
/**
 * Serialize one logical Session into the portable JSONL format.
 * @param session - current logical header, inherited cut, and events.
 * @param key - stable workspace key stored in place of the local cwd.
 * @returns canonical artifact text with one event per line.
 */
export declare function serializePortableSession(session: PortableSession, key: string): string;
/**
 * Parse a portable artifact into a header and a contiguous decoded event log.
 * The header `cwd` is replaced with `path` — the importing machine's local
 * workspace directory — so the public persistence service creates the session
 * in the right workspace. Event rows contain logical events; invalid
 * envelopes, unknown required event types, seq gaps, duplicates, or a broken
 * tail reject the whole artifact instead of importing a corrupt log.
 * @param text - raw artifact text (header line first).
 * @param path - local workspace directory to stamp into the header.
 * @returns the parsed portable session.
 */
export declare function parsePortableSession(text: string, path: string): PortableSession;
/** Repo-relative directory of one workspace. */
export declare function workspaceRepoDir(key: string): string;
/** Repo-relative path of one session artifact, `workspaces/<key>/session-<id>.jsonl`. */
export declare function sessionRepoPath(key: string, id: SessionId): string;
/** Repo-relative path of one session's sync records, `workspaces/<key>/session-<id>.records.json`. */
export declare function recordsRepoPath(key: string, id: SessionId): string;
/** Repo-relative path of one conflict copy, `conflicts/<key>/<id>-<host>.jsonl`. */
export declare function conflictRepoPath(key: string, id: SessionId, host: string): string;
/** Repo-relative path of one workspace's archive list, `workspaces/<key>/archived.json`. */
export declare function archiveRepoPath(key: string): string;
/** Repo-relative path of the permanent deletion-tombstone file. */
export declare function deletionsRepoPath(): string;
/** Repo-relative path of one workspace's manifest, `workspaces/<key>/manifest.json`. */
export declare function manifestRepoPath(key: string): string;
/** Repo-relative path of the synchronization selection, `sync.json` at the worktree root. */
export declare function selectionRepoPath(): string;
/**
 * Decode the session id from a repo artifact file name (`<id>.jsonl`).
 *
 * The whole stem is the id: a legacy `session-<uuid>` keeps its prefix, a
 * DSH 0.2.2 bare `<uuid>` keeps none. Decoding and validating share
 * {@link SESSION_ID_PATTERN}, so an id that survives one always survives the
 * other — the round-trip cannot drift back into silently skipping artifacts.
 * @param filename - the artifact's base name inside a workspace directory.
 * @returns the branded id, or `undefined` when the name does not carry one.
 */
export declare function sessionIdFromFilename(filename: string): SessionId | undefined;
/** Serialize one workspace manifest. */
export declare function serializeManifest(manifest: WorkspaceManifest): string;
/**
 * Parse one workspace manifest. The name is the only join key machines match
 * on, so a manifest that cannot supply it rejects rather than importing the
 * workspace's sessions into an arbitrary local workspace.
 * @param text - raw manifest text.
 * @param expectedKey - the directory key the manifest was read from.
 * @returns the decoded manifest.
 */
export declare function parseManifest(text: string, expectedKey: string): WorkspaceManifest;
/**
 * Parse the repo synchronization selection. Malformed shapes reject instead of
 * silently emptying the selection: an empty selection would stop every sync
 * and retire every artifact.
 * @param text - raw `sync.json` text.
 * @returns the decoded selection.
 */
export declare function parseSelection(text: string): SyncSelection;
/** Serialize the repo selection canonically: stable id order, versioned, attributed. */
export declare function serializeSelection(selection: SyncSelection): string;
/**
 * Parse one session's sync records. Records are display data — the dialog the
 * menu opens — so a malformed file rejects for the caller to report rather
 * than silently dropping history.
 * @param text - raw records text.
 * @returns the decoded records, oldest first.
 */
export declare function parseRecords(text: string): SessionSyncRecords;
/** Serialize one session's records canonically, keeping the newest entries up to the cap. */
export declare function serializeRecords(records: SessionSyncRecords): string;
/**
 * Merge freshly observed records into the ones already stored, newest last.
 * The key is `(host, at, direction)`: a record is something a machine did, and
 * re-reading the same file must not duplicate it. `conflict`/`skipped` results
 * are not pre-empted by a later `ok` — both are real history.
 * @param existing - records already stored.
 * @param incoming - records observed this cycle.
 * @returns the merged list, oldest first, capped at {@link SYNC_RECORD_LIMIT}.
 */
export declare function mergeRecords(existing: readonly SessionSyncRecord[], incoming: readonly SessionSyncRecord[]): SessionSyncRecord[];
/**
 * Parse a workspace archive-list artifact into branded session ids. The list is
 * the repo's record of which workspace sessions were archived on any machine —
 * a grow-only set, so readers union it into their own registry set. Malformed
 * shapes reject instead of silently hiding sessions.
 * @param text - raw archive-list artifact text.
 * @returns the archived session ids in stored order.
 */
export declare function parseArchiveList(text: string): SessionId[];
/** Serialize a workspace archive list canonically: sorted, deduplicated, versioned. */
export declare function serializeArchiveList(ids: readonly SessionId[]): string;
/**
 * Merge deletion tombstones by session id. A tombstone is permanent, so the
 * earliest deletion time wins; missing display hints are filled from any later
 * copy. The result is sorted by id so every machine writes the same text.
 * @param groups - tombstone lists from the repo, the local pending queue, etc.
 * @returns the deduplicated list, ordered by id.
 */
export declare function mergeDeletions(...groups: readonly (readonly SessionDeletionEntry[])[]): SessionDeletionEntry[];
/**
 * Parse the repo deletion-tombstone file. Malformed content rejects instead of
 * silently dropping tombstones: forgetting a tombstone would let an old
 * machine resurrect a deleted session.
 * @param text - raw `deletions.json` text.
 * @returns the decoded tombstones, merged and sorted by id.
 */
export declare function parseDeletions(text: string): SessionDeletionEntry[];
/** Serialize deletion tombstones canonically: stable field and id order. */
export declare function serializeDeletions(entries: readonly SessionDeletionEntry[]): string;
/**
 * Parse this machine's synchronization anchor. Unlike the repo artifacts this
 * file is machine-local recovery state, not shared data: a missing file is the
 * ordinary fresh state (handled by the caller), but an unreadable one is a
 * real fault, because guessing it would decide between publishing this
 * machine's edits and adopting the repo's.
 * @param text - raw state text.
 * @returns the decoded state.
 */
export declare function parseState(text: string): SyncState;
/** Serialize the machine-local synchronization anchor canonically. */
export declare function serializeState(state: SyncState): string;
/**
 * Parse this machine's selection mirror. Machine-local and disposable: losing
 * it is safe (the next cycle adopts the repo's selection), but an unreadable
 * one rejects so the caller can report instead of silently dropping edits.
 * @param text - raw selection-mirror text.
 * @returns the decoded mirror.
 */
export declare function parseLocalSelection(text: string): LocalSelection;
/** Serialize the machine-local selection mirror canonically: sorted and deduplicated. */
export declare function serializeLocalSelection(selection: LocalSelection): string;
/**
 * Decode artifact text to a buffer.
 * @param text - UTF-8 artifact text.
 * @returns the encoded bytes.
 */
export declare function encodeArtifact(text: string): Buffer;
/**
 * Decode artifact bytes back to text.
 * @param buffer - UTF-8 artifact bytes.
 * @returns the decoded text.
 */
export declare function decodeArtifact(buffer: Buffer): string;
