import { jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
/**
 * The synced-session collection tree: the read-only workspace → session view of
 * the shared selection, built to the sidebar session tree's anatomy (32px
 * session rows, a 16px leading slot, a trailing relative time that yields to
 * the row's "…" menu on hover, a 34px workspace row whose folder glyph swaps to
 * the expand arrow, and the same 0.5px-free hover-fill language).
 *
 * The tree is deliberately read-only: a session joins the selection from the
 * sidebar row's "…" menu, and a row's verbs are viewing its sync records,
 * removing it from the sync set, and deleting it. Workspaces the repo records
 * but this machine cannot resolve appear in place as unmatched groups — the remedy is creating a
 * same-named workspace, so the group names the situation and states the remedy
 * instead of offering a binding action.
 *
 * `selection.pending` is the host's projection of exactly those unmatched
 * groups, so it is not rendered as a second list: one workspace appears once,
 * with its sessions, its warning, and the remedy.
 *
 * Every color resolves through a `--dsw-alias-*` token, and the primitives used
 * here (icons, StateDot, Menu, Tag, relativeTime) are the same ones the sidebar
 * tree renders with, so the two surfaces cannot drift apart by plugin-local
 * restyling.
 *
 * @module dsh-moss-session-sync/client/SyncSelectionTree
 */
import { useEffect, useState } from 'react';
import { IconEllipsisOutlineRegular, IconFolderCloseRegular, IconFolderOpenRegular, IconTriangleRightFillRegular, Menu, StateDot, Tag, relativeTime, } from '@deepseek-ai/dsh-client-ui-primitives';
import { clsx } from 'clsx';
import css from './SyncSelectionTree.module.css';
/** How often the trailing relative times are re-bucketed while the page stays open. */
const CLOCK_INTERVAL_MS = 60_000;
/** Relative-time bucket → the copy key naming its magnitude. */
const TIME_UNIT_KEYS = {
    minutes: 'timeMinutes',
    hours: 'timeHours',
    days: 'timeDays',
    months: 'timeMonths',
    years: 'timeYears',
};
/**
 * The current instant, refreshed once a minute so the relative labels date
 * themselves while the page stays open.
 * @returns epoch milliseconds of the latest tick.
 */
function useNow() {
    const [now, setNow] = useState(() => Date.now());
    useEffect(() => {
        const timer = setInterval(() => { setNow(Date.now()); }, CLOCK_INTERVAL_MS);
        return () => { clearInterval(timer); };
    }, []);
    return now;
}
/**
 * The compact trailing label for one instant ("3min", "2d", "now").
 * @param at - ISO-8601 instant, when the repo recorded one.
 * @param now - current epoch milliseconds.
 * @param t - section copy.
 * @returns the localized label, or undefined when there is no usable instant.
 */
function relativeLabel(at, now, t) {
    if (at === undefined)
        return undefined;
    const parsed = Date.parse(at);
    if (Number.isNaN(parsed))
        return undefined;
    const bucket = relativeTime(parsed, now);
    if (bucket.unit === 'now')
        return t('timeNow');
    return t('timeAgo', { t: t(TIME_UNIT_KEYS[bucket.unit], { n: bucket.n }) });
}
/**
 * Every recorded fact about one session, as the row's hover text — the facts the
 * sidebar's hover card shows, kept reachable without a second surface.
 * @param session - the selected session's repo view.
 * @param t - section copy.
 * @returns the joined tooltip text.
 */
function sessionTooltip(session, t) {
    const parts = [];
    if (!session.present)
        parts.push(t('sessionNotPresent'));
    if (session.addedAt !== undefined)
        parts.push(t('sessionAddedAt', { time: displayTime(session.addedAt) }));
    if (session.addedBy !== undefined)
        parts.push(t('sessionAddedBy', { host: session.addedBy }));
    if (session.lastSyncAt !== undefined) {
        parts.push(session.lastSyncHost !== undefined
            ? t('sessionLastSync', { host: session.lastSyncHost, time: displayTime(session.lastSyncAt) })
            : t('sessionLastSyncNoHost', { time: displayTime(session.lastSyncAt) }));
    }
    if (session.conflicts > 0)
        parts.push(t('sessionConflict', { count: session.conflicts }));
    return parts.join(' · ');
}
/** A human-readable local instant (the tooltip's absolute time). */
function displayTime(iso) {
    const parsed = new Date(iso);
    if (Number.isNaN(parsed.getTime()))
        return iso;
    return parsed.toLocaleString();
}
/**
 * The leading status dot of one row: a conflict outranks the not-held state,
 * and a healthy session keeps the slot empty so the title stays aligned.
 * @param session - the selected session's repo view.
 * @param t - section copy.
 * @returns the dot's state and its accessible label, or undefined for none.
 */
function sessionStatus(session, t) {
    if (session.conflicts > 0)
        return { state: 'conflict', label: t('sessionConflict', { count: session.conflicts }) };
    if (!session.present)
        return { state: 'idle', label: t('sessionNotPresent') };
    return undefined;
}
/** The unmatched-workspace warning for one group (0 carriers) or its ambiguity (several). */
function matchWarning(matches, t) {
    return matches > 1 ? t('workspaceAmbiguous') : t('workspaceUnmatched');
}
/**
 * One session row: status dot, title, trailing relative time that the row menu
 * replaces on hover, and the menu itself.
 */
function SessionRow({ session, now, closing, onRemoveSync, onDeleteSession, onOpenRecords, t, }) {
    const [menuOpen, setMenuOpen] = useState(false);
    // A session the repo knows but this machine never titled falls back to its
    // id: an unnamed row would look like a rendering bug.
    const title = session.title.length > 0 ? session.title : session.id;
    const status = sessionStatus(session, t);
    // The trailing cell dates the newest recorded synchronization, falling back to
    // the moment the session joined the selection; a session with neither keeps
    // the cell empty rather than inventing a time.
    const time = relativeLabel(session.lastSyncAt ?? session.addedAt, now, t);
    return (_jsxs("li", { className: css.sessionRow, "data-present": session.present, "data-menu-open": menuOpen ? 'true' : undefined, title: sessionTooltip(session, t), children: [_jsx("span", { className: css.slot, children: status !== undefined && (_jsx("span", { className: css.dot, role: "img", "aria-label": status.label, children: status.state === 'conflict'
                        ? _jsx("span", { className: css.conflictDot, "aria-hidden": "true" })
                        : _jsx(StateDot, { state: status.state }) })) }), _jsx("span", { className: css.sessionTitle, children: title }), time !== undefined && _jsx("span", { className: css.sessionTime, children: time }), _jsx("span", { className: css.sessionActions, children: _jsx(Menu, { open: menuOpen, onClose: () => { setMenuOpen(false); }, align: "end", portal: true, closeOnPointerLeave: true, items: [
                        { id: 'records', label: t('viewRecords') },
                        { id: 'remove', label: t('removeSync'), danger: true, disabled: closing },
                        { id: 'delete', label: t('deleteSession'), danger: true, disabled: closing },
                    ], onSelect: (id) => {
                        setMenuOpen(false);
                        if (id === 'records')
                            onOpenRecords(session.id, title);
                        else if (id === 'remove')
                            onRemoveSync(session.id, title);
                        else if (id === 'delete')
                            onDeleteSession(session.id, title);
                    }, anchor: (_jsx("button", { type: "button", className: css.iconButton, "aria-label": t('sessionMenuAria', { name: title }), "aria-haspopup": "menu", "aria-expanded": menuOpen, onClick: () => { setMenuOpen(open => !open); }, children: _jsx(IconEllipsisOutlineRegular, {}) })) }) })] }));
}
/**
 * Render the collection tree.
 * @param props - the loaded selection, the in-flight session, its row actions, and copy.
 * @returns the empty state, or the workspace groups with their session rows.
 */
export function SyncSelectionTree({ selection, closing, onRemoveSync, onDeleteSession, onOpenRecords, t, }) {
    const now = useNow();
    // Groups start expanded: the card's whole purpose is showing the selection,
    // and a collapsed default would hide exactly what the page promises to list.
    const [collapsed, setCollapsed] = useState(() => new Set());
    if (selection.workspaces.length === 0) {
        return (_jsxs("div", { className: css.empty, children: [_jsx("p", { className: css.emptyTitle, children: t('selectionEmptyTitle') }), _jsx("p", { className: css.emptyHint, children: t('selectionEmptyHint') })] }));
    }
    const groupKey = (group, index) => group.key ?? `${group.name}#${index}`;
    const toggle = (key) => {
        setCollapsed((previous) => {
            const next = new Set(previous);
            if (next.has(key))
                next.delete(key);
            else
                next.add(key);
            return next;
        });
    };
    return (_jsx("div", { className: css.tree, children: selection.workspaces.map((group, index) => {
            const key = groupKey(group, index);
            const expanded = !collapsed.has(key);
            return (_jsxs("div", { className: css.group, children: [_jsxs("button", { type: "button", className: css.groupRow, "aria-expanded": expanded, "data-unmatched": !group.matched || undefined, onClick: () => { toggle(key); }, children: [_jsx("span", { className: clsx(css.slot, css.folder), children: expanded ? _jsx(IconFolderOpenRegular, {}) : _jsx(IconFolderCloseRegular, {}) }), _jsx("span", { className: clsx(css.slot, css.chevron), children: _jsx(IconTriangleRightFillRegular, { className: clsx(css.arrow, expanded && css.arrowOpen) }) }), _jsx("span", { className: css.groupTitle, children: group.name }), _jsxs("span", { className: css.groupTail, children: [!group.matched && _jsx(Tag, { tone: "warning", children: matchWarning(group.matches, t) }), group.sessions.length] })] }), !group.matched && _jsx("p", { className: css.groupNote, children: t('pendingHint') }), expanded && (_jsx("ul", { className: css.sessionList, children: group.sessions.map(session => (_jsx(SessionRow, { session: session, now: now, closing: closing === session.id, onRemoveSync: onRemoveSync, onDeleteSession: onDeleteSession, onOpenRecords: onOpenRecords, t: t }, session.id))) }))] }, key));
        }) }));
}
//# sourceMappingURL=SyncSelectionTree.js.map