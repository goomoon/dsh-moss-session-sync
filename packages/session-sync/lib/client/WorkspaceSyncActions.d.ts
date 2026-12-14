/**
 * Workspace-header quick actions: Sync now and pause/resume automatic sync.
 *
 * The workspace tree does not publish a header-action slot, so the buttons are
 * portaled into its section header. The header is host DOM, not ours: the
 * portal fails soft when it is absent (for example in a narrow rail or an
 * older host), and is re-attached when the host replaces the header.
 */
import type { SyncSectionController, SyncSectionState } from './controller.ts';
import type { en } from './locales.ts';
/** Props handed down by the footer, which owns the injected controller face. */
export interface WorkspaceSyncActionsProps {
    wide?: boolean;
    controller?: SyncSectionController;
    useSnapshot?: (selector: (state: SyncSectionState) => SyncSectionState) => SyncSectionState;
    t?: (key: keyof typeof en, params?: Record<string, unknown>) => string;
}
/**
 * Render the workspace-header actions through a portal into the host header.
 * @param props - controller, snapshot hook, translator, and sidebar width flag.
 * @returns the portal when the wide sidebar header exists, otherwise null.
 */
export declare function WorkspaceSyncActions({ wide, controller, useSnapshot, t }: WorkspaceSyncActionsProps): import("react").ReactPortal | null;
