import { jsx as _jsx, jsxs as _jsxs, Fragment as _Fragment } from "react/jsx-runtime";
/**
 * Session-sync settings page: four cards over one read-only bottom bar.
 *
 * The page is organized by what each group is for rather than by the order the
 * fields were added — sync settings (the switch, the repository, the branch and
 * cadence), the synced-session collection, git-space cleanup, and the runtime
 * status with the cycle log. Each card owns the actions that act on its own
 * subject: 立即清理 sits in the cleanup card's header, 立即同步 in the status
 * card's header, and 保存 lives in the bar that appears only while a draft is
 * dirty. Failures render where their subject is: write failures in the save
 * bar, selection failures in the collection card, cycle failures in the status
 * card.
 *
 * Edits stay in a draft: the Save button writes exactly the changed fields,
 * Reset drops them, and the local validation mirrors the host's cross-field
 * rules so a mistake is named beside its field. Nothing is committed merely
 * because a field lost focus, and the cleanup controls stay visibly disabled
 * while periodic cleanup is off — the draft can hold values the host is not
 * acting on, but the page never pretends they are live.
 *
 * The collection tree is read-only here by design and lives in
 * {@link SyncSelectionTree}: sessions join it from the sidebar row menu, and a
 * row's only verbs are its records and leaving the selection.
 */
import { useEffect, useId, useState } from 'react';
import { Button, Input, Switch } from '@deepseek-ai/dsh-client-ui-primitives';
import { CLEANUP_PERIOD_CHOICES, SYNC_INTERVAL_CHOICES } from "./controller.js";
import { draftFromSettings, isDirty, settingsPatch, validateDraft, } from "./settings-form.js";
import { SyncSelectionTree } from "./SyncSelectionTree.js";
import css from './SyncSection.module.css';
/** The interval options, always including the current non-standard value. */
function intervalOptions(current) {
    return [...new Set([...SYNC_INTERVAL_CHOICES, current])].sort((a, b) => a - b);
}
/** The cleanup period options, always including the current non-standard value. */
function cleanupPeriodOptions(current) {
    return [...new Set([...CLEANUP_PERIOD_CHOICES, current])].sort((a, b) => a - b);
}
/** A human-readable local instant for the status grid and log rows. */
function displayTime(iso) {
    const parsed = new Date(iso);
    if (Number.isNaN(parsed.getTime()))
        return iso;
    return parsed.toLocaleString();
}
/**
 * One cycle's counters, in a fixed order so the same run always reads the same
 * way — the status grid's last-run line and the cycle log share this summary.
 * @param counters - a completed cycle's outcome (status `lastRun` or a log record).
 * @param t - section copy.
 * @returns the joined counters, or the no-change line.
 */
function runSummary(counters, t) {
    const parts = [];
    if ((counters.imported ?? 0) > 0)
        parts.push(t('imported', { count: counters.imported }));
    if ((counters.pushed ?? 0) > 0)
        parts.push(t('pushed', { count: counters.pushed }));
    if ((counters.tombstones ?? 0) > 0)
        parts.push(t('tombstones', { count: counters.tombstones }));
    if ((counters.localDeleted ?? 0) > 0)
        parts.push(t('localDeleted', { count: counters.localDeleted }));
    if ((counters.localDeletePending ?? 0) > 0) {
        parts.push(t('localDeletePending', { count: counters.localDeletePending }));
    }
    if ((counters.deleted ?? 0) > 0)
        parts.push(t('deleted', { count: counters.deleted }));
    if ((counters.deletedUnselected ?? 0) > 0) {
        parts.push(t('deletedUnselected', { count: counters.deletedUnselected }));
    }
    if ((counters.adopted ?? 0) > 0)
        parts.push(t('adopted', { count: counters.adopted }));
    if ((counters.dropped ?? 0) > 0)
        parts.push(t('dropped', { count: counters.dropped }));
    if ((counters.cleanupDropped ?? 0) > 0) {
        parts.push(t('cleanupDropped', { count: counters.cleanupDropped }));
    }
    if ((counters.conflicts?.length ?? 0) > 0)
        parts.push(t('conflicts', { count: counters.conflicts.length }));
    return parts.length > 0 ? parts.join(' · ') : t('syncLogNoChange');
}
/** The one-line text of a cycle-log record (counters, duration, or failure). */
function logEntryText(entry, t) {
    if (entry.kind === 'start')
        return t('syncLogStart');
    if (entry.kind === 'failure')
        return t('syncLogFailure', { message: entry.error ?? '' });
    const duration = entry.durationMs === undefined
        ? ''
        : t('syncLogDuration', { seconds: (entry.durationMs / 1000).toFixed(1) });
    return `${t('syncLogSuccess')} · ${runSummary(entry, t)}${duration.length > 0 ? ` · ${duration}` : ''}`;
}
/**
 * Render the sync settings page.
 * @param props - composed slot props (runtime share + injected face).
 * @returns the section element tree.
 */
