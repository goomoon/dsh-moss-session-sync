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
import { KNOWN_SESSION_EVENT_TYPES, SESSION_FORMAT_VERSION, SessionId, SessionLogOffset, snapshotSessionEvent, } from '@deepseek-ai/dsh-session';
/** Version of the per-session portable artifact written by this plugin. */
export const SYNC_ARTIFACT_VERSION = 2;
/** Selection-snapshot version this plugin writes and accepts (`sync.json`). */
export const SYNC_SELECTION_VERSION = 2;
/** Per-workspace manifest version this plugin writes and accepts. */
export const SYNC_MANIFEST_VERSION = 2;
/** Per-session sync-record version this plugin writes and accepts. */
export const SYNC_RECORDS_VERSION = 2;
/** Machine-local sync-anchor version this plugin writes and accepts. */
export const SYNC_STATE_VERSION = 2;
/** Machine-local selection-mirror version this plugin writes and accepts. */
export const SYNC_LOCAL_SELECTION_VERSION = 2;
/** Repo directory holding per-workspace session artifacts. */
export const WORKSPACES_DIR = 'workspaces';
/** File name of one workspace's manifest inside its directory. */
export const MANIFEST_NAME = 'manifest.json';
/** Repo directory holding divergent-log copies (never imported). */
export const CONFLICTS_DIR = 'conflicts';
/** Archive-list version this plugin writes and accepts. */
export const SYNC_ARCHIVE_VERSION = 1;
/** File name of one workspace's archived-session list inside its directory. */
export const ARCHIVE_NAME = 'archived.json';
/** Version of the repo-level deletion-tombstone file (`deletions.json`). */
export const SYNC_DELETIONS_VERSION = 1;
/** File name of the repo-level deletion-tombstone file. */
export const DELETIONS_NAME = 'deletions.json';
/** File name of this machine's unconfirmed deletion queue (under the plugin home, not the repo). */
export const PENDING_DELETIONS_NAME = 'pending-deletions.json';
/** File name of the repo-level synchronization selection. */
export const SELECTION_NAME = 'sync.json';
/** How many sync records one session keeps; the oldest are dropped. */
export const SYNC_RECORD_LIMIT = 20;
/** Text encoding used for repo artifacts. */
const TEXT_ENCODING = 'utf8';
/**
 * Session ids in the repo must satisfy this pattern before any import.
 *
 * DSH 0.2.1 writes `session-<uuid>`; DSH 0.2.2-rc.x writes a bare `<uuid>`.
 * Both forms are accepted so a repo written by either side stays readable, and
 * the character class (`A-Z a-z 0-9 -`) still rejects `.` and `/`, so path
 * traversal through a crafted id remains impossible.
 */
