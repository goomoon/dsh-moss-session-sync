[English](https://github.com/goomoon/dsh-moss-session-sync/blob/main/README.en.md) | 简体中文

<p align="center">
  <img src="https://raw.githubusercontent.com/goomoon/dsh-moss-session-sync/main/packages/session-sync/icon.png" width="72" alt="dsh-session-sync icon">
</p>

# dsh-moss-session-sync

> **本仓库是 [linbin-mk/dsh-session-sync](https://github.com/linbin-mk/dsh-session-sync) 的自维护 fork（`dsh-moss-session-sync`）。** 感谢原作者的工作。
>
> 插件包名、Loader 入口 id、本地状态目录（`~/.dsh/moss-session-sync/`）、HTTP 路由（`/moss-session-sync/*`）与槽位 id 均已独立，可与上游版本共存或随时切回；
> git 仓库里的**工件格式标识仍为 `dsh-session-sync` 不变**，两边写出的仓库互相可读。

[![npm 版本](https://img.shields.io/npm/v/dsh-moss-session-sync)](https://www.npmjs.com/package/dsh-moss-session-sync)
[![发布流水线](https://github.com/goomoon/dsh-moss-session-sync/actions/workflows/publish.yml/badge.svg)](https://github.com/goomoon/dsh-moss-session-sync/actions/workflows/publish.yml)
[![许可证](https://img.shields.io/npm/l/dsh-moss-session-sync)](LICENSE)
[![Node](https://img.shields.io/node/v/dsh-moss-session-sync)](package.json)

面向 [DeepSeek Harness](https://github.com/deepseek-ai/deepseek-harness)（DSH）的第三方会话同步插件：通过一个 git 仓库，在多台电脑之间同步**你亲手挑的**会话，并自带 Web 界面。

<p align="center">
  <img src="https://raw.githubusercontent.com/goomoon/dsh-moss-session-sync/main/docs/images/settings-sync-top.png" width="820" alt="设置页的「会话同步」：总开关、Git 地址、分支、同步间隔与同步集合">
</p>

*设置 → 会话同步：总开关、SSH 仓库与同步集合都在这一页。选中会话的入口在侧栏会话行的 `...` 菜单里。*

```
┌───────────── 电脑 A ─────────────┐      ┌───────────── 电脑 B ─────────────┐
│ DSH host ── session-sync 插件 ───┼─git──┼─── session-sync 插件 ── DSH host ─│
│   └─ /moss-session-sync/*（自建 HTTP API）│    │   └─ /moss-session-sync/*（自建 HTTP API）│
│ 浏览器 UI ── fetch（同源）        │      │ 浏览器 UI ── fetch（同源）        │
└─────────────────────────────────┘      └─────────────────────────────────┘
```

## 它能做什么

- **换一台电脑，接着聊。** 在 A 机选中的会话经 git 仓库出现在 B 机的同名工作区里，历史、标题与子代理分组一起过去。
- **只同步你挑的会话。** 不置顶、不映射项目、不同步整个 profile：一个会话是否跨机，只由会话行 `...` 菜单里的「同步会话 / 会话同步中」决定。
- **路径不跨机。** 仓库里只记工作区的稳定 key 与显示名称，导入时按名称落到本机路径；机器路径永远不会被写进仓库。
- **不会悄悄丢数据。** 冲突时侧栏会话行显示冲突图标，点击图标直接打开解决弹窗，左右对比本机与云端的最新一个完整回合，选中哪一侧就整份采用哪一侧；未闭合的 turn 不出网。**移除同步**保留本机会话，**归档**只影响本机，只有明确执行**删除会话**才会删除聊天记录。

## 三步用起来

1. **在 A 机选中会话。** 侧栏会话行 `...` →「同步会话」；插件立刻跑一个周期，把会话推进 git 仓库。
2. **在 B 机等它落位。** B 机按工作区**名称**找同名工作区，下一个周期自动导入。没有同名工作区时，会话会留在设置页的「没有同名工作区」分组里——在本机建一个同名工作区即可。
3. **随时查看。** 「同步状态」卡片显示上次同步与本次结果；会话行 `...` →「会话同步中」能看到这台会话在哪台机器、何时推/拉过，也能就地移除同步；任何本机会话都可以在会话行菜单里删除。

> 前提：两台电脑都装了本插件、都指向同一个 git 仓库。自动同步可在设置页开启；只要填了 git 地址，也可以随时用工作区标题行的刷新图标手动同步。

## 界面一览

### 会话行菜单：同步哪一个会话，由你决定

![侧栏会话行的「...」菜单](https://raw.githubusercontent.com/goomoon/dsh-moss-session-sync/main/docs/images/session-row-menu.png)

*未同步的会话显示「同步会话」，已同步的显示「会话同步中」；点开是同步记录，并可就地移除同步。*

### 设置页：待匹配工作区、Git 空间清理与同步状态

![设置页下半部分](https://raw.githubusercontent.com/goomoon/dsh-moss-session-sync/main/docs/images/settings-sync-bottom.png)

*集合按工作区分组；仓库里有、本机却没有同名工作区的会话会作为带告警的分组留下，并写明补救方式。*

### 深色模式

![深色模式下的会话同步设置页](https://raw.githubusercontent.com/goomoon/dsh-moss-session-sync/main/docs/images/settings-dark-collapsed.png)

## 工作方式

### 只同步你选中的会话

- **点一下才开始同步。** 在侧栏会话行的 `...` 菜单里选「同步会话」，这个会话就加入**跨机共享的同步集合**；再次打开菜单会看到「会话同步中」，点它弹出同步日志（哪台机器、什么时候、推还是拉、多少条事件），弹窗里可以直接「移除同步」。不需要先置顶，也不再有「项目映射」这类配置。
- **集合是全局一份真相。** 仓库根部的 `sync.json` 是整份快照（不是并集），每台机器把它镜像进自己的选择；谁在哪台机器上关闭同步，都会传播到所有机器。为了不让「谁改了什么」互相打架，每台机器在 harness home 下记一份锚点（`state.json`）：自己的选择变了就发布，没变就采纳仓库的。
- **首次运行只采纳、不删除。** 一台还没跑过周期的机器（没有锚点）不会把仓库里的选择当成「要关闭同步」，因此不会误删仓库产物。同一条保护也覆盖之后任何无法发布的周期：锚点只记录真正应用的选择，且只在推送成功之后记录，所以本机从未持有过的选择不会被读成「你关闭了它」，远端没接受的发布也会重试而不是被当成删除。

### 会话如何落到另一台电脑

- **会话跟着你走，机器路径不跟。** 每个会话导出为 `workspaces/<key>/session-<id>.jsonl`；首行是插件自有的版本化文件头，记录工作区的稳定 key 而不是本机路径。导入时按工作区**名称**解析成本机路径，插件不复制 harness JSONL 后端的私有文件、压缩或行编码。
- **按名字落到工作区。** 每个 `workspaces/<key>/manifest.json` 记录该工作区的**显示名称**：另一台电脑上标题完全相同的那个工作区就是目的地。只有**恰好命中一个**才自动导入；一个都没命中（包括任一方改过名——改名不适配）、或者本机有多个同名工作区（harness 允许不同路径共用标题）时，这些会话留在**待匹配**里等你在本机建出同名工作区，下一个周期自动落位。**没有绑定 UI，也不写任何本地映射。**
- **不落地就不导入。** harness 里一个会话只能挂到「路径等于该会话 header 里 cwd」的工作区，而且 cwd 一旦创建就不可改、也没有跨工作区改挂的接口。所以插件在导入**之前**就完成匹配并把 cwd 写成本机工作区路径；匹配不上就原样留在仓库里等，绝不猜一个位置先塞进去。

### 数据不会丢

- **冲突策略：前缀合并 + 一键二选一。** 会话日志是只追加的事件流：一份日志是另一份的严格前缀时，更长者胜出；真正分叉时不会静默丢弃任何一边，侧栏会话行显示冲突图标，点击图标直接打开解决弹窗。弹窗左右展示本机与云端各自的最新一个完整回合（时间、用户内容、助手回复、图片数），由你选择保留哪一份完整版本；选定后会把这份版本写向本机与云端、清理该会话的冲突副本并推送。`session/end-seed` 只是时间戳不同不再算冲突。**如果该会话正在运行，点击冲突只显示等待提示，不做解决；** 等当前回合结束后再操作。会话空闲时打开冲突弹窗，会临时把该会话的输入框和发送按钮置灰并禁止输入，关闭弹窗或解决完成后自动恢复；此时选择云端版本覆盖本机仍需先关闭该会话页面。
- **未闭合 turn 不出网。** 没有以 `turn/end` 收尾的日志，要么正在所属电脑上实时运行，要么是崩溃后等待 harness 的「中断修复」。把它导出等于发布一个截断快照：导入方加载后会被 harness 补上合成的修复尾巴，从此与本机的真实后续内容永久分叉。因此导出跳过未闭合 turn 的日志，导入也跳过未闭合 turn 的工件。
- **移除同步保留本机记录。** 已加入同步集合的会话可以执行「移除同步」：它退出本机与共享同步集合，云端当前副本、同步记录、冲突副本和仅被它使用的附件会被清理，但本机聊天记录完整保留，之后仍可手动重新加入同步。
- **删除会话是标准操作。** 任何本机会话都可以「删除会话」：本机聊天记录会被删除并留下永久删除标记，标记会传播到其他设备，让它们删除同一会话的副本；已同步的会话还会从共享集合中移除。运行中或正打开的会话会提示先关闭，其他设备遇到占用会自动延后重试。删除标记长期保留，使同一会话不能被重新导入。只清理云端当前副本，历史 Git 提交中的副本需使用「清理 Git 空间」释放。
- **归档只在本机生效。** 在 DeepSeek Harness 里归档或取消归档会话，只改变本机的会话列表显示，不改变同步集合，不通知其他设备，也不删除云端副本。

### 仓库与 git 空间

- **仓库只是传输介质。** 每个周期执行 fetch → 硬重置 → 导入 → 导出 → 提交 → 推送，git 合并冲突无从产生。远程命令（`ls-remote`、`fetch`、`push`）自带指数退避重试（默认最多 3 次尝试），一次瞬时的 SSH 连接损坏不再让整个周期报废。
- **移除同步/删除会话只清理当前 HEAD。** 移除同步和删除会话都会清理仓库里该会话的当前产物与独占数据，但不会自动重写 Git 历史。旧版本遗留的 `workspaces/<key>/archived.json` 会被新版本忽略，也不会据此删除会话产物。
- **定期清理 git 空间。** git 不会遗忘已删除的文件：移除同步或删除会话只影响 HEAD，历史里的每个旧版本永远留在对象库里。清理功能按周期（小时）把共享历史重写到只保留最近 N 次提交（默认 200）并强推（`--force-with-lease`），被截断的提交连同它们的 blob 一起退出仓库；重放保留提交时最新树原样保留——当前所有文件一个不少，其他电脑在下一个周期自动按重写后的历史重新同步。

### 用起来是什么样

- **导入即预热投影缓存。** 同步导入直接写持久化、绕过 live 会话存储，harness 的投影缓存不会自动折叠它；插件在每次导入后对会话做一次冷读预热（fail-soft），标题、子代理分组等列表行元数据立即可见，无需先点开会话。
- **切换电脑后的首次续聊注入一次提醒。** 每当导入给某个会话带来来自其他电脑的新事件，插件就为它武装一个一次性标记（持久化在 harness home 下，重启不丢）。该会话的用户首次发消息时——经 harness 的 `agent/pre-step` 缝检测——一条插件 `notice` 消息会紧跟在用户消息之后折入上下文，告知大模型：本会话历史是从另一台电脑同步而来的，历史路径可能与当前电脑不符，此后一律以当前工作目录为准。标记注入即消耗。子代理会话除外。
- **同步日志保留 3 天。** 每个周期在 harness home 的 `session-sync/logs/sync-YYYY-MM-DD.jsonl` 里追加开始/成功/失败记录（含计数、冲突副本、错误与耗时），读写时自动清理超出 3 天窗口的日志文件；设置页的折叠面板展示最近记录。另外，**每个会话**有一份自己的同步记录（`workspaces/<key>/session-<id>.records.json`，保留最近 20 条），那是行菜单弹窗里显示的「机器 + 时间」来源，会随仓库传播，所以你能看到另一台机器什么时候拉过它。
- **插件清单里显示本地化名称与图标。** 包内 `icon.png`（两枚对话气泡与双向箭头）与 `locale/en.json`、`locale/zh.json`（各自带 `meta.title` / `meta.description`）经 `./icon`、`./locale/*.json` 导出，harness 的 Plugin Manager、bundle 详情与设置页插件清单在**不激活插件**的情况下就能显示「会话同步 / Session Sync」的标题、描述和图标。
- **自带 Web 界面。** 设置页分成四张卡片：**同步设置**（自动同步开关、SSH 仓库地址、分支与间隔同行）、**同步会话集合**、**Git 空间清理**、**同步状态**（立即同步与同步日志）。每个动作都待在它作用的对象上：「立即清理」在清理卡片的标题行，「立即同步」在状态卡片的标题行。**工作区标题行右上角常驻两个图标按钮**：刷新图标「立即同步」，以及暂停/播放图标「暂停自动同步」/「恢复自动同步」；它们不折叠、不用进设置页，侧栏搜索框展开时暂时让位。设置页的「开启自动同步」只控制定时自动同步：关闭后只要还填着 git 地址，仍可手动同步；暂停自动同步也不会清掉 git 地址，点恢复即可重新启用。集合树与侧栏会话树同一套行结构：工作区行（文件夹图标，hover 让位给展开箭头，可折叠）、32px 会话行（状态标记：冲突图标、未同步到本机灰点；尾部是「最近同步」的相对时间，hover 换成「…」菜单——查看同步记录 / 移除同步 / 删除会话）。仓库里有、本机却没有同名工作区的会话不再另起一块，而是作为**带告警的分组**留在树里，组头写明「没有同名工作区」与等待数量，组下一行说明补救方式。设置区仍是**草稿 + 显式保存**：改动后页面底部浮出保存条，点「保存」才写入，「撤销修改」丢弃改动，校验（必填、分支非空）就地提示；写失败也显示在保存条里。另有侧栏同步状态点、冲突解决弹窗、图片附件确认弹窗、移除同步/删除会话确认弹窗、会话行菜单项、同步日志弹窗。
- **同步前确认图片附件。** 如果有会话包含尚未确认传输方式的图片，插件不会先同步该会话，侧栏会显示橙色的「待确认图片」状态点，点击它或点击「立即同步」会打开确认弹窗。弹窗左侧是待确认会话列表，右侧每张图片一行，左右分别展示原图和占位图的真实缩略图、大小与分辨率；每张图片用单选框选择「发送原图」或「仅占位图」，顶部可以批量全选原图、全选占位图或清空选择，切换会话时已做的选择会保留。所有图片都明确选择之前，底部的「按所选方式同步」不可点击；没有选择就不会为该会话推送，也不会自动替用户选占位图。占位图保存在仓库中（小 PNG，记录原图尺寸与哈希），本机原图保留在原处；其他电脑收到的是占位图。自动/定时同步不弹窗，遇到未确认图片的会话会直接跳过并显示「待确认图片」，其他会话照常同步。同一张原图被多个会话共用时只确认一次；仓库中已经推过的原图不会重复询问。

## 为什么这个插件不需要改 harness 核心代码

harness 的 RPC 表（`apiproxy`）是编译器锁死的静态注册表——第三方包无法往里添加 `sessionSync.*` 方法。本插件改在 harness **开放的 `webServer` 路由缝**上注册自己的同源 HTTP API：

| 路由 | 方法 | 用途 |
|---|---|---|
| `/moss-session-sync/status` | GET | 只读同步状态视图 |
| `/moss-session-sync/selection` | GET | 同步集合树（工作区 → 会话）+ 待匹配 |
| `/moss-session-sync/sessions/<id>` | POST | 把会话加入同步集合 |
| `/moss-session-sync/sessions/<id>` | DELETE | 关闭该会话的同步（兼容旧接口；移除同步请用下一条） |
| `/moss-session-sync/sessions/<id>/remove-sync` | POST | 从同步集合移除已选会话，保留本机记录并清理仓库当前副本 |
| `/moss-session-sync/sessions/<id>/delete` | POST | 删除任意本机会话；同步会话写入删除标记并跨设备传播 |
| `/moss-session-sync/sessions/<id>/records` | GET | 该会话的同步记录（机器 + 时间，新的在前） |
| `/moss-session-sync/sessions/<id>/conflict` | GET | 该会话的冲突详情：本机/云端最新一个完整回合与整份版本指纹 |
| `/moss-session-sync/sessions/<id>/conflict` | POST | 解决该会话冲突：`choice` 为 `local` 或 `cloud`，必须带两侧指纹 |
| `/moss-session-sync/attachments/pending` | GET | 本次同步前待确认的图片列表（手动同步时使用） |
| `/moss-session-sync/attachments/preview/<id>?variant=original\|placeholder` | GET | 待确认图片的原图/占位图预览（仅最近一次待确认列表中的图片可读） |
| `/moss-session-sync/sync-now` | POST | 执行一个同步周期并返回最新状态 |
| `/moss-session-sync/cleanup-now` | POST | 执行一次 git 空间清理并返回最新状态 |
| `/moss-session-sync/settings` | GET | 设置视图（`writable` + 配置段） |
| `/moss-session-sync/settings` | POST | 合并一个 patch 到设置段（host 校验） |
| `/moss-session-sync/logs` | GET | 最近同步日志（保留窗口内，新的在前，`?limit=` 上限 500） |

浏览器端用普通 `fetch` 调用这些路由。写路由拒绝跨源请求（`Origin` 头必须指向本服务器自身 host）和畸形请求体。设置段的读写走 harness 通用的 config form（`ctx.configForms`，入口 id 就是 profile 里的 `session-sync` 行）；插件自己的设置路由保留两个用途：`GET` 供共享表单还没有活的 Host 文档时（加载中、不可用或已销毁）按该路由自己的 `writable` 展示配置，`POST` 是唯一带回 host 拒绝原因的写入路径。

界面本身也全部走 harness 开放的插槽，没有一处需要改核心：

| 槽 | id | 内容 |
|---|---|---|
| `settings.section` | `sync` | 同步设置页（四张卡片 + 吸底保存条 + 会话集合树） |
| `sidebar.footer.action` | `session-sync-status` | 侧栏状态点 |
| `sidebar.workspaces.session.menu.item` | `session-sync.toggle` | 会话行 `...` 菜单项（order 500） |
| `shell.overlay` | `moss-session-sync.dialog` | 同步日志弹窗 |
| `shell.overlay` | `moss-session-sync.conflict-dialog` | 冲突解决弹窗（本机/云端对比与二选一） |
| `shell.overlay` | `moss-session-sync.attachment-dialog` | 图片附件同步确认弹窗（原图/占位图） |

## 仓库结构

```
packages/session-sync/  dsh-moss-session-sync（host 半边 + 浏览器半边，一个包）
```

host 包包含同步引擎（`engine.ts`、`format.ts`、`git.ts`、`settings.ts`、`attachments.ts`、`conflict.ts`）、选择树投影（`selection.ts`）、服务（`index.ts`）与 HTTP 层（`api.ts`、`routes.ts`）。浏览器包含设置页、集合树、会话行菜单项、冲突弹窗、附件确认弹窗、同步日志弹窗、状态页脚、页面控制器与 fetch 客户端。

仓库格式（v2）：

```text
sync.json                                    跨机同步集合（整份快照）
workspaces/<key>/manifest.json               { version, key, name, updatedAt }   ← name 是匹配用的真相
workspaces/<key>/session-<id>.jsonl          会话工件
workspaces/<key>/session-<id>.records.json   该会话的同步记录（机器 + 时间，最近 20 条）
workspaces/<key>/archived.json               旧版归档标记（新版本忽略，不迁移）
deletions.json                               { version, deleted: [{ id, deletedAt }] }   永久删除标记
conflicts/<key>/<session-id>-<host>.jsonl    冲突副本
attachments/objects/<sha前缀>/<sha>          已确认同步的原图对象
attachments/decisions.json                   共享的图片原图/占位选择记录（按原图内容哈希索引）
```

`sync.json` 的每条记录带 `id`、`key`、`workspaceName`、`title`、`addedAt`、`addedBy`。带 `title` 不是冗余：工件头里没有标题（只有 id、createdAt、parentSession、isSeeded、origin、delegationDepth、agentPreset），而集合里包含本机还没导入的会话——不写进来，设置页就画不出完整清单。

本机状态（harness home 下的 `session-sync/`）：

```text
selection.json   { sessionIds }        本机当前的同步集合
state.json       { firstSeen, syncedIds, ownedIds, workspaceKeys }   编辑检测锚点 + 工作区→key 记忆
pending-deletions.json   { version, deleted }   尚未推送到远端的本机删除标记
repo/            git 工作树
logs/            周期日志
```

`workspaceKeys` 是工作区 id → 仓库目录 key 的记忆表：key 一旦分配就不再变化，所以**改名只会重写 manifest 里的 name，不会搬动任何产物**。

## 环境要求

- Node.js `^22.19 || >=24`
- DeepSeek Harness `0.3.0-rc.1` 及以上（所有 `@deepseek-ai/*` 依赖均使用 npm 发布版本，不含本机 harness 链接）
- 包声明的 peer 线：`@deepseek-ai/cordis ^4.2.0`、`@deepseek-ai/schemastery ^3.18.5`、`cordis-plugin-loader ^1.2.0`、`cordis-plugin-include ^1.2.0`、`react ^19.3.1`
- PATH 中有 `git`，且同步远端需要 SSH key（host key 策略：`StrictHostKeyChecking=accept-new`）
- 只有从源码构建时才需要 pnpm

### 0.11.8 破坏性变更：跟随 harness `0.3.0-rc.1`

- **依赖线与 `engines.dsh` 下限抬到 `^0.3.0-rc.1`**：26 个 `@deepseek-ai/dsh-*` peer / dev 依赖、`cordis` 4.2.0、`cordis-plugin-include` / `cordis-plugin-loader` 1.2.0、`react` / `react-dom` 19.3.1 全部对齐 npm 发布的 rc.1 线。仍停在 0.2.x 的 profile 会在安装时被拒。
- **会话服务的接口换了。** 0.3.0 删除了 `sessions.create`：插件改为 `ctx.sessionData.create(SessionId, { cwd })` 建数据 → `append`/`flush` → `sessions.prepare(..., { mode: 'create' })` → `enter` → `announce`；导入侧恢复走 `sessionData.open(id, { mode: 'write' })` + `sessions.prepare(..., { mode: 'restore' })`。投影缓存读取 `coldSnapshot` 改为 `sessionProjections.getProjectionsFromCache`，`projectionCache.write` 改为通过 `sessionData` 打开再写。
- **测试组合要跟上新服务形态**：`profile.overlays` → `overlayPaths`、`agent/pre-step` 载荷新增必填 `modelSelection`、JSONL 持久化的 `SessionHeader` 需要 `isSeeded` 字段。
- **设置写入的跨字段校验换了识别方式**：0.3.0 的 `internal/config` 不再把所属 fiber 交给监听器（`this` 为 `undefined`），因此改为「候选配置的键全部属于本插件 schema 键集」时才校验；校验失败仍拒绝写入并保留上一份有效配置。
- 361 项测试在 0.3.0-rc.1 上全绿。

### 0.10.0 破坏性变更：跟随 harness `0.2.1-rc.3`

- **依赖线与 `engines.dsh` 下限一起抬到 `^0.2.1-rc.3`。** 26 个 `@deepseek-ai/dsh-*` peer / dev 依赖、`pnpm-workspace.yaml` 的 release-age 豁免表、以及包声明的 harness 下限全部从 rc.2 线换到 rc.3 线；`cordis ^4.0.5`、`schemastery ^3.18.5`、`cordis-plugin-loader ^1.0.6`、`cordis-plugin-include ^1.0.10` 在 rc.3 没有变化，保持不变。仍停在 `0.2.1-rc.2` 及更早的 profile 会在安装时被拒，或在组合期被一行 `disabling profile plugin` 禁用。
- **rc.3 没有需要插件改代码的破坏性变更，所以本版本没有功能改动。** 插件用到的 `ui-settings`、`ui-slots`、`app-boot`、`dsh-session`、`dsh-settings`、`dsh-workspace` 在 rc.2→rc.3 之间只改版本号或内部实现；变化都落在插件不消费或只做新增的面上：`ui-sidebar` 新增 `sidebar.panellist.actions` 槽与面板 More 菜单，`ui-primitives` 的 `Menu` 新增 `current` / `minWidthFromAnchor` 属性，`llm-deepseek` 的模型列表逻辑重写（插件只用 `dsh-llm` 的 `createUserMessage` / `ContextFormed`，与它无关）。本插件注册的 `settings.section` / `sidebar.footer.action` / `sidebar.workspaces.session.menu.item` / `shell.overlay` 四个槽与全部 host 服务接口契约不变，`pnpm typecheck` 与 359 项测试在 rc.3 上原样通过。
- **声明的下限同时接受 rc.4 与 `0.2.1` 正式版。** 按 node-semver 的预发布规则，`engines.dsh: ^0.2.1-rc.3` 与全部 `^0.2.1-rc.3` peer 对 `0.2.1-rc.4`、`0.2.1` 都成立（同一 patch 的预发布递增在 caret 内，上限是 `0.3.0`），rc.4 发布后无需再发一版。

### 0.9.0 破坏性变更：跟随 harness `0.2.1-rc.2`

- **设置页「能不能写」的判据换了，不再看进程内/宿主二选一。** harness 0.2.1-alpha.3（提交 `23c29d067a`，`fix(web): persist authenticated browser preferences on the Host`）从客户端 config form 的快照里去掉了 `mode` 字段：认证过的浏览器一律把偏好持久化到 Host 文档。0.8.1 仍要求 `snapshot.mode === 'host'` 才允许编辑，于是**在 0.2.1-rc.2 上插件能加载、设置页也画得出来，但所有写入控件都渲染成禁用**，页面只有一条「当前部署的设置文档为只读」提示——没有报错，只是任何配置都保存不了。0.9.0 改为在共享表单就绪时只看 `status === 'ready' && writable`（表单还没有活的 Host 文档时才回落到插件设置路由的 `writable`），并删除 memory 模式分支；`tests/controller.client.spec.ts` 用不带 `mode` 的 ready + writable 快照、以及共享表单不提供 Host 文档时的只读路由页面各钉一条回归。

- **peer 线与 `engines.dsh` 下限一起抬到 `^0.2.1-rc.2`。** 在 0.2.1-rc.2 上，兼容闸门 `evaluatePluginCompatibility()` 的规则是：插件只要声明了 `engines.dsh`，就**只按它**判定，`@deepseek-ai/dsh-*` peer 不再参与——所以这条声明的下限是真正的门，而不是 0.7.0 一节当时写的纯声明性字段（那时 alpha.2 确实只校验 peer）。本版本声明 `engines.dsh: ^0.2.1-rc.2`，仍停在 `0.2.1-alpha.2` / `rc.1` 的 profile 会在安装时被拒、或在组合期被禁用。`cordis ^4.0.5`、`schemastery ^3.18.5`、`cordis-plugin-loader ^1.0.6`、`cordis-plugin-include ^1.0.10` 随之去掉 `-alpha.1` 后缀。

- **会话事件表新增两种 job 事件，导入侧跟着放开。** 0.2.1-rc.2 的 `KNOWN_SESSION_EVENT_TYPES` 新增 `job/registered` 与 `job/settled`（后台任务的生命周期时间线）。工件导入照 `dsh-session` 这份表校验必需事件类型，所以启动或结束过后台任务的会话在旧 peer 上会被判「未知的必需事件类型」而整份拒绝导入；跟随 rc.2 的 peer 后自然接受，`tests/format.spec.ts` 加了回归用例。

- **插件清单里有了显示元数据。** 包内新增 `icon.svg` 与 `locale/en.json` / `locale/zh.json`，经 `./icon` 与 `./locale/*.json` 导出；harness 的 Plugin Manager、bundle 详情和设置页插件清单会按包名解析这些资源，**不需要激活插件**就能显示本地化标题、描述与图标。资源缺失时 harness 会静默回落到包名与通用占位图，所以 `tests/display-metadata.spec.ts` 按它的解析规则钉住了导出、语言 id、图标格式与 `files` 白名单。0.9.1 起图标改为 `icon.png`（两枚对话气泡与双向箭头），导出与白名单同步调整。

### 0.7.0 破坏性变更：跟随 harness `0.2.1-alpha.2`

- **整条 `@deepseek-ai/*` 依赖线从 `0.1.7-rc.2` 升到 `0.2.1-alpha.2`**：`cordis ^4.0.5-alpha.1`、`schemastery ^3.18.5-alpha.1`、`cordis-plugin-loader ^1.0.6-alpha.1`、`cordis-plugin-include ^1.0.10-alpha.1`。

  harness 现在会在组合期逐个插件校验 `@deepseek-ai/dsh-*` peer：`evaluatePluginCompatibility()` 拿运行时的 dsh 版本做 `semver.satisfies(runtime, range, { includePrerelease: true })`，不满足就把该行标成 `disabled` 并在 stderr 打一行 `disabling profile plugin …`。而 `0.x` 的 caret 不跨次版本，预发布版本还额外要求 `major.minor.patch` 完全一致——`^0.1.7-rc.2` 匹配不到 `0.2.1-alpha.2`，所以**旧 peer 线会让 `session-sync` 这一行在 harness 0.2.1 上被整个禁用**：不是降级、不是警告，是根本不加载。抬到 `^0.2.1-alpha.2` 后校验通过（`includePrerelease: true` 下同样为真）。

  包同时新增 `engines.dsh: ^0.2.1-alpha.2`，把兼容下限记在 harness 自己的 `DshEnginesManifest` 位置上。该字段在 `0.2.1-alpha.2` 上确实是**声明性**的——没有任何读取方强制它，上面那道 peer 校验才是真正的闸门；**`0.2.1-rc.2` 起这一说法已不成立**，声明了 `engines.dsh` 时闸门只按它判定，见上方 0.9.0 一节。
- **顺带修掉一类导入失败。** harness 0.2.1 给会话事件表加了 `working-directory/change`（事件类型总数 60），而工件导入是照 `dsh-session` 自己那份 `KNOWN_SESSION_EVENT_TYPES` 校验的（`src/format.ts:385`，只作用于导入侧）。仍用旧 peer 时，日志里含这个事件的会话会在**导入**时被判成「未知的必需事件类型」而拒绝——切换过工作目录的会话就落不到另一台机器上。换到新 peer 后自然接受，`tests/format.spec.ts` 加了回归测试钉住。
- `@deepseek-ai/dsh-invariants` 已在 0.2.x 被 harness 删除，`pnpm-workspace.yaml` 的 release-age 豁免表里那条随之清掉；插件从未 import 它，仅是过期条目。

### 0.6.0 破坏性变更：两个包合并成一个

host 半边与浏览器半边现在是**同一个包** `dsh-moss-session-sync`：`main` 是 Host 插件，`exports["./client"]` 是 Web 客户端加载的浏览器 bundle，`dsh.client` + `dsh.bundle` 让**一行** profile 条目同时承载两半（与 harness 自己的 `@deepseek-ai/dsh-experimental-inspector` 同一形态）。`@linbin-mk/dsh-client-ui-settings-sync` 不再发布新版本。

- **升级要两步**：先 `dsh plugin --profile <name> remove @linbin-mk/dsh-client-ui-settings-sync` 把旧的那行摘掉，再 `dsh plugin --profile <name> add dsh-moss-session-sync`。不摘旧行的话，旧包仍会注册同一批槽（`settings.section` / `sidebar.footer.action` / `sidebar.workspaces.session.menu.item` / `shell.overlay`），与新包重复。
- 顺带删掉了旧浏览器包里的 `./invariant` 空伴生导出（没有任何 patch 行引用它）。

### 0.5.0 破坏性变更：从「置顶即同步」到「逐会话显式同步」

- **同步选择换了主人。** v0.4 的选择 = 映射项目 ∩ 置顶会话，靠 harness 的置顶集合承载；v0.5 是插件自己的显式集合，入口在会话行 `...` 菜单。插件不再读写任何置顶状态。
- **项目映射整个删除。** 跨机落位改为按**工作区名称**匹配 `manifest.json` 的 `name`。
- **仓库格式升级到 v2，且不兼容 v0.4 写出的仓库。** `pinned.json` 与 `projects/` 目录不再被读取，工件头版本从 1 升到 2。**请用一个新仓库**（或清空旧仓库内容）后重新逐个添加要同步的会话；升级本身不做迁移，也不会删除任何本机会话。
- 需要 DeepSeek Harness `0.1.7-rc.2`；仍停留在 `0.1.7-alpha.1` 的 profile 无法安装本版本。

## 安装

把已发布的包装进自定义 Web profile。包声明了 `dsh.bundle` patch，**一行**会自动加入，它同时承载 Host 半边与浏览器半边：

```sh
dsh --profile web-sync --from-default-profile web --dump-config
dsh plugin --profile web-sync add dsh-moss-session-sync
dsh --profile web-sync
```

改为安装本地构建的 tarball：

```sh
cd dsh-session-sync
pnpm install && pnpm build
pnpm --dir packages/session-sync pack

dsh plugin --profile web-sync add ./linbin-mk-dsh-session-sync-*.tgz
```

从同一个 profile 移除：

```sh
dsh plugin --profile web-sync remove dsh-moss-session-sync
```

## 组合配置

```yaml
- id: moss-session-sync
  name: 'dsh-moss-session-sync'
  config:
    startupSyncDelayMs: 3000
```

安装会自动加入上面的两行。host 插件要求 `settings` 与 `sessionPersistence` 服务；`workspaceRegistry` 现在是**必需的能力**（没有它就无法按名匹配或导出任何会话，插件会跳过导出并报告），存在 `sessionProjectionCache`（可选注入）时导入完成即预热投影缓存，同时设置页用它零 I/O 地读出会话标题。

## 配置项

配置就是 profile 里 `session-sync` 这一行的 Cordis Config：所有用户可改字段都是「活引用」（`.volatile()`），harness 把每次设置写入提交进这些引用并持久化到 profile patch 文档。字段表：

| 字段 | 含义 |
|---|---|
| `startupSyncDelayMs` | 启动后到首次自动周期的延迟（毫秒，默认 3000）。部署项：它不在设置页里。 |
| `enabled` | 自动同步开关；开启时 `remote` 必填。关闭后不执行定时同步，但保留 `remote` 时仍可手动同步，会话行菜单项照常显示。 |
| `remote` | Git 远端地址（SSH）。凭据来自 `~/.ssh`。 |
| `branch` | 同步分支；默认 `main`。 |
| `intervalMinutes` | 自动同步间隔（分钟，最小 1，默认 5）。 |
| `cleanup` | `{ enabled, periodHours, keepCommits }`：定期 git 空间清理开关、清理周期（小时，最小 1，默认 24）、保留的最近提交数量（最小 1，默认 200）。 |

**同步集合不是配置项**，它是数据：设置在设置页里只读展示，写入入口只有会话行菜单（以及设置页集合行 hover 出的「…」菜单里的「移除同步 / 删除会话」）。

节奏：启动 `startupSyncDelayMs` 后一个自动周期，之后每 `intervalMinutes` 一次。**用户点「同步会话」会立刻触发一个周期**（单飞守卫），所以本机是即时的，对端看到它取决于对端的 `intervalMinutes`。清理在每次成功周期之后检查一次到期，外加设置页的立即清理按钮。

## 待匹配工作区

导入前先按名匹配。落不进去的会话不会消失，它们留在仓库里，并在设置页的「待匹配工作区」区列出（含该工作区下等待的会话数）。让它们落位的唯一动作是：**在本机用侧栏「添加工作区」建一个标题完全相同的工作区**，下一个周期会自动匹配并导入。改了名的工作区不会自动适配——这是刻意的，猜错位置会让会话永久挂错工作区。

## 安全姿态

- 插件不存储任何凭据：git 远端是你的 SSH 地址，key 在 `~/.ssh`。
- 机器路径永不进入仓库（导出时改写为工作区 key）。
- 写路由强制同源校验；状态与设置读取无副作用。
- 插件自己的 git 提交使用固定身份 `dsh-session-sync <dsh-moss-session-sync@localhost>`。

## 开发

```sh
pnpm install
pnpm test        # engine、format、selection、git、log、settings、service、routes、组合、配置写入、UI
pnpm typecheck
pnpm build       # 两个包的 tsc + 浏览器 bundle（lib/client.js）
```

设计与实现契约见 [`docs/spec/session-sync-v2.md`](docs/spec/session-sync-v2.md)。

### 关于第三方测试环境

已发布的 harness 客户端包只以浏览器 bundle 形式提供其 `/client` 运行时面（它们经 harness 模块表加载），第三方包无法在 Node 测试里导入 `SlotRegistry`、`createSnapshotStore` 或测试运行时。因此本仓库：

- 把小型快照存储引擎 vendor 进 `packages/session-sync/src/client/store.ts`（裁剪自 harness 的 MIT 源码并注明出处），并且
- 在 `packages/session-sync/tests/helpers.ts` 中用最小假件测试 slot 注册、locale 与 remote 失效路径。

真实 slot 核心行为由 harness 侧集成覆盖。

## 常见问题

- **刚发版后 `dsh plugin add` 报 404。** 全新版本在 registry 读路径上需要几分钟才可见。稍后重试即可；不要重复发布。
- **通过镜像安装报 `ERR_PNPM_FETCH_404`。** 给命令加 `--registry=https://registry.npmjs.org`，或等镜像同步。
- **pnpm 拒绝或询问刚发布的版本。** 这是 pnpm 的 `minimumReleaseAge` 延迟保护。放行该包或等过这个时间窗口。
- **Web GUI 起不来、或设置页里没有「同步」。** 浏览器半侧靠 harness 的模块表索引，索引键是**包名**，不是短名。确认两行都在：

  ```sh
  dsh --profile web-sync --dump-config | grep -A 2 -e session-sync -e ui-settings-sync
  ```

  Host 半侧与同步引擎此时可能完全正常，所以 `--dump-config` 看着没问题**不能**证明浏览器半侧已加载——唯一可靠的判据是浏览器控制台无错误、且设置页出现「同步」。
- **会话行菜单里没有「同步会话」。** 三种情况：没填远端；该会话不属于任何工作区；本机不持有该会话。设置页的集合树能看到集合本身。
- **另一台电脑上看不到某个会话。** 先看设置页的「待匹配工作区」：多半是那台机器没有同名工作区。在那里建一个同名工作区即可。
- **同步周期报 SSH 错误。** 插件用 `StrictHostKeyChecking=accept-new`，首次连接新主机仍需要你的 key 可用（先试 `ssh -T git@<host>`）。瞬时损坏由指数退避重试吸收；持续失败请看设置页的同步日志面板。
- **在一台电脑归档后，另一台仍能看到该会话。** 这是预期行为：归档已恢复为 DSH 默认的纯本机状态，不传播到其他设备，也不影响云端副本。
- **移除同步后本机还能打开聊天记录吗？** 能。移除同步只退出同步集合并清理云端当前副本；要删除本机记录请使用「删除会话」。
- **删除会话时提示会话正在运行/打开。** 先关闭该会话页面或等当前回合结束再删除；其他设备遇到同样情况会保留删除标记并自动重试。

## 已知限制

- 状态刷新为轮询（页脚每 60 秒 + 每次操作后 + 菜单打开时定向刷新）；harness 内的事件推送路径需要核心权限，故刻意不用。
- 设置改动由 harness 推送到已打开的设置页（config form 订阅 + `settings/document-updated`），无需刷新。
- 仅支持 SSH 远端；HTTPS + token 未实现。
- **重命名工作区不适配。** 任一方改名，名称就对不上，那些会话进入待匹配；仓库侧的 key 不变，产物不会搬动。
- **本机有多个同名工作区时不自动匹配。** 会留在待匹配里，需要你自行消除歧义（harness 允许不同路径共用同一显示标题）。
- 投影预热是 fail-soft 的：某次预热失败时该行暂时退回工作区名显示，点开会话或以后再次导入时会刷新。
- 冲突解决是整份二选一，不支持逐条合并。运行中的冲突会话只提示等待；空闲时打开冲突弹窗会临时禁用该会话输入，解决或关闭后恢复。选择云端覆盖本机前还需要关闭该会话页面，避免运行中的事件流被替换。
- 选择「仅占位图」时本机原图保留、云端与其他电脑收到占位图；其他电脑需要原图时需由原机器改选并发原图。尚未确认的图片会话不会同步，侧栏显示「待确认图片」。
- 删除会话使用长期保留的删除标记：旧版本插件可能仍产生旧行为；要让跨设备删除完整生效，请把所有设备升级到同一版本。删除标记不可撤销，同一会话删除后不能重新导入或重新加入同步；云端当前副本会被清理，历史 Git 提交中的副本仍需运行「清理 Git 空间」才会释放。
- 清理是历史重写：本地与远端的历史提交被丢弃（最新树保留）。若多台电脑几乎同时清理，`--force-with-lease` 会让后到者的强推失败并在下一周期重试，不会静默覆盖别人的新提交。
- 一个会话的同步记录上限 20 条（按时间保留最新），超出后最旧的记录不再显示。
- 若 harness 上游未来把会话同步并入核心 RPC，可以换回 RPC 原生变体，引擎无需改动。

## 许可证

MIT —— 见 [LICENSE](LICENSE)。

`packages/session-sync/src/client/store.ts` 中的快照存储引擎裁剪自采用 MIT 许可证的 DeepSeek Harness；浏览器 bundle（`lib/client.js`）在构建期内联了同样采用 MIT 许可证的 zustand、immer 与 clsx。上述上游版权声明与许可证文本见 [NOTICE](NOTICE)。
