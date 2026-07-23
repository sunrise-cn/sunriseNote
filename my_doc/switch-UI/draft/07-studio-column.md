# 07 · 右栏「产出 Studio」与底部全局播放器 — 详细设计草稿

> 参考图：`my_doc/switch-UI/14-hybrid-3col-indigo.png`（右栏 x:2140–2880，底部播放器 y:1680–1800）
> 现状代码：`frontend/src/app/(dashboard)/notebooks/components/NotesColumn.tsx`、`frontend/src/components/podcasts/`
> 定位：笔记本详情页第三栏，把「笔记 + 播客」统一为笔记本的**产出流（Studio）**；底部新增全局音频播放器条。

---

## 1. 右栏整体结构

### 1.1 布局参数

| 项 | 值 | 说明 |
|---|---|---|
| 栏宽 | 展开 `w-[360px]` / `xl:w-[400px]`；收起 `w-12` | 参考图 2880px 稿中右栏约 370px 逻辑宽 |
| 收起态 | 复用 `CollapsibleColumn`（`frontend/src/components/notebooks/CollapsibleColumn.tsx:17`），竖排「产出」+ `Sparkles` 图标 | 与 Sources/Notes 两栏行为一致 |
| 栏内边距 | `p-4`（16px），卡片间距 `space-y-3`（12px） | |
| 背景 | 栏 `#F5F6F8`（`bg-muted/40`）；卡片白色 `rounded-xl`（12px）`shadow-sm` | |
| 主题色 | indigo-600 `#4F46E5`；浅底 indigo-50 `#EEF2FF`；辅助灰 text `#6B7280`、分隔线 `#E5E7EB` | |
| 滚动 | 头部（标题+按钮+tabs）`flex-shrink-0` 固定；产出流列表独立 `overflow-y-auto` | |

### 1.2 结构 ASCII 线框

```
┌──────────────────────────────────────┐
│ 产出 Studio                    [ 4 ] │  ← 栏头：标题 + 计数 chip
├──────────────────────────────────────┤
│ [🎧 生成播客] [📝 新建笔记] [✦更多▾] │  ← 三个操作按钮（一行）
├──────────────────────────────────────┤
│ ( 全部 )   播客    笔记              │  ← 过滤 tabs，激活=indigo 实心
├──────────────────────────────────────┤
│ ┌──────────────────────────────────┐ │
│ │ ╭───╮  AI 研究播客 · 第 3 期      │ │
│ │ │45%│  合成语音中·主播:小宇&晓晓  │ │  ← 生成中播客卡片（置顶）
│ │ ╰───╯ ─────────────────────────  │ │
│ │ 阶段1   阶段2   阶段3    阶段4   │ │
│ │ 大纲✓   脚本✓   语音45%  混音○  │ │
│ └──────────────────────────────────┘ │
│ ┌──────────────────────────────────┐ │
│ │ (▶)  第 2 期：注意力机制详解      │ │
│ │      12:34 · 小宇 & 晓晓          │ │  ← 已完成音频卡片
│ │ ┌────────────────────────┐ [1.0x]│ │
│ │ │▁▃▅▇▅▃▁ ▁▃▅▃▁▁▃▅▃▁▁▃▁│        │ │  ← 波形：已播=indigo
│ │ └────────────────────────┘        │ │
│ └──────────────────────────────────┘ │
│ ┌──────────────────────────────────┐ │
│ │ [✎] RAG 检索增强要点      [AI生成]│ │
│ │ 检索增强生成的核心流程：检索器先… │ │  ← 笔记卡片（摘要 3 行截断）
│ │ #RAG #LLM          昨天·引用 3 处 │ │
│ └──────────────────────────────────┘ │
│ ┌──────────────────────────────────┐ │
│ │ [✎] 注意力机制小结           [我的]│ │
│ │ Q·Kᵀ 缩放打分 → softmax → …      │ │
│ │ #Transformer              3 天前  │ │
│ └──────────────────────────────────┘ │
│                 ⋮  （向下滚动）       │
└──────────────────────────────────────┘
```

### 1.3 列表排序规则（「全部」tab）

