/**
 * Draft-and-save model for the sync settings form. The section used to commit
 * every edit on change (text fields on blur), which made a half-typed value a
 * write the host could refuse. Here the page keeps one draft, computes a patch
 * of exactly the changed fields, validates locally with the same rules the
 * host enforces, and writes once when the user saves.
 *
 * `settingsSignature` is the canonical text of the values a patch may change,
 * so "changed" costs one template string and stays correct for the nested
 * cleanup block. v2 removed the project-mapping list: what synchronizes is the
 * explicit session selection, which is not a settings field at all.
 * @module dsh-moss-session-sync/settings-form
 */
import type { SyncSettingsDraft } from './controller.ts';
/** One settled validation message; `field` is the control it belongs to. */
export interface ValidationIssue {
    /** Field the message is about. */
    field: 'remote' | 'branch' | 'interval';
    /** Already-localized message. */
    message: string;
}
/** Localized messages {@link validateDraft} reports. */
export interface ValidationCopy {
    /** The master switch is on, so a remote is required. */
    remoteRequired: string;
    /** The branch field is blank. */
    branchBlank: string;
    /** The cadence is not a positive whole number of minutes. */
    intervalInvalid: string;
}
/**
 * Canonical text of the values a settings patch can change, over the *trimmed*
 * form of the text fields: the host stores trimmed values, so `" main "` and
 * `"main"` are the same setting and a stray space must not read as an edit the
 * user still has to save.
 * @param settings - the section to canonicalize.
 * @returns the canonical text.
 */
export declare function settingsSignature(settings: SyncSettingsDraft): string;
/**
 * Whether the draft currently differs from the settings the host holds.
 * @param draft - what the form currently shows.
 * @param settings - what the host currently holds.
 * @returns whether a save would change anything.
 */
export declare function isDirty(draft: SyncSettingsDraft, settings: SyncSettingsDraft): boolean;
/**
 * The patch that turns `settings` into `draft`, holding only the changed
 * fields. Text is trimmed here, so a trailing space the user typed never
 * reaches the host as a change of its own.
 * @param draft - what the form currently shows.
 * @param settings - what the host currently holds.
 * @returns a patch for the settings write, or `undefined` when nothing changed.
 */
export declare function settingsPatch(draft: SyncSettingsDraft, settings: SyncSettingsDraft): Record<string, unknown> | undefined;
/**
 * Rebuild an editable draft from the resolved settings section.
 * @param settings - the host's resolved section.
 * @returns a fresh draft the form may mutate.
 */
export declare function draftFromSettings(settings: SyncSettingsDraft): SyncSettingsDraft;
/**
 * Syntax and cross-field validation over the draft, mirroring the rules the
 * host enforces so a mistake is named next to its own field instead of
 * arriving as one opaque write error after a round trip. It never rejects a
 * value the host would accept.
 * @param draft - the draft to check.
 * @param copy - localized messages.
 * @returns every issue found, in field order.
 */
export declare function validateDraft(draft: SyncSettingsDraft, copy: ValidationCopy): ValidationIssue[];
