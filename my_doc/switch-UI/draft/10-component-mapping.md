# 10 · 组件映射与落地计划

> 本文档将《14-hybrid-3col-indigo》参考图逐一映射到现有前端代码，给出「保留 / 改造 / 废弃 / 新增」结论、新组件 props 草案、状态与 API 缺口分析、i18n key 清单及分阶段实施路线。
>
> 参考图：`my_doc/switch-UI/14-hybrid-3col-indigo.png`（2880×1800，逻辑分辨率约 1440×900）
> 现状代码基线：`frontend/`（Next.js 16 + React 19 + Tailwind + shadcn/ui + Zustand + TanStack Query）

---

## 0. 现状速览（与新设计的差距）

现状笔记本详情页（`frontend/src/app/(dashboard)/notebooks/[id]/page.tsx:145-267`）已是三栏结构：SourcesColumn / NotesColumn / ChatColumn，由 `AppShell` 包裹，左侧为全局 `AppSidebar`。与新设计的主要差距：

| 维度 | 现状 | 新设计 |
|---|---|---|
| 全局导航 | 左侧 AppSidebar（`AppSidebar.tsx:107`），w-64/w-16 | 顶部导航栏 + 第二行笔记本 tabs |
| 三栏内容 | 资料 / 笔记 / 对话（笔记在左中，对话在右） | 资料(左) / 对话(中) / 产出 Studio(右)，**对话居中为绝对主角** |
| 来源上下文 | 三态循环图标按钮 ContextToggle（off/insights/full） | 卡片右侧 toggle 开关（开/关为主） |
| 上下文用量 | 聊天底部 ContextIndicator 一行文本 | 左栏底部独立「上下文用量卡片」+ 进度条 |
| 播客 | 独立 /podcasts 页面，与笔记本脱节 | 右栏 Studio 内聚合 + 聊天流内嵌进度卡 + 全局播放器条 |
| 音频播放 | EpisodeCard 内原生 `<audio>`（`EpisodeCard.tsx:421`） | 底部全局 PlayerBar（波形、倍速、进度） |
| 主题 | shadcn 默认（zinc 系） | indigo 主色 + 浅灰白底 + 白色圆角卡片 |

布局顺序变化是关键差异：**现状是「资料-笔记-对话」，新设计是「资料-对话-产出」**。NotesColumn 不再是独立中栏，而是并入右栏 Studio 的「笔记」tab。

```
现状：  [Sidebar] [Sources] [Notes] [Chat            ]
新设计：[TopNav + NotebookTabs                      ]
        [Sources] [Chat              ] [Studio      ]
        [PlayerBar (全局, 按需出现)                    ]
```

---

## 1. 现有组件 → 新设计映射表

标记说明：**保留**＝基本不动；**改造**＝保留文件与职责，调整 UI/props；**废弃**＝删除或被取代；**新增**＝新建文件。

### 1.1 布局与导航

| 现有组件 | 位置 | 决定 | 说明 |
|---|---|---|---|
| `AppShell` | `frontend/src/components/layout/AppShell.tsx:10` | **改造** | 去掉 `<AppSidebar />`，改为 `<TopNav />`；`<main>` 占满全宽；挂载全局 `<PlayerBar />`（z-40，fixed bottom） |
| `AppSidebar` | `frontend/src/components/layout/AppSidebar.tsx:79` | **改造 → TopNav** | 导航分组（收集/处理/创作/管理，`getNavigation` 在 `AppSidebar.tsx:46-75`）迁入 TopNav 右侧 DropdownMenu 或 CommandPalette；「+ 新建」菜单、ThemeToggle、LanguageToggle、登出逻辑全部复用 |
| `SetupBanner` | `frontend/src/components/layout/SetupBanner.tsx` | **保留** | 位置从 sidebar 右侧顶部改为 TopNav 下方通栏，样式不变 |
| `CommandPalette` | `frontend/src/components/common/CommandPalette.tsx` | **保留 + 增强** | 顶栏中央搜索框点击/聚焦时打开（⌘K 已支持，`AppSidebar.tsx:303-317` 的提示迁入搜索框右侧 kbd 角标） |
| `NotebookHeader` | `.../notebooks/components/NotebookHeader.tsx:19` | **改造** | 大块标题区从页内移除：笔记本名进入面包屑与当前 tab；归档/删除按钮迁入当前 tab 的「⋯」下拉；InlineEdit 改名能力保留在下拉项「重命名」触发的 Dialog 中 |
| `ConnectionGuard` / `ConnectionErrorOverlay` | `components/common/`、`components/errors/` | **保留** | 与新布局正交 |
| —（新增）`TopNav` | 新建 `components/layout/TopNav.tsx` | **新增** | logo + 面包屑 + 全局搜索框 + 分享/头像，见 §2.1 |
| —（新增）`NotebookTabsBar` | 新建 `components/layout/NotebookTabsBar.tsx` | **新增** | 第二行笔记本 tabs + 「+ 新建笔记本」，见 §2.2 |

### 1.2 左栏（资料 Sources）

| 现有组件 | 位置 | 决定 | 说明 |
|---|---|---|---|
| `SourcesColumn` | `.../notebooks/components/SourcesColumn.tsx:43` | **改造** | 标题改为「资料 Sources {count}」；头部「+ 添加来源」Dropdown 保留但入口同时提供底部虚线大按钮；批量上下文菜单（`SourcesColumn.tsx:164-184`）收进标题右侧「⋯」；底部追加 `<ContextMeter />` |
| `SourceCard` | `frontend/src/components/sources/SourceCard.tsx:110` | **改造** | 重排为「左图标块 / 中标题+状态+元信息 / 右 Switch」三列；状态行改为「✓ 已嵌入 · {n} 条洞察」「转录中 {p}%」一行流；类型图标按 PDF/网页/视频/笔记/音频扩展（现状只有 link/upload/text 三种，`SourceCard.tsx:48-52`）；memo 与轮询逻辑（`SourceCard.tsx:126-178`）原样保留 |
| `ContextToggle` | `frontend/src/components/common/ContextToggle.tsx:22` | **改造** | 三态循环图标按钮 → shadcn `<Switch>`（开=full 或上次模式 / 关=off）；三态选择降级为长按或右键弹出。⚠️ 交互模型变化需产品确认，见 §7 风险 R2 |
| —（新增）`ContextMeter` | 新建 `components/notebooks/ContextMeter.tsx` | **新增** | 左栏底部用量卡片：已开启 N 个来源 · tokens 数 + 上下文窗口进度条，见 §2.4 |
| `AddSourceDialog` / `AddExistingSourceDialog` | `frontend/src/components/sources/` | **保留** | 仅触发入口变化 |
| `useNotebookSources` 无限滚动 | `lib/hooks/use-sources.ts` | **保留** | 滚动容器仍为 CardContent（`SourcesColumn.tsx:209`） |

