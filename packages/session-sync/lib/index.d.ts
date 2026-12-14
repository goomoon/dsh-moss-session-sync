/**
 * Session sync service (`ctx.sessionSync`): keeps the sessions the user
 * explicitly selected in a git repo and pulls the other machines' selected
 * sessions back, placing each one in the local workspace whose title matches
 * the repo workspace's manifest name. An archived session is retired from git
 * — its repo artifact is deleted so archived sessions stop consuming repo
 * space — while only the grow-only mark in `archived.json` keeps travelling.
 *
 * The selection is this plugin's own state: `selection.json` under the harness
 * home is this machine's mirror, `state.json` is the anchor that separates a
 * local edit from a repo-side change, and the worktree's `sync.json` is the
 * cross-machine snapshot. Nothing about the harness pin set is read or
 * written. Configuration is the `session-sync` profile entry's live Config
 * (remote, branch, cadence, cleanup); the worktree lives under
 * `<harness home>/moss-session-sync/repo`. Automatic cycles run on a timer driven
 * by `intervalMinutes`, once shortly after startup, and on demand —
 * `syncNow()` from the settings page, or immediately after the user selects a
 * session from the row menu.
 *
 * Every cycle is contained: session-level failures are reported on the status
 * view, and only git failures reject the call. Imported sessions bypass the
 * live session store, so the engine pre-warms the harness projection cache
 * (when composed) after every import — list rows then carry their title and
 * other projection values immediately instead of only after the session is
 * opened. After a successful cycle the `session-sync/completed` event
 * publishes the outcome so transports can refresh the client's session list.
 * When the composition mounts a `webServer`, the plugin also registers its own
 * same-origin HTTP API (`/moss-session-sync/*`, see {@link ./routes.ts}) for the
 * browser half — no harness core package needs modification.
 *
 * Switch notice: every cycle that imports foreign events into a session arms
 * a one-shot mark for that session (persisted under the harness home, so a
 * restart keeps it). A `agent/pre-step` listener then folds this package's
 * `notice` message into the first user chat of a marked session — the first
 * chat after the machine switch — telling the model that the history came
 * from another machine and the local working directory is authoritative.
 * The mark is consumed on injection, so the same machine never injects
 * twice; the notice itself is a durable event that travels with the log, and
 * the next machine switch arms its own notice for its own first chat.
 *
 * Git-space cleanup: git never forgets deleted files — archived-session
 * artifacts stop occupying repo space only once the history carrying them is
 * rewritten. The optional cleanup truncates the shared history to the newest
 * `keepCommits` commits every `periodHours` hours (checked after each cycle,
 * so the sync cadence is the granularity) and right after a manual
 * `cleanupNow()` from the settings page. A synthetic-free rewrite replays
 * the kept commits onto a new root, so the newest tree — every current file
 * — is preserved exactly; other machines re-sync from the rewritten history
 * on their next cycle.
 * @module dsh-moss-session-sync
 */
