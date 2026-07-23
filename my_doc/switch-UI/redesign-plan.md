# Sunrise Note UI 重设计 · 整体设计方案与代码改造方案

> 版本：v1.0（实施基线） · 状态：待评审
> 设计定稿基准：`my_doc/switch-UI/mockups/workbench.html`、`mockups/01-workbench-light.png`、`mockups/02-workbench-dark.png`（三栏 indigo 工作台）
> 设计依据：`my_doc/switch-UI/draft/` 00~10 号草稿文档（决策 D1~D10、组件映射、i18n 清单均以其为准；与定稿 mockup 冲突处以 mockup 为准，见 §10「待确认」）
> 代码基线：`frontend/`（Next.js 16 + React 19 + Tailwind v4 + shadcn/ui + Zustand + TanStack Query），行号引用以 `my_doc/switch-UI/draft/01-current-state-audit.md` 审计时为准

---

## 1. 目标与范围

### 1.1 目标

按已定稿设计（`mockups/*.png`）**一次性完成全站 UI/交互改造，不分期交付**。以「笔记本工作台」为枢纽，达成 draft/00 §1.3 的五个可检验目标：

| # | 目标 | 检验方式 |
|---|------|---------|
| G1 | 导入 → 提问 → 产出全程不离开工作台 | 核心路径 0 次路由跳转 |
| G2 | 上下文构成与 token 用量随时可见、一键可控 | 左栏用量卡片 + 对话区 pill，1 次点击开关来源 |
| G3 | 所有长任务进度在场（转录/嵌入/播客） | 进度卡片常驻对应栏位，无需刷新 |
| G4 | 播客收听不中断 | 全局播放器常驻底部，跨路由存活 |
| G5 | 全部文案走 i18n | `frontend/src/lib/locales/` 全部语言目录无硬编码文案 |

### 1.2 范围内（本次改造）

- 全局外壳：顶栏 + 笔记本 tabs + 三栏工作区 + 底部全局播放器（替换左侧边栏导航）。
- 全部页面（逐页方案见 §3）：笔记本工作台、笔记本列表、来源库、来源详情、询问与搜索、播客、设置（含 api-keys）、转换、高级、登录。
- 视觉 token 全量替换（indigo 体系 + 暗色同步）、i18n 新增 key 全 locale 同步、既有硬编码英文债清理。
- 既有组件测试（Vitest）同步更新。

### 1.3 范围外（明确不做）

- **零后端改动**（结论与降级方案见 §6）。播客阶段进度上报、episode.notebook_id、来源 metadata、反馈表、分享模型等均作为独立后端需求另行提 issue，不阻塞本方案。
- 笔记本聊天改流式（现状 `chatApi.sendMessage` 非流式，见 draft/01 §7.3）——属独立技术债，本次不动。
- 笔记 tags、引用页码定位、真实协作分享——无数据支撑，UI 不留假入口（降级见 §6）。

---

## 2. 设计基线

### 2.1 视觉 token（唯一取值来源：draft/04-design-tokens.md）

| 项 | 取值 | 落地位置 |
|---|---|---|
| 主色 | indigo-600 `#4F46E5`（浅色）/ indigo-500 `#6366F1`（暗色） | `frontend/src/app/globals.css:52` `--primary` |
| 页面底色 | `#F5F5F7`（浅色）/ `#09090B`（暗色） | `globals.css` `--background` / 新增 `--color-page` |
| 卡片 | 纯白 `#FFFFFF`（浅色）/ `#18181B`（暗色） | `--card` |
| 圆角 | `--radius: 0.75rem`（12px，现状 `globals.css:45` 为 0.65rem） | shadcn 公式自动派生 sm/md/lg/xl，组件类名零改动 |
| 品牌浅底 | indigo-50 `#EEF2FF`（chip/选中）/ indigo-100 `#E0E7FF`（用量卡/次级按钮） | 新增 `--brand-soft` / `--brand-softer` |
| 中性灰 | zinc 系（主文字 zinc-900 / 次要 zinc-500 / 弱化 zinc-400） | `--foreground` / `--muted-foreground` 等 |
| 语义色 | 成功 emerald-600 / 警告 amber-600 / 错误 red-600 / **进行中 = 品牌 indigo**（不另用蓝色） | 新增 `--success`/`--warning`/`--info` 系列 |
| 阴影 | 卡片 `0 1px 2px rgb(16 24 40/4%), 0 1px 3px rgb(16 24 40/6%)`；播放器向上投影 | 新增 `--shadow-card`/`--shadow-player` 等 |
| 字体 | 系统字体栈补中文回退（PingFang SC / 雅黑 / Noto Sans SC），不引入 webfont | `globals.css:7-8` 字体栈扩展 |

机制不变：沿用 shadcn CSS 变量体系与 `.dark` class 策略（`frontend/tailwind.config.ts:10`），只换 `:root`（`globals.css:44-77`）与 `.dark`（`globals.css:79-111`）取值并新增品牌 token，组件代码零改动换肤。暗色模式与浅色同步交付，主色提亮一档、浅底改 `indigo-500/12`、`indigo-500/20` 透明度叠加（对照 `mockups/02-workbench-dark.png`）。

### 2.2 全局 chrome（布局唯一来源：draft/03-layout-system.md + 定稿 mockup）

```
┌────────────────────────────────────────────────────────────┐
│ A. TopBar        h=56px  白底下边框  sticky z-20            │
│ B. NotebookTabs  h=44px  同底色下边框（仅笔记本上下文显示） │
│ C/D/E. 三栏      左 320px ｜ 中 flex-1(min 480px) ｜ 右 360px│
│ F. GlobalPlayer  h=64px  fixed bottom z-30（无播放时不渲染）│
└────────────────────────────────────────────────────────────┘
```

- 高度用 CSS 变量统一管理：`--topbar-h: 56px`、`--notebook-tabs-h: 44px`、`--player-h: 64px`（draft/03 §1）。常态 chrome 100px，播放中 164px。
- 页面不整页滚动，三栏各自内部滚动（沿用现状 `h-screen overflow-hidden`）。
- 栏折叠沿用 `CollapsibleColumn`（48px 竖条），右栏补齐镜像 + 进行中任务计数徽章；折叠状态 persist 迁移见 §5。
- 响应式退化顺序：≥1440 完整三栏 → 1024–1439 紧凑三栏（右栏默认折叠）→ 768–1023 单栏 + 左右 overlay 抽屉 → <768 单栏 tabs（资料/对话/产出，默认对话），播放器收缩为单行 mini 条（draft/03 §5）。
- z-index 常量化（draft/03 §6 表），新增浮层只从常量表取值。

---

## 3. 页面级改造方案（核心）

> 每页给出：现状文件 → 视觉/交互改造点 → 组件处置（新增/改造/废弃）→ 对应 mockup。组件总表见 §4，此处只列与该页直接相关的处置。

### 3.1 笔记本工作台 `/notebooks/[id]`（主战场）

**对应 mockup**：`mockups/01-workbench-light.png`、`mockups/02-workbench-dark.png`（基准 HTML：`mockups/workbench.html`）