export const SESSION_ID_PATTERN = /^(?!session-$)[A-Za-z0-9][A-Za-z0-9-]*$/;
/** Whether a value is a non-negative safe integer. */
function isNonNegativeSafeInteger(value) {
    return typeof value === 'number' && Number.isSafeInteger(value) && value >= 0 && !Object.is(value, -0);
}
/** Whether a value is a non-empty string. */
function isNonBlankString(value) {
    return typeof value === 'string' && value.length > 0;
}
/** Whether a value is an ISO-8601 instant string. */
function isIsoInstant(value) {
    return typeof value === 'string' && value.length > 0 && !Number.isNaN(Date.parse(value));
}
/** Shape-check one parsed header line, rejecting anything a persistence backend would refuse. */
function parseHeaderLine(parsed) {
    if (typeof parsed !== 'object' || parsed === null) {
        throw new Error('portable session artifact: first line is not a JSON object');
    }
    const line = parsed;
    if (line.type !== 'dsh-session-sync') {
        throw new Error('portable session artifact: first line is not a session-sync header');
    }
    if (line.version !== SYNC_ARTIFACT_VERSION) {
        throw new Error(`portable session artifact: unsupported artifact version ${String(line.version)} (this plugin writes version ${SYNC_ARTIFACT_VERSION})`);
    }
    if (!isNonBlankString(line.workspace)) {
        throw new Error('portable session artifact: workspace key is invalid');
    }
    if (!isNonNegativeSafeInteger(line.inheritedEventCount)) {
        throw new Error('portable session artifact: inheritedEventCount is invalid');
    }
    if (typeof line.session !== 'object' || line.session === null || Array.isArray(line.session)) {
        throw new Error('portable session artifact: session header is invalid');
    }
    const session = line.session;
    if (session.version !== SESSION_FORMAT_VERSION) {
        throw new Error(`portable session artifact: unsupported session version ${String(session.version)}`);
    }
    if (typeof session.id !== 'string' || !SESSION_ID_PATTERN.test(session.id)) {
        throw new Error('portable session artifact: header id is invalid');
    }
    if (!isNonNegativeSafeInteger(session.createdAt)) {
        throw new Error('portable session artifact: header createdAt is invalid');
    }
    if (session.parentSession !== undefined
        && (typeof session.parentSession !== 'string' || !SESSION_ID_PATTERN.test(session.parentSession))) {
        throw new Error('portable session artifact: header parentSession is invalid');
    }
    if (typeof session.isSeeded !== 'boolean') {
        throw new Error('portable session artifact: header isSeeded is invalid');
    }
    if (!session.isSeeded && line.inheritedEventCount !== 0) {
        throw new Error('portable session artifact: unseeded session inheritedEventCount must be 0');
    }
    if (session.origin !== undefined && session.origin !== 'subagent') {
        throw new Error('portable session artifact: header origin is invalid');
    }
    if (session.delegationDepth !== undefined && !isNonNegativeSafeInteger(session.delegationDepth)) {
        throw new Error('portable session artifact: header delegationDepth is invalid');
    }
    if (session.agentPreset !== undefined && typeof session.agentPreset !== 'string') {
        throw new Error('portable session artifact: header agentPreset is invalid');
    }
    return line;
}
/** Build a persistence header from a parsed header line with the target `cwd`. */
function headerFromLine(line, cwd) {
    const session = line.session;
    return {
        version: SESSION_FORMAT_VERSION,
        id: SessionId(session.id),
        createdAt: session.createdAt,
        cwd,
        ...session.parentSession !== undefined ? { parentSession: SessionId(session.parentSession) } : {},
        isSeeded: session.isSeeded,
        ...session.origin !== undefined ? { origin: session.origin } : {},
        delegationDepth: session.delegationDepth ?? 0,
        ...session.agentPreset !== undefined ? { agentPreset: session.agentPreset } : {},
    };
}
/** Split artifact text into its header line and the remaining rows. */
function splitArtifact(text) {
    const newline = text.indexOf('\n');
    if (newline === -1)
        throw new Error('portable session artifact: missing header newline');
    return { headerText: text.slice(0, newline), rowsText: text.slice(newline + 1) };
}
/**
 * Serialize one logical Session into the portable JSONL format.
 * @param session - current logical header, inherited cut, and events.
 * @param key - stable workspace key stored in place of the local cwd.
 * @returns canonical artifact text with one event per line.
 */