### 1.3 中栏（笔记对话）

| 现有组件 | 位置 | 决定 | 说明 |
|---|---|---|---|
| `ChatColumn` | `.../notebooks/components/ChatColumn.tsx:21` | **改造** | 标题改为「笔记对话」+ 副标题「回答均可溯源至已开启来源」；右上角嵌入紧凑版上下文徽标（数据来源复用现有 `contextStats`，`ChatColumn.tsx:36-66`）；其余逻辑不动 |
| `ChatPanel` | `frontend/src/components/source/ChatPanel.tsx:61` | **改造** | ① 消息渲染：引用角标 ①②③（见下）；② AI 消息底部追加来源 chips 行；③ 输入框上方追加「追问建议 chips」区；④ 支持在消息流中内嵌 `<PodcastProgressCard />`；⑤ 输入框左侧加「(/) 生成播客」快捷指令按钮。注意 ChatPanel 同时被单来源聊天（`/sources/[id]`）复用，所有改动需按 `contextType` 分支 |
| `source-references.tsx` | `frontend/src/lib/utils/source-references.tsx:50` | **改造 + 增强** | 现状把 `[source:id]` 解析为链接 chip；新设计需要把引用渲染为**行内上标角标 ①②③** 并在消息末尾聚合为来源 chips。新增 `renderCitationBadges()`，保留旧函数兼容 |
| `MessageActions` | `frontend/src/components/source/MessageActions.tsx` | **保留 + 增强** | 现有复制/存为笔记按钮保留，新增 赞/踩（ thumbs ），反馈先本地 toast 占位（见 §4 缺口 A6） |
| `ModelSelector` | `frontend/src/components/source/ModelSelector.tsx` | **保留** | 输入框内左下「GPT-4o ⌄」即它，样式收紧为 `h-7 text-xs` |
| `SessionManager` | `frontend/src/components/source/SessionManager.tsx` | **保留** | 入口从标题栏时钟按钮改为标题右侧图标，不变交互 |
| `useNotebookChat` | `frontend/src/lib/hooks/useNotebookChat.ts` | **保留** | token/char 统计（`:163-172`）、buildContext（`:133-173`）原样复用；新增返回值 `suggestedQuestions`（见 §4 缺口 A4） |
| —（新增）`CitationBadge` / `SourceChip` | 新建 `components/chat/Citation.tsx` | **新增** | 见 §2.5 |
| —（新增）`FollowupChips` | 新建 `components/chat/FollowupChips.tsx` | **新增** | 见 §2.6 |
| —（新增）`PodcastProgressCard`（聊天内嵌版） | 新建 `components/chat/PodcastInlineCard.tsx` | **新增** | 与 Studio 内卡片共享进度数据源，见 §2.7 |

### 1.4 右栏（产出 Studio）—— 由 NotesColumn 演化

| 现有组件 | 位置 | 决定 | 说明 |
|---|---|---|---|
| `NotesColumn` | `.../notebooks/components/NotesColumn.tsx:38` | **改造 → StudioPanel** | 不再作为独立中栏；其笔记列表渲染、NoteEditorDialog、删除确认全部迁入 StudioPanel 的「笔记」tab；上下文 toggle 逻辑保留在笔记卡片上 |
| `NoteEditorDialog` | `.../notebooks/components/NoteEditorDialog.tsx` | **保留** | 由 StudioPanel「新建笔记」按钮触发 |
| `EpisodeCard` | `frontend/src/components/podcasts/EpisodeCard.tsx:141` | **改造 → StudioEpisodeCard** | 拆为两个组件：Studio 内紧凑卡片（播放按钮+时长+波形条，点击唤醒 PlayerBar）；原有带详情 Dialog 的完整版保留给 /podcasts 页面 |
| `GeneratePodcastDialog` | `frontend/src/components/podcasts/GeneratePodcastDialog.tsx` | **保留** | 由 Studio「生成播客」与聊天「(/) 生成播客」触发，需支持 `notebook_id` 预填（类型已支持，`types/podcasts.ts:72`） |
| —（新增）`StudioPanel` | 新建 `components/notebooks/StudioPanel.tsx` | **新增** | 见 §2.8 |
| —（新增）`PodcastProgressCard`（Studio 版，四阶段） | 新建 `components/podcasts/PodcastProgressCard.tsx` | **新增** | 见 §2.7 |
| /podcasts 页面 | `frontend/src/app/(dashboard)/podcasts/page.tsx` | **保留** | 全局播客管理页不动，Studio 是笔记本维度的轻量入口 |

### 1.5 底部播放器

| 现有组件 | 位置 | 决定 | 说明 |
|---|---|---|---|
| —（新增）`PlayerBar` | 新建 `components/player/PlayerBar.tsx` | **新增** | 全局固定底部条：当前集信息 / 波形 / 播放暂停 / 进度时间 / 倍速 / 关闭，见 §2.9 |
| —（新增）`usePlayerStore` | 新建 `lib/stores/player-store.ts` | **新增** | 见 §3.2 |
| —（新增）`AudioWaveform` | 新建 `components/player/AudioWaveform.tsx` | **新增** | 波形渲染与点击 seek，见 §2.10 |
| `resolvePodcastAssetUrl` | `frontend/src/lib/api/podcasts.ts:15` | **保留** | PlayerBar 加载音频复用 EpisodeCard 的鉴权 fetch 逻辑（`EpisodeCard.tsx:150-205`），建议抽为 `usePodcastAudio(episode)` hook 两处共用 |

### 1.6 列表页与其他

