import { jsx as _jsx, jsxs as _jsxs, Fragment as _Fragment } from "react/jsx-runtime";
/**
 * Sync-conflict dialog: shows the latest completed turn from this device and
 * from the cloud side by side, and resolves the whole session in one click.
 */
import { useCallback, useEffect, useState } from 'react';
import { Button, Modal } from '@deepseek-ai/dsh-client-ui-primitives';
import css from './SessionSyncConflictDialog.module.css';
function messageOf(error) {
    return error instanceof Error ? error.message : String(error);
}
function displayTime(iso) {
    if (iso === undefined)
        return '';
    const parsed = new Date(iso);
    return Number.isNaN(parsed.getTime()) ? iso : parsed.toLocaleString();
}
/** Render the conflict dialog, or nothing while no request is pending. */
export function SessionSyncConflictDialog(props) {
    const { useRequest, settleRequest, controller, holdComposer, t } = props;
    if (useRequest === undefined || settleRequest === undefined || controller === undefined || t === undefined)
        return null;
    return _jsx(RequestedConflict, { useRequest: useRequest, settleRequest: settleRequest, controller: controller, holdComposer: holdComposer, t: t });
}
function RequestedConflict({ useRequest, settleRequest, controller, holdComposer, t }) {
    const request = useRequest((current) => current);
    if (request === null)
        return null;
    return _jsx(ConflictBody, { request: request, settleRequest: settleRequest, controller: controller, holdComposer: holdComposer, t: t }, `${request.sessionId}:${request.displayTitle}`);
}
function ConflictBody({ request, settleRequest, controller, holdComposer, t }) {
    const [view, setView] = useState(undefined);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState(null);
    const [busy, setBusy] = useState(null);
    const { sessionId } = request;
    const load = useCallback(async () => {
        setLoading(true);
        setError(null);
        try {
            setView(await controller.getConflict(sessionId));
        }
        catch (cause) {
            setError(messageOf(cause));
        }
        finally {
            setLoading(false);
        }
    }, [controller, sessionId]);
    useEffect(() => { void load(); }, [load]);
    // A conflict preview fetched while the session is idle locks its composer
    // until the dialog closes. Running sessions are only reported back.
    useEffect(() => {
        if (view === undefined || view.running || holdComposer === undefined)
            return;
        return holdComposer(sessionId);
    }, [holdComposer, sessionId, view]);
    async function choose(choice) {
        if (view === undefined || view.running)
            return;
        setBusy(choice);
        setError(null);
        try {
            await controller.resolveConflict(sessionId, {
                choice, localFingerprint: view.localFingerprint, remoteFingerprint: view.remoteFingerprint,
            });
            settleRequest();
        }
        catch (cause) {
            setError(t('conflictFailed', { message: messageOf(cause) }));
        }
        finally {
            setBusy(null);
        }
    }
    return (_jsxs(Modal, { open: true, onClose: settleRequest, closeLabel: t('close'), title: t('conflictTitle'), className: css.dialog, contentClassName: css.content, children: [error !== null && _jsx("p", { className: css.error, role: "alert", children: error }), loading && _jsx("p", { className: css.hint, children: t('dialogLoading') }), !loading && view !== undefined && (_jsxs(_Fragment, { children: [_jsx("p", { className: css.hint, children: t('conflictSession', { title: view.title || request.displayTitle }) }), view.running ? (_jsx("p", { className: css.notice, role: "status", children: t('conflictRunning') })) : (_jsxs(_Fragment, { children: [_jsx("p", { className: css.hint, children: t('conflictHint') }), _jsxs("div", { className: css.columns, children: [_jsx(Side, { sideId: "local", heading: t('conflictLocal'), side: view.local, busy: busy, chooseLabel: t('conflictChooseLocal'), onChoose: () => { void choose('local'); }, t: t }), _jsx(Side, { sideId: "cloud", heading: t('conflictCloud'), side: view.remote, busy: busy, chooseLabel: t('conflictChooseCloud'), onChoose: () => { void choose('cloud'); }, t: t })] })] }))] }))] }));
}
function Side({ sideId, heading, side, busy, chooseLabel, onChoose, t }) {
    const turn = side.latestTurn;
    return (_jsxs("section", { className: css.side, "aria-label": heading, "data-side": sideId, children: [_jsx("h3", { className: css.heading, children: heading }), _jsxs("div", { className: css.scroll, children: [_jsx("p", { className: css.meta, children: t('conflictEvents', { count: side.events }) }), turn === undefined ? (_jsx("p", { className: css.hint, children: t('conflictNoTurn') })) : (_jsxs("div", { className: css.turn, children: [_jsx("p", { className: css.meta, children: t('conflictTurn', { time: displayTime(turn.endedAt ?? turn.startedAt) }) }), _jsx("p", { className: css.label, children: t('conflictUser') }), _jsx("p", { className: css.text, children: turn.userText.length > 0 ? turn.userText : t('conflictEmpty') }), _jsx("p", { className: css.label, children: t('conflictAssistant') }), _jsx("p", { className: css.text, children: turn.assistantText.length > 0 ? turn.assistantText : t('conflictEmpty') }), turn.imageCount > 0 && _jsx("p", { className: css.meta, children: t('conflictImages', { count: turn.imageCount }) })] }))] }), _jsx("div", { className: css.actions, children: _jsx(Button, { variant: "primary", disabled: busy !== null, onClick: onChoose, children: busy === (sideId === 'local' ? 'local' : 'cloud') ? t('conflictResolving') : chooseLabel }) })] }));
}
//# sourceMappingURL=SessionSyncConflictDialog.js.map