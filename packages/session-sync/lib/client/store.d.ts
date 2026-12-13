/**
 * Snapshot-store engine for this plugin's page state.
 *
 * Vendored (trimmed) from the DeepSeek Harness snapshot-store engine
 * (`packages/client/store`, MIT, (c) DeepSeek): zustand vanilla + immer
 * produce + subscribeWithSelector, reduced to the bare observable the
 * settings page needs — `createSnapshotStore`, `deriveSnapshot`, plus the
 * `SnapshotStore` type.
 * The published `@deepseek-ai/dsh-client-store` ships this surface only as
 * a browser bundle, so a third-party plugin that wants node-side tests
 * vendors the small engine instead of depending on the harness module
 * table. The harness slot renderer binds this identical
 * `{ getSnapshot, subscribe }` contract when the apply face declares the
 * store under its reserved inject `hooks` compartment.
 */
/** Minimal observable snapshot source: session objects and snapshot stores both satisfy it. */
export interface ObservableSnapshot<T> {
    getSnapshot(): T;
    subscribe(fn: () => void): () => void;
}
/** Writable snapshot store (bare data face; the slot renderer synthesizes React selector hooks from it). */
export interface SnapshotStore<T> extends ObservableSnapshot<T> {
    /**
     * Mutate the state through an immer draft.
     * @param mutator - draft mutator.
     */
    update(mutator: (draft: T) => void): void;
    /**
     * Replace the state wholesale.
     * @param next - next state.
     */
    set(next: T): void;
}
/**
 * Shallow equality for selector slices (zustand/shallow semantics; travels
 * with the engine so hook consumers need no zustand dependency).
 * @param a - left value.
 * @param b - right value.
 * @returns whether the values are shallowly equal.
 */
export declare function shallowEqual(a: unknown, b: unknown): boolean;
/**
 * Project one observable into another, recomputing only when the source
 * snapshot changes identity. Vendored from the harness row actions' `derive`
 * helper for the same reason: a consumer hook binds this projection with
 * `useSyncExternalStore`, which requires `getSnapshot()` to return the same
 * value until something actually changed — a projection rebuilt per read
 * would re-render forever.
 * @param source - the observable to project.
 * @param project - pure projection of one source snapshot.
 * @returns the projected observable, subscribing through the source.
 */
export declare function deriveSnapshot<S, T>(source: ObservableSnapshot<S>, project: (snapshot: S) => T): ObservableSnapshot<T>;
/**
 * Create a snapshot store.
 *
 * Flush default is 'sync' (controlled inputs need same-tick echo); frame-driven
 * stores opt into 'raf', where a frame's worth of updates coalesces into one
 * notification.
 *
 * @param init - initial state.
 * @param opts - flush mode.
 * @returns the store.
 */
export declare function createSnapshotStore<T>(init: T, opts?: {
    flush?: 'raf' | 'sync';
}): SnapshotStore<T>;
