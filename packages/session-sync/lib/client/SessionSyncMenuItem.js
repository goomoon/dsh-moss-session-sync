import { jsx as _jsx, Fragment as _Fragment, jsxs as _jsxs } from "react/jsx-runtime";
/**
 * The session row's "..." menu entry (slot
 * `sidebar.workspaces.session.menu.item`, id `session-sync.toggle`, order
 * 500, i.e. after ui-workspace's shipped pin/rename/fork/archive rows).
 *
 * 「同步会话」 for a session this machine has not selected: the click lands an
 * optimistic local delta, POSTs the selection, and closes the menu — the host
 * starts a cycle with the request. 「会话同步中」 for a session already in the
 * shared selection: the click asks the frame-wide overlay for that session's
 * records instead. A selected session also offers 「移除同步」; every session
 * this machine holds offers the standard 「删除会话」 action. Both ask the
 * frame-wide overlay to confirm before changing anything.
 *
 * The entry renders nothing at all when the plugin is not configured, and
 * nothing for a selected session this machine does not hold: the repo
 * snapshot names it, but there is no local log to sync from.
 */
import { MenuItemButton } from '@deepseek-ai/dsh-client-ui-primitives';
/**
 * Render the session-sync row menu entry.
 * @param props - composed slot props (owner share + inject face).
 * @returns the menu row, or nothing when it does not apply to this session.
 */
export function SessionSyncMenuItem(props) {
    const { sessionId, displayTitle, useMenuOpenState, useMenu, selectSession, requestRecords, requestAction, t, } = props;
    // The outlet can render before the inject face lands; a partial mount paints
    // nothing. The hooks live in the body below so this guard runs no Hook.
    if (sessionId === undefined || useMenuOpenState === undefined || useMenu === undefined
        || selectSession === undefined || requestRecords === undefined || requestAction === undefined || t === undefined) {
        return null;
    }
    return (_jsx(SessionSyncMenuItemBody, { sessionId: sessionId, displayTitle: displayTitle ?? '', useMenuOpenState: useMenuOpenState, useMenu: useMenu, selectSession: selectSession, requestRecords: requestRecords, requestAction: requestAction, t: t }));
}
/** The mounted row: every hook of this entry runs here, unconditionally. */
function SessionSyncMenuItemBody({ sessionId, displayTitle, useMenuOpenState, useMenu, selectSession, requestRecords, requestAction, t, }) {
    // Rows only render while the menu is open, so the entry reads the pair for
    // its setter: closing the menu is the entry's own job after acting.
    const [, setMenuOpen] = useMenuOpenState();
    const menu = useMenu((state) => state);
    if (!menu.configured || menu.unheld.has(sessionId))
        return null;
    const selected = menu.selected.has(sessionId);
    return (_jsxs(_Fragment, { children: [_jsx(MenuItemButton, { onSelect: () => {
                    // The row (and with it these buttons) unmounts as the menu closes;
                    // the dialog lives in the frame-wide overlay.
                    setMenuOpen(false);
                    if (selected)
                        requestRecords(sessionId, displayTitle);
                    else
                        selectSession(sessionId);
                }, children: selected ? t('menuSyncing') : t('menuSync') }), selected && (_jsx(MenuItemButton, { onSelect: () => {
                    setMenuOpen(false);
                    requestAction(sessionId, displayTitle, 'remove-sync', true);
                }, children: t('removeSync') })), _jsx(MenuItemButton, { onSelect: () => {
                    setMenuOpen(false);
                    requestAction(sessionId, displayTitle, 'delete-session', selected);
                }, children: t('deleteSession') })] }));
}
//# sourceMappingURL=SessionSyncMenuItem.js.map