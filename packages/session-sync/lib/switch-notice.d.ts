/**
 * Switch-notice injection: the first user chat in a session whose log this
 * machine just extended from the sync repo gets one notice attributed to this
 * package's own message source, telling the model that the history came from
 * another machine and that the local working directory is authoritative from
 * here on.
 *
 * The notice follows the agent-instructions pattern: it is a durable
 * `user/message` folded right after the claimed batch in the pre-step
 * waterfall, so the direct prompt precedes it and the driver-appended runtime
 * context follows it. Because it is durable, every later turn on the same
 * machine sees it in history — the "以本机为准" stance persists — and the
 * one-shot mark (armed per imported session by the engine, consumed here)
 * guarantees the same machine never injects it again. The message is
 * machine-neutral on purpose: it travels with the log through git like any
 * other event, and the machine that imports it later arms its own notice
 * for its own first chat.
 * @module dsh-moss-session-sync/switch-notice
 */
import type { Agent, PreStepDecision } from '@deepseek-ai/dsh-agent';
import type { ContextFormed } from '@deepseek-ai/dsh-llm';
import type { UserMessage } from '@deepseek-ai/dsh-session';
declare module '@deepseek-ai/dsh-llm' {
    interface MessageSourceMap {
        /** Durable cross-machine switch notice produced by this plugin. */
        'session-sync': {
            kind: 'session-sync';
        } & ContextFormed;
    }
}
/** Source kind of the injected notice (this package's own `MessageSourceMap` entry). */
export declare const SWITCH_NOTICE_PLUGIN = "session-sync";
/**
 * Model-facing notice injected on the first chat after a machine switch.
 * Deliberately machine-neutral: it names no absolute path, because the
 * harness already tells the model the current working directory in every
 * turn's runtime context, and the message itself syncs to the repo verbatim.
 */
export declare const SWITCH_NOTICE_TEXT: string;
/** One-line transcript-row summary of the notice (well under the 120-char bound). */
export declare const SWITCH_NOTICE_SUMMARY = "\u4F1A\u8BDD\u5DF2\u5207\u6362\u5230\u672C\u673A\uFF1A\u8DEF\u5F84\u4EE5\u672C\u673A\u5DE5\u4F5C\u76EE\u5F55\u4E3A\u51C6";
/** Build the durable switch-notice message (this package's source kind, `notice` form). */
export declare function createSwitchNoticeMessage(): UserMessage;
/** Outcome of one pre-step decision review. */
export interface SwitchNoticeDecision {
    /** The decision to return from the pre-step listener. */
    decision: PreStepDecision;
    /** Whether the notice was injected (and the one-shot mark should be consumed). */
    consumed: boolean;
}
/**
 * Inject the switch notice into a pre-step decision when the session carries
 * a pending mark (imported from the repo) and the claimed batch holds a real
 * user message — the first chat after the machine switch. Non-user activity
 * (wakes, tool continuations) neither injects nor consumes the mark, and a
 * decision another listener emptied is left untouched so the notice cannot
 * fabricate a model turn on its own.
 * @param pending - session ids this machine imported and has not noticed yet.
 * @param agent - the agent driving the session.
 * @param claimed - this step's claimed messages (the payload's `messages`).
 * @param decision - the post-waterfall decision of this pre-step.
 * @returns the possibly-updated decision and whether the mark was consumed.
 */
export declare function withSwitchNotice(pending: ReadonlySet<string>, agent: Agent, claimed: readonly UserMessage[], decision: PreStepDecision): SwitchNoticeDecision;
