import { SyncSection } from "./SyncSection.js";
import { SyncStatusFooter } from "./SyncStatusFooter.js";
import { SessionSyncDot } from "./SessionSyncDot.js";
import { SessionSyncMenuItem } from "./SessionSyncMenuItem.js";
import { SessionSyncDialog } from "./SessionSyncDialog.js";
import { SessionSyncConflictDialog } from "./SessionSyncConflictDialog.js";
import { SessionSyncActionDialog } from "./SessionSyncActionDialog.js";
import { SessionSyncAttachmentDialog } from "./SessionSyncAttachmentDialog.js";
import { SyncSectionController, SESSION_SYNC_SETTINGS_NAMESPACE } from "./controller.js";
import { createSnapshotStore } from "./store.js";
import { FetchSyncApi } from "./api.js";
import { en, zh } from "./locales.js";
/** Dictionary namespace owned by this plugin. */
const NS = 'settings.sync';
/**
 * Required services (cordis fiber inject). The target slots are declared by
 * ui-settings, ui-sidebar, ui-workspace, and ui-layout's applies, whose
 * activation order relative to this one is NOT constrained; registration
 * depends on those slots through `slots.inject()`. `configForms` owns the
 * `session-sync` entry's section reads and writes.
 */
export const inject = ['slots', 'locale', 'remote', 'configForms'];
/**
 * Refetch the page snapshot only after its first load: an unopened Sync page
 * must not fetch on background invalidations.
 * @param controller - the page controller.
 */
export function refreshIfLoaded(controller) {
    if (controller.store.getSnapshot().status === 'idle')
        return;
    void controller.load();
}
/**
 * Register the Sync section, the session-row menu entry, and the records
 * dialog once their slot declarations are on the ledger, keep the page and
 * the selection fresh on pushed invalidation, and raise the dialog request
 * the menu entry hands to the overlay.
 * @param ctx - client root context.
 */
