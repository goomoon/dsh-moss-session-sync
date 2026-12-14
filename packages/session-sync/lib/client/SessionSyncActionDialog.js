import { jsx as _jsx, jsxs as _jsxs, Fragment as _Fragment } from "react/jsx-runtime";
/**
 * Confirmation and result dialog for destructive sync actions:
 * 「移除同步」 and 「删除会话」. The row menu and the selection tree raise the
 * request; the dialog lives in the frame-wide overlay so it outlives the row.
 */
import { useState } from 'react';
import { Button, Modal } from '@deepseek-ai/dsh-client-ui-primitives';
import css from './SessionSyncActionDialog.module.css';
/** Render the action dialog, or nothing while no request is pending. */
export function SessionSyncActionDialog(props) {
    const { useRequest, settleRequest, controller, t } = props;
    if (useRequest === undefined || settleRequest === undefined || controller === undefined || t === undefined) {
        return null;
    }
    return _jsx(RequestedAction, { useRequest: useRequest, settleRequest: settleRequest, controller: controller, t: t });
}
function RequestedAction({ useRequest, settleRequest, controller, t }) {
    const request = useRequest((current) => current);
    if (request === null)
        return null;
    return _jsx(ActionBody, { request: request, settleRequest: settleRequest, controller: controller, t: t }, `${request.sessionId}:${request.action}:${request.synced}`);
}
function resultMessages(result, t) {
    const messages = [];
    if (result.action === 'remove-sync') {
        messages.push(t('actionRemoveDone'));
        if (result.pendingRemote)
            messages.push(t('actionRemovePending'));
        return messages;
    }
    messages.push(result.localDeleted
        ? t('actionDeleteLocalDone')
        : result.deleted ? t('actionDeleteAlreadyAbsent')
            : result.localDeferredReason === 'session-open' ? t('actionDeleteLocalPendingOpen')
                : result.localDeferredReason === 'session-running' ? t('actionDeleteLocalPendingRunning')
                    : t('actionDeleteLocalPendingOpen'));
    if (result.removed)
        messages.push(t('actionDeleteSharedRemoved'));
    if (result.pendingRemote)
        messages.push(t('actionDeletePendingRemote'));
    if (result.tombstoneWritten)
        messages.push(t('actionTombstoneSaved'));
    return messages;
}
function ActionBody({ request, settleRequest, controller, t }) {
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState(null);
    const [result, setResult] = useState(undefined);
    const title = request.displayTitle.length > 0 ? request.displayTitle : request.sessionId;
    const actionLabel = request.action === 'remove-sync' ? t('removeSync') : t('deleteSession');
    const dialogTitle = request.action === 'remove-sync'
        ? t('actionRemoveTitle')
        : request.synced ? t('actionDeleteTitleSynced') : t('actionDeleteTitleLocal');
    const dialogBody = request.action === 'remove-sync'
        ? t('actionRemoveBody')
        : request.synced ? t('actionDeleteBodySynced') : t('actionDeleteBodyLocal');
    async function run() {
        setBusy(true);
        setError(null);
        const response = request.action === 'remove-sync'
            ? await controller.removeFromSync(request.sessionId)
            : await controller.deleteSession(request.sessionId);
        setBusy(false);
        if (response.error !== undefined) {
            setError(response.error);
            return;
        }
        setResult(response.result);
    }
    return (_jsxs(Modal, { open: true, onClose: settleRequest, closeLabel: t('actionClose'), title: dialogTitle, className: css.dialog, contentClassName: css.content, children: [_jsxs("p", { className: css.target, children: [actionLabel, " \u00B7 ", title] }), result === undefined && (_jsx("p", { className: css.body, children: dialogBody })), error !== null && _jsx("p", { className: css.error, role: "alert", children: t('actionFailed', { message: error }) }), result !== undefined && (_jsxs("div", { className: css.result, children: [_jsx("p", { className: css.resultTitle, children: t('actionResultTitle') }), _jsx("ul", { className: css.resultList, children: resultMessages(result, t).map(message => _jsx("li", { children: message }, message)) })] })), _jsxs("div", { className: css.actions, children: [result === undefined && (_jsxs(_Fragment, { children: [_jsx(Button, { disabled: busy, onClick: settleRequest, children: t('actionCancel') }), _jsx(Button, { variant: "primary", disabled: busy, onClick: () => { void run(); }, children: busy ? t('actionWorking') : t('actionConfirm') })] })), result !== undefined && (_jsx(Button, { variant: "primary", onClick: settleRequest, children: t('actionClose') }))] })] }));
}
//# sourceMappingURL=SessionSyncActionDialog.js.map