export function serializePortableSession(session, key) {
    const { meta, inheritedEventCount, events } = session;
    if (!meta.isSeeded && inheritedEventCount !== 0) {
        throw new Error('portable session artifact: unseeded session inheritedEventCount must be 0');
    }
    const header = {
        type: 'dsh-session-sync',
        version: SYNC_ARTIFACT_VERSION,
        workspace: key,
        inheritedEventCount,
        session: {
            version: meta.version,
            id: meta.id,
            createdAt: meta.createdAt,
            ...meta.parentSession !== undefined ? { parentSession: meta.parentSession } : {},
            isSeeded: meta.isSeeded,
            ...meta.origin !== undefined ? { origin: meta.origin } : {},
            delegationDepth: meta.delegationDepth ?? 0,
            ...meta.agentPreset !== undefined ? { agentPreset: meta.agentPreset } : {},
        },
    };
    return [header, ...events].map(value => JSON.stringify(value)).join('\n') + '\n';
}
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
export function parsePortableSession(text, path) {
    const { headerText, rowsText } = splitArtifact(text);
    const line = parseHeaderLine(JSON.parse(headerText));
    const events = [];
    if (rowsText.length > 0) {
        for (const rowText of rowsText.split('\n')) {
            if (rowText.length === 0)
                continue; // the artifact's trailing newline, not a row
            let parsed;
            try {
                parsed = JSON.parse(rowText);
            }
            catch {
                throw new Error(`portable session artifact: unparsable event row (${rowText.slice(0, 64)}…)`);
            }
            if (typeof parsed !== 'object' || parsed === null || Array.isArray(parsed)) {
                throw new Error('portable session artifact: event row is not a JSON object');
            }
            const record = parsed;
            if (typeof record.type !== 'string'
                || !isNonNegativeSafeInteger(record.seq)
                || typeof record.time !== 'number' || !Number.isSafeInteger(record.time)
                || record.data === undefined) {
                throw new Error('portable session artifact: event envelope is invalid');
            }
            if (!KNOWN_SESSION_EVENT_TYPES.has(record.type) && record.ignorable !== true) {
                throw new Error(`portable session artifact: unknown required event type ${record.type}`);
            }
            if (record.seq !== events.length) {
                throw new Error(`portable session artifact: seq gap in event rows (expected ${events.length}, got ${String(record.seq)})`);
            }
            try {
                events.push(snapshotSessionEvent(record));
            }
            catch {
                throw new Error(`portable session artifact: invalid event row at seq ${String(record.seq)}`);
            }
        }
    }
    if (line.inheritedEventCount > events.length) {
        throw new Error('portable session artifact: inheritedEventCount exceeds the event log');
    }
    return {
        meta: headerFromLine(line, path),
        inheritedEventCount: SessionLogOffset(line.inheritedEventCount),
        events,
    };
}
/** Encode a raw string as one safe repo path segment. */
function encodeRepoSegment(raw) {
    let out = '';
    for (let i = 0; i < raw.length; i++) {
        const code = raw.charCodeAt(i);
        const ch = String.fromCharCode(code);
        if (ch !== '~' && /^[A-Za-z0-9._-]$/.test(ch)) {
            out += ch;
        }
        else {
            out += '~' + code.toString(16).toUpperCase().padStart(4, '0');
        }
    }
    return out;
}
/** Repo-relative directory of one workspace. */
export function workspaceRepoDir(key) {
    return `${WORKSPACES_DIR}/${encodeRepoSegment(key)}`;
}
/** Repo-relative path of one session artifact, `workspaces/<key>/session-<id>.jsonl`. */
export function sessionRepoPath(key, id) {
    return `${workspaceRepoDir(key)}/${encodeRepoSegment(String(id))}.jsonl`;
}
/** Repo-relative path of one session's sync records, `workspaces/<key>/session-<id>.records.json`. */
export function recordsRepoPath(key, id) {
    return `${workspaceRepoDir(key)}/${encodeRepoSegment(String(id))}.records.json`;
}
/** Repo-relative path of one conflict copy, `conflicts/<key>/<id>-<host>.jsonl`. */
export function conflictRepoPath(key, id, host) {
    return `${CONFLICTS_DIR}/${encodeRepoSegment(key)}/${encodeRepoSegment(String(id))}-${encodeRepoSegment(host)}.jsonl`;
}
/** Repo-relative path of one workspace's archive list, `workspaces/<key>/archived.json`. */
export function archiveRepoPath(key) {
    return `${workspaceRepoDir(key)}/${ARCHIVE_NAME}`;
}
/** Repo-relative path of the permanent deletion-tombstone file. */
export function deletionsRepoPath() {
    return DELETIONS_NAME;
}
/** Repo-relative path of one workspace's manifest, `workspaces/<key>/manifest.json`. */
export function manifestRepoPath(key) {
    return `${workspaceRepoDir(key)}/${MANIFEST_NAME}`;
}
/** Repo-relative path of the synchronization selection, `sync.json` at the worktree root. */
export function selectionRepoPath() {
    return SELECTION_NAME;
}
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
export function sessionIdFromFilename(filename) {
    const match = /^([A-Za-z0-9][A-Za-z0-9-]*)\.jsonl$/.exec(filename);
    if (match === null)
        return undefined;
    const id = match[1];
    if (id === undefined || !SESSION_ID_PATTERN.test(id))
        return undefined;
    return SessionId(id);
}
/** Serialize one workspace manifest. */
export function serializeManifest(manifest) {
    return JSON.stringify({
        version: SYNC_MANIFEST_VERSION,
        key: manifest.key,
        name: manifest.name,
        updatedAt: manifest.updatedAt,
    }) + '\n';
}
/**
 * Parse one workspace manifest. The name is the only join key machines match
 * on, so a manifest that cannot supply it rejects rather than importing the
 * workspace's sessions into an arbitrary local workspace.
 * @param text - raw manifest text.
 * @param expectedKey - the directory key the manifest was read from.
 * @returns the decoded manifest.
 */