1. **生成中的播客置顶**（`job_status` ∈ running/processing/pending/submitted，见 `frontend/src/lib/types/podcasts.ts:88-93` 的 `ACTIVE_EPISODE_STATUSES`），多个时按创建时间倒序；
2. 其余条目（已完成播客 + 笔记）合并后按 `created`/`updated` 倒序混排；
3. 失败的播客不沉底：保留在时间序中，卡片呈红色失败态（见 5.4），避免用户找不到失败任务。

---

## 2. 栏头：「产出 Studio」+ 计数

```
产出 Studio   ⌈ 4 ⌉
```

- 标题：`text-lg font-semibold`（18px），文案「产出 Studio」。
  - 中文语言环境显示「产出 Studio」；英文 `Studio`。命名刻意脱离「笔记 Notes」，因为该栏已升级为播客+笔记的产出聚合。
- 计数 chip：标题右侧 8px，`rounded-full bg-muted px-2 py-0.5 text-xs font-medium text-muted-foreground`，数字 = **当前 tab 下的条目数**（全部 = 播客数 + 笔记数）。
- 栏头右侧保留列收起按钮（复用 `createCollapseButton`，`CollapsibleColumn.tsx:69`）。
- 现状 `NotesColumn.tsx:89` 的栏头只有「笔记」标题，无计数；计数为新增。

---

## 3. 三个操作按钮

```
┌─────────────┐ ┌─────────────┐ ┌─────────────┐
│ 🎧 生成播客  │ │ 📝 新建笔记  │ │ ✦ 更多能力 ▾ │
└─────────────┘ └─────────────┘ └─────────────┘
   主按钮           次按钮           幽灵/虚线按钮
```

一行三按钮，`flex gap-2`，高度 `h-9`（36px），`rounded-lg text-sm font-medium`，图标 16px 居左。窄栏（<340px）时「更多能力」收缩为仅图标 `w-9`。

### 3.1 生成播客（主按钮）

- 样式（按参考图）：`bg-indigo-50 text-indigo-700 hover:bg-indigo-100`，图标 `Headphones`。
  - 备选：实心 `bg-indigo-600 text-white`。建议沿用参考图的浅色主按钮——右栏是高频操作区，实心 indigo 与 tabs 激活态撞色过重。
- 行为：打开现有 `GeneratePodcastDialog`（`frontend/src/components/podcasts/GeneratePodcastDialog.tsx`），并**预填当前 notebook_id**（生成接口已接受 `notebook_id`，`api/routers/podcasts.py:52`）。
- 生成中已有进行任务时按钮不禁用（允许排队多期），但按钮旁出现转圈小圆点提示进行中数量。

### 3.2 新建笔记（次按钮）

- 样式：`variant="outline"` 白底灰边，图标 `PencilLine`（或现状的 `Plus`）。
- 行为：打开现有 `NoteEditorDialog`（现状入口在 `NotesColumn.tsx:109-118`，交互不变）。

### 3.3 「+ 更多能力」下拉

- 样式：`border-dashed border text-muted-foreground` 虚线幽灵按钮，图标 `Sparkles` + `ChevronDown`。
- 菜单项（shadcn `DropdownMenu`）：

| 菜单项 | 状态 | 说明 |
|---|---|---|
| 自定义转换（Transformation） | ✅ 一期可接入 | 跳转/打开现有转换流程 |
| 学习卡片 / 测验 | 🔜 占位 `disabled` + 「敬请期待」角标 | 二期 |
| 思维导图 | 🔜 占位 | 二期 |
| 导出笔记本摘要 | 🔜 占位 | 二期 |

- 占位项必须 `disabled` 且带 `Soon` 徽章，不做空跳转。

---

## 4. 过滤 tabs：全部 / 播客 / 笔记

```
( 全部 )  播客  笔记
```

- 样式：pill 组 `flex gap-2`，高 `h-8`（32px），`rounded-full px-4 text-sm`。
  - 激活：`bg-indigo-600 text-white`；
  - 未激活：`bg-white border text-muted-foreground hover:text-foreground hover:border-foreground/20`。
- 行为：纯前端过滤，不重新请求；选中态按笔记本持久化到 zustand（可挂在现有 `useNotebookColumnsStore` 同目录新 store）。
- tabs 不带计数（参考图无）；计数集中在栏头（见 §2），随 tab 切换变化。
- 键盘可达：标准 `Tabs` 语义（shadcn `Tabs` 或按钮组 + `role="tablist"`）。

---

## 5. 播客卡片（生成中）

