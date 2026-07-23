# 评审 03 · 风险与回归

> 评审视角：一次性全站改造「不丢功能、不破坏现有行为」的风险与回归。
> 被审材料：`my_doc/switch-UI/redesign-plan.md`（下称 plan）、`my_doc/switch-UI/feature-inventory.md`（下称 inventory）。
> 核实方式：评审人亲自通读 `frontend/src` 与 `api/` 相关代码逐条验证，所有 `路径:行号` 为评审时真实行号。仅核对与风险相关的声明，非全文背书。

---

## 总体结论

方案的风险章节（R1~R16）与降级表（§6）质量高于一般水平，多数高危项（ChatPanel 双用途、persist 迁移、blob URL、i18n 门禁）已被识别且有对策；但**按当前文本直接实施仍不可控**：存在 ①plan 与 inventory 去向映射大面积冲突且未裁决、②至少 2 处功能承接遗漏（AddExistingSourceDialog、笔记批量上下文/默认值记忆）、③1 处与现状矛盾的静默行为变更（Switch 默认 full vs 现状 insights 优先）、④i18n「预留 key」策略与现有 Unused Key Detection 测试门禁直接冲突。补齐本文「必须补充的验收点」并裁决冲突项后，风险可降至可接受。

---

## 风险清单

分级：**高**＝不处理必然造成功能丢失/行为回退/测试红；**中**＝大概率出 bug 或体验回退；**低**＝边缘情况或文档一致性问题。

### A. 功能丢失风险

**A1【高】plan 与 inventory 去向映射大面积冲突，未声明哪些条目作废**

- 风险描述：实施者若按 inventory §5 执行会做出与 plan 相反的东西。冲突至少 8 处：
  - inventory #13「主题色 6 色点 新增」 vs plan §10 Q1「不做」；
  - inventory #17「仅洞察降为 hover/长按高级项（二期）」 vs plan R2「三态入口保留在 ⋯ 菜单与批量菜单」（plan 更优，但文本未说明取代关系）；
  - inventory #28「`/sources` drawer 化 + 旧 URL 301」、#29「`/sources/[id]` modal 化」、#53「播客全集 drawer」、#63「`/search` 并入 ⌘K modal + 301」、#71~75「设置/api-keys/转换/高级全部 drawer 化」 vs plan §10 Q2 与 §3.3~3.9「全部保留独立路由」；
  - inventory #45「开关态建议持久化（localStorage 按笔记本 id）」 vs plan §5.1 notebook-context-store「不 persist」。
- 证据：inventory `feature-inventory.md:420-534`（#13/#17/#28/#29/#45/#53/#63/#71-75）；plan `redesign-plan.md:497-502`（Q1/Q2）、§3.3~3.9、§5.1。
- 发生概率：高（两份文档都在 `switch-UI/` 下，执行者都会读）。影响：高（按错文档实施 = 大面积返工；或两人各执一份产生不一致实现）。
- 缓解措施：在 plan 头部显式声明「inventory §5 去向映射以本方案为准，以下条目作废：#13/#17/#28/#29/#45/#53/#63/#71~75」，或回写修订 inventory。
- 方案是否已覆盖：**否**。plan §10 只裁决了 Q1~Q3 三项，其余冲突条目未点名。

**A2【高】AddExistingSourceDialog 在 plan 中完全遗漏**

- 风险描述：plan 全文（含 §3.1(b)、§4 组件表、§5）无一处提及 `AddExistingSourceDialog`；§3.1(b) 只写「虚线添加按钮」。现状该对话框是「复用已有来源挂进笔记本」的唯一入口，若实施者只把虚线按钮接到 `AddSourceDialog`，此功能静默丢失。
- 证据：现状入口 `frontend/src/app/(dashboard)/notebooks/components/SourcesColumn.tsx:185-203`（「添加来源/添加现有来源」下拉）与 `:257-262`（对话框挂载）；inventory #21（`feature-inventory.md:445`）明确要求「保留，并入添加入口」；plan grep 无命中。
- 发生概率：中（inventory 有记录，细心的实施者会补上；但 plan 是唯一实施基线，遗漏即可能丢）。影响：高（功能丢失，且无测试兜底——该路径无单测）。
- 缓解措施：plan §3.1(b) 补一句「添加入口为下拉：新建（AddSourceDialog）/ 添加现有来源（AddExistingSourceDialog），二者均保留」；验收点见下文清单。
- 方案是否已覆盖：**否**。