export function parseManifest(text, expectedKey) {
    let parsed;
    try {
        parsed = JSON.parse(text);
    }
    catch {
        throw new Error('workspace manifest: not valid JSON');
    }
    if (typeof parsed !== 'object' || parsed === null || Array.isArray(parsed)) {
        throw new Error('workspace manifest: not a JSON object');
    }
    const manifest = parsed;
    if (manifest.version !== SYNC_MANIFEST_VERSION) {
        throw new Error(`workspace manifest: unsupported version ${String(manifest.version)}`);
    }
    if (manifest.key !== expectedKey) {
        throw new Error(`workspace manifest: key ${JSON.stringify(manifest.key)} does not match its directory ${JSON.stringify(expectedKey)}`);
    }
    if (!isNonBlankString(manifest.name)) {
        throw new Error('workspace manifest: name is not a non-empty string');
    }
    if (!isIsoInstant(manifest.updatedAt)) {
        throw new Error('workspace manifest: updatedAt is not an ISO-8601 instant');
    }
    return { key: manifest.key, name: manifest.name, updatedAt: manifest.updatedAt };
}
/**
 * Parse the repo synchronization selection. Malformed shapes reject instead of
 * silently emptying the selection: an empty selection would stop every sync
 * and retire every artifact.
 * @param text - raw `sync.json` text.
 * @returns the decoded selection.
 */
export function parseSelection(text) {
    let parsed;
    try {
        parsed = JSON.parse(text);
    }
    catch {
        throw new Error('selection: not valid JSON');
    }
    if (typeof parsed !== 'object' || parsed === null || Array.isArray(parsed)) {
        throw new Error('selection: not a JSON object');
    }
    const selection = parsed;
    if (selection.version !== SYNC_SELECTION_VERSION) {
        throw new Error(`selection: unsupported version ${String(selection.version)}`);
    }
    if (!isNonBlankString(selection.host)) {
        throw new Error('selection: host is not a string');
    }
    if (!isIsoInstant(selection.updatedAt)) {
        throw new Error('selection: updatedAt is not an ISO-8601 instant');
    }
    if (!Array.isArray(selection.entries)) {
        throw new Error('selection: entries is not an array');
    }
    const entries = [];
    const seen = new Set();
    for (const raw of selection.entries) {
        if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) {
            throw new Error('selection: entry is not a JSON object');
        }
        const entry = raw;
        if (typeof entry.id !== 'string' || !SESSION_ID_PATTERN.test(entry.id)) {
            throw new Error(`selection: invalid session id ${JSON.stringify(entry.id)}`);
        }
        if (!isNonBlankString(entry.key))
            throw new Error(`selection: invalid workspace key for ${entry.id}`);
        if (!isNonBlankString(entry.workspaceName))
            throw new Error(`selection: invalid workspace name for ${entry.id}`);
        if (typeof entry.title !== 'string')
            throw new Error(`selection: invalid title for ${entry.id}`);
        if (!isIsoInstant(entry.addedAt))
            throw new Error(`selection: invalid addedAt for ${entry.id}`);
        if (!isNonBlankString(entry.addedBy))
            throw new Error(`selection: invalid addedBy for ${entry.id}`);
        if (seen.has(entry.id))
            throw new Error(`selection: duplicate session id ${entry.id}`);
        seen.add(entry.id);
        entries.push({
            id: SessionId(entry.id),
            key: entry.key,
            workspaceName: entry.workspaceName,
            title: entry.title,
            addedAt: entry.addedAt,
            addedBy: entry.addedBy,
        });
    }
    return { host: selection.host, updatedAt: selection.updatedAt, entries };
}
/** Serialize the repo selection canonically: stable id order, versioned, attributed. */
export function serializeSelection(selection) {
    const entries = [...selection.entries]
        .sort((left, right) => String(left.id) < String(right.id) ? -1 : String(left.id) > String(right.id) ? 1 : 0)
        .map(entry => ({
        id: String(entry.id),
        key: entry.key,
        workspaceName: entry.workspaceName,
        title: entry.title,
        addedAt: entry.addedAt,
        addedBy: entry.addedBy,
    }));
    return JSON.stringify({
        version: SYNC_SELECTION_VERSION,
        updatedAt: selection.updatedAt,
        host: selection.host,
        entries,
    }) + '\n';
}
/**
 * Parse one session's sync records. Records are display data — the dialog the
 * menu opens — so a malformed file rejects for the caller to report rather
 * than silently dropping history.
 * @param text - raw records text.
 * @returns the decoded records, oldest first.
 */
