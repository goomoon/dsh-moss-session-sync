/**
 * Session-sync page controller: one snapshot joining the `session-sync`
 * settings section, the host sync service status, the shared selection tree,
 * and the recent cycle log. The Host stays the single fact source — the
 * section comes from the shared configuration form of the `session-sync`
 * profile entry, every field edit is one revision-fenced form write, and
 * status, the selection, the per-session records, and the cycle log ride the
 * plugin's own same-origin HTTP API. A page whose form has no live Host
 * document (loading, unavailable, or disposed) reads the resolved section
 * from that API and trusts its `writable` flag instead. Shape checks stay
 * light here: the Host re-validates every write, and this page's inputs come
 * from the same schema the Host owns.
 *
 * The selection is the v2 currency: the settings page renders it as the
 * workspace → session tree, and the session row's "..." menu reads a derived
 * projection of it to decide between 「同步会话」 and 「会话同步中」. That
 * projection is loaded at client start (before any page is opened) and
 * refreshed after every mutation, on the pushed invalidations, and after a
 * manual cycle.
 */
import type { SnapshotStore } from './store.ts';
import type { ObservableSnapshot } from './store.ts';
import type { ConfigForm } from '@deepseek-ai/dsh-client-ui-settings/client';
import type { SessionSyncConflictView, SessionSyncPendingImageSessionView, SessionSyncRecord, SessionSyncSessionActionView, SessionSyncSelectionView, SessionSyncStatusView, SyncLogEntry } from '../api.ts';
import type { SyncApi } from './api.ts';
/** Settings namespace owned by the host session-sync plugin. */
export declare const SESSION_SYNC_SETTINGS_NAMESPACE = "moss-session-sync";
/** Interval choices the page offers (minutes). */
export declare const SYNC_INTERVAL_CHOICES: readonly [1, 5, 10, 30];
/** Cleanup period choices the page offers (hours). */
export declare const CLEANUP_PERIOD_CHOICES: readonly [24, 48, 72, 168];
/** The `session-sync` section shape the page edits (v2: no mapping field). */
export interface SyncSettingsDraft {
    /** Master switch; remote is required while enabled (host validates). */
    enabled: boolean;
    /** Git remote URL (SSH). */
    remote: string;
    /** Remote branch. */
    branch: string;
    /** Automatic cadence in minutes. */
    intervalMinutes: number;
    /** Periodic git-space cleanup. */
    cleanup: {
        enabled: boolean;
        periodHours: number;
        keepCommits: number;
    };
}
/** Session ids this browser changed locally, ahead of the host's fresh tree. */
export interface SyncSessionDelta {
    /** Ids the user just selected (the label flips before the POST answers). */
    added: string[];
    /** Ids the user just closed. */
    removed: string[];
}
/** Page snapshot. */
export interface SyncSectionState {
    status: 'idle' | 'loading' | 'ready' | 'error';
    /** Whole-load failure text; field writes surface through their own path. */
    error: string | null;
    /** Whether the settings provider accepts writes. */
    writable: boolean;
    /** Resolved settings section; undefined until the first successful load. */
    settings: SyncSettingsDraft | undefined;
    /** Host sync status view; undefined until the first successful load. */
    sync: SessionSyncStatusView | undefined;
    /** The shared selection tree; undefined until the first successful read. */
    selection: SessionSyncSelectionView | undefined;
    /** Failure of the last selection read (the tree keeps its last good value). */
    selectionError: string | null;
    /** Local session edits not yet reflected by the host's tree. */
    optimistic: SyncSessionDelta;
    /** Recent cycle-log records, newest first; undefined until the first load. */
    logs: SyncLogEntry[] | undefined;
    /** A manual sync is awaiting the host cycle. */
    syncing: boolean;
    /** Failure of the last manual sync, when one occurred. */
    syncError: string | null;
    /** Failure of the last session action (select / close sync). */
    sessionError: string | null;
    /** A manual git-space cleanup is awaiting the host pass. */
    cleaning: boolean;
    /** Sessions whose images await an original/placeholder choice before a manual sync. */
    attachmentPrompt: SessionSyncPendingImageSessionView[] | null;
    /** Failure of the pending-image check. */
    attachmentError: string | null;
}
/** What one session-row menu entry decides from. */
export interface SyncMenuState {
    /** The plugin is enabled with a git remote; otherwise no entry renders at all. */
    configured: boolean;
    /** Sessions in this machine's selection (the host tree plus local adds). */
    selected: ReadonlySet<string>;
    /**
     * Selected sessions this machine does not hold: the repo has their artifact,
     * but their row is not local, so there is nothing to sync from here.
     */
    unheld: ReadonlySet<string>;
}
/**
 * Project one page snapshot into the row-menu facts. A session absent from
 * the tree is a local row this machine obviously holds — only a selection
 * row that reports `present: false` can prove otherwise, which is why the
 * unheld set is built from the tree and not from absence.
 * @param state - the current page snapshot.
 * @returns the menu's configuration, selection, and holding facts.
 */
export declare function menuStateOf(state: SyncSectionState): SyncMenuState;
/**
 * The page controller (one per settings surface). Loads are generation-
 * guarded so an older response never overwrites a newer one.
 */
