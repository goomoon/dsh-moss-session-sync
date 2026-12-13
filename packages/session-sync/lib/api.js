/**
 * Wire contract of the session-sync HTTP API: the status view, the selection
 * tree, one session's sync records, the settings view, and the request and
 * response shapes the plugin's own web routes serve. The browser half
 * (this package's `./client` half) imports these types type-only;
 * the runtime values travel as JSON over the routes registered in
 * {@link ./routes.ts}.
 * @module dsh-moss-session-sync/api
 */
/** Whether a JSON-parsed body is a settings patch (a non-array object). */
export function isSettingsPatch(value) {
    return typeof value === 'object' && value !== null && !Array.isArray(value);
}
//# sourceMappingURL=api.js.map