export function parseRecords(text) {
    let parsed;
    try {
        parsed = JSON.parse(text);
    }
    catch {
        throw new Error('session records: not valid JSON');
    }
    if (typeof parsed !== 'object' || parsed === null || Array.isArray(parsed)) {
        throw new Error('session records: not a JSON object');
    }
    const records = parsed;
    if (records.version !== SYNC_RECORDS_VERSION) {
        throw new Error(`session records: unsupported version ${String(records.version)}`);
    }
    if (!Array.isArray(records.records)) {
        throw new Error('session records: records is not an array');
    }
    const decoded = [];
    for (const raw of records.records) {
        if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) {
            throw new Error('session records: record is not a JSON object');
        }
        const record = raw;
        if (!isNonBlankString(record.host))
            throw new Error('session records: invalid host');
        if (!isIsoInstant(record.at))
            throw new Error('session records: invalid at');
        if (record.direction !== 'push' && record.direction !== 'pull') {
            throw new Error(`session records: invalid direction ${JSON.stringify(record.direction)}`);
        }
        if (!isNonNegativeSafeInteger(record.events))
            throw new Error('session records: invalid events');
        if (record.result !== 'ok' && record.result !== 'conflict') {
            throw new Error(`session records: invalid result ${JSON.stringify(record.result)}`);
        }
        decoded.push({
            host: record.host,
            at: record.at,
            direction: record.direction,
            events: record.events,
            result: record.result,
        });
    }
    return { records: decoded };
}
/** Serialize one session's records canonically, keeping the newest entries up to the cap. */
export function serializeRecords(records) {
    const kept = records.records.slice(Math.max(0, records.records.length - SYNC_RECORD_LIMIT));
    return JSON.stringify({
        version: SYNC_RECORDS_VERSION,
        records: kept.map(record => ({
            host: record.host,
            at: record.at,
            direction: record.direction,
            events: record.events,
            result: record.result,
        })),
    }) + '\n';
}
/**
 * Merge freshly observed records into the ones already stored, newest last.
 * The key is `(host, at, direction)`: a record is something a machine did, and
 * re-reading the same file must not duplicate it. `conflict`/`skipped` results
 * are not pre-empted by a later `ok` — both are real history.
 * @param existing - records already stored.
 * @param incoming - records observed this cycle.
 * @returns the merged list, oldest first, capped at {@link SYNC_RECORD_LIMIT}.
 */