| 现有组件 | 决定 | 说明 |
|---|---|---|
| `NotebookList` / `NotebookCard` | **改造** | 列表页卡片样式对齐新视觉（白卡 + indigo），功能不变 |
| `CollapsibleColumn` | **保留 + 增强** | 三栏折叠机制沿用（`CollapsibleColumn.tsx:17`）；新增对 Studio 栏的支持（collapsedIcon=Sparkles）；`createCollapseButton` 的 aria-label/tooltip 目前是拼接英文（`:42`,`:83`），一并 i18n 化 |
| `EmptyState` / `LoadingSpinner` / `ConfirmDialog` | **保留** | 通用组件不动 |
| `ui/*`（shadcn） | **保留** | 需补 `<Switch>`（若未安装） |

---

## 2. 新组件清单（名称 / 职责 / props 草案）

所有文案一律走 `t()`，key 见 §5。组件统一放 `frontend/src/components/` 下按域分目录。

### 2.1 `TopNav`（顶部导航栏）· `components/layout/TopNav.tsx`

职责：全局一级导航。高 56px（h-14），白底（bg-background），下边框 border-b，内含：logo+「Sunrise Note」、面包屑「笔记本 / {当前笔记本名}⌄」、中央全局搜索框（max-w-md，圆角 full，右侧 ⌘K kbd）、右侧 主题/语言/分享/头像 菜单。

```tsx
interface TopNavProps {
  breadcrumb?: { section: string; current?: string }  // 如 { section: t('notebooks.title'), current: notebook.name }
  onSearchFocus?: () => void                          // 默认打开 CommandPalette
}
```

- 面包屑「{当前笔记本名}⌄」点击展开笔记本切换下拉（复用 `useNotebooks` 列表数据）。
- 「分享」按钮 v1 仅复制当前笔记本链接到剪贴板（无后端分享模型，见 §7 风险 R4）。
- 头像菜单聚合：主题、语言、设置入口、退出登录（迁移自 `AppSidebar.tsx:319-376`）。
- sticky top-0 z-30；滚动不收缩。

### 2.2 `NotebookTabsBar`（笔记本 tabs 行）· `components/layout/NotebookTabsBar.tsx`

职责：TopNav 下方的第二行（h-12），展示最近/常用笔记本为可切换 tab，右侧「+ 新建笔记本」。

```tsx
interface NotebookTabsBarProps {
  notebooks: NotebookResponse[]      // 取最近访问前 3-5 个（见 §3.3 recentNotebookIds）
  activeId?: string
  onSelect: (id: string) => void     // router.push(`/notebooks/${id}`)
  onCreate: () => void               // 复用 useCreateDialogs().sunriseNoteDialog()
}
```

- tab 形态：`图标 + 名称 + 来源数徽标`（如「人工智能研究 ⁵」），active 态白底+下划 2px indigo 指示条，inactive 态幽灵按钮。
- 超过 5 个时末尾加「全部 ⌄」下拉跳 /notebooks 列表页。
- 仅在 `/notebooks/*` 路由下显示；其他页面该行隐藏。

### 2.3 `SourceCardV2`（来源卡片改造）· 改 `components/sources/SourceCard.tsx`

职责：左栏来源条目。布局（高约 76px，p-3，rounded-xl，bg-card）：

```
┌────────────┬──────────────────────────────┬────────┐
│ ┌────────┐ │ Attention Is All You Need    │ ┌────┐ │
│ │ 类型图标│ │ ✓ 已嵌入 · 3 条洞察           │ │Switch│
│ │ 40×40  │ │ PDF · 24 页 · 2 天前导入      │ └────┘ │
│ └────────┘ ┴──────────────────────────────┴────────┘
└────────────┴─────────────────────────────────────────┘
处理中态：第三行显示 indigo 进度条 h-1「转录中 68%」
```

- props 在现状基础上新增 `displayVariant?: 'row' | 'card'`（'card' 为 /sources 页保留现有样式）。
- 类型图标映射扩展：`pdf→FileText / link→Globe / video→PlaySquare / audio→Headphones / text→PenLine`，图标块 40×40 rounded-lg bg-muted。
- Switch 开 = 进入上下文（沿用最近一次的 insights/full 模式，默认 full），关 = off。
- 元信息行「类型 · 页数/字数/时长 · 相对时间」：页数/字数/时长字段现状没有，见 §4 缺口 A1。

### 2.4 `ContextMeter`（上下文用量卡片）· `components/notebooks/ContextMeter.tsx`

职责：左栏底部固定卡片（mt-auto），展示上下文聚合用量与窗口占比。

```
┌──────────────────────────────────────┐
│ ⊞ 已开启 4 个来源 · 12,400 tokens     │
│ 开关开启的资料才会进入对话上下文。      │
│ ████████░░░░░░░░░░░░░░░░░░░░░░░░░░░ │
│ 上下文窗口                  12,400 / 32,000 │
└──────────────────────────────────────┘
```

```tsx
interface ContextMeterProps {
  includedSources: number        // off 之外的来源数
  includedNotes: number
  tokenCount: number             // 来自 useNotebookChat().tokenCount（已有）
  contextWindow: number          // 当前模型的上下文窗口，见 §4 缺口 A2
  className?: string
}
```

- 卡片样式：bg-primary/5、border-primary/20、rounded-xl、p-3，进度条 `ui/progress` h-1.5，主色填充。
- 占比 >85% 时进度条变 amber，>100% 变 red 并追加「可能超出模型窗口」提示行。
- 数据来源：`ChatColumn.tsx:36-66` 的 contextStats 上移一层到 page（或放入新 store，见 §3.1），同时供 ChatColumn 角标与本组件消费。

### 2.5 `CitationBadge` + `SourceChip`（引用角标与来源条）· `components/chat/Citation.tsx`

职责：把 AI 回答中的 `[source:id]` 类引用渲染为行内上标 ①②③，并在消息末尾渲染来源 chips 行「① Attention Is All You Need · 第 3 页」。

```tsx
interface CitationBadgeProps {
  number: number                 // 角标序号，按消息内首次出现顺序编号
  reference: ParsedReference     // 复用 source-references.tsx 的类型
  onOpen: (ref: ParsedReference) => void   // 现状 openModal('source'|'insight', id)，ChatPanel.tsx:88-99
}
interface SourceChipListProps {
  citations: Array<{ number: number; reference: ParsedReference; title: string; locator?: string }>
  onOpen: (ref: ParsedReference) => void
}
```

