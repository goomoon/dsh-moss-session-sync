English | [简体中文](https://github.com/goomoon/dsh-moss-session-sync/blob/main/README.md)

<p align="center">
  <img src="https://raw.githubusercontent.com/goomoon/dsh-moss-session-sync/main/packages/session-sync/icon.png" width="72" alt="dsh-session-sync icon">
</p>

# dsh-moss-session-sync

> **This repository is a self-maintained fork of [linbin-mk/dsh-session-sync](https://github.com/linbin-mk/dsh-session-sync), published as `dsh-moss-session-sync`.** Thanks to the original author.
>
> The package name, Loader entry id, local state directory (`~/.dsh/moss-session-sync/`), HTTP routes (`/moss-session-sync/*`) and slot ids are all independent, so this fork can coexist with upstream or be swapped back at any time.
> The **artifact format marker in the git repo stays `dsh-session-sync`**, so repos written by either side remain readable by both.

[![npm version](https://img.shields.io/npm/v/dsh-moss-session-sync)](https://www.npmjs.com/package/dsh-moss-session-sync)
[![publish workflow](https://github.com/goomoon/dsh-moss-session-sync/actions/workflows/publish.yml/badge.svg)](https://github.com/goomoon/dsh-moss-session-sync/actions/workflows/publish.yml)
[![license](https://img.shields.io/npm/l/dsh-moss-session-sync)](LICENSE)
[![node](https://img.shields.io/node/v/dsh-moss-session-sync)](package.json)

A third-party session-sync plugin for [DeepSeek Harness](https://github.com/deepseek-ai/deepseek-harness) (DSH): it syncs **the sessions you picked by hand** across machines through one git repository, and ships its own web UI.

<p align="center">
  <img src="https://raw.githubusercontent.com/goomoon/dsh-moss-session-sync/main/docs/images/settings-sync-top.png" width="820" alt="The Session Sync settings page: master switch, Git remote, branch, interval, and the synced sessions">
</p>

*Settings → Session Sync: the master switch, the SSH remote, and the synced set all live here. The entry point for picking sessions is the sidebar session row's `...` menu.*

```
┌───────────── machine A ─────────────┐      ┌───────────── machine B ─────────────┐
│ DSH host ── session-sync plugin ────┼─git──┼─── session-sync plugin ── DSH host ──│
│   └─ /moss-session-sync/* (own HTTP API) │      │   └─ /moss-session-sync/* (own HTTP API) │
│ browser UI ── fetch (same origin)   │      │ browser UI ── fetch (same origin)    │
└─────────────────────────────────────┘      └─────────────────────────────────────┘
```

## What it does

- **Pick up where you left off on another machine.** A session you picked on machine A shows up in machine B's same-named workspace through the git repository, history, title, and subagent grouping included.
- **Sync only what you pick.** No pinning, no project mapping, no syncing the whole profile: whether a session crosses machines is decided solely by "Sync session / Session syncing" in the session row's `...` menu.
- **Paths never travel.** The repository records only a workspace's stable key and display name; import resolves that name to the local path, and a machine path is never written into the repository.
- **Nothing is silently lost.** On a conflict the sidebar session row shows a conflict icon; clicking it opens the resolution dialog directly. The dialog compares the latest complete turn on this machine and in the cloud, and choosing one side adopts that whole version. Logs with an open turn never leave the machine. **Remove sync** keeps the local session, **archive** affects this machine only, and only an explicit **delete session** removes chat records.

## Three steps

1. **Pick the session on machine A.** Sidebar session row `...` → "Sync session"; the plugin runs one cycle right away and pushes the session to the git repository.
2. **Let it land on machine B.** Machine B matches the workspace by **name** and imports on its next cycle. With no same-named workspace, the session waits in the settings page's "No matching workspace" group — create one with that exact title locally and it lands on the next cycle.
3. **Watch it whenever you like.** The "Sync status" card shows the last cycle and its result; session row `...` → "Session syncing" shows which machine pushed or pulled it and when, and lets you remove the sync right there; any local session can be deleted from the session row menu.

> Prerequisites: both machines install this plugin and point at the same git repository. Automatic sync can be enabled in the settings page; as long as a git remote is filled in, you can also trigger a manual sync at any time from the refresh icon in the workspace title row.

## Screenshots

### Session-row menu: you decide which session syncs

![The sidebar session row's "..." menu](https://raw.githubusercontent.com/goomoon/dsh-moss-session-sync/main/docs/images/session-row-menu.png)

*An unsynced session reads "Sync session"; a synced one reads "Session syncing". Either opens the sync records, where you can remove the sync right there.*

### Settings: waiting for a matching workspace, git cleanup, and sync status

![The lower half of the settings page](https://raw.githubusercontent.com/goomoon/dsh-moss-session-sync/main/docs/images/settings-sync-bottom.png)

*The set groups by workspace; sessions the repository holds while this machine has no same-named workspace stay as a warned group that states the remedy.*

### Dark mode

![The Session Sync settings page in dark mode](https://raw.githubusercontent.com/goomoon/dsh-moss-session-sync/main/docs/images/settings-dark-collapsed.png)

## How it works

### Only the sessions you pick

- **One click starts the sync.** Pick "Sync session" from the sidebar session row's `...` menu and that session joins the **cross-machine shared sync set**; open the menu again and it reads "Session syncing" — click that to pop the sync log (which machine, when, push or pull, how many events), and the dialog can remove the sync right there. No pinning first, and no "project mappings" configuration of any kind.
- **The set is one global source of truth.** `sync.json` at the repository root is a whole-set snapshot (not a union), and every machine mirrors it into its own selection; closing the sync on any machine propagates to all of them. To keep "who changed what" from fighting itself, each machine keeps an anchor (`state.json`) under the harness home: when its own selection changed it publishes, and when it did not it adopts the repository's.
- **A machine that never synced only adopts, never deletes.** A machine that has not yet run a cycle (no anchor) does not read the repository's selection as "close the sync", so it cannot wipe repo artifacts by mistake. The same guard covers every later cycle that cannot publish: the anchor records only the selection that actually landed, and only after the push succeeded, so a selection this machine never held is never read as "you closed it", and a publication the remote did not accept is retried instead of being read as a removal.

### How a session lands on another machine

- **Sessions follow you, machine paths do not.** Every session exports to `workspaces/<key>/session-<id>.jsonl`; the first line is the plugin's own versioned file header, recording the workspace's stable key instead of a local path. On import the workspace **name** resolves to this machine's path, and the plugin never copies the harness JSONL backend's private files, compression, or row encoding.
- **Placement is by name.** Each `workspaces/<key>/manifest.json` records that workspace's **display name**: the workspace on another machine whose title is exactly that name is the destination. Only **exactly one match** imports automatically; with no match (including when either side was renamed — renames are not adapted to), or when this machine has several workspaces with that same name (the harness allows different paths to share a title), those sessions stay in **waiting for a match** until you create a same-named workspace locally, and the next cycle places them automatically. **There is no binding UI and no local mapping is written.**
- **No landing, no import.** In the harness a session can only attach to the workspace whose path equals the `cwd` in that session's header, and a cwd cannot be changed once created — there is no cross-workspace re-attach API either. So the plugin completes the match **before** importing and writes this machine's workspace path as the cwd; when nothing matches, the session stays in the repository as-is and waits — it never guesses a location and shoves it in first.

### Data is never lost

- **Conflict policy: prefix merge plus one-click whole-version choice.** Session logs are append-only event streams: when one log is a strict prefix of the other, the longer wins. On a true divergence nothing is silently dropped: a conflict icon appears on the session row and clicking it opens the resolution dialog directly. The dialog shows each side's latest complete turn (time, user content, assistant reply, image count) and asks you to keep either the local or the cloud version as a whole. The choice is written to both this device and the cloud, the session's conflict copies are cleaned up, and the result is pushed. A differing `session/end-seed` timestamp alone no longer counts as a conflict. **If the session is running, clicking the conflict only explains that it must wait until the current turn ends.** When the session is idle, opening the conflict dialog temporarily disables its input box and send button (typing is blocked) and restores them after the dialog closes or the conflict is resolved. Choosing the cloud version to replace this device's log still requires closing that session page first.
- **Mid-turn logs never cross the wire.** A log that does not end with `turn/end` is either running live on its owning machine right now or crashed and awaiting the harness's interrupted-turn repair. Exporting it would publish a truncated snapshot: once imported, the harness patches in its synthetic repair tail, and that copy forks permanently from the real continuation back home. Exports therefore skip logs with an open turn (the closed log ships on a later cycle), and imports skip artifacts with an open turn.
- **Remove sync keeps local records.** A session in the sync set can be removed from sync: it leaves this machine's and the shared sync set, the current cloud copy, sync records, conflict copies, and attachments used only by it are cleaned up, but local chat records are kept, and the session can be added back to sync manually later.
- **Delete session is a standard action.** Any local session can be deleted: its local chat records are removed with a permanent deletion marker, and that marker propagates to other devices so they delete their copy of the same session; a synced session is also removed from the shared set. Open or running sessions are refused with a close-first notice, and other devices defer the deletion automatically and retry. Deletion markers are kept indefinitely, so the same session cannot be imported again. Only the current cloud copy is cleaned up; copies in historical Git commits are released with "Clean git space".
- **Archiving is local only.** Archiving or unarchiving in DeepSeek Harness only changes this machine's session list; it does not change the sync set, notify other devices, or delete the cloud copy.

### The repository and git space

- **The repository is only a transport medium.** Every cycle runs fetch → hard reset → import → export → commit → push, so git merge conflicts cannot arise. Remote-touching commands (`ls-remote`, `fetch`, `push`) retry with exponential backoff (3 attempts by default), so one transient SSH corruption no longer blanks a whole cycle.
- **Remove sync and delete session clean only the current HEAD.** Both clean the session's current repository artifact and exclusive data, but never rewrite Git history automatically. Legacy `workspaces/<key>/archived.json` files are ignored by new versions and never trigger artifact deletion.
- **Periodic git-space cleanup.** Git never forgets deleted files: removing a sync or deleting a session only changes HEAD, while every historical version stays in the object store forever. The cleanup rewrites the shared history down to the newest N commits (default 200) on a period (in hours) and force-pushes (`--force-with-lease`); the truncated commits leave the repository together with their blobs. The kept commits replay so the newest tree is preserved exactly — every current file is still there — and other machines re-sync from the rewritten history on their next cycle.

### What using it feels like

- **Imports pre-warm the projection cache.** The sync import writes persistence directly, bypassing the live session store, so the harness projection cache never folds it on its own; the plugin runs one cold-read warm-up per import (fail-soft), and list-row metadata such as the title and the subagent grouping is visible immediately — no need to open the session first.
- **The first chat after a machine switch gets one notice.** Whenever an import brings a session new events from another machine, the plugin arms a one-shot mark for it (persisted under the harness home, so a restart keeps it). On that session's first user message — detected through the harness's `agent/pre-step` seam — a plugin `notice` message folds into the context right after the user message, telling the model that this session's history was synced from another machine, that historical paths may not match the current machine, and that the current working directory is authoritative from here on. The mark is consumed on injection. Subagent sessions are excluded.
- **Sync logs keep a 3-day window.** Every cycle appends start/success/failure records (counters, conflict copies, errors, duration) to `session-sync/logs/sync-YYYY-MM-DD.jsonl` under the harness home, and reads and writes prune log files outside the 3-day window; the settings page shows the recent records in a collapsible panel. In addition, **each session** has its own sync records (`workspaces/<key>/session-<id>.records.json`, newest 20) — the source of the "machine + time" in the session-row dialog — and they travel with the repository, so you can see when another machine pulled it.
- **A localized name and icon in the plugin inventory.** `icon.png` (two speech bubbles with counter-arrows) and `locale/en.json` / `locale/zh.json` (each carrying `meta.title` / `meta.description`) ship through the `./icon` and `./locale/*.json` exports, so the harness Plugin Manager, bundle details, and Settings plugin inventory show the "Session Sync / 会话同步" title, description, and icon **without activating the plugin**.
- **Web surface included.** The settings page is four cards: **Sync settings** (automatic-sync switch, SSH remote, branch beside the cadence), **Synced sessions**, **Git space cleanup**, and **Sync status** (Sync now and the cycle log). Every action lives with its own subject: Clean now in the cleanup card's header, Sync now in the status card's header. **Two persistent icon buttons sit at the right end of each workspace title row**: a refresh icon for "Sync now" and a pause/play icon for "Pause automatic sync" / "Resume automatic sync". They never collapse and need no trip to the settings page; they step aside while the sidebar search box is expanded. The settings-page automatic-sync switch only controls scheduled syncing: with it off, the remote still allows manual sync, and pausing automatic sync does not erase the git remote — press Resume to turn it back on. The collection tree uses the sidebar session tree's own anatomy — workspace rows (folder glyph, yielding to the expand arrow on hover, foldable) and 32px session rows (status marks: a conflict icon, grey for not-held; a trailing relative last-sync time that the row's "..." menu replaces on hover — View sync records / Remove sync / Delete session). Sessions the repository holds while this machine has no same-named workspace stay inside the tree as **a warned group** instead of a separate list: its header names the situation and its waiting count, and one line under it states the remedy. The configuration area is still **draft-and-save**: a save bar rises from the bottom while the draft differs, edits are written only when you press Save, Reset drops them, validation (required, non-blank branch) is named beside the field, and a refused write reports in that same bar. Plus the sidebar sync status dot, the conflict dialog, the attachment-confirmation dialog, the remove-sync/delete-session confirmation dialog, the session-row menu item, and the sync-log dialog.
- **Image attachments are confirmed before sync.** A session that carries images without a recorded transfer choice is not pushed yet; its sidebar row shows an orange "Images need confirmation" state. Clicking that state or Sync now opens the confirmation dialog. The left side lists the sessions that need a decision; on the right each image is one row showing a real thumbnail, byte size and dimensions for the original and the placeholder side by side. Each image has a radio choice: "Send original" or "Placeholder only". The toolbar can choose all originals, all placeholders or clear the current session, and choices survive switching between sessions. The bottom "Sync with selections" stays disabled until every image has a choice; nothing is pushed for that session without a choice and nothing is silently defaulted. The placeholder (a small PNG recording the original dimensions and hash) is stored in the repo. The original stays on this device; other machines receive the placeholder. Automatic/scheduled sync has no dialog: sessions waiting for an image decision are skipped and marked "Images need confirmation", while other sessions sync normally. The same original shared by several sessions is confirmed once; an original already present in the repo is not asked about again.

## Why this plugin needs no harness core patches

The harness RPC table (`apiproxy`) is a static, compiler-locked registry — a third-party package cannot add `sessionSync.*` methods to it. This plugin instead registers its own same-origin HTTP API on the harness's **open `webServer` route seam**:

| Route | Method | Purpose |
|---|---|---|
| `/moss-session-sync/status` | GET | Read-only sync status view |
| `/moss-session-sync/selection` | GET | Session-set tree (workspace → session) + waiting-for-a-match |
| `/moss-session-sync/sessions/<id>` | POST | Add the session to the sync set |
| `/moss-session-sync/sessions/<id>` | DELETE | Close the sync for that session (legacy endpoint; use remove-sync below) |
| `/moss-session-sync/sessions/<id>/remove-sync` | POST | Remove a selected session from sync, keeping local records and cleaning the current repo copy |
| `/moss-session-sync/sessions/<id>/delete` | POST | Delete any local session; synced sessions get a permanent tombstone that propagates to other devices |
| `/moss-session-sync/sessions/<id>/records` | GET | That session's sync records (machine + time, newest first) |
| `/moss-session-sync/sessions/<id>/conflict` | GET | Conflict detail for the session: each side's latest complete turn and whole-version fingerprint |
| `/moss-session-sync/sessions/<id>/conflict` | POST | Resolve the session conflict; `choice` is `local` or `cloud` and both fingerprints are required |
| `/moss-session-sync/attachments/pending` | GET | Images awaiting confirmation before a manual sync |
| `/moss-session-sync/attachments/preview/<id>?variant=original\|placeholder` | GET | Original or placeholder preview for a pending image (only images from the latest pending list are readable) |
| `/moss-session-sync/sync-now` | POST | Run one sync cycle, answer the fresh state |
| `/moss-session-sync/cleanup-now` | POST | Run one git-space cleanup, answer the fresh state |
| `/moss-session-sync/settings` | GET | Settings view (`writable` + section) |
| `/moss-session-sync/settings` | POST | Merge a patch into the settings section (host validates) |
| `/moss-session-sync/logs` | GET | Recent sync logs (within the window, newest first, `?limit=` up to 500) |

The browser half calls these routes with plain `fetch`. Write routes refuse cross-origin requests (the `Origin` header must name this server's own host) and malformed bodies. The settings section reads and writes through the harness's shared config form (`ctx.configForms`, addressed by the profile entry id `session-sync`); the plugin's own settings routes keep two jobs: `GET` displays the configuration with the route's own `writable` posture while the shared form has no live Host document (loading, unavailable, or disposed), and `POST` is the only write path that carries the host's refusal reason.

The UI itself also rides entirely on the harness's open slots — nothing needs a core patch:

| Slot | id | Content |
|---|---|---|
| `settings.section` | `sync` | Sync settings page (four cards, pinned save bar, collection tree) |
| `sidebar.footer.action` | `session-sync-status` | Sidebar status dot |
| `sidebar.workspaces.session.menu.item` | `session-sync.toggle` | Session row `...` menu item (order 500) |
| `shell.overlay` | `moss-session-sync.dialog` | Sync-log dialog |
| `shell.overlay` | `moss-session-sync.conflict-dialog` | Conflict dialog (local/cloud comparison and whole-version choice) |
| `shell.overlay` | `moss-session-sync.attachment-dialog` | Image attachment confirmation dialog (original/placeholder) |

## Repository layout

```
packages/session-sync/  dsh-moss-session-sync (host half + browser half, one package)
```

The host package holds the sync engine (`engine.ts`, `format.ts`, `git.ts`, `settings.ts`, `attachments.ts`, `conflict.ts`), the selection-tree projection (`selection.ts`), the service (`index.ts`), and the HTTP surface (`api.ts`, `routes.ts`). The browser package holds the settings page, the session tree, the session-row menu item, the conflict dialog, the attachment-confirmation dialog, the sync-log dialog, the status footer, the page controller, and the fetch client.

Repository format (v2):

```text
sync.json                                    Cross-machine sync set (whole-snapshot)
workspaces/<key>/manifest.json               { version, key, name, updatedAt }   ← name is the source of truth for matching
workspaces/<key>/session-<id>.jsonl          Session artifact
workspaces/<key>/session-<id>.records.json   That session's sync records (machine + time, newest 20)
workspaces/<key>/archived.json               Legacy archive marks (ignored by new versions, not migrated)
deletions.json                               { version, deleted: [{ id, deletedAt }] }   Permanent deletion markers
conflicts/<key>/<session-id>-<host>.jsonl     Conflict copies
attachments/objects/<sha prefix>/<sha>       Original image objects the user chose to sync
attachments/decisions.json                   Shared original/placeholder choices, keyed by original content hash
```

Every `sync.json` entry carries `id`, `key`, `workspaceName`, `title`, `addedAt`, `addedBy`. The `title` is not redundant: the artifact header has no title (only id, createdAt, parentSession, isSeeded, origin, delegationDepth, agentPreset), while the set includes sessions this machine has not imported yet — without it, the settings page could not draw the full list.

Machine-local state (`session-sync/` under the harness home):

```text
selection.json   { sessionIds }        This machine's current sync set
state.json       { firstSeen, syncedIds, ownedIds, workspaceKeys }   Edit-detection anchor + workspace→key memory
pending-deletions.json   { version, deleted }   Local deletion markers not yet pushed to the remote
repo/            git worktree
logs/            cycle logs
```

`workspaceKeys` is the workspace-id → repo-directory-key table: once a key is assigned it never changes, so **a rename only rewrites the `name` in the manifest and moves no artifact**.

## Requirements

- Node.js `^22.19 || >=24`
- DeepSeek Harness `0.2.1-rc.3` (all `@deepseek-ai/*` dependencies use published npm versions; no local harness links)
- The peer line the package declares: `@deepseek-ai/cordis ^4.0.5`, `@deepseek-ai/schemastery ^3.18.5`, `cordis-plugin-loader ^1.0.6`, `cordis-plugin-include ^1.0.10`
- `git` on PATH and an SSH key for the sync remote (host key checking: `StrictHostKeyChecking=accept-new`)
- pnpm, but only when building from source

### 0.10.0 breaking change: tracking harness `0.2.1-rc.3`

- **The dependency line and the `engines.dsh` floor move to `^0.2.1-rc.3` together.** All 26 `@deepseek-ai/dsh-*` peer / dev ranges, the `pnpm-workspace.yaml` release-age exemption list, and the declared harness floor move from the rc.2 line to the rc.3 line; `cordis ^4.0.5`, `schemastery ^3.18.5`, `cordis-plugin-loader ^1.0.6`, and `cordis-plugin-include ^1.0.10` are unchanged in rc.3 and stay as they are. A profile still on `0.2.1-rc.2` or older is refused at install or disabled at composition with one `disabling profile plugin` line.
- **rc.3 carries no breaking change this plugin has to code around, so this release has no functional changes.** The packages the plugin consumes — `ui-settings`, `ui-slots`, `app-boot`, `dsh-session`, `dsh-settings`, `dsh-workspace` — only changed their version numbers or internals between rc.2 and rc.3; the real changes land where the plugin does not consume them, or are additive: `ui-sidebar` adds the `sidebar.panellist.actions` slot and the panel More menu, `ui-primitives` `Menu` gains the `current` / `minWidthFromAnchor` props, and `llm-deepseek` rewrites its model-list logic (the plugin only uses `dsh-llm`'s `createUserMessage` / `ContextFormed`, which are untouched). The four slots this plugin registers (`settings.section` / `sidebar.footer.action` / `sidebar.workspaces.session.menu.item` / `shell.overlay`) and every host service contract are unchanged, and `pnpm typecheck` plus all 359 tests pass on rc.3 as-is.
- **The declared floor also accepts rc.4 and the final `0.2.1`.** Under node-semver's prerelease rules, `engines.dsh: ^0.2.1-rc.3` and every `^0.2.1-rc.3` peer satisfy both `0.2.1-rc.4` and `0.2.1` (a prerelease increment within the same patch is inside the caret, whose ceiling is `0.3.0`), so rc.4 does not require another release.

### 0.9.0 breaking change: tracking harness `0.2.1-rc.2`

- **The settings page's "editable" rule changed; it no longer looks for a process-local vs Host choice.** Harness 0.2.1-alpha.3 (commit `23c29d067a`, `fix(web): persist authenticated browser preferences on the Host`) removed the `mode` field from the client config form's snapshot: an authenticated browser always persists preferences on the Host document. v0.8.1 still required `snapshot.mode === 'host'` before allowing edits, so **on 0.2.1-rc.2 the plugin loads and the settings page renders, but every write control is disabled** — the page only adds a "The settings document is read-only in this deployment." hint, no error, and it simply cannot save any configuration. 0.9.0 keys editing on `status === 'ready' && writable` while the shared form is ready (falling back to the plugin settings route's `writable` only while the form has no live Host document) and removes the memory-mode branch; `tests/controller.client.spec.ts` pins both a mode-less ready + writable snapshot and the route-served read-only page.

- **The peer line and the `engines.dsh` floor move to `^0.2.1-rc.2` together.** On 0.2.1-rc.2 the compatibility gate `evaluatePluginCompatibility()` decides on `engines.dsh` **alone** whenever the plugin declares it — the `@deepseek-ai/dsh-*` peers then take no part — so the declared floor is a real gate, not the purely declarative field the 0.7.0 section described at the time (alpha.2 did check only peers). This version declares `engines.dsh: ^0.2.1-rc.2`, so a profile still on `0.2.1-alpha.2` / `rc.1` is refused at install or disabled at composition. `cordis ^4.0.5`, `schemastery ^3.18.5`, `cordis-plugin-loader ^1.0.6`, and `cordis-plugin-include ^1.0.10` drop their `-alpha.1` suffix accordingly.

- **The session event vocabulary gained two job events, and import follows.** 0.2.1-rc.2's `KNOWN_SESSION_EVENT_TYPES` adds `job/registered` and `job/settled` (the lifecycle timeline of a background job). Artifact import validates required event types against that `dsh-session` table, so on the older peer a session that had started or settled a background job was rejected outright on import as an unknown *required* type; tracking the rc.2 peer accepts it, and `tests/format.spec.ts` pins a regression test.

- **The plugin inventory now has display metadata.** The package ships `icon.svg` and `locale/en.json` / `locale/zh.json`, exported through `./icon` and `./locale/*.json`; the harness Plugin Manager, bundle details, and Settings plugin inventory resolve those by package name and show the localized title, description, and icon **without activating the plugin**. When a resource is missing the harness silently falls back to package-name text and generic artwork, so `tests/display-metadata.spec.ts` asserts its resolution rules (exports, language ids, icon format, and the `files` allowlist). As of 0.9.1 the icon is `icon.png` (two speech bubbles with counter-arrows), with the export and allowlist adjusted accordingly.

### 0.7.0 breaking change: tracking harness `0.2.1-alpha.2`

- **The whole `@deepseek-ai/*` line moves from `0.1.7-rc.2` to `0.2.1-alpha.2`**: `cordis ^4.0.5-alpha.1`, `schemastery ^3.18.5-alpha.1`, `cordis-plugin-loader ^1.0.6-alpha.1`, `cordis-plugin-include ^1.0.10-alpha.1`.

  The harness now validates every plugin's `@deepseek-ai/dsh-*` peers at composition time: `evaluatePluginCompatibility()` runs `semver.satisfies(runtime, range, { includePrerelease: true })` against the running dsh version, and an unsatisfied peer marks the row `disabled` with a `disabling profile plugin …` line on stderr. A `0.x` caret does not cross a minor and a prerelease additionally requires an identical `major.minor.patch`, so `^0.1.7-rc.2` does not match `0.2.1-alpha.2` — meaning **the old peer line gets the whole `session-sync` row disabled on harness 0.2.1**: not degraded, not warned about, simply never loaded. `^0.2.1-alpha.2` passes the check (and passes it under `includePrerelease: true` too).

  The package also gains `engines.dsh: ^0.2.1-alpha.2`, recording the floor where the harness's own `DshEnginesManifest` expects it. On `0.2.1-alpha.2` that field was indeed **declarative** — nothing read it — so the peer check above was the real gate; **that stopped being true at `0.2.1-rc.2`**, where a declared `engines.dsh` decides the gate alone. See the 0.9.0 section above.
- **This incidentally fixes a class of import failures.** Harness 0.2.1 adds the session event `working-directory/change` (60 event types), and artifact import validates against the `dsh-session` peer's own `KNOWN_SESSION_EVENT_TYPES` (`src/format.ts:385`; the import side only). On the older peer, a session whose log carries that event was rejected on **import** as an unknown *required* type — so any session that had changed directory never landed on the other machine. The new peer accepts it, and `tests/format.spec.ts` now pins that with a regression test.
- `@deepseek-ai/dsh-invariants` was removed from the harness in the 0.2.x line; its stale entry is gone from the `pnpm-workspace.yaml` release-age exemption list. The plugin never imported it.

### 0.6.0 breaking change: the two packages became one

The Host half and the browser half are now **one package**, `dsh-moss-session-sync`: `main` is the Host plugin, `exports["./client"]` is the browser bundle the Web client loads, and `dsh.client` + `dsh.bundle` let **one** profile row carry both (the same shape the harness uses for `@deepseek-ai/dsh-experimental-inspector`). `@linbin-mk/dsh-client-ui-settings-sync` receives no further releases.

- **Upgrade takes two steps**: remove the old row first with `dsh plugin --profile <name> remove @linbin-mk/dsh-client-ui-settings-sync`, then `dsh plugin --profile <name> add dsh-moss-session-sync`. Leaving the old row in place keeps the old package registering the same slots (`settings.section` / `sidebar.footer.action` / `sidebar.workspaces.session.menu.item` / `shell.overlay`) beside the merged one.
- The old browser package's empty `./invariant` companion export is gone as well; no patch row referenced it.

### 0.5.0 breaking change: from "pinning is syncing" to explicit per-session sync

- **The selection changed hands.** The v0.4 selection was *mapped project ∩ pinned session*, carried by the harness pin set; v0.5 is the plugin's own explicit set, entered from the session row's `...` menu. The plugin no longer reads or writes any pin state.
- **Project mappings are deleted outright.** Cross-machine placement now matches a workspace **name** against the `manifest.json` `name`.
- **The repository format is upgraded to v2 and is not compatible with repositories written by v0.4.** `pinned.json` and the `projects/` directory are no longer read, and the artifact header version goes from 1 to 2. **Start from a new repository** (or clear the old repository's contents) and add the sessions you want to sync one by one; the upgrade itself performs no migration and deletes no local session.
- DeepSeek Harness `0.1.7-rc.2` is required; a profile still on `0.1.7-alpha.1` cannot install this version.

## Install

Install the published package into a custom Web profile. It declares a `dsh.bundle` patch, so **one** row joins automatically — and that row carries both the Host half and the browser half:

```sh
dsh --profile web-sync --from-default-profile web --dump-config
dsh plugin --profile web-sync add dsh-moss-session-sync
dsh --profile web-sync
```

To install locally built tarballs instead:

```sh
cd dsh-session-sync
pnpm install && pnpm build
pnpm --dir packages/session-sync pack

dsh plugin --profile web-sync add ./linbin-mk-dsh-session-sync-*.tgz
```

Remove both from the same profile:

```sh
dsh plugin --profile web-sync remove dsh-moss-session-sync
```

## Composition

```yaml
- id: moss-session-sync
  name: 'dsh-moss-session-sync'
  config:
    startupSyncDelayMs: 3000
```

The install adds that row automatically; the same row carries both halves (the Host plugin and the browser bundle the Web client loads). The host plugin requires the `settings` and `sessionPersistence` services; `workspaceRegistry` is now a **required capability** (without it there is no matching by name and no session can be exported — the plugin skips exports and reports it), and with a `sessionProjectionCache` present (an optional injection) an import pre-warms the projection cache as soon as it completes, while the settings page also uses it to read session titles with zero I/O.

## Configuration

Configuration is the Cordis Config of the `session-sync` profile row: every user-editable field is a live reference (`.volatile()`), and the harness commits each settings write into those references and persists it into the profile patch document. The fields:

| Field | Meaning |
|---|---|
| `startupSyncDelayMs` | Delay between startup and the first automatic cycle, in milliseconds (default 3000). A deployment choice: it has no settings-page row. |
| `enabled` | Automatic-sync switch; `remote` is required while enabled. While off, scheduled cycles stop, but a configured `remote` still allows manual sync and the session-row menu item stays available. |
| `remote` | Git remote URL (SSH). Credentials come from `~/.ssh`. |
| `branch` | Branch to synchronize; default `main`. |
| `intervalMinutes` | Automatic sync cadence in minutes (minimum 1, default 5). |
| `cleanup` | `{ enabled, periodHours, keepCommits }`: the periodic git-space cleanup switch, the period between cleanups (hours, minimum 1, default 24), and the number of newest commits to keep (minimum 1, default 200). |

**The sync set is not a configuration field** — it is data: the settings page displays it read-only, and the only write entry points are the session row menu (plus "Remove sync / Delete session" in the "..." menu of a settings-page collection row).

Timing: one automatic cycle `startupSyncDelayMs` after startup, then every `intervalMinutes`. **Clicking "Sync session" fires a cycle immediately** (single-flight guard), so this machine is instant, while when the other side sees it depends on that side's `intervalMinutes`. Cleanup checks for expiry once after each successful cycle, plus the settings page's Clean now button.

## Waiting for a matching workspace

Matching by name happens before every import. Sessions that cannot land do not disappear: they stay in the repository and are listed in the settings page's "Workspaces waiting for a match" section (with the number of sessions waiting under that workspace). The only action that makes them land is **creating a workspace with exactly that title on this machine through the sidebar's "Add workspace"**; the next cycle matches and imports them automatically. A renamed workspace is not adapted to — deliberately, since guessing a location would permanently attach a session to the wrong workspace.

## Security posture

- No credentials are stored by the plugin: the git remote is your SSH URL and the key lives in `~/.ssh`.
- Machine paths never enter the repository (export rewrites them to the workspace key).
- Write routes enforce a same-origin check; status and settings reads are side-effect free.
- The plugin's own git commits use the fixed identity `dsh-session-sync <dsh-moss-session-sync@localhost>`.

## Development

```sh
pnpm install
pnpm test        # engine, format, selection, git, log, settings, service, routes, composition, config writes, UI
pnpm typecheck
pnpm build       # tsc for both packages + the browser bundle (lib/client.js)
```

The design and implementation contract is in [`docs/spec/session-sync-v2.md`](docs/spec/session-sync-v2.md).

### About the third-party test setup

The published harness client packages ship their `/client` runtime surfaces only as browser bundles (they are loaded through the harness module table), so a third-party package cannot import `SlotRegistry`, `createSnapshotStore`, or the test runtime in Node tests. This repo therefore:

- vendors the small snapshot-store engine into `packages/session-sync/src/client/store.ts` (trimmed from the harness MIT source, with attribution), and
- exercises slot registration, locale, and remote invalidation against minimal fakes in `packages/session-sync/tests/helpers.ts`.

Real-slot-core behavior is covered by the harness-side integration.

## Troubleshooting

- **`dsh plugin add` 404s right after a release.** A brand-new version takes a few minutes to become visible on the registry read path. Retry later; do not republish.
- **`ERR_PNPM_FETCH_404` through a mirror.** Add `--registry=https://registry.npmjs.org` to that command, or wait for the mirror to sync.
- **pnpm refuses or queries a just-published version.** That is pnpm's `minimumReleaseAge` delay. Allow the package through, or wait out the window.
- **The web GUI will not boot, or the settings page has no "Session Sync" entry.** The browser half is indexed in the harness module table by **package name**, not by a short name. Confirm both rows are present:

  ```sh
  dsh --profile web-sync --dump-config | grep -A 2 -e session-sync -e ui-settings-sync
  ```

  The host half and the sync engine may be perfectly healthy at this moment, so a clean `--dump-config` does **not** prove the browser half loaded — the only reliable evidence is a browser console with no errors and a "Session Sync" entry in the settings page.
- **There is no "Sync session" in the session row menu.** Three cases: no remote is set; the session does not belong to any workspace; this machine does not hold the session. The settings page's session tree still shows the set itself.
- **A session is not visible on another machine.** Look at "Workspaces waiting for a match" on the settings page first: most likely that machine has no workspace with the same name. Create a same-named workspace there.
- **A sync cycle reports an SSH error.** The plugin uses `StrictHostKeyChecking=accept-new`, so a first connection to a new host still needs a working key (try `ssh -T git@<host>` first). Transient corruption is absorbed by the backoff retries; for persistent failures read the sync-log panel on the settings page.
- **A session archived on one machine is still visible on another.** This is expected: archiving is back to the DSH-default local-only behavior, does not propagate, and leaves the cloud copy untouched.
- **Can I still open a session's chat after removing its sync?** Yes. Removing the sync only leaves the sync set and cleans the current cloud copy; use "Delete session" to remove the local records.
- **Deleting a session says it is running or open.** Close that session page or wait for the current turn to finish, then delete it; other devices keep the deletion marker and retry automatically.

## Known limitations

- Status refresh is polling (the footer every 60 s, plus after every action, plus a targeted refresh when the menu opens); the harness-hosted push-event path needs core access and is deliberately avoided.
- Settings edits are pushed by the harness to an already-open settings page (config-form subscription + `settings/document-updated`), so no refresh is needed.
- SSH remotes only; HTTPS + token remotes are not implemented.
- **Renaming a workspace is not adapted to.** If either side is renamed the names no longer match and those sessions go to waiting for a match; the repo-side key does not change and no artifact is moved.
- **Several local workspaces with the same name do not match automatically.** They stay in waiting for a match and you have to disambiguate yourself (the harness allows different paths to share one display title).
- Projection pre-warm is fail-soft: when a warm-up fails, that row temporarily falls back to the workspace name and refreshes when the session is opened or a later import runs.
- Conflict resolution is a whole-version choice, not per-event merging. A running conflict session only shows a wait notice; an idle one has its input temporarily disabled while the conflict dialog is open, restored on close or resolution. Replacing this device's copy with the cloud version still requires closing that session page first so a running event stream is never swapped.
- Choosing "Placeholder only" keeps the original on this device while the cloud and other machines receive the placeholder; another machine that needs the original requires the originating machine to choose "Send original". A session with undecided images is not synced and stays in the "Images need confirmation" state.
- Deletion uses long-lived permanent markers: older plugin versions may still show the old behavior; upgrade every device to the same version for complete cross-device deletion. A deletion marker cannot be undone, and the same session cannot be imported or added back to sync; the current cloud copy is cleaned, while copies in historical Git commits require "Clean git space" to be released.
- Cleanup is a history rewrite: local and remote history commits are dropped (the newest tree is preserved). When several machines clean up at nearly the same time, `--force-with-lease` makes the later force-push fail and retry on the next cycle, so someone else's newer commit is never silently clobbered.
- One session's sync records are capped at 20 (newest kept by time); once the cap is exceeded the oldest records are no longer shown.
- If the harness upstream ever merges session sync into the core RPC surface, an RPC-native variant could replace it without changing the engine.

## License

MIT — see [LICENSE](LICENSE).

The vendored snapshot-store engine in `packages/session-sync/src/client/store.ts` is trimmed from DeepSeek Harness (MIT), and the browser bundle (`lib/client.js`) inlines zustand, immer, and clsx (all MIT) at build time. The upstream copyright notices and license text are reproduced in [NOTICE](NOTICE).