**A3【高】笔记批量上下文与「默认值记忆」逻辑承接不显式，且其回归测试未列入测试清单**

- 风险描述：
  1. plan §3.1(d)14 只说「笔记上下文 toggle 逻辑保留」，未提**笔记批量**「全部加入/全部排除」（inventory #50 要求迁至 Studio 栏头「⋯」）；
  2. `sourceContextDefault`/`noteContextDefault` 的「批量结果作为后加载分页默认态」（#223/#915 的回归修复，`page.tsx:68-74`、`:106-124`）在新 `notebook-context-store` 的字段设计（§5.1 只列 `selections`/`stats`）中没有显式承接字段；
  3. 守护该逻辑的 `frontend/src/lib/utils/source-context.test.ts`（10+ 用例，含 `:73`「keeps later-loaded sources excluded after an exclude-all (regression for #915)」）未出现在 plan §7.1 的测试更新清单中——若实施者重写选择逻辑而不复用 `lib/utils/source-context.ts` 的纯函数，回归会静默发生（测试随文件删除/改写而消失）。
- 证据：`frontend/src/app/(dashboard)/notebooks/[id]/page.tsx:68-74,106-124`；`frontend/src/lib/utils/source-context.test.ts:14-105`；plan §5.1 store 表、§7.1 测试表（`redesign-plan.md:354-357,431`）。
- 发生概率：中。影响：高（#223/#915 是真实修过的用户级 bug，回归即复现）。
- 缓解措施：notebook-context-store 字段清单补 `sourceContextDefault`/`noteContextDefault`；明确要求「迁移必须复用 `source-context.ts` 纯函数，`source-context.test.ts` 原样保留全绿」；笔记批量菜单写入 §3.1(d)。
- 方案是否已覆盖：**部分**（§5.1 说 store「替代 page.tsx:63-93 的分散状态」，行号区间隐含包含了 :68-93 的默认值记忆，但未点名，无验收）。

**A4【高】Switch「开 = 默认 full」与现状默认模式矛盾，是未声明的行为变更**

- 风险描述：plan §3.1(b)8 规定 Switch「开 = 恢复上次 insights/full 模式，**默认 full**」。但现状「加入上下文」的默认模式是 **insights 优先**：`includedMode()` 有洞察返回 `'insights'`、无洞察才 `'full'`（`frontend/src/lib/utils/source-context.ts`，由 `source-context.test.ts:15-17` 锁定）。直接改成默认 full 会：①改变每个新来源的默认上下文构成；②显著放大默认 token 用量（ContextMeter 一上线就更好看地超标）；③使 `includedMode` 现有测试语义与新 UI 冲突。另外「恢复上次 insights/full」需要**额外记忆每来源关之前的模式**——现状 `contextSelections` 只存当前 mode，置 off 后上次模式即丢失；`notebook-context-store` 字段设计中无 `lastMode`。
- 证据：`frontend/src/lib/utils/source-context.test.ts:15-17`；plan `redesign-plan.md:105`（§3.1(b)8）、§5.1（:357）。
- 发生概率：高（按 plan 字面实施即发生）。影响：中-高（行为变更 + token 用量上升 + 测试语义冲突）。
- 缓解措施：二选一并写进方案——(a) 保持现状语义：Switch 开 = `includedMode(insights_count)`（insights 优先），与设计稿「默认 full」的出入在 §10 增列 Q4 裁决；(b) 确要默认 full，则明确标注为行为变更、同步改 `includedMode` 及其测试。无论哪种，store 增加每来源 `lastIncludedMode` 字段以支撑「恢复上次模式」。
- 方案是否已覆盖：**否**（R2 只缓解「仅洞察入口不丢」，未识别默认模式矛盾与 lastMode 存储缺口）。

**A5【中】Studio 无剧集详情入口，工作台场景看不到摘要/大纲/脚本**

- 风险描述：plan §3.6.3 说「`EpisodeCard` 完整版（详情 Dialog）保留给本页（/podcasts）」；§3.1(d)15 的 `StudioEpisodeCard` 只描述「点击唤起 PlayerBar」。inventory #57 要求「Studio 播客卡『详情』」。按 plan 字面，用户在工作台无法打开剧集详情（摘要/大纲/脚本三 Tab），须跳播客中心——与 G1「全程不离开工作台」目标抵触。
- 证据：`redesign-plan.md:123,205`；inventory `feature-inventory.md:491`。
- 发生概率：中。影响：中（功能可达性回退，非丢失）。
- 缓解措施：StudioEpisodeCard 「⋯」或点击标题增加详情 Dialog 入口（复用 EpisodeCard 的详情 Dialog 抽出为共享组件）。
- 方案是否已覆盖：**否**。

**A6【中】设置页「统一即时保存」是未列入风险清单的行为变更**

- 风险描述：现状 `SettingsForm` 是手动保存：`<form onSubmit>` + 保存按钮 `disabled={!isDirty}`（`SettingsForm.tsx:97,269-274`）。plan §3.7.4 改为「onChange 即调 API + toast，失败回滚控件值」。这引入：①`PUT /settings` 调用频率从「一次提交」变「每次变更」；②失败回滚与用户连续操作存在竞争（回滚覆盖用户刚改的另一字段）；③嵌入策略等带副作用选项（`ask/always/never`）误触即生效。方案把行为变更当「规范统一」一句带过，§9 风险表未收录。
- 证据：`frontend/src/app/(dashboard)/settings/components/SettingsForm.tsx:73-74,97,269-274`；plan `redesign-plan.md:221`。
- 发生概率：中。影响：中。
- 缓解措施：即时保存加 500~800ms 防抖合并、回滚仅还原失败字段、危险选项（嵌入策略变更）保留显式确认；§9 增列风险条目。
- 方案是否已覆盖：**否**。

**A7【低】`/advanced` 301 后 CommandPalette 导航项仍旧链**

- 风险描述：palette 导航第 8 项 `href: '/advanced'`（`CommandPalette.tsx:43`）。301 后可用但多一跳且名称/落地不符；同理任何外部书签。plan R13 提了 redirects，未提 palette 同步。
- 缓解措施：palette 该项 href 改 `/settings?tab=advanced`。
- 方案是否已覆盖：**部分**（R13 覆盖旧链接兼容，未覆盖 palette 直链更新）。

**A8【低】单来源聊天页（/sources/[id]）纳入外壳后的高度公式**

- 风险描述：现状该页 `flex flex-col h-screen`（`sources/[id]/page.tsx:27`）无 AppShell。纳入 TopNav（56px）后若保留 `h-screen`，总高 100vh+56px → 整页溢出/双滚动条。plan §3.4 只说「纳入新外壳」，未提高度改用 `calc(100vh - var(--topbar-h))` 或外壳统一约束。
- 发生概率：高（实施时必现，但属一眼可见的视觉 bug）。影响：低-中。
- 缓解措施：走查清单补「/sources/[id] 无双滚动条、聊天区可滚」。
- 方案是否已覆盖：**部分**（§2.2 有高度变量体系，但未点名此页迁移）。

**A9 已核实无虞的功能承接（列出以示覆盖）**

- 单来源聊天本体：plan §3.4 保留整页 + ChatPanel `contextType='source'` 分支（`ChatPanel.tsx:54,76` 默认值确认），R1 防污染有效。✅
- CommandPalette 命令组：导航 8/新建 3/主题 3/搜索与提问（`CommandPalette.tsx:35-57,115-131`）plan §3.5.1 明确保留。✅（唯见 A7）
- SessionManager：plan §3.1(c)10 保留为栏头图标，props 链（`ChatColumn.tsx:104-110`）不动。✅
- 来源批量上下文（来源三态批量）：plan §3.1(b)6 收进栏头「⋯」，对应现状 `SourcesColumn.tsx:164-184`。✅
- 来源轮询：`useSourceStatus` 条件轮询（`use-sources.ts:234-239`，`SourceCard.tsx:147`）row 变体复用，无叠加。✅
- 设置页 17 家 provider：plan「显示全部 17 家」与代码 `ALL_PROVIDERS` 恰好 17 个一致（`api-keys/page.tsx:85-89`）。✅ 但注意「17」是硬编码进方案的数字，日后增删 provider 文案会失真——建议验收写「与 ALL_PROVIDERS 长度一致」而非绝对数。
- EpisodeCard 详情弹层：/podcasts 页保留（见 A5 的工作台缺口）。

### B. 测试回归风险

**B1【高】`locales/index.test.ts` 的 Unused Key Detection 与 plan「预留 key」策略直接冲突**

- 风险描述：该测试除 key 集合相等外，还有第二个用例（`index.test.ts:36-67`）：**所有 en-US 叶子 key 必须在 `src/` 源码中被引用，否则测试红**。plan §6.3 写「i18n key `sourcesPanel.pagesCount` 等**已预留**」——预留而未被任何组件渲染的 key 会让 `npm run test` 直接失败。同理，§4.3 删除 `navigation.collect/process/create/manage` 四组 key 时：parity 用例管「14 locale 同步删」，但**反向（代码仍引用已删 key）两个用例都查不出**——`t()` 对缺失 key 静默渲染原始 key 字符串，只能靠走查发现。
- 证据：`frontend/src/lib/locales/index.test.ts:22-33,36-67`；plan `redesign-plan.md:397,344`。
- 发生概率：高（按 plan 字面「预留」即红）。影响：中（CI 红 + 删 key 残留引用静默劣化）。
- 缓解措施：①预留 key 不得先于消费代码合入（key 与引用同 PR）；②删除 key 前 `grep -r "navigation.collect" frontend/src` 类检查写入验收；③可给 i18n 配置 `missingKeyHandler` 或在走查清单加「界面无 raw key 渲染」目检项。
- 方案是否已覆盖：**部分**（§5.2 有先行同步与合并门禁，但未意识到 unused-key 用例对「预留」的阻断，也无删 key 的反向检查）。

**B2【中】`ChatColumn.test.tsx` 必然随 props 变更而破，方案已列但未给约束**

- 风险描述：现测试 mock `useNotes`/`useNotebookChat` 并按现 props（`contextSelections`/`sources`/`sourcesLoading`）渲染（`ChatColumn.test.tsx:34-62`）。contextStats 上收 store 后 props 签名必变。plan §7.1 已列「随结构改动更新」，但未约束「新测试必须保留 loading/正常两态断言」，有被简化删掉的余地。
- 方案是否已覆盖：**部分**。建议验收写明「更新而非删除，覆盖 loading 与渲染两态」。

**B3【中】`AppSidebar.test.tsx` 删除后，其覆盖的入口行为无等价承接测试**

- 现测试断言「展开渲染导航项/折叠切换/折叠态隐藏名称」三态（`AppSidebar.test.tsx:15-49`）。plan R12 说替换为 `TopNav.test.tsx`，但未列出 TopNav 必须覆盖的等价断言（头像菜单含主题/语言/退出、面包屑下拉可切换笔记本、搜索框触发 palette）。替换若只写冒烟，入口级回归失去最后一张网（这些路径无任何其他测试）。
- 方案是否已覆盖：**部分**（R12 有替换计划，无等价断言清单）。

**B4【低】其余测试的影响面核实**

- `use-modal-manager.test.ts`（URL modal 机制保留）、`config.test.ts`、`ConfirmDialog.test.tsx`（ConfirmDialog 保留）、`use-translation.test.ts`：机制不动，预期不破。✅
- `source-context.test.ts`：见 A3——**必须原样保留**，是 #223/#915 的唯一回归网，plan 未点名。
- 后端 pytest：plan 零后端改动成立（评审抽查的端点声明与 `api/routers/` 实际一致，如 podcasts generate/jobs/episodes、chat/context 等），跑一次全量即可。✅

### C. i18n 风险

**C1【高】** 见 B1（unused-key 门禁 vs 预留 key；删 key 反向无检查）。

**C2【中】既有硬编码是「词级拼接模板」，修复方式与 plan 自己的 D10 规范打架**

- `CollapsibleColumn` 的硬编码是 `` `Expand ${collapsedLabel}` `` / `` `Collapse ${label}` `` 这类英文模板拼接（`CollapsibleColumn.tsx:42,54,83,89` 附近，评审已核实 `aria-label` 与 Tooltip 文案）。plan §5.2.4 自己规定「整句插值不做词级拼接」。修复必须用带插值的整句 key（如 `collapseColumn: 'Collapse {label}'`），且 14 个 locale 各自语序不同——工作量与审校量被 §5.2.5「顺手清 3 处」低估。`ContextIndicator.tsx:41,49`、`navigation-store.ts:63,67`（'Back to Sources' ×2）已核实属实。
- 方案是否已覆盖：**部分**（列了还债清单，未给整句 key 规范落地的验收）。

**C3【低】14 locale 机翻占位质量**

- 目录核实为 14 个（en-US/zh-CN/zh-TW/ja-JP/de-DE/ru-RU/fr-FR/es-ES/it-IT/pl-PL/pt-BR/tr-TR/ca-ES/bn-IN），fallback en-US（`i18n.ts:11`）。新增分组 9+ 个（topNav/notebookTabs/sourcesPanel/contextMeter/chatPanel/studio/player/home/moreMenu）×14 语言，机翻占位在 bn-IN/ca-ES 等小众语言几乎无人校对，「人工校对」无验收标准。
- 缓解：§5.2.6 的 zh-CN/de-DE 截断走查很好，建议补「机翻占位 key 清单随 PR 附出，发布前由发布人勾选」。
- 方案是否已覆盖：**大部分**。

### D. 状态 / persist 迁移风险

**D1【中】`mobileActiveTab` 放进 persisted store 是静默行为变更**

- 现状是组件 `useState`，每次挂载默认 `'chat'`（`page.tsx:60`）。plan §5.1 把它加进 `notebook-columns-storage`（persist）。后果：①移动端刷新后停留在上次 tab 而非对话——改变现有行为；②该值全局共享、不按笔记本分键，A 笔记本翻到「资料」后进 B 笔记本也停在「资料」。是否 persist 应显式决策；若 persist 需 `partialize` 排除或按 notebookId 分键。
- 方案是否已覆盖：**否**。

**D2【中】`sn.lastNotebookId` 与 `recent-notebooks-store` 双事实源**

- plan §3.2.1 智能落地读写 localStorage 裸键 `sn.lastNotebookId`；§5.1 又有 persisted `recentIds`（去重 cap 8，首位即最近）。两处各写各的，删除笔记本清键逻辑（§3.2 验收要求删后清 `sn.lastNotebookId`）也要同步清 recentIds，否则 TabsBar 与落地互相矛盾。
- 缓解：智能落地改为读 `recent-notebooks-store` 首位，废弃裸键；或显式声明二者同步写。验收加「删除当前笔记本后，落地与 tabs 首位都不指向已删 id」。
- 方案是否已覆盖：**部分**（R16 覆盖了 404 死循环，未覆盖双事实源一致性）。

**D3【低】columns-store v2 迁移本身已核实可行**

- 现 store 无 version 字段（`notebook-columns-store.ts:13-26`，默认视为 0），`notesCollapsed` → `studioCollapsed` + `version: 2` + `migrate()` 是标准做法。注意 `migrate()` 必须**保留** `sourcesCollapsed` 原值并映射 `notesCollapsed→studioCollapsed`，同时容忍旧持久化里多余字段。R7 覆盖。✅

### E. 运行时风险

**E1【中】同集音频可能双下载；PlayerBar 常驻后 revoke 时机变化**

- 现状 `EpisodeCard` 的 effect cleanup 在卸载/换集时 revoke（`EpisodeCard.tsx:200-204`），且直接从 localStorage 裸读 token（`:165-176`）。改造后：①`usePodcastAudio` 被 PlayerBar 与 EpisodeCard（详情 Dialog）共用，同集两处各自 fetch → 音频文件（可达数十 MB）双下载、双 blob；②PlayerBar 跨路由常驻，不再随页面卸载，revoke 完全依赖切集/关闭的显式调用——R8 提了 revoke 但**未提双下载与共享缓存**（player-store 已设计 `peaksCache` 却无 audioUrl 缓存语义）。
- 缓解：audioUrl 只由 player-store 持有（single source），EpisodeCard 详情 Dialog 若同集复用现有 URL；切集/关闭时统一 revoke 并在 store 置空。
- 方案是否已覆盖：**部分**（R8 有 revoke，无双下载防护与 token 读取收口——建议顺带改走 `useAuthStore` 而非裸解析 localStorage）。

**E2【中】工作台新增常驻后台轮询，方案无预算说明**

- 现状只有 /podcasts 页轮询（`use-podcasts.ts:42-59`，活跃时 15s）。改造后 Studio 面板 + `PodcastInlineCard` 常驻工作台，有活跃任务期间主页面每 15s `GET /podcasts/episodes`；§3.5.3 搜索页播客分组「前端按标题过滤 episode」也要拉全量 episodes 列表。TanStack Query 同 queryKey 多 observer 会去重，**不会轮询加倍**，但这是主页面从无到有的常驻流量，且 episodes 列表无分页（`GET /podcasts/episodes` 全量），集数多时是固定开销。
- 缓解：验收加「无活跃任务时 0 轮询（React Query devtools/Network 核实）」；长期建议后端 episodes 分页（已属方案外 issue）。
- 方案是否已覆盖：**否**（仅 R3 覆盖 token 接口，轮询面扩大未提）。

**E3【中】token 重建防抖与「即时联动」验收的张力**

- 已核实：每次 contextSelections 变化都会 `POST /chat/context` 全量重建（`useNotebookChat.ts:291-300` 的 effect 依赖 `buildContext`，`:173` 依赖 selections），这是重接口。plan R3 的 500ms 防抖正确，但 §3.1 验收锚点「Switch 拨动**即时**联动 ContextMeter 与对话 pill」需澄清：来源计数 N 即时、token 数 X 延迟 ≤500ms+接口耗时，否则实施者可能为「即时」放弃防抖。另外防抖必须放在「效应触发」层而非 buildContext 本体（`sendMessage` 内 `:217` 调用的是同函数，发送路径不能防抖）。
- 方案是否已覆盖：**大部分**（R3 有，验收锚点措辞需修）。

**E4【低】顶栏只读搜索框聚焦后 ⌘K 被现有监听跳过**

- palette 的 ⌘K 监听在目标为 INPUT/TEXTAREA/SELECT 时直接 return（`CommandPalette.tsx:76-83`）。顶栏搜索框是只读 input，聚焦它再按 ⌘K 不会唤起 palette——与「聚焦/⌘K 均打开」的验收期望有缝隙；且 palette 的 `open` 是组件内 `useState`（`:65`），「暴露 open()」需上收状态（store 或事件总线），方案未给机制。
- 缓解：只读框 onFocus/onClick 直接 open palette 并 blur；⌘K 跳过逻辑对只读 input 放行或顶栏框失焦后可用。走查补该组合键路径。
- 方案是否已覆盖：**部分**（R15 提了层级与键盘回归，未提此交互缝隙与 open 状态上收机制）。

### F. 移动端 / 响应式风险

**F1【中】固定栏宽在 1024–1439 档的算术未验证**

- 左 320 + 中 min-480 + 右 360 = 1160px > 1024。plan 靠「1024–1439 右栏默认折叠」解决（§2.2），但 1024 时左 320 + 中 480 = 800，剩 224px 给折叠竖条与间距尚可；**768–1023 双抽屉**与 **<768 tabs** 依赖 `useIsWideDesktop`/`useIsTablet` 新 hook 的断点定义与现有 `useIsDesktop`（lg=1024）的衔接，三处断点判断若不一致会出现「某宽度三栏与抽屉同时渲染」或「都不渲染」。现状 page.tsx 有「避免双挂载 ChatColumn」的 isDesktop 守卫（`page.tsx:56-57`），重构后守卫条件必须随断点体系同步改。
- 缓解：断点常量单一来源；走查矩阵四档宽度逐档核实「ChatPanel 单实例」（双挂载会导致双 session 拉取）。
- 方案是否已覆盖：**部分**（§2.2 有退化顺序与走查矩阵，未提 ChatPanel 单实例守卫这一具体回归点）。

**F2【低】移动端 PlayerBar mini 条与 tabs 的纵向空间**

- R6 已覆盖精简单行。补充：移动端浏览器 100vh 含地址栏问题（建议 `dvh`），方案未提；走查真机一次即可。

### G. 暗色模式风险

**G1【中】新增组件的暗色约束仅靠走查**

- token 层方案（提亮一档、indigo-500/12 叠加）合理且有 `.dark` 取值表，机制沿用 `.dark` class 与 themeScript 防闪烁（`app/layout.tsx:28` 核实存在）。但 PlayerBar 向上投影、`--shadow-player`、波形、amber/red 用量告警在暗底上的可读性无组件级约束，只能靠 §7.2 的浅色×暗色矩阵兜住。indigo-500 on zinc-900 的对比度是否 ≥4.5:1 需实测（indigo-500 #6366F1 on #09090B 约 4.6:1，贴线通过；用于正文级文字仍勉强）。
- 方案是否已覆盖：**大部分**（R14 + 走查矩阵；建议把「对比度实测数值」写进验收而非笼统 ≥4.5:1）。

### H. 文档一致性（低风险，影响执行）

- mockup 文件名：plan §3.2~3.10 与附索引引用 `mockups/notebooks-list.png`、`sources.png` 等；实际文件带序号前缀（`03-notebooks-list.png`、`04-sources.png`…）。按名索骥会找不到。
- plan §3.1(a)2 说头像菜单「迁移自 AppSidebar.tsx:319-376」——该区间实为 ThemeToggle/LanguageToggle/登出（评审核实 `AppSidebar.tsx:319-376`），头像菜单本体是新增；措辞无碍实施，仅备注。
- 设置页「17 家」为硬编码数字（见 A9），建议改相对表述。

---

## 必须补充进方案的验收点清单

1. **功能承接**：工作台左栏添加入口同时含「新建来源（三步向导）」与「添加现有来源（AddExistingSourceDialog）」，后者挂接/刷新行为与现状一致（A2）。
2. **批量上下文**：Studio 栏头「⋯」含笔记「全部加入/全部排除」；#223/#915 语义不变——批量操作后，后续分页加载的来源/笔记遵循批量默认态；`source-context.test.ts` 原样保留并全绿（A3）。
3. **Switch 默认模式**：裁决并写明「开 = insights 优先（现状）还是 full」，store 增加每来源 `lastIncludedMode` 支撑「恢复上次模式」；对应 `includedMode` 测试同步裁决（A4）。
4. **Studio 详情**：工作台播客卡可打开剧集详情（摘要/大纲/脚本），与 /podcasts 页同一 Dialog 实现（A5）。
5. **设置即时保存**：防抖合并、失败仅回滚失败字段、嵌入策略变更保留显式确认；连续改 5 个字段 PUT 次数 ≤2（A6）。
6. **palette 同步**：导航项 `/advanced` 更新为 `/settings?tab=advanced`；顶栏只读搜索框聚焦态下 ⌘K 行为明确并走查（A7/E4）。
7. **i18n 门禁**：新增 key 与消费代码同 PR（无预留 key）；删除 key 前全局引用 grep 截图/记录附 PR；走查目检「界面无 raw key 字符串」（B1/C2）。
8. **测试等价**：`TopNav.test.tsx` 覆盖：头像菜单含主题/语言/设置/登出、面包屑下拉切换笔记本、搜索框触发 palette；`ChatColumn.test.tsx` 更新但保留 loading/渲染两断言（B2/B3）。
9. **persist**：明确 `mobileActiveTab` 是否 persist（建议不 persist 或 partialize 排除）；columns-store v2 migrate 单测一条：旧 `{sourcesCollapsed:true, notesCollapsed:true}` 迁移后两值保留且键名更新（D1/D3）。
10. **最近笔记本**：`sn.lastNotebookId` 与 recent-store 合一；验收「删除当前笔记本后，`/` 落网格且 tabs 首位正确」（D2/R16）。
11. **音频**：同一 episode 在 PlayerBar 与详情 Dialog 不双下载（Network 面板 1 次请求）；切集/关闭后旧 blob URL 已 revoke（E1）。
12. **轮询预算**：无活跃任务时工作台 0 定时请求；有活跃任务时 episodes 轮询唯一（不被 InlineCard/Studio 双 observer 放大）（E2）。
13. **token 联动措辞**：验收改为「计数即时、token ≤1s 内更新」，发送路径不经过防抖（E3）。
14. **断点守卫**：1024/768 两档核实 ChatPanel 单实例（无双 session 拉取）；/sources/[id] 纳入外壳后无双滚动条（F1/A8）。
15. **暗色对比度**：indigo on 深底实测对比度数值记录（正文级元素必须 ≥4.5:1）（G1）。

---

## 结论

**按当前方案文本直接实施：不可控；补完上述裁决与验收点后：可控。**

方案的骨架（零后端、降级表、R1~R16、测试门禁思路）是扎实的，评审核实的关键技术声明（17 家 provider、ChatPanel 双用途分支、blob URL 现状、columns-store 无版本号、14 locale 与双测试用例、手动保存现状、buildContext 触发链）绝大多数与代码事实相符。真正的缺口集中在三处：**plan 与 inventory 的映射冲突未清账（A1）**、**两处功能承接遗漏 + 一处与现状矛盾的默认模式变更（A2/A3/A4）**、**「预留 i18n key」与现有 unused-key 测试的硬冲突（B1）**。这三类问题都能在一轮文档修订内关闭，不需要推翻设计；建议在修订 plan v1.1 后进入实施。