```
┌────────────────────────────────────────┐
│  ╭────╮   AI 研究播客 · 第 3 期          │
│  │ 45%│   ● 合成语音中 · 主播：小宇&晓晓 │
│  ╰────╯   ─────────────────────────── │
│  阶段 1  │ 阶段 2  │ 阶段 3  │ 阶段 4  │
│  大纲 ✓  │ 脚本 ✓  │ 语音 45%│ 混音 ○  │
└────────────────────────────────────────┘
```

### 5.1 卡片结构

- 容器：白色卡片 `rounded-xl p-4 shadow-sm`；生成中卡片加 `ring-1 ring-indigo-100` 轻强调。
- 上半区 `flex gap-3`：
  - **进度环**：56×56px SVG 环形，`stroke-width 5`，轨道 `#E5E7EB`，弧线 `#4F46E5`，`stroke-linecap: round`，从 12 点钟方向顺时针；中心 `text-xs font-semibold text-indigo-600` 显示「45%」。弧线随进度动画过渡 `transition: stroke-dashoffset .5s ease`。
  - **标题** `text-sm font-semibold`：「{profileName} · 第 N 期」。「第 N 期」= 该 notebook 内第几个 episode（依赖 §11 的 notebook 关联；未落地前只显示 `episode.name`）。
  - **状态行** `text-xs text-muted-foreground`：前置 6px indigo 呼吸圆点（`animate-pulse`），文案「{阶段动词} · 主播：{speaker1} & {speaker2}」。阶段动词映射：大纲→「生成大纲中」、脚本→「撰写脚本中」、语音→「合成语音中」、混音→「混音处理中」。主播名取 `speaker_profile.speakers[].name`（数据结构见 `frontend/src/lib/types/podcasts.ts:28-34`）。
- 分隔线 `border-t my-3`。
- **四阶段行**：4 等分格子 `grid grid-cols-4 divide-x`：
  - 上排 `text-[10px] text-muted-foreground`：「阶段 1…4」；
  - 下排 `text-xs font-medium`：阶段名 + 状态符号。
  - 状态视觉：完成 = 名称 + `✓`（`Check` 图标，text-foreground）；进行中 = 名称 + 百分比，`text-indigo-600 font-semibold`；未开始 = 名称 + 空心圆 `○`，`text-muted-foreground/60`。

### 5.2 四阶段与总进度换算（建议值）

| 阶段 | key | 完成权重 | 累计 |
|---|---|---|---|
| 大纲 | `outline` | 15% | 15% |
| 脚本 | `transcript` | 35% | 50% |
| 语音 | `tts` | 40% | 90% |
| 混音 | `mixing` | 10% | 100% |

总进度 = Σ已完成阶段权重 + 当前阶段权重 × 阶段内进度。后端尚无分阶段进度时的**过渡推断**（hack，标记 TODO 移除）：`pending/submitted`→5%；`running` 且 `outline` 为空→大纲阶段 50%；有 `outline` 无 `transcript`→脚本 50%；有 `transcript` 无 `audio_url`→语音阶段按已运行时长估算封顶 95%。

### 5.3 轮询

沿用 `usePodcastEpisodes` 的 15s 条件轮询（`frontend/src/lib/hooks/use-podcasts.ts:58`，仅存在活跃 episode 时启动）。一期不做 WebSocket；进度环动画掩盖轮询粒度。

### 5.4 失败态

- 进度环变红（弧线 `text-red-500`），中心显示 `!`；
- 状态行改显示 `error_message` 首行截断（现状字段已存在，`EpisodeCard.tsx:426-431` 同款展示）；
- 卡片底部出现「重试」`outline` 小按钮 +「删除」ghost 按钮，复用 `useRetryPodcastEpisode` / `useDeletePodcastEpisode`（现状逻辑 `EpisodeCard.tsx:384-416`）。

### 5.5 点击行为

点击卡片 → 打开现有 episode 详情 Dialog（大纲/脚本/摘要三 tab，`EpisodeCard.tsx:247-383`），一期直接复用，不新做详情页。

---

## 6. 已完成音频卡片

```
┌────────────────────────────────────────┐
│ (▶)  第 2 期：注意力机制详解            │
│      12:34 · 小宇 & 晓晓                │
│ ┌───────────────────────────┐  ┌─────┐ │
│ │ ▁▃▅▇▅▃▁▁▃▅▃▁▁▃▅▇▅▃▁▁▃▅▃▁ │  │1.0x │ │
│ └───────────────────────────┘  └─────┘ │
└────────────────────────────────────────┘
```

