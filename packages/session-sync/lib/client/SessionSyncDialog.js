import { jsx as _jsx, jsxs as _jsxs, Fragment as _Fragment } from "react/jsx-runtime";
/**
 * The `shell.overlay` entry (id `session-sync.dialog`, order 0): one session's
 * synchronization records, raised when the row menu's 「会话同步中」 is chosen.
 *
 * The dialog lives in the frame-wide overlay because the row menu — and the
 * row with it — unmount the moment the menu closes; the request reaches this
 * entry through the plugin's own apply-closure observable, the same pattern
 * ui-workspace uses for its rename dialog (no React context crosses the slot
 * boundary, and no state outlives the apply).
 *
 * `shell.overlay` is click-through, so the surface opts back into pointer
 * events through the ui-primitives `Modal`, whose full-viewport layer sets
 * `pointer-events: auto` on its own root.
 */
import { useCallback, useEffect, useState } from 'react';
import { Button, Modal } from '@deepseek-ai/dsh-client-ui-primitives';
import css from './SessionSyncDialog.module.css';
/** Error message from any thrown value. */
function messageOf(error) {
    return error instanceof Error ? error.message : String(error);
}
/** A human-readable local instant for one record. */
function displayTime(iso) {
    const parsed = new Date(iso);
    if (Number.isNaN(parsed.getTime()))
        return iso;
    return parsed.toLocaleString();
}
/**
 * Render the sync-records dialog.
 * @param props - composed slot props (runtime share + injected face).
 * @returns the open dialog, or nothing while no request is pending.
 */
export function SessionSyncDialog(props) {
    const { useRequest, settleRequest, controller, t } = props;
    // Nothing renders while the inject face is incomplete: an unraised dialog
    // and a dialog without its actions look the same (nothing on screen).
    if (useRequest === undefined || settleRequest === undefined || controller === undefined || t === undefined) {
        return null;
    }
    return (_jsx(RequestedRecords, { useRequest: useRequest, settleRequest: settleRequest, controller: controller, t: t }));
}
/** The mounted entry: reads the pending request and keys one dialog per session. */
function RequestedRecords({ useRequest, settleRequest, controller, t, }) {
    const request = useRequest((current) => current);
    if (request === null)
        return null;
    // One instance per request: a different session starts a fresh read, and a
    // repeated request for the same one still remounts through the key.
    return (_jsx(SessionRecords, { request: request, settleRequest: settleRequest, controller: controller, t: t }, `${request.sessionId}:${request.displayTitle}`));
}
/** One request's dialog: records, in-flight actions, and the local error lines. */
function SessionRecords({ request, settleRequest, controller, t, }) {
    const [records, setRecords] = useState(undefined);
    const [loading, setLoading] = useState(true);
    const [loadError, setLoadError] = useState(null);
    const [actionError, setActionError] = useState(null);
    const [running, setRunning] = useState(false);
    const [closing, setClosing] = useState(false);
    const { sessionId } = request;
    /** Read this session's records; the route answers newest first already. */
    const load = useCallback(async () => {
        setLoading(true);
        setLoadError(null);
        try {
            setRecords(await controller.loadRecords(sessionId));
        }
        catch (error) {
            setLoadError(messageOf(error));
        }
        finally {
            setLoading(false);
        }
    }, [controller, sessionId]);
    useEffect(() => { void load(); }, [load]);
    const busy = running || closing;
    const title = request.displayTitle.length > 0 ? request.displayTitle : sessionId;
    // Newest first, defying a hypothetical out-of-order answer: the record list
    // is a timeline, and the newest transfer is the one a user opens it for.
    const ordered = records === undefined
        ? undefined
        : [...records].sort((left, right) => (left.at < right.at ? 1 : left.at > right.at ? -1 : 0));
    /** Run one cycle now, then re-read the records it may have appended. */
    async function syncNow() {
        setRunning(true);
        setActionError(null);
        try {
            const failure = await controller.syncNow();
            if (failure !== undefined) {
                setActionError(t('syncFailed', { message: failure }));
                return;
            }
            await load();
        }
        catch (error) {
            setActionError(t('syncFailed', { message: messageOf(error) }));
        }
        finally {
            setRunning(false);
        }
    }
    /** Close sync for this session: the local session file itself is never touched. */
    async function closeSync() {
        setClosing(true);
        setActionError(null);
        try {
            const failure = await controller.closeSession(sessionId);
            if (failure !== undefined) {
                setActionError(t('closeSyncFailed', { message: failure }));
                return;
            }
            settleRequest();
        }
        catch (error) {
            setActionError(t('closeSyncFailed', { message: messageOf(error) }));
        }
        finally {
            setClosing(false);
        }
    }
    return (_jsxs(Modal, { open: true, onClose: settleRequest, closeLabel: t('close'), title: title, contentClassName: css.content, footer: (_jsxs(_Fragment, { children: [_jsx(Button, { variant: "outline", disabled: busy, onClick: settleRequest, children: t('close') }), _jsx(Button, { variant: "outline", disabled: busy, onClick: () => { void closeSync(); }, children: closing ? t('closingSync') : t('closeSync') }), _jsx(Button, { variant: "primary", disabled: busy, onClick: () => { void syncNow(); }, children: running ? t('syncing') : t('syncNow') })] })), children: [actionError !== null && _jsx("p", { className: css.error, role: "alert", children: actionError }), loading && _jsx("p", { className: css.hint, children: t('dialogLoading') }), !loading && loadError !== null && (_jsxs("div", { className: css.errorBlock, children: [_jsx("p", { className: css.error, children: t('dialogRecordsFailed', { message: loadError }) }), _jsx(Button, { variant: "outline", onClick: () => { void load(); }, children: t('retry') })] })), !loading && loadError === null && ordered !== undefined && (ordered.length === 0
                ? _jsx("p", { className: css.hint, children: t('dialogRecordsEmpty') })
                : (_jsx("ul", { className: css.records, children: ordered.map((record, index) => (_jsxs("li", { className: css.record, children: [_jsx("span", { className: css.recordHost, children: record.host }), _jsx("span", { className: css.recordTime, children: displayTime(record.at) }), _jsx("span", { className: css.recordDirection, children: record.direction === 'push' ? t('recordPush') : t('recordPull') }), _jsx("span", { className: css.recordEvents, children: t('recordEvents', { count: record.events }) }), record.result === 'conflict' && (_jsx("span", { className: css.recordConflict, children: t('recordConflict') }))] }, `${record.host}\u0000${record.at}\u0000${record.direction}\u0000${index}`))) })))] }));
}
//# sourceMappingURL=SessionSyncDialog.js.map