**现状文件**：

- 页面：`frontend/src/app/(dashboard)/notebooks/[id]/page.tsx`（桌面三栏 `:215-263`，移动端 tabs `:152-212`，contextSelections `:63-75`）
- 栏组件：`frontend/src/app/(dashboard)/notebooks/components/` 下 `SourcesColumn.tsx`、`NotesColumn.tsx`、`ChatColumn.tsx`、`NotebookHeader.tsx`
- 卡片与公共件：`frontend/src/components/sources/SourceCard.tsx`、`frontend/src/components/common/ContextToggle.tsx`、`ContextIndicator.tsx`、`frontend/src/components/source/ChatPanel.tsx`、`MessageActions.tsx`、`ModelSelector.tsx`、`SessionManager.tsx`、`frontend/src/lib/utils/source-references.tsx`、`frontend/src/components/notebooks/CollapsibleColumn.tsx`
- 外壳：`frontend/src/components/layout/AppShell.tsx:12`、`AppSidebar.tsx`、`frontend/src/app/(dashboard)/layout.tsx`

本页改造为**一次性交付清单**（draft/10 §6 的 Phase 1~4 合并，去掉分期，执行批次见 §8）：

**(a) 全局外壳与导航**

1. `AppShell` 重构为纵向 flex 骨架：`<TopNav />` + `<NotebookTabsBar />` + `<main>` + `<PlayerBar />` 挂载点（draft/03 §1 骨架代码）；去掉 `<AppSidebar />`。
2. 新增 `TopNav`：logo + 面包屑「笔记本 / {当前笔记本名}⌄」（点击展开笔记本切换下拉，复用 `useNotebooks`）+ 中央只读搜索框（聚焦/⌘K 打开 `CommandPalette`，kbd 角标沿用 `AppSidebar.tsx:303-317` 的平台检测）+ 分享按钮（降级：仅复制链接，见 §6.5）+ 头像菜单（主题/语言/设置/模型与 API Keys/转换/高级/退出登录，迁移自 `AppSidebar.tsx:319-376`）。
3. 新增 `NotebookTabsBar`：最近笔记本 tabs（emoji + 名称 + 来源数徽标，active 白底胶囊 + 2px indigo 指示条），右侧「+ 新建笔记本」复用 `useCreateDialogs()`；仅 `/notebooks/*` 路由显示。
4. `NotebookHeader` 从页内移除：名称进入面包屑与当前 tab；归档/删除迁入当前 tab「⋯」下拉；重命名走 Dialog（InlineEdit 能力保留）。
5. `SetupBanner` 保留，位置改为 TopNav 下方通栏。

**(b) 左栏 · 资料 Sources**（规格：draft/05）

6. `SourcesColumn` 改造：标题「资料 Sources {count}」；批量上下文菜单（`SourcesColumn.tsx:164-184`）收进栏头「⋯」；底部追加 `<ContextMeter />`（mt-auto 固定）；列表区保留无限滚动（`SourcesColumn.tsx:209`）。
7. `SourceCard` 改造为 row 变体（新增 `displayVariant?: 'row' | 'card'`，/sources 页保留 card）：三列「40×40 类型图标块 / 标题+状态行+元信息行 / Switch」；类型图标扩展为 PDF/网页/视频/音频/笔记五类（现状三种，`SourceCard.tsx:48-52`）；处理中显示 indigo 进度条「转录中 {p}%」（数据复用 `SourceCard.tsx:389-404` 的 `processing_info.progress` 轮询）；元信息行降级为「类型 · 相对时间」（见 §6.3）。
8. `ContextToggle` 改造：三态循环图标按钮 → shadcn `<Switch>`（开 = 恢复上次 insights/full 模式，默认 full；关 = off）；「仅洞察」入口保留在卡片「⋯」菜单与批量菜单；接口层三态数据结构不动（D4）。
9. 新增 `ContextMeter`：左栏底部用量卡片「已开启 N 个来源 · X tokens」+ 上下文窗口进度条「X / 32,000」，>85% 变 amber、>100% 变红（D5）；token 数来自 `buildContext`（`useNotebookChat.ts:163-172`），窗口上限走前端模型常量表（新增 `lib/utils/model-context.ts`，见 §6 附表）；数据经新 `notebook-context-store` 共享（§5）。

**(c) 中栏 · 笔记对话**（规格：draft/06）

10. `ChatColumn` 改造：标题「笔记对话」+ 副标题「回答均可溯源至已开启来源」；右上角紧凑上下文 pill「上下文：N 个来源 · X tokens」（数据源同 ContextMeter，现状 `ChatColumn.tsx:36-66` 的 contextStats 上移）；`SessionManager` 入口保留为栏头图标。
11. `ChatPanel` 改造（**双用途警告**：同被 `/sources/[id]` 复用，以下全部按 `contextType==='notebook'` 分支，`ChatPanel.tsx:54`）：
    - 引用渲染：`source-references.tsx:50` 的解析结果渲染为行内上标角标 ①②③（新增 `renderCitationBadges()`，旧函数保留兼容），消息末尾聚合来源 chips 行（无页码 locator，见 §6 附表）——新增 `components/chat/Citation.tsx`。
    - 消息操作行：`MessageActions` 保留复制/存为笔记，新增赞/踩（降级：仅 toast，见 §6.4）；用户气泡补时间戳。
    - 输入框上方新增 `FollowupChips`（2-3 个追问建议，前端启发式生成，见 §6 附表）。
    - 消息流内嵌 `PodcastInlineCard`（当前笔记本有活动播客任务时显示，与 Studio 进度卡共享数据源）。
    - 输入区：placeholder 改「基于本笔记本内容提问…（/ 生成播客）」，支持斜杠命令唤起 `GeneratePodcastDialog`；`ModelSelector` 收紧为 `h-7 text-xs` 紧凑 pill；发送按钮改 36px 圆形 indigo。
12. `ContextIndicator` 废弃：功能由 ContextMeter + 对话栏 pill 取代（其 `:41,49` 硬编码英文债随之消除）。

**(d) 右栏 · 产出 Studio**（规格：draft/07）

13. 新增 `StudioPanel` 取代 `NotesColumn` 成为第三栏：栏头「产出 Studio {count}」；三个入口「🎧 生成播客（主）/ 📝 新建笔记（次）/ ＋更多能力（虚线，下拉：内容转换规则 → /transformations、播客模板 → /podcasts?tab=templates、高级工具 → /settings?tab=advanced）」；pill tabs「全部/播客/笔记」带计数；列表排序：进行中播客置顶，其余按 updated 倒序混排。
14. `NotesColumn` 的笔记列表渲染、`NoteEditorDialog`、删除确认全部迁入 StudioPanel「笔记」tab（`NotesColumn.tsx:137-211`），笔记上下文 toggle 逻辑保留。
15. 新增 `PodcastProgressCard`（Studio 版，四阶段「大纲/脚本/语音/混音」环形进度卡）与 `StudioEpisodeCard`（紧凑音频卡：播放钮 + 波形 + 时长 + 倍速，点击唤起 PlayerBar）；进度数据降级方案见 §6.1；播客列表降级见 §6.2。
16. `GeneratePodcastDialog` 保留，由 Studio 与聊天斜杠命令触发，支持 `notebook_id` 预填（类型已支持，`frontend/src/lib/types/podcasts.ts:72`）。