- 角标样式：inline-flex 11px 圆形、bg-primary/10 text-primary、text-[10px]、hover 出 tooltip（来源标题）。
- 解析层复用 `parseSourceReferences()`（`source-references.tsx:50`）；编号映射在单条消息内维护 `Map<refKey, number>`。
- 「第 3 页」定位符：现状引用无页码信息，见 §4 缺口 A3；v1 不显示 locator。

### 2.6 `FollowupChips`（追问建议）· `components/chat/FollowupChips.tsx`

职责：输入框上方（或最新一条 AI 消息下方）展示 2-3 个追问建议 chip，点击即填入输入框。

```tsx
interface FollowupChipsProps {
  suggestions: string[]
  onPick: (question: string) => void
  loading?: boolean
}
```

- chip 样式：rounded-full border px-3 py-1 text-xs text-primary hover:bg-primary/5，前导 `+` 或 `✦` 图标。
- 建议来源 v1 前端静态启发式（见 §4 缺口 A4）。

### 2.7 `PodcastProgressCard`（四阶段进度）· `components/podcasts/PodcastProgressCard.tsx`

职责：展示一个进行中播客任务的分阶段进度，两个形态：Studio 版（完整）与聊天内嵌版（紧凑，`PodcastInlineCard` 复用同一 hook）。

```
Studio 版：
┌─────────────────────────────────────────────┐
│ ╭────╮  AI 研究播客 · 第 3 期                │
│ │45% │  合成语音中 · 主播：小宇 & 晓晓        │
│ ╰────╯ ─────────────────────────────────── │
│ 阶段1 大纲 ✓ │ 阶段2 脚本 ✓ │ 阶段3 语音 45% │ 阶段4 混音 ○ │
└─────────────────────────────────────────────┘
```

```tsx
export type PodcastStageKey = 'outline' | 'transcript' | 'speech' | 'mixing'
export interface PodcastStage { key: PodcastStageKey; status: 'done' | 'active' | 'pending'; percent?: number }
interface PodcastProgressCardProps {
  episode: PodcastEpisode
  stages: PodcastStage[]          // 由 usePodcastProgress(episode) 计算，见 §4 缺口 A5
  variant?: 'full' | 'inline'
  onOpenStudio?: () => void       // inline 版「在右栏查看详情 →」
}
```

- 环形进度：自绘 48×48 SVG circle（stroke-dasharray），中心 text-[11px] 百分比。
- 阶段行：四等分 grid，active 阶段 text-primary，done 加 ✓，pending 加 ○ 且 text-muted-foreground。
- inline 版追加一条「在右栏查看详情 →」链接（点击展开/聚焦 Studio 栏并选中该集）。

### 2.8 `StudioPanel`（产出栏）· `components/notebooks/StudioPanel.tsx`

职责：右栏聚合「生成入口 + 产出列表」。结构：

```
┌─ 产出 Studio {count} ───────────────────────┐
│ [🎧 生成播客] [📝 新建笔记] [✦ 更多能力]      │
│ (全部)(播客)(笔记)  ← segmented tabs          │
│ ┌ PodcastProgressCard(进行中) ┐              │
│ ┌ StudioEpisodeCard(已完成)  ┐              │
│ ┌ NoteCard(AI生成徽标+tags)  ┐              │
└──────────────────────────────────────────────┘
```

```tsx
interface StudioPanelProps {
  notebookId: string
  notes: NoteResponse[]
  episodes: PodcastEpisode[]              // 需按 notebook 过滤，见 §4 缺口 A7
  notesContextSelections: Record<string, ContextMode>
  onNoteContextModeChange: (noteId: string, mode: ContextMode) => void
  onBulkNoteContextModeChange: (action: NoteContextDefault) => void
}
```

- 三个入口按钮：生成播客（实心 indigo，开 GeneratePodcastDialog 预填 notebook_id）/ 新建笔记（白底描边，开 NoteEditorDialog）/ 更多能力（虚线描边 disabled，v1 占位，tooltip「即将推出」）。
- tabs 用 `ui/tabs` 的 pill 变体：全部 / 播客 / 笔记，各带计数徽标。
- 列表排序：进行中播客置顶，其余按 updated desc 混排（「全部」tab）。
- 笔记卡片复用 NotesColumn 现有渲染（`NotesColumn.tsx:137-211`），样式收紧为 p-3，追加 tags 行（笔记现状无 tags 字段，见 §4 缺口 A8；v1 用 `note_type==='ai'` 徽标即可）。
- 整体仍包在 `CollapsibleColumn` 中，collapsedIcon=Sparkles。

### 2.9 `PlayerBar`（全局播放器）· `components/player/PlayerBar.tsx`

职责：固定底部的全局音频播放条，h-16，白底上边框，z-40。挂载于 AppShell，仅 `player-store.currentEpisode` 非空时渲染（进入视口时 translate-y 动画）。

```
┌──────────────────────────────────────────────────────────────────┐
│ ▶  第 2 期：注意力机制详解        ▂▃▅▇▅▃▂ waveform ▂▃▅▇   03:12 / 12:34  1.0x ⌄  ✕ │
│    AI 研究播客 · 小宇 & 晓晓                                          │
└──────────────────────────────────────────────────────────────────┘
```

```tsx
// 无 props —— 直接读写 usePlayerStore
```

- 左：40px 圆形播放/暂停按钮（indigo 实心）+ 集名（truncate）+ 副标题（播客名 · 主播）。
- 中：AudioWaveform（点击 seek），flex-1。
- 右：当前时间 / 总时长（mm:ss）、倍速菜单（0.75/1.0/1.25/1.5/2.0）、关闭按钮（stop 并清空 store）。
- 键盘：空格（页面非输入态时）播放/暂停，←/→ 快退/快进 15s。
- 音频加载复用抽出的 `usePodcastAudio`（含 Bearer 鉴权，逻辑来自 `EpisodeCard.tsx:150-205`）。

### 2.10 `AudioWaveform` · `components/player/AudioWaveform.tsx`

