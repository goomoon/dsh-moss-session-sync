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
import { SessionId } from '@deepseek-ai/dsh-session';
import { mkdir, readFile, readdir, rename, rm, rmdir, unlink, writeFile } from 'node:fs/promises';
import { hostname } from 'node:os';
import { basename, dirname, join } from 'node:path';
import { dshHomePath } from '@deepseek-ai/dsh-home-paths';
import { attachmentOriginalAvailable, compareLogs, foldTitle, pendingAttachmentConfirmation, runSyncCycle, } from "./engine.js";
import { PENDING_DELETIONS_NAME, SESSION_ID_PATTERN, deletionsRepoPath, mergeDeletions, parseDeletions, parseLocalSelection, parsePortableSession, parseRecords, parseSelection, parseState, recordsRepoPath, selectionRepoPath, serializeDeletions, serializeLocalSelection, serializeState, sessionRepoPath, } from "./format.js";
import { buildSelectionView } from "./selection.js";
import { GitRepository } from "./git.js";
import { SyncLog } from "./log.js";
import { CONFIG_KEYS, Config, SESSION_SYNC_NAMESPACE, readSettings, validateSessionSyncSettings, } from "./settings.js";
import { withSwitchNotice } from "./switch-notice.js";
import { registerSessionSyncRoutes } from "./routes.js";
import { readSessionConflict, resolveSessionConflict, ConflictBlockedError } from "./conflict.js";
import { attachmentRepoPath, installLocalAttachmentObject, parseAttachmentDecisions, DECISIONS_PATH, PLACEHOLDER_PNG, } from "./attachments.js";
export { Config, DEFAULT_BRANCH, DEFAULT_CLEANUP_KEEP_COMMITS, DEFAULT_CLEANUP_PERIOD_HOURS, DEFAULT_INTERVAL_MINUTES, DEFAULT_STARTUP_SYNC_DELAY_MS, SESSION_SYNC_NAMESPACE, readSettings, validateSessionSyncSettings, } from "./settings.js";
export { assignWorkspaceKey, compareLogs, decideSelectionSync, foldTitle, runSyncCycle } from "./engine.js";
export { buildSelectionView } from "./selection.js";
export { DEFAULT_GIT_RETRY, GitError, GitRepository } from "./git.js";
export { SYNC_LOG_RETENTION_DAYS, SyncLog } from "./log.js";
export { CLEANUP_NOW_PATH, LOGS_PATH, SELECTION_PATH, SESSIONS_PATH, SETTINGS_PATH, STATUS_PATH, SYNC_NOW_PATH, parseSessionRoute, registerSessionSyncRoutes, } from "./routes.js";
export { isSettingsPatch } from "./api.js";
export { MANIFEST_NAME, SELECTION_NAME, SYNC_ARTIFACT_VERSION, SYNC_RECORD_LIMIT, SYNC_SELECTION_VERSION, SYNC_STATE_VERSION, WORKSPACES_DIR, mergeRecords, parseManifest, parseSelection, serializeManifest, serializeSelection, } from "./format.js";
export { SWITCH_NOTICE_PLUGIN, SWITCH_NOTICE_SUMMARY, SWITCH_NOTICE_TEXT, createSwitchNoticeMessage, withSwitchNotice, } from "./switch-notice.js";
/** Error message from any thrown value. */
function messageOf(error) {
    /* v8 ignore next 2 -- cycle failures are always Error instances (git and engine both throw them); the fallback guards foreign throws */
    if (!(error instanceof Error))
        return String(error);
    return error.message;
}
/** Whether the settings hold a remote this machine can synchronize with; manual actions only need this. */
function hasRemote(settings) {
    return settings.remote.trim().length > 0;
}
/** Whether automatic synchronization is armed (the switch is on and a remote exists). */
function autoSyncArmed(settings) {
    return settings.enabled && hasRemote(settings);
}
/**
 * Validate one session id from a web request before it reaches a file path.
 * `SESSION_ID_PATTERN` is imported from `./format.ts` rather than duplicated
 * here, so the web API and the repo reader can never disagree about which ids
 * are legal.
 * @param id - the raw request parameter.
 * @returns the branded id.
 */
function requireSessionId(id) {
    if (!SESSION_ID_PATTERN.test(id))
        throw new Error(`dsh-moss-session-sync: invalid session id '${id}'`);
    return SessionId(id);
}
/** Whether a value is a plain data object the settings document merges field by field. */
function isPlainObject(value) {
    if (typeof value !== 'object' || value === null || Array.isArray(value))
        return false;
    const proto = Object.getPrototypeOf(value);
    return proto === Object.prototype || proto === null;
}
/** Layer `over` onto `under` the way the settings document does: plain objects merge, every other value replaces. */
function mergeLayers(under, over) {
    if (!isPlainObject(under) || !isPlainObject(over))
        return over;
    const merged = { ...under };
    for (const [key, value] of Object.entries(over))
        merged[key] = mergeLayers(merged[key], value);
    return merged;
}
/**
 * The service. Reads its live configuration from the `session-sync` profile
 * entry's Config, reschedules the automatic timer on every committed config
 * change, and serializes cycles through a single in-flight promise so a timer
 * tick and a manual request can never interleave two git sessions.
 */
