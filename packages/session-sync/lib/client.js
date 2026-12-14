window.__ModuleLoader__.load({
	id: "dsh-moss-session-sync",
	factory: (require) => {
		var module = { exports: {} };
		var exports = module.exports;
		Object.defineProperty(exports, Symbol.toStringTag, { value: "Module" });
		let react = require("react");
		let _deepseek_ai_dsh_client_ui_primitives = require("@deepseek-ai/dsh-client-ui-primitives");
		let react_jsx_runtime = require("react/jsx-runtime");
		let react_dom = require("react-dom");
		//#region ../../node_modules/.pnpm/zustand@4.4.7_@types+react@19.3.3_immer@10.2.0_react@19.3.1/node_modules/zustand/esm/vanilla.mjs
		const createStoreImpl = (createState) => {
			let state;
			const listeners = /* @__PURE__ */ new Set();
			const setState = (partial, replace) => {
				const nextState = typeof partial === "function" ? partial(state) : partial;
				if (!Object.is(nextState, state)) {
					const previousState = state;
					state = (replace != null ? replace : typeof nextState !== "object" || nextState === null) ? nextState : Object.assign({}, state, nextState);
					listeners.forEach((listener) => listener(state, previousState));
				}
			};
			const getState = () => state;
			const subscribe = (listener) => {
				listeners.add(listener);
				return () => listeners.delete(listener);
			};
			const destroy = () => {
				listeners.clear();
			};
			const api = {
				setState,
				getState,
				subscribe,
				destroy
			};
			state = createState(setState, getState, api);
			return api;
		};
		const createStore = (createState) => createState ? createStoreImpl(createState) : createStoreImpl;
		//#endregion
		//#region ../../node_modules/.pnpm/zustand@4.4.7_@types+react@19.3.3_immer@10.2.0_react@19.3.1/node_modules/zustand/esm/middleware.mjs
		const subscribeWithSelectorImpl = (fn) => (set, get, api) => {
			const origSubscribe = api.subscribe;
			api.subscribe = (selector, optListener, options) => {
				let listener = selector;
				if (optListener) {
					const equalityFn = (options == null ? void 0 : options.equalityFn) || Object.is;
					let currentSlice = selector(api.getState());
					listener = (state) => {
						const nextSlice = selector(state);
						if (!equalityFn(currentSlice, nextSlice)) {
							const previousSlice = currentSlice;
							optListener(currentSlice = nextSlice, previousSlice);
						}
					};
					if (options == null ? void 0 : options.fireImmediately) optListener(currentSlice, currentSlice);
				}
				return origSubscribe(listener);
			};
			return fn(set, get, api);
		};
		const subscribeWithSelector = subscribeWithSelectorImpl;
		//#endregion
		//#region ../../node_modules/.pnpm/immer@10.2.0/node_modules/immer/dist/immer.mjs
		var NOTHING = Symbol.for("immer-nothing");
		var DRAFTABLE = Symbol.for("immer-draftable");
		var DRAFT_STATE = Symbol.for("immer-state");
		function die(error, ...args) {
			throw new Error(`[Immer] minified error nr: ${error}. Full error at: https://bit.ly/3cXEKWf`);
		}
		var getPrototypeOf = Object.getPrototypeOf;
		function isDraft(value) {
			return !!value && !!value[DRAFT_STATE];
		}
		function isDraftable(value) {
			if (!value) return false;
			return isPlainObject(value) || Array.isArray(value) || !!value[DRAFTABLE] || !!value.constructor?.[DRAFTABLE] || isMap(value) || isSet(value);
		}
		var objectCtorString = Object.prototype.constructor.toString();
		var cachedCtorStrings = /* @__PURE__ */ new WeakMap();
		function isPlainObject(value) {
			if (!value || typeof value !== "object") return false;
			const proto = Object.getPrototypeOf(value);
			if (proto === null || proto === Object.prototype) return true;
			const Ctor = Object.hasOwnProperty.call(proto, "constructor") && proto.constructor;
			if (Ctor === Object) return true;
			if (typeof Ctor !== "function") return false;
			let ctorString = cachedCtorStrings.get(Ctor);
			if (ctorString === void 0) {
				ctorString = Function.toString.call(Ctor);
				cachedCtorStrings.set(Ctor, ctorString);
			}
			return ctorString === objectCtorString;
		}
		function each(obj, iter, strict = true) {
			if (getArchtype(obj) === 0) (strict ? Reflect.ownKeys(obj) : Object.keys(obj)).forEach((key) => {
				iter(key, obj[key], obj);
			});
			else obj.forEach((entry, index) => iter(index, entry, obj));
		}
		function getArchtype(thing) {
			const state = thing[DRAFT_STATE];
			return state ? state.type_ : Array.isArray(thing) ? 1 : isMap(thing) ? 2 : isSet(thing) ? 3 : 0;
		}
		function has(thing, prop) {
			return getArchtype(thing) === 2 ? thing.has(prop) : Object.prototype.hasOwnProperty.call(thing, prop);
		}
		function set(thing, propOrOldValue, value) {
			const t = getArchtype(thing);
			if (t === 2) thing.set(propOrOldValue, value);
			else if (t === 3) thing.add(value);
			else thing[propOrOldValue] = value;
		}
		function is(x, y) {
			if (x === y) return x !== 0 || 1 / x === 1 / y;
			else return x !== x && y !== y;
		}
		function isMap(target) {
			return target instanceof Map;
		}
		function isSet(target) {
			return target instanceof Set;
		}
		function latest(state) {
			return state.copy_ || state.base_;
		}
		function shallowCopy(base, strict) {
			if (isMap(base)) return new Map(base);
			if (isSet(base)) return new Set(base);
			if (Array.isArray(base)) return Array.prototype.slice.call(base);
			const isPlain = isPlainObject(base);
			if (strict === true || strict === "class_only" && !isPlain) {
				const descriptors = Object.getOwnPropertyDescriptors(base);
				delete descriptors[DRAFT_STATE];
				let keys = Reflect.ownKeys(descriptors);
				for (let i = 0; i < keys.length; i++) {
					const key = keys[i];
					const desc = descriptors[key];
					if (desc.writable === false) {
						desc.writable = true;
						desc.configurable = true;
					}
					if (desc.get || desc.set) descriptors[key] = {
						configurable: true,
						writable: true,
						enumerable: desc.enumerable,
						value: base[key]
					};
				}
				return Object.create(getPrototypeOf(base), descriptors);
			} else {
				const proto = getPrototypeOf(base);
				if (proto !== null && isPlain) return { ...base };
				const obj = Object.create(proto);
				return Object.assign(obj, base);
			}
		}
		function freeze(obj, deep = false) {
			if (isFrozen(obj) || isDraft(obj) || !isDraftable(obj)) return obj;
			if (getArchtype(obj) > 1) Object.defineProperties(obj, {
				set: dontMutateMethodOverride,
				add: dontMutateMethodOverride,
				clear: dontMutateMethodOverride,
				delete: dontMutateMethodOverride
			});
			Object.freeze(obj);
			if (deep) Object.values(obj).forEach((value) => freeze(value, true));
			return obj;
		}
		function dontMutateFrozenCollections() {
			die(2);
		}
		var dontMutateMethodOverride = { value: dontMutateFrozenCollections };
		function isFrozen(obj) {
			if (obj === null || typeof obj !== "object") return true;
			return Object.isFrozen(obj);
		}
		var plugins = {};
		function getPlugin(pluginKey) {
			const plugin = plugins[pluginKey];
			if (!plugin) die(0, pluginKey);
			return plugin;
		}
		var currentScope;
		function getCurrentScope() {
			return currentScope;
		}
		function createScope(parent_, immer_) {
			return {
				drafts_: [],
				parent_,
				immer_,
				canAutoFreeze_: true,
				unfinalizedDrafts_: 0
			};
		}
		function usePatchesInScope(scope, patchListener) {
			if (patchListener) {
				getPlugin("Patches");
				scope.patches_ = [];
				scope.inversePatches_ = [];
				scope.patchListener_ = patchListener;
			}
		}
		function revokeScope(scope) {
			leaveScope(scope);
			scope.drafts_.forEach(revokeDraft);
			scope.drafts_ = null;
		}
		function leaveScope(scope) {
			if (scope === currentScope) currentScope = scope.parent_;
		}
		function enterScope(immer2) {
			return currentScope = createScope(currentScope, immer2);
		}
		function revokeDraft(draft) {
			const state = draft[DRAFT_STATE];
			if (state.type_ === 0 || state.type_ === 1) state.revoke_();
			else state.revoked_ = true;
		}
		function processResult(result, scope) {
			scope.unfinalizedDrafts_ = scope.drafts_.length;
			const baseDraft = scope.drafts_[0];
			if (result !== void 0 && result !== baseDraft) {
				if (baseDraft[DRAFT_STATE].modified_) {
					revokeScope(scope);
					die(4);
				}
				if (isDraftable(result)) {
					result = finalize(scope, result);
					if (!scope.parent_) maybeFreeze(scope, result);
				}
				if (scope.patches_) getPlugin("Patches").generateReplacementPatches_(baseDraft[DRAFT_STATE].base_, result, scope.patches_, scope.inversePatches_);
			} else result = finalize(scope, baseDraft, []);
			revokeScope(scope);
			if (scope.patches_) scope.patchListener_(scope.patches_, scope.inversePatches_);
			return result !== NOTHING ? result : void 0;
		}
		function finalize(rootScope, value, path) {
			if (isFrozen(value)) return value;
			const useStrictIteration = rootScope.immer_.shouldUseStrictIteration();
			const state = value[DRAFT_STATE];
			if (!state) {
				each(value, (key, childValue) => finalizeProperty(rootScope, state, value, key, childValue, path), useStrictIteration);
				return value;
			}
			if (state.scope_ !== rootScope) return value;
			if (!state.modified_) {
				maybeFreeze(rootScope, state.base_, true);
				return state.base_;
			}
			if (!state.finalized_) {
				state.finalized_ = true;
				state.scope_.unfinalizedDrafts_--;
				const result = state.copy_;
				let resultEach = result;
				let isSet2 = false;
				if (state.type_ === 3) {
					resultEach = new Set(result);
					result.clear();
					isSet2 = true;
				}
				each(resultEach, (key, childValue) => finalizeProperty(rootScope, state, result, key, childValue, path, isSet2), useStrictIteration);
				maybeFreeze(rootScope, result, false);
				if (path && rootScope.patches_) getPlugin("Patches").generatePatches_(state, path, rootScope.patches_, rootScope.inversePatches_);
			}
			return state.copy_;
		}
		function finalizeProperty(rootScope, parentState, targetObject, prop, childValue, rootPath, targetIsSet) {
			if (childValue == null) return;
			if (typeof childValue !== "object" && !targetIsSet) return;
			const childIsFrozen = isFrozen(childValue);
			if (childIsFrozen && !targetIsSet) return;
			if (isDraft(childValue)) {
				const res = finalize(rootScope, childValue, rootPath && parentState && parentState.type_ !== 3 && !has(parentState.assigned_, prop) ? rootPath.concat(prop) : void 0);
				set(targetObject, prop, res);
				if (isDraft(res)) rootScope.canAutoFreeze_ = false;
				else return;
			} else if (targetIsSet) targetObject.add(childValue);
			if (isDraftable(childValue) && !childIsFrozen) {
				if (!rootScope.immer_.autoFreeze_ && rootScope.unfinalizedDrafts_ < 1) return;
				if (parentState && parentState.base_ && parentState.base_[prop] === childValue && childIsFrozen) return;
				finalize(rootScope, childValue);
				if ((!parentState || !parentState.scope_.parent_) && typeof prop !== "symbol" && (isMap(targetObject) ? targetObject.has(prop) : Object.prototype.propertyIsEnumerable.call(targetObject, prop))) maybeFreeze(rootScope, childValue);
			}
		}
		function maybeFreeze(scope, value, deep = false) {
			if (!scope.parent_ && scope.immer_.autoFreeze_ && scope.canAutoFreeze_) freeze(value, deep);
		}
		function createProxyProxy(base, parent) {
			const isArray = Array.isArray(base);
			const state = {
				type_: isArray ? 1 : 0,
				scope_: parent ? parent.scope_ : getCurrentScope(),
				modified_: false,
				finalized_: false,
				assigned_: {},
				parent_: parent,
				base_: base,
				draft_: null,
				copy_: null,
				revoke_: null,
				isManual_: false
			};
			let target = state;
			let traps = objectTraps;
			if (isArray) {
				target = [state];
				traps = arrayTraps;
			}
			const { revoke, proxy } = Proxy.revocable(target, traps);
			state.draft_ = proxy;
			state.revoke_ = revoke;
			return proxy;
		}
		var objectTraps = {
			get(state, prop) {
				if (prop === DRAFT_STATE) return state;
				const source = latest(state);
				if (!has(source, prop)) return readPropFromProto(state, source, prop);
				const value = source[prop];
				if (state.finalized_ || !isDraftable(value)) return value;
				if (value === peek(state.base_, prop)) {
					prepareCopy(state);
					return state.copy_[prop] = createProxy(value, state);
				}
				return value;
			},
			has(state, prop) {
				return prop in latest(state);
			},
			ownKeys(state) {
				return Reflect.ownKeys(latest(state));
			},
			set(state, prop, value) {
				const desc = getDescriptorFromProto(latest(state), prop);
				if (desc?.set) {
					desc.set.call(state.draft_, value);
					return true;
				}
				if (!state.modified_) {
					const current2 = peek(latest(state), prop);
					const currentState = current2?.[DRAFT_STATE];
					if (currentState && currentState.base_ === value) {
						state.copy_[prop] = value;
						state.assigned_[prop] = false;
						return true;
					}
					if (is(value, current2) && (value !== void 0 || has(state.base_, prop))) return true;
					prepareCopy(state);
					markChanged(state);
				}
				if (state.copy_[prop] === value && (value !== void 0 || prop in state.copy_) || Number.isNaN(value) && Number.isNaN(state.copy_[prop])) return true;
				state.copy_[prop] = value;
				state.assigned_[prop] = true;
				return true;
			},
			deleteProperty(state, prop) {
				if (peek(state.base_, prop) !== void 0 || prop in state.base_) {
					state.assigned_[prop] = false;
					prepareCopy(state);
					markChanged(state);
				} else delete state.assigned_[prop];
				if (state.copy_) delete state.copy_[prop];
				return true;
			},
			getOwnPropertyDescriptor(state, prop) {
				const owner = latest(state);
				const desc = Reflect.getOwnPropertyDescriptor(owner, prop);
				if (!desc) return desc;
				return {
					writable: true,
					configurable: state.type_ !== 1 || prop !== "length",
					enumerable: desc.enumerable,
					value: owner[prop]
				};
			},
			defineProperty() {
				die(11);
			},
			getPrototypeOf(state) {
				return getPrototypeOf(state.base_);
			},
			setPrototypeOf() {
				die(12);
			}
		};
		var arrayTraps = {};
		each(objectTraps, (key, fn) => {
			arrayTraps[key] = function() {
				arguments[0] = arguments[0][0];
				return fn.apply(this, arguments);
			};
		});
		arrayTraps.deleteProperty = function(state, prop) {
			return arrayTraps.set.call(this, state, prop, void 0);
		};
		arrayTraps.set = function(state, prop, value) {
			return objectTraps.set.call(this, state[0], prop, value, state[0]);
		};
		function peek(draft, prop) {
			const state = draft[DRAFT_STATE];
			return (state ? latest(state) : draft)[prop];
		}
		function readPropFromProto(state, source, prop) {
			const desc = getDescriptorFromProto(source, prop);
			return desc ? `value` in desc ? desc.value : desc.get?.call(state.draft_) : void 0;
		}
		function getDescriptorFromProto(source, prop) {
			if (!(prop in source)) return void 0;
			let proto = getPrototypeOf(source);
			while (proto) {
				const desc = Object.getOwnPropertyDescriptor(proto, prop);
				if (desc) return desc;
				proto = getPrototypeOf(proto);
			}
		}
		function markChanged(state) {
			if (!state.modified_) {
				state.modified_ = true;
				if (state.parent_) markChanged(state.parent_);
			}
		}
		function prepareCopy(state) {
			if (!state.copy_) state.copy_ = shallowCopy(state.base_, state.scope_.immer_.useStrictShallowCopy_);
		}
		var Immer2 = class {
			constructor(config) {
				this.autoFreeze_ = true;
				this.useStrictShallowCopy_ = false;
				this.useStrictIteration_ = true;
				/**
				* The `produce` function takes a value and a "recipe function" (whose
				* return value often depends on the base state). The recipe function is
				* free to mutate its first argument however it wants. All mutations are
				* only ever applied to a __copy__ of the base state.
				*
				* Pass only a function to create a "curried producer" which relieves you
				* from passing the recipe function every time.
				*
				* Only plain objects and arrays are made mutable. All other objects are
				* considered uncopyable.
				*
				* Note: This function is __bound__ to its `Immer` instance.
				*
				* @param {any} base - the initial state
				* @param {Function} recipe - function that receives a proxy of the base state as first argument and which can be freely modified
				* @param {Function} patchListener - optional function that will be called with all the patches produced here
				* @returns {any} a new state, or the initial state if nothing was modified
				*/
				this.produce = (base, recipe, patchListener) => {
					if (typeof base === "function" && typeof recipe !== "function") {
						const defaultBase = recipe;
						recipe = base;
						const self = this;
						return function curriedProduce(base2 = defaultBase, ...args) {
							return self.produce(base2, (draft) => recipe.call(this, draft, ...args));
						};
					}
					if (typeof recipe !== "function") die(6);
					if (patchListener !== void 0 && typeof patchListener !== "function") die(7);
					let result;
					if (isDraftable(base)) {
						const scope = enterScope(this);
						const proxy = createProxy(base, void 0);
						let hasError = true;
						try {
							result = recipe(proxy);
							hasError = false;
						} finally {
							if (hasError) revokeScope(scope);
							else leaveScope(scope);
						}
						usePatchesInScope(scope, patchListener);
						return processResult(result, scope);
					} else if (!base || typeof base !== "object") {
						result = recipe(base);
						if (result === void 0) result = base;
						if (result === NOTHING) result = void 0;
						if (this.autoFreeze_) freeze(result, true);
						if (patchListener) {
							const p = [];
							const ip = [];
							getPlugin("Patches").generateReplacementPatches_(base, result, p, ip);
							patchListener(p, ip);
						}
						return result;
					} else die(1, base);
				};
				this.produceWithPatches = (base, recipe) => {
					if (typeof base === "function") return (state, ...args) => this.produceWithPatches(state, (draft) => base(draft, ...args));
					let patches, inversePatches;
					return [
						this.produce(base, recipe, (p, ip) => {
							patches = p;
							inversePatches = ip;
						}),
						patches,
						inversePatches
					];
				};
				if (typeof config?.autoFreeze === "boolean") this.setAutoFreeze(config.autoFreeze);
				if (typeof config?.useStrictShallowCopy === "boolean") this.setUseStrictShallowCopy(config.useStrictShallowCopy);
				if (typeof config?.useStrictIteration === "boolean") this.setUseStrictIteration(config.useStrictIteration);
			}
			createDraft(base) {
				if (!isDraftable(base)) die(8);
				if (isDraft(base)) base = current(base);
				const scope = enterScope(this);
				const proxy = createProxy(base, void 0);
				proxy[DRAFT_STATE].isManual_ = true;
				leaveScope(scope);
				return proxy;
			}
			finishDraft(draft, patchListener) {
				const state = draft && draft[DRAFT_STATE];
				if (!state || !state.isManual_) die(9);
				const { scope_: scope } = state;
				usePatchesInScope(scope, patchListener);
				return processResult(void 0, scope);
			}
			/**
			* Pass true to automatically freeze all copies created by Immer.
			*
			* By default, auto-freezing is enabled.
			*/
			setAutoFreeze(value) {
				this.autoFreeze_ = value;
			}
			/**
			* Pass true to enable strict shallow copy.
			*
			* By default, immer does not copy the object descriptors such as getter, setter and non-enumrable properties.
			*/
			setUseStrictShallowCopy(value) {
				this.useStrictShallowCopy_ = value;
			}
			/**
			* Pass false to use faster iteration that skips non-enumerable properties
			* but still handles symbols for compatibility.
			*
			* By default, strict iteration is enabled (includes all own properties).
			*/
			setUseStrictIteration(value) {
				this.useStrictIteration_ = value;
			}
			shouldUseStrictIteration() {
				return this.useStrictIteration_;
			}
			applyPatches(base, patches) {
				let i;
				for (i = patches.length - 1; i >= 0; i--) {
					const patch = patches[i];
					if (patch.path.length === 0 && patch.op === "replace") {
						base = patch.value;
						break;
					}
				}
				if (i > -1) patches = patches.slice(i + 1);
				const applyPatchesImpl = getPlugin("Patches").applyPatches_;
				if (isDraft(base)) return applyPatchesImpl(base, patches);
				return this.produce(base, (draft) => applyPatchesImpl(draft, patches));
			}
		};
		function createProxy(value, parent) {
			const draft = isMap(value) ? getPlugin("MapSet").proxyMap_(value, parent) : isSet(value) ? getPlugin("MapSet").proxySet_(value, parent) : createProxyProxy(value, parent);
			(parent ? parent.scope_ : getCurrentScope()).drafts_.push(draft);
			return draft;
		}
		function current(value) {
			if (!isDraft(value)) die(10, value);
			return currentImpl(value);
		}
		function currentImpl(value) {
			if (!isDraftable(value) || isFrozen(value)) return value;
			const state = value[DRAFT_STATE];
			let copy;
			let strict = true;
			if (state) {
				if (!state.modified_) return state.base_;
				state.finalized_ = true;
				copy = shallowCopy(value, state.scope_.immer_.useStrictShallowCopy_);
				strict = state.scope_.immer_.shouldUseStrictIteration();
			} else copy = shallowCopy(value, true);
			each(copy, (key, childValue) => {
				set(copy, key, currentImpl(childValue));
			}, strict);
			if (state) state.finalized_ = false;
			return copy;
		}
		var produce = new Immer2().produce;
		//#endregion
		//#region src/client/store.ts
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
		function deriveSnapshot(source, project) {
			let seen;
			let value;
			return {
				getSnapshot: () => {
					const snapshot = source.getSnapshot();
					if (value === void 0 || snapshot !== seen) {
						seen = snapshot;
						value = project(snapshot);
					}
					return value;
				},
				subscribe: (listener) => source.subscribe(listener)
			};
		}
		/** Batches subscriber notification into one flush per animation frame. */
		function rafBatch(notify) {
			const schedule = typeof requestAnimationFrame === "function" ? (fn) => {
				requestAnimationFrame(() => {
					fn();
				});
			} : (fn) => {
				queueMicrotask(fn);
			};
			let scheduled = false;
			return () => {
				if (scheduled) return;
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
		function createSnapshotStore(init, opts) {
			const withSelector = subscribeWithSelector(() => init);
			const api = createStore()(withSelector);
			let subscribe = (fn) => api.subscribe(fn);
			if (opts?.flush === "raf") {
				const listeners = /* @__PURE__ */ new Set();
				const flush = rafBatch(() => {
					for (const fn of [...listeners]) fn();
				});
				api.subscribe(flush);
				subscribe = (fn) => {
					listeners.add(fn);
					return () => {
						listeners.delete(fn);
					};
				};
			}
			return {
				getSnapshot: () => api.getState(),
				subscribe: (fn) => subscribe(fn),
				update: (mutator) => {
					api.setState(produce(api.getState(), (draft) => {
						mutator(draft);
					}), true);
				},
				set: (next) => {
					api.setState(next, true);
				}
			};
		}
		//#endregion
		//#region src/client/controller.ts
		/** Settings namespace owned by the host session-sync plugin. */
		const SESSION_SYNC_SETTINGS_NAMESPACE = "moss-session-sync";
		/** Interval choices the page offers (minutes). */
		const SYNC_INTERVAL_CHOICES = [
			1,
			5,
			10,
			30
		];
		/** Cleanup period choices the page offers (hours). */
		const CLEANUP_PERIOD_CHOICES = [
			24,
			48,
			72,
			168
		];
		/** Fallback cleanup values the decoder applies when the section omits them. */
		const CLEANUP_DEFAULT_PERIOD_HOURS = 24;
		const CLEANUP_DEFAULT_KEEP_COMMITS = 200;
		/** Error message from any thrown value. */
		function messageOf$2(error) {
			return error instanceof Error ? error.message : String(error);
		}
		/** Decode one resolved section value into the draft shape with safe fallbacks. */
		function decodeSettings(value) {
			if (typeof value !== "object" || value === null) return void 0;
			const section = value;
			const cleanupValue = typeof section["cleanup"] === "object" && section["cleanup"] !== null ? section["cleanup"] : {};
			const periodHours = typeof cleanupValue["periodHours"] === "number" ? cleanupValue["periodHours"] : CLEANUP_DEFAULT_PERIOD_HOURS;
			const keepCommits = typeof cleanupValue["keepCommits"] === "number" ? cleanupValue["keepCommits"] : CLEANUP_DEFAULT_KEEP_COMMITS;
			return {
				enabled: section["enabled"] === true,
				remote: typeof section["remote"] === "string" ? section["remote"] : "",
				branch: typeof section["branch"] === "string" && section["branch"].length > 0 ? section["branch"] : "main",
				intervalMinutes: typeof section["intervalMinutes"] === "number" ? section["intervalMinutes"] : 5,
				cleanup: {
					enabled: cleanupValue["enabled"] === true,
					periodHours: periodHours >= 1 ? periodHours : CLEANUP_DEFAULT_PERIOD_HOURS,
					keepCommits: keepCommits >= 1 ? keepCommits : CLEANUP_DEFAULT_KEEP_COMMITS
				}
			};
		}
		/**
		* Project one page snapshot into the row-menu facts. A session absent from
		* the tree is a local row this machine obviously holds — only a selection
		* row that reports `present: false` can prove otherwise, which is why the
		* unheld set is built from the tree and not from absence.
		* @param state - the current page snapshot.
		* @returns the menu's configuration, selection, and holding facts.
		*/
		function menuStateOf(state) {
			const selected = /* @__PURE__ */ new Set();
			const unheld = /* @__PURE__ */ new Set();
			for (const group of state.selection?.workspaces ?? []) for (const session of group.sessions) {
				selected.add(session.id);
				if (!session.present) unheld.add(session.id);
			}
			for (const pending of state.selection?.pending ?? []) for (const id of pending.sessionIds) selected.add(id);
			for (const id of state.optimistic.added) selected.add(id);
			for (const id of state.optimistic.removed) selected.delete(id);
			return {
				configured: state.sync?.configured === true,
				selected,
				unheld
			};
		}
		/**
		* Whether the page may persist an edit. A ready form owns the answer through
		* its `writable` flag; before one stands (still loading, unavailable, or
		* disposed) the plugin's own settings view decides. Harness 0.2.1-alpha.3
		* removed the form snapshot's `mode` field: an authenticated browser always
		* persists on the Host document, so a ready, writable form is the only
		* editable posture and no process-local fallback can serve a read-only page
		* that the form itself calls writable.
		* @param snapshot - the shared configuration form's current snapshot.
		* @param routeWritable - the plugin's own settings view writable flag, used
		* until the form has an answer of its own.
		* @returns whether write controls are live.
		*/
		function writableFrom(snapshot, routeWritable) {
			return snapshot.status === "ready" ? snapshot.writable : routeWritable;
		}
		/**
		* The page controller (one per settings surface). Loads are generation-
		* guarded so an older response never overwrites a newer one.
		*/
		var SyncSectionController = class {
			api;
			form;
			/** The snapshot the section renders from (uSES-safe store). */
			store = createSnapshotStore({
				status: "idle",
				error: null,
				writable: false,
				settings: void 0,
				sync: void 0,
				selection: void 0,
				selectionError: null,
				optimistic: {
					added: [],
					removed: []
				},
				logs: void 0,
				syncing: false,
				syncError: null,
				sessionError: null,
				cleaning: false,
				attachmentPrompt: null,
				attachmentError: null
			});
			/**
			* The row menu's projection of the snapshot. Stable per source revision,
			* which is what the renderer's bound selector hook needs.
			*/
			menu = deriveSnapshot(this.store, menuStateOf);
			generation = 0;
			selectionGeneration = 0;
			/**
			* @param api - the plugin's HTTP wire face (status, selection, records,
			* manual actions, log).
			* @param form - the shared configuration form of the `session-sync` Host
			* entry, which owns the settings section's reads and writes.
			*/
			constructor(api, form) {
				this.api = api;
				this.form = form;
			}
			/**
			* Refresh the page snapshot: the sync status, then the settings section
			* (the shared form when the Host serves it, otherwise the plugin's own
			* route), then the cycle log and the selection tree (both fail-soft — the
			* page renders without them). A failure of the first two keeps the last
			* good values and surfaces the error.
			* @returns nothing; the snapshot carries the outcome.
			*/
			async load() {
				const generation = ++this.generation;
				this.store.update((state) => {
					state.status = "loading";
					state.error = null;
				});
				let sync;
				try {
					sync = await this.api.status();
				} catch (error) {
					if (generation !== this.generation) return;
					this.store.update((state) => {
						state.status = "error";
						state.error = messageOf$2(error);
					});
					return;
				}
				const snapshot = this.form.getSnapshot();
				let writable = writableFrom(snapshot, true);
				let settings = snapshot.status === "ready" ? decodeSettings(snapshot.value) : void 0;
				if (settings === void 0) {
					let view;
					try {
						view = await this.api.getSettings();
					} catch (error) {
						if (generation !== this.generation) return;
						this.store.update((state) => {
							state.status = "error";
							state.error = messageOf$2(error);
						});
						return;
					}
					writable = writableFrom(snapshot, view.writable);
					settings = decodeSettings(view.settings);
				}
				if (generation !== this.generation) return;
				this.store.update((state) => {
					state.status = "ready";
					state.error = null;
					state.writable = writable;
					state.settings = settings;
					state.sync = sync;
				});
				await this.refreshLogs();
				await this.refreshSelection();
			}
			/**
			* Adopt the shared form's accepted section into the snapshot. The form
			* publishes on every accepted write and Host document change, so this
			* refreshes the visible section without another round-trip.
			* @returns nothing; the snapshot carries the accepted section.
			*/
			adoptSettings() {
				const snapshot = this.form.getSnapshot();
				if (snapshot.status !== "ready") return;
				const settings = decodeSettings(snapshot.value);
				const writable = writableFrom(snapshot, true);
				this.store.update((state) => {
					state.writable = writable;
					if (settings !== void 0) state.settings = settings;
				});
			}
			/** Reload the cycle log into the snapshot (fail-soft: keeps the last good list). */
			async refreshLogs() {
				let logs;
				try {
					logs = await this.api.logs();
				} catch {
					return;
				}
				this.store.update((state) => {
					state.logs = logs;
				});
			}
			/**
			* Read the shared selection tree into the snapshot. Fail-soft on purpose:
			* the row menu and the page keep their last good tree, and the failure is
			* rendered beside it.
			* @returns the failure message, or undefined once the tree landed.
			*/
			async refreshSelection() {
				const generation = ++this.selectionGeneration;
				let selection;
				try {
					selection = await this.api.getSelection();
				} catch (error) {
					const message = messageOf$2(error);
					if (generation === this.selectionGeneration) this.store.update((state) => {
						state.selectionError = message;
					});
					return message;
				}
				if (generation !== this.selectionGeneration) return void 0;
				this.acceptSelection(selection);
			}
			/** Accept one fresh tree as the newest answer and drop the local deltas. */
			acceptSelection(selection) {
				this.selectionGeneration += 1;
				this.store.update((state) => {
					state.selection = selection;
					state.selectionError = null;
					state.optimistic = {
						added: [],
						removed: []
					};
				});
			}
			/**
			* Read the status view into the snapshot without disturbing the page's load
			* state (the field the page's own empty state reads stays untouched). The
			* row menu needs it before the Sync page was ever opened: `configured` is
			* what decides whether the entries render at all.
			* @returns nothing; a failure leaves the last good view in place and the
			* next load, invalidation, or footer poll retries.
			*/
			async refreshStatus() {
				let sync;
				try {
					sync = await this.api.status();
				} catch {
					return;
				}
				this.store.update((state) => {
					state.sync = sync;
				});
			}
			/**
			* Add one session to the shared selection ("同步会话" in the row menu). The
			* local delta lands first so a reopened menu already reads 「会话同步中」;
			* the host starts a cycle with the request, so the status is re-read too.
			* @param id - session to select.
			* @returns the failure message, or undefined once the host accepted it.
			*/
			async selectSession(id) {
				this.store.update((state) => {
					state.sessionError = null;
					state.optimistic = {
						added: state.optimistic.added.includes(id) ? state.optimistic.added : [...state.optimistic.added, id],
						removed: state.optimistic.removed.filter((entry) => entry !== id)
					};
				});
				let selection;
				try {
					selection = await this.api.selectSession(id);
				} catch (error) {
					const message = messageOf$2(error);
					this.store.update((state) => {
						state.sessionError = message;
						state.optimistic = {
							...state.optimistic,
							added: state.optimistic.added.filter((entry) => entry !== id)
						};
					});
					return message;
				}
				this.acceptSelection(selection);
				await this.refreshStatus();
			}
			/**
			* Close sync for one session (the row's 关闭同步 and the dialog's action).
			* The local file is never deleted — only the shared selection entry is.
			* @param id - session to drop from the selection.
			* @returns the failure message, or undefined once the host accepted it.
			*/
			async closeSession(id) {
				this.store.update((state) => {
					state.sessionError = null;
					state.optimistic = {
						added: state.optimistic.added.filter((entry) => entry !== id),
						removed: state.optimistic.removed.includes(id) ? state.optimistic.removed : [...state.optimistic.removed, id]
					};
				});
				let selection;
				try {
					selection = await this.api.closeSession(id);
				} catch (error) {
					const message = messageOf$2(error);
					this.store.update((state) => {
						state.sessionError = message;
						state.optimistic = {
							...state.optimistic,
							removed: state.optimistic.removed.filter((entry) => entry !== id)
						};
					});
					return message;
				}
				this.acceptSelection(selection);
				await this.refreshStatus();
			}
			/**
			* Remove one selected session from the shared sync set without deleting
			* its local conversation. Re-reads the selection and status after the cycle.
			* @param id - session to remove from sync.
			* @returns the action result, or the failure message.
			*/
			async removeFromSync(id) {
				this.store.update((state) => {
					state.sessionError = null;
					state.optimistic = {
						added: state.optimistic.added.filter((entry) => entry !== id),
						removed: state.optimistic.removed.includes(id) ? state.optimistic.removed : [...state.optimistic.removed, id]
					};
				});
				let result;
				try {
					result = await this.api.removeFromSync(id);
				} catch (error) {
					const message = messageOf$2(error);
					this.store.update((state) => {
						state.sessionError = message;
						state.optimistic = {
							...state.optimistic,
							removed: state.optimistic.removed.filter((entry) => entry !== id)
						};
					});
					return { error: message };
				}
				await Promise.all([this.refreshSelection(), this.refreshStatus()]);
				return { result };
			}
			/**
			* Delete a session (standard local action; also cross-device when selected).
			* The host owns all checks and retries; the UI reports its returned state.
			* @param id - session to delete.
			* @returns the action result, or the failure message.
			*/
			async deleteSession(id) {
				this.store.update((state) => {
					state.sessionError = null;
					state.optimistic = {
						added: state.optimistic.added.filter((entry) => entry !== id),
						removed: state.optimistic.removed.includes(id) ? state.optimistic.removed : [...state.optimistic.removed, id]
					};
				});
				let result;
				try {
					result = await this.api.deleteSession(id);
				} catch (error) {
					const message = messageOf$2(error);
					this.store.update((state) => {
						state.sessionError = message;
						state.optimistic = {
							...state.optimistic,
							removed: state.optimistic.removed.filter((entry) => entry !== id)
						};
					});
					return { error: message };
				}
				await Promise.all([this.refreshSelection(), this.refreshStatus()]);
				return { result };
			}
			/**
			* One session's synchronization records, newest first. Unlike the page
			* reads this rejects: the dialog renders its own loading and error states.
			* @param id - session whose records to read.
			* @returns the records the host stores for that session.
			*/
			async loadRecords(id) {
				return await this.api.getRecords(id);
			}
			/**
			* Merge one patch into the `session-sync` settings section through the
			* shared configuration form and reload the snapshot. The Host validates the
			* merged section and refuses an invalid one; the reload then serves the
			* last good value.
			* @param patch - plain-object patch over the section.
			* @returns the failure message, or undefined once the write and reload landed.
			*/
			async update(patch) {
				const ops = Object.entries(patch).map(([field, value]) => ({
					op: "set",
					path: [field],
					value
				}));
				let accepted;
				try {
					accepted = await this.form.mutate(ops);
				} catch (error) {
					return messageOf$2(error);
				}
				if (!accepted && this.hostServed()) try {
					await this.api.updateSettings(patch);
				} catch (error) {
					return messageOf$2(error);
				}
				await this.load();
			}
			/** Whether a live, writable Host-served form owns this page's writes. */
			hostServed() {
				const snapshot = this.form.getSnapshot();
				return snapshot.status === "ready" && snapshot.writable;
			}
			/**
			* Run one sync cycle now and accept the answered status view.
			* @returns the failure message, or undefined once the cycle settled.
			*/
			async syncNow(imageDecisions) {
				if (imageDecisions === void 0) {
					const pendingImages = this.api.pendingImages;
					if (typeof pendingImages === "function") try {
						const pending = await pendingImages.call(this.api);
						if (pending.sessions.length > 0) {
							this.store.update((state) => {
								state.attachmentPrompt = pending.sessions;
								state.attachmentError = null;
							});
							await this.refreshStatus();
							return;
						}
					} catch (error) {
						this.store.update((state) => {
							state.attachmentError = messageOf$2(error);
						});
						return messageOf$2(error);
					}
				}
				this.store.update((state) => {
					state.syncing = true;
					state.syncError = null;
				});
				let status;
				try {
					status = imageDecisions === void 0 ? await this.api.syncNow() : await this.api.syncNow(imageDecisions);
				} catch (error) {
					const message = messageOf$2(error);
					this.store.update((state) => {
						state.syncing = false;
						state.syncError = message;
					});
					return message;
				}
				this.store.update((state) => {
					state.syncing = false;
					state.syncError = null;
					state.sync = status;
					state.attachmentPrompt = null;
					state.attachmentError = null;
				});
				if (imageDecisions === void 0 && Object.values(status.sessionStates).includes("awaiting-images")) try {
					const pending = await this.api.pendingImages();
					if (pending.sessions.length > 0) {
						this.store.update((state) => {
							state.attachmentPrompt = pending.sessions;
						});
						await this.refreshStatus();
					}
				} catch (error) {
					this.store.update((state) => {
						state.attachmentError = messageOf$2(error);
					});
				}
				await this.refreshLogs();
				await this.refreshSelection();
			}
			/** One session's local/cloud conflict preview. */
			async getConflict(id) {
				return this.api.conflict(id);
			}
			/** Keep the whole local or cloud version and refresh the nearby views. */
			async resolveConflict(id, input) {
				const view = await this.api.resolveConflict(id, input);
				await this.refreshStatus();
				await this.refreshSelection();
				return view;
			}
			/** Apply the user's image choices and continue the manual sync. */
			async confirmImages(decisions) {
				const failure = await this.syncNow(decisions);
				if (failure !== void 0) return failure;
				return this.store.getSnapshot().attachmentError ?? void 0;
			}
			/** Close the image prompt without syncing. */
			dismissImages() {
				this.store.update((state) => {
					state.attachmentPrompt = null;
					state.attachmentError = null;
				});
			}
			/** Open the image confirmation dialog for sessions with unconfirmed images. */
			async openImages() {
				if (this.api.pendingImages === void 0) return;
				this.store.update((state) => {
					state.attachmentError = null;
				});
				try {
					const pending = await this.api.pendingImages();
					if (pending.sessions.length === 0) {
						await this.refreshStatus();
						return;
					}
					this.store.update((state) => {
						state.attachmentPrompt = pending.sessions;
					});
					await this.refreshStatus();
				} catch (error) {
					this.store.update((state) => {
						state.attachmentError = messageOf$2(error);
					});
				}
			}
			/**
			* Run one git-space cleanup now and accept the answered status view.
			* @returns the failure message, or undefined once the pass settled.
			*/
			async cleanupNow() {
				this.store.update((state) => {
					state.cleaning = true;
					state.syncError = null;
				});
				let status;
				try {
					status = await this.api.cleanupNow();
				} catch (error) {
					const message = messageOf$2(error);
					this.store.update((state) => {
						state.cleaning = false;
						state.syncError = message;
					});
					return message;
				}
				this.store.update((state) => {
					state.cleaning = false;
					state.syncError = null;
					state.sync = status;
				});
				await this.refreshLogs();
			}
		};
		//#endregion
		//#region src/client/settings-form.ts
		/**
		* Canonical text of the values a settings patch can change, over the *trimmed*
		* form of the text fields: the host stores trimmed values, so `" main "` and
		* `"main"` are the same setting and a stray space must not read as an edit the
		* user still has to save.
		* @param settings - the section to canonicalize.
		* @returns the canonical text.
		*/
		function settingsSignature(settings) {
			const { cleanup } = settings;
			return [
				settings.enabled,
				settings.remote.trim(),
				settings.branch.trim(),
				settings.intervalMinutes,
				cleanup.enabled,
				cleanup.periodHours,
				cleanup.keepCommits
			].join("");
		}
		/**
		* Whether the draft currently differs from the settings the host holds.
		* @param draft - what the form currently shows.
		* @param settings - what the host currently holds.
		* @returns whether a save would change anything.
		*/
		function isDirty(draft, settings) {
			return settingsSignature(draft) !== settingsSignature(settings);
		}
		/**
		* The patch that turns `settings` into `draft`, holding only the changed
		* fields. Text is trimmed here, so a trailing space the user typed never
		* reaches the host as a change of its own.
		* @param draft - what the form currently shows.
		* @param settings - what the host currently holds.
		* @returns a patch for the settings write, or `undefined` when nothing changed.
		*/
		function settingsPatch(draft, settings) {
			if (!isDirty(draft, settings)) return void 0;
			const patch = {};
			if (draft.enabled !== settings.enabled) patch["enabled"] = draft.enabled;
			if (draft.remote.trim() !== settings.remote.trim()) patch["remote"] = draft.remote.trim();
			if (draft.branch.trim() !== settings.branch.trim()) patch["branch"] = draft.branch.trim();
			if (draft.intervalMinutes !== settings.intervalMinutes) patch["intervalMinutes"] = draft.intervalMinutes;
			const cleanup = {};
			if (draft.cleanup.enabled !== settings.cleanup.enabled) cleanup["enabled"] = draft.cleanup.enabled;
			if (draft.cleanup.periodHours !== settings.cleanup.periodHours) cleanup["periodHours"] = draft.cleanup.periodHours;
			if (draft.cleanup.keepCommits !== settings.cleanup.keepCommits) cleanup["keepCommits"] = draft.cleanup.keepCommits;
			if (Object.keys(cleanup).length > 0) patch["cleanup"] = cleanup;
			return Object.keys(patch).length > 0 ? patch : void 0;
		}
		/**
		* Rebuild an editable draft from the resolved settings section.
		* @param settings - the host's resolved section.
		* @returns a fresh draft the form may mutate.
		*/
		function draftFromSettings(settings) {
			return {
				enabled: settings.enabled,
				remote: settings.remote,
				branch: settings.branch,
				intervalMinutes: settings.intervalMinutes,
				cleanup: {
					enabled: settings.cleanup.enabled,
					periodHours: settings.cleanup.periodHours,
					keepCommits: settings.cleanup.keepCommits
				}
			};
		}
		/**
		* Syntax and cross-field validation over the draft, mirroring the rules the
		* host enforces so a mistake is named next to its own field instead of
		* arriving as one opaque write error after a round trip. It never rejects a
		* value the host would accept.
		* @param draft - the draft to check.
		* @param copy - localized messages.
		* @returns every issue found, in field order.
		*/
		function validateDraft(draft, copy) {
			const issues = [];
			if (draft.remote.trim().length === 0 && draft.enabled) issues.push({
				field: "remote",
				message: copy.remoteRequired
			});
			if (draft.branch.trim().length === 0) issues.push({
				field: "branch",
				message: copy.branchBlank
			});
			if (!Number.isInteger(draft.intervalMinutes) || draft.intervalMinutes < 1) issues.push({
				field: "interval",
				message: copy.intervalInvalid
			});
			return issues;
		}
		//#endregion
		//#region ../../node_modules/.pnpm/clsx@2.1.1/node_modules/clsx/dist/clsx.mjs
		function r(e) {
			var t, f, n = "";
			if ("string" == typeof e || "number" == typeof e) n += e;
			else if ("object" == typeof e) if (Array.isArray(e)) {
				var o = e.length;
				for (t = 0; t < o; t++) e[t] && (f = r(e[t])) && (n && (n += " "), n += f);
			} else for (f in e) e[f] && (n && (n += " "), n += f);
			return n;
		}
		function clsx() {
			for (var e, t, f = 0, n = "", o = arguments.length; f < o; f++) (e = arguments[f]) && (t = r(e)) && (n && (n += " "), n += t);
			return n;
		}
		//#endregion
		//#region \0dsh-css:src/client/SyncSelectionTree.module.css.mjs
		const css$7 = ".dqfjQW_tree{flex-direction:column;padding:2px 0 4px;display:flex}.dqfjQW_group+.dqfjQW_group{margin-top:4px}.dqfjQW_groupRow{border-radius:var(--dsw-radius-md);cursor:pointer;text-align:left;width:100%;height:34px;color:var(--dsw-alias-label-primary);background:0 0;border:none;align-items:center;gap:6px;padding:0 8px;font-family:inherit;display:flex}.dqfjQW_groupRow:hover,.dqfjQW_groupRow:focus-visible{background:var(--dsw-alias-interactive-bg-hover)}.dqfjQW_groupRow:focus-visible{outline:var(--dsw-focus-ring-width,2px) solid var(--dsw-focus-ring-color,var(--dsw-alias-state-business-primary));outline-offset:-2px}.dqfjQW_slot{flex:none;justify-content:center;align-items:center;width:16px;height:20px;display:inline-flex}.dqfjQW_folder{color:var(--dsw-alias-label-tertiary)}.dqfjQW_chevron{color:var(--dsw-alias-label-caption);display:none}.dqfjQW_groupRow:hover .dqfjQW_chevron,.dqfjQW_groupRow:focus-visible .dqfjQW_chevron{display:inline-flex}.dqfjQW_groupRow:hover .dqfjQW_folder,.dqfjQW_groupRow:focus-visible .dqfjQW_folder{display:none}.dqfjQW_arrow{transition:transform .15s}.dqfjQW_arrowOpen{transform:rotate(90deg)}.dqfjQW_groupTitle{text-overflow:ellipsis;white-space:nowrap;flex:1;min-width:0;font-size:14px;line-height:20px;overflow:hidden}.dqfjQW_groupTail{color:var(--dsw-alias-label-tertiary);flex:none;align-items:center;gap:8px;font-size:10px;line-height:16px;display:inline-flex}.dqfjQW_sessionList{flex-direction:column;margin:0;padding:0;list-style:none;display:flex}.dqfjQW_sessionRow{border-radius:var(--dsw-radius-md);height:32px;color:var(--dsw-alias-label-primary);align-items:center;padding:0 8px;display:flex}.dqfjQW_sessionRow:hover,.dqfjQW_sessionRow[data-menu-open=true]{background:var(--dsw-alias-interactive-bg-hover)}.dqfjQW_dot{justify-content:center;align-items:center;display:inline-flex}.dqfjQW_conflictDot{background:#9333ea;border-radius:50%;width:6px;height:6px;display:inline-block}.dqfjQW_sessionTitle{text-overflow:ellipsis;white-space:nowrap;flex:1;min-width:0;margin:0 6px 0 10px;font-size:14px;line-height:20px;overflow:hidden}.dqfjQW_sessionRow[data-present=false] .dqfjQW_sessionTitle{color:var(--dsw-alias-label-caption)}.dqfjQW_sessionTime{color:var(--dsw-alias-label-tertiary);flex:none;font-size:10px;line-height:16px}.dqfjQW_sessionActions{opacity:0;pointer-events:none;flex:none;align-items:center;gap:10px;transition:opacity .12s;display:inline-flex}.dqfjQW_sessionRow:hover .dqfjQW_sessionActions,.dqfjQW_sessionRow:focus-within .dqfjQW_sessionActions,.dqfjQW_sessionRow[data-menu-open=true] .dqfjQW_sessionActions{opacity:1;pointer-events:auto}.dqfjQW_sessionRow:hover .dqfjQW_sessionTime,.dqfjQW_sessionRow:focus-within .dqfjQW_sessionTime,.dqfjQW_sessionRow[data-menu-open=true] .dqfjQW_sessionTime{display:none}.dqfjQW_iconButton{border-radius:var(--dsw-radius-xs);cursor:pointer;width:20px;height:20px;color:var(--dsw-alias-label-tertiary);background:0 0;border:none;flex:none;justify-content:center;align-items:center;padding:0;display:inline-flex}.dqfjQW_iconButton:hover,.dqfjQW_iconButton:focus-visible{color:var(--dsw-alias-label-primary)}.dqfjQW_groupRow[data-unmatched] .dqfjQW_folder{color:var(--dsw-alias-state-warn-primary)}.dqfjQW_groupNote{color:var(--dsw-alias-label-tertiary);margin:0;padding:0 8px 6px 30px;font-size:12px;line-height:18px}.dqfjQW_empty{flex-direction:column;gap:6px;padding:12px 0 4px;display:flex}.dqfjQW_emptyTitle{color:var(--dsw-alias-label-secondary);margin:0;font-size:14px;line-height:20px}.dqfjQW_emptyHint{color:var(--dsw-alias-label-tertiary);margin:0;font-size:12px;line-height:18px}";
		const tagId$7 = "dsh-moss-session-sync/SyncSelectionTree.module.css";
		if (typeof document !== "undefined" && document.querySelector("style[data-plugin-css=" + JSON.stringify(tagId$7) + "]") === null) {
			const tag = document.createElement("style");
			tag.dataset.plugin = "dsh-moss-session-sync";
			tag.dataset.pluginCss = tagId$7;
			tag.textContent = css$7;
			document.head.appendChild(tag);
		}
		var SyncSelectionTree_module_css_default = {
			"arrow": "dqfjQW_arrow",
			"arrowOpen": "dqfjQW_arrowOpen",
			"chevron": "dqfjQW_chevron",
			"conflictDot": "dqfjQW_conflictDot",
			"dot": "dqfjQW_dot",
			"empty": "dqfjQW_empty",
			"emptyHint": "dqfjQW_emptyHint",
			"emptyTitle": "dqfjQW_emptyTitle",
			"folder": "dqfjQW_folder",
			"group": "dqfjQW_group",
			"groupNote": "dqfjQW_groupNote",
			"groupRow": "dqfjQW_groupRow",
			"groupTail": "dqfjQW_groupTail",
			"groupTitle": "dqfjQW_groupTitle",
			"iconButton": "dqfjQW_iconButton",
			"sessionActions": "dqfjQW_sessionActions",
			"sessionList": "dqfjQW_sessionList",
			"sessionRow": "dqfjQW_sessionRow",
			"sessionTime": "dqfjQW_sessionTime",
			"sessionTitle": "dqfjQW_sessionTitle",
			"slot": "dqfjQW_slot",
			"tree": "dqfjQW_tree"
		};
		//#endregion
		//#region src/client/SyncSelectionTree.tsx
		/**
		* The synced-session collection tree: the read-only workspace → session view of
		* the shared selection, built to the sidebar session tree's anatomy (32px
		* session rows, a 16px leading slot, a trailing relative time that yields to
		* the row's "…" menu on hover, a 34px workspace row whose folder glyph swaps to
		* the expand arrow, and the same 0.5px-free hover-fill language).
		*
		* The tree is deliberately read-only: a session joins the selection from the
		* sidebar row's "…" menu, and a row's verbs are viewing its sync records,
		* removing it from the sync set, and deleting it. Workspaces the repo records
		* but this machine cannot resolve appear in place as unmatched groups — the remedy is creating a
		* same-named workspace, so the group names the situation and states the remedy
		* instead of offering a binding action.
		*
		* `selection.pending` is the host's projection of exactly those unmatched
		* groups, so it is not rendered as a second list: one workspace appears once,
		* with its sessions, its warning, and the remedy.
		*
		* Every color resolves through a `--dsw-alias-*` token, and the primitives used
		* here (icons, StateDot, Menu, Tag, relativeTime) are the same ones the sidebar
		* tree renders with, so the two surfaces cannot drift apart by plugin-local
		* restyling.
		*
		* @module dsh-moss-session-sync/client/SyncSelectionTree
		*/
		/** How often the trailing relative times are re-bucketed while the page stays open. */
		const CLOCK_INTERVAL_MS = 6e4;
		/** Relative-time bucket → the copy key naming its magnitude. */
		const TIME_UNIT_KEYS = {
			minutes: "timeMinutes",
			hours: "timeHours",
			days: "timeDays",
			months: "timeMonths",
			years: "timeYears"
		};
		/**
		* The current instant, refreshed once a minute so the relative labels date
		* themselves while the page stays open.
		* @returns epoch milliseconds of the latest tick.
		*/
		function useNow() {
			const [now, setNow] = (0, react.useState)(() => Date.now());
			(0, react.useEffect)(() => {
				const timer = setInterval(() => {
					setNow(Date.now());
				}, CLOCK_INTERVAL_MS);
				return () => {
					clearInterval(timer);
				};
			}, []);
			return now;
		}
		/**
		* The compact trailing label for one instant ("3min", "2d", "now").
		* @param at - ISO-8601 instant, when the repo recorded one.
		* @param now - current epoch milliseconds.
		* @param t - section copy.
		* @returns the localized label, or undefined when there is no usable instant.
		*/
		function relativeLabel(at, now, t) {
			if (at === void 0) return void 0;
			const parsed = Date.parse(at);
			if (Number.isNaN(parsed)) return void 0;
			const bucket = (0, _deepseek_ai_dsh_client_ui_primitives.relativeTime)(parsed, now);
			if (bucket.unit === "now") return t("timeNow");
			return t("timeAgo", { t: t(TIME_UNIT_KEYS[bucket.unit], { n: bucket.n }) });
		}
		/**
		* Every recorded fact about one session, as the row's hover text — the facts the
		* sidebar's hover card shows, kept reachable without a second surface.
		* @param session - the selected session's repo view.
		* @param t - section copy.
		* @returns the joined tooltip text.
		*/
		function sessionTooltip(session, t) {
			const parts = [];
			if (!session.present) parts.push(t("sessionNotPresent"));
			if (session.addedAt !== void 0) parts.push(t("sessionAddedAt", { time: displayTime$5(session.addedAt) }));
			if (session.addedBy !== void 0) parts.push(t("sessionAddedBy", { host: session.addedBy }));
			if (session.lastSyncAt !== void 0) parts.push(session.lastSyncHost !== void 0 ? t("sessionLastSync", {
				host: session.lastSyncHost,
				time: displayTime$5(session.lastSyncAt)
			}) : t("sessionLastSyncNoHost", { time: displayTime$5(session.lastSyncAt) }));
			if (session.conflicts > 0) parts.push(t("sessionConflict", { count: session.conflicts }));
			return parts.join(" · ");
		}
		/** A human-readable local instant (the tooltip's absolute time). */
		function displayTime$5(iso) {
			const parsed = new Date(iso);
			if (Number.isNaN(parsed.getTime())) return iso;
			return parsed.toLocaleString();
		}
		/**
		* The leading status dot of one row: a conflict outranks the not-held state,
		* and a healthy session keeps the slot empty so the title stays aligned.
		* @param session - the selected session's repo view.
		* @param t - section copy.
		* @returns the dot's state and its accessible label, or undefined for none.
		*/
		function sessionStatus(session, t) {
			if (session.conflicts > 0) return {
				state: "conflict",
				label: t("sessionConflict", { count: session.conflicts })
			};
			if (!session.present) return {
				state: "idle",
				label: t("sessionNotPresent")
			};
		}
		/** The unmatched-workspace warning for one group (0 carriers) or its ambiguity (several). */
		function matchWarning(matches, t) {
			return matches > 1 ? t("workspaceAmbiguous") : t("workspaceUnmatched");
		}
		/**
		* One session row: status dot, title, trailing relative time that the row menu
		* replaces on hover, and the menu itself.
		*/
		function SessionRow({ session, now, closing, onRemoveSync, onDeleteSession, onOpenRecords, t }) {
			const [menuOpen, setMenuOpen] = (0, react.useState)(false);
			const title = session.title.length > 0 ? session.title : session.id;
			const status = sessionStatus(session, t);
			const time = relativeLabel(session.lastSyncAt ?? session.addedAt, now, t);
			return /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("li", {
				className: SyncSelectionTree_module_css_default.sessionRow,
				"data-present": session.present,
				"data-menu-open": menuOpen ? "true" : void 0,
				title: sessionTooltip(session, t),
				children: [
					/* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
						className: SyncSelectionTree_module_css_default.slot,
						children: status !== void 0 && /* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
							className: SyncSelectionTree_module_css_default.dot,
							role: "img",
							"aria-label": status.label,
							children: status.state === "conflict" ? /* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
								className: SyncSelectionTree_module_css_default.conflictDot,
								"aria-hidden": "true"
							}) : /* @__PURE__ */ (0, react_jsx_runtime.jsx)(_deepseek_ai_dsh_client_ui_primitives.StateDot, { state: status.state })
						})
					}),
					/* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
						className: SyncSelectionTree_module_css_default.sessionTitle,
						children: title
					}),
					time !== void 0 && /* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
						className: SyncSelectionTree_module_css_default.sessionTime,
						children: time
					}),
					/* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
						className: SyncSelectionTree_module_css_default.sessionActions,
						children: /* @__PURE__ */ (0, react_jsx_runtime.jsx)(_deepseek_ai_dsh_client_ui_primitives.Menu, {
							open: menuOpen,
							onClose: () => {
								setMenuOpen(false);
							},
							align: "end",
							portal: true,
							closeOnPointerLeave: true,
							items: [
								{
									id: "records",
									label: t("viewRecords")
								},
								{
									id: "remove",
									label: t("removeSync"),
									danger: true,
									disabled: closing
								},
								{
									id: "delete",
									label: t("deleteSession"),
									danger: true,
									disabled: closing
								}
							],
							onSelect: (id) => {
								setMenuOpen(false);
								if (id === "records") onOpenRecords(session.id, title);
								else if (id === "remove") onRemoveSync(session.id, title);
								else if (id === "delete") onDeleteSession(session.id, title);
							},
							anchor: /* @__PURE__ */ (0, react_jsx_runtime.jsx)("button", {
								type: "button",
								className: SyncSelectionTree_module_css_default.iconButton,
								"aria-label": t("sessionMenuAria", { name: title }),
								"aria-haspopup": "menu",
								"aria-expanded": menuOpen,
								onClick: () => {
									setMenuOpen((open) => !open);
								},
								children: /* @__PURE__ */ (0, react_jsx_runtime.jsx)(_deepseek_ai_dsh_client_ui_primitives.IconEllipsisOutlineRegular, {})
							})
						})
					})
				]
			});
		}
		/**
		* Render the collection tree.
		* @param props - the loaded selection, the in-flight session, its row actions, and copy.
		* @returns the empty state, or the workspace groups with their session rows.
		*/
		function SyncSelectionTree({ selection, closing, onRemoveSync, onDeleteSession, onOpenRecords, t }) {
			const now = useNow();
			const [collapsed, setCollapsed] = (0, react.useState)(() => /* @__PURE__ */ new Set());
			if (selection.workspaces.length === 0) return /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
				className: SyncSelectionTree_module_css_default.empty,
				children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("p", {
					className: SyncSelectionTree_module_css_default.emptyTitle,
					children: t("selectionEmptyTitle")
				}), /* @__PURE__ */ (0, react_jsx_runtime.jsx)("p", {
					className: SyncSelectionTree_module_css_default.emptyHint,
					children: t("selectionEmptyHint")
				})]
			});
			const groupKey = (group, index) => group.key ?? `${group.name}#${index}`;
			const toggle = (key) => {
				setCollapsed((previous) => {
					const next = new Set(previous);
					if (next.has(key)) next.delete(key);
					else next.add(key);
					return next;
				});
			};
			return /* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
				className: SyncSelectionTree_module_css_default.tree,
				children: selection.workspaces.map((group, index) => {
					const key = groupKey(group, index);
					const expanded = !collapsed.has(key);
					return /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
						className: SyncSelectionTree_module_css_default.group,
						children: [
							/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("button", {
								type: "button",
								className: SyncSelectionTree_module_css_default.groupRow,
								"aria-expanded": expanded,
								"data-unmatched": !group.matched || void 0,
								onClick: () => {
									toggle(key);
								},
								children: [
									/* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
										className: clsx(SyncSelectionTree_module_css_default.slot, SyncSelectionTree_module_css_default.folder),
										children: expanded ? /* @__PURE__ */ (0, react_jsx_runtime.jsx)(_deepseek_ai_dsh_client_ui_primitives.IconFolderOpenRegular, {}) : /* @__PURE__ */ (0, react_jsx_runtime.jsx)(_deepseek_ai_dsh_client_ui_primitives.IconFolderCloseRegular, {})
									}),
									/* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
										className: clsx(SyncSelectionTree_module_css_default.slot, SyncSelectionTree_module_css_default.chevron),
										children: /* @__PURE__ */ (0, react_jsx_runtime.jsx)(_deepseek_ai_dsh_client_ui_primitives.IconTriangleRightFillRegular, { className: clsx(SyncSelectionTree_module_css_default.arrow, expanded && SyncSelectionTree_module_css_default.arrowOpen) })
									}),
									/* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
										className: SyncSelectionTree_module_css_default.groupTitle,
										children: group.name
									}),
									/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("span", {
										className: SyncSelectionTree_module_css_default.groupTail,
										children: [!group.matched && /* @__PURE__ */ (0, react_jsx_runtime.jsx)(_deepseek_ai_dsh_client_ui_primitives.Tag, {
											tone: "warning",
											children: matchWarning(group.matches, t)
										}), group.sessions.length]
									})
								]
							}),
							!group.matched && /* @__PURE__ */ (0, react_jsx_runtime.jsx)("p", {
								className: SyncSelectionTree_module_css_default.groupNote,
								children: t("pendingHint")
							}),
							expanded && /* @__PURE__ */ (0, react_jsx_runtime.jsx)("ul", {
								className: SyncSelectionTree_module_css_default.sessionList,
								children: group.sessions.map((session) => /* @__PURE__ */ (0, react_jsx_runtime.jsx)(SessionRow, {
									session,
									now,
									closing: closing === session.id,
									onRemoveSync,
									onDeleteSession,
									onOpenRecords,
									t
								}, session.id))
							})
						]
					}, key);
				})
			});
		}
		//#endregion
		//#region \0dsh-css:src/client/SyncSection.module.css.mjs
		const css$6 = ".lk8bjq_section{max-width:720px;color:var(--dsw-alias-label-primary);flex-direction:column;gap:12px;padding-bottom:4px;display:flex}.lk8bjq_title{color:var(--dsw-alias-label-primary);margin:0;font-size:16px;font-weight:500;line-height:24px}.lk8bjq_intro{color:var(--dsw-alias-label-tertiary);margin:0;font-size:14px;line-height:22px}.lk8bjq_hint{color:var(--dsw-alias-label-tertiary);margin:0;font-size:12px;line-height:18px}.lk8bjq_error{color:var(--dsw-alias-state-error-primary);margin:0;font-size:12px;line-height:18px}.lk8bjq_card{border:.5px solid var(--dsw-alias-settings-card-stroke);border-radius:var(--dsw-radius-xl);background:var(--dsw-alias-settings-card-fill);flex-direction:column;padding:14px;display:flex}.lk8bjq_cardHead{justify-content:space-between;align-items:center;gap:12px;min-height:28px;display:flex}.lk8bjq_cardTitle{color:var(--dsw-alias-label-primary);margin:0;font-size:13px;font-weight:600;line-height:1.5}.lk8bjq_cardMeta{color:var(--dsw-alias-label-tertiary);font-size:12px;line-height:18px}.lk8bjq_card>*+*{border-top:.5px solid var(--dsw-alias-border-l2)}.lk8bjq_card>.lk8bjq_cardHead+*{border-top:none}.lk8bjq_row{justify-content:space-between;align-items:center;gap:24px;padding:12px 0;display:flex}.lk8bjq_rowText{min-width:0}.lk8bjq_rowTitle{color:var(--dsw-alias-label-primary);font-size:14px;line-height:20px}.lk8bjq_rowDesc{color:var(--dsw-alias-label-secondary);margin:2px 0 0;font-size:12px;line-height:18px}.lk8bjq_rowControl{flex:none;align-items:center;gap:8px;display:flex}.lk8bjq_row[data-disabled] .lk8bjq_rowText,.lk8bjq_row[data-disabled] .lk8bjq_rowControl{opacity:.5}.lk8bjq_field{flex-direction:column;gap:4px;padding:12px 0;display:flex}.lk8bjq_fieldRow{grid-template-columns:minmax(0,1fr) 180px;align-items:start;gap:24px;padding:12px 0;display:grid}.lk8bjq_fieldRow>.lk8bjq_field{padding:0}.lk8bjq_label{color:var(--dsw-alias-label-secondary);font-size:12px;line-height:18px}.lk8bjq_select{border:.5px solid var(--dsw-alias-border-l4);border-radius:var(--dsw-radius-md);background:var(--dsw-alias-bg-layer-1);width:100%;height:32px;color:var(--dsw-alias-label-primary);padding:0 8px;font-family:inherit;font-size:14px}.lk8bjq_select:focus{border-color:var(--dsw-alias-state-business-primary);outline:none}.lk8bjq_select:disabled{opacity:.5;cursor:not-allowed}.lk8bjq_numberInput{border:.5px solid var(--dsw-alias-border-l4);border-radius:var(--dsw-radius-md);background:var(--dsw-alias-bg-layer-1);width:120px;height:32px;color:var(--dsw-alias-label-primary);padding:0 8px;font-family:inherit;font-size:14px}.lk8bjq_numberInput:focus{border-color:var(--dsw-alias-state-business-primary);outline:none}.lk8bjq_numberInput:disabled{opacity:.5;cursor:not-allowed}.lk8bjq_details{grid-template-columns:76px minmax(0,1fr);gap:6px 10px;margin:10px 0 0;display:grid}.lk8bjq_details dt{color:var(--dsw-alias-label-tertiary);font-size:11px;line-height:17px}.lk8bjq_details dd{min-width:0;color:var(--dsw-alias-label-primary);overflow-wrap:anywhere;margin:0;font-size:12px;line-height:18px}.lk8bjq_card>.lk8bjq_error{padding-top:8px}.lk8bjq_disclosure{margin-top:10px;padding-top:10px}.lk8bjq_logSummary{cursor:pointer;user-select:none;color:var(--dsw-alias-label-secondary);font-size:12px;line-height:18px}.lk8bjq_logList{flex-direction:column;gap:4px;max-height:240px;margin:8px 0 0;padding:0;list-style:none;display:flex;overflow-y:auto}.lk8bjq_logEntry{border-radius:var(--dsw-radius-sm);background:var(--dsw-alias-bg-module-platform);color:var(--dsw-alias-label-primary);gap:10px;padding:6px 8px;font-size:12px;line-height:18px;display:flex}.lk8bjq_logTime{color:var(--dsw-alias-label-tertiary);flex:none}.lk8bjq_logError{color:var(--dsw-alias-state-error-primary);overflow-wrap:anywhere}.lk8bjq_fieldError{color:var(--dsw-alias-state-error-primary);margin:0;font-size:12px;line-height:18px}.lk8bjq_saveBar{z-index:10;border:.5px solid var(--dsw-alias-settings-card-stroke);border-radius:var(--dsw-radius-lg);background:var(--dsw-alias-bg-layer-3);box-shadow:var(--dsw-elevation-panel);justify-content:space-between;align-items:center;gap:12px;padding:10px 12px;display:flex;position:sticky;bottom:0}.lk8bjq_saveBarText{min-width:0;color:var(--dsw-alias-label-secondary);font-size:12px;line-height:18px}.lk8bjq_saveBarActions{flex:none;gap:8px;display:flex}";
		const tagId$6 = "dsh-moss-session-sync/SyncSection.module.css";
		if (typeof document !== "undefined" && document.querySelector("style[data-plugin-css=" + JSON.stringify(tagId$6) + "]") === null) {
			const tag = document.createElement("style");
			tag.dataset.plugin = "dsh-moss-session-sync";
			tag.dataset.pluginCss = tagId$6;
			tag.textContent = css$6;
			document.head.appendChild(tag);
		}
		var SyncSection_module_css_default = {
			"card": "lk8bjq_card",
			"cardHead": "lk8bjq_cardHead",
			"cardMeta": "lk8bjq_cardMeta",
			"cardTitle": "lk8bjq_cardTitle",
			"details": "lk8bjq_details",
			"disclosure": "lk8bjq_disclosure",
			"error": "lk8bjq_error",
			"field": "lk8bjq_field",
			"fieldError": "lk8bjq_fieldError",
			"fieldRow": "lk8bjq_fieldRow",
			"hint": "lk8bjq_hint",
			"intro": "lk8bjq_intro",
			"label": "lk8bjq_label",
			"logEntry": "lk8bjq_logEntry",
			"logError": "lk8bjq_logError",
			"logList": "lk8bjq_logList",
			"logSummary": "lk8bjq_logSummary",
			"logTime": "lk8bjq_logTime",
			"numberInput": "lk8bjq_numberInput",
			"row": "lk8bjq_row",
			"rowControl": "lk8bjq_rowControl",
			"rowDesc": "lk8bjq_rowDesc",
			"rowText": "lk8bjq_rowText",
			"rowTitle": "lk8bjq_rowTitle",
			"saveBar": "lk8bjq_saveBar",
			"saveBarActions": "lk8bjq_saveBarActions",
			"saveBarText": "lk8bjq_saveBarText",
			"section": "lk8bjq_section",
			"select": "lk8bjq_select",
			"title": "lk8bjq_title"
		};
		//#endregion
		//#region src/client/SyncSection.tsx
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
		/** The interval options, always including the current non-standard value. */
		function intervalOptions(current) {
			return [.../* @__PURE__ */ new Set([...SYNC_INTERVAL_CHOICES, current])].sort((a, b) => a - b);
		}
		/** The cleanup period options, always including the current non-standard value. */
		function cleanupPeriodOptions(current) {
			return [.../* @__PURE__ */ new Set([...CLEANUP_PERIOD_CHOICES, current])].sort((a, b) => a - b);
		}
		/** A human-readable local instant for the status grid and log rows. */
		function displayTime$4(iso) {
			const parsed = new Date(iso);
			if (Number.isNaN(parsed.getTime())) return iso;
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
			if ((counters.imported ?? 0) > 0) parts.push(t("imported", { count: counters.imported }));
			if ((counters.pushed ?? 0) > 0) parts.push(t("pushed", { count: counters.pushed }));
			if ((counters.tombstones ?? 0) > 0) parts.push(t("tombstones", { count: counters.tombstones }));
			if ((counters.localDeleted ?? 0) > 0) parts.push(t("localDeleted", { count: counters.localDeleted }));
			if ((counters.localDeletePending ?? 0) > 0) parts.push(t("localDeletePending", { count: counters.localDeletePending }));
			if ((counters.deleted ?? 0) > 0) parts.push(t("deleted", { count: counters.deleted }));
			if ((counters.deletedUnselected ?? 0) > 0) parts.push(t("deletedUnselected", { count: counters.deletedUnselected }));
			if ((counters.adopted ?? 0) > 0) parts.push(t("adopted", { count: counters.adopted }));
			if ((counters.dropped ?? 0) > 0) parts.push(t("dropped", { count: counters.dropped }));
			if ((counters.cleanupDropped ?? 0) > 0) parts.push(t("cleanupDropped", { count: counters.cleanupDropped }));
			if ((counters.conflicts?.length ?? 0) > 0) parts.push(t("conflicts", { count: counters.conflicts.length }));
			return parts.length > 0 ? parts.join(" · ") : t("syncLogNoChange");
		}
		/** The one-line text of a cycle-log record (counters, duration, or failure). */
		function logEntryText(entry, t) {
			if (entry.kind === "start") return t("syncLogStart");
			if (entry.kind === "failure") return t("syncLogFailure", { message: entry.error ?? "" });
			const duration = entry.durationMs === void 0 ? "" : t("syncLogDuration", { seconds: (entry.durationMs / 1e3).toFixed(1) });
			return `${t("syncLogSuccess")} · ${runSummary(entry, t)}${duration.length > 0 ? ` · ${duration}` : ""}`;
		}
		/**
		* Render the sync settings page.
		* @param props - composed slot props (runtime share + injected face).
		* @returns the section element tree.
		*/
		function SyncSection({ controller, useSnapshot, requestRecords, requestAction, t }) {
			if (controller === void 0 || useSnapshot === void 0 || requestRecords === void 0 || requestAction === void 0 || t === void 0) return null;
			const sectionController = controller;
			const openRecords = requestRecords;
			const state = useSnapshot((selection) => selection);
			const [draft, setDraft] = (0, react.useState)(void 0);
			const [writeError, setWriteError] = (0, react.useState)(null);
			const [saving, setSaving] = (0, react.useState)(false);
			const [validated, setValidated] = (0, react.useState)(false);
			const headingId = (0, react.useId)();
			(0, react.useEffect)(() => {
				sectionController.load();
			}, [sectionController]);
			(0, react.useEffect)(() => {
				if (state.settings === void 0) return;
				setDraft(draftFromSettings(state.settings));
			}, [state.settings]);
			if (draft === void 0 || state.status !== "ready") return /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
				className: SyncSection_module_css_default.section,
				children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("h2", {
					className: SyncSection_module_css_default.title,
					children: t("title")
				}), state.status === "error" ? /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("p", {
					className: SyncSection_module_css_default.error,
					children: [
						t("loadFailed"),
						": ",
						state.error
					]
				}) : /* @__PURE__ */ (0, react_jsx_runtime.jsx)("p", {
					className: SyncSection_module_css_default.intro,
					children: t("intro")
				})]
			});
			const settingsDraft = draft;
			const saved = state.settings;
			const issues = validateDraft(settingsDraft, {
				remoteRequired: t("errorRemoteRequired"),
				branchBlank: t("errorBranchBlank"),
				intervalInvalid: t("errorIntervalInvalid")
			});
			const dirty = saved !== void 0 && isDirty(settingsDraft, saved);
			const issuesFor = (field) => issues.filter((issue) => issue.field === field);
			const readOnly = !state.writable;
			const configured = saved !== void 0 && saved.remote.trim().length > 0;
			const cleanupOn = settingsDraft.cleanup.enabled;
			const selection = state.selection;
			const sync = state.sync;
			/** Persist the whole draft as one patch of exactly the changed fields. */
			async function save() {
				setValidated(true);
				if (saved === void 0) return;
				if (issues.length > 0) return;
				const patch = settingsPatch(settingsDraft, saved);
				if (patch === void 0) {
					setWriteError(null);
					return;
				}
				setWriteError(null);
				setSaving(true);
				const failure = await sectionController.update(patch);
				setSaving(false);
				if (failure !== void 0) setWriteError(failure);
			}
			/** Drop every uncommitted edit and show the host's section again. */
			function reset() {
				if (saved === void 0) return;
				setDraft(draftFromSettings(saved));
				setValidated(false);
				setWriteError(null);
			}
			function setEnabled(enabled) {
				setDraft({
					...settingsDraft,
					enabled
				});
			}
			function setCleanupEnabled(enabled) {
				setDraft({
					...settingsDraft,
					cleanup: {
						...settingsDraft.cleanup,
						enabled
					}
				});
			}
			async function runSync() {
				await sectionController.syncNow();
			}
			async function runCleanup() {
				await sectionController.cleanupNow();
			}
			return /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
				className: SyncSection_module_css_default.section,
				children: [
					/* @__PURE__ */ (0, react_jsx_runtime.jsx)("h2", {
						className: SyncSection_module_css_default.title,
						children: t("title")
					}),
					/* @__PURE__ */ (0, react_jsx_runtime.jsx)("p", {
						className: SyncSection_module_css_default.intro,
						children: t("intro")
					}),
					readOnly && /* @__PURE__ */ (0, react_jsx_runtime.jsx)("p", {
						className: SyncSection_module_css_default.hint,
						children: t("readOnly")
					}),
					/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("section", {
						className: SyncSection_module_css_default.card,
						"aria-labelledby": `${headingId}-basic`,
						children: [
							/* @__PURE__ */ (0, react_jsx_runtime.jsx)("h3", {
								className: SyncSection_module_css_default.cardTitle,
								id: `${headingId}-basic`,
								children: t("basicTitle")
							}),
							/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
								className: SyncSection_module_css_default.row,
								children: [/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
									className: SyncSection_module_css_default.rowText,
									children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
										className: SyncSection_module_css_default.rowTitle,
										children: t("enabled")
									}), /* @__PURE__ */ (0, react_jsx_runtime.jsx)("p", {
										className: SyncSection_module_css_default.rowDesc,
										children: t("scopeHint")
									})]
								}), /* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
									className: SyncSection_module_css_default.rowControl,
									children: /* @__PURE__ */ (0, react_jsx_runtime.jsx)(_deepseek_ai_dsh_client_ui_primitives.Switch, {
										checked: settingsDraft.enabled,
										label: t("enabled"),
										disabled: readOnly,
										onChange: setEnabled
									})
								})]
							}),
							/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
								className: SyncSection_module_css_default.field,
								children: [
									/* @__PURE__ */ (0, react_jsx_runtime.jsx)("label", {
										className: SyncSection_module_css_default.label,
										htmlFor: "sync-remote",
										children: t("remote")
									}),
									/* @__PURE__ */ (0, react_jsx_runtime.jsx)(_deepseek_ai_dsh_client_ui_primitives.Input, {
										id: "sync-remote",
										value: settingsDraft.remote,
										disabled: readOnly,
										placeholder: "git@example.com:team/repo.git",
										onChange: (event) => {
											setDraft({
												...settingsDraft,
												remote: event.target.value
											});
										}
									}),
									/* @__PURE__ */ (0, react_jsx_runtime.jsx)("p", {
										className: SyncSection_module_css_default.hint,
										children: t("remoteHint")
									}),
									validated && issuesFor("remote").map((issue) => /* @__PURE__ */ (0, react_jsx_runtime.jsx)("p", {
										className: SyncSection_module_css_default.fieldError,
										children: issue.message
									}, issue.message))
								]
							}),
							/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
								className: SyncSection_module_css_default.fieldRow,
								children: [/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
									className: SyncSection_module_css_default.field,
									children: [
										/* @__PURE__ */ (0, react_jsx_runtime.jsx)("label", {
											className: SyncSection_module_css_default.label,
											htmlFor: "sync-branch",
											children: t("branch")
										}),
										/* @__PURE__ */ (0, react_jsx_runtime.jsx)(_deepseek_ai_dsh_client_ui_primitives.Input, {
											id: "sync-branch",
											value: settingsDraft.branch,
											disabled: readOnly,
											onChange: (event) => {
												setDraft({
													...settingsDraft,
													branch: event.target.value
												});
											}
										}),
										validated && issuesFor("branch").map((issue) => /* @__PURE__ */ (0, react_jsx_runtime.jsx)("p", {
											className: SyncSection_module_css_default.fieldError,
											children: issue.message
										}, issue.message))
									]
								}), /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
									className: SyncSection_module_css_default.field,
									children: [
										/* @__PURE__ */ (0, react_jsx_runtime.jsx)("label", {
											className: SyncSection_module_css_default.label,
											htmlFor: "sync-interval",
											children: t("interval")
										}),
										/* @__PURE__ */ (0, react_jsx_runtime.jsx)("select", {
											id: "sync-interval",
											className: SyncSection_module_css_default.select,
											value: settingsDraft.intervalMinutes,
											disabled: readOnly,
											onChange: (event) => {
												setDraft({
													...settingsDraft,
													intervalMinutes: Number(event.target.value)
												});
											},
											children: intervalOptions(settingsDraft.intervalMinutes).map((minutes) => /* @__PURE__ */ (0, react_jsx_runtime.jsx)("option", {
												value: minutes,
												children: t("intervalUnit", { minutes })
											}, minutes))
										}),
										validated && issuesFor("interval").map((issue) => /* @__PURE__ */ (0, react_jsx_runtime.jsx)("p", {
											className: SyncSection_module_css_default.fieldError,
											children: issue.message
										}, issue.message))
									]
								})]
							})
						]
					}),
					/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("section", {
						className: SyncSection_module_css_default.card,
						"aria-labelledby": `${headingId}-selection`,
						children: [
							/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
								className: SyncSection_module_css_default.cardHead,
								children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("h3", {
									className: SyncSection_module_css_default.cardTitle,
									id: `${headingId}-selection`,
									children: t("selectionTitle")
								}), selection !== void 0 && selection.total > 0 && /* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
									className: SyncSection_module_css_default.cardMeta,
									children: t("selectionTotal", {
										count: selection.total,
										workspaces: selection.workspaces.length
									})
								})]
							}),
							state.selectionError !== null && /* @__PURE__ */ (0, react_jsx_runtime.jsx)("p", {
								className: SyncSection_module_css_default.error,
								children: t("selectionFailed", { message: state.selectionError })
							}),
							state.sessionError !== null && /* @__PURE__ */ (0, react_jsx_runtime.jsx)("p", {
								className: SyncSection_module_css_default.error,
								children: t("sessionActionFailed", { message: state.sessionError })
							}),
							selection === void 0 ? state.selectionError === null && /* @__PURE__ */ (0, react_jsx_runtime.jsx)("p", {
								className: SyncSection_module_css_default.hint,
								children: t("selectionEmptyHint")
							}) : /* @__PURE__ */ (0, react_jsx_runtime.jsx)(SyncSelectionTree, {
								selection,
								closing: null,
								onRemoveSync: (id, title) => {
									requestAction(id, title, "remove-sync", true);
								},
								onDeleteSession: (id, title) => {
									requestAction(id, title, "delete-session", true);
								},
								onOpenRecords: openRecords,
								t
							})
						]
					}),
					/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("section", {
						className: SyncSection_module_css_default.card,
						"aria-labelledby": `${headingId}-cleanup`,
						children: [
							/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
								className: SyncSection_module_css_default.cardHead,
								children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("h3", {
									className: SyncSection_module_css_default.cardTitle,
									id: `${headingId}-cleanup`,
									children: t("cleanupTitle")
								}), /* @__PURE__ */ (0, react_jsx_runtime.jsx)(_deepseek_ai_dsh_client_ui_primitives.Button, {
									variant: "outline",
									size: "sm",
									disabled: readOnly || !configured || state.cleaning,
									onClick: () => {
										runCleanup();
									},
									children: state.cleaning ? t("cleaning") : t("cleanupNow")
								})]
							}),
							/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
								className: SyncSection_module_css_default.row,
								children: [/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
									className: SyncSection_module_css_default.rowText,
									children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
										className: SyncSection_module_css_default.rowTitle,
										children: t("cleanupEnabled")
									}), /* @__PURE__ */ (0, react_jsx_runtime.jsx)("p", {
										className: SyncSection_module_css_default.rowDesc,
										children: t("cleanupHint")
									})]
								}), /* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
									className: SyncSection_module_css_default.rowControl,
									children: /* @__PURE__ */ (0, react_jsx_runtime.jsx)(_deepseek_ai_dsh_client_ui_primitives.Switch, {
										checked: cleanupOn,
										label: t("cleanupEnabled"),
										disabled: readOnly,
										onChange: setCleanupEnabled
									})
								})]
							}),
							/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
								className: SyncSection_module_css_default.row,
								"data-disabled": !cleanupOn || void 0,
								children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
									className: SyncSection_module_css_default.rowText,
									children: /* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
										className: SyncSection_module_css_default.rowTitle,
										children: t("cleanupPeriod")
									})
								}), /* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
									className: SyncSection_module_css_default.rowControl,
									children: /* @__PURE__ */ (0, react_jsx_runtime.jsx)("select", {
										id: "sync-cleanup-period",
										className: SyncSection_module_css_default.select,
										"aria-label": t("cleanupPeriod"),
										value: settingsDraft.cleanup.periodHours,
										disabled: readOnly || !cleanupOn,
										onChange: (event) => {
											setDraft({
												...settingsDraft,
												cleanup: {
													...settingsDraft.cleanup,
													periodHours: Number(event.target.value)
												}
											});
										},
										children: cleanupPeriodOptions(settingsDraft.cleanup.periodHours).map((hours) => /* @__PURE__ */ (0, react_jsx_runtime.jsx)("option", {
											value: hours,
											children: t("cleanupPeriodUnit", { hours })
										}, hours))
									})
								})]
							}),
							/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
								className: SyncSection_module_css_default.row,
								"data-disabled": !cleanupOn || void 0,
								children: [/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
									className: SyncSection_module_css_default.rowText,
									children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
										className: SyncSection_module_css_default.rowTitle,
										children: /* @__PURE__ */ (0, react_jsx_runtime.jsx)("label", {
											htmlFor: "sync-cleanup-keep",
											children: t("cleanupKeep")
										})
									}), /* @__PURE__ */ (0, react_jsx_runtime.jsx)("p", {
										className: SyncSection_module_css_default.rowDesc,
										children: t("cleanupKeepHint")
									})]
								}), /* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
									className: SyncSection_module_css_default.rowControl,
									children: /* @__PURE__ */ (0, react_jsx_runtime.jsx)("input", {
										id: "sync-cleanup-keep",
										className: SyncSection_module_css_default.numberInput,
										type: "number",
										min: 1,
										step: 1,
										value: settingsDraft.cleanup.keepCommits,
										disabled: readOnly || !cleanupOn,
										onChange: (event) => {
											const parsed = Number(event.target.value);
											if (!Number.isFinite(parsed) || parsed < 1) return;
											const cleanup = {
												...settingsDraft.cleanup,
												keepCommits: Math.floor(parsed)
											};
											setDraft({
												...settingsDraft,
												cleanup
											});
										}
									})
								})]
							})
						]
					}),
					/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("section", {
						className: SyncSection_module_css_default.card,
						"aria-labelledby": `${headingId}-status`,
						children: [
							/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
								className: SyncSection_module_css_default.cardHead,
								children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("h3", {
									className: SyncSection_module_css_default.cardTitle,
									id: `${headingId}-status`,
									children: t("statusTitle")
								}), /* @__PURE__ */ (0, react_jsx_runtime.jsx)(_deepseek_ai_dsh_client_ui_primitives.Button, {
									variant: "primary",
									size: "sm",
									disabled: readOnly || !configured || state.syncing,
									onClick: () => {
										runSync();
									},
									children: state.syncing ? t("syncing") : t("syncNow")
								})]
							}),
							configured ? /* @__PURE__ */ (0, react_jsx_runtime.jsxs)(react_jsx_runtime.Fragment, { children: [
								/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("dl", {
									className: SyncSection_module_css_default.details,
									children: [
										/* @__PURE__ */ (0, react_jsx_runtime.jsx)("dt", { children: t("statusRepo") }),
										/* @__PURE__ */ (0, react_jsx_runtime.jsx)("dd", { children: sync?.repoReady === true ? t("repoReady") : t("repoMissing") }),
										/* @__PURE__ */ (0, react_jsx_runtime.jsx)("dt", { children: t("statusLastSync") }),
										/* @__PURE__ */ (0, react_jsx_runtime.jsx)("dd", { children: sync?.lastSyncAt !== void 0 ? displayTime$4(sync.lastSyncAt) : t("neverSynced") }),
										/* @__PURE__ */ (0, react_jsx_runtime.jsx)("dt", { children: t("statusLastRun") }),
										/* @__PURE__ */ (0, react_jsx_runtime.jsx)("dd", { children: sync !== void 0 ? runSummary(sync.lastRun, t) : t("neverSynced") }),
										sync?.lastCleanup !== void 0 && /* @__PURE__ */ (0, react_jsx_runtime.jsxs)(react_jsx_runtime.Fragment, { children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("dt", { children: t("statusLastCleanup") }), /* @__PURE__ */ (0, react_jsx_runtime.jsx)("dd", { children: t("lastCleanupAt", {
											time: displayTime$4(sync.lastCleanup.at),
											dropped: sync.lastCleanup.dropped
										}) })] }),
										sync !== void 0 && sync.lastRun.conflicts.length > 0 && /* @__PURE__ */ (0, react_jsx_runtime.jsxs)(react_jsx_runtime.Fragment, { children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("dt", { children: t("statusConflicts") }), /* @__PURE__ */ (0, react_jsx_runtime.jsx)("dd", { children: t("conflicts", { count: sync.lastRun.conflicts.length }) })] })
									]
								}),
								sync?.lastError !== void 0 && /* @__PURE__ */ (0, react_jsx_runtime.jsx)("p", {
									className: SyncSection_module_css_default.error,
									children: sync.lastErrorAt !== void 0 ? t("syncFailedAt", {
										time: displayTime$4(sync.lastErrorAt),
										message: sync.lastError
									}) : t("syncFailed", { message: sync.lastError })
								}),
								sync?.cleanupError !== void 0 && /* @__PURE__ */ (0, react_jsx_runtime.jsx)("p", {
									className: SyncSection_module_css_default.error,
									children: sync.cleanupErrorAt !== void 0 ? t("cleanupFailedAt", {
										time: displayTime$4(sync.cleanupErrorAt),
										message: sync.cleanupError
									}) : t("cleanupFailed", { message: sync.cleanupError })
								}),
								state.syncError !== null && /* @__PURE__ */ (0, react_jsx_runtime.jsx)("p", {
									className: SyncSection_module_css_default.error,
									children: t("syncFailed", { message: state.syncError })
								})
							] }) : /* @__PURE__ */ (0, react_jsx_runtime.jsx)("p", {
								className: SyncSection_module_css_default.hint,
								children: t("notConfigured")
							}),
							/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("details", {
								className: SyncSection_module_css_default.disclosure,
								children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("summary", {
									className: SyncSection_module_css_default.logSummary,
									children: t("syncLogTitle")
								}), state.logs === void 0 || state.logs.length === 0 ? /* @__PURE__ */ (0, react_jsx_runtime.jsx)("p", {
									className: SyncSection_module_css_default.hint,
									children: t("syncLogEmpty")
								}) : /* @__PURE__ */ (0, react_jsx_runtime.jsx)("ul", {
									className: SyncSection_module_css_default.logList,
									children: state.logs.map((entry, index) => /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("li", {
										className: SyncSection_module_css_default.logEntry,
										children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
											className: SyncSection_module_css_default.logTime,
											children: displayTime$4(entry.time)
										}), /* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
											className: entry.kind === "failure" ? SyncSection_module_css_default.logError : void 0,
											children: logEntryText(entry, t)
										})]
									}, index))
								})]
							})
						]
					}),
					dirty && /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
						className: SyncSection_module_css_default.saveBar,
						children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
							className: SyncSection_module_css_default.saveBarText,
							children: writeError !== null ? /* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
								className: SyncSection_module_css_default.error,
								children: t("writeFailed", { message: writeError })
							}) : t("unsavedChanges")
						}), /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
							className: SyncSection_module_css_default.saveBarActions,
							children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)(_deepseek_ai_dsh_client_ui_primitives.Button, {
								variant: "outline",
								size: "sm",
								disabled: saving,
								onClick: reset,
								children: t("reset")
							}), /* @__PURE__ */ (0, react_jsx_runtime.jsx)(_deepseek_ai_dsh_client_ui_primitives.Button, {
								variant: "primary",
								size: "sm",
								disabled: readOnly || saving,
								onClick: () => {
									save();
								},
								children: saving ? t("saving") : t("save")
							})]
						})]
					})
				]
			});
		}
		//#endregion
		//#region \0dsh-css:src/client/WorkspaceSyncActions.module.css.mjs
		const css$5 = ".IrY0WG_portal{flex:none;align-items:center;gap:4px;margin-inline-start:4px;display:inline-flex}.IrY0WG_button{color:var(--dsw-alias-label-secondary);cursor:pointer;background:0 0;border:none;border-radius:4px;flex:none;justify-content:center;align-items:center;width:24px;height:24px;padding:0;display:inline-flex}@media (hover:hover){.IrY0WG_button:hover:not(:disabled){background:var(--dsw-alias-interactive-bg-hover);color:var(--dsw-alias-label-primary)}}.IrY0WG_button:disabled{opacity:.45;cursor:default}.IrY0WG_button:focus-visible{outline:1px solid var(--dsw-focus-ring-color,var(--dsw-alias-state-business-primary));outline-offset:1px}";
		const tagId$5 = "dsh-moss-session-sync/WorkspaceSyncActions.module.css";
		if (typeof document !== "undefined" && document.querySelector("style[data-plugin-css=" + JSON.stringify(tagId$5) + "]") === null) {
			const tag = document.createElement("style");
			tag.dataset.plugin = "dsh-moss-session-sync";
			tag.dataset.pluginCss = tagId$5;
			tag.textContent = css$5;
			document.head.appendChild(tag);
		}
		var WorkspaceSyncActions_module_css_default = {
			"button": "IrY0WG_button",
			"portal": "IrY0WG_portal"
		};
		//#endregion
		//#region src/client/WorkspaceSyncActions.tsx
		/**
		* Workspace-header quick actions: Sync now and pause/resume automatic sync.
		*
		* The workspace tree does not publish a header-action slot, so the buttons are
		* portaled into its section header. The header is host DOM, not ours: the
		* portal fails soft when it is absent (for example in a narrow rail or an
		* older host), and is re-attached when the host replaces the header.
		*/
		const HEADER_SELECTOR = "[data-sidebar-workspace-header]";
		const ERROR_CLEAR_MS = 6e3;
		/**
		* Render the workspace-header actions through a portal into the host header.
		* @param props - controller, snapshot hook, translator, and sidebar width flag.
		* @returns the portal when the wide sidebar header exists, otherwise null.
		*/
		function WorkspaceSyncActions({ wide, controller, useSnapshot, t }) {
			const [container] = (0, react.useState)(() => {
				const element = document.createElement("span");
				element.className = WorkspaceSyncActions_module_css_default.portal;
				return element;
			});
			const [searchExpanded, setSearchExpanded] = (0, react.useState)(false);
			const [toggling, setToggling] = (0, react.useState)(false);
			const [toggleError, setToggleError] = (0, react.useState)(null);
			(0, react.useEffect)(() => {
				if (wide !== true) {
					container.remove();
					return;
				}
				const mount = () => {
					const header = document.querySelector(HEADER_SELECTOR);
					if (header === null) {
						container.remove();
						return;
					}
					if (container.parentElement !== header) header.appendChild(container);
					const input = header.querySelector("input[type=\"text\"]");
					setSearchExpanded(input !== null && input.tabIndex >= 0);
				};
				mount();
				const observer = new MutationObserver(mount);
				observer.observe(document.body, {
					childList: true,
					subtree: true,
					attributes: true,
					attributeFilter: ["tabindex"]
				});
				return () => {
					observer.disconnect();
					container.remove();
				};
			}, [container, wide]);
			(0, react.useEffect)(() => {
				if (toggleError === null) return;
				const timer = setTimeout(() => {
					setToggleError(null);
				}, ERROR_CLEAR_MS);
				return () => {
					clearTimeout(timer);
				};
			}, [toggleError]);
			if (controller === void 0 || useSnapshot === void 0 || t === void 0) return null;
			const state = useSnapshot((snapshot) => snapshot);
			if (wide !== true) return null;
			const sync = state.sync;
			if (sync?.configured !== true) return null;
			const autoEnabled = state.settings?.enabled === true;
			const running = state.syncing || sync.running;
			const syncLabel = running ? t("syncing") : t("workspaceSyncNow");
			const autoLabel = autoEnabled ? t("workspacePauseAuto") : t("workspaceResumeAuto");
			const autoTooltip = toggleError === null ? autoLabel : t("workspaceActionFailed", { message: toggleError });
			const runSync = () => {
				if (running) return;
				controller.syncNow();
			};
			const toggleAuto = () => {
				if (running || toggling) return;
				setToggleError(null);
				setToggling(true);
				controller.update({ enabled: !autoEnabled }).then((failure) => {
					if (failure !== void 0) setToggleError(failure);
				}).finally(() => {
					setToggling(false);
				});
			};
			return (0, react_dom.createPortal)(searchExpanded ? null : /* @__PURE__ */ (0, react_jsx_runtime.jsxs)(react_jsx_runtime.Fragment, { children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)(_deepseek_ai_dsh_client_ui_primitives.Tooltip, {
				label: syncLabel,
				side: "bottom",
				delayMs: 300,
				portal: true,
				children: /* @__PURE__ */ (0, react_jsx_runtime.jsx)("button", {
					type: "button",
					className: WorkspaceSyncActions_module_css_default.button,
					"aria-label": syncLabel,
					"aria-busy": running,
					disabled: running,
					onClick: runSync,
					children: /* @__PURE__ */ (0, react_jsx_runtime.jsx)(_deepseek_ai_dsh_client_ui_primitives.IconRefreshOutlineRegular, { size: 14 })
				})
			}), /* @__PURE__ */ (0, react_jsx_runtime.jsx)(_deepseek_ai_dsh_client_ui_primitives.Tooltip, {
				label: autoTooltip,
				side: "bottom",
				delayMs: 300,
				portal: true,
				children: /* @__PURE__ */ (0, react_jsx_runtime.jsx)("button", {
					type: "button",
					className: WorkspaceSyncActions_module_css_default.button,
					"aria-label": autoLabel,
					"aria-pressed": autoEnabled,
					disabled: running || toggling,
					onClick: toggleAuto,
					children: autoEnabled ? /* @__PURE__ */ (0, react_jsx_runtime.jsx)(_deepseek_ai_dsh_client_ui_primitives.IconPauseOutlineRegular, { size: 14 }) : /* @__PURE__ */ (0, react_jsx_runtime.jsx)(_deepseek_ai_dsh_client_ui_primitives.IconPlayOutlineRegular, { size: 14 })
				})
			})] }), container);
		}
		//#endregion
		//#region \0dsh-css:src/client/SyncStatusFooter.module.css.mjs
		const css$4 = ".N4aGQW_status{cursor:default;background:0 0;border:none;border-radius:10px;align-items:center;gap:8px;height:34px;padding:0 10px;display:flex}.N4aGQW_status:hover{background:var(--dsw-alias-interactive-bg-hover)}.N4aGQW_status.N4aGQW_rail{border-radius:50%;justify-content:center;width:36px;height:36px;padding:0}.N4aGQW_dot{border-radius:50%;flex-shrink:0;width:8px;height:8px}.N4aGQW_dot.N4aGQW_normal{background:var(--dsw-alias-state-success-primary)}.N4aGQW_dot.N4aGQW_abnormal{background:var(--dsw-alias-state-error-primary)}.N4aGQW_dot.N4aGQW_syncing{background:var(--dsw-alias-label-tertiary)}.N4aGQW_label{color:var(--dsw-alias-label-secondary);white-space:nowrap;text-overflow:ellipsis;font-size:12px;line-height:18px;overflow:hidden}";
		const tagId$4 = "dsh-moss-session-sync/SyncStatusFooter.module.css";
		if (typeof document !== "undefined" && document.querySelector("style[data-plugin-css=" + JSON.stringify(tagId$4) + "]") === null) {
			const tag = document.createElement("style");
			tag.dataset.plugin = "dsh-moss-session-sync";
			tag.dataset.pluginCss = tagId$4;
			tag.textContent = css$4;
			document.head.appendChild(tag);
		}
		var SyncStatusFooter_module_css_default = {
			"abnormal": "N4aGQW_abnormal",
			"dot": "N4aGQW_dot",
			"label": "N4aGQW_label",
			"normal": "N4aGQW_normal",
			"rail": "N4aGQW_rail",
			"status": "N4aGQW_status",
			"syncing": "N4aGQW_syncing"
		};
		//#endregion
		//#region src/client/SyncStatusFooter.tsx
		/**
		* Sync status footer action: a compact status dot beside the sidebar
		* Settings trigger showing the session-sync health (normal / abnormal /
		* syncing) plus the last sync instant. Rendered only while the plugin is
		* configured — an unconfigured plugin takes no sidebar space. The page
		* controller supplies the snapshot; this component owns its own periodic
		* refresh (the host pushes no periodic status frames).
		*/
		/** Refresh cadence for the footer status dot. */
		const STATUS_REFRESH_MS = 15e3;
		/** Faster cadence while a cycle runs, so the elapsed suffix stays live. */
		const STATUS_ACTIVE_REFRESH_MS = 1500;
		/** How long the「同步完成」label lingers after a cycle settles. */
		const STATUS_DONE_WINDOW_MS = 3e4;
		/** A human-readable clock instant for the last-sync line. */
		function displayTime$3(iso) {
			const parsed = new Date(iso);
			if (Number.isNaN(parsed.getTime())) return iso;
			return parsed.toLocaleTimeString(void 0, {
				hour: "2-digit",
				minute: "2-digit"
			});
		}
		/** Health from the host status view. */
		function healthOf(state) {
			if (state.sync?.configured !== true) return void 0;
			if (state.sync.running) return "syncing";
			if (state.sync.lastError !== void 0) return "abnormal";
			return "normal";
		}
		/**
		* Render the sync status beside Settings.
		* @param props - composed slot props (wide flag + injected face).
		* @returns the status row, or nothing while the plugin is unconfigured.
		*/
		function SyncStatusFooter({ wide, controller, useSnapshot, t }) {
			if (controller === void 0 || useSnapshot === void 0 || t === void 0) return null;
			const state = useSnapshot((selection) => selection);
			const running = state.sync?.running === true;
			(0, react.useEffect)(() => {
				controller.load();
				const timer = setInterval(() => {
					controller.load();
				}, running ? STATUS_ACTIVE_REFRESH_MS : STATUS_REFRESH_MS);
				return () => {
					clearInterval(timer);
				};
			}, [controller, running]);
			const previousRunning = (0, react.useRef)(false);
			const [finishedAt, setFinishedAt] = (0, react.useState)(null);
			(0, react.useEffect)(() => {
				if (previousRunning.current && !running) setFinishedAt(Date.now());
				previousRunning.current = running;
			}, [running]);
			const health = healthOf(state);
			const sync = state.sync;
			if (health === void 0 || sync === void 0) return null;
			const recentlyFinished = !running && sync.lastError === void 0 && finishedAt !== null && Date.now() - finishedAt < STATUS_DONE_WINDOW_MS;
			const elapsed = running ? secondsSince(sync.cycleStartedAt) : void 0;
			const syncTime = sync.lastSyncAt === void 0 ? "—" : displayTime$3(sync.lastSyncAt);
			const errorTime = sync.lastErrorAt === void 0 ? "—" : displayTime$3(sync.lastErrorAt);
			const count = sync.syncedCount;
			const inline = [];
			if (running) inline.push(t("syncingInline", { seconds: elapsed ?? 0 }));
			else if (health === "abnormal") inline.push(t("syncFailedInline", { time: errorTime }));
			else if (recentlyFinished) inline.push(t("runSummary", {
				pushed: sync.lastRun.pushed,
				imported: sync.lastRun.imported
			}));
			inline.push(t("syncedCount", { count }));
			if (!running && health === "normal" && !recentlyFinished) inline.push(t("lastSyncAt", { time: syncTime }));
			const detail = inline.join(" · ");
			const tooltip = health === "abnormal" ? t("footerError", {
				time: errorTime,
				message: sync.lastError ?? ""
			}) : running ? t("footerSyncing", {
				seconds: elapsed ?? 0,
				count
			}) : recentlyFinished ? t("footerDone", {
				pushed: sync.lastRun.pushed,
				imported: sync.lastRun.imported,
				time: syncTime
			}) : t("footerNormal", {
				time: syncTime,
				count
			});
			return /* @__PURE__ */ (0, react_jsx_runtime.jsxs)(react_jsx_runtime.Fragment, { children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)(_deepseek_ai_dsh_client_ui_primitives.Tooltip, {
				label: tooltip,
				side: "top",
				align: "center",
				delayMs: 300,
				portal: true,
				children: /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("button", {
					type: "button",
					className: clsx(SyncStatusFooter_module_css_default.status, !wide && SyncStatusFooter_module_css_default.rail),
					"aria-label": tooltip,
					children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
						className: clsx(SyncStatusFooter_module_css_default.dot, SyncStatusFooter_module_css_default[health]),
						"aria-hidden": "true"
					}), wide && /* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
						className: SyncStatusFooter_module_css_default.label,
						children: detail
					})]
				})
			}), /* @__PURE__ */ (0, react_jsx_runtime.jsx)(WorkspaceSyncActions, {
				wide,
				controller,
				useSnapshot,
				t
			})] });
		}
		/** Whole seconds since an ISO instant, for the running-cycle suffix. */
		function secondsSince(iso) {
			if (iso === void 0) return void 0;
			const started = new Date(iso).getTime();
			if (Number.isNaN(started)) return void 0;
			return Math.max(0, Math.round((Date.now() - started) / 1e3));
		}
		//#endregion
		//#region src/client/SessionSyncDot.tsx
		/**
		* Sidebar session-row status dot: the per-session synchronization state the
		* last cycle reached, rendered inline before the session title through the
		* `sidebar.session.row.leading` slot.
		*
		* Colors: green = the last cycle exported this session; yellow = the turn is
		* closed and waiting for the next cycle; blue = a turn is running right now
		* (the log is open, so nothing can be exported yet); purple = local and cloud
		* diverged and need a whole-version choice; red = the last cycle failed for
		* this session. The dot disappears for sessions outside the sync set — an
		* unselected session is none of this plugin's business.
		*
		* It never fetches on its own: the footer polls the status view and this
		* component renders off the same snapshot, so a sidebar with N rows still
		* costs one request per refresh.
		* @module dsh-moss-session-sync/client/SessionSyncDot
		*/
		/** Dot colors, one per state. */
		const COLORS = {
			unselected: "#9ca3af",
			synced: "#16a34a",
			pending: "#d97706",
			unclosed: "#2563eb",
			error: "#dc2626",
			conflict: "#9333ea",
			"awaiting-images": "#d97706"
		};
		/** Copy key per state. */
		const LABELS = {
			unselected: "dotUnselected",
			synced: "dotSynced",
			pending: "dotPending",
			unclosed: "dotUnclosed",
			error: "dotError",
			conflict: "dotConflict",
			"awaiting-images": "dotAwaitingImages"
		};
		/**
		* One shared status refresh per window, however many rows render a dot. The
		* footer polls on its own cadence, but the very first paint after a restart
		* would otherwise wait for that poll (up to a minute) with the map still empty.
		*/
		let lastDotRefresh = 0;
		const DOT_REFRESH_WINDOW_MS = 2e3;
		/** Ask the controller for a fresh status view at most once per window. */
		function refreshStatusOnce(controller) {
			const now = Date.now();
			if (now - lastDotRefresh < DOT_REFRESH_WINDOW_MS) return;
			lastDotRefresh = now;
			controller.load();
		}
		/** A clock instant for the「已同步 · 08:17」tooltip. */
		function displayTime$2(iso) {
			const parsed = new Date(iso);
			if (Number.isNaN(parsed.getTime())) return iso;
			return parsed.toLocaleTimeString(void 0, {
				hour: "2-digit",
				minute: "2-digit"
			});
		}
		/**
		* Render the per-session sync dot.
		* @param props - composed slot props (session id + injected face).
		* @returns the dot, or nothing when the session is outside the sync set.
		*/
		function SessionSyncDot(props) {
			const { controller, useSnapshot, t, requestConflict, requestImages } = props;
			if (controller === void 0 || useSnapshot === void 0 || t === void 0) return null;
			(0, react.useEffect)(() => {
				refreshStatusOnce(controller);
			}, [controller]);
			const state = useSnapshot((selection) => selection);
			const sessionId = props.sessionId ?? props.session?.id;
			if (sessionId === void 0 || state.sync === void 0) return null;
			const kind = !state.sync.selectedIds.includes(sessionId) ? "unselected" : state.sync.sessionStates[sessionId] ?? "pending";
			const label = t(LABELS[kind], {
				time: state.sync.lastSyncAt === void 0 ? "" : displayTime$2(state.sync.lastSyncAt),
				message: state.sync.lastError ?? ""
			});
			if (kind === "conflict") return /* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
				style: {
					display: "inline-flex",
					alignItems: "center",
					flex: "0 0 auto",
					marginInlineEnd: 6
				},
				children: /* @__PURE__ */ (0, react_jsx_runtime.jsx)(_deepseek_ai_dsh_client_ui_primitives.Tooltip, {
					label: requestConflict === void 0 ? label : t("resolveConflict"),
					side: "bottom",
					align: "end",
					delayMs: 300,
					portal: true,
					children: requestConflict === void 0 ? /* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
						role: "img",
						"aria-label": label,
						style: {
							display: "inline-flex",
							color: COLORS.conflict,
							flex: "0 0 auto"
						},
						children: /* @__PURE__ */ (0, react_jsx_runtime.jsx)(_deepseek_ai_dsh_client_ui_primitives.IconBranchOutlineRegular, { size: 14 })
					}) : /* @__PURE__ */ (0, react_jsx_runtime.jsx)("button", {
						type: "button",
						"aria-label": t("resolveConflict"),
						onClick: (event) => {
							event.stopPropagation();
							requestConflict(sessionId, props.session?.title ?? sessionId);
						},
						style: {
							border: "none",
							borderRadius: 4,
							background: "transparent",
							color: COLORS.conflict,
							width: 18,
							height: 18,
							padding: 0,
							display: "inline-flex",
							alignItems: "center",
							justifyContent: "center",
							cursor: "pointer",
							flex: "0 0 auto"
						},
						children: /* @__PURE__ */ (0, react_jsx_runtime.jsx)(_deepseek_ai_dsh_client_ui_primitives.IconBranchOutlineRegular, { size: 14 })
					})
				})
			});
			if (kind === "awaiting-images" && requestImages !== void 0) return /* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
				style: {
					display: "inline-flex",
					alignItems: "center",
					flex: "0 0 auto",
					marginInlineEnd: 6
				},
				children: /* @__PURE__ */ (0, react_jsx_runtime.jsx)(_deepseek_ai_dsh_client_ui_primitives.Tooltip, {
					label,
					side: "bottom",
					align: "end",
					delayMs: 300,
					portal: true,
					children: /* @__PURE__ */ (0, react_jsx_runtime.jsx)("button", {
						type: "button",
						"aria-label": t("resolveImages"),
						onClick: (event) => {
							event.stopPropagation();
							requestImages();
						},
						style: {
							border: "none",
							borderRadius: "50%",
							background: "transparent",
							width: 14,
							height: 14,
							padding: 0,
							display: "inline-flex",
							alignItems: "center",
							justifyContent: "center",
							cursor: "pointer"
						},
						children: /* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", { style: {
							display: "inline-block",
							width: 8,
							height: 8,
							borderRadius: "50%",
							background: COLORS[kind]
						} })
					})
				})
			});
			return /* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
				style: {
					display: "inline-flex",
					alignItems: "center",
					flex: "0 0 auto"
				},
				children: /* @__PURE__ */ (0, react_jsx_runtime.jsx)(_deepseek_ai_dsh_client_ui_primitives.Tooltip, {
					label,
					side: "bottom",
					align: "end",
					delayMs: 300,
					portal: true,
					children: /* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
						role: "img",
						"aria-label": label,
						style: {
							display: "inline-block",
							width: 8,
							height: 8,
							borderRadius: "50%",
							background: COLORS[kind],
							marginInlineEnd: 6,
							flex: "0 0 auto"
						}
					})
				})
			});
		}
		//#endregion
		//#region src/client/SessionSyncMenuItem.tsx
		/**
		* The session row's "..." menu entry (slot
		* `sidebar.workspaces.session.menu.item`, id `session-sync.toggle`, order
		* 500, i.e. after ui-workspace's shipped pin/rename/fork/archive rows).
		*
		* 「同步会话」 for a session this machine has not selected: the click lands an
		* optimistic local delta, POSTs the selection, and closes the menu — the host
		* starts a cycle with the request. 「会话同步中」 for a session already in the
		* shared selection: the click asks the frame-wide overlay for that session's
		* records instead. A selected session also offers 「移除同步」; every session
		* this machine holds offers the standard 「删除会话」 action. Both ask the
		* frame-wide overlay to confirm before changing anything.
		*
		* The entry renders nothing at all when the plugin is not configured, and
		* nothing for a selected session this machine does not hold: the repo
		* snapshot names it, but there is no local log to sync from.
		*/
		/**
		* Render the session-sync row menu entry.
		* @param props - composed slot props (owner share + inject face).
		* @returns the menu row, or nothing when it does not apply to this session.
		*/
		function SessionSyncMenuItem(props) {
			const { sessionId, displayTitle, useMenuOpenState, useMenu, selectSession, requestRecords, requestAction, t } = props;
			if (sessionId === void 0 || useMenuOpenState === void 0 || useMenu === void 0 || selectSession === void 0 || requestRecords === void 0 || requestAction === void 0 || t === void 0) return null;
			return /* @__PURE__ */ (0, react_jsx_runtime.jsx)(SessionSyncMenuItemBody, {
				sessionId,
				displayTitle: displayTitle ?? "",
				useMenuOpenState,
				useMenu,
				selectSession,
				requestRecords,
				requestAction,
				t
			});
		}
		/** The mounted row: every hook of this entry runs here, unconditionally. */
		function SessionSyncMenuItemBody({ sessionId, displayTitle, useMenuOpenState, useMenu, selectSession, requestRecords, requestAction, t }) {
			const [, setMenuOpen] = useMenuOpenState();
			const menu = useMenu((state) => state);
			if (!menu.configured || menu.unheld.has(sessionId)) return null;
			const selected = menu.selected.has(sessionId);
			return /* @__PURE__ */ (0, react_jsx_runtime.jsxs)(react_jsx_runtime.Fragment, { children: [
				/* @__PURE__ */ (0, react_jsx_runtime.jsx)(_deepseek_ai_dsh_client_ui_primitives.MenuItemButton, {
					onSelect: () => {
						setMenuOpen(false);
						if (selected) requestRecords(sessionId, displayTitle);
						else selectSession(sessionId);
					},
					children: selected ? t("menuSyncing") : t("menuSync")
				}),
				selected && /* @__PURE__ */ (0, react_jsx_runtime.jsx)(_deepseek_ai_dsh_client_ui_primitives.MenuItemButton, {
					onSelect: () => {
						setMenuOpen(false);
						requestAction(sessionId, displayTitle, "remove-sync", true);
					},
					children: t("removeSync")
				}),
				/* @__PURE__ */ (0, react_jsx_runtime.jsx)(_deepseek_ai_dsh_client_ui_primitives.MenuItemButton, {
					onSelect: () => {
						setMenuOpen(false);
						requestAction(sessionId, displayTitle, "delete-session", selected);
					},
					children: t("deleteSession")
				})
			] });
		}
		//#endregion
		//#region \0dsh-css:src/client/SessionSyncDialog.module.css.mjs
		const css$3 = ".sf0zIW_content{max-height:min(360px,60vh);overflow-y:auto}.sf0zIW_hint{color:var(--dsw-alias-label-tertiary);margin:0;font-size:12px;line-height:18px}.sf0zIW_error{color:var(--dsw-alias-state-error-primary);word-break:break-all;margin:0;font-size:12px;line-height:18px}.sf0zIW_errorBlock{flex-direction:column;align-items:flex-start;gap:8px;display:flex}.sf0zIW_records{flex-direction:column;gap:4px;margin:0;padding:0;list-style:none;display:flex}.sf0zIW_record{background:var(--dsw-alias-bg-base);border-radius:6px;flex-wrap:wrap;align-items:center;gap:8px;padding:6px 8px;font-size:12px;line-height:18px;display:flex}.sf0zIW_recordHost{color:var(--dsw-alias-label-primary);word-break:break-all;font-weight:500}.sf0zIW_recordTime{color:var(--dsw-alias-label-tertiary);white-space:nowrap}.sf0zIW_recordDirection,.sf0zIW_recordEvents{color:var(--dsw-alias-label-secondary);white-space:nowrap}.sf0zIW_recordConflict{background:var(--dsw-alias-interactive-bg-hover);color:var(--dsw-alias-state-error-primary);white-space:nowrap;border-radius:6px;align-items:center;padding:0 6px;display:inline-flex}";
		const tagId$3 = "dsh-moss-session-sync/SessionSyncDialog.module.css";
		if (typeof document !== "undefined" && document.querySelector("style[data-plugin-css=" + JSON.stringify(tagId$3) + "]") === null) {
			const tag = document.createElement("style");
			tag.dataset.plugin = "dsh-moss-session-sync";
			tag.dataset.pluginCss = tagId$3;
			tag.textContent = css$3;
			document.head.appendChild(tag);
		}
		var SessionSyncDialog_module_css_default = {
			"content": "sf0zIW_content",
			"error": "sf0zIW_error",
			"errorBlock": "sf0zIW_errorBlock",
			"hint": "sf0zIW_hint",
			"record": "sf0zIW_record",
			"recordConflict": "sf0zIW_recordConflict",
			"recordDirection": "sf0zIW_recordDirection",
			"recordEvents": "sf0zIW_recordEvents",
			"recordHost": "sf0zIW_recordHost",
			"recordTime": "sf0zIW_recordTime",
			"records": "sf0zIW_records"
		};
		//#endregion
		//#region src/client/SessionSyncDialog.tsx
		/**
		* The `shell.overlay` entry (id `session-sync.dialog`, order 0): one session's
		* synchronization records, raised when the row menu's 「会话同步中」 is chosen.
		*
		* The dialog lives in the frame-wide overlay because the row menu — and the
		* row with it — unmount the moment the menu closes; the request reaches this
		* entry through the plugin's own apply-closure observable, the same pattern
		* ui-workspace uses for its rename dialog (no React context crosses the slot
		* boundary, and no state outlives the apply).
		*
		* `shell.overlay` is click-through, so the surface opts back into pointer
		* events through the ui-primitives `Modal`, whose full-viewport layer sets
		* `pointer-events: auto` on its own root.
		*/
		/** Error message from any thrown value. */
		function messageOf$1(error) {
			return error instanceof Error ? error.message : String(error);
		}
		/** A human-readable local instant for one record. */
		function displayTime$1(iso) {
			const parsed = new Date(iso);
			if (Number.isNaN(parsed.getTime())) return iso;
			return parsed.toLocaleString();
		}
		/**
		* Render the sync-records dialog.
		* @param props - composed slot props (runtime share + injected face).
		* @returns the open dialog, or nothing while no request is pending.
		*/
		function SessionSyncDialog(props) {
			const { useRequest, settleRequest, controller, t } = props;
			if (useRequest === void 0 || settleRequest === void 0 || controller === void 0 || t === void 0) return null;
			return /* @__PURE__ */ (0, react_jsx_runtime.jsx)(RequestedRecords, {
				useRequest,
				settleRequest,
				controller,
				t
			});
		}
		/** The mounted entry: reads the pending request and keys one dialog per session. */
		function RequestedRecords({ useRequest, settleRequest, controller, t }) {
			const request = useRequest((current) => current);
			if (request === null) return null;
			return /* @__PURE__ */ (0, react_jsx_runtime.jsx)(SessionRecords, {
				request,
				settleRequest,
				controller,
				t
			}, `${request.sessionId}:${request.displayTitle}`);
		}
		/** One request's dialog: records, in-flight actions, and the local error lines. */
		function SessionRecords({ request, settleRequest, controller, t }) {
			const [records, setRecords] = (0, react.useState)(void 0);
			const [loading, setLoading] = (0, react.useState)(true);
			const [loadError, setLoadError] = (0, react.useState)(null);
			const [actionError, setActionError] = (0, react.useState)(null);
			const [running, setRunning] = (0, react.useState)(false);
			const [closing, setClosing] = (0, react.useState)(false);
			const { sessionId } = request;
			/** Read this session's records; the route answers newest first already. */
			const load = (0, react.useCallback)(async () => {
				setLoading(true);
				setLoadError(null);
				try {
					setRecords(await controller.loadRecords(sessionId));
				} catch (error) {
					setLoadError(messageOf$1(error));
				} finally {
					setLoading(false);
				}
			}, [controller, sessionId]);
			(0, react.useEffect)(() => {
				load();
			}, [load]);
			const busy = running || closing;
			const title = request.displayTitle.length > 0 ? request.displayTitle : sessionId;
			const ordered = records === void 0 ? void 0 : [...records].sort((left, right) => left.at < right.at ? 1 : left.at > right.at ? -1 : 0);
			/** Run one cycle now, then re-read the records it may have appended. */
			async function syncNow() {
				setRunning(true);
				setActionError(null);
				try {
					const failure = await controller.syncNow();
					if (failure !== void 0) {
						setActionError(t("syncFailed", { message: failure }));
						return;
					}
					await load();
				} catch (error) {
					setActionError(t("syncFailed", { message: messageOf$1(error) }));
				} finally {
					setRunning(false);
				}
			}
			/** Close sync for this session: the local session file itself is never touched. */
			async function closeSync() {
				setClosing(true);
				setActionError(null);
				try {
					const failure = await controller.closeSession(sessionId);
					if (failure !== void 0) {
						setActionError(t("closeSyncFailed", { message: failure }));
						return;
					}
					settleRequest();
				} catch (error) {
					setActionError(t("closeSyncFailed", { message: messageOf$1(error) }));
				} finally {
					setClosing(false);
				}
			}
			return /* @__PURE__ */ (0, react_jsx_runtime.jsxs)(_deepseek_ai_dsh_client_ui_primitives.Modal, {
				open: true,
				onClose: settleRequest,
				closeLabel: t("close"),
				title,
				contentClassName: SessionSyncDialog_module_css_default.content,
				footer: /* @__PURE__ */ (0, react_jsx_runtime.jsxs)(react_jsx_runtime.Fragment, { children: [
					/* @__PURE__ */ (0, react_jsx_runtime.jsx)(_deepseek_ai_dsh_client_ui_primitives.Button, {
						variant: "outline",
						disabled: busy,
						onClick: settleRequest,
						children: t("close")
					}),
					/* @__PURE__ */ (0, react_jsx_runtime.jsx)(_deepseek_ai_dsh_client_ui_primitives.Button, {
						variant: "outline",
						disabled: busy,
						onClick: () => {
							closeSync();
						},
						children: closing ? t("closingSync") : t("closeSync")
					}),
					/* @__PURE__ */ (0, react_jsx_runtime.jsx)(_deepseek_ai_dsh_client_ui_primitives.Button, {
						variant: "primary",
						disabled: busy,
						onClick: () => {
							syncNow();
						},
						children: running ? t("syncing") : t("syncNow")
					})
				] }),
				children: [
					actionError !== null && /* @__PURE__ */ (0, react_jsx_runtime.jsx)("p", {
						className: SessionSyncDialog_module_css_default.error,
						role: "alert",
						children: actionError
					}),
					loading && /* @__PURE__ */ (0, react_jsx_runtime.jsx)("p", {
						className: SessionSyncDialog_module_css_default.hint,
						children: t("dialogLoading")
					}),
					!loading && loadError !== null && /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
						className: SessionSyncDialog_module_css_default.errorBlock,
						children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("p", {
							className: SessionSyncDialog_module_css_default.error,
							children: t("dialogRecordsFailed", { message: loadError })
						}), /* @__PURE__ */ (0, react_jsx_runtime.jsx)(_deepseek_ai_dsh_client_ui_primitives.Button, {
							variant: "outline",
							onClick: () => {
								load();
							},
							children: t("retry")
						})]
					}),
					!loading && loadError === null && ordered !== void 0 && (ordered.length === 0 ? /* @__PURE__ */ (0, react_jsx_runtime.jsx)("p", {
						className: SessionSyncDialog_module_css_default.hint,
						children: t("dialogRecordsEmpty")
					}) : /* @__PURE__ */ (0, react_jsx_runtime.jsx)("ul", {
						className: SessionSyncDialog_module_css_default.records,
						children: ordered.map((record, index) => /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("li", {
							className: SessionSyncDialog_module_css_default.record,
							children: [
								/* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
									className: SessionSyncDialog_module_css_default.recordHost,
									children: record.host
								}),
								/* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
									className: SessionSyncDialog_module_css_default.recordTime,
									children: displayTime$1(record.at)
								}),
								/* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
									className: SessionSyncDialog_module_css_default.recordDirection,
									children: record.direction === "push" ? t("recordPush") : t("recordPull")
								}),
								/* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
									className: SessionSyncDialog_module_css_default.recordEvents,
									children: t("recordEvents", { count: record.events })
								}),
								record.result === "conflict" && /* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
									className: SessionSyncDialog_module_css_default.recordConflict,
									children: t("recordConflict")
								})
							]
						}, `${record.host}\u0000${record.at}\u0000${record.direction}\u0000${index}`))
					}))
				]
			});
		}
		//#endregion
		//#region \0dsh-css:src/client/SessionSyncConflictDialog.module.css.mjs
		const css$2 = ".l6VBcG_dialog{gap:0;padding-bottom:16px;overflow:hidden;width:80vw!important;max-width:none!important;height:80vh!important;max-height:none!important}.l6VBcG_content{flex:auto;min-height:0}.l6VBcG_content>div:last-child{flex:auto;gap:8px;min-height:0;overflow:hidden}.l6VBcG_hint{color:var(--dsw-alias-label-tertiary);margin:0;font-size:12px;line-height:18px}.l6VBcG_notice{border:1px solid var(--dsw-alias-border-l2);color:var(--dsw-alias-label-primary);background:var(--dsw-alias-bg-base);border-radius:8px;margin:0;padding:10px 12px;font-size:12px;line-height:18px}.l6VBcG_error{color:var(--dsw-alias-state-error-primary);word-break:break-all;margin:0;font-size:12px;line-height:18px}.l6VBcG_columns{flex:auto;grid-template-columns:1fr 1fr;align-items:stretch;gap:12px;min-height:0;display:grid}.l6VBcG_side{border:1px solid var(--dsw-alias-border-l2);background:var(--dsw-alias-bg-base);border-radius:8px;flex-direction:column;gap:8px;min-width:0;min-height:0;padding:10px;display:flex;overflow:hidden}.l6VBcG_scroll{overscroll-behavior:contain;flex-direction:column;flex:auto;gap:8px;min-height:0;padding-right:4px;display:flex;overflow-y:auto}.l6VBcG_heading{color:var(--dsw-alias-label-primary);margin:0;font-size:13px;font-weight:600}.l6VBcG_meta{color:var(--dsw-alias-label-tertiary);margin:0;font-size:12px;line-height:18px}.l6VBcG_turn{flex-direction:column;gap:4px;display:flex}.l6VBcG_label{color:var(--dsw-alias-label-secondary);margin:4px 0 0;font-size:12px;font-weight:600}.l6VBcG_text{color:var(--dsw-alias-label-primary);white-space:pre-wrap;word-break:break-word;margin:0;font-size:12px;line-height:18px}.l6VBcG_actions{flex:none;justify-content:flex-end;padding-top:8px;display:flex}@media (width<=600px){.l6VBcG_columns{grid-template-columns:1fr}}";
		const tagId$2 = "dsh-moss-session-sync/SessionSyncConflictDialog.module.css";
		if (typeof document !== "undefined" && document.querySelector("style[data-plugin-css=" + JSON.stringify(tagId$2) + "]") === null) {
			const tag = document.createElement("style");
			tag.dataset.plugin = "dsh-moss-session-sync";
			tag.dataset.pluginCss = tagId$2;
			tag.textContent = css$2;
			document.head.appendChild(tag);
		}
		var SessionSyncConflictDialog_module_css_default = {
			"actions": "l6VBcG_actions",
			"columns": "l6VBcG_columns",
			"content": "l6VBcG_content",
			"dialog": "l6VBcG_dialog",
			"error": "l6VBcG_error",
			"heading": "l6VBcG_heading",
			"hint": "l6VBcG_hint",
			"label": "l6VBcG_label",
			"meta": "l6VBcG_meta",
			"notice": "l6VBcG_notice",
			"scroll": "l6VBcG_scroll",
			"side": "l6VBcG_side",
			"text": "l6VBcG_text",
			"turn": "l6VBcG_turn"
		};
		//#endregion
		//#region src/client/SessionSyncConflictDialog.tsx
		/**
		* Sync-conflict dialog: shows the latest completed turn from this device and
		* from the cloud side by side, and resolves the whole session in one click.
		*/
		function messageOf(error) {
			return error instanceof Error ? error.message : String(error);
		}
		function displayTime(iso) {
			if (iso === void 0) return "";
			const parsed = new Date(iso);
			return Number.isNaN(parsed.getTime()) ? iso : parsed.toLocaleString();
		}
		/** Render the conflict dialog, or nothing while no request is pending. */
		function SessionSyncConflictDialog(props) {
			const { useRequest, settleRequest, controller, holdComposer, t } = props;
			if (useRequest === void 0 || settleRequest === void 0 || controller === void 0 || t === void 0) return null;
			return /* @__PURE__ */ (0, react_jsx_runtime.jsx)(RequestedConflict, {
				useRequest,
				settleRequest,
				controller,
				holdComposer,
				t
			});
		}
		function RequestedConflict({ useRequest, settleRequest, controller, holdComposer, t }) {
			const request = useRequest((current) => current);
			if (request === null) return null;
			return /* @__PURE__ */ (0, react_jsx_runtime.jsx)(ConflictBody, {
				request,
				settleRequest,
				controller,
				holdComposer,
				t
			}, `${request.sessionId}:${request.displayTitle}`);
		}
		function ConflictBody({ request, settleRequest, controller, holdComposer, t }) {
			const [view, setView] = (0, react.useState)(void 0);
			const [loading, setLoading] = (0, react.useState)(true);
			const [error, setError] = (0, react.useState)(null);
			const [busy, setBusy] = (0, react.useState)(null);
			const { sessionId } = request;
			const load = (0, react.useCallback)(async () => {
				setLoading(true);
				setError(null);
				try {
					setView(await controller.getConflict(sessionId));
				} catch (cause) {
					setError(messageOf(cause));
				} finally {
					setLoading(false);
				}
			}, [controller, sessionId]);
			(0, react.useEffect)(() => {
				load();
			}, [load]);
			(0, react.useEffect)(() => {
				if (view === void 0 || view.running || holdComposer === void 0) return;
				return holdComposer(sessionId);
			}, [
				holdComposer,
				sessionId,
				view
			]);
			async function choose(choice) {
				if (view === void 0 || view.running) return;
				setBusy(choice);
				setError(null);
				try {
					await controller.resolveConflict(sessionId, {
						choice,
						localFingerprint: view.localFingerprint,
						remoteFingerprint: view.remoteFingerprint
					});
					settleRequest();
				} catch (cause) {
					setError(t("conflictFailed", { message: messageOf(cause) }));
				} finally {
					setBusy(null);
				}
			}
			return /* @__PURE__ */ (0, react_jsx_runtime.jsxs)(_deepseek_ai_dsh_client_ui_primitives.Modal, {
				open: true,
				onClose: settleRequest,
				closeLabel: t("close"),
				title: t("conflictTitle"),
				className: SessionSyncConflictDialog_module_css_default.dialog,
				contentClassName: SessionSyncConflictDialog_module_css_default.content,
				children: [
					error !== null && /* @__PURE__ */ (0, react_jsx_runtime.jsx)("p", {
						className: SessionSyncConflictDialog_module_css_default.error,
						role: "alert",
						children: error
					}),
					loading && /* @__PURE__ */ (0, react_jsx_runtime.jsx)("p", {
						className: SessionSyncConflictDialog_module_css_default.hint,
						children: t("dialogLoading")
					}),
					!loading && view !== void 0 && /* @__PURE__ */ (0, react_jsx_runtime.jsxs)(react_jsx_runtime.Fragment, { children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("p", {
						className: SessionSyncConflictDialog_module_css_default.hint,
						children: t("conflictSession", { title: view.title || request.displayTitle })
					}), view.running ? /* @__PURE__ */ (0, react_jsx_runtime.jsx)("p", {
						className: SessionSyncConflictDialog_module_css_default.notice,
						role: "status",
						children: t("conflictRunning")
					}) : /* @__PURE__ */ (0, react_jsx_runtime.jsxs)(react_jsx_runtime.Fragment, { children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("p", {
						className: SessionSyncConflictDialog_module_css_default.hint,
						children: t("conflictHint")
					}), /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
						className: SessionSyncConflictDialog_module_css_default.columns,
						children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)(Side, {
							sideId: "local",
							heading: t("conflictLocal"),
							side: view.local,
							busy,
							chooseLabel: t("conflictChooseLocal"),
							onChoose: () => {
								choose("local");
							},
							t
						}), /* @__PURE__ */ (0, react_jsx_runtime.jsx)(Side, {
							sideId: "cloud",
							heading: t("conflictCloud"),
							side: view.remote,
							busy,
							chooseLabel: t("conflictChooseCloud"),
							onChoose: () => {
								choose("cloud");
							},
							t
						})]
					})] })] })
				]
			});
		}
		function Side({ sideId, heading, side, busy, chooseLabel, onChoose, t }) {
			const turn = side.latestTurn;
			return /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("section", {
				className: SessionSyncConflictDialog_module_css_default.side,
				"aria-label": heading,
				"data-side": sideId,
				children: [
					/* @__PURE__ */ (0, react_jsx_runtime.jsx)("h3", {
						className: SessionSyncConflictDialog_module_css_default.heading,
						children: heading
					}),
					/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
						className: SessionSyncConflictDialog_module_css_default.scroll,
						children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("p", {
							className: SessionSyncConflictDialog_module_css_default.meta,
							children: t("conflictEvents", { count: side.events })
						}), turn === void 0 ? /* @__PURE__ */ (0, react_jsx_runtime.jsx)("p", {
							className: SessionSyncConflictDialog_module_css_default.hint,
							children: t("conflictNoTurn")
						}) : /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
							className: SessionSyncConflictDialog_module_css_default.turn,
							children: [
								/* @__PURE__ */ (0, react_jsx_runtime.jsx)("p", {
									className: SessionSyncConflictDialog_module_css_default.meta,
									children: t("conflictTurn", { time: displayTime(turn.endedAt ?? turn.startedAt) })
								}),
								/* @__PURE__ */ (0, react_jsx_runtime.jsx)("p", {
									className: SessionSyncConflictDialog_module_css_default.label,
									children: t("conflictUser")
								}),
								/* @__PURE__ */ (0, react_jsx_runtime.jsx)("p", {
									className: SessionSyncConflictDialog_module_css_default.text,
									children: turn.userText.length > 0 ? turn.userText : t("conflictEmpty")
								}),
								/* @__PURE__ */ (0, react_jsx_runtime.jsx)("p", {
									className: SessionSyncConflictDialog_module_css_default.label,
									children: t("conflictAssistant")
								}),
								/* @__PURE__ */ (0, react_jsx_runtime.jsx)("p", {
									className: SessionSyncConflictDialog_module_css_default.text,
									children: turn.assistantText.length > 0 ? turn.assistantText : t("conflictEmpty")
								}),
								turn.imageCount > 0 && /* @__PURE__ */ (0, react_jsx_runtime.jsx)("p", {
									className: SessionSyncConflictDialog_module_css_default.meta,
									children: t("conflictImages", { count: turn.imageCount })
								})
							]
						})]
					}),
					/* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
						className: SessionSyncConflictDialog_module_css_default.actions,
						children: /* @__PURE__ */ (0, react_jsx_runtime.jsx)(_deepseek_ai_dsh_client_ui_primitives.Button, {
							variant: "primary",
							disabled: busy !== null,
							onClick: onChoose,
							children: busy === (sideId === "local" ? "local" : "cloud") ? t("conflictResolving") : chooseLabel
						})
					})
				]
			});
		}
		//#endregion
		//#region \0dsh-css:src/client/SessionSyncActionDialog.module.css.mjs
		const css$1 = "._0S5Fbq_dialog{width:min(560px,92vw)}._0S5Fbq_content{flex-direction:column;gap:12px;display:flex}._0S5Fbq_target{color:var(--dsw-alias-label-primary);word-break:break-word;margin:0;font-size:13px;font-weight:600}._0S5Fbq_body{color:var(--dsw-alias-label-secondary);margin:0;font-size:13px;line-height:20px}._0S5Fbq_error{color:var(--dsw-alias-state-error-primary);background:var(--dsw-alias-bg-base);word-break:break-word;border-radius:8px;margin:0;padding:8px 10px;font-size:12px;line-height:18px}._0S5Fbq_result{border:1px solid var(--dsw-alias-border-l2);background:var(--dsw-alias-bg-base);border-radius:8px;flex-direction:column;gap:6px;padding:10px 12px;display:flex}._0S5Fbq_resultTitle{color:var(--dsw-alias-label-primary);margin:0;font-size:13px;font-weight:600}._0S5Fbq_resultList{color:var(--dsw-alias-label-secondary);margin:0;padding-left:18px;font-size:12px;line-height:19px}._0S5Fbq_actions{justify-content:flex-end;gap:8px;padding-top:4px;display:flex}";
		const tagId$1 = "dsh-moss-session-sync/SessionSyncActionDialog.module.css";
		if (typeof document !== "undefined" && document.querySelector("style[data-plugin-css=" + JSON.stringify(tagId$1) + "]") === null) {
			const tag = document.createElement("style");
			tag.dataset.plugin = "dsh-moss-session-sync";
			tag.dataset.pluginCss = tagId$1;
			tag.textContent = css$1;
			document.head.appendChild(tag);
		}
		var SessionSyncActionDialog_module_css_default = {
			"actions": "_0S5Fbq_actions",
			"body": "_0S5Fbq_body",
			"content": "_0S5Fbq_content",
			"dialog": "_0S5Fbq_dialog",
			"error": "_0S5Fbq_error",
			"result": "_0S5Fbq_result",
			"resultList": "_0S5Fbq_resultList",
			"resultTitle": "_0S5Fbq_resultTitle",
			"target": "_0S5Fbq_target"
		};
		//#endregion
		//#region src/client/SessionSyncActionDialog.tsx
		/**
		* Confirmation and result dialog for destructive sync actions:
		* 「移除同步」 and 「删除会话」. The row menu and the selection tree raise the
		* request; the dialog lives in the frame-wide overlay so it outlives the row.
		*/
		/** Render the action dialog, or nothing while no request is pending. */
		function SessionSyncActionDialog(props) {
			const { useRequest, settleRequest, controller, t } = props;
			if (useRequest === void 0 || settleRequest === void 0 || controller === void 0 || t === void 0) return null;
			return /* @__PURE__ */ (0, react_jsx_runtime.jsx)(RequestedAction, {
				useRequest,
				settleRequest,
				controller,
				t
			});
		}
		function RequestedAction({ useRequest, settleRequest, controller, t }) {
			const request = useRequest((current) => current);
			if (request === null) return null;
			return /* @__PURE__ */ (0, react_jsx_runtime.jsx)(ActionBody, {
				request,
				settleRequest,
				controller,
				t
			}, `${request.sessionId}:${request.action}:${request.synced}`);
		}
		function resultMessages(result, t) {
			const messages = [];
			if (result.action === "remove-sync") {
				messages.push(t("actionRemoveDone"));
				if (result.pendingRemote) messages.push(t("actionRemovePending"));
				return messages;
			}
			messages.push(result.localDeleted ? t("actionDeleteLocalDone") : result.deleted ? t("actionDeleteAlreadyAbsent") : result.localDeferredReason === "session-open" ? t("actionDeleteLocalPendingOpen") : result.localDeferredReason === "session-running" ? t("actionDeleteLocalPendingRunning") : t("actionDeleteLocalPendingOpen"));
			if (result.removed) messages.push(t("actionDeleteSharedRemoved"));
			if (result.pendingRemote) messages.push(t("actionDeletePendingRemote"));
			if (result.tombstoneWritten) messages.push(t("actionTombstoneSaved"));
			return messages;
		}
		function ActionBody({ request, settleRequest, controller, t }) {
			const [busy, setBusy] = (0, react.useState)(false);
			const [error, setError] = (0, react.useState)(null);
			const [result, setResult] = (0, react.useState)(void 0);
			const title = request.displayTitle.length > 0 ? request.displayTitle : request.sessionId;
			const actionLabel = request.action === "remove-sync" ? t("removeSync") : t("deleteSession");
			const dialogTitle = request.action === "remove-sync" ? t("actionRemoveTitle") : request.synced ? t("actionDeleteTitleSynced") : t("actionDeleteTitleLocal");
			const dialogBody = request.action === "remove-sync" ? t("actionRemoveBody") : request.synced ? t("actionDeleteBodySynced") : t("actionDeleteBodyLocal");
			async function run() {
				setBusy(true);
				setError(null);
				const response = request.action === "remove-sync" ? await controller.removeFromSync(request.sessionId) : await controller.deleteSession(request.sessionId);
				setBusy(false);
				if (response.error !== void 0) {
					setError(response.error);
					return;
				}
				setResult(response.result);
			}
			return /* @__PURE__ */ (0, react_jsx_runtime.jsxs)(_deepseek_ai_dsh_client_ui_primitives.Modal, {
				open: true,
				onClose: settleRequest,
				closeLabel: t("actionClose"),
				title: dialogTitle,
				className: SessionSyncActionDialog_module_css_default.dialog,
				contentClassName: SessionSyncActionDialog_module_css_default.content,
				children: [
					/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("p", {
						className: SessionSyncActionDialog_module_css_default.target,
						children: [
							actionLabel,
							" · ",
							title
						]
					}),
					result === void 0 && /* @__PURE__ */ (0, react_jsx_runtime.jsx)("p", {
						className: SessionSyncActionDialog_module_css_default.body,
						children: dialogBody
					}),
					error !== null && /* @__PURE__ */ (0, react_jsx_runtime.jsx)("p", {
						className: SessionSyncActionDialog_module_css_default.error,
						role: "alert",
						children: t("actionFailed", { message: error })
					}),
					result !== void 0 && /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
						className: SessionSyncActionDialog_module_css_default.result,
						children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("p", {
							className: SessionSyncActionDialog_module_css_default.resultTitle,
							children: t("actionResultTitle")
						}), /* @__PURE__ */ (0, react_jsx_runtime.jsx)("ul", {
							className: SessionSyncActionDialog_module_css_default.resultList,
							children: resultMessages(result, t).map((message) => /* @__PURE__ */ (0, react_jsx_runtime.jsx)("li", { children: message }, message))
						})]
					}),
					/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
						className: SessionSyncActionDialog_module_css_default.actions,
						children: [result === void 0 && /* @__PURE__ */ (0, react_jsx_runtime.jsxs)(react_jsx_runtime.Fragment, { children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)(_deepseek_ai_dsh_client_ui_primitives.Button, {
							disabled: busy,
							onClick: settleRequest,
							children: t("actionCancel")
						}), /* @__PURE__ */ (0, react_jsx_runtime.jsx)(_deepseek_ai_dsh_client_ui_primitives.Button, {
							variant: "primary",
							disabled: busy,
							onClick: () => {
								run();
							},
							children: busy ? t("actionWorking") : t("actionConfirm")
						})] }), result !== void 0 && /* @__PURE__ */ (0, react_jsx_runtime.jsx)(_deepseek_ai_dsh_client_ui_primitives.Button, {
							variant: "primary",
							onClick: settleRequest,
							children: t("actionClose")
						})]
					})
				]
			});
		}
		//#endregion
		//#region \0dsh-css:src/client/SessionSyncAttachmentDialog.module.css.mjs
		const css = "._87pc4G_dialog{gap:0;padding-bottom:16px;overflow:hidden;width:80vw!important;max-width:none!important;height:80vh!important;max-height:none!important}._87pc4G_content{flex:auto;min-height:0}._87pc4G_content>div:last-child{flex:auto;gap:8px;min-height:0;overflow:hidden}._87pc4G_hint,._87pc4G_meta{color:var(--dsw-alias-label-tertiary);margin:0;font-size:12px;line-height:18px}._87pc4G_error{color:var(--dsw-alias-state-error-primary);word-break:break-all;margin:0;font-size:12px;line-height:18px}._87pc4G_footerStatus{color:var(--dsw-alias-label-tertiary);margin-right:auto;font-size:12px;line-height:18px}._87pc4G_body{flex:auto;grid-template-columns:220px minmax(0,1fr);gap:12px;min-height:0;display:grid}._87pc4G_sessions{border:1px solid var(--dsw-alias-border-l2);background:var(--dsw-alias-bg-base);border-radius:8px;flex-direction:column;gap:8px;min-height:0;padding:10px;display:flex;overflow:hidden}._87pc4G_sessionList{flex-direction:column;gap:4px;margin:0;padding:0;list-style:none;display:flex;overflow-y:auto}._87pc4G_sessionButton{width:100%;color:var(--dsw-alias-label-primary);font:inherit;text-align:left;cursor:pointer;background:0 0;border:1px solid #0000;border-radius:6px;grid-template-columns:18px minmax(0,1fr) auto;align-items:center;gap:6px;padding:8px;display:grid}._87pc4G_sessionButton:hover{background:var(--dsw-alias-interactive-bg-hover)}._87pc4G_sessionButton[data-selected=true]{border-color:var(--dsw-alias-state-business-primary);background:var(--dsw-alias-bg-layer-1)}._87pc4G_sessionCheck{width:18px;height:18px;color:var(--dsw-alias-state-success-primary);border-radius:50%;justify-content:center;align-items:center;font-size:11px;display:inline-flex}._87pc4G_sessionName{text-overflow:ellipsis;white-space:nowrap;min-width:0;font-size:12px;overflow:hidden}._87pc4G_sessionCount{color:var(--dsw-alias-label-tertiary);font-size:11px}._87pc4G_panel{border:1px solid var(--dsw-alias-border-l2);background:var(--dsw-alias-bg-base);border-radius:8px;flex-direction:column;gap:8px;min-width:0;min-height:0;padding:10px;display:flex;overflow:hidden}._87pc4G_panelHead{flex-wrap:wrap;justify-content:space-between;align-items:flex-start;gap:8px;display:flex}._87pc4G_panelTitle{min-width:0}._87pc4G_heading{color:var(--dsw-alias-label-primary);overflow-wrap:anywhere;margin:0 0 2px;font-size:13px;font-weight:600}._87pc4G_batch{flex-wrap:wrap;gap:6px;display:flex}._87pc4G_imageList{overscroll-behavior:contain;flex-direction:column;flex:auto;gap:8px;min-height:0;padding-right:4px;display:flex;overflow-y:auto}._87pc4G_imageRow{border:1px solid var(--dsw-alias-border-l2);background:var(--dsw-alias-bg-base);border-radius:8px;padding:8px}._87pc4G_imageName{color:var(--dsw-alias-label-primary);overflow-wrap:anywhere;margin:0 0 6px;font-size:12px;font-weight:500}._87pc4G_pair{grid-template-columns:1fr 1fr;gap:8px;display:grid}._87pc4G_option{border:1px solid var(--dsw-alias-border-l2);background:var(--dsw-alias-bg-layer-1);cursor:pointer;border-radius:8px;align-items:flex-start;gap:6px;min-width:0;padding:6px;display:flex}._87pc4G_option[data-selected=true]{border-color:var(--dsw-alias-state-business-primary);background:var(--dsw-alias-bg-layer-3)}._87pc4G_option[data-disabled=true]{opacity:.55;cursor:not-allowed}._87pc4G_optionBody{flex-direction:column;flex:auto;gap:4px;min-width:0;display:flex}._87pc4G_thumbnail{object-fit:contain;background:var(--dsw-alias-bg-base);border-radius:4px;width:100%;height:110px;display:block}._87pc4G_missing{background:var(--dsw-alias-bg-base);width:100%;height:110px;color:var(--dsw-alias-label-tertiary);text-align:center;box-sizing:border-box;border-radius:4px;justify-content:center;align-items:center;padding:6px;font-size:11px;display:flex}._87pc4G_optionText{flex-direction:column;gap:2px;min-width:0;display:flex}._87pc4G_optionLabel{color:var(--dsw-alias-label-primary);font-size:12px;font-weight:500}@media (width<=760px){._87pc4G_body{grid-template-columns:1fr;overflow-y:auto}._87pc4G_sessions{max-height:140px}._87pc4G_panel,._87pc4G_imageList{overflow:visible}}";
		const tagId = "dsh-moss-session-sync/SessionSyncAttachmentDialog.module.css";
		if (typeof document !== "undefined" && document.querySelector("style[data-plugin-css=" + JSON.stringify(tagId) + "]") === null) {
			const tag = document.createElement("style");
			tag.dataset.plugin = "dsh-moss-session-sync";
			tag.dataset.pluginCss = tagId;
			tag.textContent = css;
			document.head.appendChild(tag);
		}
		var SessionSyncAttachmentDialog_module_css_default = {
			"batch": "_87pc4G_batch",
			"body": "_87pc4G_body",
			"content": "_87pc4G_content",
			"dialog": "_87pc4G_dialog",
			"error": "_87pc4G_error",
			"footerStatus": "_87pc4G_footerStatus",
			"heading": "_87pc4G_heading",
			"hint": "_87pc4G_hint",
			"imageList": "_87pc4G_imageList",
			"imageName": "_87pc4G_imageName",
			"imageRow": "_87pc4G_imageRow",
			"meta": "_87pc4G_meta",
			"missing": "_87pc4G_missing",
			"option": "_87pc4G_option",
			"optionBody": "_87pc4G_optionBody",
			"optionLabel": "_87pc4G_optionLabel",
			"optionText": "_87pc4G_optionText",
			"pair": "_87pc4G_pair",
			"panel": "_87pc4G_panel",
			"panelHead": "_87pc4G_panelHead",
			"panelTitle": "_87pc4G_panelTitle",
			"sessionButton": "_87pc4G_sessionButton",
			"sessionCheck": "_87pc4G_sessionCheck",
			"sessionCount": "_87pc4G_sessionCount",
			"sessionList": "_87pc4G_sessionList",
			"sessionName": "_87pc4G_sessionName",
			"sessions": "_87pc4G_sessions",
			"thumbnail": "_87pc4G_thumbnail"
		};
		//#endregion
		//#region src/client/SessionSyncAttachmentDialog.tsx
		/**
		* Image confirmation dialog shown when a manual sync finds sessions with
		* images that still need an explicit original/placeholder choice. The left
		* column lists sessions; the right column shows each image's original and
		* placeholder previews with their sizes and a radio choice. Nothing is
		* preselected and sync stays disabled until every image has a choice.
		*/
		function formatBytes(bytes) {
			if (bytes < 1024) return `${bytes} B`;
			if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
			return `${(bytes / 1024 / 1024).toFixed(1)} MB`;
		}
		function previewSrc(attachmentId, variant) {
			return `/moss-session-sync/attachments/preview/${encodeURIComponent(attachmentId)}?variant=${variant}`;
		}
		function uniqueImageIds(session) {
			return [...new Set(session.images.map((image) => image.attachmentId))];
		}
		/** Render the image confirmation dialog when the controller raised a prompt. */
		function SessionSyncAttachmentDialog(props) {
			const { useSnapshot, controller, t } = props;
			if (useSnapshot === void 0 || controller === void 0 || t === void 0) return null;
			return /* @__PURE__ */ (0, react_jsx_runtime.jsx)(RequestedImages, {
				useSnapshot,
				controller,
				t
			});
		}
		function RequestedImages({ useSnapshot, controller, t }) {
			const sessions = useSnapshot((state) => state.attachmentPrompt);
			const error = useSnapshot((state) => state.attachmentError);
			if (sessions === null || sessions.length === 0) return null;
			const key = sessions.map((session) => session.sessionId).join("|");
			return /* @__PURE__ */ (0, react_jsx_runtime.jsx)(ImagePrompt, {
				sessions,
				error,
				controller,
				t
			}, key);
		}
		function ImagePrompt({ sessions, error, controller, t }) {
			const [selectedId, setSelectedId] = (0, react.useState)(sessions[0].sessionId);
			const [choices, setChoices] = (0, react.useState)({});
			const [busy, setBusy] = (0, react.useState)(false);
			const [failure, setFailure] = (0, react.useState)(null);
			const current = sessions.find((session) => session.sessionId === selectedId) ?? sessions[0];
			const sessionDone = (session) => uniqueImageIds(session).every((id) => choices[id] !== void 0);
			const sessionProgress = (session) => {
				const ids = uniqueImageIds(session);
				return {
					done: ids.filter((id) => choices[id] !== void 0).length,
					total: ids.length
				};
			};
			sessions.filter(sessionDone).length;
			const allImageIds = [...new Set(sessions.flatMap((session) => uniqueImageIds(session)))];
			const unconfirmed = allImageIds.filter((id) => choices[id] === void 0).length;
			const allChosen = unconfirmed === 0;
			function setChoice(id, choice) {
				setChoices((prev) => ({
					...prev,
					[id]: choice
				}));
			}
			function setBatch(choice) {
				const ids = uniqueImageIds(current);
				setChoices((prev) => {
					const next = { ...prev };
					for (const id of ids) {
						const image = current.images.find((item) => item.attachmentId === id);
						if (choice === void 0) delete next[id];
						else if (choice === "original" && image?.originalAvailable === false) continue;
						else next[id] = choice;
					}
					return next;
				});
			}
			async function confirm() {
				if (!allChosen || busy) return;
				setBusy(true);
				setFailure(null);
				const decisions = {};
				for (const id of allImageIds) decisions[id] = choices[id];
				const message = await controller.confirmImages(decisions);
				if (message !== void 0) setFailure(message);
				setBusy(false);
			}
			return /* @__PURE__ */ (0, react_jsx_runtime.jsxs)(_deepseek_ai_dsh_client_ui_primitives.Modal, {
				open: true,
				onClose: busy ? () => {} : () => controller.dismissImages(),
				closeLabel: t("close"),
				title: t("imagesTitle"),
				className: SessionSyncAttachmentDialog_module_css_default.dialog,
				contentClassName: SessionSyncAttachmentDialog_module_css_default.content,
				footer: /* @__PURE__ */ (0, react_jsx_runtime.jsxs)(react_jsx_runtime.Fragment, { children: [
					/* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
						className: SessionSyncAttachmentDialog_module_css_default.footerStatus,
						role: "status",
						children: allChosen ? t("imagesAllChosen", { count: allImageIds.length }) : t("imagesUnconfirmed", { count: unconfirmed })
					}),
					/* @__PURE__ */ (0, react_jsx_runtime.jsx)(_deepseek_ai_dsh_client_ui_primitives.Button, {
						variant: "outline",
						disabled: busy,
						onClick: () => controller.dismissImages(),
						children: t("imagesCancel")
					}),
					/* @__PURE__ */ (0, react_jsx_runtime.jsx)(_deepseek_ai_dsh_client_ui_primitives.Button, {
						variant: "primary",
						disabled: busy || !allChosen,
						onClick: () => {
							confirm();
						},
						children: busy ? t("syncing") : t("imagesConfirm")
					})
				] }),
				children: [
					/* @__PURE__ */ (0, react_jsx_runtime.jsx)("p", {
						className: SessionSyncAttachmentDialog_module_css_default.hint,
						children: t("imagesHint")
					}),
					(failure ?? error) !== null && /* @__PURE__ */ (0, react_jsx_runtime.jsx)("p", {
						className: SessionSyncAttachmentDialog_module_css_default.error,
						role: "alert",
						children: failure ?? error
					}),
					/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
						className: SessionSyncAttachmentDialog_module_css_default.body,
						children: [/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("aside", {
							className: SessionSyncAttachmentDialog_module_css_default.sessions,
							"aria-label": t("imagesSessionsLabel"),
							children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("p", {
								className: SessionSyncAttachmentDialog_module_css_default.meta,
								children: t("imagesSessions", { count: sessions.length })
							}), /* @__PURE__ */ (0, react_jsx_runtime.jsx)("ul", {
								className: SessionSyncAttachmentDialog_module_css_default.sessionList,
								children: sessions.map((session) => {
									const progress = sessionProgress(session);
									const done = progress.done === progress.total;
									return /* @__PURE__ */ (0, react_jsx_runtime.jsx)("li", { children: /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("button", {
										type: "button",
										className: SessionSyncAttachmentDialog_module_css_default.sessionButton,
										"data-selected": session.sessionId === current.sessionId ? "true" : "false",
										onClick: () => setSelectedId(session.sessionId),
										children: [
											/* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
												className: SessionSyncAttachmentDialog_module_css_default.sessionCheck,
												"aria-hidden": "true",
												children: done ? "✓" : ""
											}),
											/* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
												className: SessionSyncAttachmentDialog_module_css_default.sessionName,
												children: session.title || session.sessionId
											}),
											/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("span", {
												className: SessionSyncAttachmentDialog_module_css_default.sessionCount,
												children: [
													progress.done,
													"/",
													progress.total
												]
											})
										]
									}) }, session.sessionId);
								})
							})]
						}), /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("section", {
							className: SessionSyncAttachmentDialog_module_css_default.panel,
							"aria-label": t("imagesSessionPanel", { title: current.title || current.sessionId }),
							children: [/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
								className: SessionSyncAttachmentDialog_module_css_default.panelHead,
								children: [/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
									className: SessionSyncAttachmentDialog_module_css_default.panelTitle,
									children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("h3", {
										className: SessionSyncAttachmentDialog_module_css_default.heading,
										children: current.title || current.sessionId
									}), /* @__PURE__ */ (0, react_jsx_runtime.jsx)("p", {
										className: SessionSyncAttachmentDialog_module_css_default.meta,
										children: t("imagesSessionPending", { count: current.images.length })
									})]
								}), /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
									className: SessionSyncAttachmentDialog_module_css_default.batch,
									children: [
										/* @__PURE__ */ (0, react_jsx_runtime.jsx)(_deepseek_ai_dsh_client_ui_primitives.Button, {
											variant: "outline",
											size: "sm",
											disabled: busy,
											onClick: () => setBatch("original"),
											children: t("imagesBatchOriginal")
										}),
										/* @__PURE__ */ (0, react_jsx_runtime.jsx)(_deepseek_ai_dsh_client_ui_primitives.Button, {
											variant: "outline",
											size: "sm",
											disabled: busy,
											onClick: () => setBatch("placeholder"),
											children: t("imagesBatchPlaceholder")
										}),
										/* @__PURE__ */ (0, react_jsx_runtime.jsx)(_deepseek_ai_dsh_client_ui_primitives.Button, {
											variant: "outline",
											size: "sm",
											disabled: busy,
											onClick: () => setBatch(void 0),
											children: t("imagesBatchClear")
										})
									]
								})]
							}), /* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
								className: SessionSyncAttachmentDialog_module_css_default.imageList,
								children: current.images.map((image) => /* @__PURE__ */ (0, react_jsx_runtime.jsx)(ImageChoice, {
									image,
									choice: choices[image.attachmentId],
									busy,
									onChoose: setChoice,
									t
								}, `${current.sessionId}:${image.attachmentId}`))
							})]
						})]
					})
				]
			});
		}
		function ImageChoice({ image, choice, busy, onChoose, t }) {
			return /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
				className: SessionSyncAttachmentDialog_module_css_default.imageRow,
				"data-chosen": choice === void 0 ? "false" : "true",
				children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("p", {
					className: SessionSyncAttachmentDialog_module_css_default.imageName,
					children: image.name ?? image.attachmentId.slice(0, 18)
				}), /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
					className: SessionSyncAttachmentDialog_module_css_default.pair,
					children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)(OptionCard, {
						image,
						variant: "original",
						label: t("imagesOriginalLabel"),
						size: formatBytes(image.bytes),
						selected: choice === "original",
						disabled: busy || !image.originalAvailable,
						onSelect: () => onChoose(image.attachmentId, "original"),
						t
					}), /* @__PURE__ */ (0, react_jsx_runtime.jsx)(OptionCard, {
						image,
						variant: "placeholder",
						label: t("imagesPlaceholderLabel"),
						size: formatBytes(image.placeholderBytes),
						selected: choice === "placeholder",
						disabled: busy,
						onSelect: () => onChoose(image.attachmentId, "placeholder"),
						t
					})]
				})]
			});
		}
		function OptionCard({ image, variant, label, size, selected, disabled, onSelect, t }) {
			const missing = variant === "original" && !image.originalAvailable;
			return /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("label", {
				className: SessionSyncAttachmentDialog_module_css_default.option,
				"data-selected": selected ? "true" : "false",
				"data-disabled": disabled ? "true" : "false",
				children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("input", {
					type: "radio",
					name: `attachment:${image.attachmentId}`,
					"aria-label": `${label}: ${image.name ?? image.attachmentId}`,
					checked: selected,
					disabled,
					onChange: onSelect
				}), /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
					className: SessionSyncAttachmentDialog_module_css_default.optionBody,
					children: [missing ? /* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
						className: SessionSyncAttachmentDialog_module_css_default.missing,
						children: t("imagesOriginalMissing")
					}) : /* @__PURE__ */ (0, react_jsx_runtime.jsx)("img", {
						className: SessionSyncAttachmentDialog_module_css_default.thumbnail,
						src: previewSrc(image.attachmentId, variant),
						alt: `${label}: ${image.name ?? image.attachmentId}`,
						loading: "lazy",
						draggable: false
					}), /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
						className: SessionSyncAttachmentDialog_module_css_default.optionText,
						children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
							className: SessionSyncAttachmentDialog_module_css_default.optionLabel,
							children: label
						}), /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("span", {
							className: SessionSyncAttachmentDialog_module_css_default.meta,
							children: [size, image.width > 0 && image.height > 0 ? ` · ${image.width}×${image.height}` : ""]
						})]
					})]
				})]
			});
		}
		//#endregion
		//#region src/client/api.ts
		/**
		* Route pathnames the host registers. The host package exports the same
		* paths as values (`STATUS_PATH`, `SELECTION_PATH`, …, see its `routes.ts`),
		* but this bundle is built behind the client-purity gate: a value import from
		* another plugin package is a build error, and the module table cannot answer
		* `@linbin-mk/*` requires at runtime. The literals are restated here instead;
		* the wire contract itself still comes from the host's exported types.
		*/
		const STATUS_PATH = "/moss-session-sync/status";
		const SELECTION_PATH = "/moss-session-sync/selection";
		const SESSIONS_PATH = "/moss-session-sync/sessions";
		const SYNC_NOW_PATH = "/moss-session-sync/sync-now";
		const CLEANUP_NOW_PATH = "/moss-session-sync/cleanup-now";
		const SETTINGS_PATH = "/moss-session-sync/settings";
		const LOGS_PATH = "/moss-session-sync/logs";
		const ATTACHMENTS_PENDING_PATH = "/moss-session-sync/attachments/pending";
		function decodeConflictTurn(value) {
			if (typeof value !== "object" || value === null) return void 0;
			const row = value;
			if (typeof row["turn"] !== "number") return void 0;
			return {
				turn: row["turn"],
				...typeof row["startedAt"] === "string" ? { startedAt: row["startedAt"] } : {},
				...typeof row["endedAt"] === "string" ? { endedAt: row["endedAt"] } : {},
				userText: typeof row["userText"] === "string" ? row["userText"] : "",
				assistantText: typeof row["assistantText"] === "string" ? row["assistantText"] : "",
				imageCount: typeof row["imageCount"] === "number" ? row["imageCount"] : 0,
				...typeof row["outcome"] === "string" ? { outcome: row["outcome"] } : {}
			};
		}
		function decodeSessionAction(value) {
			if (typeof value !== "object" || value === null) throw new Error("malformed session action response");
			const row = value;
			if (typeof row["id"] !== "string" || row["action"] !== "remove-sync" && row["action"] !== "delete-session" || typeof row["removed"] !== "boolean" || typeof row["deleted"] !== "boolean" || typeof row["localDeleted"] !== "boolean" || typeof row["localDeletePending"] !== "boolean" || typeof row["pendingRemote"] !== "boolean" || typeof row["tombstoneWritten"] !== "boolean") throw new Error("malformed session action response");
			if (row["localDeferredReason"] !== void 0 && row["localDeferredReason"] !== "session-open" && row["localDeferredReason"] !== "session-running") throw new Error("malformed session action response");
			return {
				id: row["id"],
				action: row["action"],
				removed: row["removed"],
				deleted: row["deleted"],
				localDeleted: row["localDeleted"],
				localDeletePending: row["localDeletePending"],
				pendingRemote: row["pendingRemote"],
				tombstoneWritten: row["tombstoneWritten"],
				...row["localDeferredReason"] === void 0 ? {} : { localDeferredReason: row["localDeferredReason"] }
			};
		}
		function decodeConflictSide(value) {
			const row = typeof value === "object" && value !== null ? value : {};
			const latestTurn = decodeConflictTurn(row["latestTurn"]);
			return {
				events: typeof row["events"] === "number" ? row["events"] : 0,
				...latestTurn !== void 0 ? { latestTurn } : {}
			};
		}
		function decodeConflictView(value) {
			const view = typeof value === "object" && value !== null ? value : {};
			return {
				id: typeof view["id"] === "string" ? view["id"] : "",
				key: typeof view["key"] === "string" ? view["key"] : "",
				title: typeof view["title"] === "string" ? view["title"] : "",
				running: view["running"] === true,
				localFingerprint: typeof view["localFingerprint"] === "string" ? view["localFingerprint"] : "",
				remoteFingerprint: typeof view["remoteFingerprint"] === "string" ? view["remoteFingerprint"] : "",
				local: decodeConflictSide(view["local"]),
				remote: decodeConflictSide(view["remote"])
			};
		}
		function decodeAttachmentsView(value) {
			const view = typeof value === "object" && value !== null ? value : {};
			const sessions = [];
			for (const item of Array.isArray(view["sessions"]) ? view["sessions"] : []) {
				if (typeof item !== "object" || item === null) continue;
				const row = item;
				if (typeof row["sessionId"] !== "string") continue;
				const images = [];
				for (const imageItem of Array.isArray(row["images"]) ? row["images"] : []) {
					if (typeof imageItem !== "object" || imageItem === null) continue;
					const image = imageItem;
					if (typeof image["attachmentId"] !== "string") continue;
					images.push({
						attachmentId: image["attachmentId"],
						...typeof image["name"] === "string" ? { name: image["name"] } : {},
						mediaType: typeof image["mediaType"] === "string" ? image["mediaType"] : "image/*",
						bytes: typeof image["bytes"] === "number" ? image["bytes"] : 0,
						placeholderBytes: typeof image["placeholderBytes"] === "number" ? image["placeholderBytes"] : 0,
						width: typeof image["width"] === "number" ? image["width"] : 0,
						height: typeof image["height"] === "number" ? image["height"] : 0,
						originalAvailable: image["originalAvailable"] === true,
						sessionIds: Array.isArray(image["sessionIds"]) ? image["sessionIds"].filter((id) => typeof id === "string") : []
					});
				}
				sessions.push({
					sessionId: row["sessionId"],
					title: typeof row["title"] === "string" ? row["title"] : "",
					images
				});
			}
			return { sessions };
		}
		/** Fetch one plugin endpoint and decode the JSON body; non-ok answers reject with the host's message. */
		async function requestJson(path, init) {
			const response = await fetch(path, init);
			const text = await response.text();
			let body;
			try {
				body = text.length > 0 ? JSON.parse(text) : void 0;
			} catch {
				throw new Error(`session-sync: malformed response from ${path}`);
			}
			if (!response.ok) {
				const message = typeof body === "object" && body !== null && typeof body["error"] === "string" ? body["error"] : `request failed (${response.status})`;
				throw new Error(message);
			}
			return body;
		}
		/** One route carrying a session id, with the id encoded into the path segment. */
		function sessionPath(id) {
			return `${SESSIONS_PATH}/${encodeURIComponent(id)}`;
		}
		/** Decode the pending list shared by the status view and the selection view. */
		function decodePendingViews(value) {
			if (!Array.isArray(value)) return [];
			const pending = [];
			for (const item of value) {
				if (typeof item !== "object" || item === null) continue;
				const row = item;
				if (typeof row["name"] !== "string") continue;
				pending.push({
					key: typeof row["key"] === "string" ? row["key"] : "",
					name: row["name"],
					sessionIds: Array.isArray(row["sessionIds"]) ? row["sessionIds"].filter((id) => typeof id === "string") : [],
					matches: typeof row["matches"] === "number" ? row["matches"] : 0
				});
			}
			return pending;
		}
		/** Decode the last-run counters with safe fallbacks for every field. */
		function decodeLastRun(value) {
			const lastRun = typeof value === "object" && value !== null ? value : {};
			const count = (field) => typeof lastRun[field] === "number" ? lastRun[field] : 0;
			return {
				imported: count("imported"),
				pushed: count("pushed"),
				tombstones: count("tombstones"),
				localDeleted: count("localDeleted"),
				localDeletePending: count("localDeletePending"),
				deleted: count("deleted"),
				deletedUnselected: count("deletedUnselected"),
				adopted: count("adopted"),
				dropped: count("dropped"),
				conflicts: Array.isArray(lastRun["conflicts"]) ? lastRun["conflicts"].filter((entry) => typeof entry === "string") : []
			};
		}
		/** Decode the per-session state map, dropping anything unrecognised. */
		function decodeSessionStates(value) {
			const out = {};
			if (typeof value === "object" && value !== null) {
				for (const [id, state] of Object.entries(value)) if (state === "synced" || state === "pending" || state === "unclosed" || state === "error" || state === "conflict") out[id] = state;
			}
			return out;
		}
		/** Decode one status view with safe fallbacks for every field. */
		function decodeStatusView(value) {
			const view = typeof value === "object" && value !== null ? value : {};
			const lastCleanupValue = typeof view["lastCleanup"] === "object" && view["lastCleanup"] !== null ? view["lastCleanup"] : void 0;
			return {
				configured: view["configured"] === true,
				repoReady: view["repoReady"] === true,
				running: view["running"] === true,
				sessionStates: decodeSessionStates(view["sessionStates"]),
				selectedIds: Array.isArray(view["selectedIds"]) ? view["selectedIds"].filter((id) => typeof id === "string") : [],
				syncedCount: typeof view["syncedCount"] === "number" ? view["syncedCount"] : 0,
				pending: decodePendingViews(view["pending"]),
				...typeof view["lastSyncAt"] === "string" ? { lastSyncAt: view["lastSyncAt"] } : {},
				...typeof view["lastError"] === "string" ? { lastError: view["lastError"] } : {},
				...typeof view["lastErrorAt"] === "string" ? { lastErrorAt: view["lastErrorAt"] } : {},
				lastRun: decodeLastRun(view["lastRun"]),
				...lastCleanupValue !== void 0 && typeof lastCleanupValue["at"] === "string" ? { lastCleanup: {
					at: lastCleanupValue["at"],
					dropped: typeof lastCleanupValue["dropped"] === "number" ? lastCleanupValue["dropped"] : 0
				} } : {},
				...typeof view["cleanupError"] === "string" ? { cleanupError: view["cleanupError"] } : {},
				...typeof view["cleanupErrorAt"] === "string" ? { cleanupErrorAt: view["cleanupErrorAt"] } : {}
			};
		}
		/** Decode one session row; a row without an id drops out. */
		function decodeSelectionSession(value) {
			if (typeof value !== "object" || value === null) return void 0;
			const row = value;
			const id = row["id"];
			if (typeof id !== "string") return void 0;
			const direction = row["lastSyncDirection"];
			return {
				id,
				title: typeof row["title"] === "string" ? row["title"] : "",
				present: row["present"] === true,
				...typeof row["addedAt"] === "string" ? { addedAt: row["addedAt"] } : {},
				...typeof row["addedBy"] === "string" ? { addedBy: row["addedBy"] } : {},
				...typeof row["lastSyncAt"] === "string" ? { lastSyncAt: row["lastSyncAt"] } : {},
				...typeof row["lastSyncHost"] === "string" ? { lastSyncHost: row["lastSyncHost"] } : {},
				...direction === "push" || direction === "pull" ? { lastSyncDirection: direction } : {},
				...typeof row["lastSyncEvents"] === "number" ? { lastSyncEvents: row["lastSyncEvents"] } : {},
				conflicts: typeof row["conflicts"] === "number" ? row["conflicts"] : 0
			};
		}
		/** Decode the selection tree; malformed group and session rows drop out. */
		function decodeSelectionView(value) {
			const view = typeof value === "object" && value !== null ? value : {};
			const rawGroups = Array.isArray(view["workspaces"]) ? view["workspaces"] : [];
			const workspaces = [];
			for (const item of rawGroups) {
				if (typeof item !== "object" || item === null) continue;
				const group = item;
				const sessions = [];
				for (const entry of Array.isArray(group["sessions"]) ? group["sessions"] : []) {
					const session = decodeSelectionSession(entry);
					if (session !== void 0) sessions.push(session);
				}
				workspaces.push({
					...typeof group["key"] === "string" ? { key: group["key"] } : {},
					name: typeof group["name"] === "string" ? group["name"] : "",
					matched: group["matched"] === true,
					matches: typeof group["matches"] === "number" ? group["matches"] : 0,
					sessions
				});
			}
			return {
				workspaces,
				pending: decodePendingViews(view["pending"]),
				total: typeof view["total"] === "number" ? view["total"] : workspaces.reduce((count, group) => count + group.sessions.length, 0)
			};
		}
		/** Decode one session's records; malformed entries drop out. */
		function decodeRecords(value) {
			const view = typeof value === "object" && value !== null ? value : {};
			const raw = Array.isArray(view["records"]) ? view["records"] : [];
			const records = [];
			for (const item of raw) {
				if (typeof item !== "object" || item === null) continue;
				const record = item;
				const host = record["host"];
				const at = record["at"];
				if (typeof host !== "string" || typeof at !== "string") continue;
				const direction = record["direction"];
				records.push({
					host,
					at,
					direction: direction === "push" || direction === "pull" ? direction : "pull",
					events: typeof record["events"] === "number" ? record["events"] : 0,
					result: record["result"] === "conflict" ? "conflict" : "ok"
				});
			}
			return records;
		}
		/** Decode one settings view; the section itself stays raw for the controller's draft decoder. */
		function decodeSettingsView(value) {
			const view = typeof value === "object" && value !== null ? value : {};
			return {
				writable: view["writable"] === true,
				settings: view["settings"]
			};
		}
		/** Decode one log record with safe fallbacks; malformed entries drop out. */
		function decodeLogEntries(value) {
			const view = typeof value === "object" && value !== null ? value : {};
			const raw = Array.isArray(view["entries"]) ? view["entries"] : [];
			const entries = [];
			for (const item of raw) {
				if (typeof item !== "object" || item === null) continue;
				const record = item;
				if (typeof record["time"] !== "string") continue;
				if (record["kind"] !== "start" && record["kind"] !== "success" && record["kind"] !== "failure") continue;
				entries.push({
					time: record["time"],
					kind: record["kind"],
					...typeof record["durationMs"] === "number" ? { durationMs: record["durationMs"] } : {},
					...typeof record["imported"] === "number" ? { imported: record["imported"] } : {},
					...typeof record["pushed"] === "number" ? { pushed: record["pushed"] } : {},
					...typeof record["tombstones"] === "number" ? { tombstones: record["tombstones"] } : {},
					...typeof record["localDeleted"] === "number" ? { localDeleted: record["localDeleted"] } : {},
					...typeof record["localDeletePending"] === "number" ? { localDeletePending: record["localDeletePending"] } : {},
					...typeof record["deleted"] === "number" ? { deleted: record["deleted"] } : {},
					...Array.isArray(record["conflicts"]) ? { conflicts: record["conflicts"].filter((entry) => typeof entry === "string") } : {},
					...Array.isArray(record["errors"]) ? { errors: record["errors"].filter((entry) => typeof entry === "string") } : {},
					...typeof record["error"] === "string" ? { error: record["error"] } : {}
				});
			}
			return entries;
		}
		/** The production client: same-origin fetch against the plugin's host routes. */
		var FetchSyncApi = class {
			async status() {
				return decodeStatusView(await requestJson(STATUS_PATH));
			}
			async getSelection() {
				return decodeSelectionView(await requestJson(SELECTION_PATH));
			}
			async selectSession(id) {
				return decodeSelectionView(await requestJson(sessionPath(id), { method: "POST" }));
			}
			async closeSession(id) {
				return decodeSelectionView(await requestJson(sessionPath(id), { method: "DELETE" }));
			}
			async removeFromSync(id) {
				return decodeSessionAction(await requestJson(`${sessionPath(id)}/remove-sync`, { method: "POST" }));
			}
			async deleteSession(id) {
				return decodeSessionAction(await requestJson(`${sessionPath(id)}/delete`, { method: "POST" }));
			}
			async getRecords(id) {
				return decodeRecords(await requestJson(`${sessionPath(id)}/records`));
			}
			async syncNow(imageDecisions) {
				return decodeStatusView(await requestJson(SYNC_NOW_PATH, {
					method: "POST",
					...imageDecisions !== void 0 ? {
						headers: { "content-type": "application/json" },
						body: JSON.stringify({ imageDecisions })
					} : {}
				}));
			}
			async conflict(id) {
				return decodeConflictView(await requestJson(`${sessionPath(id)}/conflict`));
			}
			async resolveConflict(id, input) {
				return decodeConflictView(await requestJson(`${sessionPath(id)}/conflict`, {
					method: "POST",
					headers: { "content-type": "application/json" },
					body: JSON.stringify(input)
				}));
			}
			async pendingImages() {
				return decodeAttachmentsView(await requestJson(ATTACHMENTS_PENDING_PATH));
			}
			async cleanupNow() {
				return decodeStatusView(await requestJson(CLEANUP_NOW_PATH, { method: "POST" }));
			}
			async logs(limit = 200) {
				return decodeLogEntries(await requestJson(`${LOGS_PATH}?limit=${encodeURIComponent(String(limit))}`));
			}
			async getSettings() {
				return decodeSettingsView(await requestJson(SETTINGS_PATH));
			}
			async updateSettings(patch) {
				await requestJson(SETTINGS_PATH, {
					method: "POST",
					headers: { "content-type": "application/json" },
					body: JSON.stringify(patch)
				});
			}
		};
		//#endregion
		//#region src/client/locales.ts
		/** Copy dictionaries for the session-sync settings section, row menu, and dialog. */
		/** English strings (the key-set source of truth for this pair). */
		const en = {
			nav: "Session Sync",
			title: "Session Sync",
			intro: "Keep the sessions you choose in sync across machines through one git repository. Add a session from its \"...\" menu in the sidebar; an incoming session lands in the local workspace whose name matches the one it was selected from.",
			enabled: "Enable automatic sync",
			remote: "Git address (SSH)",
			remoteHint: "Credentials come from ~/.ssh; unknown host keys are accepted on first use.",
			branch: "Branch",
			interval: "Sync interval",
			intervalUnit: "{minutes} minutes",
			cleanupTitle: "Git space cleanup",
			cleanupEnabled: "Periodically clean git space",
			cleanupHint: "Git never forgets deleted files: rewrites history to keep only the newest commits and force-pushes, so removed session files stop occupying repository space. Other machines re-sync from the rewritten history automatically.",
			cleanupPeriod: "Cleanup period",
			cleanupPeriodUnit: "{hours} hours",
			cleanupKeep: "Commits to keep",
			cleanupKeepHint: "Keep the newest N commits; the truncated history leaves the repository together with its blobs.",
			cleanupNow: "Clean now",
			cleaning: "Cleaning…",
			lastCleanupAt: "{time} (removed {dropped} commit(s))",
			cleanupFailed: "Cleanup failed: {message}",
			cleanupFailedAt: "Cleanup failed ({time}): {message}",
			cleanupDropped: "Cleaned {count} commit(s)",
			save: "Save",
			saving: "Saving…",
			reset: "Reset",
			unsavedChanges: "Unsaved changes",
			basicTitle: "Sync settings",
			statusTitle: "Sync status",
			statusRepo: "Repository",
			statusLastSync: "Last sync",
			statusLastRun: "Last run",
			statusLastCleanup: "Last cleanup",
			statusConflicts: "Conflicts",
			errorRemoteRequired: "A git address is required while sync is on.",
			errorBranchBlank: "The branch must not be blank.",
			errorIntervalInvalid: "The interval must be a whole number of minutes (1 or more).",
			syncNow: "Sync now",
			syncing: "Syncing…",
			lastSyncAt: "last sync {time}",
			neverSynced: "Never synced yet.",
			imported: "Imported {count} session(s)",
			pushed: "Pushed {count} session(s)",
			tombstones: "Merged {count} deletion marker(s)",
			localDeleted: "Deleted {count} local session(s)",
			localDeletePending: "{count} session(s) waiting to be closed before deletion",
			deleted: "Cleaned {count} deleted session(s) from the repo",
			deletedUnselected: "Retired {count} session artifact(s) the selection dropped",
			adopted: "Adopted {count} session(s) selected by the repo",
			dropped: "Closed sync for {count} session(s) dropped by the repo",
			syncedCount: "In sync set ({count})",
			syncingInline: "Syncing {seconds}s",
			syncFailedInline: "Sync failed {time}",
			footerNormal: "Sync OK · last sync {time} · {count} session(s) in the set",
			footerSyncing: "Syncing, {seconds}s elapsed · {count} session(s) in the set",
			footerDone: "Sync complete · pushed {pushed} / pulled {imported} · last sync {time}",
			footerError: "Sync failed ({time}): {message}",
			workspaceSyncNow: "Sync sessions",
			workspacePauseAuto: "Pause automatic sync",
			workspaceResumeAuto: "Resume automatic sync",
			workspaceActionFailed: "Action failed: {message}",
			scopeHint: "Only the sessions you add from a row's \"...\" menu sync. Automatic sync follows the interval below; turning it off only pauses the timer — Sync now still works.",
			conflicts: "{count} conflict copy kept",
			repoReady: "Repository ready",
			repoMissing: "Repository not initialized — a sync run creates it.",
			notConfigured: "Turn on the switch and set a git address to start syncing.",
			loadFailed: "Loading the sync configuration failed",
			writeFailed: "Saving failed: {message}",
			syncFailed: "Sync failed: {message}",
			syncFailedAt: "Sync failed ({time}): {message}",
			syncLogTitle: "Sync log (kept for 3 days)",
			syncLogEmpty: "No sync records yet.",
			syncLogStart: "Sync started",
			syncLogSuccess: "Success",
			syncLogNoChange: "No changes",
			syncLogDuration: "{seconds}s",
			syncLogFailure: "Failed: {message}",
			readOnly: "The settings document is read-only in this deployment.",
			statusNormal: "Sync OK",
			statusJustSynced: "Synced just now",
			statusForSeconds: "for {seconds}s",
			runSummary: "push {pushed} / pull {imported}",
			statusAbnormal: "Session sync error",
			dotSynced: "Up to date · last sync {time}",
			dotPending: "Turn closed, waiting for the next sync",
			dotUnclosed: "Turn in progress, syncs when it ends",
			dotError: "Last sync failed: {message}",
			dotUnselected: "Not selected for sync",
			dotConflict: "Sync conflict — choose a version",
			dotAwaitingImages: "Images need confirmation before sync",
			resolveConflict: "Resolve conflict",
			resolveImages: "Confirm images",
			conflictTitle: "Resolve sync conflict",
			conflictHint: "Choose one whole version. The other version is removed from this device, the cloud, and the conflict copies.",
			conflictSession: "Session: {title}",
			conflictLocal: "This device",
			conflictCloud: "Cloud",
			conflictTurn: "Latest turn · {time}",
			conflictNoTurn: "No completed turn yet",
			conflictEvents: "{count} events",
			conflictUser: "User",
			conflictAssistant: "Assistant",
			conflictImages: "{count} image(s)",
			conflictEmpty: "(empty)",
			conflictChooseLocal: "Choose this device",
			conflictChooseCloud: "Choose cloud",
			conflictResolving: "Applying…",
			conflictFailed: "Could not resolve: {message}",
			conflictRunning: "This session is running. Wait for the current turn to finish, then resolve the conflict.",
			conflictComposerLocked: "Resolve or close the sync conflict before continuing this session.",
			imagesTitle: "Images before upload",
			imagesHint: "Choose which images to send. A placeholder keeps the session text and a small placeholder image, without uploading the original picture.",
			imagesSessionsLabel: "Sessions waiting for image choices",
			imagesSessions: "{count} session(s) waiting",
			imagesSessionPanel: "Images in {title}",
			imagesSessionPending: "{count} image(s) in this session",
			imagesBatchOriginal: "Original for all",
			imagesBatchPlaceholder: "Placeholder for all",
			imagesBatchClear: "Clear",
			imagesOriginalLabel: "Original",
			imagesPlaceholderLabel: "Placeholder",
			imagesOriginalMissing: "Original not on this device",
			imagesAllChosen: "All {count} image(s) chosen",
			imagesUnconfirmed: "{count} image(s) still need a choice",
			imagesOriginal: "Send original ({size})",
			imagesPlaceholder: "Placeholder only (recommended)",
			imagesConfirm: "Sync with these choices",
			imagesCancel: "Cancel",
			imagesCount: "{count} image(s) to review",
			selectionTitle: "Synced sessions",
			selectionEmptyTitle: "No sessions are selected yet",
			selectionEmptyHint: "Open a session's \"...\" menu in the sidebar and choose Sync session; the whole selection is listed here, grouped by workspace.",
			selectionFailed: "Loading the session selection failed: {message}",
			selectionTotal: "{count} session(s) in {workspaces} workspace(s)",
			expandGroup: "Expand {name}",
			collapseGroup: "Collapse {name}",
			sessionMenuAria: "Sync actions for session \"{name}\"",
			viewRecords: "View sync records",
			timeNow: "now",
			timeMinutes: "{n}min",
			timeHours: "{n}h",
			timeDays: "{n}d",
			timeMonths: "{n}mo",
			timeYears: "{n}y",
			timeAgo: "{t} ago",
			workspaceUnmatched: "No local workspace has this name",
			workspaceAmbiguous: "Several local workspaces share this name — not matched automatically",
			sessionAddedAt: "Added {time}",
			sessionAddedBy: "by {host}",
			sessionLastSync: "Last sync {host} · {time}",
			sessionLastSyncNoHost: "Last sync {time}",
			sessionConflict: "{count} conflict(s)",
			sessionNotPresent: "Not on this machine",
			closeSync: "Close sync",
			removeSync: "Remove from sync",
			deleteSession: "Delete session",
			actionRemoveTitle: "Remove this session from sync?",
			actionRemoveBody: "Chat records on this machine and other devices are kept. This removes the session from the shared sync set and cleans its cloud sync copy; other devices drop it from their sync set at their next successful sync.",
			actionDeleteTitleSynced: "Permanently delete this session on all synced devices?",
			actionDeleteBodySynced: "Chat records, the cloud sync copy, and attachments used only by this session will be deleted; this cannot be undone. Close an open or running session before deleting it. Copies in historical Git commits are not removed automatically — use \"Clean git space\" afterwards.",
			actionDeleteTitleLocal: "Permanently delete this session on this machine?",
			actionDeleteBodyLocal: "Local chat records will be deleted; this cannot be undone. A permanent deletion marker will notify other devices to remove any stale copy of the same session; if sync is unavailable now, the marker is submitted on the next sync.",
			actionConfirm: "Confirm",
			actionCancel: "Cancel",
			actionClose: "Close",
			actionWorking: "Working…",
			actionFailed: "The action failed: {message}",
			actionRemoveDone: "Removed from the sync set. Local chat records remain.",
			actionRemovePending: "The cloud cleanup is still pending and will finish on a later sync.",
			actionDeleteLocalDone: "Local session deleted.",
			actionDeleteLocalPendingOpen: "The session is open on this machine. Its local files will be deleted after you close it.",
			actionDeleteLocalPendingRunning: "The session is running on this machine. Its local files will be deleted after the turn finishes.",
			actionDeleteAlreadyAbsent: "No local session copy remained on this machine.",
			actionDeleteSharedRemoved: "Removed from the shared sync set.",
			actionDeletePendingRemote: "The cross-device deletion marker is saved and will be pushed on the next successful sync.",
			actionTombstoneSaved: "Deletion marker saved permanently.",
			actionResultTitle: "Action completed",
			closingSync: "Closing…",
			closeSyncFailed: "Closing sync failed: {message}",
			sessionActionFailed: "The session action failed: {message}",
			pendingHint: "These sessions are in the shared selection, but this machine has no single workspace with the same name. Create a workspace with that name here — the next cycle imports them automatically. Nothing needs to be bound by hand.",
			menuSync: "Sync session",
			menuSyncing: "In sync set",
			dialogLoading: "Loading…",
			dialogRecordsEmpty: "No sync records for this session yet.",
			dialogRecordsFailed: "Loading the sync records failed: {message}",
			retry: "Retry",
			recordPush: "Push",
			recordPull: "Pull",
			recordEvents: "{count} event(s)",
			recordConflict: "Conflict",
			close: "Close"
		};
		/** Chinese strings. */
		const zh = {
			nav: "会话同步",
			title: "会话同步",
			intro: "通过一个 git 仓库在多台电脑之间同步你选中的会话。在侧栏会话行的「...」菜单中选择要同步的会话；同步到本机的会话会进入同名的工作区。",
			enabled: "开启自动同步",
			remote: "Git 地址（SSH）",
			remoteHint: "凭据来自 ~/.ssh；未知 host key 首次使用时自动接受。",
			branch: "分支",
			interval: "同步间隔",
			intervalUnit: "{minutes} 分钟",
			cleanupTitle: "Git 空间清理",
			cleanupEnabled: "定期清理 git 空间",
			cleanupHint: "git 不会遗忘已删除的文件：定期重写历史只保留最近的提交并强推，已删除的会话文件将不再占用仓库空间。其他电脑会自动按重写后的历史重新同步。",
			cleanupPeriod: "清理周期",
			cleanupPeriodUnit: "{hours} 小时",
			cleanupKeep: "保留提交数量",
			cleanupKeepHint: "保留最近 N 次提交，其余历史连同 blob 一起退出仓库。",
			cleanupNow: "立即清理",
			cleaning: "清理中…",
			lastCleanupAt: "{time}（移除 {dropped} 次提交）",
			cleanupFailed: "清理失败：{message}",
			cleanupFailedAt: "清理失败（{time}）：{message}",
			cleanupDropped: "清理 {count} 次提交",
			save: "保存",
			saving: "保存中…",
			reset: "撤销修改",
			unsavedChanges: "有未保存的修改",
			basicTitle: "同步设置",
			statusTitle: "同步状态",
			statusRepo: "仓库",
			statusLastSync: "上次同步",
			statusLastRun: "本次结果",
			statusLastCleanup: "上次清理",
			statusConflicts: "冲突",
			errorRemoteRequired: "开启同步时必须填写 git 地址。",
			errorBranchBlank: "分支不能为空。",
			errorIntervalInvalid: "同步间隔必须是 ≥1 的整数分钟。",
			syncNow: "立即同步",
			syncing: "同步中…",
			lastSyncAt: "上次同步 {time}",
			neverSynced: "还没有同步过。",
			imported: "导入 {count} 个会话",
			pushed: "推送 {count} 个会话",
			tombstones: "合并 {count} 条删除标记",
			localDeleted: "已删除本机 {count} 个会话",
			localDeletePending: "{count} 个会话待关闭后删除",
			deleted: "已清理仓库中 {count} 个已删除会话",
			deletedUnselected: "按仓库选择移除 {count} 个会话产物",
			adopted: "采纳仓库选择的 {count} 个会话",
			dropped: "取消 {count} 个被仓库移除的会话",
			syncedCount: "已纳入同步({count})",
			syncingInline: "同步中 {seconds}s",
			syncFailedInline: "同步失败 {time}",
			footerNormal: "同步正常 · 上次同步 {time} · 已纳入 {count} 个会话",
			footerSyncing: "正在同步，已进行 {seconds} 秒 · 已纳入 {count} 个会话",
			footerDone: "同步完成 · 推送 {pushed} / 拉取 {imported} · 上次同步 {time}",
			footerError: "同步失败（{time}）：{message}",
			workspaceSyncNow: "同步会话",
			workspacePauseAuto: "暂停自动同步",
			workspaceResumeAuto: "恢复自动同步",
			workspaceActionFailed: "操作失败：{message}",
			scopeHint: "只有在会话行「...」菜单里选中的会话会同步：开启后按下方间隔自动同步；关闭只暂停自动同步，「立即同步」不受影响。",
			conflicts: "保留 {count} 份冲突副本",
			repoReady: "仓库已就绪",
			repoMissing: "仓库尚未初始化 —— 执行一次同步即会创建。",
			notConfigured: "打开开关并填写 git 地址后即可开始同步。",
			loadFailed: "加载同步配置失败",
			writeFailed: "保存失败：{message}",
			syncFailed: "同步失败：{message}",
			syncFailedAt: "同步失败（{time}）：{message}",
			syncLogTitle: "同步日志（保留 3 天）",
			syncLogEmpty: "还没有同步记录。",
			syncLogStart: "同步开始",
			syncLogSuccess: "成功",
			syncLogNoChange: "无变更",
			syncLogDuration: "用时 {seconds} 秒",
			syncLogFailure: "失败：{message}",
			readOnly: "当前部署的设置文档为只读。",
			statusNormal: "同步正常",
			statusJustSynced: "同步完成",
			statusForSeconds: "已 {seconds} 秒",
			runSummary: "推 {pushed} / 拉 {imported}",
			statusAbnormal: "会话同步异常",
			dotSynced: "已同步到最新 · 上次同步 {time}",
			dotPending: "回合已结束，等待下次同步",
			dotUnclosed: "当前回合进行中，结束后自动同步",
			dotError: "上次同步失败：{message}",
			dotUnselected: "未纳入同步",
			dotConflict: "同步冲突——请选择保留的版本",
			dotAwaitingImages: "有待确认的图片，暂未同步",
			resolveConflict: "解决冲突",
			resolveImages: "确认图片传输方式",
			conflictTitle: "解决同步冲突",
			conflictHint: "请选择一个完整版本。另一个版本会从本机、云端和冲突副本中删除。",
			conflictSession: "会话：{title}",
			conflictLocal: "本机",
			conflictCloud: "云端",
			conflictTurn: "最近回合 · {time}",
			conflictNoTurn: "还没有已完成的回合",
			conflictEvents: "{count} 个事件",
			conflictUser: "用户",
			conflictAssistant: "助手",
			conflictImages: "{count} 张图片",
			conflictEmpty: "（空）",
			conflictChooseLocal: "选择本机",
			conflictChooseCloud: "选择云端",
			conflictResolving: "正在应用…",
			conflictFailed: "解决失败：{message}",
			conflictRunning: "该会话正在运行，请等待当前回合结束后再解决同步冲突。",
			conflictComposerLocked: "请先解决或关闭同步冲突，再继续这个会话。",
			imagesTitle: "上传前的图片确认",
			imagesHint: "请选择要同步的图片。占位图保留会话文字和一张很小的占位图，不上传原始图片。",
			imagesSessionsLabel: "待确认图片的会话",
			imagesSessions: "{count} 个会话待确认",
			imagesSessionPanel: "「{title}」的图片",
			imagesSessionPending: "该会话有 {count} 张图片待确认",
			imagesBatchOriginal: "全选原图",
			imagesBatchPlaceholder: "全选占位图",
			imagesBatchClear: "清空",
			imagesOriginalLabel: "原图",
			imagesPlaceholderLabel: "占位图",
			imagesOriginalMissing: "原图不在本机，只能使用占位图",
			imagesAllChosen: "已确认全部 {count} 张图片",
			imagesUnconfirmed: "还有 {count} 张图片未确认",
			imagesOriginal: "发送原图（{size}）",
			imagesPlaceholder: "仅占位图（推荐）",
			imagesConfirm: "按所选方式同步",
			imagesCancel: "取消",
			imagesCount: "待确认 {count} 张图片",
			selectionTitle: "同步会话集合",
			selectionEmptyTitle: "还没有选中任何会话",
			selectionEmptyHint: "在侧栏会话行的「...」菜单里点「同步会话」即可加入；加入后这里按工作区分组列出整份集合。",
			selectionFailed: "加载同步会话集合失败：{message}",
			selectionTotal: "共 {count} 个会话 · {workspaces} 个工作区",
			expandGroup: "展开 {name}",
			collapseGroup: "折叠 {name}",
			sessionMenuAria: "会话「{name}」的同步操作",
			viewRecords: "查看同步记录",
			timeNow: "刚刚",
			timeMinutes: "{n}分钟",
			timeHours: "{n}小时",
			timeDays: "{n}天",
			timeMonths: "{n}个月",
			timeYears: "{n}年",
			timeAgo: "{t}前",
			workspaceUnmatched: "没有同名工作区",
			workspaceAmbiguous: "多个同名工作区，无法自动匹配",
			sessionAddedAt: "加入时间 {time}",
			sessionAddedBy: "加入机器 {host}",
			sessionLastSync: "最近同步 {host} · {time}",
			sessionLastSyncNoHost: "最近同步 {time}",
			sessionConflict: "{count} 次冲突",
			sessionNotPresent: "未同步到本机",
			closeSync: "关闭同步",
			removeSync: "移除同步",
			deleteSession: "删除会话",
			actionRemoveTitle: "从同步集合移除这个会话？",
			actionRemoveBody: "本机和其他设备上的聊天记录都会保留。此操作会从共享同步集合移除该会话并清理云端同步副本；其他设备在下次同步成功后也会将它移出同步集合。",
			actionDeleteTitleSynced: "在所有同步设备上永久删除这个会话？",
			actionDeleteBodySynced: "聊天记录、云端同步副本和被该会话独占的附件将被删除，无法恢复。运行中或打开的会话请先关闭再删除。历史 Git 提交中的副本不会自动清除，可在删除后使用“清理 Git 空间”。",
			actionDeleteTitleLocal: "永久删除本机上的这个会话？",
			actionDeleteBodyLocal: "本地聊天记录会被删除，无法恢复。本次删除会保留一个永久删除标记，以通知其他设备删除可能仍存在的同一会话副本；如果当前同步不可用，标记会在下次同步时提交。",
			actionConfirm: "确认",
			actionCancel: "取消",
			actionClose: "关闭",
			actionWorking: "处理中…",
			actionFailed: "操作失败：{message}",
			actionRemoveDone: "已从同步集合移除，本机聊天记录保留。",
			actionRemovePending: "云端清理仍在等待中，将在后续同步时完成。",
			actionDeleteLocalDone: "本机会话已删除。",
			actionDeleteLocalPendingOpen: "会话正在本机打开，关闭后会自动删除其本地文件。",
			actionDeleteLocalPendingRunning: "会话正在本机运行，本轮结束后会自动删除其本地文件。",
			actionDeleteAlreadyAbsent: "本机已经没有这个会话的副本。",
			actionDeleteSharedRemoved: "已从共享同步集合移除。",
			actionDeletePendingRemote: "跨设备删除标记已保存，将在下次同步成功后推送。",
			actionTombstoneSaved: "删除标记已永久保存。",
			actionResultTitle: "操作完成",
			closingSync: "正在关闭…",
			closeSyncFailed: "关闭同步失败：{message}",
			sessionActionFailed: "会话操作失败：{message}",
			pendingHint: "这些会话已在同步集合里，但本机没有唯一同名的工作区。在本机创建一个同名工作区后，下一个同步周期会自动导入它们，不需要任何手动绑定。",
			menuSync: "同步会话",
			menuSyncing: "已纳入同步",
			dialogLoading: "加载中…",
			dialogRecordsEmpty: "这个会话还没有同步记录。",
			dialogRecordsFailed: "加载同步记录失败：{message}",
			retry: "重试",
			recordPush: "推送",
			recordPull: "拉取",
			recordEvents: "{count} 个事件",
			recordConflict: "冲突",
			close: "关闭"
		};
		//#endregion
		//#region src/client/index.ts
		/** Dictionary namespace owned by this plugin. */
		const NS = "settings.sync";
		/**
		* Required services (cordis fiber inject). The target slots are declared by
		* ui-settings, ui-sidebar, ui-workspace, and ui-layout's applies, whose
		* activation order relative to this one is NOT constrained; registration
		* depends on those slots through `slots.inject()`. `configForms` owns the
		* `session-sync` entry's section reads and writes.
		*/
		const inject = [
			"slots",
			"locale",
			"remote",
			"configForms"
		];
		/**
		* Refetch the page snapshot only after its first load: an unopened Sync page
		* must not fetch on background invalidations.
		* @param controller - the page controller.
		*/
		function refreshIfLoaded(controller) {
			if (controller.store.getSnapshot().status === "idle") return;
			controller.load();
		}
		/**
		* Register the Sync section, the session-row menu entry, and the records
		* dialog once their slot declarations are on the ledger, keep the page and
		* the selection fresh on pushed invalidation, and raise the dialog request
		* the menu entry hands to the overlay.
		* @param ctx - client root context.
		*/
		function apply(ctx) {
			ctx.effect(() => ctx.locale.register(NS, {
				zh,
				en
			}), "session-sync: copy dictionaries");
			const form = ctx.configForms.get(SESSION_SYNC_SETTINGS_NAMESPACE);
			const controller = new SyncSectionController(new FetchSyncApi(), form);
			const snapshotSource = controller.store;
			const menuSource = controller.menu;
			const recordsRequest = createSnapshotStore(null);
			const conflictRequest = createSnapshotStore(null);
			const actionRequest = createSnapshotStore(null);
			const t = ctx.locale.bind(NS);
			const composerHolds = /* @__PURE__ */ new Set();
			const holdComposer = (sessionId) => {
				try {
					const blocks = ctx.get("conversation")?.blocks;
					if (blocks === void 0) return () => {};
					if (blocks.storeFor(sessionId).getSnapshot() !== void 0) return () => {};
					const block = { reason: t("conflictComposerLocked") };
					blocks.set(sessionId, block);
					let released = false;
					const release = () => {
						if (released) return;
						released = true;
						composerHolds.delete(release);
						try {
							if (blocks.storeFor(sessionId).getSnapshot() === block) blocks.set(sessionId, void 0);
						} catch {}
					};
					composerHolds.add(release);
					return release;
				} catch {
					return () => {};
				}
			};
			const injected = () => ({
				controller,
				t,
				hooks: { snapshot: snapshotSource },
				requestRecords: (sessionId, displayTitle) => {
					recordsRequest.set({
						sessionId,
						displayTitle
					});
				},
				requestAction: (sessionId, displayTitle, action, synced) => {
					actionRequest.set({
						sessionId,
						displayTitle,
						action,
						synced
					});
				}
			});
			const footerInjected = () => ({
				controller,
				t,
				hooks: { snapshot: snapshotSource }
			});
			const dotInjected = () => ({
				controller,
				t,
				hooks: { snapshot: snapshotSource },
				requestConflict: (sessionId, displayTitle) => {
					conflictRequest.set({
						sessionId,
						displayTitle
					});
				},
				requestImages: () => {
					controller.openImages();
				}
			});
			const menuInjected = () => ({
				hooks: { menu: menuSource },
				selectSession: (sessionId) => {
					controller.selectSession(sessionId);
				},
				requestRecords: (sessionId, displayTitle) => {
					recordsRequest.set({
						sessionId,
						displayTitle
					});
				},
				requestAction: (sessionId, displayTitle, action, synced) => {
					actionRequest.set({
						sessionId,
						displayTitle,
						action,
						synced
					});
				},
				t
			});
			const dialogInjected = () => ({
				controller,
				hooks: { request: recordsRequest },
				settleRequest: () => {
					recordsRequest.set(null);
				},
				t
			});
			const conflictInjected = () => ({
				controller,
				hooks: { request: conflictRequest },
				settleRequest: () => {
					conflictRequest.set(null);
				},
				holdComposer,
				t
			});
			const attachmentInjected = () => ({
				controller,
				t,
				hooks: { snapshot: snapshotSource }
			});
			const actionInjected = () => ({
				controller,
				hooks: { request: actionRequest },
				settleRequest: () => {
					actionRequest.set(null);
				},
				t
			});
			controller.refreshStatus();
			controller.refreshSelection();
			ctx.effect(() => {
				const disposers = [
					form.subscribe(() => {
						controller.adoptSettings();
					}),
					ctx.remote.$on("settings/document-updated", (ns) => {
						if (ns !== "moss-session-sync") return;
						refreshIfLoaded(controller);
						controller.refreshStatus();
						controller.refreshSelection();
					}),
					ctx.on("connection/reset", () => {
						refreshIfLoaded(controller);
						controller.refreshStatus();
						controller.refreshSelection();
					})
				];
				return () => {
					for (const dispose of disposers) dispose();
				};
			}, "session-sync: pushed invalidations");
			ctx.effect(() => () => {
				for (const release of [...composerHolds]) release();
			}, "session-sync: composer blocks");
			ctx.slots.inject("settings.section", () => ctx.slots.register({
				name: "settings.section",
				id: "sync",
				order: 30,
				label: () => t("nav"),
				inject: injected
			}, SyncSection));
			ctx.slots.inject("sidebar.footer.action", () => ctx.slots.register({
				name: "sidebar.footer.action",
				id: "moss-session-sync-status",
				order: 0,
				inject: footerInjected
			}, SyncStatusFooter));
			ctx.slots.inject("sidebar.session.row.leading", () => ctx.slots.register({
				name: "sidebar.session.row.leading",
				id: "moss-session-sync.state",
				order: 10,
				inject: dotInjected
			}, SessionSyncDot));
			ctx.slots.inject("sidebar.workspaces.session.menu.item", () => ctx.slots.register({
				name: "sidebar.workspaces.session.menu.item",
				id: "moss-session-sync.toggle",
				order: 500,
				inject: menuInjected
			}, SessionSyncMenuItem));
			ctx.slots.inject("shell.overlay", () => ctx.slots.register({
				name: "shell.overlay",
				id: "moss-session-sync.dialog",
				order: 0,
				inject: dialogInjected
			}, SessionSyncDialog));
			ctx.slots.inject("shell.overlay", () => ctx.slots.register({
				name: "shell.overlay",
				id: "moss-session-sync.conflict-dialog",
				order: 1,
				inject: conflictInjected
			}, SessionSyncConflictDialog));
			ctx.slots.inject("shell.overlay", () => ctx.slots.register({
				name: "shell.overlay",
				id: "moss-session-sync.attachment-dialog",
				order: 2,
				inject: attachmentInjected
			}, SessionSyncAttachmentDialog));
			ctx.slots.inject("shell.overlay", () => ctx.slots.register({
				name: "shell.overlay",
				id: "moss-session-sync.action-dialog",
				order: 3,
				inject: actionInjected
			}, SessionSyncActionDialog));
		}
		//#endregion
		exports.apply = apply;
		exports.inject = inject;
		exports.refreshIfLoaded = refreshIfLoaded;
		return module.exports;
	}
});

//# sourceMappingURL=client.js.map