**(e) 底部全局播放器**（规格：draft/07）

17. 新增 `PlayerBar`（fixed bottom，h-16，z-30）：播放/暂停 + 集名/播客名 + `AudioWaveform`（点击 seek，peaks 由 Web Audio 解码提取并缓存，失败降级为纯进度条）+ 时间码 + 倍速（0.75–2.0）+ 关闭；仅 `player-store.currentEpisode` 非空时渲染。
18. 音频加载从 `EpisodeCard.tsx:150-205` 抽取为 `usePodcastAudio(episode)` hook（含 Bearer 鉴权 fetch → blob URL），PlayerBar 与 EpisodeCard 两处共用；切集 revokeObjectURL 防泄漏。

**(f) 移动端与响应式**

19. `page.tsx:152-212` 移动端 tabs 顺序改为「资料/对话/产出」，默认激活「对话」；`mobileActiveTab` 状态上收 columns-store（§5）。
20. 桌面三栏宽度从 `basis-1/3` 改为固定 px + flex-1（320 / flex-1 min-480 / 360），去掉 `page.tsx:255` 的负边距 hack；平板档双抽屉用 shadcn `Sheet`；`use-media-query.ts` 新增 `useIsWideDesktop`/`useIsTablet`。

**验收锚点**：栏序 资料/对话/产出；Switch 拨动即时联动 ContextMeter 与对话 pill；引用角标点击打开来源 modal 行为不回退；移动端三 tab 可用。

### 3.2 笔记本列表 `/notebooks`

**对应 mockup**：`mockups/notebooks-list.png`（及同名 .html）

**现状文件**：`frontend/src/app/(dashboard)/notebooks/page.tsx`（本地过滤 `:23-45`，搜索框 `:62-71`）、`components/NotebookList.tsx`、`NotebookCard.tsx`、`NotebookDeleteDialog.tsx`

**改造点**（规格：draft/09 §1）：

1. 落地逻辑改「智能落地」：`frontend/src/app/page.tsx:4` 与 `frontend/src/app/(dashboard)/page.tsx:4` 的无条件 `redirect('/notebooks')` 改为——localStorage `sn.lastNotebookId` 存在且 `GET /notebooks/{id}` 200 → `router.replace` 进工作台；否则落网格页。进入工作台时写入该键，删除当前笔记本后清除。
2. 网格页升级为「全部笔记本」管理视图：白卡网格（emoji 32px + 名称 + 「{n} 来源 · {m} 笔记」+ 相对时间），hover 浮出归档/删除幽灵按钮；「新建笔记本」虚线卡固定网格首位；归档区折叠排「▸ 已归档 (n)」；页头搜索过滤沿用现状逻辑。
3. 视觉对齐 token：卡片 12px 圆角、层级 1 阴影、indigo 主按钮。

**组件处置**：改造 `notebooks/page.tsx`、`NotebookList`（卡片网格样式）、`NotebookCard`（hover 操作、meta 行）；新增无（复用 `CreateNotebookDialog`）。

### 3.3 来源库 `/sources`

**对应 mockup**：`mockups/sources.png`（及同名 .html）

**现状文件**：`frontend/src/app/(dashboard)/sources/page.tsx`（表格 `:296-418`，键盘导航 `:100-145`）

**改造点**：

1. 保留独立路由与表格能力（排序、键盘 ↑↓ 导航、无限滚动），定位「全部来源」管理页，入口收进头像菜单（原侧边栏「收集」入口）。
2. 视觉对齐：表格行改白卡列表或斑马线白卡容器，类型图标与左栏 SourceCard 图标体系一致（五类），「已嵌入」badge 改 emerald ✓ + 灰文字；页头补「+ 添加来源」主按钮（原入口在侧边栏「+ 新建」，随侧边栏退役需安置）。
3. 行点击行为保持跳 `/sources/[id]` 整页（现状如此；`openModal` 弹层在工作台内沿用，二者不冲突）。

**组件处置**：改造 `sources/page.tsx`（视觉 + 页头）；`SourceCard` 的 card 变体如被本页复用则同步换肤。

### 3.4 来源详情 `/sources/[id]`

**对应 mockup**：`mockups/source-detail.png`（及同名 .html）

**现状文件**：`frontend/src/app/(dashboard)/sources/[id]/page.tsx:28-77`、`frontend/src/components/source/SourceDetailContent.tsx`、`ChatPanel.tsx`（contextType='source'）

**改造点**：

1. **纳入新外壳**：现状是无 AppShell 的全屏页（draft/01 §1 指出的不一致），改造后与其他已登录页一致显示 TopBar（面包屑「笔记本 / 来源详情」），不显示笔记本 tabs 行；返回逻辑沿用 `navigation-store`。
2. 布局保持左内容右聊天（`lg:grid-cols-[2fr_1fr]`），视觉对齐 token：洞察卡/内容卡白卡 12px 圆角；`ChatPanel` 因双用途分支，本页**不出现**引用角标 chips/追问 chips/播客内嵌卡（见 §9 R1）。
3. 顺带修复 `navigation-store.ts:63,67` 的 "Back to Sources" 硬编码英文。

**组件处置**：改造 `sources/[id]/page.tsx`（外壳 + 视觉）、`SourceDetailContent`（卡片样式）；新增无。

### 3.5 询问与搜索 `/search`

**对应 mockup**：`mockups/search.png`（及同名 .html）

**现状文件**：`frontend/src/app/(dashboard)/search/page.tsx`（双 tab `:35-47`，URL 参数自动触发 `:117-131`，搜索结果仅 sources/notes `:92-94`）

**改造点**（规格：draft/09 §2）：

1. 顶栏搜索框为全局入口（聚焦/⌘K 打开 `CommandPalette`，其导航/创建/主题命令保留）；`Enter` 或「搜索 xxx」跳 `/search?q=` 完整结果页。
2. 页面本体：居中大搜索框（`max-w-2xl`，h-14，rounded-2xl，带 `?q=` 自动填入触发）；「搜索 / 提问 beta」由 tabs 改分段控件（URL `mode=` 兼容）；范围 chips（来源/笔记）+ 类型下拉（全文/语义，无嵌入模型禁用提示沿用）。
3. 结果分组：来源 / 笔记 / 播客三组（组标题 + 计数 badge + 「查看全部 →」）；结果项带类型图标、`<mark>` 命中高亮（indigo-100 底）、所属笔记本 chip（点击直达该笔记本工作台）、语义相关度 badge；播客分组为降级项（前端按标题过滤 episode，见 §6 附表），无结果分组整体隐藏。
4. 提问模式沿用 `StreamingResponse` 流式三阶段 + 「保存到笔记本」，回答卡引用样式与工作台一致。