export function mergeRecords(existing, incoming) {
    const key = (record) => `${record.host}\u0000${record.at}\u0000${record.direction}`;
    const byKey = new Map();
    for (const record of [...existing, ...incoming])
        byKey.set(key(record), record);
    const merged = [...byKey.values()].sort((left, right) => {
        if (left.at === right.at)
            return 0;
        return left.at < right.at ? -1 : 1;
    });
    return merged.slice(Math.max(0, merged.length - SYNC_RECORD_LIMIT));
}
/**
 * Parse a workspace archive-list artifact into branded session ids. The list is
 * the repo's record of which workspace sessions were archived on any machine —
 * a grow-only set, so readers union it into their own registry set. Malformed
 * shapes reject instead of silently hiding sessions.
 * @param text - raw archive-list artifact text.
 * @returns the archived session ids in stored order.
 */
export function parseArchiveList(text) {
    let parsed;
    try {
        parsed = JSON.parse(text);
    }
    catch {
        throw new Error('workspace archive list: not valid JSON');
    }
    if (typeof parsed !== 'object' || parsed === null || Array.isArray(parsed)) {
        throw new Error('workspace archive list: not a JSON object');
    }
    const list = parsed;
    if (list.version !== SYNC_ARCHIVE_VERSION) {
        throw new Error(`workspace archive list: unsupported version ${String(list.version)}`);
    }
    if (!Array.isArray(list.sessionIds)) {
        throw new Error('workspace archive list: sessionIds is not an array');
    }
    const ids = [];
    for (const entry of list.sessionIds) {
        if (typeof entry !== 'string' || !SESSION_ID_PATTERN.test(entry)) {
            throw new Error(`workspace archive list: invalid session id ${JSON.stringify(entry)}`);
        }
        ids.push(SessionId(entry));
    }
    return ids;
}
/** Serialize a workspace archive list canonically: sorted, deduplicated, versioned. */
export function serializeArchiveList(ids) {
    const unique = [...new Set(ids.map(String))].sort();
    return JSON.stringify({ version: SYNC_ARCHIVE_VERSION, sessionIds: unique }) + '\n';
}
/**
 * Merge deletion tombstones by session id. A tombstone is permanent, so the
 * earliest deletion time wins; missing display hints are filled from any later
 * copy. The result is sorted by id so every machine writes the same text.
 * @param groups - tombstone lists from the repo, the local pending queue, etc.
 * @returns the deduplicated list, ordered by id.
 */
export function mergeDeletions(...groups) {
    const byId = new Map();
    const mergeInto = (current, incoming) => {
        const currentTime = Date.parse(current.deletedAt);
        const incomingTime = Date.parse(incoming.deletedAt);
        const earliest = incomingTime < currentTime ? incoming : current;
        const later = incomingTime < currentTime ? current : incoming;
        const workspaceKey = earliest.workspaceKey ?? later.workspaceKey;
        const workspaceName = earliest.workspaceName ?? later.workspaceName;
        const title = earliest.title ?? later.title;
        return {
            id: earliest.id,
            deletedAt: earliest.deletedAt,
            deletedBy: earliest.deletedBy,
            ...(workspaceKey === undefined ? {} : { workspaceKey }),
            ...(workspaceName === undefined ? {} : { workspaceName }),
            ...(title === undefined ? {} : { title }),
        };
    };
    for (const group of groups) {
        for (const entry of group) {
            const key = String(entry.id);
            const current = byId.get(key);
            byId.set(key, current === undefined ? entry : mergeInto(current, entry));
        }
    }
    return [...byId.values()].sort((left, right) => String(left.id) < String(right.id) ? -1 : String(left.id) > String(right.id) ? 1 : 0);
}
/**
 * Parse the repo deletion-tombstone file. Malformed content rejects instead of
 * silently dropping tombstones: forgetting a tombstone would let an old
 * machine resurrect a deleted session.
 * @param text - raw `deletions.json` text.
 * @returns the decoded tombstones, merged and sorted by id.
 */