- **播放按钮**：40px 圆形 `bg-indigo-600`，白色 `Play` 图标；当前集正在播放时变为 `Pause`。点击 = 载入底部全局播放器并播放（见 §8），**不在卡片内嵌 `<audio>`**（现状 `EpisodeCard.tsx:421` 的原生播放器废弃）。
- **标题** `text-sm font-semibold` 单行截断；**副标题** `text-xs text-muted-foreground`：「{mm:ss 时长} · {主播名}」。
- **波形条**：容器 `bg-muted/60 rounded-lg h-12 px-2 flex items-center`，条宽 2px、间距 2px、圆角 1px，高度按峰值 20%–100% 映射；**已播部分 indigo-500，未播 `#D1D5DB`**。条数按容器宽度自适应（约 48–64 根）。
  - 波形数据一期方案：客户端 `AudioContext.decodeAudioData` 提取 peaks 并缓存于内存（音频文件需先经 `resolvePodcastAssetUrl` 鉴权加载，现状逻辑 `EpisodeCard.tsx:150-205`）；解码完成前渲染由 episode id 做种子的确定性伪波形作占位。
  - 点击波形任意位置 = seek（跳转并同步全局播放器）。
- **倍速 chip**：`text-xs border rounded-md px-1.5 py-0.5`，显示当前倍速「1.0x」；点击循环 1.0 → 1.25 → 1.5 → 2.0 → 0.75 → 1.0，与底部播放器联动（同一 store）。
- **hover 浮现操作**（卡片右上，`opacity-0 group-hover:opacity-100`）：详情 `Info`、下载 `Download`、删除 `Trash2`（沿用 `NotesColumn.tsx:175-198` 的 group-hover 模式）。
- 正在全局播放器中播放的卡片：波形容器加 `ring-1 ring-indigo-200`，播放按钮为 Pause，波形已播部分随播放实时推进。

---

## 7. 笔记卡片

```
┌────────────────────────────────────────┐
│ ┌──┐                                   │
│ │✎ │  RAG 检索增强要点        [AI 生成] │
│ └──┘                                   │
│ 检索增强生成的核心流程：检索器先召回相   │
│ 关段落，拼接进上下文后交给生成器产出…   │
│ #RAG  #LLM               昨天 · 引用 3 处│
└────────────────────────────────────────┘
```

- 容器与播客卡片同款（`rounded-xl p-4 bg-white shadow-sm`），保证栏内卡片语言统一。
- **图标**：28×28 `bg-muted rounded-md` 内放 `PencilLine` 14px（AI 笔记可用 `Bot`，延续现状 `NotesColumn.tsx:145-149` 的 Bot/User 区分；图标二选一即可，推荐统一铅笔 + 靠徽章区分）。
- **标题** `text-sm font-semibold` 单行截断（现状 `break-all` 全显示，参考图为截断）。
- **徽章**（右上）：
  - AI 生成：`bg-indigo-50 text-indigo-700 border-transparent text-xs`；
  - 我的：`bg-muted text-muted-foreground text-xs`。
  - 复用现有 key：`common.aiGenerated`（"AI 生成"）、`common.human`（zh-CN 现为"人类"，建议改译"我的"，见 §12）。
- **摘要**：`text-sm text-muted-foreground line-clamp-3`（与现状 `NotesColumn.tsx:207` 一致），三行截断。
- **标签 chips**：`text-xs bg-muted rounded px-1.5 py-0.5 text-muted-foreground`，形如 `#RAG`。最多展示 3 个，超出 `+2`。
  - ⚠️ 现状 `NoteResponse` 无 tags 字段——一期方案：不存库，前端从正文提取 `#xxx` 形式标签渲染；二期再做结构化标签（§11）。