import { Service } from '@deepseek-ai/cordis';
import type { Context } from '@deepseek-ai/cordis';
import z from '@deepseek-ai/schemastery';
import type { SessionSyncRecord } from './format.ts';
import type { SyncLogEntry } from './log.ts';
import { Config } from './settings.ts';
import type { ConfigInput, SessionSyncSettings } from './settings.ts';
import type { SessionSyncAttachmentsView, SessionSyncConflictView, SessionSyncSessionActionView } from './api.ts';
export { Config, DEFAULT_BRANCH, DEFAULT_CLEANUP_KEEP_COMMITS, DEFAULT_CLEANUP_PERIOD_HOURS, DEFAULT_INTERVAL_MINUTES, DEFAULT_STARTUP_SYNC_DELAY_MS, SESSION_SYNC_NAMESPACE, readSettings, validateSessionSyncSettings, } from './settings.ts';
export type { ConfigInput, SessionSyncCleanupSettings, SessionSyncSettings } from './settings.ts';
export { assignWorkspaceKey, compareLogs, decideSelectionSync, foldTitle, runSyncCycle } from './engine.ts';
export type { LogRelation, PendingWorkspace, SelectionDecision, SelectionInput, SyncEngineDeps, SyncFilesystem, SyncGit, SyncPersistence, SyncProjectionCache, SyncRunResult, SyncWorkspace, SyncWorkspaceRegistry, } from './engine.ts';
export { buildSelectionView } from './selection.ts';
export type { SelectionTreeInput } from './selection.ts';
export { DEFAULT_GIT_RETRY, GitError, GitRepository } from './git.ts';
export type { GitRetryPolicy } from './git.ts';
export { SYNC_LOG_RETENTION_DAYS, SyncLog } from './log.ts';
export type { SyncLogEntry, SyncLogKind } from './log.ts';
export { CLEANUP_NOW_PATH, LOGS_PATH, SELECTION_PATH, SESSIONS_PATH, SETTINGS_PATH, STATUS_PATH, SYNC_NOW_PATH, parseSessionRoute, registerSessionSyncRoutes, } from './routes.ts';
export type { SessionRoute, SessionSyncWebServer, SessionSyncRoutesService } from './routes.ts';
export { isSettingsPatch } from './api.ts';
export type { SessionSyncAttachmentsView, SessionSyncConflictSideView, SessionSyncConflictTurnView, SessionSyncConflictView, SessionSyncErrorView, SessionSyncLogsView, SessionSyncPendingImageView, SessionSyncPendingImageSessionView, SessionSyncPendingView, SessionSyncRecordsView, SessionSyncSessionActionView, SessionSyncSelectionSessionView, SessionSyncSelectionView, SessionSyncSelectionWorkspaceView, SessionSyncSettingsView, SessionSyncStatusView, } from './api.ts';
export { MANIFEST_NAME, SELECTION_NAME, SYNC_ARTIFACT_VERSION, SYNC_RECORD_LIMIT, SYNC_SELECTION_VERSION, SYNC_STATE_VERSION, WORKSPACES_DIR, mergeRecords, parseManifest, parseSelection, serializeManifest, serializeSelection, } from './format.ts';
export type { LocalSelection, SessionSyncRecord, SyncRecordDirection, SyncRecordResult, SyncSelection, SyncSelectionEntry, SyncState, WorkspaceManifest, } from './format.ts';
export { SWITCH_NOTICE_PLUGIN, SWITCH_NOTICE_SUMMARY, SWITCH_NOTICE_TEXT, createSwitchNoticeMessage, withSwitchNotice, } from './switch-notice.ts';
export type { SwitchNoticeDecision } from './switch-notice.ts';
/** Payload of the `session-sync/completed` event. */
export interface SessionSyncCompleted {
    /** Sessions imported (created or extended) by the completed cycle. */
    imported: number;
    /** Sessions whose repo artifact the completed cycle updated. */
    pushed: number;
    /** Permanent deletion tombstones known after this cycle. */
    tombstones: number;
    /** Local sessions deleted after their tombstones were applied. */
    localDeleted: number;
    /** Local sessions waiting for the user to close them before deletion. */
    localDeletePending: number;
    /** Tombstoned sessions' repo artifacts deleted by the completed cycle. */
    deleted: number;
    /** Repo artifacts the completed cycle retired because the selection dropped them. */
    deletedUnselected: number;
    /** Repo selection entries the completed cycle mirrored into this machine's selection. */
    adopted: number;
    /** Local entries the completed cycle removed because the repo's selection dropped them. */
    dropped: number;
    /** Repo workspaces whose selected sessions the cycle could not place locally. */
    pending: number;
    /** Repo-relative conflict-copy paths written by the completed cycle. */
    conflicts: string[];
    /** ISO-8601 instant the cycle finished. */
    lastSyncAt: string;
}
declare module '@deepseek-ai/cordis' {
    interface Events {
        'moss-session-sync/completed'(completed: SessionSyncCompleted): void;
    }
    interface Context {
        sessionSync: SessionSyncService;
    }
}
/**
 * The service. Reads its live configuration from the `session-sync` profile
 * entry's Config, reschedules the automatic timer on every committed config
 * change, and serializes cycles through a single in-flight promise so a timer
 * tick and a manual request can never interleave two git sessions.
 */