**组件处置**：改造 `search/page.tsx`（hero 区 + 分段控件 + 分组渲染）、`CommandPalette`（暴露 open 供顶栏搜索框调用）；新增无。

### 3.6 播客 `/podcasts`（播客中心）

**对应 mockup**：`mockups/podcasts.png`（及同名 .html）

**现状文件**：`frontend/src/app/(dashboard)/podcasts/page.tsx`（未配置警告 `:38-46`）、`components/podcasts/EpisodesTab.tsx`、`TemplatesTab.tsx`、`EpisodeCard.tsx:141`、`EpisodeProfilesPanel.tsx`、`SpeakerProfilesPanel.tsx`

**改造点**（规格：draft/09 §3）：

1. 保留独立路由，定位「播客中心」= 跨笔记本全集 + 模板管理，与工作台 Studio（当前笔记本精选，受 §6.2 降级约束）互补；Studio「查看全部 →」跳 `/podcasts?notebook={id}`。
2. 剧集 tab 从状态分组卡片改为行式列表：播放钮（indigo 圆形）→ 标题 + 笔记本 chip → 状态区（生成中显示四阶段迷你进度，与 Studio 同一 `PodcastProgressCard` 组件；已完成显示时长 + 相对时间 + 迷你波形）→ 「⋯」菜单；新增笔记本/状态下拉过滤与滚动分页；统计 badge 行保留或收敛进状态下拉（以 mockup 为准）。
3. 播放行为：点击播放 → 写入 `player-store` 唤起底部全局播放器（替代 `EpisodeCard.tsx:421` 卡片内原生 `<audio>`）；`EpisodeCard` 完整版（详情 Dialog）保留给本页，音频加载改走抽出的 `usePodcastAudio`。
4. 模板 tab 原样保留（业务不动，视觉换肤）；未配置模型琥珀警告条沿用。

**组件处置**：改造 `podcasts/page.tsx`、`EpisodesTab`（行式列表 + 过滤）、`EpisodeCard`（复用 `usePodcastAudio`，原生 audio 移除）；新增 `StudioEpisodeCard` 供行内紧凑态复用。

### 3.7 设置 `/settings`（含 `/settings/api-keys`）

**对应 mockup**：`mockups/settings.png`（及同名 .html）

**现状文件**：`frontend/src/app/(dashboard)/settings/page.tsx`（`SettingsForm`）、`frontend/src/app/(dashboard)/settings/api-keys/page.tsx`（1448 行，凭证 CRUD/模型发现/默认模型指派）

**改造点**（规格：draft/09 §4）：

1. 统一「设置外壳」：新增左侧竖排锚点导航（`w-52`，sticky）+ 右侧内容区（`max-w-3xl`）。导航项：模型与 API Key（→ `/settings/api-keys`）、内容处理、嵌入与搜索、高级工具（后三项在 `/settings` 内锚点滚动，`IntersectionObserver` 高亮联动）。**两路由保留不合并**，旧链接不破。
2. `/settings`：`SettingsForm` 三张卡片（内容处理/嵌入与搜索/文件管理）业务逻辑不动，套用新卡片语言（白卡 12px、p-6、字段 Label 13px + h-10 控件 + focus indigo ring）；底部新增「高级工具」分区承接原 `/advanced` 两张卡片（见 §3.9）。
3. `/settings/api-keys`：**只换壳不重写业务**——凭证卡片、`CredentialFormDialog`、连接测试、模型发现注册、默认模型槽位（`:812-820`）、`EmbeddingModelChangeDialog` 全部复用；provider 列表改行式呈现（左 logo+名称、中状态「已配置 · n 模型/未配置」、右 管理/+添加），默认只显示已配置 + 常用 3 家，其余折叠「显示全部 17 家」；未配置任何模型时顶部琥珀引导条与 `SetupBanner` 逻辑对齐。
4. 保存策略统一即时保存（onChange 即调 API + toast「已保存」，失败回滚控件值 + 红色 toast）。

**组件处置**：新增 `components/settings/SettingsShell.tsx`（左侧锚点导航外壳）；改造 `settings/page.tsx`、`api-keys/page.tsx`（先拆 provider 行/凭证卡子组件再换壳，见 §9 R17）。

### 3.8 转换 `/transformations`

**对应 mockup**：`mockups/transformations.png`（及同名 .html）

**现状文件**：`frontend/src/app/(dashboard)/transformations/page.tsx`（双 tab `:45-75`）

**改造点**（规格：draft/09 §5.3）：

1. 保留独立路由；一级入口从侧边栏移除，改由工作台 Studio「＋更多能力」菜单（`/transformations?notebook={id}` 带来源笔记本上下文）与头像菜单进入。
2. 页面结构不变（转换规则 / 实验室），视觉对齐：规则卡片网格白卡化、实验室输入/输出双栏沿用 `max-w-5xl`；「保存为笔记」在带 `?notebook=` 时默认落到该笔记本。
3. 删除二次确认与「被引用次数」提示沿用现状。

**组件处置**：改造 `transformations/page.tsx`（视觉对齐 + URL 参数承接）；新增无。

### 3.9 高级 `/advanced`

**对应 mockup**：`mockups/advanced.png`（作为「高级工具」分区的视觉参照）

**现状文件**：`frontend/src/app/(dashboard)/advanced/page.tsx:22-23`（`SystemInfo` + `RebuildEmbeddings` 两张卡片）

**改造点**（规格：draft/09 §5.1）：

1. **取消独立页面**：两张卡片原样迁入 `/settings` 底部「高级工具」分区（左侧导航锚点联动）；重建索引的确认弹窗与进度展示不变。
2. `/advanced` 路由 301 重定向到 `/settings?tab=advanced`（`next.config.ts` redirects 或页内 `redirect()`），自动滚动到该分区并高亮左侧导航；旧链接兼容。

**组件处置**：改造 `settings/page.tsx`（新增分区）；`advanced/page.tsx` 改为重定向；`SystemInfo`/`RebuildEmbeddings` 组件保留迁移。

### 3.10 登录 `/login`

**对应 mockup**：`mockups/login.png`（及同名 .html）

**现状文件**：`frontend/src/app/(auth)/login/page.tsx`、`frontend/src/components/auth/LoginForm.tsx`（密码框 `:150-159`，成功跳转 `:49`，诊断卡 `:81-126`，版本信息 `:176-181`）

**改造点**（规格：draft/09 §6）：

1. 单卡片居中构图不变，视觉对齐 indigo 体系：页面底 `#F5F5F7`，卡片 `max-w-sm` 白底 16px 圆角 p-8；logo 40px + 产品名 + 新增 slogan 行「你的隐私优先 AI 研究助手」；密码框 h-11 带锁图标；登录按钮 h-11 实心 indigo + 加载态。
2. 右上角放 `LanguageToggle`（现有组件单独摆放）；底部版本/API 信息与连接失败诊断卡保留原逻辑、套新卡片样式。
3. 登录成功跳转接入 §3.2 智能落地逻辑（替代现状固定跳 `/notebooks`，`LoginForm.tsx:49`）；`authRequired=false` 自动跳过逻辑沿用（`:60-68`）。