职责：渲染静态波形条（64 根竖条，h-8，条宽 3px 间距 2px，rounded），已播放部分 indigo、未播放 gray-300；点击/拖动 seek。

```tsx
interface AudioWaveformProps {
  peaks: number[]               // 0..1 归一化，长度 ~64；由 Web Audio decodeAudioData 提取并缓存
  progress: number              // 0..1
  onSeek: (ratio: number) => void
  height?: number
  barCount?: number
}
```

- peaks 提取失败（CORS/解码失败）时降级为纯进度条（Progress h-1.5）。
- 缓存：`Map<audioUrl, peaks>` 存 player-store，避免重复解码。

---

## 3. 状态管理（Zustand）调整

### 3.1 `notebook-columns-store`（扩展）· `lib/stores/notebook-columns-store.ts`

现状（`:4-11`）只有 sourcesCollapsed / notesCollapsed。调整：

```ts
interface NotebookColumnsState {
  sourcesCollapsed: boolean
  studioCollapsed: boolean        // 原 notesCollapsed 改名（persist key 迁移，见下）
  toggleSources: () => void
  toggleStudio: () => void
  setSources: (c: boolean) => void
  setStudio: (c: boolean) => void
  mobileActiveTab: 'sources' | 'chat' | 'studio'   // 从 page.tsx:60 的 useState 上收
  setMobileActiveTab: (t) => void
}
```

- persist name 不变（`notebook-columns-storage`），加 `version: 2` + `migrate` 把旧 `notesCollapsed` 映射到 `studioCollapsed`。

### 3.2 新增 `player-store` · `lib/stores/player-store.ts`

```ts
interface PlayerState {
  currentEpisode: PodcastEpisode | null
  audioUrl?: string
  status: 'idle' | 'loading' | 'playing' | 'paused' | 'error'
  currentTime: number
  duration: number
  playbackRate: 0.75 | 1 | 1.25 | 1.5 | 2
  peaksCache: Record<string, number[]>
  play: (episode: PodcastEpisode) => void    // 同集→toggle；异集→加载切换
  pause: () => void
  resume: () => void
  seekTo: (seconds: number) => void
  setRate: (r: number) => void
  close: () => void
}
```

- **不 persist**（刷新后恢复到 idle，避免过期 blob URL 问题）。
- 单一 `<audio>` 实例由 PlayerBar 持有，store 只存状态与命令（命令经 store 内的回调注册，或直接由 PlayerBar 监听 store 字段操作 audio ref——推荐后者，简单）。

### 3.3 新增 `recent-notebooks-store` · `lib/stores/recent-notebooks-store.ts`

```ts
interface RecentNotebooksState {
  recentIds: string[]                       // 最近打开顺序，去重，cap=8
  pushRecent: (id: string) => void
}
```

- persist 到 localStorage；NotebookTabsBar 取前 5 个与 `useNotebooks` 数据 join。
- 进入 `/notebooks/[id]` 时 `pushRecent(id)`。

### 3.4 新增 `notebook-context-store`（可选，推荐）· `lib/stores/notebook-context-store.ts`

现状 `contextSelections` 与 `contextStats` 分散在 page.tsx（`:63-93`）与 ChatColumn（`:36-66`），新设计里左栏 ContextMeter、中栏角标、ChatPanel 都要消费。上收为按 notebookId  keyed 的 store（不 persist）：

```ts
interface NotebookContextState {
  selections: Record<string, ContextSelections>          // by notebookId
  stats: Record<string, { tokenCount: number; charCount: number }>
  setSelections / setStats / reset(notebookId)
}
```

若希望最小改动，也可只在 page.tsx 用 props 下传——但 ContextMeter 在 SourcesColumn 内、角标在 ChatColumn 内，props 链路会明显变长，推荐 store。

### 3.5 不动的 store

`auth-store`、`theme-store`、`sidebar-store`（改名/保留均可：若 sidebar 完全移除，该 store 可废弃）、`navigation-store`。

---

## 4. API 缺口分析

标注：✅ 已有 ｜ 🟡 可前端估算/降级 ｜ 🔴 需后端新增

| # | 新设计需要 | 现状 | 结论 | 方案 |
|---|---|---|---|---|
| A1 | 来源卡片元信息「24 页 / 1,200 字 / 58:10」 | `SourceListResponse`（`types/api.ts:21-39`）只有 `embedded_chunks`、`insights_count` | 🟡/🔴 | v1 前端：字数≈`full_text` 长度（需详情接口，列表无），故 v1 只显示「类型 · 相对时间」；页数/时长需后端在 source 写入 `metadata`（content-core 已能拿到），排入后端 backlog |
| A2 | 上下文窗口上限「12,400 / 32,000」 | `chatApi.buildContext` 返回聚合 `token_count`（`useNotebookChat.ts:169-170`）✅；窗口上限无 | 🟡 | 前端维护 模型→窗口 常量表（`lib/utils/model-context.ts`，覆盖 Esperanto 主流模型，默认 32k）；后续可由 /models 接口下发 `context_length` 字段升级 |
| A3 | 引用定位「第 3 页」 | 引用为 `[source:id]` 行内标记（`source-references.tsx`），无页码 | 🔴（可延后） | v1 不显示 locator，chips 只显示来源标题；后续 chat 响应需带 chunk 级 metadata |
| A4 | 追问建议 chips | 无 | 🟡 | v1 前端启发式：从最近 AI 消息提取名词/来源标题生成 2 条模板问题（i18n 模板）；v2 可复用 ask graph 增加 suggestions 字段 |
| A5 | 播客四阶段进度（大纲/脚本/语音/混音 + 45%） | 只有 `job_status` 粗粒度（`types/podcasts.ts:1-9`）；commands 接口有 `progress: Dict` 字段（`api/routers/commands.py:27-34`）但播客流水线未写入阶段信息 | 🔴（v1 🟡 降级） | v1 前端降级：running→只显示总进度不确定态（indeterminate），完成✓按 job_status 推断（completed=全✓）；真正的四阶段需后端在 podcast-creator 各阶段回调 `update progress`（如 `{stage:'speech', percent:45}`），前端 `usePodcastProgress` 已预留 stages 结构 |
| A6 | 消息 赞/踩 反馈 | 无 | 🔴（可延后） | v1 点击仅 toast「感谢反馈」不上报；后端需 feedback 表与接口，排 backlog |
| A7 | Studio 按笔记本过滤播客 | `listEpisodes()` 返回全部集（`api/podcasts.ts:34`），`PodcastEpisode` 无 `notebook_id` 字段（`types/podcasts.ts:52-65`） | 🔴 | 生成请求已支持 `notebook_id`（`types/podcasts.ts:72`）；后端需在 episode 记录并返回 `notebook_id`，或在 list 接口加 `?notebook_id=` 过滤。v1 临时方案：按 `episode.briefing` 无法可靠过滤 → **Studio v1 显示全部集**，或仅在生成后本地关联 |
| A8 | 笔记 tags（如 #RAG #LLM） | `NoteResponse` 无 tags（`types/api.ts:12-19`） | 🔴（可延后） | v1 只显示 AI生成/人工 徽标（已有） |
| A9 | 顶部全局搜索框 | CommandPalette 已有搜索能力 ✅ | ✅ | 搜索框聚焦即打开 CommandPalette，无需新接口 |
| A10 | 来源「已嵌入 · 3 条洞察」 | `embedded`、`insights_count` ✅ | ✅ | 直接渲染 |
| A11 | 来源处理进度「转录中 68%」 | `processing_info.progress` 轮询已有（`SourceCard.tsx:147-150`、`:389-404`） | ✅ | 复用，进度条改 indigo |
| A12 | 播客轮询刷新 | `usePodcastEpisodes` 活动任务 15s 轮询（`use-podcasts.ts:48-59`） | ✅ | Studio 复用；聊天内嵌卡共享同一 query cache，无需重复轮询 |
| A13 | 面包屑当前笔记本数据 | `useNotebook(id)` ✅ | ✅ | — |