export function parseDeletions(text) {
    let parsed;
    try {
        parsed = JSON.parse(text);
    }
    catch {
        throw new Error('deletions: not valid JSON');
    }
    if (typeof parsed !== 'object' || parsed === null || Array.isArray(parsed)) {
        throw new Error('deletions: not a JSON object');
    }
    const file = parsed;
    if (file.version !== SYNC_DELETIONS_VERSION) {
        throw new Error(`deletions: unsupported version ${String(file.version)}`);
    }
    if (!Array.isArray(file.deleted)) {
        throw new Error('deletions: deleted is not an array');
    }
    const entries = [];
    for (const raw of file.deleted) {
        if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) {
            throw new Error('deletions: entry is not a JSON object');
        }
        const entry = raw;
        if (typeof entry.id !== 'string' || !SESSION_ID_PATTERN.test(entry.id)) {
            throw new Error(`deletions: invalid session id ${JSON.stringify(entry.id)}`);
        }
        if (!isIsoInstant(entry.deletedAt)) {
            throw new Error(`deletions: invalid deletedAt for ${entry.id}`);
        }
        if (!isNonBlankString(entry.deletedBy)) {
            throw new Error(`deletions: invalid deletedBy for ${entry.id}`);
        }
        if (entry.workspaceKey !== undefined && !isNonBlankString(entry.workspaceKey)) {
            throw new Error(`deletions: invalid workspaceKey for ${entry.id}`);
        }
        if (entry.workspaceName !== undefined && !isNonBlankString(entry.workspaceName)) {
            throw new Error(`deletions: invalid workspaceName for ${entry.id}`);
        }
        if (entry.title !== undefined && typeof entry.title !== 'string') {
            throw new Error(`deletions: invalid title for ${entry.id}`);
        }
        entries.push({
            id: SessionId(entry.id),
            deletedAt: entry.deletedAt,
            deletedBy: entry.deletedBy,
            ...(entry.workspaceKey === undefined ? {} : { workspaceKey: entry.workspaceKey }),
            ...(entry.workspaceName === undefined ? {} : { workspaceName: entry.workspaceName }),
            ...(entry.title === undefined ? {} : { title: entry.title }),
        });
    }
    return mergeDeletions(entries);
}
/** Serialize deletion tombstones canonically: stable field and id order. */
export function serializeDeletions(entries) {
    const deleted = mergeDeletions(entries).map(entry => ({
        id: String(entry.id),
        deletedAt: entry.deletedAt,
        deletedBy: entry.deletedBy,
        ...(entry.workspaceKey === undefined ? {} : { workspaceKey: entry.workspaceKey }),
        ...(entry.workspaceName === undefined ? {} : { workspaceName: entry.workspaceName }),
        ...(entry.title === undefined ? {} : { title: entry.title }),
    }));
    return JSON.stringify({ version: SYNC_DELETIONS_VERSION, deleted }) + '\n';
}
/**
 * Parse this machine's synchronization anchor. Unlike the repo artifacts this
 * file is machine-local recovery state, not shared data: a missing file is the
 * ordinary fresh state (handled by the caller), but an unreadable one is a
 * real fault, because guessing it would decide between publishing this
 * machine's edits and adopting the repo's.
 * @param text - raw state text.
 * @returns the decoded state.
 */