- **底部行**：左侧 tags，右侧 `text-xs text-muted-foreground`：「{相对时间} · 引用 N 处」。相对时间沿用 `formatDistanceToNow + getDateLocale`（现状 `NotesColumn.tsx:157-160`）。「引用 N 处」= 笔记关联的来源/洞察数，现状无此数据，接口未备好前**隐藏该段**而非显示 0。
- **点击**整卡 → `NoteEditorDialog` 编辑（现状行为不变）；**hover** 右上浮现 ⋯ 菜单（删除，沿用现状 `ConfirmDialog` 流程）。
- 现状卡片上的**上下文开关**（`NotesColumn.tsx:164-172` 的 `ContextToggle`）从卡面移除，收进 ⋯ 菜单或编辑器内——参考图卡面更干净，且新交互里「产出参与对话上下文」的语义需要重新定义（播客无法做上下文）。

---

## 8. 底部全局播放器条

### 8.1 布局线框（1440px 逻辑宽）

```
┌──────────────────────────────────────────────────────────────────────────┐
│ (▶) 第 2 期：注意力机制详解        ▁▃▅▇▅▃▁▁▃▅▃▁▁▃▅▇▅▃▁▁▃▅▃▁▁▃      03:12 / 12:34 [1.0x] [−] [×] │
│     AI 研究播客 · 小宇 & 晓晓      （已播 indigo / 未播灰）                              │
└──────────────────────────────────────────────────────────────────────────┘
   ← w-1/4, min 240px →        ← flex-1, max-w-720px 居中 →   ← w-1/4 右对齐 →
```

### 8.2 规格

| 区域 | 规格 |
|---|---|
| 容器 | `fixed bottom-0 inset-x-0 z-50 h-16`（64px），`bg-white/95 backdrop-blur border-t shadow-[0_-2px_12px_rgba(0,0,0,0.06)]`，左右 `px-4`；出现时三栏主区域底部加 `pb-16` 防遮挡 |
| 左：信息簇 | 播放/暂停 40px indigo 圆钮 + 两行文本：标题 `text-sm font-medium truncate`、副标题 `text-xs text-muted-foreground truncate`「{播客名} · {主播}」；簇宽 `w-1/4 min-w-[240px]` |
| 中：波形 | `flex-1 max-w-[720px] mx-auto h-10`，规格同 §6 波形（已播 indigo / 未播 `#D1D5DB`）；hover 显示位置预览竖线 + 气泡时间戳；点击/拖拽 seek |
| 右：控制簇 | `w-1/4 flex justify-end items-center gap-3`：时间 `text-xs tabular-nums text-muted-foreground`「03:12 / 12:34」；倍速 chip（同 §6）；收起按钮 `ChevronDown` ghost icon；关闭 `X` ghost icon（`text-muted-foreground hover:text-foreground`） |

### 8.3 行为与状态机

- **播放内核**：单一 `HTMLAudioElement` 实例挂在 `PlayerProvider`（Context + zustand `usePlayerStore`），字段：`{ episodeId, audioUrl, title, subtitle, position, duration, rate, isPlaying, minimized }`。
- **载入**：点任意音频卡片播放键 → 若该集未加载则经鉴权 fetch 拿 blob URL（复用 `EpisodeCard.tsx:150-205` 的逻辑，上提到 store）；`canplay` 后自动播放。
- **断点续播**：`position` 以 `episodeId` 为键写 `localStorage`（节流 5s）；再次载入同一集从记录点恢复；播放完毕清除记录。
- **收起为迷你条**：点 `ChevronDown` → 整条向左下收起为右下浮动的迷你条：`fixed bottom-4 right-4 h-12 rounded-full bg-white shadow-lg border flex items-center gap-2 pl-1 pr-3`——内含 32px 播放圆钮（外圈 SVG 环形进度）、标题单行 120px 截断、`X`。点迷你条主体展开回全条。`minimized` 持久化到 localStorage。
- **关闭 `X`**：暂停并卸载当前集，整条下滑隐藏（`translate-y-full` 过渡 200ms）；清空续播记录。
- **键盘**：播放器获得焦点时 `Space` 播放/暂停、`←/→` ±5s、`↑/↓` 倍速。全局快捷键不做（避免与输入框冲突）。
- **路由切换不中断**：播放器挂在 dashboard layout 层，笔记本间跳转、甚至离开笔记本页都继续播放；删除正在播放的 episode 时先弹确认「正在播放，删除将停止播放」。
- **移动端（<md）**：中央波形降级为 2px 进度 hairline，时间只显示当前进度；迷你条不变。

### 8.4 与右栏的联动