export function apply(ctx) {
    ctx.effect(() => ctx.locale.register(NS, { zh, en }), 'session-sync: copy dictionaries');
    // The shared form of this plugin's own Host entry: the section reads, the
    // accepted values, and the revision-fenced write queue live there.
    const form = ctx.configForms.get(SESSION_SYNC_SETTINGS_NAMESPACE);
    const controller = new SyncSectionController(new FetchSyncApi(), form);
    // One stable bare source declared in the reserved inject `hooks`
    // compartment; the renderer binds it into the `useSnapshot` selector hook
    // the components receive (the platform retired the web-react package and
    // binds observables itself now).
    const snapshotSource = controller.store;
    // The row menu's projection of the same store: configuration, selection
    // membership, and holding. The controller keeps it cache-stable per
    // revision, which is what the bound selector hook requires.
    const menuSource = controller.menu;
    // The pending records request: raised by the row menu, answered by the
    // overlay dialog. It lives in this apply closure (the pattern ui-workspace
    // uses for its rename dialog) because the row unmounts with its menu while
    // the dialog must outlive it — no React context crosses the slot boundary.
    const recordsRequest = createSnapshotStore(null);
    // Conflict resolution request: raised by the row's conflict button; the
    // dialog outlives the row and shows both sides until the user chooses.
    const conflictRequest = createSnapshotStore(null);
    // Remove-sync/delete-session confirmation request: raised by the row menu
    // and the selection tree, answered by the frame-wide overlay dialog.
    const actionRequest = createSnapshotStore(null);
    // Registration-time text (the nav label thunk) and the inject faces share
    // one bound translate; copy freshness rides the locale revision.
    const t = ctx.locale.bind(NS);
    // Composer blocks raised by an open conflict dialog. Tracked so plugin
    // disposal can clear them instead of leaving an input disabled.
    const composerHolds = new Set();
    const holdComposer = (sessionId) => {
        try {
            const conversation = ctx.get('conversation');
            const blocks = conversation?.blocks;
            if (blocks === undefined)
                return () => { };
            // Do not overwrite a block another plugin already raised.
            if (blocks.storeFor(sessionId).getSnapshot() !== undefined)
                return () => { };
            const block = { reason: t('conflictComposerLocked') };
            blocks.set(sessionId, block);
            let released = false;
            const release = () => {
                if (released)
                    return;
                released = true;
                composerHolds.delete(release);
                try {
                    if (blocks.storeFor(sessionId).getSnapshot() === block)
                        blocks.set(sessionId, undefined);
                }
                catch { /* fail-soft: the session may already be gone */ }
            };
            composerHolds.add(release);
            return release;
        }
        catch {
            return () => { };
        }
    };
    const injected = () => ({
        controller,
        t,
        hooks: { snapshot: snapshotSource },
        // The collection rows open the same records dialog the sidebar row menu
        // raises; both answer the one request store declared above.
        requestRecords: (sessionId, displayTitle) => { recordsRequest.set({ sessionId, displayTitle }); },
        requestAction: (sessionId, displayTitle, action, synced) => {
            actionRequest.set({ sessionId, displayTitle, action, synced });
        },
    });
    // The sidebar footer status dot shares the page controller and refreshes
    // on the same pushed invalidations (the footer itself polls for status).
    const footerInjected = () => ({
        controller,
        t,
        hooks: { snapshot: snapshotSource },
    });
    const dotInjected = () => ({
        controller,
        t,
        hooks: { snapshot: snapshotSource },
        requestConflict: (sessionId, displayTitle) => { conflictRequest.set({ sessionId, displayTitle }); },
        requestImages: () => { void controller.openImages(); },
    });
    const menuInjected = () => ({
        hooks: { menu: menuSource },
        selectSession: (sessionId) => { void controller.selectSession(sessionId); },
        requestRecords: (sessionId, displayTitle) => { recordsRequest.set({ sessionId, displayTitle }); },
        requestAction: (sessionId, displayTitle, action, synced) => {
            actionRequest.set({ sessionId, displayTitle, action, synced });
        },
        t,
    });
    const dialogInjected = () => ({
        controller,
        hooks: { request: recordsRequest },
        settleRequest: () => { recordsRequest.set(null); },
        t,
    });
    const conflictInjected = () => ({
        controller,
        hooks: { request: conflictRequest },
        settleRequest: () => { conflictRequest.set(null); },
        holdComposer,
        t,
    });
    const attachmentInjected = () => ({
        controller,
        t,
        hooks: { snapshot: snapshotSource },
    });
    const actionInjected = () => ({
        controller,
        hooks: { request: actionRequest },
        settleRequest: () => { actionRequest.set(null); },
        t,
    });
    // The row menu decides from two facts before the Sync page is ever opened:
    // whether the plugin is configured (the status view) and which sessions this
    // machine has selected (the tree). Both are read once at client start; from
    // then on the controller refreshes them after every mutation and this
    // closure on every pushed invalidation. Both reads are fail-soft — an
    // unreachable route simply leaves the menu hidden.
    void controller.refreshStatus();
    void controller.refreshSelection();
    ctx.effect(() => {
        const disposers = [
            // The form publishes every accepted section (this page's own writes and
            // any other editor's); the page adopts it without another round-trip.
            form.subscribe(() => { controller.adoptSettings(); }),
            ctx.remote.$on('settings/document-updated', (ns) => {
                if (ns !== SESSION_SYNC_SETTINGS_NAMESPACE)
                    return;
                refreshIfLoaded(controller);
                // Enabling the plugin (or pointing it at another repo) changes what
                // the status and the selection route answer, and the row menu reads both.
                void controller.refreshStatus();
                void controller.refreshSelection();
            }),
            ctx.on('connection/reset', () => {
                refreshIfLoaded(controller);
                void controller.refreshStatus();
                void controller.refreshSelection();
            }),
        ];
        return () => { for (const dispose of disposers)
            dispose(); };
    }, 'session-sync: pushed invalidations');
    ctx.effect(() => () => {
        for (const release of [...composerHolds])
            release();
    }, 'session-sync: composer blocks');
    ctx.slots.inject('settings.section', () => ctx.slots.register({
        name: 'settings.section',
        id: 'sync',
        order: 30,
        label: () => t('nav'),
        inject: injected,
    }, SyncSection));
    ctx.slots.inject('sidebar.footer.action', () => ctx.slots.register({
        name: 'sidebar.footer.action',
        id: 'moss-session-sync-status',
        order: 0,
        inject: footerInjected,
    }, SyncStatusFooter));
    // Order 500 places the entry after ui-workspace's shipped pin/rename/fork/
    // archive rows (100…400).
    // `leading` is the only seat adjacent to the row title: `trailing` renders
    // after the timestamp. Order 10 keeps it ahead of ui-workspace's pin/archive
    // actions (100/200); it renders nothing for sessions outside the sync set.
    ctx.slots.inject('sidebar.session.row.leading', () => ctx.slots.register({
        name: 'sidebar.session.row.leading',
        id: 'moss-session-sync.state',
        order: 10,
        inject: dotInjected,
    }, SessionSyncDot));
    ctx.slots.inject('sidebar.workspaces.session.menu.item', () => ctx.slots.register({
        name: 'sidebar.workspaces.session.menu.item',
        id: 'moss-session-sync.toggle',
        order: 500,
        inject: menuInjected,
    }, SessionSyncMenuItem));
    // Order 0: the overlay is a list and this entry only occupies it while a
    // request is pending, so it never competes with a toast for the same slot.
    ctx.slots.inject('shell.overlay', () => ctx.slots.register({
        name: 'shell.overlay',
        id: 'moss-session-sync.dialog',
        order: 0,
        inject: dialogInjected,
    }, SessionSyncDialog));
    ctx.slots.inject('shell.overlay', () => ctx.slots.register({
        name: 'shell.overlay',
        id: 'moss-session-sync.conflict-dialog',
        order: 1,
        inject: conflictInjected,
    }, SessionSyncConflictDialog));
    ctx.slots.inject('shell.overlay', () => ctx.slots.register({
        name: 'shell.overlay',
        id: 'moss-session-sync.attachment-dialog',
        order: 2,
        inject: attachmentInjected,
    }, SessionSyncAttachmentDialog));
    ctx.slots.inject('shell.overlay', () => ctx.slots.register({
        name: 'shell.overlay',
        id: 'moss-session-sync.action-dialog',
        order: 3,
        inject: actionInjected,
    }, SessionSyncActionDialog));
}
//# sourceMappingURL=index.js.map