import { jsx as _jsx } from "react/jsx-runtime";
/**
 * Sidebar session-row status dot: the per-session synchronization state the
 * last cycle reached, rendered inline before the session title through the
 * `sidebar.session.row.leading` slot.
 *
 * Colors: green = the last cycle exported this session; yellow = the turn is
 * closed and waiting for the next cycle; blue = a turn is running right now
 * (the log is open, so nothing can be exported yet); purple = local and cloud
 * diverged and need a whole-version choice; red = the last cycle failed for
 * this session. The dot disappears for sessions outside the sync set — an
 * unselected session is none of this plugin's business.
 *
 * It never fetches on its own: the footer polls the status view and this
 * component renders off the same snapshot, so a sidebar with N rows still
 * costs one request per refresh.
 * @module dsh-moss-session-sync/client/SessionSyncDot
 */
import { useEffect } from 'react';
import { IconBranchOutlineRegular, Tooltip } from '@deepseek-ai/dsh-client-ui-primitives';
/** Dot colors, one per state. */
const COLORS = {
    unselected: '#9ca3af',
    synced: '#16a34a',
    pending: '#d97706',
    unclosed: '#2563eb',
    error: '#dc2626',
    conflict: '#9333ea',
    'awaiting-images': '#d97706',
};
/** Copy key per state. */
const LABELS = {
    unselected: 'dotUnselected',
    synced: 'dotSynced',
    pending: 'dotPending',
    unclosed: 'dotUnclosed',
    error: 'dotError',
    conflict: 'dotConflict',
    'awaiting-images': 'dotAwaitingImages',
};
/**
 * One shared status refresh per window, however many rows render a dot. The
 * footer polls on its own cadence, but the very first paint after a restart
 * would otherwise wait for that poll (up to a minute) with the map still empty.
 */
let lastDotRefresh = 0;
const DOT_REFRESH_WINDOW_MS = 2_000;
/** Ask the controller for a fresh status view at most once per window. */
function refreshStatusOnce(controller) {
    const now = Date.now();
    if (now - lastDotRefresh < DOT_REFRESH_WINDOW_MS)
        return;
    lastDotRefresh = now;
    void controller.load();
}
/** A clock instant for the「已同步 · 08:17」tooltip. */
function displayTime(iso) {
    const parsed = new Date(iso);
    if (Number.isNaN(parsed.getTime()))
        return iso;
    return parsed.toLocaleTimeString(undefined, { hour: '2-digit', minute: '2-digit' });
}
/**
 * Render the per-session sync dot.
 * @param props - composed slot props (session id + injected face).
 * @returns the dot, or nothing when the session is outside the sync set.
 */
export function SessionSyncDot(props) {
    const { controller, useSnapshot, t, requestConflict, requestImages } = props;
    // The outlet can render before the slot's inject face lands.
    if (controller === undefined || useSnapshot === undefined || t === undefined)
        return null;
    useEffect(() => { refreshStatusOnce(controller); }, [controller]);
    const state = useSnapshot((selection) => selection);
    const sessionId = props.sessionId ?? props.session?.id;
    if (sessionId === undefined || state.sync === undefined)
        return null;
    // A selected session with no recorded outcome yet is「waiting to sync」.
    const kind = !state.sync.selectedIds.includes(sessionId)
        ? 'unselected'
        : state.sync.sessionStates[sessionId] ?? 'pending';
    const label = t(LABELS[kind], {
        time: state.sync.lastSyncAt === undefined ? '' : displayTime(state.sync.lastSyncAt),
        message: state.sync.lastError ?? '',
    });
    if (kind === 'conflict') {
        return (_jsx("span", { style: { display: 'inline-flex', alignItems: 'center', flex: '0 0 auto', marginInlineEnd: 6 }, children: _jsx(Tooltip, { label: requestConflict === undefined ? label : t('resolveConflict'), side: "bottom", align: "end", delayMs: 300, portal: true, children: requestConflict === undefined ? (_jsx("span", { role: "img", "aria-label": label, style: { display: 'inline-flex', color: COLORS.conflict, flex: '0 0 auto' }, children: _jsx(IconBranchOutlineRegular, { size: 14 }) })) : (_jsx("button", { type: "button", "aria-label": t('resolveConflict'), onClick: (event) => {
                        event.stopPropagation();
                        requestConflict(sessionId, props.session?.title ?? sessionId);
                    }, style: {
                        border: 'none',
                        borderRadius: 4,
                        background: 'transparent',
                        color: COLORS.conflict,
                        width: 18,
                        height: 18,
                        padding: 0,
                        display: 'inline-flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        cursor: 'pointer',
                        flex: '0 0 auto',
                    }, children: _jsx(IconBranchOutlineRegular, { size: 14 }) })) }) }));
    }
    if (kind === 'awaiting-images' && requestImages !== undefined) {
        return (_jsx("span", { style: { display: 'inline-flex', alignItems: 'center', flex: '0 0 auto', marginInlineEnd: 6 }, children: _jsx(Tooltip, { label: label, side: "bottom", align: "end", delayMs: 300, portal: true, children: _jsx("button", { type: "button", "aria-label": t('resolveImages'), onClick: (event) => {
                        event.stopPropagation();
                        requestImages();
                    }, style: {
                        border: 'none', borderRadius: '50%', background: 'transparent', width: 14, height: 14,
                        padding: 0, display: 'inline-flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer',
                    }, children: _jsx("span", { style: { display: 'inline-block', width: 8, height: 8, borderRadius: '50%', background: COLORS[kind] } }) }) }) }));
    }
    return (_jsx("span", { style: { display: 'inline-flex', alignItems: 'center', flex: '0 0 auto' }, children: _jsx(Tooltip, { label: label, side: "bottom", align: "end", delayMs: 300, portal: true, children: _jsx("span", { role: "img", "aria-label": label, style: {
                    display: 'inline-block',
                    width: 8,
                    height: 8,
                    borderRadius: '50%',
                    background: COLORS[kind],
                    marginInlineEnd: 6,
                    flex: '0 0 auto',
                } }) }) }));
}
//# sourceMappingURL=SessionSyncDot.js.map