**组件处置**：改造 `LoginForm.tsx`（视觉 + 跳转）；新增 i18n key `auth.slogan` 等。

---

## 4. 组件总表（新增 / 改造 / 废弃三合一）

> 沿用 draft/10 §1 映射表与附表，并按全页面视角补全列表页/设置页等视觉对齐项。所有新组件统一放 `frontend/src/components/` 按域分目录，文案全部走 `t()`。

### 4.1 新增（18 个组件/hook/store/util + 1 外壳）

| 名称 | 路径 | 用途 | 服务页面 |
|---|---|---|---|
| `TopNav` | `components/layout/TopNav.tsx` | 顶栏 56px：logo/面包屑/搜索框/分享/头像 | 全部已登录页 |
| `NotebookTabsBar` | `components/layout/NotebookTabsBar.tsx` | 笔记本 tabs 行 44px | 工作台、列表页 |
| `ContextMeter` | `components/notebooks/ContextMeter.tsx` | 上下文用量卡片 + 窗口进度条 | 工作台左栏 |
| `StudioPanel` | `components/notebooks/StudioPanel.tsx` | 右栏产出聚合（入口三按钮 + 过滤 tabs + 混合流） | 工作台右栏 |
| `Citation`（CitationBadge/SourceChip） | `components/chat/Citation.tsx` | 引用上标角标 ①②③ + 来源 chips 行 | 工作台中栏 |
| `FollowupChips` | `components/chat/FollowupChips.tsx` | 追问建议 chips | 工作台中栏 |
| `PodcastInlineCard` | `components/chat/PodcastInlineCard.tsx` | 聊天流内嵌播客进度卡（紧凑版） | 工作台中栏 |
| `PodcastProgressCard` | `components/podcasts/PodcastProgressCard.tsx` | 四阶段进度卡（full/inline 两形态） | 工作台、播客中心 |
| `StudioEpisodeCard` | `components/podcasts/StudioEpisodeCard.tsx` | 已完成播客紧凑音频卡（波形 + 倍速） | 工作台、播客中心 |
| `PlayerBar` | `components/player/PlayerBar.tsx` | 底部全局播放器 64px | 全局 |
| `AudioWaveform` | `components/player/AudioWaveform.tsx` | 波形渲染与点击 seek（失败降级进度条） | 播放器、音频卡 |
| `SettingsShell` | `components/settings/SettingsShell.tsx` | 设置页左侧锚点导航外壳 | 设置、api-keys |
| `usePodcastAudio` | `lib/hooks/use-podcast-audio.ts` | 鉴权音频 fetch → blob URL（自 EpisodeCard 抽取） | 播放器、EpisodeCard |
| `usePodcastProgress` | `lib/hooks/use-podcast-progress.ts` | job_status → 四阶段 stages 映射（含降级） | 进度卡两处 |
| `model-context` | `lib/utils/model-context.ts` | 模型 → 上下文窗口常量表（默认 32k） | ContextMeter、pill |
| `player-store` | `lib/stores/player-store.ts` | 全局播放状态（不 persist） | 全局 |
| `recent-notebooks-store` | `lib/stores/recent-notebooks-store.ts` | 最近笔记本 id 列表（persist，cap 8） | TabsBar、智能落地 |
| `notebook-context-store` | `lib/stores/notebook-context-store.ts` | contextSelections/stats 按 notebookId 上收共享 | 工作台三栏 |
| z-index 常量 | `lib/z-index.ts`（或 tailwind theme） | draft/03 §6 层级表常量化 | 全局 |

### 4.2 改造

| 组件/文件 | 改造要点 | 服务页面 |
|---|---|---|
| `components/layout/AppShell.tsx` | 去 AppSidebar，改纵向 flex 骨架，挂 TopNav/TabsBar/PlayerBar | 全部已登录页 |
| `components/layout/AppSidebar.tsx` | 导航/创建/主题/语言/登出逻辑迁入 TopNav 后**删除文件**（见 4.3） | — |
| `components/layout/SetupBanner.tsx` | 位置改 TopNav 下方通栏，样式不变 | 全部 |
| `components/common/CommandPalette.tsx` | 暴露 `open()` 供顶栏搜索框调用；结果分组对齐搜索心智 | 全局 |
| `app/(dashboard)/layout.tsx` | 外壳挂载调整（ModalProvider/CreateDialogsProvider 保留） | 全部 |
| `app/page.tsx`、`app/(dashboard)/page.tsx` | 智能落地重定向（`sn.lastNotebookId`） | 入口 |
| `notebooks/[id]/page.tsx` | 栏序 Sources-Chat-Studio、固定栏宽、移动 tabs 改名改序、去负边距 hack、contextStats 上收 store | 工作台 |
| `notebooks/components/SourcesColumn.tsx` | 标题/批量菜单/底部 ContextMeter/虚线添加按钮 | 工作台 |
| `components/sources/SourceCard.tsx` | row 变体三列布局、五类图标、Switch、状态行一行流 | 工作台、来源库 |
| `components/common/ContextToggle.tsx` | 三态循环 → Switch（三态保留在 ⋯ 菜单） | 工作台 |
| `components/common/ContextIndicator.tsx` | 功能被取代后删除（见 4.3）；删除前先清硬编码引用 | 工作台 |
| `notebooks/components/ChatColumn.tsx` | 标题区/副标题/上下文 pill；清理 `:25` 重复 `useNotes` | 工作台 |
| `components/source/ChatPanel.tsx` | 角标/chips/追问/内嵌播客卡/斜杠命令，全部按 contextType 分支 | 工作台、来源详情 |
| `components/source/MessageActions.tsx` | 新增赞/踩（toast 占位） | 工作台 |
| `lib/utils/source-references.tsx` | 新增 `renderCitationBadges()`，旧函数兼容 | 工作台 |
| `components/source/ModelSelector.tsx` | 收紧 `h-7 text-xs` 紧凑 pill | 工作台 |
| `notebooks/components/NotesColumn.tsx` | 列表渲染/编辑器/删除迁入 StudioPanel 后退役 | 工作台 |
| `notebooks/components/NoteEditorDialog.tsx` | 保留，触发方改 StudioPanel | 工作台 |
| `components/podcasts/EpisodeCard.tsx` | 音频加载改 `usePodcastAudio`，原生 `<audio>` 移除 | 播客中心 |
| `components/podcasts/GeneratePodcastDialog.tsx` | `notebook_id` 预填 + 生成后进度呈现衔接 | 工作台、播客中心 |
| `components/notebooks/CollapsibleColumn.tsx` | 右栏镜像（chevron 方向/Tooltip side）、进行中计数徽章、`:42,54,83,89` 硬编码英文 i18n 化 | 工作台 |
| `lib/stores/notebook-columns-store.ts` | `notesCollapsed`→`studioCollapsed` + persist version 2 migrate；新增 `mobileActiveTab` | 工作台 |
| `notebooks/page.tsx`、`NotebookList.tsx`、`NotebookCard.tsx` | 网格页视觉对齐 + hover 操作 + 虚线新建卡 | 笔记本列表 |
| `sources/page.tsx` | 表格视觉对齐 + 页头「+ 添加来源」 | 来源库 |
| `sources/[id]/page.tsx`、`SourceDetailContent.tsx` | 纳入新外壳 + 卡片视觉 | 来源详情 |
| `search/page.tsx` | hero 大框 + 分段控件 + 三组结果 | 搜索 |
| `podcasts/page.tsx`、`EpisodesTab.tsx` | 行式列表 + 过滤 + 四阶段迷你进度 | 播客中心 |
| `settings/page.tsx`（SettingsForm） | 设置外壳 + 高级工具分区 + 即时保存规范 | 设置 |
| `settings/api-keys/page.tsx` | 换壳：provider 行式列表 + 折叠；先拆子组件 | api-keys |
| `transformations/page.tsx` | 视觉对齐 + `?notebook=` 承接 | 转换 |
| `advanced/page.tsx` | 改为 301 → `/settings?tab=advanced` | 高级 |
| `components/auth/LoginForm.tsx` | indigo 视觉 + slogan + 语言切换 + 智能落地跳转 | 登录 |
| `lib/stores/navigation-store.ts` | `:63,67` 硬编码英文 i18n 化 | 来源详情 |
| `src/app/globals.css` | token 全量替换 + 品牌 token 新增 + 字体栈中文回退 | 全局 |

