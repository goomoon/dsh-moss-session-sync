/**
 * Sync status footer action: a compact status dot beside the sidebar
 * Settings trigger showing the session-sync health (normal / abnormal /
 * syncing) plus the last sync instant. Rendered only while the plugin is
 * configured — an unconfigured plugin takes no sidebar space. The page
 * controller supplies the snapshot; this component owns its own periodic
 * refresh (the host pushes no periodic status frames).
 */
import type { HostObservable, PropsHooks, PropsRuntime } from '@deepseek-ai/dsh-client-ui-slots';
import type { SyncSectionController, SyncSectionState } from './controller.ts';
import type { en } from './locales.ts';
/** Injected dependencies of {@link SyncStatusFooter} (slot `inject`). */
export interface SyncStatusFooterInjected {
    /** The page controller (the same snapshot the Sync page renders). */
    controller: SyncSectionController;
    /** Bare snapshot source; the renderer binds it into the `useSnapshot` prop. */
    hooks: {
        snapshot: HostObservable<SyncSectionState>;
    };
    /** Footer copy. */
    t: (key: keyof typeof en, params?: Record<string, unknown>) => string;
}
/**
 * Props delivered by the slot outlet: the wide flag plus the inject face,
 * whose reserved `hooks` compartment arrives as the bound `useSnapshot` hook.
 */
export type SyncStatusFooterProps = Partial<PropsRuntime<'sidebar.footer.action'>> & Partial<Omit<SyncStatusFooterInjected, 'hooks'>> & Partial<PropsHooks<SyncStatusFooterInjected['hooks']>>;
/**
 * Render the sync status beside Settings.
 * @param props - composed slot props (wide flag + injected face).
 * @returns the status row, or nothing while the plugin is unconfigured.
 */
export declare function SyncStatusFooter({ wide, controller, useSnapshot, t, }: SyncStatusFooterProps): import("react").JSX.Element | null;