export function SyncSection({ controller, useSnapshot, requestRecords, requestAction, t, }) {
    // The outlet can render before the slot's inject face lands; a partial
    // mount paints nothing (the sibling settings sections share this posture).
    if (controller === undefined || useSnapshot === undefined || requestRecords === undefined
        || requestAction === undefined || t === undefined) {
        return null;
    }
    // Narrowed aliases: TS does not carry the guard's narrowing into nested
    // handler functions, and the JSX reads the same snapshot below.
    const sectionController = controller;
    const openRecords = requestRecords;
    const state = useSnapshot((selection) => selection);
    const [draft, setDraft] = useState(undefined);
    const [writeError, setWriteError] = useState(null);
    const [saving, setSaving] = useState(false);
    // Validation stays quiet until the first Save attempt: a brand-new page with
    // an empty remote is not an error the user made.
    const [validated, setValidated] = useState(false);
    const headingId = useId();
    useEffect(() => { void sectionController.load(); }, [sectionController]);
    useEffect(() => {
        if (state.settings === undefined)
            return;
        // A committed write (or a pushed invalidation) re-seeds the draft, so the
        // form always shows what the host actually holds.
        setDraft(draftFromSettings(state.settings));
    }, [state.settings]);
    if (draft === undefined || state.status !== 'ready') {
        return (_jsxs("div", { className: css.section, children: [_jsx("h2", { className: css.title, children: t('title') }), state.status === 'error'
                    ? _jsxs("p", { className: css.error, children: [t('loadFailed'), ": ", state.error] })
                    : _jsx("p", { className: css.intro, children: t('intro') })] }));
    }
    // Narrowed alias: TS does not carry the guard's narrowing into nested
    // handler functions, and the JSX reads the same snapshot below.
    const settingsDraft = draft;
    const saved = state.settings;
    const issues = validateDraft(settingsDraft, {
        remoteRequired: t('errorRemoteRequired'),
        branchBlank: t('errorBranchBlank'),
        intervalInvalid: t('errorIntervalInvalid'),
    });
    const dirty = saved !== undefined && isDirty(settingsDraft, saved);
    const issuesFor = (field) => issues.filter(issue => issue.field === field);
    const readOnly = !state.writable;
    // The manual actions read the *saved* section, not the draft: an unsaved
    // switch or repository cannot sync anything yet, and a saved configuration
    // must not lose its buttons merely because the user is mid-edit.
    // Manual sync only needs a remote; the enabled switch arms automatic sync.
    const configured = saved !== undefined && saved.remote.trim().length > 0;
    const cleanupOn = settingsDraft.cleanup.enabled;
    const selection = state.selection;
    const sync = state.sync;
    /** Persist the whole draft as one patch of exactly the changed fields. */
    async function save() {
        setValidated(true);
        if (saved === undefined)
            return;
        // A draft that fails local validation never reaches the host: the write
        // would be refused anyway, and the messages now say which field to fix.
        if (issues.length > 0)
            return;
        const patch = settingsPatch(settingsDraft, saved);
        // Nothing changed is still a successful save: the user asked for the form
        // to match the host, and it does.
        if (patch === undefined) {
            setWriteError(null);
            return;
        }
        setWriteError(null);
        setSaving(true);
        const failure = await sectionController.update(patch);
        setSaving(false);
        if (failure !== undefined)
            setWriteError(failure);
    }
    /** Drop every uncommitted edit and show the host's section again. */
    function reset() {
        if (saved === undefined)
            return;
        setDraft(draftFromSettings(saved));
        setValidated(false);
        setWriteError(null);
    }
    function setEnabled(enabled) {
        setDraft({ ...settingsDraft, enabled });
    }
    function setCleanupEnabled(enabled) {
        setDraft({ ...settingsDraft, cleanup: { ...settingsDraft.cleanup, enabled } });
    }
    async function runSync() {
        await sectionController.syncNow();
    }
    async function runCleanup() {
        await sectionController.cleanupNow();
    }
    return (_jsxs("div", { className: css.section, children: [_jsx("h2", { className: css.title, children: t('title') }), _jsx("p", { className: css.intro, children: t('intro') }), readOnly && _jsx("p", { className: css.hint, children: t('readOnly') }), _jsxs("section", { className: css.card, "aria-labelledby": `${headingId}-basic`, children: [_jsx("h3", { className: css.cardTitle, id: `${headingId}-basic`, children: t('basicTitle') }), _jsxs("div", { className: css.row, children: [_jsxs("div", { className: css.rowText, children: [_jsx("div", { className: css.rowTitle, children: t('enabled') }), _jsx("p", { className: css.rowDesc, children: t('scopeHint') })] }), _jsx("div", { className: css.rowControl, children: _jsx(Switch, { checked: settingsDraft.enabled, label: t('enabled'), disabled: readOnly, onChange: setEnabled }) })] }), _jsxs("div", { className: css.field, children: [_jsx("label", { className: css.label, htmlFor: "sync-remote", children: t('remote') }), _jsx(Input, { id: "sync-remote", value: settingsDraft.remote, disabled: readOnly, placeholder: "git@example.com:team/repo.git", onChange: (event) => { setDraft({ ...settingsDraft, remote: event.target.value }); } }), _jsx("p", { className: css.hint, children: t('remoteHint') }), validated && issuesFor('remote').map(issue => (_jsx("p", { className: css.fieldError, children: issue.message }, issue.message)))] }), _jsxs("div", { className: css.fieldRow, children: [_jsxs("div", { className: css.field, children: [_jsx("label", { className: css.label, htmlFor: "sync-branch", children: t('branch') }), _jsx(Input, { id: "sync-branch", value: settingsDraft.branch, disabled: readOnly, onChange: (event) => { setDraft({ ...settingsDraft, branch: event.target.value }); } }), validated && issuesFor('branch').map(issue => (_jsx("p", { className: css.fieldError, children: issue.message }, issue.message)))] }), _jsxs("div", { className: css.field, children: [_jsx("label", { className: css.label, htmlFor: "sync-interval", children: t('interval') }), _jsx("select", { id: "sync-interval", className: css.select, value: settingsDraft.intervalMinutes, disabled: readOnly, onChange: (event) => { setDraft({ ...settingsDraft, intervalMinutes: Number(event.target.value) }); }, children: intervalOptions(settingsDraft.intervalMinutes).map(minutes => (_jsx("option", { value: minutes, children: t('intervalUnit', { minutes }) }, minutes))) }), validated && issuesFor('interval').map(issue => (_jsx("p", { className: css.fieldError, children: issue.message }, issue.message)))] })] })] }), _jsxs("section", { className: css.card, "aria-labelledby": `${headingId}-selection`, children: [_jsxs("div", { className: css.cardHead, children: [_jsx("h3", { className: css.cardTitle, id: `${headingId}-selection`, children: t('selectionTitle') }), selection !== undefined && selection.total > 0 && (_jsx("span", { className: css.cardMeta, children: t('selectionTotal', { count: selection.total, workspaces: selection.workspaces.length }) }))] }), state.selectionError !== null && (_jsx("p", { className: css.error, children: t('selectionFailed', { message: state.selectionError }) })), state.sessionError !== null && (_jsx("p", { className: css.error, children: t('sessionActionFailed', { message: state.sessionError }) })), selection === undefined
                        ? (state.selectionError === null && _jsx("p", { className: css.hint, children: t('selectionEmptyHint') }))
                        : (_jsx(SyncSelectionTree, { selection: selection, closing: null, onRemoveSync: (id, title) => { requestAction(id, title, 'remove-sync', true); }, onDeleteSession: (id, title) => { requestAction(id, title, 'delete-session', true); }, onOpenRecords: openRecords, t: t }))] }), _jsxs("section", { className: css.card, "aria-labelledby": `${headingId}-cleanup`, children: [_jsxs("div", { className: css.cardHead, children: [_jsx("h3", { className: css.cardTitle, id: `${headingId}-cleanup`, children: t('cleanupTitle') }), _jsx(Button, { variant: "outline", size: "sm", disabled: readOnly || !configured || state.cleaning, onClick: () => { void runCleanup(); }, children: state.cleaning ? t('cleaning') : t('cleanupNow') })] }), _jsxs("div", { className: css.row, children: [_jsxs("div", { className: css.rowText, children: [_jsx("div", { className: css.rowTitle, children: t('cleanupEnabled') }), _jsx("p", { className: css.rowDesc, children: t('cleanupHint') })] }), _jsx("div", { className: css.rowControl, children: _jsx(Switch, { checked: cleanupOn, label: t('cleanupEnabled'), disabled: readOnly, onChange: setCleanupEnabled }) })] }), _jsxs("div", { className: css.row, "data-disabled": !cleanupOn || undefined, children: [_jsx("div", { className: css.rowText, children: _jsx("div", { className: css.rowTitle, children: t('cleanupPeriod') }) }), _jsx("div", { className: css.rowControl, children: _jsx("select", { id: "sync-cleanup-period", className: css.select, "aria-label": t('cleanupPeriod'), value: settingsDraft.cleanup.periodHours, disabled: readOnly || !cleanupOn, onChange: (event) => {
                                        setDraft({ ...settingsDraft, cleanup: { ...settingsDraft.cleanup, periodHours: Number(event.target.value) } });
                                    }, children: cleanupPeriodOptions(settingsDraft.cleanup.periodHours).map(hours => (_jsx("option", { value: hours, children: t('cleanupPeriodUnit', { hours }) }, hours))) }) })] }), _jsxs("div", { className: css.row, "data-disabled": !cleanupOn || undefined, children: [_jsxs("div", { className: css.rowText, children: [_jsx("div", { className: css.rowTitle, children: _jsx("label", { htmlFor: "sync-cleanup-keep", children: t('cleanupKeep') }) }), _jsx("p", { className: css.rowDesc, children: t('cleanupKeepHint') })] }), _jsx("div", { className: css.rowControl, children: _jsx("input", { id: "sync-cleanup-keep", className: css.numberInput, type: "number", min: 1, step: 1, value: settingsDraft.cleanup.keepCommits, disabled: readOnly || !cleanupOn, onChange: (event) => {
                                        const parsed = Number(event.target.value);
                                        if (!Number.isFinite(parsed) || parsed < 1)
                                            return;
                                        const cleanup = { ...settingsDraft.cleanup, keepCommits: Math.floor(parsed) };
                                        setDraft({ ...settingsDraft, cleanup });
                                    } }) })] })] }), _jsxs("section", { className: css.card, "aria-labelledby": `${headingId}-status`, children: [_jsxs("div", { className: css.cardHead, children: [_jsx("h3", { className: css.cardTitle, id: `${headingId}-status`, children: t('statusTitle') }), _jsx(Button, { variant: "primary", size: "sm", disabled: readOnly || !configured || state.syncing, onClick: () => { void runSync(); }, children: state.syncing ? t('syncing') : t('syncNow') })] }), configured
                        ? (_jsxs(_Fragment, { children: [_jsxs("dl", { className: css.details, children: [_jsx("dt", { children: t('statusRepo') }), _jsx("dd", { children: sync?.repoReady === true ? t('repoReady') : t('repoMissing') }), _jsx("dt", { children: t('statusLastSync') }), _jsx("dd", { children: sync?.lastSyncAt !== undefined ? displayTime(sync.lastSyncAt) : t('neverSynced') }), _jsx("dt", { children: t('statusLastRun') }), _jsx("dd", { children: sync !== undefined ? runSummary(sync.lastRun, t) : t('neverSynced') }), sync?.lastCleanup !== undefined && (_jsxs(_Fragment, { children: [_jsx("dt", { children: t('statusLastCleanup') }), _jsx("dd", { children: t('lastCleanupAt', {
                                                        time: displayTime(sync.lastCleanup.at),
                                                        dropped: sync.lastCleanup.dropped,
                                                    }) })] })), sync !== undefined && sync.lastRun.conflicts.length > 0 && (_jsxs(_Fragment, { children: [_jsx("dt", { children: t('statusConflicts') }), _jsx("dd", { children: t('conflicts', { count: sync.lastRun.conflicts.length }) })] }))] }), sync?.lastError !== undefined && (_jsx("p", { className: css.error, children: sync.lastErrorAt !== undefined
                                        ? t('syncFailedAt', { time: displayTime(sync.lastErrorAt), message: sync.lastError })
                                        : t('syncFailed', { message: sync.lastError }) })), sync?.cleanupError !== undefined && (_jsx("p", { className: css.error, children: sync.cleanupErrorAt !== undefined
                                        ? t('cleanupFailedAt', { time: displayTime(sync.cleanupErrorAt), message: sync.cleanupError })
                                        : t('cleanupFailed', { message: sync.cleanupError }) })), state.syncError !== null && _jsx("p", { className: css.error, children: t('syncFailed', { message: state.syncError }) })] }))
                        : _jsx("p", { className: css.hint, children: t('notConfigured') }), _jsxs("details", { className: css.disclosure, children: [_jsx("summary", { className: css.logSummary, children: t('syncLogTitle') }), state.logs === undefined || state.logs.length === 0
                                ? _jsx("p", { className: css.hint, children: t('syncLogEmpty') })
                                : (_jsx("ul", { className: css.logList, children: state.logs.map((entry, index) => (_jsxs("li", { className: css.logEntry, children: [_jsx("span", { className: css.logTime, children: displayTime(entry.time) }), _jsx("span", { className: entry.kind === 'failure' ? css.logError : undefined, children: logEntryText(entry, t) })] }, index))) }))] })] }), dirty && (_jsxs("div", { className: css.saveBar, children: [_jsx("span", { className: css.saveBarText, children: writeError !== null
                            ? _jsx("span", { className: css.error, children: t('writeFailed', { message: writeError }) })
                            : t('unsavedChanges') }), _jsxs("div", { className: css.saveBarActions, children: [_jsx(Button, { variant: "outline", size: "sm", disabled: saving, onClick: reset, children: t('reset') }), _jsx(Button, { variant: "primary", size: "sm", disabled: readOnly || saving, onClick: () => { void save(); }, children: saving ? t('saving') : t('save') })] })] }))] }));
}
//# sourceMappingURL=SyncSection.js.map