**结论：v1 不需要任何后端新接口即可落地**（A5/A7 用降级方案）；A5、A7 是价值最高的两个后端增强，建议单独提需求。

---

## 5. i18n 文案 key 清单（新增建议）

现状 i18n：`frontend/src/lib/locales/{lang}/index.ts` 嵌套对象，`useTranslation()` 读取；新增 key 需同步 14 个语言文件（先 en-US + zh-CN，其余走 `docs` 的翻译流程）。以下按模块分组，给出 zh-CN 文案：

### 5.1 `topNav`（新增分组）

| key | zh-CN | 备注 |
|---|---|---|
| `topNav.searchPlaceholder` | 搜索笔记、来源、播客… | |
| `topNav.breadcrumbNotebooks` | 笔记本 | |
| `topNav.share` | 分享 | |
| `topNav.shareCopied` | 链接已复制到剪贴板 | |
| `topNav.account` | 账户 | |
| `topNav.allNotebooks` | 全部笔记本 | |

### 5.2 `notebookTabs`（新增分组）

| key | zh-CN |
|---|---|
| `notebookTabs.newNotebook` | 新建笔记本 |
| `notebookTabs.more` | 全部 |
| `notebookTabs.rename` | 重命名 |
| `notebookTabs.archive` | 归档 |
| `notebookTabs.unarchive` | 取消归档 |

### 5.3 `sourcesPanel`（新增分组，复用现有 `sources.*` 大部分）

| key | zh-CN | 备注 |
|---|---|---|
| `sourcesPanel.title` | 资料 Sources | 带计数时拼接 |
| `sourcesPanel.addSource` | 添加来源 | 底部虚线大按钮 |
| `sourcesPanel.embedded` | 已嵌入 | |
| `sourcesPanel.insightsCount` | {count} 条洞察 | |
| `sourcesPanel.transcribing` | 转录中 {percent}% | |
| `sourcesPanel.pagesCount` | {count} 页 | A1 落地后启用 |
| `sourcesPanel.charsCount` | {count} 字 | 同上 |
| `sourcesPanel.importedAt` | {time}导入 | |
| `sourcesPanel.contextOn` | 已加入上下文 | Switch tooltip |
| `sourcesPanel.contextOff` | 未加入上下文 | |

### 5.4 `contextMeter`（新增分组）

| key | zh-CN |
|---|---|
| `contextMeter.enabledSources` | 已开启 {count} 个来源 · {tokens} tokens |
| `contextMeter.hint` | 开关开启的资料才会进入对话上下文，关闭后立即移除。 |
| `contextMeter.window` | 上下文窗口 |
| `contextMeter.usage` | {used} / {total} |
| `contextMeter.nearLimit` | 接近上下文上限，建议关闭部分来源 |
| `contextMeter.overLimit` | 可能超出模型上下文窗口 |

### 5.5 `chatPanel`（新增分组，补充现有 `chat.*`）

| key | zh-CN |
|---|---|
| `chatPanel.title` | 笔记对话 |
| `chatPanel.subtitle` | 回答均可溯源至已开启来源 |
| `chatPanel.contextBadge` | 上下文：{sources} 个来源 · {tokens} tokens |
| `chatPanel.inputPlaceholder` | 基于本笔记本内容提问… |
| `chatPanel.slashPodcast` | 生成播客 |
| `chatPanel.copy` | 复制 |
| `chatPanel.like` | 有帮助 |
| `chatPanel.dislike` | 没帮助 |
| `chatPanel.feedbackThanks` | 感谢反馈 |
| `chatPanel.followupTitle` | 追问建议 |
| `chatPanel.viewInStudio` | 在右栏查看详情 → |
| `chatPanel.podcastGenerating` | 第 {n} 期 · 正在合成语音 |

### 5.6 `studio`（新增分组）

| key | zh-CN |
|---|---|
| `studio.title` | 产出 Studio |
| `studio.generatePodcast` | 生成播客 |
| `studio.newNote` | 新建笔记 |
| `studio.moreCapabilities` | 更多能力 |
| `studio.comingSoon` | 即将推出 |
| `studio.tabAll` | 全部 |
| `studio.tabPodcasts` | 播客 |
| `studio.tabNotes` | 笔记 |
| `studio.aiGenerated` | AI 生成 |
| `studio.emptyTitle` | 还没有产出 |
| `studio.emptyDesc` | 生成一期播客或写一篇笔记，成果会出现在这里。 |
| `studio.stage.outline` | 大纲 |
| `studio.stage.transcript` | 脚本 |
| `studio.stage.speech` | 语音 |
| `studio.stage.mixing` | 混音 |
| `studio.stageN` | 阶段 {n} |
| `studio.episodeN` | 第 {n} 期 |
| `studio.hosts` | 主播：{names} |
| `studio.synthesizing` | 合成语音中 |