export declare class SyncSectionController {
    private readonly api;
    private readonly form;
    /** The snapshot the section renders from (uSES-safe store). */
    readonly store: SnapshotStore<SyncSectionState>;
    /**
     * The row menu's projection of the snapshot. Stable per source revision,
     * which is what the renderer's bound selector hook needs.
     */
    readonly menu: ObservableSnapshot<SyncMenuState>;
    private generation;
    private selectionGeneration;
    /**
     * @param api - the plugin's HTTP wire face (status, selection, records,
     * manual actions, log).
     * @param form - the shared configuration form of the `session-sync` Host
     * entry, which owns the settings section's reads and writes.
     */
    constructor(api: SyncApi, form: ConfigForm<SyncSettingsDraft>);
    /**
     * Refresh the page snapshot: the sync status, then the settings section
     * (the shared form when the Host serves it, otherwise the plugin's own
     * route), then the cycle log and the selection tree (both fail-soft — the
     * page renders without them). A failure of the first two keeps the last
     * good values and surfaces the error.
     * @returns nothing; the snapshot carries the outcome.
     */
    load(): Promise<void>;
    /**
     * Adopt the shared form's accepted section into the snapshot. The form
     * publishes on every accepted write and Host document change, so this
     * refreshes the visible section without another round-trip.
     * @returns nothing; the snapshot carries the accepted section.
     */
    adoptSettings(): void;
    /** Reload the cycle log into the snapshot (fail-soft: keeps the last good list). */
    private refreshLogs;
    /**
     * Read the shared selection tree into the snapshot. Fail-soft on purpose:
     * the row menu and the page keep their last good tree, and the failure is
     * rendered beside it.
     * @returns the failure message, or undefined once the tree landed.
     */
    refreshSelection(): Promise<string | undefined>;
    /** Accept one fresh tree as the newest answer and drop the local deltas. */
    private acceptSelection;
    /**
     * Read the status view into the snapshot without disturbing the page's load
     * state (the field the page's own empty state reads stays untouched). The
     * row menu needs it before the Sync page was ever opened: `configured` is
     * what decides whether the entries render at all.
     * @returns nothing; a failure leaves the last good view in place and the
     * next load, invalidation, or footer poll retries.
     */
    refreshStatus(): Promise<void>;
    /**
     * Add one session to the shared selection ("同步会话" in the row menu). The
     * local delta lands first so a reopened menu already reads 「会话同步中」;
     * the host starts a cycle with the request, so the status is re-read too.
     * @param id - session to select.
     * @returns the failure message, or undefined once the host accepted it.
     */
    selectSession(id: string): Promise<string | undefined>;
    /**
     * Close sync for one session (the row's 关闭同步 and the dialog's action).
     * The local file is never deleted — only the shared selection entry is.
     * @param id - session to drop from the selection.
     * @returns the failure message, or undefined once the host accepted it.
     */
    closeSession(id: string): Promise<string | undefined>;
    /**
     * Remove one selected session from the shared sync set without deleting
     * its local conversation. Re-reads the selection and status after the cycle.
     * @param id - session to remove from sync.
     * @returns the action result, or the failure message.
     */
    removeFromSync(id: string): Promise<{
        result?: SessionSyncSessionActionView;
        error?: string;
    }>;
    /**
     * Delete a session (standard local action; also cross-device when selected).
     * The host owns all checks and retries; the UI reports its returned state.
     * @param id - session to delete.
     * @returns the action result, or the failure message.
     */
    deleteSession(id: string): Promise<{
        result?: SessionSyncSessionActionView;
        error?: string;
    }>;
    /**
     * One session's synchronization records, newest first. Unlike the page
     * reads this rejects: the dialog renders its own loading and error states.
     * @param id - session whose records to read.
     * @returns the records the host stores for that session.
     */
    loadRecords(id: string): Promise<SessionSyncRecord[]>;
    /**
     * Merge one patch into the `session-sync` settings section through the
     * shared configuration form and reload the snapshot. The Host validates the
     * merged section and refuses an invalid one; the reload then serves the
     * last good value.
     * @param patch - plain-object patch over the section.
     * @returns the failure message, or undefined once the write and reload landed.
     */
    update(patch: object): Promise<string | undefined>;
    /** Whether a live, writable Host-served form owns this page's writes. */
    private hostServed;
    /**
     * Run one sync cycle now and accept the answered status view.
     * @returns the failure message, or undefined once the cycle settled.
     */
    syncNow(imageDecisions?: Record<string, string>): Promise<string | undefined>;
    /** One session's local/cloud conflict preview. */
    getConflict(id: string): Promise<SessionSyncConflictView>;
    /** Keep the whole local or cloud version and refresh the nearby views. */
    resolveConflict(id: string, input: {
        choice: 'local' | 'cloud';
        localFingerprint: string;
        remoteFingerprint: string;
    }): Promise<SessionSyncConflictView>;
    /** Apply the user's image choices and continue the manual sync. */
    confirmImages(decisions: Record<string, string>): Promise<string | undefined>;
    /** Close the image prompt without syncing. */
    dismissImages(): void;
    /** Open the image confirmation dialog for sessions with unconfirmed images. */
    openImages(): Promise<void>;
    /**
     * Run one git-space cleanup now and accept the answered status view.
     * @returns the failure message, or undefined once the pass settled.
     */
    cleanupNow(): Promise<string | undefined>;
}
