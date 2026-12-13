/**
 * Browser wire client for the plugin's own HTTP API. Plain same-origin
 * `fetch` — the host registers these routes through the open `webServer`
 * service, so no harness RPC table entry is required. Responses are decoded
 * with light shape checks: the host owns validation, and a malformed
 * response surfaces as a load failure instead of corrupting the page state.
 *
 * The settings section itself rides the shared configuration form of the
 * `session-sync` Host entry (reads, pushed updates, revision-fenced writes).
 * This client still serves two settings cases the form does not: `getSettings`
 * for a page whose form has no live Host document yet (loading, unavailable,
 * or disposed), which shows the resolved section with the route's own writable
 * posture, and `updateSettings` as the only path that answers the Host's
 * refusal message — the shared form reports a refusal as a plain `false` and
 * drops the reason.
 *
 * The selection tree, the per-session records, and the two session mutations
 * are the v2 additions: `sync.json`'s selection is what the row menu and the
 * settings page both read, and closing sync is the same route pair the host
 * engine uses.
 * @module dsh-moss-session-sync/client/api
 */
import type { SessionSyncRecord, SessionSyncSelectionView, SessionSyncSettingsView, SessionSyncStatusView, SyncLogEntry } from '../api.ts';
/** The plugin's HTTP surface as the page, the row menu, and the dialog consume it. */
export interface SyncApi {
    /** The read-only sync status view. */
    status(): Promise<SessionSyncStatusView>;
    /** The selection tree (workspaces → sessions) plus the pending workspaces. */
    getSelection(): Promise<SessionSyncSelectionView>;
    /** Add one session to the shared selection; answers the fresh selection tree. */
    selectSession(id: string): Promise<SessionSyncSelectionView>;
    /** Close sync for one session; answers the fresh selection tree. */
    closeSession(id: string): Promise<SessionSyncSelectionView>;
    /** One session's synchronization records, newest first. */
    getRecords(id: string): Promise<SessionSyncRecord[]>;
    /** Run one cycle now, answering the fresh status view. */
    syncNow(): Promise<SessionSyncStatusView>;
    /** Run one git-space cleanup now, answering the fresh status view. */
    cleanupNow(): Promise<SessionSyncStatusView>;
    /** Recent cycle-log records, newest first. */
    logs(limit?: number): Promise<SyncLogEntry[]>;
    /** The settings view (writable flag + resolved section). */
    getSettings(): Promise<SessionSyncSettingsView>;
    /** Merge one plain-object patch through the plugin's validated settings route. */
    updateSettings(patch: object): Promise<void>;
}
/** The production client: same-origin fetch against the plugin's host routes. */
export declare class FetchSyncApi implements SyncApi {
    status(): Promise<SessionSyncStatusView>;
    getSelection(): Promise<SessionSyncSelectionView>;
    selectSession(id: string): Promise<SessionSyncSelectionView>;
    closeSession(id: string): Promise<SessionSyncSelectionView>;
    getRecords(id: string): Promise<SessionSyncRecord[]>;
    syncNow(): Promise<SessionSyncStatusView>;
    cleanupNow(): Promise<SessionSyncStatusView>;
    logs(limit?: number): Promise<SyncLogEntry[]>;
    getSettings(): Promise<SessionSyncSettingsView>;
    updateSettings(patch: object): Promise<void>;
}