### 5.7 `player`（新增分组）

| key | zh-CN |
|---|---|
| `player.play` / `player.pause` | 播放 / 暂停 |
| `player.speed` | 倍速 |
| `player.close` | 关闭播放器 |
| `player.error` | 音频加载失败 |
| `player.seekForward` / `player.seekBack` | 快进 15 秒 / 快退 15 秒 |

### 5.8 顺带修复的现存 i18n 缺口（趁改造一并处理）

- `ContextIndicator.tsx:41,49` 等硬编码英文（"Context:"、"No sources or notes included..."）。
- `CollapsibleColumn.tsx:42,54,83,89` 的 "Expand/Collapse {label}" 拼接英文 → `common.expand` / `common.collapse`（含 {label} 插值）。

---

## 6. 分阶段实施路线

每阶段独立可交付、可回归。统一前置：先建 feature branch 与设计 token（indigo 主题色值写入 `frontend/src/app/globals.css` CSS 变量，如 `--primary: 239 84% 67%` 附近微调；以 shadcn CSS 变量方式，保证暗色模式可配）。

### Phase 1 · 布局骨架与导航（预计 2-3 天）

涉及文件：
- 新增 `components/layout/TopNav.tsx`、`components/layout/NotebookTabsBar.tsx`
- 改造 `components/layout/AppShell.tsx`（去 sidebar 加 TopNav + PlayerBar 挂载点占位）
- 改造 `components/common/CommandPalette.tsx`（暴露 `open()` 供搜索框调用）
- 新增 `lib/stores/recent-notebooks-store.ts`
- `app/(dashboard)/layout.tsx`、各 page 微调 padding
- i18n：`topNav.*`、`notebookTabs.*`（14 语言文件，en/zh 先行）
- 视觉 token：`globals.css` indigo 主色、卡片圆角（rounded-xl）、页面浅灰底（bg-muted/40）

验收标准：
- [ ] 所有 dashboard 页面无左侧边栏，TopNav 全宽显示，暗色模式正常
- [ ] 面包屑在笔记本页显示「笔记本 / {名称}」，其他页面显示对应模块名
- [ ] 搜索框聚焦/点击与 ⌘K 均打开 CommandPalette
- [ ] 笔记本页第二行显示最近笔记本 tabs，点击可切换路由；「+ 新建笔记本」走现有 CreateNotebookDialog
- [ ] 原 sidebar 的主题/语言/登出/新建入口在 TopNav 全部可用（功能不回退）
- [ ] `AppSidebar.test.tsx` 更新或替换为 `TopNav.test.tsx`

### Phase 2 · 三栏改造（资料 / 对话 / 栏序调整）（预计 3-4 天）

涉及文件：
- 改造 `app/(dashboard)/notebooks/[id]/page.tsx`（栏序 Sources-Chat-Studio、移动端 tabs 文案与顺序）
- 改造 `SourcesColumn.tsx`、`SourceCard.tsx`（row 变体 + Switch）、`ContextToggle.tsx`
- 新增 `components/notebooks/ContextMeter.tsx`、`lib/utils/model-context.ts`
- 新增 `lib/stores/notebook-context-store.ts`，上移 contextStats
- 改造 `ChatColumn.tsx`（标题区、角标）、`ChatPanel.tsx`（引用角标/来源 chips/追问 chips 挂载点）
- 新增 `components/chat/Citation.tsx`、`FollowupChips.tsx`
- 增强 `lib/utils/source-references.tsx`（编号角标渲染）
- 新增 `components/notebooks/StudioPanel.tsx` 骨架（先只放「笔记」tab 内容＝迁移 NotesColumn 渲染）+ 改造 `NotesColumn` 迁移
- 扩展 `notebook-columns-store`（studioCollapsed + persist migrate）
- i18n：`sourcesPanel.*`、`contextMeter.*`、`chatPanel.*`、`studio.*`；修复 ContextIndicator/CollapsibleColumn 硬编码

验收标准：
- [ ] 桌面端栏序为 资料(左) / 对话(中) / 产出(右)，三栏均可折叠，折叠状态刷新后保持
- [ ] 来源卡片 Switch 开/关即时反映到 ContextMeter 与对话角标（token 数联动）
- [ ] ContextMeter 进度条数值 = buildContext 的 token_count，模型切换时窗口上限随之变化
- [ ] AI 回答中的 `[source:id]` 渲染为 ①②③ 角标，hover 显示来源标题，点击打开来源 modal（现有行为不回退）
- [ ] 追问 chips 点击填入输入框
- [ ] 移动端三 tab（资料/对话/产出）可用
- [ ] `ChatColumn.test.tsx`、`AppSidebar` 相关测试更新通过

### Phase 3 · Studio 与播放器（预计 3-4 天）

涉及文件：
- 新增 `components/podcasts/PodcastProgressCard.tsx`、`components/podcasts/StudioEpisodeCard.tsx`、`components/chat/PodcastInlineCard.tsx`
- 新增 `lib/hooks/use-podcast-progress.ts`（job_status→stages 降级映射；预留 commands progress 解析）
- 新增 `components/player/PlayerBar.tsx`、`AudioWaveform.tsx`、`lib/stores/player-store.ts`、`lib/hooks/use-podcast-audio.ts`（从 EpisodeCard 抽取鉴权加载）
- 完善 `StudioPanel.tsx`（生成播客/新建笔记/更多能力三入口 + 全部/播客/笔记 tabs）
- 改造 `GeneratePodcastDialog.tsx`（支持 notebook_id 预填后跳转/内嵌进度）
- `ChatColumn`/`ChatPanel` 接入 PodcastInlineCard（当前 notebook 有活动任务时显示）
- 改造 `EpisodeCard.tsx` 复用 `usePodcastAudio`（/podcasts 页不回退）
- i18n：`player.*` 及 studio 补充

