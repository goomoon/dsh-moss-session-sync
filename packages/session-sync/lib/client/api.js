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
/**
 * Route pathnames the host registers. The host package exports the same
 * paths as values (`STATUS_PATH`, `SELECTION_PATH`, …, see its `routes.ts`),
 * but this bundle is built behind the client-purity gate: a value import from
 * another plugin package is a build error, and the module table cannot answer
 * `@linbin-mk/*` requires at runtime. The literals are restated here instead;
 * the wire contract itself still comes from the host's exported types.
 */
const STATUS_PATH = '/moss-session-sync/status';
const SELECTION_PATH = '/moss-session-sync/selection';
const SESSIONS_PATH = '/moss-session-sync/sessions';
const SYNC_NOW_PATH = '/moss-session-sync/sync-now';
const CLEANUP_NOW_PATH = '/moss-session-sync/cleanup-now';
const SETTINGS_PATH = '/moss-session-sync/settings';
const LOGS_PATH = '/moss-session-sync/logs';
/** Fetch one plugin endpoint and decode the JSON body; non-ok answers reject with the host's message. */
async function requestJson(path, init) {
    const response = await fetch(path, init);
    const text = await response.text();
    let body;
    try {
        body = text.length > 0 ? JSON.parse(text) : undefined;
    }
    catch {
        throw new Error(`session-sync: malformed response from ${path}`);
    }
    if (!response.ok) {
        const message = typeof body === 'object' && body !== null
            && typeof body['error'] === 'string'
            ? body['error']
            : `request failed (${response.status})`;
        throw new Error(message);
    }
    return body;
}
/** One route carrying a session id, with the id encoded into the path segment. */
function sessionPath(id) {
    return `${SESSIONS_PATH}/${encodeURIComponent(id)}`;
}
/** Decode the pending list shared by the status view and the selection view. */
function decodePendingViews(value) {
    if (!Array.isArray(value))
        return [];
    const pending = [];
    for (const item of value) {
        if (typeof item !== 'object' || item === null)
            continue;
        const row = item;
        if (typeof row['name'] !== 'string')
            continue;
        pending.push({
            key: typeof row['key'] === 'string' ? row['key'] : '',
            name: row['name'],
            sessionIds: Array.isArray(row['sessionIds'])
                ? row['sessionIds'].filter((id) => typeof id === 'string')
                : [],
            matches: typeof row['matches'] === 'number' ? row['matches'] : 0,
        });
    }
    return pending;
}
/** Decode the last-run counters with safe fallbacks for every field. */
function decodeLastRun(value) {
    const lastRun = (typeof value === 'object' && value !== null ? value : {});
    const count = (field) => typeof lastRun[field] === 'number' ? lastRun[field] : 0;
    return {
        imported: count('imported'),
        pushed: count('pushed'),
        archived: count('archived'),
        deleted: count('deleted'),
        deletedUnselected: count('deletedUnselected'),
        adopted: count('adopted'),
        dropped: count('dropped'),
        conflicts: Array.isArray(lastRun['conflicts'])
            ? lastRun['conflicts'].filter((entry) => typeof entry === 'string')
            : [],
    };
}
/** Decode the per-session state map, dropping anything unrecognised. */
function decodeSessionStates(value) {
    const out = {};
    if (typeof value === 'object' && value !== null) {
        for (const [id, state] of Object.entries(value)) {
            if (state === 'synced' || state === 'pending' || state === 'unclosed' || state === 'error')
                out[id] = state;
        }
    }
    return out;
}
/** Decode one status view with safe fallbacks for every field. */
function decodeStatusView(value) {
    const view = (typeof value === 'object' && value !== null ? value : {});
    const lastCleanupValue = (typeof view['lastCleanup'] === 'object' && view['lastCleanup'] !== null ? view['lastCleanup'] : undefined);
    return {
        configured: view['configured'] === true,
        repoReady: view['repoReady'] === true,
        running: view['running'] === true,
        sessionStates: decodeSessionStates(view['sessionStates']),
        selectedIds: Array.isArray(view['selectedIds']) ? view['selectedIds'].filter((id) => typeof id === 'string') : [],
        syncedCount: typeof view['syncedCount'] === 'number' ? view['syncedCount'] : 0,
        pending: decodePendingViews(view['pending']),
        ...typeof view['lastSyncAt'] === 'string' ? { lastSyncAt: view['lastSyncAt'] } : {},
        ...typeof view['lastError'] === 'string' ? { lastError: view['lastError'] } : {},
        ...typeof view['lastErrorAt'] === 'string' ? { lastErrorAt: view['lastErrorAt'] } : {},
        lastRun: decodeLastRun(view['lastRun']),
        ...lastCleanupValue !== undefined && typeof lastCleanupValue['at'] === 'string'
            ? { lastCleanup: { at: lastCleanupValue['at'], dropped: typeof lastCleanupValue['dropped'] === 'number' ? lastCleanupValue['dropped'] : 0 } }
            : {},
        ...typeof view['cleanupError'] === 'string' ? { cleanupError: view['cleanupError'] } : {},
        ...typeof view['cleanupErrorAt'] === 'string' ? { cleanupErrorAt: view['cleanupErrorAt'] } : {},
    };
}
/** Decode one session row; a row without an id drops out. */
function decodeSelectionSession(value) {
    if (typeof value !== 'object' || value === null)
        return undefined;
    const row = value;
    const id = row['id'];
    if (typeof id !== 'string')
        return undefined;
    const direction = row['lastSyncDirection'];
    return {
        id,
        // The title is what a row renders; an empty one is the id (page-side).
        title: typeof row['title'] === 'string' ? row['title'] : '',
        present: row['present'] === true,
        ...typeof row['addedAt'] === 'string' ? { addedAt: row['addedAt'] } : {},
        ...typeof row['addedBy'] === 'string' ? { addedBy: row['addedBy'] } : {},
        ...typeof row['lastSyncAt'] === 'string' ? { lastSyncAt: row['lastSyncAt'] } : {},
        ...typeof row['lastSyncHost'] === 'string' ? { lastSyncHost: row['lastSyncHost'] } : {},
        ...direction === 'push' || direction === 'pull' ? { lastSyncDirection: direction } : {},
        ...typeof row['lastSyncEvents'] === 'number' ? { lastSyncEvents: row['lastSyncEvents'] } : {},
        conflicts: typeof row['conflicts'] === 'number' ? row['conflicts'] : 0,
    };
}
/** Decode the selection tree; malformed group and session rows drop out. */
function decodeSelectionView(value) {
    const view = (typeof value === 'object' && value !== null ? value : {});
    const rawGroups = Array.isArray(view['workspaces']) ? view['workspaces'] : [];
    const workspaces = [];
    for (const item of rawGroups) {
        if (typeof item !== 'object' || item === null)
            continue;
        const group = item;
        const sessions = [];
        for (const entry of Array.isArray(group['sessions']) ? group['sessions'] : []) {
            const session = decodeSelectionSession(entry);
            if (session !== undefined)
                sessions.push(session);
        }
        workspaces.push({
            ...typeof group['key'] === 'string' ? { key: group['key'] } : {},
            name: typeof group['name'] === 'string' ? group['name'] : '',
            matched: group['matched'] === true,
            matches: typeof group['matches'] === 'number' ? group['matches'] : 0,
            sessions,
        });
    }
    return {
        workspaces,
        pending: decodePendingViews(view['pending']),
        // A host answer always carries the total; the fallback keeps the page's
        // empty state honest if one ever omits it.
        total: typeof view['total'] === 'number'
            ? view['total']
            : workspaces.reduce((count, group) => count + group.sessions.length, 0),
    };
}
/** Decode one session's records; malformed entries drop out. */
function decodeRecords(value) {
    const view = (typeof value === 'object' && value !== null ? value : {});
    const raw = Array.isArray(view['records']) ? view['records'] : [];
    const records = [];
    for (const item of raw) {
        if (typeof item !== 'object' || item === null)
            continue;
        const record = item;
        const host = record['host'];
        const at = record['at'];
        if (typeof host !== 'string' || typeof at !== 'string')
            continue;
        const direction = record['direction'];
        records.push({
            host,
            at,
            // A record the decoder cannot classify still names its machine and
            // instant: 'pull'/'ok' are the least surprising labels for one.
            direction: direction === 'push' || direction === 'pull' ? direction : 'pull',
            events: typeof record['events'] === 'number' ? record['events'] : 0,
            result: record['result'] === 'conflict' ? 'conflict' : 'ok',
        });
    }
    return records;
}
/** Decode one settings view; the section itself stays raw for the controller's draft decoder. */
function decodeSettingsView(value) {
    const view = (typeof value === 'object' && value !== null ? value : {});
    return {
        writable: view['writable'] === true,
        // The wire value is the host's resolved section; the controller re-decodes
        // it field by field, so this cast only names the type the host owns.
        settings: view['settings'],
    };
}
/** Decode one log record with safe fallbacks; malformed entries drop out. */
function decodeLogEntries(value) {
    const view = (typeof value === 'object' && value !== null ? value : {});
    const raw = Array.isArray(view['entries']) ? view['entries'] : [];
    const entries = [];
    for (const item of raw) {
        if (typeof item !== 'object' || item === null)
            continue;
        const record = item;
        if (typeof record['time'] !== 'string')
            continue;
        if (record['kind'] !== 'start' && record['kind'] !== 'success' && record['kind'] !== 'failure')
            continue;
        entries.push({
            time: record['time'],
            kind: record['kind'],
            ...typeof record['durationMs'] === 'number' ? { durationMs: record['durationMs'] } : {},
            ...typeof record['imported'] === 'number' ? { imported: record['imported'] } : {},
            ...typeof record['pushed'] === 'number' ? { pushed: record['pushed'] } : {},
            ...typeof record['archived'] === 'number' ? { archived: record['archived'] } : {},
            ...typeof record['deleted'] === 'number' ? { deleted: record['deleted'] } : {},
            ...Array.isArray(record['conflicts'])
                ? { conflicts: record['conflicts'].filter((entry) => typeof entry === 'string') }
                : {},
            ...Array.isArray(record['errors'])
                ? { errors: record['errors'].filter((entry) => typeof entry === 'string') }
                : {},
            ...typeof record['error'] === 'string' ? { error: record['error'] } : {},
        });
    }
    return entries;
}
/** The production client: same-origin fetch against the plugin's host routes. */
export class FetchSyncApi {
    async status() {
        return decodeStatusView(await requestJson(STATUS_PATH));
    }
    async getSelection() {
        return decodeSelectionView(await requestJson(SELECTION_PATH));
    }
    async selectSession(id) {
        return decodeSelectionView(await requestJson(sessionPath(id), { method: 'POST' }));
    }
    async closeSession(id) {
        return decodeSelectionView(await requestJson(sessionPath(id), { method: 'DELETE' }));
    }
    async getRecords(id) {
        // The route answers `{ records: [...] }` (see SessionSyncRecordsView).
        return decodeRecords(await requestJson(`${sessionPath(id)}/records`));
    }
    async syncNow() {
        return decodeStatusView(await requestJson(SYNC_NOW_PATH, { method: 'POST' }));
    }
    async cleanupNow() {
        return decodeStatusView(await requestJson(CLEANUP_NOW_PATH, { method: 'POST' }));
    }
    async logs(limit = 200) {
        return decodeLogEntries(await requestJson(`${LOGS_PATH}?limit=${encodeURIComponent(String(limit))}`));
    }
    async getSettings() {
        return decodeSettingsView(await requestJson(SETTINGS_PATH));
    }
    async updateSettings(patch) {
        await requestJson(SETTINGS_PATH, {
            method: 'POST',
            headers: { 'content-type': 'application/json' },
            body: JSON.stringify(patch),
        });
    }
}
//# sourceMappingURL=api.js.map