export declare class SessionSyncService extends Service {
    config: Config;
    static inject: string[];
    static Config: z<ConfigInput, Config>;
    private timer;
    private inflight;
    /** ISO-8601 start of the in-flight cycle, cleared when it settles. */
    private cycleStartedAt;
    /** Per-session sync state shown by the sidebar row dot. */
    private readonly sessionStates;
    /** In-flight git-space cleanup pass; cycles skip their due check while one runs. */
    private cleanupInflight;
    /**
     * This machine's selection, cached for the synchronous status view and the
     * row menu. Loaded lazily from `selection.json`; every mutation goes through
     * {@link persistSelection}, so the cache never lags a write.
     */
    private cachedSelection;
    /** Lazy one-time selection load shared by concurrent readers. */
    private selectionLoaded;
    /** Serialized machine-local writes so concurrent edits cannot interleave. */
    private localWrite;
    private repoReady;
    private lastSyncAt;
    private lastError;
    private lastErrorAt;
    private lastRun;
    /** Repo workspaces whose selected sessions the last cycle could not place. */
    private pendingWorkspaces;
    /** Set when a selection edit lands mid-cycle, so one more pass publishes it. */
    private relaunchRequested;
    /** Epoch ms of the last completed cleanup pass (drives the period check). */
    private lastCleanupAt;
    /** Outcome of the last completed cleanup pass. */
    private lastCleanup;
    /** Message of the last cleanup failure, when one occurred. */
    private cleanupError;
    /** ISO-8601 instant the last cleanup failure occurred, when one did. */
    private cleanupErrorAt;
    /**
     * This machine's session-sync directory under the harness home, resolved
     * once: the repository, the switch-notice marks, and the cycle log all live
     * under it, and a running service keeps the home it started in.
     */
    private readonly home;
    /** The cycle log (per-day JSONL under the harness home, 3-day window). */
    private readonly syncLog;
    /** Session ids this machine imported and has not noticed yet (switch-notice marks). */
    private readonly pendingSwitchNotices;
    /** Lazy one-time load of the persisted marks file (awaited before the first review). */
    private marksLoaded;
    /** Serialized marks persistence so concurrent writes cannot interleave. */
    private marksWrite;
    /** Image choices collected from the confirmation dialog for the next cycle. */
    private pendingAttachmentDecisions;
    /** Image refs listed by the last pending-images call, used to guard preview reads. */
    private previewableAttachments;
    /** @param ctx - plugin context. */
    constructor(ctx: Context, config: Config);
    /** Validate the resolved config, arm the timer plus startup pull, and serve the web API when a web server exists. */
    protected [Service.init](): void;
    /** Whether the mounted settings provider accepts writes (web API surface). */
    get settingsWritable(): boolean;
    /** The resolved settings section (web API surface). */
    getSettings(): SessionSyncSettings;
    /** Merge one plain-object patch into the settings section; the host re-validates and a refused write rejects (web API surface). */
    updateSettings(patch: object): Promise<void>;
    /** Current status view (no I/O). */
    status(): import('./api.ts').SessionSyncStatusView;
    /**
     * Recent cycle-log records, newest first. Reading prunes the retention
     * window, so expired days never contribute records.
     * @param limit - maximum record count (web API surface).
     */
    logs(limit?: number): Promise<SyncLogEntry[]>;
    /**
     * Run one cycle on demand. A cycle already in flight is awaited, not
     * duplicated; an unconfigured plugin records the reason on the status view
     * instead of running.
     * @returns the status view after the cycle settles.
     */
    syncNow(imageDecisions?: Record<string, string>): Promise<import('./api.ts').SessionSyncStatusView>;
    /**
     * Read one selected session's local/cloud conflict preview.
     * @param id - session id (web API surface).
     */
    conflict(id: string): Promise<SessionSyncConflictView>;
    /**
     * Resolve one session conflict by keeping the whole local or cloud version.
     * @param id - session id (web API surface).
     * @param input - chosen side and the fingerprints of the previewed versions.
     */
    resolveConflict(id: string, input: {
        choice: 'local' | 'cloud';
        localFingerprint: string;
        remoteFingerprint: string;
    }): Promise<import('./conflict.ts').SessionConflictView>;
    /**
     * Images carried by selected local sessions that still have no recorded
     * original/placeholder decision. They are shown before a manual sync.
     */
    pendingImages(): Promise<SessionSyncAttachmentsView>;
    /**
     * Read a preview image for the attachment-confirmation dialog. Only images
     * listed by the most recent pending-images call are readable.
     * @param id - original attachment id.
     * @param variant - original bytes or the bundled placeholder image.
     * @returns image bytes and media type, or `undefined` when not permitted.
     */
    attachmentPreview(id: string, variant: 'original' | 'placeholder'): Promise<{
        bytes: Uint8Array;
        mediaType: string;
    } | undefined>;
    /** Repo key for one selected session id. */
    private sessionKey;
    /** Build the engine dependency bundle shared by cycles and conflict resolution. */
    private engineDeps;
    /** Whether the agent for one session is currently running a turn. */
    private isSessionRunning;
    /**
     * Run one git-space cleanup pass on demand, answering the fresh status
     * view. A sync cycle in flight is awaited first (both drive the same
     * worktree); an unconfigured plugin records the reason instead of running.
     * @returns the status view after the pass settles.
     */
    cleanupNow(): Promise<import('./api.ts').SessionSyncStatusView>;
    /**
     * Arm or disarm every automatic entry from one resolved section: the cycle
     * timer follows the cadence, and the pin watchdog runs whenever automatic
     * sync is on. A plugin whose composition starts disabled arms nothing, so
     * this is also what a settings write calls — enabling the switch in the
     * page has to start automatic syncing, not wait for a restart.
     * @param settings - the resolved section to arm from.
     */
    private activate;
    /** Re-arm the automatic timer from the current settings. */
    private reschedule;
    /** Path of the per-session state cache under the harness home. */
    private sessionStatesPath;
    /** Read the cache written by the last run (missing file is not an error). */
    private loadSessionStates;
    /**
     * Paint conflicts that already exist in the repo (for example after an
     * upgrade, or when another machine pushed while this one was closed) before
     * the next synchronization cycle runs.
     */
    private refreshConflictStates;
    /** Persist the states so the next start paints before its first cycle. */
    private persistSessionStates;
    /** Path of this machine's selection mirror under the harness home. */
    private selectionPath;
    /** Path of this machine's synchronization anchor under the harness home. */
    private statePath;
    /** Path of this machine's not-yet-pushed deletion queue. */
    private pendingDeletionsPath;
    /** Write one machine-local file, serializing concurrent writes (fail-soft). */
    private writeLocal;
    /** Write one machine-local file and surface failures to the caller (used for tombstones). */
    private writeLocalStrict;
    /** Read this machine's unsynced deletion tombstones. A corrupt queue is an error, not empty. */
    private readPendingDeletions;
    /** Persist this machine's unsynced deletion tombstones. */
    private writePendingDeletions;
    /** Read one machine-local JSON file; a missing file is the ordinary fresh state. */
    private readLocal;
    /**
     * This machine's selection, from the in-memory cache when it is loaded.
     * Concurrent first readers share one load.
     * @returns the selected session ids.
     */
    private selectionIds;
    /** Persist this machine's selection and refresh the cache (web API + engine surface). */
    private persistSelection;
    /** Read this machine's synchronization anchor (engine surface). */
    private readState;
    /** Persist this machine's synchronization anchor (engine surface). */
    private writeState;
    /** Read this machine's selection mirror (engine surface). */
    private readLocalSelection;
    /**
     * Persist the selection the engine applied, keeping the in-memory cache in
     * step so the row menu and status view never lag the disk.
     * @param selection - the mirror to store.
     */
    private writeLocalSelection;
    /** The repo's selection snapshot, when the worktree carries one. */
    private readRepoSelection;
    /** One session's stored records, oldest first (empty when none or unreadable). */
    private readRecords;
    /** Titles read from the projection cache, keyed by session id (no log I/O). */
    private cachedTitles;
    /**
     * The selection tree the settings page renders: workspaces → sessions, plus
     * the pending list. Built on demand from the worktree's snapshot, this
     * machine's selection, the workspace registry, and the projection cache —
     * never from the cycle's result, so it is correct before the first cycle.
     */
    selection(): Promise<import('./api.ts').SessionSyncSelectionView>;
    /**
     * Select one session for synchronization and start a cycle at once, so the
     * user's click is the trigger instead of a timer tick.
     * @param id - the session id from the row menu.
     * @returns the fresh selection tree.
     */
    selectSession(id: string): Promise<import('./api.ts').SessionSyncSelectionView>;
    /** Whether a permanent deletion tombstone (repo or local queue) forbids this id. */
    private isTombstoned;
    /**
     * Close synchronization for one session. It leaves the shared selection, so
     * every machine stops syncing it; the local session file is never touched.
     * @param id - the session id from the row menu.
     * @returns the fresh selection tree.
     */
    closeSession(id: string): Promise<import('./api.ts').SessionSyncSelectionView>;
    /**
     * Remove one selected session from the shared synchronization collection.
     * The local conversation is kept; the shared snapshot removal teaches every
     * machine to drop the session from its own sync set, and the next cycles
     * clean the repo artifacts, records, conflicts, and exclusive attachments.
     * @param id - the session id from the row menu or selection tree.
     * @returns the action result, including whether the shared cleanup is pending.
     */
    removeFromSync(id: string): Promise<SessionSyncSessionActionView>;
    /**
     * Standard delete-session action. It always writes a durable tombstone, so a
     * session that is not currently in sync can still be deleted on another
     * machine whose sync set was stale. If the session is selected, it also
     * leaves the shared selection and lets the next cycle clean the repo; the
     * local session is deleted now when safe, or after it is closed.
     * @param id - the session id from the row menu or selection tree.
     * @returns the action result and any deferred-deletion reason.
     */
    deleteSession(id: string): Promise<SessionSyncSessionActionView>;
    /** Whether this machine still stores a session with this id. */
    private hasLocalSession;
    /**
     * Delete one local session directory when it is neither open nor running.
     * @returns done=true when the session is gone, else the reason it was deferred.
     */
    private deleteLocalSessionSafely;
    /** Wait for cycles already launched (including a relaunch from a selection edit). */
    private waitForCycles;
    /**
     * One session's synchronization records for the row menu's dialog.
     * @param id - the session id.
     * @returns its records, newest first.
     */
    sessionRecords(id: string): Promise<SessionSyncRecord[]>;
    /**
     * Run the periodic git-space cleanup when enabled and due. Called after
     * every completed cycle, so the sync cadence is the check granularity; a
     * cleanup pass already in flight is skipped (the next cycle re-checks).
     * @param settings - the resolved settings of the just-finished cycle.
     * @returns the number of commits the pass dropped (0 when it skipped or dropped nothing).
     */
    private cleanupIfDue;
    /**
     * Serialized cleanup entry: concurrent requests (manual button, cycle-end
     * checks) share the single in-flight pass instead of racing on the
     * worktree.
     * @returns the number of commits the pass dropped.
     */
    private runCleanupPass;
    /**
     * One cleanup pass: truncate the local history to the configured commit
     * budget, force-push when commits were dropped, and record the outcome on
     * the status view. Failures are contained — a sync already succeeded, and
     * a failed cleanup retries on the next due check — so the pass never
     * rejects.
     * @returns the number of commits dropped (0 when within budget or failed).
     */
    private cleanupPass;
    /** Marks file under the harness home (same directory as the repo worktree). */
    private switchMarksPath;
    /** Await the lazily-started marks load (one small file read at boot). */
    private marksReady;
    /** Load persisted switch-notice marks; a missing or broken file leaves the set empty (fail-soft). */
    private loadSwitchMarks;
    /** Persist the pending-notice set, serializing concurrent writes (fail-soft). */
    private persistSwitchMarks;
    /** Launch a cycle unless one is already in flight (timer, startup, and manual entry share this guard). */
    private launchIfIdle;
    /**
     * Launch a cycle for a user edit (selecting or closing a session). A cycle
     * already running read this machine's selection before the edit landed, so
     * one more pass is requested instead of dropping the edit until the next
     * timer tick.
     */
    private requestCycle;
    /** Begin one cycle, tracking its promise and settlement. */
    private startCycle;
    /** One contained cycle: engine over real services, status update, event emission. */
    private cycle;
    /** Append one record to the cycle log (fail-soft: logging never fails a cycle). */
    private logEntry;
    /** Worktree directory under the harness home. */
    private repoDir;
    /**
     * The worktree filesystem port, bound to this service's machine-local
     * selection and anchor stores (which live outside the worktree, so they are
     * never committed).
     */
    private repoFilesystem;
    /** Persistence port over `ctx.sessionPersistence`. */
    private persistencePort;
    /** Workspace registry port; `undefined` when the composition mounts none. */
    private workspacePort;
    /** Projection-cache port; `undefined` when the composition mounts none. */
    private projectionCachePort;
}
export default SessionSyncService;
