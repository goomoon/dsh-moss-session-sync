/**
 * HTTP surface of the session-sync plugin: same-origin routes on the harness
 * web server (registered through the open `webServer` service, so this plugin
 * needs no harness core changes):
 *
 * - `GET    /moss-session-sync/status`            — the read-only status view
 * - `GET    /moss-session-sync/selection`         — the selection tree (workspaces → sessions)
 * - `POST   /moss-session-sync/sessions/<id>`     — select a session for synchronization
 * - `DELETE /moss-session-sync/sessions/<id>`     — close sync for a session
 * - `POST   /moss-session-sync/sessions/<id>/remove-sync` — remove a selected session from sync
 * - `POST   /moss-session-sync/sessions/<id>/delete`      — delete a session (all devices when synced)
 * - `GET    /moss-session-sync/sessions/<id>/records` — that session's sync records (newest first)
 * - `POST   /moss-session-sync/sync-now`          — run one cycle, answer the fresh status view
 * - `POST   /moss-session-sync/cleanup-now`       — run one git-space cleanup, answer the fresh view
 * - `GET    /moss-session-sync/settings`          — the settings view (writable + section)
 * - `POST   /moss-session-sync/settings`          — merge a patch into the settings section
 * - `GET    /moss-session-sync/logs`              — recent cycle-log records (newest first)
 *
 * The session routes ride one prefix registration (`/moss-session-sync/sessions`),
 * because a session id is not a fixed path segment.
 *
 * Write routes reject cross-origin requests (the Origin header must name this
 * server's own host) and refuse malformed bodies; the settings service
 * re-validates every merged section, so a refused write answers 400 with the
 * host's validation message and nothing is persisted. The browser half calls
 * these routes with same-origin `fetch`, bypassing the apiproxy RPC table a
 * third-party plugin cannot extend.
 * @module dsh-moss-session-sync/routes
 */
import type { IncomingMessage, ServerResponse } from 'node:http';
import type { SyncLogEntry } from './api.ts';
/** Route pathnames the plugin registers. */
export declare const STATUS_PATH = "/moss-session-sync/status";
export declare const SELECTION_PATH = "/moss-session-sync/selection";
export declare const SESSIONS_PATH = "/moss-session-sync/sessions";
export declare const SYNC_NOW_PATH = "/moss-session-sync/sync-now";
export declare const CLEANUP_NOW_PATH = "/moss-session-sync/cleanup-now";
export declare const SETTINGS_PATH = "/moss-session-sync/settings";
export declare const LOGS_PATH = "/moss-session-sync/logs";
export declare const ATTACHMENTS_PENDING_PATH = "/moss-session-sync/attachments/pending";
export declare const ATTACHMENTS_PREVIEW_PATH = "/moss-session-sync/attachments/preview";
/** One session route parsed out of the prefix registration. */
export type SessionRoute = {
    kind: 'session';
    id: string;
} | {
    kind: 'records';
    id: string;
} | {
    kind: 'conflict';
    id: string;
} | {
    kind: 'remove-sync';
    id: string;
} | {
    kind: 'delete';
    id: string;
} | {
    kind: 'unknown';
};
/**
 * Parse the pathname tail of one `/moss-session-sync/sessions/...` request.
 * @param pathname - the request's pathname.
 * @returns the parsed session route.
 */
export declare function parseSessionRoute(pathname: string): SessionRoute;
/** The `webServer` route registration face this plugin consumes (a structural slice of the service). */
export interface SessionSyncWebServer {
    /** Register one route; the disposer removes it. */
    register(route: {
        kind: 'exact' | 'prefix';
        path: string;
        handler: (req: IncomingMessage, res: ServerResponse) => void | Promise<void>;
    }): () => void;
}
/** The service face the routes call. */
export interface SessionSyncRoutesService {
    /** The read-only status view. */
    status(): import('./api.ts').SessionSyncStatusView;
    /** The selection tree (workspaces → sessions) plus the pending list. */
    selection(): Promise<import('./api.ts').SessionSyncSelectionView>;
    /** Select one session for synchronization; answers the fresh selection tree. */
    selectSession(id: string): Promise<import('./api.ts').SessionSyncSelectionView>;
    /** Close sync for one session; answers the fresh selection tree. */
    closeSession(id: string): Promise<import('./api.ts').SessionSyncSelectionView>;
    /** Remove one selected session from sync without deleting its local logs. */
    removeFromSync(id: string): Promise<import('./api.ts').SessionSyncSessionActionView>;
    /** Delete one session, locally and, when selected, across synced machines. */
    deleteSession(id: string): Promise<import('./api.ts').SessionSyncSessionActionView>;
    /** One session's synchronization records, newest first. */
    sessionRecords(id: string): Promise<import('./format.ts').SessionSyncRecord[]>;
    /** Run one cycle on demand, answering the fresh status view. */
    syncNow(imageDecisions?: Record<string, string>): Promise<import('./api.ts').SessionSyncStatusView>;
    /** One selected session's conflict preview. */
    conflict(id: string): Promise<import('./api.ts').SessionSyncConflictView>;
    /** Resolve one conflict by keeping the whole local or cloud version. */
    resolveConflict(id: string, input: {
        choice: 'local' | 'cloud';
        localFingerprint: string;
        remoteFingerprint: string;
    }): Promise<import('./api.ts').SessionSyncConflictView>;
    /** Images awaiting an original/placeholder choice. */
    pendingImages(): Promise<import('./api.ts').SessionSyncAttachmentsView>;
    /** Read an original or placeholder preview for one pending image id. */
    attachmentPreview(id: string, variant: 'original' | 'placeholder'): Promise<{
        bytes: Uint8Array;
        mediaType: string;
    } | undefined>;
    /** Run one git-space cleanup on demand, answering the fresh status view. */
    cleanupNow(): Promise<import('./api.ts').SessionSyncStatusView>;
    /** Recent cycle-log records, newest first, bounded by `limit`. */
    logs(limit?: number): Promise<SyncLogEntry[]>;
    /** Whether the mounted settings provider accepts writes. */
    readonly settingsWritable: boolean;
    /** The resolved `session-sync` settings section. */
    getSettings(): import('./settings.ts').SessionSyncSettings;
    /** Merge one plain-object patch into the settings section (host validates). */
    updateSettings(patch: object): Promise<void>;
}
/**
 * Register the plugin's routes on the active web server.
 * @param webServer - the `webServer` service slice (absent deployments register nothing).
 * @param service - the session-sync service answering the routes.
 * @returns the disposer removing every registered route.
 */
export declare function registerSessionSyncRoutes(webServer: SessionSyncWebServer, service: SessionSyncRoutesService): () => void;