- 全局播放器中的 episode = 右栏某音频卡片的「激活态」（§6 的 ring + 实时波形）。
- 右栏生成中卡片完成后（轮询发现 `job_status → completed` 且出现 `audio_url`），toast 提示「《第 3 期》已生成完毕」，点 toast 直接载入播放器。

---

## 9. 空态 / 加载态

### 9.1 右栏加载态

- 骨架屏 3 张：播客卡骨架（圆环 placeholder + 两行 `bg-muted animate-pulse` 圆角条）、音频卡骨架（圆钮 + 波形区灰块）、笔记卡骨架（三行灰条）。沿用 shadcn `Skeleton`。

### 9.2 右栏空态

| 场景 | 内容 |
|---|---|
| 全部空（无笔记无播客） | 居中大图标 `Sparkles` 40px `text-muted-foreground/50`；标题 `text-sm font-medium`「还没有产出」；描述 `text-xs text-muted-foreground`「生成播客或撰写笔记，把研究沉淀为成果」；下方并排两个小按钮「生成播客」「新建笔记」 |
| 播客 tab 空 | 图标 `Headphones`，文案「暂无播客」，CTA「生成第一期播客」 |
| 笔记 tab 空 | 图标 `StickyNote`，文案「暂无笔记」（复用 `notebooks.noNotesYet`），CTA「新建笔记」 |
| 加载失败 | `AlertCircle` + 「加载失败」+「重试」按钮（现状 EpisodesTab 有同款 Alert，`EpisodesTab.tsx:120-128`） |

### 9.3 播放器空态

无加载集时**整条不渲染**（不占位、不显示 disabled 态）。音频加载失败：播放器条内标题区变为红色「音频加载失败」+ 重试图标，不阻断页面。

---

## 10. 与现状的差异点

### 10.1 对比 `NotesColumn.tsx`（笔记栏）

| 维度 | 现状 | 新设计 |
|---|---|---|
| 定位 | 纯笔记栏，标题「笔记」（`NotesColumn.tsx:89`） | 「产出 Studio」= 笔记 + 播客聚合流，带计数 chip |
| 头部操作 | 批量上下文下拉 +「撰写笔记」（`:91-118`） | 生成播客（主）/ 新建笔记 / 更多能力下拉；批量上下文入口随 ContextToggle 一起收敛（§7） |
| 过滤 | 无 | 全部/播客/笔记 tabs |
| 笔记卡片 | Bot/User 图标 + 徽章 + 全文标题 + 3 行摘要 + 上下文开关 + 删除（`:137-211`） | 图标方块 + 单行标题 + 徽章 + 3 行摘要 + tags + 引用数；上下文开关移入 ⋯ 菜单 |
| 收起 | `CollapsibleColumn` 竖条 | 保留，图标改 `Sparkles`、label 改「产出」 |

### 10.2 对比播客现状（`/podcasts` 独立页 + `EpisodeCard.tsx`）

| 维度 | 现状 | 新设计 |
|---|---|---|
| 信息架构 | 全局独立页，按状态分四组列出（`EpisodesTab.tsx:145-174`），与笔记本无关联 | 内嵌笔记本右栏，按 notebook 过滤；独立页可保留为「全部播客」管理视图 |
| 状态呈现 | 粗粒度徽章：处理中/已完成/失败/排队（`EpisodeCard.tsx:46-100`） | 生成中卡片：进度环 + 四阶段进度条；失败卡片内联重试 |
| 播放 | 卡片内原生 `<audio controls>`（`EpisodeCard.tsx:263`、`:421`） | 底部全局播放器条 + 波形 seek + 倍速 + 断点续播 + 迷你条 |
| 波形 | 无 | 客户端解码 peaks（一期） |
| 操作 | 详情/重试/删除按钮平铺 | hover 浮现 ⋯ 图标操作 |

---

## 11. 需要的 API / 数据支持

