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
import { createStore } from 'zustand/vanilla';
import { subscribeWithSelector } from 'zustand/middleware';
import { shallow } from 'zustand/shallow';
import { produce } from 'immer';
/**
 * Shallow equality for selector slices (zustand/shallow semantics; travels
 * with the engine so hook consumers need no zustand dependency).
 * @param a - left value.
 * @param b - right value.
 * @returns whether the values are shallowly equal.
 */
export function shallowEqual(a, b) {
    return shallow(a, b);
}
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
export function deriveSnapshot(source, project) {
    let seen;
    let value;
    return {
        getSnapshot: () => {
            const snapshot = source.getSnapshot();
            if (value === undefined || snapshot !== seen) {
                seen = snapshot;
                value = project(snapshot);
            }
            return value;
        },
        subscribe: listener => source.subscribe(listener),
    };
}
/** Batches subscriber notification into one flush per animation frame. */
function rafBatch(notify) {
    // Fall back to microtask batching where rAF is absent (node unit tests);
    // both preserve the N-changes=1-notification contract within a tick.
    const schedule = typeof requestAnimationFrame === 'function'
        ? (fn) => { requestAnimationFrame(() => { fn(); }); }
        : (fn) => { queueMicrotask(fn); };
    let scheduled = false;
    return () => {
        if (scheduled)
            return;
        scheduled = true;
        schedule(() => {
            scheduled = false;
            notify();
        });
    };
}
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
export function createSnapshotStore(init, opts) {
    // Immer enters through produce() in update() below (identical semantics to
    // the immer middleware without its setState-signature mutator generics).
    const withSelector = subscribeWithSelector(() => init);
    const api = createStore()(withSelector);
    let subscribe = (fn) => api.subscribe(fn);
    if (opts?.flush === 'raf') {
        const listeners = new Set();
        const flush = rafBatch(() => { for (const fn of [...listeners])
            fn(); });
        api.subscribe(flush);
        subscribe = (fn) => {
            listeners.add(fn);
            return () => { listeners.delete(fn); };
        };
    }
    return {
        getSnapshot: () => api.getState(),
        subscribe: fn => subscribe(fn),
        update: (mutator) => {
            // Immer's produce (not setState's partial-merge path) so scalar and
            // array roots replace correctly; produce also freezes in dev.
            api.setState(produce(api.getState(), (draft) => { mutator(draft); }), true);
        },
        set: (next) => {
            api.setState(next, true);
        },
    };
}
//# sourceMappingURL=store.js.map