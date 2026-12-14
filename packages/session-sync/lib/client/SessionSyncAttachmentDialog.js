import { jsx as _jsx, jsxs as _jsxs, Fragment as _Fragment } from "react/jsx-runtime";
/**
 * Image confirmation dialog shown when a manual sync finds sessions with
 * images that still need an explicit original/placeholder choice. The left
 * column lists sessions; the right column shows each image's original and
 * placeholder previews with their sizes and a radio choice. Nothing is
 * preselected and sync stays disabled until every image has a choice.
 */
import { useState } from 'react';
import { Button, Modal } from '@deepseek-ai/dsh-client-ui-primitives';
import css from './SessionSyncAttachmentDialog.module.css';
function formatBytes(bytes) {
    if (bytes < 1024)
        return `${bytes} B`;
    if (bytes < 1024 * 1024)
        return `${(bytes / 1024).toFixed(1)} KB`;
    return `${(bytes / 1024 / 1024).toFixed(1)} MB`;
}
function previewSrc(attachmentId, variant) {
    return `/moss-session-sync/attachments/preview/${encodeURIComponent(attachmentId)}?variant=${variant}`;
}
function uniqueImageIds(session) {
    return [...new Set(session.images.map(image => image.attachmentId))];
}
/** Render the image confirmation dialog when the controller raised a prompt. */
export function SessionSyncAttachmentDialog(props) {
    const { useSnapshot, controller, t } = props;
    if (useSnapshot === undefined || controller === undefined || t === undefined)
        return null;
    return _jsx(RequestedImages, { useSnapshot: useSnapshot, controller: controller, t: t });
}
function RequestedImages({ useSnapshot, controller, t }) {
    const sessions = useSnapshot((state) => state.attachmentPrompt);
    const error = useSnapshot((state) => state.attachmentError);
    if (sessions === null || sessions.length === 0)
        return null;
    const key = sessions.map(session => session.sessionId).join('|');
    return _jsx(ImagePrompt, { sessions: sessions, error: error, controller: controller, t: t }, key);
}
function ImagePrompt({ sessions, error, controller, t }) {
    const [selectedId, setSelectedId] = useState(sessions[0].sessionId);
    const [choices, setChoices] = useState({});
    const [busy, setBusy] = useState(false);
    const [failure, setFailure] = useState(null);
    const current = sessions.find(session => session.sessionId === selectedId) ?? sessions[0];
    const sessionDone = (session) => uniqueImageIds(session).every(id => choices[id] !== undefined);
    const sessionProgress = (session) => {
        const ids = uniqueImageIds(session);
        return { done: ids.filter(id => choices[id] !== undefined).length, total: ids.length };
    };
    const doneSessions = sessions.filter(sessionDone).length;
    const allImageIds = [...new Set(sessions.flatMap(session => uniqueImageIds(session)))];
    const unconfirmed = allImageIds.filter(id => choices[id] === undefined).length;
    const allChosen = unconfirmed === 0;
    function setChoice(id, choice) {
        setChoices(prev => ({ ...prev, [id]: choice }));
    }
    function setBatch(choice) {
        const ids = uniqueImageIds(current);
        setChoices(prev => {
            const next = { ...prev };
            for (const id of ids) {
                const image = current.images.find(item => item.attachmentId === id);
                if (choice === undefined)
                    delete next[id];
                else if (choice === 'original' && image?.originalAvailable === false)
                    continue;
                else
                    next[id] = choice;
            }
            return next;
        });
    }
    async function confirm() {
        if (!allChosen || busy)
            return;
        setBusy(true);
        setFailure(null);
        const decisions = {};
        for (const id of allImageIds)
            decisions[id] = choices[id];
        const message = await controller.confirmImages(decisions);
        if (message !== undefined)
            setFailure(message);
        setBusy(false);
    }
    return (_jsxs(Modal, { open: true, onClose: busy ? () => { } : () => controller.dismissImages(), closeLabel: t('close'), title: t('imagesTitle'), className: css.dialog, contentClassName: css.content, footer: (_jsxs(_Fragment, { children: [_jsx("span", { className: css.footerStatus, role: "status", children: allChosen ? t('imagesAllChosen', { count: allImageIds.length }) : t('imagesUnconfirmed', { count: unconfirmed }) }), _jsx(Button, { variant: "outline", disabled: busy, onClick: () => controller.dismissImages(), children: t('imagesCancel') }), _jsx(Button, { variant: "primary", disabled: busy || !allChosen, onClick: () => { void confirm(); }, children: busy ? t('syncing') : t('imagesConfirm') })] })), children: [_jsx("p", { className: css.hint, children: t('imagesHint') }), (failure ?? error) !== null && _jsx("p", { className: css.error, role: "alert", children: failure ?? error }), _jsxs("div", { className: css.body, children: [_jsxs("aside", { className: css.sessions, "aria-label": t('imagesSessionsLabel'), children: [_jsx("p", { className: css.meta, children: t('imagesSessions', { count: sessions.length }) }), _jsx("ul", { className: css.sessionList, children: sessions.map(session => {
                                    const progress = sessionProgress(session);
                                    const done = progress.done === progress.total;
                                    return (_jsx("li", { children: _jsxs("button", { type: "button", className: css.sessionButton, "data-selected": session.sessionId === current.sessionId ? 'true' : 'false', onClick: () => setSelectedId(session.sessionId), children: [_jsx("span", { className: css.sessionCheck, "aria-hidden": "true", children: done ? '✓' : '' }), _jsx("span", { className: css.sessionName, children: session.title || session.sessionId }), _jsxs("span", { className: css.sessionCount, children: [progress.done, "/", progress.total] })] }) }, session.sessionId));
                                }) })] }), _jsxs("section", { className: css.panel, "aria-label": t('imagesSessionPanel', { title: current.title || current.sessionId }), children: [_jsxs("div", { className: css.panelHead, children: [_jsxs("div", { className: css.panelTitle, children: [_jsx("h3", { className: css.heading, children: current.title || current.sessionId }), _jsx("p", { className: css.meta, children: t('imagesSessionPending', { count: current.images.length }) })] }), _jsxs("div", { className: css.batch, children: [_jsx(Button, { variant: "outline", size: "sm", disabled: busy, onClick: () => setBatch('original'), children: t('imagesBatchOriginal') }), _jsx(Button, { variant: "outline", size: "sm", disabled: busy, onClick: () => setBatch('placeholder'), children: t('imagesBatchPlaceholder') }), _jsx(Button, { variant: "outline", size: "sm", disabled: busy, onClick: () => setBatch(undefined), children: t('imagesBatchClear') })] })] }), _jsx("div", { className: css.imageList, children: current.images.map(image => (_jsx(ImageChoice, { image: image, choice: choices[image.attachmentId], busy: busy, onChoose: setChoice, t: t }, `${current.sessionId}:${image.attachmentId}`))) })] })] })] }));
}
function ImageChoice({ image, choice, busy, onChoose, t }) {
    return (_jsxs("div", { className: css.imageRow, "data-chosen": choice === undefined ? 'false' : 'true', children: [_jsx("p", { className: css.imageName, children: image.name ?? image.attachmentId.slice(0, 18) }), _jsxs("div", { className: css.pair, children: [_jsx(OptionCard, { image: image, variant: "original", label: t('imagesOriginalLabel'), size: formatBytes(image.bytes), selected: choice === 'original', disabled: busy || !image.originalAvailable, onSelect: () => onChoose(image.attachmentId, 'original'), t: t }), _jsx(OptionCard, { image: image, variant: "placeholder", label: t('imagesPlaceholderLabel'), size: formatBytes(image.placeholderBytes), selected: choice === 'placeholder', disabled: busy, onSelect: () => onChoose(image.attachmentId, 'placeholder'), t: t })] })] }));
}
function OptionCard({ image, variant, label, size, selected, disabled, onSelect, t }) {
    const missing = variant === 'original' && !image.originalAvailable;
    return (_jsxs("label", { className: css.option, "data-selected": selected ? 'true' : 'false', "data-disabled": disabled ? 'true' : 'false', children: [_jsx("input", { type: "radio", name: `attachment:${image.attachmentId}`, "aria-label": `${label}: ${image.name ?? image.attachmentId}`, checked: selected, disabled: disabled, onChange: onSelect }), _jsxs("div", { className: css.optionBody, children: [missing ? (_jsx("div", { className: css.missing, children: t('imagesOriginalMissing') })) : (_jsx("img", { className: css.thumbnail, src: previewSrc(image.attachmentId, variant), alt: `${label}: ${image.name ?? image.attachmentId}`, loading: "lazy", draggable: false })), _jsxs("div", { className: css.optionText, children: [_jsx("span", { className: css.optionLabel, children: label }), _jsxs("span", { className: css.meta, children: [size, image.width > 0 && image.height > 0 ? ` · ${image.width}×${image.height}` : ''] })] })] })] }));
}
//# sourceMappingURL=SessionSyncAttachmentDialog.js.map