| # | 需求 | 现状 | 缺口与建议 |
|---|---|---|---|
| 1 | **播客按笔记本过滤** | `GET /podcasts/episodes` 全量返回（`api/routers/podcasts.py:86` → `PodcastEpisode.get_all`，`api/podcast_service.py:141-150`）；`PodcastEpisode` 类型无 `notebook_id`（`frontend/src/lib/types/podcasts.ts:52-65`）；生成请求虽接收 `notebook_id`（`api/routers/podcasts.py:52`）但未持久化为可查关系 | 🔴 必须：episode 表加 `notebook_id` 列 + 列表接口加 `?notebook_id=` 过滤；「第 N 期」命名也依赖此关联 |
| 2 | **分阶段进度** | `get_job_status` 读取 `progress` 字段但用的是 `getattr(status, "progress", None)` 兜底（`api/podcast_service.py:132`），命令状态模型里**根本没有该字段**（`sunrise_note/database/` 全文无 `progress`），实际恒为 `None`；前端只有 15s 轮询的粗粒度 `job_status` | 🔴 必须：pg_commands 状态加 `progress: int(0-100)` + `stage: enum(outline/transcript/tts/mixing)`，在 `commands/podcast_commands.py` 各阶段完成后写入；过渡期用 §5.2 的前端推断兜底 |
| 3 | **音频时长** | episode 无 duration 字段 | 🟡 一期前端加载音频后读 `audio.duration` 回填显示即可；二期生成完成后落库 `duration_seconds` |
| 4 | **波形 peaks** | 无 | 🟡 一期客户端 `decodeAudioData` 提取（§6）；二期生成时预计算 peaks JSON 与音频一并存储，省客户端解码 |
| 5 | **笔记 tags** | `NoteResponse` 无 tags | 🟢 一期前端解析正文 `#tag`；二期结构化 |
| 6 | **笔记引用数** | 无关联数据 | 🟢 接口备好前隐藏该文案（§7） |
| 7 | **播放位置持久化** | — | 🟢 纯前端 localStorage，无需 API |
| 8 | 主播名展示 | 已有：`episode.speaker_profile.speakers[].name`（`types/podcasts.ts:36-45`） | ✅ 无缺口 |

**结论**：右栏 UI 一期可落地的阻塞项只有 #1（否则右栏播客列表无法按笔记本隔离）；#2 决定四阶段进度条是「真实进度」还是「估算动画」，建议一并做。播放器条不依赖任何后端改动。

---

## 12. i18n key 建议

新增命名空间 `studio` 与 `player`（各语言文件 `frontend/src/lib/locales/<lang>/index.ts` 同步补全，zh-CN 示例）：

```ts
studio: {
  title: "产出 Studio",            // en: "Studio"
  count: "{count}",
  generatePodcast: "生成播客",     // 可直接复用现有 podcasts.generateBtn（zh-CN:554）
  newNote: "新建笔记",
  moreActions: "更多能力",
  more: { transform: "自定义转换", quiz: "学习卡片", mindmap: "思维导图", exportSummary: "导出摘要", soon: "敬请期待" },
  tabs: { all: "全部", podcasts: "播客", notes: "笔记" },
  stages: { outline: "大纲", transcript: "脚本", tts: "语音", mixing: "混音", stageN: "阶段 {n}" },
  status: { outline: "生成大纲中", transcript: "撰写脚本中", tts: "合成语音中", mixing: "混音处理中", speakers: "主播：{names}" },
  episode: { issueN: "第 {n} 期", retry: "重试", generatedToast: "《{name}》已生成完毕" },
  note: { citations: "引用 {count} 处" },
  empty: { title: "还没有产出", desc: "生成播客或撰写笔记，把研究沉淀为成果", noPodcasts: "暂无播客", firstPodcast: "生成第一期播客" },
},
player: {
  play: "播放", pause: "暂停", speed: "倍速", minimize: "收起", expand: "展开播放器",
  close: "关闭", loadError: "音频加载失败", deletePlayingConfirm: "正在播放，删除将停止播放",
},
```

可直接复用的现有 key：`common.notes`、`common.aiGenerated`（"AI 生成"，`zh-CN:71`）、`common.human`（现为"人类"，`zh-CN:72`，本设计建议译文改"我的"，需评估对其它页面的影响或另立 `studio.note.mine`）、`notebooks.noNotesYet`、`podcasts.processingLabel`。

---

## 13. 实施分期建议

- **一期（MVP）**：右栏 Studio 结构 + tabs + 三个按钮（更多能力仅转换可用）+ 笔记卡片改版 + 播客卡片（估算进度版）+ 底部播放器（含迷你条、续播、倍速）+ 空态/加载态。依赖后端 #1。
- **二期**：真实四阶段进度（后端 #2）、波形 peaks 落库（#4）、笔记 tags/引用数（#5/#6）、更多能力菜单项逐个点亮、WebSocket 替代轮询。