### 4.3 废弃

| 组件/文件 | 废弃理由 | 前置条件 |
|---|---|---|
| `components/layout/AppSidebar.tsx` | 侧边栏导航整体退役（D1） | TopNav 全部入口迁移完成且测试替换 |
| `lib/stores/sidebar-store.ts` | 侧边栏折叠状态不再有宿主 | AppSidebar 删除后确认无引用 |
| `components/common/ContextIndicator.tsx` | 功能由 ContextMeter + 对话栏 pill 取代 | ChatPanel 引用全部切换 |
| `notebooks/components/NotebookHeader.tsx` | 页内大标题区移除；重命名/归档/删除迁入 tab 「⋯」下拉 | 下拉内 InlineEdit 改名 Dialog 就绪 |
| `notebooks/components/NotesColumn.tsx` | 并入 StudioPanel | 笔记 tab 功能回归通过 |
| i18n `navigation.collect/process/create/manage` 四组 key | 侧边栏分组标题随侧边栏移除 | 全局搜索无引用后标记删除 |

---

## 5. 状态管理与 i18n

### 5.1 Zustand store 调整

| Store | 处置 | 要点 |
|---|---|---|
| `lib/stores/notebook-columns-store.ts` | **迁移** | `notesCollapsed` → `studioCollapsed`；persist name 不变（`notebook-columns-storage`），`version: 2` + `migrate()` 把旧值带入新字段（防老用户布局突变）；新增 `mobileActiveTab: 'sources'|'chat'|'studio'`（从 `page.tsx:60` 的 useState 上收） |
| `lib/stores/player-store.ts` | **新增** | `currentEpisode/audioUrl/status/currentTime/duration/playbackRate/peaksCache` + `play/pause/resume/seekTo/setRate/close`；**不 persist**（避免过期 blob URL）；单一 `<audio>` 实例由 PlayerBar 持有，store 只存状态 |
| `lib/stores/recent-notebooks-store.ts` | **新增** | `recentIds`（去重 cap 8，persist localStorage）；进 `/notebooks/[id]` 时 `pushRecent(id)`；TabsBar 取前 5 与 `useNotebooks` join；智能落地读取首位 |
| `lib/stores/notebook-context-store.ts` | **新增** | `selections`/`stats` 按 notebookId keyed（不 persist）；替代 `page.tsx:63-93` 与 `ChatColumn.tsx:36-66` 的分散状态，供 ContextMeter、对话 pill、ChatPanel 三处消费；`buildContext` 调用加 500ms 防抖（见 §9 R3） |
| `lib/stores/sidebar-store.ts` | **废弃** | 随 AppSidebar 退役删除 |
| `auth-store` / `theme-store` / `navigation-store` | **不动** | navigation-store 仅修硬编码 i18n |

### 5.2 i18n 新增 key 处理流程

语言资源：`frontend/src/lib/locales/` 下 **14 个语言目录**（en-US、zh-CN、zh-TW、ja-JP、de-DE、ru-RU、fr-FR、es-ES、it-IT、pl-PL、pt-BR、tr-TR、ca-ES、bn-IN），回退语言 en-US（`frontend/src/lib/i18n.ts:11`），一致性由 `frontend/src/lib/locales/index.test.ts` 的 key 集合相等测试兜底。

流程（每个新增 key 必走）：

1. **命名**：沿用 `模块.功能` 风格；新分组：`topNav.*`、`notebookTabs.*`、`sourcesPanel.*`、`contextMeter.*`、`chatPanel.*`、`studio.*`、`player.*`、`home.*`、`moreMenu.*`，及 `searchPage.*`/`podcasts.*`/`settings.*`/`auth.*` 的补充 key（完整清单见 draft/10 §5 与 draft/09 §9）。
2. **先行同步**：en-US + zh-CN 两个文件同 PR 补齐，禁止只加一个。
3. **其余 12 个目录**：机器翻译占位 + 人工校对；合并前 `index.test.ts` 必须全绿（任何 locale 缺 key 即失败）。
4. **插值规范**：数字用 `Intl.NumberFormat` 按 locale 格式化；整句插值不做词级拼接（中英混排标题如「资料 Sources」视为单一 key 整体取值，D10）。
5. **还债**：`ContextIndicator.tsx:41,49`、`CollapsibleColumn.tsx:42,54,83,89`、`navigation-store.ts:63,67` 的硬编码英文随改造一并 key 化。
6. **走查**：每个新增文案位至少在 zh-CN（最短）与 de-DE（最长）下各走查一次截断表现。

---

## 6. 前后端改动判定与降级方案

### 6.0 结论

**本次改造零后端改动。** 全部 UI 可用现有 API 落地（依据 draft/10 §4 缺口分析 A1~A13）；需要后端配合的能力一律按下表降级，后端增强（播客阶段进度、episode.notebook_id、来源 metadata、反馈表、分享模型）作为独立 issue 排期，不进入本方案范围。

### 6.1 降级：播客四阶段进度

- **缺口**：episode 仅有粗粒度 `job_status`（`types/podcasts.ts:1-9`）；commands 接口有 `progress: Dict` 字段（`api/routers/commands.py:27-34`）但播客流水线未写入阶段信息。
- **降级方案**：`usePodcastProgress` 按 job_status 映射——`running/pending` → 整体不确定进度（indeterminate），阶段行仅按 episode 已有字段（`outline`/`transcript`/`audio_url`）推断完成勾选；`completed` → 四阶段全 ✓；`failed` → 红色失败态。stages 数据结构预留，后端日后写入 `{stage, percent}` 时前端零改动升级。
- **用户可见影响**：生成中看不到「语音 45%」这类阶段名与百分比，只能看到「生成中」脉冲态；阶段勾选会在完成后一次性全部点亮，过程中可能长时间停在「大纲✓」。

