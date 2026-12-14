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
import type { HostObservable, PropsHooks, PropsRuntime } from '@deepseek-ai/dsh-client-ui-slots';
import type { SyncSectionController, SyncSectionState } from './controller.ts';
import type { en } from './locales.ts';
/** Injected dependencies of {@link SyncSection} (slot `inject`). */
export interface SyncSectionInjected {
    /** The page controller (loaded on mount, refreshed on pushed invalidations). */
    controller: SyncSectionController;
    /** Bare snapshot source; the renderer binds it into the `useSnapshot` prop. */
    hooks: {
        snapshot: HostObservable<SyncSectionState>;
    };
    /** Raise the per-session sync records dialog the collection rows open. */
    requestRecords: (sessionId: string, displayTitle: string) => void;
    /** Raise the remove-sync/delete-session confirmation dialog. */
    requestAction: (sessionId: string, displayTitle: string, action: 'remove-sync' | 'delete-session', synced: boolean) => void;
    /** Section copy. */
    t: (key: keyof typeof en, params?: Record<string, unknown>) => string;
}
/**
 * Props delivered by the slot outlet: the runtime share spread flat plus the
 * inject face, whose reserved `hooks` compartment arrives as the bound
 * `useSnapshot` hook.
 */
export type SyncSectionProps = Partial<PropsRuntime<'settings.section'>> & Partial<Omit<SyncSectionInjected, 'hooks'>> & Partial<PropsHooks<SyncSectionInjected['hooks']>>;
/**
 * Render the sync settings page.
 * @param props - composed slot props (runtime share + injected face).
 * @returns the section element tree.
 */
export declare function SyncSection({ controller, useSnapshot, requestRecords, requestAction, t, }: SyncSectionProps): import("react").JSX.Element | null;