export class SessionSyncService extends Service {
    config;
    static inject = ['settings', 'sessionPersistence'];
    static Config = Config;
    timer;
    inflight;
    /** ISO-8601 start of the in-flight cycle, cleared when it settles. */
    cycleStartedAt;
    /** Per-session sync state shown by the sidebar row dot. */
    sessionStates = new Map();
    /** In-flight git-space cleanup pass; cycles skip their due check while one runs. */
    cleanupInflight;
    /**
     * This machine's selection, cached for the synchronous status view and the
     * row menu. Loaded lazily from `selection.json`; every mutation goes through
     * {@link persistSelection}, so the cache never lags a write.
     */
    cachedSelection;
    /** Lazy one-time selection load shared by concurrent readers. */
    selectionLoaded;
    /** Serialized machine-local writes so concurrent edits cannot interleave. */
    localWrite = Promise.resolve();
    repoReady = false;
    lastSyncAt;
    lastError;
    lastErrorAt;
    lastRun = {
        imported: 0, pushed: 0, tombstones: 0, localDeleted: 0, localDeletePending: 0,
        deleted: 0, deletedUnselected: 0, adopted: 0, dropped: 0, conflicts: [],
    };
    /** Repo workspaces whose selected sessions the last cycle could not place. */
    pendingWorkspaces = [];
    /** Set when a selection edit lands mid-cycle, so one more pass publishes it. */
    relaunchRequested = false;
    /** Epoch ms of the last completed cleanup pass (drives the period check). */
    lastCleanupAt;
    /** Outcome of the last completed cleanup pass. */
    lastCleanup;
    /** Message of the last cleanup failure, when one occurred. */
    cleanupError;
    /** ISO-8601 instant the last cleanup failure occurred, when one did. */
    cleanupErrorAt;
    /**
     * This machine's session-sync directory under the harness home, resolved
     * once: the repository, the switch-notice marks, and the cycle log all live
     * under it, and a running service keeps the home it started in.
     */
    home = dshHomePath('moss-session-sync');
    /** The cycle log (per-day JSONL under the harness home, 3-day window). */
    syncLog = new SyncLog(join(this.home, 'logs'));
    /** Session ids this machine imported and has not noticed yet (switch-notice marks). */
    pendingSwitchNotices = new Set();
    /** Lazy one-time load of the persisted marks file (awaited before the first review). */
    marksLoaded;
    /** Serialized marks persistence so concurrent writes cannot interleave. */
    marksWrite = Promise.resolve();
    /** Image choices collected from the confirmation dialog for the next cycle. */
    pendingAttachmentDecisions = { version: 1, images: {} };
    /** Image refs listed by the last pending-images call, used to guard preview reads. */
    previewableAttachments = new Map();
    /** @param ctx - plugin context. */
    constructor(ctx, config) {
        super(ctx, 'sessionSync');
        this.config = config;
    }
    /** Validate the resolved config, arm the timer plus startup pull, and serve the web API when a web server exists. */
    [Service.init]() {
        const fiber = this.ctx.fiber;
        // Hook closures below outlive this call and must reach the activation
        // helper without depending on `this`.
        const service = this;
        // A stored section the schema accepts but these rules reject fails the
        // plugin at load, the way the removed namespace registration did.
        validateSessionSyncSettings(this.getSettings());
        // This plugin ships its own settings page; suppress the generated one.
        this.ctx.effect(() => this.ctx.settings.configure({ auto: false }, fiber), 'sessionSync.settingsPage');
        // The browser page reaches status, manual actions, and the cycle log over
        // this plugin's own routes. `inject` waits for the optional web server, so
        // a composition that mounts one after this row still gets them; a headless
        // composition simply never runs the callback.
        this.ctx.inject(['webServer'], (child) => {
            const webServer = child.get('webServer');
            /* v8 ignore next -- the injected fiber is created only while the service is available */
            if (webServer === undefined)
                return;
            child.effect(() => registerSessionSyncRoutes(webServer, this), 'sessionSync.webApi');
        });
        // Switch notice: review every pre-step for the first real user chat of a
        // session this machine imported. The listener is disposed with the context.
        this.ctx.on('agent/pre-step', async ({ agent, messages, signal }, next) => {
            const decision = await next();
            if (decision.kind === 'reject' || signal.aborted)
                return decision;
            // The moment a turn starts the log is open, so the row reads「回合进行中」.
            this.sessionStates.set(String(agent.session.id), 'unclosed');
            this.persistSessionStates();
            await this.marksReady();
            const reviewed = withSwitchNotice(this.pendingSwitchNotices, agent, messages, decision);
            if (reviewed.consumed) {
                this.pendingSwitchNotices.delete(String(agent.session.id));
                await this.persistSwitchMarks();
            }
            return reviewed.decision;
        });
        // A closed turn is no longer「进行中」but its events are not in the repo yet.
        const anyCtx = this.ctx;
        anyCtx.on('agent/turn-stopping', ({ agent }) => {
            const id = agent?.session?.id;
            if (id !== undefined) {
                this.sessionStates.set(String(id), 'pending');
                this.persistSessionStates();
            }
        });
        // The Loader commits a live edit into the Config references without
        // remounting this plugin; the recomputed section re-arms the timers.
        this.ctx.on('loader/volatile-update', () => { this.activate(this.getSettings()); });
        // Every write path (the settings page, the profile document, the legacy
        // settings.yaml import) resolves the candidate config before persisting
        // it; the rules a schema cannot express are enforced here, so a refused
        // write never reaches the profile document. Once the write is accepted the
        // timers are re-armed from the committed section — that is what makes
        // flipping the master switch in the settings page start automatic syncing
        // without a restart.
        this.ctx.on('internal/config', function (_owner, next) {
            const candidate = next();
            // The harness resolves every row's config through this waterfall without
            // handing the listener its own fiber, so identify this plugin's section
            // by shape: only a candidate whose keys all belong to this plugin's schema
            // is covered by these cross-field rules.
            if (candidate === null || typeof candidate !== 'object')
                return candidate;
            const keys = Object.keys(candidate);
            if (keys.length === 0 || !keys.every(key => CONFIG_KEYS.has(key)))
                return candidate;
            // The hook runs while the volatile references still hold the old values,
            // so the section this write produces is read from the candidate itself.
            const resolved = readSettings(Config(candidate));
            validateSessionSyncSettings(resolved);
            service.activate(resolved);
            return candidate;
        });
        this.ctx.effect(() => {
            // Enforce the log retention window once at startup; later accesses re-prune.
            void this.syncLog.prune().catch(error => {
                /* v8 ignore next -- real prune faults warn and leave the window to the next access */
                this.ctx.logger.warn(`session sync: log prune failed: ${messageOf(error)}`);
            });
            this.activate(this.getSettings());
            const startup = setTimeout(() => {
                if (autoSyncArmed(this.getSettings()))
                    this.launchIfIdle();
            }, this.config.startupSyncDelayMs);
            return () => {
                clearInterval(this.timer);
                clearTimeout(startup);
            };
        }, 'sessionSync.lifecycle');
    }
    /** Whether the mounted settings provider accepts writes (web API surface). */
    get settingsWritable() {
        return this.ctx.settings.writable;
    }
    /** The resolved settings section (web API surface). */
    getSettings() {
        return readSettings(this.config);
    }
    /** Merge one plain-object patch into the settings section; the host re-validates and a refused write rejects (web API surface). */
    async updateSettings(patch) {
        // Schema first (types, ranges, defaults), then the cross-field rules, so a
        // malformed patch is refused with the schema's own message.
        const merged = mergeLayers(this.getSettings(), patch);
        validateSessionSyncSettings(readSettings(Config(merged)));
        await this.ctx.settings.update(SESSION_SYNC_NAMESPACE, patch);
    }
    /** Current status view (no I/O). */
    status() {
        const settings = this.getSettings();
        return {
            configured: hasRemote(settings),
            repoReady: this.repoReady,
            running: this.inflight !== undefined,
            sessionStates: Object.fromEntries([...this.sessionStates].filter(([id]) => this.cachedSelection?.has(id) ?? false)),
            selectedIds: [...(this.cachedSelection ?? [])].map(String),
            ...this.cycleStartedAt !== undefined ? { cycleStartedAt: this.cycleStartedAt } : {},
            syncedCount: this.cachedSelection?.size ?? 0,
            pending: this.pendingWorkspaces.map(entry => ({ ...entry, sessionIds: [...entry.sessionIds] })),
            ...this.lastSyncAt !== undefined ? { lastSyncAt: this.lastSyncAt } : {},
            ...this.lastError !== undefined ? { lastError: this.lastError } : {},
            ...this.lastErrorAt !== undefined ? { lastErrorAt: this.lastErrorAt } : {},
            lastRun: { ...this.lastRun, conflicts: [...this.lastRun.conflicts] },
            ...this.lastCleanup !== undefined ? { lastCleanup: { ...this.lastCleanup } } : {},
            ...this.cleanupError !== undefined ? { cleanupError: this.cleanupError } : {},
            ...this.cleanupErrorAt !== undefined ? { cleanupErrorAt: this.cleanupErrorAt } : {},
        };
    }
    /**
     * Recent cycle-log records, newest first. Reading prunes the retention
     * window, so expired days never contribute records.
     * @param limit - maximum record count (web API surface).
     */
    async logs(limit = 200) {
        return this.syncLog.read(limit);
    }
    /**
     * Run one cycle on demand. A cycle already in flight is awaited, not
     * duplicated; an unconfigured plugin records the reason on the status view
     * instead of running.
     * @returns the status view after the cycle settles.
     */
    async syncNow(imageDecisions) {
        if (imageDecisions !== undefined) {
            for (const [id, mode] of Object.entries(imageDecisions)) {
                if (mode === 'original' || mode === 'placeholder') {
                    this.pendingAttachmentDecisions.images[id] = { mode };
                }
            }
        }
        if (!hasRemote(this.getSettings())) {
            this.lastError = 'session sync has no configured remote';
            this.lastErrorAt = new Date().toISOString();
            await this.logEntry({ time: this.lastErrorAt, kind: 'failure', error: this.lastError });
            return this.status();
        }
        this.launchIfIdle();
        await this.inflight;
        return this.status();
    }
    /**
     * Read one selected session's local/cloud conflict preview.
     * @param id - session id (web API surface).
     */
    async conflict(id) {
        if (this.inflight !== undefined)
            await this.inflight;
        const key = await this.sessionKey(id);
        if (key === undefined)
            throw new ConflictBlockedError('该会话不在当前同步选择中');
        return readSessionConflict(this.engineDeps(), key, SessionId(id));
    }
    /**
     * Resolve one session conflict by keeping the whole local or cloud version.
     * @param id - session id (web API surface).
     * @param input - chosen side and the fingerprints of the previewed versions.
     */
    async resolveConflict(id, input) {
        if (this.inflight !== undefined)
            await this.inflight;
        const key = await this.sessionKey(id);
        if (key === undefined)
            throw new ConflictBlockedError('该会话不在当前同步选择中');
        const result = await resolveSessionConflict(this.engineDeps(), {
            key, id: SessionId(id), choice: input.choice,
            localFingerprint: input.localFingerprint, remoteFingerprint: input.remoteFingerprint,
        });
        this.sessionStates.set(id, 'synced');
        this.lastRun = {
            ...this.lastRun,
            conflicts: this.lastRun.conflicts.filter(path => !path.includes(id)),
        };
        this.persistSessionStates();
        return result;
    }
    /**
     * Images carried by selected local sessions that still have no recorded
     * original/placeholder decision. They are shown before a manual sync.
     */
    async pendingImages() {
        if (this.inflight !== undefined)
            await this.inflight;
        const ids = [...await this.selectionIds()];
        const entries = await this.readRepoSelection();
        const entryById = new Map(entries.map(entry => [String(entry.id), entry]));
        const repoText = await this.repoFilesystem().readRepoFile(DECISIONS_PATH);
        const decisions = parseAttachmentDecisions(repoText);
        const deps = this.engineDeps();
        const groups = new Map();
        const sessionIdsByImage = new Map();
        const previewable = new Map();
        for (const id of ids) {
            let events;
            try {
                const handle = await this.ctx.sessionPersistence.open(SessionId(id), 'read');
                try {
                    events = (await handle.read()).events;
                }
                finally {
                    await handle.close();
                }
            }
            catch {
                continue;
            }
            const entry = entryById.get(id);
            const key = entry?.key;
            if (key === undefined)
                continue;
            const remoteText = await this.repoFilesystem().readRepoFile(sessionRepoPath(key, SessionId(id)));
            if (remoteText !== undefined) {
                try {
                    const relation = compareLogs(events, parsePortableSession(remoteText, key).events);
                    // A cloud version that already equals or extends local needs no push.
                    // Divergent sessions are included as well: resolving a conflict to
                    // the local side re-uses these choices, and a missing decision must
                    // never be silently defaulted during resolution.
                    if (relation === 'equal' || relation === 'local-prefix')
                        continue;
                }
                catch {
                    // An unparsable remote artifact is treated as export-needed.
                }
            }
            const refs = await pendingAttachmentConfirmation(deps, events, decisions);
            if (refs.length === 0)
                continue;
            const images = [];
            for (const ref of refs) {
                previewable.set(ref.attachmentId, ref);
                const originalAvailable = await attachmentOriginalAvailable(deps, ref);
                const image = {
                    attachmentId: ref.attachmentId,
                    ...ref.name !== undefined ? { name: ref.name } : {},
                    mediaType: ref.mediaType,
                    bytes: ref.bytes,
                    placeholderBytes: PLACEHOLDER_PNG.byteLength,
                    width: ref.width,
                    height: ref.height,
                    originalAvailable,
                    sessionIds: [],
                };
                images.push(image);
                const owners = sessionIdsByImage.get(ref.attachmentId) ?? [];
                if (!owners.includes(id))
                    owners.push(id);
                sessionIdsByImage.set(ref.attachmentId, owners);
            }
            groups.set(id, {
                sessionId: id,
                title: foldTitle(events) || entry?.title || '',
                images,
            });
        }
        for (const group of groups.values()) {
            for (const image of group.images)
                image.sessionIds = [...(sessionIdsByImage.get(image.attachmentId) ?? [group.sessionId])];
        }
        this.previewableAttachments = previewable;
        // A pending-image session must not look green. Conflict keeps priority and
        // other confirmed sessions are left to the next cycle's outcome.
        for (const [id] of groups) {
            if (this.sessionStates.get(id) !== 'conflict')
                this.sessionStates.set(id, 'awaiting-images');
        }
        for (const [id, state] of this.sessionStates) {
            if (state === 'awaiting-images' && !groups.has(id) && ids.includes(id)) {
                this.sessionStates.set(id, 'pending');
            }
        }
        this.persistSessionStates();
        return { sessions: [...groups.values()] };
    }
    /**
     * Read a preview image for the attachment-confirmation dialog. Only images
     * listed by the most recent pending-images call are readable.
     * @param id - original attachment id.
     * @param variant - original bytes or the bundled placeholder image.
     * @returns image bytes and media type, or `undefined` when not permitted.
     */
    async attachmentPreview(id, variant) {
        if (this.inflight !== undefined)
            await this.inflight;
        const ref = this.previewableAttachments.get(id);
        if (ref === undefined)
            return undefined;
        if (variant === 'placeholder')
            return { bytes: PLACEHOLDER_PNG, mediaType: 'image/png' };
        const fs = this.repoFilesystem();
        const local = await fs.readLocalAttachment(id);
        const bytes = local ?? await fs.readRepoBytes(attachmentRepoPath(id));
        if (bytes === undefined)
            return undefined;
        return { bytes, mediaType: ref.mediaType };
    }
    /** Repo key for one selected session id. */
    async sessionKey(id) {
        const entries = await this.readRepoSelection();
        return entries.find(entry => String(entry.id) === id)?.key;
    }
    /** Build the engine dependency bundle shared by cycles and conflict resolution. */
    engineDeps() {
        const settings = this.getSettings();
        const repository = new GitRepository(this.repoDir());
        const workspacePort = this.workspacePort();
        const projectionCachePort = this.projectionCachePort();
        return {
            settings,
            persistence: this.persistencePort(),
            ...workspacePort === undefined ? {} : { workspaces: workspacePort },
            ...projectionCachePort === undefined ? {} : { projectionCache: projectionCachePort },
            fs: this.repoFilesystem(),
            git: {
                ensure: () => repository.ensure(settings.remote, settings.branch),
                fetch: () => repository.fetch(settings.branch),
                resetHard: () => repository.resetHard(),
                addAll: () => repository.addAll(),
                commit: message => repository.commit(message),
                push: () => repository.push(settings.branch),
            },
            logger: this.ctx.logger,
            isSessionRunning: id => this.isSessionRunning(id),
        };
    }
    /** Whether the agent for one session is currently running a turn. */
    isSessionRunning(id) {
        try {
            const agents = this.ctx.get('agents');
            return agents?.get?.(id)?.status === 'running';
        }
        catch {
            return false;
        }
    }
    /**
     * Run one git-space cleanup pass on demand, answering the fresh status
     * view. A sync cycle in flight is awaited first (both drive the same
     * worktree); an unconfigured plugin records the reason instead of running.
     * @returns the status view after the pass settles.
     */
    async cleanupNow() {
        if (!hasRemote(this.getSettings())) {
            this.cleanupError = 'session sync has no configured remote';
            this.cleanupErrorAt = new Date().toISOString();
            await this.logEntry({ time: this.cleanupErrorAt, kind: 'failure', error: `git-space cleanup failed: ${this.cleanupError}` });
            return this.status();
        }
        if (this.inflight !== undefined)
            await this.inflight;
        await this.runCleanupPass();
        return this.status();
    }
    /**
     * Arm or disarm every automatic entry from one resolved section: the cycle
     * timer follows the cadence, and the pin watchdog runs whenever automatic
     * sync is on. A plugin whose composition starts disabled arms nothing, so
     * this is also what a settings write calls — enabling the switch in the
     * page has to start automatic syncing, not wait for a restart.
     * @param settings - the resolved section to arm from.
     */
    activate(settings) {
        this.reschedule(settings);
        // Paint the sidebar dots from the last run's cache before the first cycle.
        void this.loadSessionStates();
    }
    /** Re-arm the automatic timer from the current settings. */
    reschedule(settings) {
        clearInterval(this.timer);
        this.timer = undefined;
        if (!autoSyncArmed(settings))
            return;
        this.timer = setInterval(() => { this.launchIfIdle(); }, settings.intervalMinutes * 60_000);
    }
    /** Path of the per-session state cache under the harness home. */
    sessionStatesPath() {
        return join(this.home, 'session-states.json');
    }
    /** Read the cache written by the last run (missing file is not an error). */
    async loadSessionStates() {
        try {
            const raw = JSON.parse(await readFile(this.sessionStatesPath(), 'utf8'));
            for (const [id, value] of Object.entries(raw.states ?? {})) {
                if (value === 'synced' || value === 'pending' || value === 'unclosed' || value === 'error'
                    || value === 'conflict' || value === 'awaiting-images') {
                    this.sessionStates.set(id, value);
                }
            }
        }
        catch {
            // A missing or unreadable cache only costs the first paint; the next cycle rewrites it.
        }
        await this.refreshConflictStates();
    }
    /**
     * Paint conflicts that already exist in the repo (for example after an
     * upgrade, or when another machine pushed while this one was closed) before
     * the next synchronization cycle runs.
     */
    async refreshConflictStates() {
        try {
            const entries = await this.readRepoSelection();
            if (entries.length === 0)
                return;
            const root = join(this.repoDir(), 'conflicts');
            let changed = false;
            for (const entry of entries) {
                const id = String(entry.id);
                const files = await readdir(join(root, entry.key)).catch(() => []);
                const hasCopy = files.some(name => name.startsWith(`${id}-`) && name.endsWith('.jsonl'));
                const wasConflict = this.sessionStates.get(id) === 'conflict';
                if (!hasCopy && !wasConflict)
                    continue;
                // A conflict copy alone is not proof of a conflict: the logs may have
                // converged since it was written. Re-compare before painting the state.
                const local = await this.persistencePort().inspect(SessionId(id));
                const remoteText = await this.repoFilesystem().readRepoFile(sessionRepoPath(entry.key, SessionId(id)));
                let relation;
                if (local !== undefined && remoteText !== undefined) {
                    try {
                        const remote = parsePortableSession(remoteText, local.meta.cwd ?? '');
                        relation = compareLogs(local.events, remote.events);
                    }
                    catch {
                        relation = undefined;
                    }
                }
                if (relation === 'divergent') {
                    this.sessionStates.set(id, 'conflict');
                    changed = true;
                }
                else if (wasConflict) {
                    this.sessionStates.set(id, relation === 'equal' ? 'synced' : 'pending');
                    changed = true;
                }
            }
            if (changed)
                this.persistSessionStates();
        }
        catch {
            // Conflict state refresh is best-effort; the next cycle recomputes it.
        }
    }
    /** Persist the states so the next start paints before its first cycle. */
    persistSessionStates() {
        const payload = JSON.stringify({ version: 1, states: Object.fromEntries(this.sessionStates) });
        void mkdir(this.home, { recursive: true })
            .then(() => writeFile(this.sessionStatesPath(), payload))
            .catch(() => { });
    }
    /** Path of this machine's selection mirror under the harness home. */
    selectionPath() {
        return join(this.home, 'selection.json');
    }
    /** Path of this machine's synchronization anchor under the harness home. */
    statePath() {
        return join(this.home, 'state.json');
    }
    /** Path of this machine's not-yet-pushed deletion queue. */
    pendingDeletionsPath() {
        return join(this.home, PENDING_DELETIONS_NAME);
    }
    /** Write one machine-local file, serializing concurrent writes (fail-soft). */
    writeLocal(path, text) {
        this.localWrite = this.localWrite.then(async () => {
            try {
                await mkdir(dirname(path), { recursive: true });
                await writeFile(path, text, 'utf8');
            }
            catch (error) {
                /* v8 ignore next -- real filesystem faults warn and keep the in-memory state */
                this.ctx.logger.warn(`session sync: failed to persist ${path}: ${messageOf(error)}`);
            }
        });
        return this.localWrite;
    }
    /** Write one machine-local file and surface failures to the caller (used for tombstones). */
    writeLocalStrict(path, text) {
        const operation = this.localWrite.then(async () => {
            await mkdir(dirname(path), { recursive: true });
            await writeFile(path, text, 'utf8');
        });
        this.localWrite = operation.catch(() => { });
        return operation;
    }
    /** Read this machine's unsynced deletion tombstones. A corrupt queue is an error, not empty. */
    async readPendingDeletions() {
        let text;
        try {
            text = await readFile(this.pendingDeletionsPath(), 'utf8');
        }
        catch (error) {
            if (error.code === 'ENOENT')
                return [];
            throw error;
        }
        return parseDeletions(text);
    }
    /** Persist this machine's unsynced deletion tombstones. */
    writePendingDeletions(entries) {
        return this.writeLocalStrict(this.pendingDeletionsPath(), serializeDeletions(entries));
    }
    /** Read one machine-local JSON file; a missing file is the ordinary fresh state. */
    async readLocal(path, parse) {
        try {
            return parse(await readFile(path, 'utf8'));
        }
        catch (error) {
            if (error.code === 'ENOENT')
                return undefined;
            this.ctx.logger.warn(`session sync: failed to load ${path}: ${messageOf(error)}`);
            return undefined;
        }
    }
    /**
     * This machine's selection, from the in-memory cache when it is loaded.
     * Concurrent first readers share one load.
     * @returns the selected session ids.
     */
    selectionIds() {
        if (this.cachedSelection !== undefined)
            return Promise.resolve(this.cachedSelection);
        this.selectionLoaded ??= (async () => {
            const stored = await this.readLocal(this.selectionPath(), parseLocalSelection);
            const loaded = new Set((stored?.sessionIds ?? []).map(String));
            this.cachedSelection = loaded;
            return loaded;
        })();
        return this.selectionLoaded;
    }
    /** Persist this machine's selection and refresh the cache (web API + engine surface). */
    async persistSelection(ids) {
        const sorted = [...ids].sort();
        this.cachedSelection = new Set(sorted);
        this.selectionLoaded = Promise.resolve(this.cachedSelection);
        await this.writeLocal(this.selectionPath(), serializeLocalSelection({
            sessionIds: sorted.map(raw => SessionId(raw)),
        }));
    }
    /** Read this machine's synchronization anchor (engine surface). */
    readState() {
        return this.readLocal(this.statePath(), parseState);
    }
    /** Persist this machine's synchronization anchor (engine surface). */
    writeState(state) {
        return this.writeLocal(this.statePath(), serializeState(state));
    }
    /** Read this machine's selection mirror (engine surface). */
    readLocalSelection() {
        return this.readLocal(this.selectionPath(), parseLocalSelection);
    }
    /**
     * Persist the selection the engine applied, keeping the in-memory cache in
     * step so the row menu and status view never lag the disk.
     * @param selection - the mirror to store.
     */
    async writeLocalSelection(selection) {
        this.cachedSelection = new Set(selection.sessionIds.map(String));
        this.selectionLoaded = Promise.resolve(this.cachedSelection);
        await this.writeLocal(this.selectionPath(), serializeLocalSelection(selection));
    }
    /** The repo's selection snapshot, when the worktree carries one. */
    async readRepoSelection() {
        const text = await this.repoFilesystem().readRepoFile(selectionRepoPath());
        if (text === undefined)
            return [];
        try {
            return parseSelection(text).entries;
        }
        catch (error) {
            /* v8 ignore next 2 -- a malformed snapshot is reported by the next cycle; the view shows what it can */
            this.ctx.logger.warn(`session sync: failed to read the repo selection: ${messageOf(error)}`);
            return [];
        }
    }
    /** One session's stored records, oldest first (empty when none or unreadable). */
    async readRecords(key, id) {
        const text = await this.repoFilesystem().readRepoFile(recordsRepoPath(key, SessionId(id)));
        if (text === undefined)
            return [];
        try {
            return parseRecords(text).records;
        }
        catch (error) {
            /* v8 ignore next 2 -- a malformed record file only costs the dialog its history */
            this.ctx.logger.warn(`session sync: failed to read records for ${id}: ${messageOf(error)}`);
            return [];
        }
    }
    /** Titles read from the projection cache, keyed by session id (no log I/O). */
    cachedTitles(headers) {
        const titles = new Map();
        const projections = this.ctx.get('sessionProjections');
        if (projections === undefined)
            return titles;
        for (const header of headers) {
            const values = projections.getProjectionsFromCache(header, ['title'], {
                acceptLowerFormatVersion: true,
            })?.values;
            const title = values?.title;
            if (typeof title === 'string' && title.length > 0)
                titles.set(String(header.id), title);
        }
        return titles;
    }
    /**
     * The selection tree the settings page renders: workspaces → sessions, plus
     * the pending list. Built on demand from the worktree's snapshot, this
     * machine's selection, the workspace registry, and the projection cache —
     * never from the cycle's result, so it is correct before the first cycle.
     */
    async selection() {
        const entries = await this.readRepoSelection();
        const localIds = [...await this.selectionIds()];
        const registry = this.ctx.get('workspaceRegistry');
        const workspaces = registry?.list() ?? [];
        const headers = (await this.ctx.sessionPersistence.list()).map(snapshot => snapshot.header);
        const heldIds = new Set(headers.map(header => String(header.id)));
        const localTitles = this.cachedTitles(headers);
        const keyById = new Map(entries.map(entry => [String(entry.id), entry.key]));
        const recordsBySession = new Map();
        for (const id of new Set([...entries.map(entry => String(entry.id)), ...localIds])) {
            const key = keyById.get(id);
            if (key === undefined)
                continue;
            recordsBySession.set(id, await this.readRecords(key, id));
        }
        // A locally selected session with no repo entry yet is grouped by the
        // local workspace that holds it, so it shows up before its first push.
        const localPlacement = new Map();
        const known = new Set(keyById.keys());
        for (const id of localIds) {
            if (known.has(id))
                continue;
            const header = headers.find(candidate => String(candidate.id) === id);
            if (header?.cwd === undefined || registry === undefined)
                continue;
            const workspace = await registry.resolveByPath(header.cwd);
            if (workspace !== undefined)
                localPlacement.set(id, workspace.title);
        }
        const input = {
            entries,
            localIds,
            workspaceTitles: workspaces.map(workspace => workspace.title),
            heldIds,
            localTitles,
            localPlacement,
            records: id => recordsBySession.get(id) ?? [],
        };
        return buildSelectionView(input);
    }
    /**
     * Select one session for synchronization and start a cycle at once, so the
     * user's click is the trigger instead of a timer tick.
     * @param id - the session id from the row menu.
     * @returns the fresh selection tree.
     */
    async selectSession(id) {
        const sessionId = requireSessionId(id);
        if (await this.isTombstoned(sessionId)) {
            throw new Error(`session-sync: session '${id}' was permanently deleted and cannot be synchronized again`);
        }
        if (await this.ctx.sessionPersistence.stat(sessionId) === undefined) {
            throw new Error(`session-sync: this machine does not hold session '${id}'`);
        }
        const ids = new Set(await this.selectionIds());
        if (!ids.has(String(sessionId))) {
            ids.add(String(sessionId));
            await this.persistSelection(ids);
            if (hasRemote(this.getSettings()))
                this.requestCycle();
        }
        return this.selection();
    }
    /** Whether a permanent deletion tombstone (repo or local queue) forbids this id. */
    async isTombstoned(id) {
        const repoText = await this.repoFilesystem().readRepoFile(deletionsRepoPath());
        const repoEntries = repoText === undefined ? [] : parseDeletions(repoText);
        const pending = await this.readPendingDeletions();
        return mergeDeletions(repoEntries, pending).some(entry => String(entry.id) === String(id));
    }
    /**
     * Close synchronization for one session. It leaves the shared selection, so
     * every machine stops syncing it; the local session file is never touched.
     * @param id - the session id from the row menu.
     * @returns the fresh selection tree.
     */
    async closeSession(id) {
        const sessionId = requireSessionId(id);
        const ids = new Set(await this.selectionIds());
        if (ids.has(String(sessionId))) {
            ids.delete(String(sessionId));
            await this.persistSelection(ids);
            if (hasRemote(this.getSettings()))
                this.requestCycle();
        }
        return this.selection();
    }
    /**
     * Remove one selected session from the shared synchronization collection.
     * The local conversation is kept; the shared snapshot removal teaches every
     * machine to drop the session from its own sync set, and the next cycles
     * clean the repo artifacts, records, conflicts, and exclusive attachments.
     * @param id - the session id from the row menu or selection tree.
     * @returns the action result, including whether the shared cleanup is pending.
     */
    async removeFromSync(id) {
        const sessionId = requireSessionId(id);
        const localIds = await this.selectionIds();
        const entries = await this.readRepoSelection();
        const selected = localIds.has(String(sessionId))
            || entries.some(entry => String(entry.id) === String(sessionId));
        if (!selected) {
            throw new Error('session-sync: this session is not in the synchronization collection');
        }
        const ids = new Set(localIds);
        if (ids.delete(String(sessionId)))
            await this.persistSelection(ids);
        if (hasRemote(this.getSettings())) {
            this.requestCycle();
            await this.waitForCycles();
        }
        const remaining = await this.readRepoSelection();
        const pendingRemote = !hasRemote(this.getSettings())
            || remaining.some(entry => String(entry.id) === String(sessionId));
        return {
            id: String(sessionId),
            action: 'remove-sync',
            removed: true,
            deleted: false,
            localDeleted: false,
            localDeletePending: false,
            pendingRemote,
            tombstoneWritten: false,
        };
    }
    /**
     * Standard delete-session action. It always writes a durable tombstone, so a
     * session that is not currently in sync can still be deleted on another
     * machine whose sync set was stale. If the session is selected, it also
     * leaves the shared selection and lets the next cycle clean the repo; the
     * local session is deleted now when safe, or after it is closed.
     * @param id - the session id from the row menu or selection tree.
     * @returns the action result and any deferred-deletion reason.
     */
    async deleteSession(id) {
        const sessionId = requireSessionId(id);
        const entries = await this.readRepoSelection();
        const localIds = await this.selectionIds();
        const entry = entries.find(candidate => String(candidate.id) === String(sessionId));
        const selected = localIds.has(String(sessionId)) || entry !== undefined;
        const headers = (await this.ctx.sessionPersistence.list()).map(snapshot => snapshot.header);
        const header = headers.find(candidate => String(candidate.id) === String(sessionId));
        const title = header === undefined ? entry?.title : this.cachedTitles([header]).get(String(sessionId)) ?? entry?.title;
        const existed = await this.hasLocalSession(sessionId);
        const pending = mergeDeletions(await this.readPendingDeletions(), [{
                id: sessionId,
                deletedAt: new Date().toISOString(),
                deletedBy: hostname(),
                ...(entry === undefined ? {} : { workspaceKey: entry.key, workspaceName: entry.workspaceName }),
                ...(title === undefined ? {} : { title }),
            }]);
        await this.writePendingDeletions(pending);
        const ids = new Set(localIds);
        if (ids.delete(String(sessionId)))
            await this.persistSelection(ids);
        // Let an already-running cycle finish before touching the local directory;
        // then trigger one that sees the new tombstone.
        await this.waitForCycles();
        let deferredReason;
        const local = await this.deleteLocalSessionSafely(sessionId);
        if (!local.done)
            deferredReason = local.reason;
        if (hasRemote(this.getSettings())) {
            this.requestCycle();
            await this.waitForCycles();
        }
        const localPresent = await this.hasLocalSession(sessionId);
        if (localPresent && deferredReason === undefined) {
            deferredReason = this.ctx.get('sessions')?.get(sessionId) !== undefined
                ? 'session-open'
                : 'session-running';
        }
        const pendingAfter = await this.readPendingDeletions();
        const stillPendingRemote = pendingAfter.some(candidate => String(candidate.id) === String(sessionId));
        return {
            id: String(sessionId),
            action: 'delete-session',
            removed: selected,
            deleted: !localPresent,
            localDeleted: existed && !localPresent,
            localDeletePending: localPresent,
            pendingRemote: stillPendingRemote || !hasRemote(this.getSettings()),
            ...(deferredReason === undefined ? {} : { localDeferredReason: deferredReason }),
            tombstoneWritten: true,
        };
    }
    /** Whether this machine still stores a session with this id. */
    async hasLocalSession(id) {
        try {
            return await this.ctx.sessionPersistence.stat(id) !== undefined;
        }
        catch {
            // An unreadable session is treated as present so the UI never claims a
            // deletion that could not be verified.
            return true;
        }
    }
    /**
     * Delete one local session directory when it is neither open nor running.
     * @returns done=true when the session is gone, else the reason it was deferred.
     */
    async deleteLocalSessionSafely(id) {
        if (this.ctx.get('sessions')?.get(id) !== undefined)
            return { done: false, reason: 'session-open' };
        if (this.isSessionRunning(id))
            return { done: false, reason: 'session-running' };
        const outcome = await this.persistencePort().deleteSession?.(id);
        if (outcome === 'deleted' || outcome === 'absent')
            return { done: true };
        return {
            done: false,
            reason: this.ctx.get('sessions')?.get(id) !== undefined ? 'session-open' : 'session-running',
        };
    }
    /** Wait for cycles already launched (including a relaunch from a selection edit). */
    async waitForCycles() {
        for (let attempt = 0; attempt < 20; attempt += 1) {
            const cycle = this.inflight;
            if (cycle === undefined) {
                if (this.relaunchRequested) {
                    this.launchIfIdle();
                    await new Promise(resolve => setTimeout(resolve, 0));
                    continue;
                }
                return;
            }
            try {
                await cycle;
            }
            catch {
                // The cycle records its own failure in the status view.
            }
            await new Promise(resolve => setTimeout(resolve, 0));
        }
    }
    /**
     * One session's synchronization records for the row menu's dialog.
     * @param id - the session id.
     * @returns its records, newest first.
     */
    async sessionRecords(id) {
        const sessionId = requireSessionId(id);
        const entries = await this.readRepoSelection();
        const key = entries.find(entry => String(entry.id) === String(sessionId))?.key;
        if (key === undefined)
            return [];
        return [...await this.readRecords(key, String(sessionId))].reverse();
    }
    /**
     * Run the periodic git-space cleanup when enabled and due. Called after
     * every completed cycle, so the sync cadence is the check granularity; a
     * cleanup pass already in flight is skipped (the next cycle re-checks).
     * @param settings - the resolved settings of the just-finished cycle.
     * @returns the number of commits the pass dropped (0 when it skipped or dropped nothing).
     */
    async cleanupIfDue(settings) {
        if (!settings.cleanup.enabled)
            return 0;
        /* v8 ignore next -- a pass in flight settles into the same fields; the next cycle's check observes them */
        if (this.cleanupInflight !== undefined)
            return 0;
        const now = Date.now();
        if (this.lastCleanupAt !== undefined && now - this.lastCleanupAt < settings.cleanup.periodHours * 3_600_000)
            return 0;
        return this.runCleanupPass();
    }
    /**
     * Serialized cleanup entry: concurrent requests (manual button, cycle-end
     * checks) share the single in-flight pass instead of racing on the
     * worktree.
     * @returns the number of commits the pass dropped.
     */
    runCleanupPass() {
        if (this.cleanupInflight !== undefined)
            return this.cleanupInflight;
        const promise = this.cleanupPass();
        this.cleanupInflight = promise;
        void promise.finally(() => {
            /* v8 ignore next -- a new pass cannot replace an unsettled one: callers share the in-flight promise */
            if (this.cleanupInflight === promise)
                this.cleanupInflight = undefined;
        });
        return promise;
    }
    /**
     * One cleanup pass: truncate the local history to the configured commit
     * budget, force-push when commits were dropped, and record the outcome on
     * the status view. Failures are contained — a sync already succeeded, and
     * a failed cleanup retries on the next due check — so the pass never
     * rejects.
     * @returns the number of commits dropped (0 when within budget or failed).
     */
    async cleanupPass() {
        const settings = this.getSettings();
        const repository = new GitRepository(this.repoDir());
        const startedAt = Date.now();
        try {
            await repository.ensure(settings.remote, settings.branch);
            const dropped = await repository.truncateHistory(settings.cleanup.keepCommits);
            if (dropped > 0)
                await repository.pushForce(settings.branch);
            const at = new Date().toISOString();
            this.lastCleanupAt = Date.now();
            this.lastCleanup = { at, dropped };
            this.cleanupError = undefined;
            this.cleanupErrorAt = undefined;
            if (dropped > 0)
                this.ctx.logger.info(`session sync: git-space cleanup dropped ${dropped} commit(s)`);
            return dropped;
        }
        catch (error) {
            const at = new Date().toISOString();
            this.cleanupError = messageOf(error);
            this.cleanupErrorAt = at;
            this.ctx.logger.warn(`session sync: git-space cleanup failed: ${this.cleanupError}`);
            await this.logEntry({
                time: at,
                kind: 'failure',
                durationMs: Date.now() - startedAt,
                error: `git-space cleanup failed: ${this.cleanupError}`,
            });
            return 0;
        }
    }
    /** Marks file under the harness home (same directory as the repo worktree). */
    switchMarksPath() {
        return join(this.home, 'switch-notices.json');
    }
    /** Await the lazily-started marks load (one small file read at boot). */
    marksReady() {
        if (this.marksLoaded === undefined)
            this.marksLoaded = this.loadSwitchMarks();
        return this.marksLoaded;
    }
    /** Load persisted switch-notice marks; a missing or broken file leaves the set empty (fail-soft). */
    async loadSwitchMarks() {
        try {
            const parsed = JSON.parse(await readFile(this.switchMarksPath(), 'utf8'));
            const ids = parsed.sessionIds;
            if (!Array.isArray(ids))
                throw new Error('switch-notices file: sessionIds is not an array');
            for (const id of ids) {
                if (typeof id === 'string' && id.length > 0)
                    this.pendingSwitchNotices.add(id);
            }
        }
        catch (error) {
            /* v8 ignore next 2 -- a missing file is the common healthy case; only real faults warn */
            if (error.code !== 'ENOENT') {
                this.ctx.logger.warn(`session sync: failed to load switch notices: ${messageOf(error)}`);
            }
        }
    }
    /** Persist the pending-notice set, serializing concurrent writes (fail-soft). */
    persistSwitchMarks() {
        const path = this.switchMarksPath();
        const snapshot = JSON.stringify({ sessionIds: [...this.pendingSwitchNotices].sort() }) + '\n';
        this.marksWrite = this.marksWrite.then(async () => {
            try {
                await mkdir(dirname(path), { recursive: true });
                await writeFile(path, snapshot, 'utf8');
            }
            catch (error) {
                /* v8 ignore next -- real filesystem faults warn and leave the mark in memory only */
                this.ctx.logger.warn(`session sync: failed to persist switch notices: ${messageOf(error)}`);
            }
        });
        return this.marksWrite;
    }
    /** Launch a cycle unless one is already in flight (timer, startup, and manual entry share this guard). */
    launchIfIdle() {
        if (this.inflight === undefined)
            this.startCycle();
    }
    /**
     * Launch a cycle for a user edit (selecting or closing a session). A cycle
     * already running read this machine's selection before the edit landed, so
     * one more pass is requested instead of dropping the edit until the next
     * timer tick.
     */
    requestCycle() {
        if (this.inflight !== undefined) {
            this.relaunchRequested = true;
            return;
        }
        this.startCycle();
    }
    /** Begin one cycle, tracking its promise and settlement. */
    startCycle() {
        this.cycleStartedAt = new Date().toISOString();
        const promise = this.cycle();
        this.inflight = promise;
        void promise.finally(() => {
            /* v8 ignore next -- a new cycle cannot replace an unsettled in-flight promise: launch guards on it */
            if (this.inflight === promise)
                this.inflight = undefined;
            this.cycleStartedAt = undefined;
            // A selection edit that arrived mid-cycle needs one more pass to publish.
            if (this.relaunchRequested) {
                this.relaunchRequested = false;
                this.launchIfIdle();
            }
        });
    }
    /** One contained cycle: engine over real services, status update, event emission. */
    async cycle() {
        const settings = this.getSettings();
        /* v8 ignore next 2 -- every launch path checks the settings first; the guard backs launchIfIdle against misuse */
        if (!hasRemote(settings))
            return;
        const startedAt = Date.now();
        await this.logEntry({ time: new Date().toISOString(), kind: 'start' });
        const deps = this.engineDeps();
        const repository = new GitRepository(this.repoDir());
        try {
            const result = await runSyncCycle(deps, { attachmentDecisions: this.pendingAttachmentDecisions });
            this.pendingAttachmentDecisions = { version: 1, images: {} };
            const finishedAt = new Date().toISOString();
            this.repoReady = true;
            this.lastSyncAt = finishedAt;
            this.lastError = undefined;
            this.lastErrorAt = undefined;
            this.lastRun = {
                imported: result.imported,
                pushed: result.pushed,
                tombstones: result.tombstones,
                localDeleted: result.localDeleted,
                localDeletePending: result.localDeletePending,
                deleted: result.deleted,
                deletedUnselected: result.deletedUnselected,
                adopted: result.adopted.length,
                dropped: result.dropped.length,
                conflicts: result.conflicts,
            };
            this.pendingWorkspaces = result.pending.map(entry => ({ ...entry, sessionIds: [...entry.sessionIds] }));
            // The LAST completed cycle owns the per-session dots.
            for (const [id, outcome] of Object.entries(result.sessionOutcomes))
                this.sessionStates.set(id, outcome);
            this.persistSessionStates();
            // The periodic cleanup rides on the successful cycle: the worktree is
            // clean and freshly pushed, so the rewrite starts from the remote state.
            const cleanupDropped = await this.cleanupIfDue(settings);
            await this.logEntry({
                time: finishedAt,
                kind: 'success',
                durationMs: Date.now() - startedAt,
                imported: result.imported,
                pushed: result.pushed,
                tombstones: result.tombstones,
                localDeleted: result.localDeleted,
                localDeletePending: result.localDeletePending,
                deleted: result.deleted,
                deletedUnselected: result.deletedUnselected,
                adopted: result.adopted.length,
                dropped: result.dropped.length,
                pending: result.pending.length,
                conflicts: result.conflicts,
                ...result.errors.length > 0 ? { errors: result.errors } : {},
                ...cleanupDropped > 0 ? { cleanupDropped } : {},
            });
            if (result.importedIds.length > 0) {
                for (const id of result.importedIds)
                    this.pendingSwitchNotices.add(id);
                await this.persistSwitchMarks();
            }
            this.ctx.emit('moss-session-sync/completed', {
                imported: result.imported,
                pushed: result.pushed,
                tombstones: result.tombstones,
                localDeleted: result.localDeleted,
                localDeletePending: result.localDeletePending,
                deleted: result.deleted,
                deletedUnselected: result.deletedUnselected,
                adopted: result.adopted.length,
                dropped: result.dropped.length,
                pending: result.pending.length,
                conflicts: result.conflicts,
                lastSyncAt: this.lastSyncAt,
            });
            if (result.errors.length > 0) {
                this.ctx.logger.warn(`session sync: cycle completed with ${result.errors.length} contained failure(s)`);
            }
        }
        catch (error) {
            const failedAt = new Date().toISOString();
            this.lastError = messageOf(error);
            this.lastErrorAt = failedAt;
            this.repoReady = await repository.exists();
            this.ctx.logger.warn(`session sync: cycle failed: ${this.lastError}`);
            await this.logEntry({ time: failedAt, kind: 'failure', durationMs: Date.now() - startedAt, error: this.lastError });
        }
    }
    /** Append one record to the cycle log (fail-soft: logging never fails a cycle). */
    async logEntry(entry) {
        try {
            await this.syncLog.append(entry);
        }
        catch (error) {
            /* v8 ignore next -- real append faults warn and drop the record */
            this.ctx.logger.warn(`session sync: log append failed: ${messageOf(error)}`);
        }
    }
    /** Worktree directory under the harness home. */
    repoDir() {
        return join(this.home, 'repo');
    }
    /**
     * The worktree filesystem port, bound to this service's machine-local
     * selection and anchor stores (which live outside the worktree, so they are
     * never committed).
     */
    repoFilesystem() {
        return new RepoFilesystem(this.repoDir(), {
            readState: () => this.readState(),
            writeState: state => this.writeState(state),
            readLocalSelection: () => this.readLocalSelection(),
            writeLocalSelection: selection => this.writeLocalSelection(selection),
            readPendingDeletions: () => this.readPendingDeletions(),
            writePendingDeletions: entries => this.writePendingDeletions(entries),
        }, dshHomePath('attachments', 'v1', 'objects'));
    }
    /** Persistence port over `ctx.sessionPersistence`. */
    persistencePort() {
        const persistence = this.ctx.sessionPersistence;
        return {
            inspect: async (id) => {
                if (await persistence.stat(id) === undefined)
                    return undefined;
                const handle = await persistence.open(id, 'read');
                try {
                    const { events } = await handle.read();
                    return {
                        meta: handle.header,
                        inheritedEventCount: handle.inheritedEventCount,
                        events: [...events],
                    };
                }
                finally {
                    await handle.close();
                }
            },
            create: async (session) => {
                const handle = await persistence.create(session.meta, {
                    inheritedEventCount: session.inheritedEventCount,
                });
                try {
                    if (session.events.length > 0)
                        await handle.append(session.events);
                    await handle.flush();
                }
                finally {
                    await handle.close();
                }
            },
            append: async (id, events) => {
                const handle = await persistence.open(id, 'write');
                try {
                    await handle.append(events);
                    await handle.flush();
                }
                finally {
                    await handle.close();
                }
            },
            list: async () => (await persistence.list()).map(snapshot => snapshot.header),
            deleteSession: async (id) => {
                // `ctx.get` reads an optional service without requiring it in
                // `static inject`; direct `ctx.sessions` access throws in Cordis.
                const live = this.ctx.get('sessions')?.get(id);
                if (live !== undefined)
                    return 'busy';
                const snapshot = await persistence.stat(id);
                if (snapshot === undefined)
                    return 'absent';
                const location = snapshot.location;
                if (location === undefined || location.kind !== 'jsonl')
                    return 'busy';
                const dir = dirname(location.path);
                // Guard the recursive delete: the directory must be this session's
                // own storage directory, never a project/home subtree.
                if (basename(dir) !== String(id))
                    return 'busy';
                await rm(dir, { recursive: true, force: true });
                return await persistence.stat(id) === undefined ? 'deleted' : 'busy';
            },
            replace: async (session) => {
                const id = session.meta.id;
                // `ctx.get` reads an optional service without requiring it in
                // `static inject`; direct `ctx.sessions` access throws in Cordis.
                const live = this.ctx.get('sessions')?.get(id);
                if (live !== undefined) {
                    throw new ConflictBlockedError('该会话正在本机打开，请先关闭这个会话页面（无需退出整个应用）后再选择云端版本');
                }
                const snapshot = await persistence.stat(id);
                const location = snapshot?.location;
                if (location === undefined || location.kind !== 'jsonl') {
                    throw new ConflictBlockedError('当前版本的会话存储不支持原位覆盖，请先关闭会话并更新插件');
                }
                const path = location.path;
                const backup = `${path}.sync-replace`;
                await rename(path, backup);
                try {
                    const handle = await persistence.create(session.meta, {
                        inheritedEventCount: session.inheritedEventCount,
                    });
                    try {
                        if (session.events.length > 0)
                            await handle.append(session.events);
                        await handle.flush();
                    }
                    finally {
                        await handle.close();
                    }
                    await unlink(backup).catch(() => { });
                }
                catch (error) {
                    await unlink(path).catch(() => { });
                    await rename(backup, path).catch(() => { });
                    throw error;
                }
            },
        };
    }
    /** Workspace registry port; `undefined` when the composition mounts none. */
    workspacePort() {
        const registry = this.ctx.get('workspaceRegistry');
        if (registry === undefined)
            return undefined;
        return {
            // The registry list is the matching table: a repo workspace's manifest
            // name is resolved against these titles, and only a unique title places
            // its sessions.
            list: () => registry.list().map(workspace => ({
                id: String(workspace.id),
                title: workspace.title,
                path: workspace.path,
                attachSession: id => workspace.attachSession(id),
            })),
            resolveByPath: async (path) => {
                const workspace = await registry.resolveByPath(path);
                return workspace === undefined ? undefined : {
                    id: String(workspace.id),
                    title: workspace.title,
                    path: workspace.path,
                    attachSession: id => workspace.attachSession(id),
                };
            },
        };
    }
    /** Projection-cache port; `undefined` when the composition mounts none. */
    projectionCachePort() {
        const cache = this.ctx.get('sessionProjectionCache');
        // A 0.2.x-shaped cache exposes `coldSnapshot`; 0.3.0 replaced it with
        // `write` and reads/writes through `sessionData` + `sessions`.
        const legacy = cache;
        if (legacy !== undefined && typeof legacy.write !== 'function' && typeof legacy.coldSnapshot === 'function') {
            const persistence = this.persistencePort();
            return {
                warm: async (id) => {
                    const stored = await persistence.inspect(id);
                    if (stored !== undefined)
                        legacy.coldSnapshot(stored.meta, stored.inheritedEventCount, [...stored.events]);
                },
            };
        }
        const data = this.ctx.get('sessionData');
        const sessions = this.ctx.get('sessions');
        if (cache === undefined || data === undefined || sessions === undefined)
            return undefined;
        return {
            warm: async (id) => {
                // Live session: its data already owns the log; write from its state.
                const live = sessions.get(id);
                if (live !== undefined) {
                    await cache.write(live);
                    return;
                }
                const opened = await data.open(id, { mode: 'write' });
                try {
                    const session = sessions.prepare(opened, { mode: 'restore' });
                    await opened.flush();
                    await cache.write(session);
                }
                finally {
                    await opened.close();
                }
            },
        };
    }
}
/** Filesystem port over the repo worktree. */
class RepoFilesystem {
    root;
    local;
    attachmentRoot;
    hostname;
    /**
     * @param root - absolute worktree directory.
     * @param local - machine-local stores (outside the worktree, so they are
     * never committed): the selection mirror the engine applies the repo's
     * snapshot to, and the anchor that tells a local edit from a repo-side
     * change.
     */
    constructor(root, local, attachmentRoot) {
        this.root = root;
        this.local = local;
        this.attachmentRoot = attachmentRoot;
        this.hostname = hostname();
    }
    /** Absolute path of a repo-relative path (repo paths use `/`). */
    abs(rel) {
        return join(this.root, ...rel.split('/'));
    }
    async readRepoFile(rel) {
        try {
            return await readFile(this.abs(rel), 'utf8');
        }
        catch (error) {
            /* v8 ignore next 2 -- non-ENOENT read failures surface only under real permission/IO faults */
            if (error.code !== 'ENOENT')
                throw error;
            return undefined;
        }
    }
    async writeRepoFile(rel, content) {
        const abs = this.abs(rel);
        await mkdir(dirname(abs), { recursive: true });
        await writeFile(abs, content, 'utf8');
    }
    async readRepoBytes(rel) {
        try {
            return await readFile(this.abs(rel));
        }
        catch (error) {
            if (error.code !== 'ENOENT')
                throw error;
            return undefined;
        }
    }
    async writeRepoBytes(rel, content) {
        const abs = this.abs(rel);
        await mkdir(dirname(abs), { recursive: true });
        await writeFile(abs, content);
    }
    async readLocalAttachment(id) {
        const sha = id.startsWith('sha256:') ? id.slice('sha256:'.length) : id;
        try {
            return await readFile(join(this.attachmentRoot, sha.slice(0, 2), sha));
        }
        catch (error) {
            if (error.code !== 'ENOENT')
                throw error;
            return undefined;
        }
    }
    async writeLocalAttachment(id, content) {
        await installLocalAttachmentObject(this.attachmentRoot, id, content);
    }
    async deleteLocalAttachment(id) {
        const sha = id.startsWith('sha256:') ? id.slice('sha256:'.length) : id;
        try {
            await unlink(join(this.attachmentRoot, sha.slice(0, 2), sha));
        }
        catch (error) {
            if (error.code !== 'ENOENT')
                throw error;
        }
    }
    async deleteRepoFile(rel) {
        try {
            await unlink(this.abs(rel));
            return true;
        }
        catch (error) {
            /* v8 ignore next 2 -- non-ENOENT failures surface only under real permission/IO faults */
            if (error.code !== 'ENOENT')
                throw error;
            return false;
        }
    }
    async deleteRepoDir(rel) {
        try {
            await rmdir(this.abs(rel));
            return true;
        }
        catch (error) {
            const code = error.code;
            // Gone already, or something landed in it since the sweep listed it:
            // both mean the directory was not removed, which is not a failure.
            if (code === 'ENOENT' || code === 'ENOTEMPTY' || code === 'EEXIST')
                return false;
            throw error;
        }
    }
    async listDirs(rel) {
        return this.listEntries(rel, true);
    }
    async listFiles(rel) {
        return this.listEntries(rel, false);
    }
    readState() {
        return this.local.readState();
    }
    writeState(state) {
        return this.local.writeState(state);
    }
    readLocalSelection() {
        return this.local.readLocalSelection();
    }
    writeLocalSelection(selection) {
        return this.local.writeLocalSelection(selection);
    }
    readPendingDeletions() {
        return this.local.readPendingDeletions();
    }
    writePendingDeletions(entries) {
        return this.local.writePendingDeletions(entries);
    }
    /** Directory or file names inside one repo-relative directory. */
    async listEntries(rel, directories) {
        let entries;
        try {
            entries = await readdir(this.abs(rel), { withFileTypes: true });
        }
        catch (error) {
            if (error.code === 'ENOENT')
                return [];
            throw error;
        }
        return entries
            .filter(entry => entry.isDirectory() === directories)
            .map(entry => entry.name);
    }
}
export default SessionSyncService;
//# sourceMappingURL=index.js.map