验收标准：
- [ ] 「生成播客」可从 Studio 与聊天输入框两处发起，生成中在 Studio 顶部与聊天流内各出现进度卡（数据同源）
- [ ] 进度卡按降级方案显示（running=不确定进度；completed=四阶段全✓）
- [ ] 已完成集点击 ▶ 唤起底部 PlayerBar，播放/暂停/seek/倍速/关闭正常；切换集、跨页面导航播放不中断
- [ ] 波形点击 seek；解码失败降级为进度条
- [ ] 笔记 tab 下新建/编辑/删除笔记功能与现状一致（NoteEditorDialog 复用）

### Phase 4 · 动效与打磨（预计 2 天）

涉及文件：全局 CSS、`CollapsibleColumn.tsx`、PlayerBar、StudioPanel、各卡片组件。

内容：
- 栏折叠 150ms ease 过渡优化（现有 `transition-all duration-150` 已具雏形）、PlayerBar 进出 slide-up、进度卡百分比数字滚动动画、tabs 指示条滑动
- 骨架屏：三栏首屏 skeleton（卡片轮廓），替代 LoadingSpinner 整屏
- 可访问性：Switch/角标/播放器全键盘可达，aria-label 全 i18n 化；对比度检查（indigo on white ≥ 4.5:1）
- 响应式断点复核：lg(1024) 三栏 / md 两栏（Studio 折叠为按钮）/ 移动单 tab
- 空状态插画与文案统一（EmptyState 变体）

验收标准：
- [ ] prefers-reduced-motion 下所有动效降级为瞬时切换
- [ ] Lighthouse a11y ≥ 95
- [ ] 1024px / 768px / 375px 三档截图走查无布局破版
- [ ] 全量 `uv run pytest`（后端无改动前提下）与前端 `npm run test` / `lint` 通过

---

## 7. 风险与注意事项

- **R1 · ChatPanel 双用途污染**：ChatPanel 同时服务笔记本对话与单来源对话（`ChatPanel.tsx:54` `contextType`）。引用角标/来源 chips/追问 chips/PodcastInlineCard 必须按 `contextType==='notebook'` 分支，避免来源聊天页出现笔记本专属 UI。改完需在 `/sources/[id]` 页回归。
- **R2 · 三态上下文 → 开关的语义收窄**：现状 off/insights/full 三态（`ContextToggle.tsx:49-51`）是省 token 的核心能力。新设计开关只有两态，若简单映射会丢失「仅洞察」档。方案：Switch 只控制 开/关，「开」恢复用户上次模式；三态切换入口保留为卡片「⋯」菜单项与批量菜单。需产品确认此降级可接受，否则开关需改为三态分段控件。
- **R3 · token 统计性能**：现状 contextSelections 每次变化都会调 `buildContext`（`useNotebookChat.ts:291-300`）重建全量上下文。Switch 频繁拨动会放大该开销。需加防抖（500ms）或在 ContextMeter 消费时复用同一 promise 缓存。
- **R4 · 「分享」无后端支撑**：参考图顶栏有分享按钮，但项目无分享/权限模型。v1 仅复制链接，文案避免暗示协作能力。
- **R5 · 播客与笔记本的关联缺失（A7）**：Studio v1 显示全部集会在多笔记本场景下误导。若后端短期无法加 `notebook_id`，建议 Studio 播客 tab 先显示「全部播客 + 跳转 /podcasts」，并在文档与 UI 文案中说明，而不是假装已过滤。
- **R6 · 移动端空间**：三栏 + PlayerBar 在移动端叠加后可视高度紧张。移动端 PlayerBar 应精简为单行（播放钮+标题+关闭），波形隐藏。
- **R7 · persist 迁移**：`notebook-columns-storage` 字段改名需 zustand `migrate`，否则老用户 localStorage 里的 `notesCollapsed` 失效导致 Studio 默认展开/折叠异常。
- **R8 · 鉴权音频 blob URL**：EpisodeCard 现状把音频 fetch 为 blob（`EpisodeCard.tsx:183-189`）。PlayerBar 全局化后需注意：切集时 revokeObjectURL、页面卸载清理，避免内存泄漏。
- **R9 · i18n 工作量**：14 个语言目录（`lib/locales/`）都要加 key。新增 key 时 en-US/zh-CN 必须同步，其余语言允许暂缺（i18next fallback），但合并前需检查 `lib/locales/index.test.ts` 的 key 一致性测试。
- **R10 · 不要顺手改后端**：除 A5/A7 单独提需求外，本重设计 v1 全部可用现有 API 完成。后端改动（播客阶段进度、episode.notebook_id、来源 metadata）应作为独立 issue 排期，避免阻塞 UI 主线。

---

## 附：文件改动总览（新增 14 / 改造 18 / 废弃 0-1）

**新增**：`components/layout/TopNav.tsx`、`NotebookTabsBar.tsx`、`components/notebooks/ContextMeter.tsx`、`StudioPanel.tsx`、`components/chat/Citation.tsx`、`FollowupChips.tsx`、`PodcastInlineCard.tsx`、`components/podcasts/PodcastProgressCard.tsx`、`StudioEpisodeCard.tsx`、`components/player/PlayerBar.tsx`、`AudioWaveform.tsx`、`lib/stores/player-store.ts`、`recent-notebooks-store.ts`、`notebook-context-store.ts`、`lib/hooks/use-podcast-audio.ts`、`use-podcast-progress.ts`、`lib/utils/model-context.ts`

**改造**：`AppShell.tsx`、`AppSidebar.tsx`（→TopNav 后删除）、`page.tsx`(notebook)、`SourcesColumn.tsx`、`SourceCard.tsx`、`ContextToggle.tsx`、`ContextIndicator.tsx`、`ChatColumn.tsx`、`ChatPanel.tsx`、`MessageActions.tsx`、`source-references.tsx`、`NotesColumn.tsx`、`EpisodeCard.tsx`、`GeneratePodcastDialog.tsx`、`CollapsibleColumn.tsx`、`notebook-columns-store.ts`、`CommandPalette.tsx`、`globals.css`

**废弃**：`sidebar-store.ts`（若 TopNav 完全取代 sidebar 后确认无引用）