### 6.2 降级：episode 无 notebook_id

- **缺口**：`listEpisodes()` 返回全部集，`PodcastEpisode` 无 `notebook_id`（`types/podcasts.ts:52-65`）；生成请求已支持 `notebook_id`（`:72`）但列表不可按笔记本过滤。
- **降级方案**：Studio 播客 tab 显示全部集，文案明示「全部播客」并提供「查看全部 → /podcasts」；生成成功后前端本地记录 episode→notebook 关联（localStorage）做有限的当前笔记本置顶。**不假装已过滤**（draft/10 R5）。
- **用户可见影响**：多笔记本用户在 A 笔记本的 Studio 里会看到 B 笔记本生成的播客，可能产生归属误导；仅本机生成过的集能正确归类。

### 6.3 降级：来源元信息

- **缺口**：`SourceListResponse`（`types/api.ts:21-39`）只有 `embedded_chunks`、`insights_count`，无页数/时长/字数。
- **降级方案**：元信息行只渲染「类型 · 相对时间」；「24 页 / 58:10 / 1,200 字」待后端在 source 写入 metadata 后启用（i18n key `sourcesPanel.pagesCount` 等已预留）。
- **用户可见影响**：来源卡片信息密度低于 mockup，无法一眼判断资料体量。

### 6.4 降级：消息赞/踩

- **缺口**：无反馈存储与接口。
- **降级方案**：点击仅 toast「感谢反馈」，不上报、不持久化、无选中态保持。
- **用户可见影响**：反馈按钮可见但无实际效力（纯占位）；刷新后无记录。文案不得暗示「已记录用于改进」。

### 6.5 降级：分享

- **缺口**：无分享/权限模型（draft/10 R4）。
- **降级方案**：顶栏「分享」仅复制当前笔记本链接到剪贴板 + toast；文案避免暗示协作能力。
- **用户可见影响**：收到的链接仅在同一部署实例且已登录时可用，不是真正的协作分享。

### 6.6 其余次要降级（附表）

| 缺口 | 降级 | 用户可见影响 |
|---|---|---|
| 上下文窗口上限（A2） | 前端模型→窗口常量表 `model-context.ts`，默认 32k | 窗口值可能不准（±）；模型表外模型一律显示 32k |
| 引用页码 locator（A3） | 不显示「第 3 页」，chips 只显示来源标题 | 溯源只能到来源级，不能到页级 |
| 追问建议（A4） | 前端启发式（从最近 AI 消息/来源标题模板生成 2 条） | 建议质量参差，非真正上下文感知 |
| 笔记 tags（A8） | 只显示「AI 生成/我的」徽标，无 #tag 行 | Studio 笔记卡与 mockup 相比少 tags 行 |
| 播客搜索结果分组（draft/09 §8） | 前端按标题过滤 episode 列表 | 播客分组只能匹配标题，无全文/语义 |

---

## 7. 测试与验证方案

### 7.1 自动化

| 层 | 命令 | 要求 |
|---|---|---|
| 前端 lint | `cd frontend && npm run lint`（eslint src/） | 0 error |
| 前端单测 | `cd frontend && npm run test`（vitest run） | 全绿；`AppSidebar.test.tsx` 替换为 `TopNav.test.tsx`；`ChatColumn.test.tsx`、`ConfirmDialog.test.tsx`、`use-translation.test.ts` 随结构改动更新；`lib/locales/index.test.ts` key 一致性必须全绿 |
| 后端 pytest | **不动**：零后端改动，不新增/不修改任何 pytest；交付前仅跑一次 `uv run pytest tests/` 确认无意外回归 | 全绿 |

### 7.2 浏览器走查清单（逐页验收点）

统一走查矩阵：浅色 × 暗色；zh-CN × de-DE；1440 / 1024 / 768 / 375 四档宽度；对照对应 mockup 图。

- **工作台**（对照 `01-workbench-light.png` / `02-workbench-dark.png`）：栏序 资料/对话/产出；三栏折叠与刷新保持；Switch 拨动 → ContextMeter 与对话 pill 数字联动；「转录中 %」进度条；引用 ①②③ 角标 hover 出来源标题、点击开 modal；来源 chips 行；追问 chips 点击填入输入框；斜杠命令唤起生成播客；播客进度卡（降级态）在 Studio 与聊天流同源显示；笔记新建/编辑/删除不回退。
- **笔记本列表**（对照 `notebooks-list.png`）：`/` 智能落地（有/无最近记录两条路径）；网格卡片 hover 操作；归档折叠；新建虚线卡；删除后 `sn.lastNotebookId` 清除。
- **来源库**（对照 `sources.png`）：表格排序/键盘导航/无限滚动不回退；页头添加来源入口可用；图标体系与工作台一致。
- **来源详情**（对照 `source-detail.png`）：有 TopBar 外壳；单来源聊天**无**笔记本专属 UI（角标 chips/追问/播客卡）；返回按钮文案 i18n。
- **搜索**（对照 `search.png`）：顶栏搜索框与 ⌘K 均打开 CommandPalette；`?q=&mode=` 直达自动触发；三组分组与笔记本 chip 一跳回流工作台；提问模式流式与保存到笔记本不回退。
- **播客中心**（对照 `podcasts.png`）：行式列表过滤/分页；生成中行显示降级进度；点击播放唤起底部 PlayerBar；切换路由播放不中断；波形 seek；倍速；关闭；模板 tab 不回退。
- **设置 / api-keys**（对照 `settings.png`）：左侧锚点导航高亮联动；两路由互通；即时保存 toast 与失败回滚；provider 折叠/展开；凭证 CRUD/连接测试/模型发现/默认模型指派/更换嵌入警告全部不回退；「高级工具」分区渲染且 `/advanced` 旧链接 301 到位。
- **转换**（对照 `transformations.png`）：双 tab 不回退；从 Studio「更多能力」带 `?notebook=` 进入时保存为笔记默认落该笔记本。
- **登录**（对照 `login.png`）：错误提示 inline；语言切换即时生效；登录成功走智能落地；`authRequired=false` 自动跳过。
- **全局**：PlayerBar 仅在播放时出现且工作区不被遮挡；`prefers-reduced-motion` 下动效瞬时化；焦点环/aria-label 键盘可达；indigo on white 对比度 ≥ 4.5:1。

---

## 8. 实施顺序建议与工作量粗估

> 批次按**依赖关系**排序，供执行排程用；**不是分期交付**——全部批次完成后一次性合入发布。

