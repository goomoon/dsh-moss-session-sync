/**
 * Session-sync settings plugin, browser half. It registers the Sync page
 * under the settings shell's section ledger, the plugin's own entry in the
 * session row's "..." menu, and the records dialog that entry raises into the
 * frame-wide overlay; the settings section itself comes from the shared
 * configuration form of the `session-sync` Host entry (reads and
 * revision-fenced writes), while the status, the selection tree, the
 * per-session records, the manual actions, and the cycle log arrive through
 * the plugin's own same-origin HTTP API (registered Host-side on the open
 * `webServer` seam). No harness core package is modified, and no host state
 * of this package's own exists client-side.
 *
 * The selection tree is the v2 currency shared by all three surfaces: the
 * page renders it, and the row menu reads a derived projection of it to label
 * itself. It is therefore loaded once at client start — before any settings
 * page is opened — and refreshed after every mutation, on the pushed
 * invalidations, and after a manual cycle.
 */
import type { Context as ClientContext } from '@deepseek-ai/cordis';
import { SyncSectionController } from './controller.ts';
import { type SyncKey } from './locales.ts';
export type { SyncSectionInjected, SyncSectionProps } from './SyncSection.tsx';
export type { SyncStatusFooterInjected, SyncStatusFooterProps } from './SyncStatusFooter.tsx';
export type { SessionSyncDotInjected, SessionSyncDotProps } from './SessionSyncDot.tsx';
export type { SessionSyncMenuItemInjected, SessionSyncMenuItemProps } from './SessionSyncMenuItem.tsx';
export type { SessionSyncDialogInjected, SessionSyncDialogProps, SyncRecordsRequest } from './SessionSyncDialog.tsx';
export type { SyncKey } from './locales.ts';
declare module '@deepseek-ai/dsh-client-ui-slots' {
    interface LocaleNamespaceMap {
        /** The Sync page, its row-menu entry, and its records dialog. */
        'settings.sync': SyncKey;
    }
}
/**
 * Required services (cordis fiber inject). The target slots are declared by
 * ui-settings, ui-sidebar, ui-workspace, and ui-layout's applies, whose
 * activation order relative to this one is NOT constrained; registration
 * depends on those slots through `slots.inject()`. `configForms` owns the
 * `session-sync` entry's section reads and writes.
 */
export declare const inject: string[];
/**
 * Refetch the page snapshot only after its first load: an unopened Sync page
 * must not fetch on background invalidations.
 * @param controller - the page controller.
 */
export declare function refreshIfLoaded(controller: SyncSectionController): void;
/**
 * Register the Sync section, the session-row menu entry, and the records
 * dialog once their slot declarations are on the ledger, keep the page and
 * the selection fresh on pushed invalidation, and raise the dialog request
 * the menu entry hands to the overlay.
 * @param ctx - client root context.
 */
export declare function apply(ctx: ClientContext): void;