export function parseState(text) {
    let parsed;
    try {
        parsed = JSON.parse(text);
    }
    catch {
        throw new Error('sync state: not valid JSON');
    }
    if (typeof parsed !== 'object' || parsed === null || Array.isArray(parsed)) {
        throw new Error('sync state: not a JSON object');
    }
    const state = parsed;
    if (state.version !== SYNC_STATE_VERSION) {
        throw new Error(`sync state: unsupported version ${String(state.version)}`);
    }
    if (typeof state.firstSeen !== 'boolean') {
        throw new Error('sync state: firstSeen is not a boolean');
    }
    if (!Array.isArray(state.syncedIds)) {
        throw new Error('sync state: syncedIds is not an array');
    }
    if (!Array.isArray(state.ownedIds)) {
        throw new Error('sync state: ownedIds is not an array');
    }
    if (!Array.isArray(state.workspaceKeys)) {
        throw new Error('sync state: workspaceKeys is not an array');
    }
    if (!isNonBlankString(state.host)) {
        throw new Error('sync state: host is not a string');
    }
    if (!isIsoInstant(state.updatedAt)) {
        throw new Error('sync state: updatedAt is not an ISO-8601 instant');
    }
    const ids = (value, label) => value.map(entry => {
        if (typeof entry !== 'string' || !SESSION_ID_PATTERN.test(entry)) {
            throw new Error(`sync state: invalid ${label} id ${JSON.stringify(entry)}`);
        }
        return SessionId(entry);
    });
    const workspaceKeys = state.workspaceKeys.map(raw => {
        if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) {
            throw new Error('sync state: workspace key entry is not a JSON object');
        }
        const assignment = raw;
        if (!isNonBlankString(assignment.workspaceId)) {
            throw new Error('sync state: workspace key entry has no workspaceId');
        }
        if (!isNonBlankString(assignment.key)) {
            throw new Error('sync state: workspace key entry has no key');
        }
        return { workspaceId: assignment.workspaceId, key: assignment.key };
    });
    return {
        firstSeen: state.firstSeen,
        syncedIds: ids(state.syncedIds, 'synced'),
        ownedIds: ids(state.ownedIds, 'owned'),
        workspaceKeys,
        host: state.host,
        updatedAt: state.updatedAt,
    };
}
/** Serialize the machine-local synchronization anchor canonically. */
export function serializeState(state) {
    const unique = (values) => [...new Set(values.map(String))].sort();
    return JSON.stringify({
        version: SYNC_STATE_VERSION,
        firstSeen: state.firstSeen,
        updatedAt: state.updatedAt,
        host: state.host,
        syncedIds: unique(state.syncedIds),
        ownedIds: unique(state.ownedIds),
        workspaceKeys: [...state.workspaceKeys]
            .map(entry => ({ workspaceId: entry.workspaceId, key: entry.key }))
            .sort((left, right) => left.workspaceId < right.workspaceId ? -1 : left.workspaceId > right.workspaceId ? 1 : 0),
    }) + '\n';
}
/**
 * Parse this machine's selection mirror. Machine-local and disposable: losing
 * it is safe (the next cycle adopts the repo's selection), but an unreadable
 * one rejects so the caller can report instead of silently dropping edits.
 * @param text - raw selection-mirror text.
 * @returns the decoded mirror.
 */
export function parseLocalSelection(text) {
    let parsed;
    try {
        parsed = JSON.parse(text);
    }
    catch {
        throw new Error('local selection: not valid JSON');
    }
    if (typeof parsed !== 'object' || parsed === null || Array.isArray(parsed)) {
        throw new Error('local selection: not a JSON object');
    }
    const selection = parsed;
    if (selection.version !== SYNC_LOCAL_SELECTION_VERSION) {
        throw new Error(`local selection: unsupported version ${String(selection.version)}`);
    }
    if (!Array.isArray(selection.sessionIds)) {
        throw new Error('local selection: sessionIds is not an array');
    }
    const sessionIds = selection.sessionIds.map(entry => {
        if (typeof entry !== 'string' || !SESSION_ID_PATTERN.test(entry)) {
            throw new Error(`local selection: invalid session id ${JSON.stringify(entry)}`);
        }
        return SessionId(entry);
    });
    return { sessionIds };
}
/** Serialize the machine-local selection mirror canonically: sorted and deduplicated. */
export function serializeLocalSelection(selection) {
    return JSON.stringify({
        version: SYNC_LOCAL_SELECTION_VERSION,
        sessionIds: [...new Set(selection.sessionIds.map(String))].sort(),
    }) + '\n';
}
/**
 * Decode artifact text to a buffer.
 * @param text - UTF-8 artifact text.
 * @returns the encoded bytes.
 */
export function encodeArtifact(text) {
    return Buffer.from(text, TEXT_ENCODING);
}
/**
 * Decode artifact bytes back to text.
 * @param buffer - UTF-8 artifact bytes.
 * @returns the decoded text.
 */
export function decodeArtifact(buffer) {
    return buffer.toString(TEXT_ENCODING);
}
//# sourceMappingURL=format.js.map