| 批次 | 内容 | 依赖 | 粗估（人日） |
|---|---|---|---|
| B0 地基 | `globals.css` token 全量替换 + 品牌 token + 字体栈；z-index 常量；i18n 新分组 key 脚手架（en-US/zh-CN 先行）；shadcn `<Switch>` 补齐 | 无 | 1–2 |
| B1 外壳 | TopNav、NotebookTabsBar、AppShell 重构、layout 调整、recent-notebooks-store、智能落地重定向、CommandPalette open 暴露 | B0 | 2–3 |
| B2 工作台三栏 | page.tsx 栏序与栏宽、SourcesColumn/SourceCard/Switch、ContextMeter、notebook-context-store、ChatColumn/ChatPanel（角标/chips/追问/斜杠命令）、StudioPanel + NotesColumn 迁移、columns-store 迁移 | B1 | 4–5 |
| B3 播客与播放器 | usePodcastAudio 抽取、usePodcastProgress、PodcastProgressCard/StudioEpisodeCard/PodcastInlineCard、player-store、PlayerBar/AudioWaveform、GeneratePodcastDialog 预填 | B2（Studio 骨架） | 3–4 |
| B4 其余页面 | 笔记本列表、来源库、来源详情、搜索、播客中心、设置外壳 + api-keys 换壳、转换、高级并入 + 301、登录 | B1（外壳），与 B2/B3 可并行 | 4–5 |
| B5 打磨 | 动效与骨架屏、可访问性、响应式复核、i18n 全 locale 补齐 + 一致性测试、四组合走查修复 | B2–B4 | 2–3 |

**合计约 16–22 人日**（1 名前端全投入；B4 若与 B2/B3 并行可由第二人承接，日历时间可压缩至约 3 周）。

---

## 9. 风险清单

> 合并 draft/10 §7（R1~R10）并补充 R11~R16。

| # | 风险 | 缓解 |
|---|---|---|
| R1 | **ChatPanel 双用途污染**：角标/chips/追问/播客卡必须按 `contextType==='notebook'` 分支（`ChatPanel.tsx:54`） | 改完在 `/sources/[id]` 回归；走查清单已列 |
| R2 | **三态 → 开关语义收窄**：丢失「仅洞察」档（`ContextToggle.tsx:49-51`） | Switch「开」恢复上次模式；三态入口保留在 ⋯ 菜单与批量菜单；接口层不动 |
| R3 | **token 统计性能**：Switch 频繁拨动放大 `buildContext` 开销（`useNotebookChat.ts:291-300`） | 500ms 防抖 + 同一 promise 缓存复用 |
| R4 | **分享无后端支撑** | 仅复制链接，文案不暗示协作（§6.5） |
| R5 | **播客与笔记本关联缺失** | Studio 显示全部集并明示文案，不假装已过滤（§6.2） |
| R6 | **移动端空间紧张** | PlayerBar 移动端精简单行、隐藏波形与倍速 |
| R7 | **persist 迁移**：`notesCollapsed` 改名失效 | zustand `version: 2` + `migrate()`（§5.1） |
| R8 | **鉴权音频 blob URL 泄漏** | 切集/关闭时 `revokeObjectURL`，页面卸载清理 |
| R9 | **i18n 工作量**：14 个语言目录同步 | en-US/zh-CN 先行 + 机器翻译占位；`index.test.ts` 合并门禁（§5.2） |
| R10 | **顺手改后端** | 本方案零后端改动；后端增强单独提 issue（§6.0） |
| R11 | **大文件改造风险**：`api-keys/page.tsx`（1448 行）、`GeneratePodcastDialog.tsx`（983 行） | 换壳前先拆 provider 行/凭证卡等子组件；拆分时不动业务逻辑 |
| R12 | **测试 churn**：`AppSidebar.test.tsx` 删除/替换、结构类断言大面积更新 | B1 批次同步重写为 `TopNav.test.tsx`；避免脆性 class 断言 |
| R13 | **旧 URL 兼容**：`/advanced` 301；侧边栏入口消失后用户书签路径 | redirects 保 hash/query；头像菜单补足全部原入口，功能零回退 |
| R14 | **暗色模式对比度**：indigo 浅底/语义色在深底上的可读性 | token 按 draft/04 §4 提亮一档；走查矩阵含暗色 × 两语言 |
| R15 | **搜索框/CommandPalette 焦点与层级**：顶栏搜索框为只读触发器，⌘K modal 需高于普通 Dialog（z-55） | z-index 常量化（draft/03 §6）；键盘 ↑↓/Enter/Esc 回归 |
| R16 | **智能落地死循环**：`sn.lastNotebookId` 指向已删除笔记本 | `GET /notebooks/{id}` 校验 404 时清键落网格；用 `router.replace` 不留历史栈 |

---

## 10. 待确认（与 draft 决策存在出入处）

> 以下条目本方案按「定稿 mockup 优先」处理；如需维持 draft 原决策，请在评审时裁定。

| # | 事项 | draft 决策 | 本方案处理 | 理由 |
|---|---|---|---|---|
| Q1 | 顶栏主题色 6 色点切换器 | draft/00 D9、draft/02 §2.4：顶栏 6 色点切换 `--primary`，indigo 为默认 | **不做**：定稿 `mockups/workbench.html` 顶栏仅有 logo/面包屑/搜索/分享/头像，无色点组；主色固定 indigo | 定稿 mockup 是风格基准且明确无色点；若仍需个性化，建议降级为头像菜单「外观」子项，避免顶栏拥挤与全组件 CSS 变量换肤成本 |
| Q2 | `/sources`、`/sources/[id]` 形态 | draft/02 §4.1：改 drawer/modal + 旧 URL 301 | **保留独立页面**：仅纳入新外壳 + 视觉对齐（§3.3/§3.4） | 定稿 mockup 清单包含 `sources`、`source-detail` 两个整页，按整页制作即表明保留页面形态；drawer 化会使键盘导航、深链、单来源聊天布局全部返工 |
| Q3 | `/advanced` 去留 | draft/09 §5.1：取消独立页，并入 `/settings?tab=advanced` + 301 | **按 draft 执行并入**；`mockups/advanced.png` 作为「高级工具」分区视觉参照 | mockup 清单含 advanced 与 draft 决策冲突；并入方案的改造成本与保留页基本持平，若裁定保留独立页，§3.9 退化为纯视觉对齐即可 |

---

## 附 · 文档与图索引

- 设计定稿：`mockups/workbench.html`、`mockups/01-workbench-light.png`、`mockups/02-workbench-dark.png`
- 页面 mockup（并行制作中，按文件名引用）：`mockups/notebooks-list`、`mockups/sources`、`mockups/source-detail`、`mockups/search`、`mockups/podcasts`、`mockups/login`、`mockups/settings`、`mockups/transformations`、`mockups/advanced`
- 设计草稿：`draft/00-overview.md`（目标/原则/决策 D1~D10）、`draft/01-current-state-audit.md`（现状行号基线）、`draft/02-information-architecture.md`、`draft/03-layout-system.md`、`draft/04-design-tokens.md`、`draft/05-sources-column.md`、`draft/06-chat-column.md`、`draft/07-studio-column.md`、`draft/08-interaction-motion.md`、`draft/09-page-specs.md`、`draft/10-component-mapping.md`（组件映射/i18n 清单/缺口分析）
