/**
 * Configuration contract of the session-sync plugin: the live `session-sync`
 * profile entry's section — the git remote, branch, sync cadence, and the
 * periodic git-space cleanup that truncates the shared history to the newest
 * commits — plus the cross-field validation a schema cannot express.
 *
 * There is no mapping field in v2. What synchronizes is the explicit session
 * selection the user builds from the session row's "..." menu, and an imported
 * session lands in the local workspace whose title matches the repo
 * workspace's `manifest.json` name. Machines therefore carry no per-project
 * configuration at all.
 *
 * The section is the plugin's Cordis Config, so it arrives as the Loader
 * row's config and every editable field is a `.volatile()` reference: the
 * harness commits a live edit into these references and the settings page
 * addresses the entry by its id (`session-sync`), which is exported here as
 * {@link SESSION_SYNC_NAMESPACE}.
 * @module dsh-moss-session-sync/settings
 */
import z from '@deepseek-ai/schemastery';
/** Profile entry id of the host row, and the settings namespace the browser half addresses. */
export const SESSION_SYNC_NAMESPACE = 'moss-session-sync';
/** Default interval between automatic sync cycles, in minutes. */
export const DEFAULT_INTERVAL_MINUTES = 5;
/** Default remote branch the repo pushes to and pulls from. */
export const DEFAULT_BRANCH = 'main';
/** Default period between automatic git-space cleanups, in hours. */
export const DEFAULT_CLEANUP_PERIOD_HOURS = 24;
/** Default number of newest commits the rewritten history keeps. */
export const DEFAULT_CLEANUP_KEEP_COMMITS = 200;
/** Default delay between startup and the first automatic cycle (lets cold loads settle). */
export const DEFAULT_STARTUP_SYNC_DELAY_MS = 3_000;
/** Config schema. Every user-editable field is volatile; only they appear in settings forms. */
export const Config = z.object({
    startupSyncDelayMs: z.number().step(1).min(0).default(DEFAULT_STARTUP_SYNC_DELAY_MS),
    enabled: z.boolean().default(false).volatile(),
    remote: z.string().default('').volatile(),
    branch: z.string().default(DEFAULT_BRANCH).volatile(),
    intervalMinutes: z.number().step(1).min(1).default(DEFAULT_INTERVAL_MINUTES).volatile(),
    cleanup: z.object({
        enabled: z.boolean().default(false),
        periodHours: z.number().step(1).min(1).default(DEFAULT_CLEANUP_PERIOD_HOURS),
        keepCommits: z.number().step(1).min(1).default(DEFAULT_CLEANUP_KEEP_COMMITS),
    }).default({ enabled: false, periodHours: DEFAULT_CLEANUP_PERIOD_HOURS, keepCommits: DEFAULT_CLEANUP_KEEP_COMMITS }).volatile(),
});
/** Top-level keys {@link Config} declares; keep in sync with the schema above. */
export const CONFIG_KEYS = new Set([
    'startupSyncDelayMs', 'enabled', 'remote', 'branch', 'intervalMinutes', 'cleanup',
]);
/**
 * Read the settings section out of a resolved configuration.
 * @param config - the plugin's resolved Cordis config.
 * @returns the section's ordinary values, detached from the live references.
 */
export function readSettings(config) {
    const cleanup = config.cleanup.get();
    return {
        enabled: config.enabled.get(),
        remote: config.remote.get(),
        branch: config.branch.get(),
        intervalMinutes: config.intervalMinutes.get(),
        cleanup: {
            enabled: cleanup.enabled,
            periodHours: cleanup.periodHours,
            keepCommits: cleanup.keepCommits,
        },
    };
}
/** Trimmed, non-empty form of a configured string; `undefined` when blank. */
function trimmed(value) {
    const text = value.trim();
    return text.length === 0 ? undefined : text;
}
/**
 * Cross-field validation the schema cannot express. Refusing the write keeps
 * a misconfigured section from being stored in the first place: an enabled
 * plugin without a remote would silently skip every cycle.
 * @param value - the schema-valid resolved section.
 */
export function validateSessionSyncSettings(value) {
    if (value.enabled && trimmed(value.remote) === undefined) {
        throw new Error('session-sync: remote is required when the plugin is enabled');
    }
    if (trimmed(value.branch) === undefined) {
        throw new Error('session-sync: branch must not be blank');
    }
}
//# sourceMappingURL=settings.js.map