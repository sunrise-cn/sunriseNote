# 05 · 左栏「资料 Sources」详细设计草稿

> 参考图：`my_doc/switch-UI/14-hybrid-3col-indigo.png`（左栏区域 x:0–680）
> 现状代码：`frontend/src/app/(dashboard)/notebooks/components/SourcesColumn.tsx`、`frontend/src/components/sources/SourceCard.tsx`
> 设计稿为 2x 像素（2880px 宽对应 1440pt），文中所有 CSS 尺寸已按 ÷2 换算。
> 主题色沿用整套草稿的 indigo：`--primary: #4F46E5`（indigo-600）。

---

## 1. 栏整体结构

左栏是笔记本详情页三栏布局的第一栏，负责「管理资料 + 控制哪些资料进入对话上下文」。纵向分四段：**栏头 → 来源卡片列表（滚动区）→ 添加来源按钮 → 上下文用量卡片（固定底部）**。

```
┌────────────────────────────────────────┐
│ 资料 Sources [5]                    ⊕  │  ← 栏头：标题+计数徽章+圆形加号
├────────────────────────────────────────┤
│ ┌────────────────────────────────────┐ │
│ │ [▤] Attention Is All You Need  ○──●│ │  ← 来源卡片（toggle 开）
│ │     ✓ 已嵌入 · 3 条洞察            │ │
│ │     PDF · 24 页 · 2 天前导入       │ │
│ └────────────────────────────────────┘ │
│ ┌────────────────────────────────────┐ │
│ │ [◍] Transformer 架构详解       ○──●│ │
│ │     ✓ 已嵌入 · 2 条洞察            │ │
│ │     网页 · 博客长文 · 3 天前导入    │ │
│ └────────────────────────────────────┘ │
│ ┌────────────────────────────────────┐ │
│ │ [▶] 3Blue1Brown：神经网络      ───○│ │  ← 处理中（toggle 禁用）
│ │     转录中 68%                      │ │
│ │     ▓▓▓▓▓▓▓▓▓▓░░░░░                │ │  ← 内嵌进度条
│ └────────────────────────────────────┘ │
│                ···（滚动）···           │
│ ┌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌┐ │
│ │            ＋ 添加来源              │ │  ← 虚线按钮（随列表滚动）
│ └╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌┘ │
├────────────────────────────────────────┤
│ ┌────────────────────────────────────┐ │
│ │ ⿻ 已开启 4 个来源 · 12,400 tokens │ │  ← 上下文用量卡（固定底部）
│ │ 开关开启的资料才会进入对话上下文，   │ │
│ │ 关闭后立即移除。                     │ │
│ │ ▓▓▓▓▓▓▓▓▓▓▓▓░░░░░░░░░░░░░░░░░░    │ │
│ │ 上下文窗口              12,400/32,000│ │
│ └────────────────────────────────────┘ │
└────────────────────────────────────────┘
```

**布局规格**

| 项 | 值 | 说明 |
|---|---|---|
| 栏宽 | 320px（`w-80`），最小 280px，最大 400px | 可拖拽调宽（沿用现状 CollapsibleColumn 体系） |
| 栏内边距 | 左右 16px（`px-4`），顶部 16px | |
| 背景 | `#F4F5F7`（`bg-muted/40`），与页面浅灰底一致 | 卡片为白色形成层级 |
| 列表滚动区 | `flex-1 overflow-y-auto`，卡片间距 12px（`space-y-3`） | 现状已是无限滚动（SourcesColumn.tsx:80-98，距底 200px 预取），保留 |
| 底部用量卡 | `flex-shrink-0`，与滚动区分隔，上方 1px 分割线 `border-t border-border/60` + 12px 间距 | 不随列表滚动，始终可见 |

折叠行为沿用现状 `CollapsibleColumn`（`frontend/src/components/notebooks/CollapsibleColumn.tsx`）：折叠后只显示图标细条，展开图标为 `FileText`，标签取 `t('navigation.sources')`。

---

## 2. 栏头

```
┌──────────────────────────────────┐
│ 资料 Sources  ( 5 )           ⊕  │
└──────────────────────────────────┘
```

- **标题**：`资料 Sources`，`text-base font-semibold`（16px/600），中英并列与整套草稿导航文案风格一致。i18n：中文「资料 Sources」，英文「Sources」。key：`sources.columnTitle`。
- **计数徽章**：标题右侧 8px，浅灰圆角 pill：`bg-muted text-muted-foreground text-xs font-medium rounded-full px-2 py-0.5`，数字为当前笔记本来源总数（分页场景显示 `total` 而非已加载数，需列表接口返回 total；见 §9）。
- **「+」按钮**：右上角，圆形 28×28px（`h-7 w-7 rounded-full`），浅灰底 `bg-muted hover:bg-primary/10`，`Plus` 图标 16px（`h-4 w-4`），hover 时图标变 `text-primary`。点击 = 打开添加来源 Modal（§5）。
  - 与现状差异：现状是带文字的「添加来源 ▾」按钮 + 批量操作图标（SourcesColumn.tsx:164-203）。新设计把批量操作（全部设为洞察/全文/全部移除）挪进栏头标题左侧的 **溢出菜单**：小屏（栏宽 < 300px）时「+」右侧再出现一个 `MoreHorizontal` 图标按钮；宽屏时不显示，批量操作改由用量卡内的「管理」入口承担（§6）。**MVP 可保留现状的批量下拉，仅视觉收敛为幽灵图标按钮。**
- 栏头整体高度 40px，底部 12px 间距后接列表。

---

## 3. 来源卡片规格

### 3.1 卡片内容结构

```
┌──────────────────────────────────────────┐
│ ┌────┐                                   │
│ │ 📄 │  Attention Is All You Need   ○──● │  ← toggle（右对齐，垂直居中于标题区）
│ └────┘  ✓ 已嵌入 · 3 条洞察              │  ← 状态行
│         PDF · 24 页 · 2 天前导入          │  ← 元信息行
└──────────────────────────────────────────┘
```

- **类型图标**：左侧 40×40px（`h-10 w-10`）圆角方形底 `rounded-lg bg-muted`，内嵌 20px 图标 `text-muted-foreground`。图标规则（扩展现状 `getSourceType`，SourceCard.tsx:103-108）：

  | 类型 | 判定 | 图标（lucide） | 元信息前缀 |
  |---|---|---|---|
  | PDF | `asset.file_path` 后缀 `.pdf` | `FileText` | `PDF` |
  | 网页 | `asset.url` 存在且非 YouTube | `Globe` | `网页` |
  | 视频 | `asset.url` 为 YouTube/B 站等 | `Play`（或 `Youtube`） | `视频` |
  | 音频/播客 | 文件后缀 `.mp3/.wav/.m4a...` | `Headphones` | `音频` |
  | 文本/笔记 | 无 asset（手工输入文本） | `PenLine` | `笔记` |
  | 其他文件 | 其他扩展名 | `File` | 扩展名大写 |

- **标题**：`text-sm font-semibold leading-snug line-clamp-2 break-all`（14px/600，最多两行截断），完整标题放 `title` tooltip。现状已是 `line-clamp-2`（SourceCard.tsx:253），保留。
- **状态行**：`text-xs`（12px），按状态机渲染（§3.2）。
- **元信息行**：`text-xs text-muted-foreground`，格式 `类型 · 规格 · 相对时间`，三段用 `·` 分隔：
  - 规格：PDF→`24 页`；网页→`博客长文`（无数据时省略该段）；音视频→时长 `58:10`；文本→`1,200 字`。
  - 相对时间：用 `created`（导入时间），文案 `2 天前导入` / `昨天更新`；i18n 用现有相对时间工具，key 前缀 `sources.importedAgo` / `sources.updatedAgo`。
  - ⚠️ 页数/时长/字数现状 API 不具备，MVP 先只渲染 `类型 · 相对时间`（见 §9）。

### 3.2 状态机（状态行渲染规则）

现状卡片已有完整状态轮询（`useSourceStatus`，SourceCard.tsx:140-178，`new/queued/running/completed/failed`），新设计在此基础上重排视觉：

| 状态 | 状态行内容 | 颜色 | toggle |
|---|---|---|---|
| `completed` 且有洞察 | `✓ 已嵌入 · N 条洞察`（Check 图标 12px） | ✓ 用 `text-emerald-600`；文字 `text-muted-foreground` | 可用 |
| `completed` 无洞察 | `✓ 已嵌入` | 同上 | 可用 |
| `queued` | `排队中…` | `text-muted-foreground` | **禁用**（灰色） |
| `new` / `running` | `转录中 68%` / `处理中…`，下方内嵌进度条 | 文字 `text-primary`；进度条见下 | **禁用** |
| `failed` | `⚠ 处理失败 · 点击重试`（整行可点） | `text-red-600` | 禁用 |

- **进度条**：仅处理中显示，占卡片内容区全宽，高 6px（`h-1.5`）圆角，轨道 `bg-muted`，填充 `bg-primary`，`transition-all duration-300`。百分比数字跟在阶段词后（`转录中 68%`）。数据来源：现有 `statusData.processing_info.progress`（SourceCard.tsx:389-404）。阶段词（转录中/解析中/嵌入中）优先用 `statusData.message`（现状已展示，SourceCard.tsx:261-265），无 message 时回退 `处理中`。key：`sources.stageProcessing` / `sources.stageTranscribing`。
- **失败态**：状态行本身渲染为重试按钮（`role="button"`），`stopPropagation`，调现有 `useRetrySource`。失败原因长文放 tooltip。现状卡片底部的独立重试按钮条（SourceCard.tsx:370-386）在新设计中收敛进状态行，不再单独占一行。
- **洞察计数**：沿用现有 `insights_count` 字段（api.ts:31）。key：`sources.insightsCount`（现状已有，en-US/index.ts:323）。

### 3.3 上下文 toggle（加入/移出对话上下文）

右侧开关使用 shadcn `Switch` 默认尺寸（36×20px），开启 `bg-primary`，关闭 `bg-input`，`aria-label` 取 `sources.contextToggleAria`。

**与现状三态模式的映射（重要产品决策）**：现状是 `ContextToggle` 三态循环按钮（off → insights → full，`frontend/src/components/common/ContextToggle.tsx:49-60`；类型定义 `frontend/src/lib/types/notebook-context.ts:2`）。新设计表面是二元开关，底层仍保留三态模型：

- **开** = 沿用现状「include」默认逻辑（`frontend/src/lib/utils/source-context.ts:24-26`）：有洞察 → `insights`；无洞察 → `full`。
- **关** = `off`。
- **洞察/全文的细分**不放卡片上，改为：
  1. toggle 开启时，状态行末尾追加小字标记：`· 仅洞察`（amber `text-amber-600`）或 `· 全文`（`text-primary`）；
  2. 点击该标记可在 `insights ⇄ full` 间切换（`stopPropagation`），tooltip 说明二者差异；
  3. 栏头/用量卡的批量操作仍可一键设置。
- 处理中/失败卡片的 toggle 禁用且强制关（内容尚不可用），加 tooltip `sources.toggleDisabledProcessing`。

**交互细节**：toggle 点击 `stopPropagation`（不触发卡片打开）；切换即生效、立即更新底部用量卡（乐观更新，失败回滚 + toast）。「关闭后立即移除」的语义写进用量卡说明文案，避免用户误以为有暂存。

### 3.4 卡片点击

点击卡片任意非交互区 → 打开来源详情。沿用现状 `openModal('source', sourceId)`（SourcesColumn.tsx:147-149，详情组件 `frontend/src/components/source/SourceDetailContent.tsx`）。卡片右上不再放 `MoreVertical` 菜单；删除/移出笔记本/重试等操作收敛到详情页内 —— **MVP 过渡期**可保留现状的 hover 显现 `MoreVertical` 菜单（SourceCard.tsx:309-365），避免功能回退。

---

## 4. 卡片尺寸与视觉规格

| 项 | 值 |
|---|---|
| 卡片宽 | 栏内容区全宽（320-32 = 288px） |
| 卡片高 | 内容自适应，常规完成态约 84px；处理中（含进度条）约 100px |
| 背景/边框 | `bg-card`（白）+ `border border-border/60`；设计稿近乎无边框、靠阴影分层，故边框透明度压到 40–60% |
| 圆角 | 16px（`rounded-2xl`） |
| 阴影 | 静态 `shadow-sm`；hover `shadow-md` |
| 内边距 | 16px（`p-4`）；图标与文字区间距 12px（`gap-3`） |
| 行距 | 标题→状态行 6px，状态行→元信息行 2px |
| hover | `hover:shadow-md hover:border-primary/30 transition-all duration-200`，整卡 `cursor-pointer` |
| 选中态 | 详情打开时对应卡片：`border-primary/60 ring-1 ring-primary/20`，关闭详情后清除 |
| toggle 聚焦 | `focus-visible:ring-2 ring-primary/40 ring-offset-2`（键盘可达，a11y） |
| 暗色模式 | 卡片 `bg-card` 自动适配；进度条轨道 `bg-muted`；不新增硬编码色 |

---

## 5. 「添加来源」按钮与添加流程

### 5.1 虚线入口按钮

```
┌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌┐
┆              ＋ 添加来源                    ┆
└╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌┘
```

- 全宽、高 48px，`rounded-2xl`，`border-2 border-dashed border-muted-foreground/30 bg-transparent`。
- 文案 `＋ 添加来源`（Plus 16px + `text-sm font-medium`），`text-muted-foreground`。
- hover：`border-primary/50 text-primary bg-primary/5`。
- 位置：列表最后一项之后（随滚动），空态时居中于滚动区（见 §7）。
- key：`sources.addSource`（已有，en-US/index.ts:376）。

### 5.2 添加流程（Modal）

点击后打开 **单步 Modal**（620px 宽），三个 tab 并列，替代现状三步向导的首步（现状：`frontend/src/components/sources/AddSourceDialog.tsx` 类型/内容 → 选笔记本 → 处理进度）：

```
┌─ 添加来源 ──────────────────────────────── ✕ ─┐
│ [ 上传文件 ] [ 粘贴链接 ] [ 输入文本 ]          │
│ ┌──────────────────────────────────────────┐ │
│ │  ┌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌┐  │ │
│ │  ┆   ⬆ 拖拽文件到此处，或点击选择         ┆  │ │
│ │  ┆   支持 PDF、音频、视频、Word、MD…      ┆  │ │
│ │  └╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌┘  │ │
│ └──────────────────────────────────────────┘ │
│ ☑ 添加后立即嵌入（用于语义搜索与对话引用）      │
│                       [ 取消 ]  [ 添加 ]      │
└───────────────────────────────────────────────┘
```

- **上传文件**：拖拽区 + 点击选文件，多选；类型校验与大小提示沿用现状 `SourceTypeStep`。
- **粘贴链接**：多行文本框，每行一个 URL，实时校验（现状 `parseAndValidateUrls`，AddSourceDialog.tsx:18）。
- **输入文本**：标题（必填）+ 正文 textarea。
- **嵌入开关**：保留现状 `embed` 选项（默认开），用一行 checkbox 表达，说明文案 `sources.embedHint`。
- 因从左栏进入，目标笔记本锁定为当前笔记本：不再展示「选择笔记本」步骤（`defaultNotebookId` 现状已支持，AddSourceDialog.tsx:105-107）。
- 提交后直接关闭 Modal，新卡片以「排队中/处理中」状态插入列表顶部，进度在卡片内呈现 —— 替代现状向导的第 3 步「处理中」页。批量添加（多 URL/多文件）生成多张卡片，各管各的进度。
- 失败 toast 沿用 sonner。key 新增：`sources.addModal.title`、`sources.addModal.tabUpload/tabLink/tabText`、`sources.addModal.dropHint`、`sources.addModal.submit`。

---

## 6. 底部上下文用量指示器

```
┌──────────────────────────────────────────┐
│ ⿻ 已开启 4 个来源 · 12,400 tokens        │
│ 开关开启的资料才会进入对话上下文，关闭后   │
│ 立即移除。                                │
│ ▓▓▓▓▓▓▓▓▓▓▓▓▓░░░░░░░░░░░░░░░░░░░░░░      │
│ 上下文窗口                     12,400 / 32,000│
└──────────────────────────────────────────┘
```

固定于栏底部（不随列表滚动），浅 indigo 底卡片：`bg-primary/5 border border-primary/15 rounded-2xl p-4`。

- **标题行**：`Layers` 图标 16px `text-primary` + `text-sm font-semibold text-primary`：`已开启 {n} 个来源 · {tokens} tokens`。n = `insights + full` 模式来源数（现状 `ContextIndicator` 已有同样计数逻辑，`frontend/src/components/common/ContextIndicator.tsx:9-11`）；tokens 用千分位格式化（现状 `formatNumber` 是 12.4K 风格，ContextIndicator.tsx:18-26 —— 设计稿要求完整千分位 `12,400`，新写 `toLocaleString` 格式化，注意按 locale 输出）。
- **说明行**：`text-xs text-muted-foreground`，两行内：`开关开启的资料才会进入对话上下文，关闭后立即移除。` key：`sources.contextUsageHint`。
- **进度条**：高 6px（`h-1.5 rounded-full`），轨道 `bg-primary/15`，填充 `bg-primary`；>85% 转 `bg-amber-500`，≥100% 转 `bg-red-500`。
- **底部行**：左 `上下文窗口`（`text-xs text-muted-foreground`），右 `{used} / {max}`（`text-xs tabular-nums`）。key：`sources.contextWindowLabel`。
- **token 数据来源**：复用现有 `POST /chat/context/build`（类型见 `frontend/src/lib/types/api.ts:226-241`；`useNotebookChat.buildContext` 已把 `token_count` 存入状态，`frontend/src/lib/hooks/useNotebookChat.ts:133-173`）。新设计把它从「发消息时」提前到「toggle 变化即重新 build」（防抖 500ms），与现状 `ContextIndicator` 的数据链路一致。
- **上下文窗口上限 32,000**：现状前端没有模型上下文窗口元数据。方案：① 读取当前会话模型的 `context_window` 元数据（需后端在模型列表接口补充，见 §9）；② 缺失时隐藏进度条与 `/ {max}`，只保留 token 总数。不要把 32k 写死。

### 超限行为

| 用量 | 表现 |
|---|---|
| < 85% | 正常 indigo |
| 85–100% | 进度条 amber；用量卡标题下追加一行 `text-xs text-amber-600`：`接近上下文上限，建议关闭部分来源或改用「仅洞察」模式`（key：`sources.contextNearLimit`） |
| ≥ 100% | 进度条 red；追加 `已超出上下文窗口，发送时将自动截断较早的内容`（key：`sources.contextOverLimit`）；**不阻塞发送**（保持现状后端行为），但发送按钮旁出现警示图标 tooltip |

「仅洞察」建议链接点击后执行批量 `insights`（现状 `applyBulkSourceContext`，source-context.ts:77-87 已具备）。

---

## 7. 空态 / 加载骨架 / 错误态

### 7.1 空态（无来源）

```
│        ┌────┐         │
│        │ 📄 │         │  ← 56px 浅灰圆角底图标
│        └────┘         │
│      还没有资料        │  ← text-sm font-medium
│  添加 PDF、网页、音视频， │  ← text-xs text-muted-foreground
│  开始与资料对话         │
│ ┌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌┐ │
│ │     ＋ 添加来源      │ │  ← 虚线按钮（同 §5.1）
│ └╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌┘ │
```

- 现状用通用 `EmptyState`（SourcesColumn.tsx:214-219），新设计替换为上图定制版，CTA 直接内嵌。
- 空态时底部用量卡隐藏（无意义），或渲染为 `0 个来源 · 0 tokens` 的置灰态 —— 推荐**隐藏**。
- key：`sources.emptyTitle` / `sources.emptyDescription`（映射现状 `noSourcesYet` / `createFirstSource` 文案重写）。

### 7.2 加载骨架

首屏加载不用 spinner（现状 SourcesColumn.tsx:210-213），改为 3 张骨架卡片：`animate-pulse`，结构= 40×40 图标块 + 两行圆角灰条（标题 70% 宽、状态行 45% 宽）+ 右侧 toggle 圆角条。无限滚动翻页时列表底部追加 1 张骨架卡（替代现状 Loader2，SourcesColumn.tsx:240-244）。

### 7.3 错误态

- **列表加载失败**：滚动区居中显示 `AlertTriangle` + `资料加载失败` + `重试` 按钮（`variant="outline" size="sm"`）。key：`sources.loadFailed` / `common.retry`。
- **卡片级失败**：见 §3.2 失败态（行内重试），不弹 toast 打扰。
- **toggle 切换失败**：乐观更新回滚 + toast `无法更新上下文设置，请重试`（key：`sources.contextUpdateFailed`）。
- **token 统计失败**：用量卡标题降级为 `已开启 {n} 个来源`，隐藏 token 与进度条，不报错。

---

## 8. 与现状 SourcesColumn 的差异点

| # | 维度 | 现状 | 新设计 |
|---|---|---|---|
| 1 | 栏头 | 标题无计数；「添加来源 ▾」文字按钮 + 批量图标（SourcesColumn.tsx:164-203） | 标题 + 计数徽章；仅一个圆形「+」；批量操作收敛 |
| 2 | 卡片信息层级 | 状态徽章在标题上方，类型/洞察/topics 徽章在标题下方（SourceCard.tsx:228-294） | 图标左置；标题 → 状态行 → 元信息行三段；topics 徽章移除（详情页保留） |
| 3 | 类型图标 | 小图标混在徽章里（link/upload/text 三分，SourceCard.tsx:48-52） | 40×40 独立图标位，细分 PDF/网页/视频/音频/文本 |
| 4 | 上下文切换 | 三态循环图标按钮（ContextToggle.tsx） | 二元 Switch + 状态行「仅洞察/全文」细分标记 |
| 5 | 处理中进度 | 卡片底部独立区块 + 分隔线（SourceCard.tsx:389-404） | 状态行内嵌：阶段词+百分比一行、进度条一行 |
| 6 | 失败重试 | 卡片底部独立按钮条（SourceCard.tsx:370-386） | 状态行即重试按钮 |
| 7 | 元信息行 | 无（无相对时间、无页数/时长） | `类型 · 规格 · 相对时间` |
| 8 | 添加入口 | 栏头下拉（新建/添加已有） | 栏头「+」+ 列表尾虚线按钮；「添加已有来源」移入 Modal 第 4 个 tab 或入口菜单（MVP 可先保留栏头下拉） |
| 9 | 添加流程 | 三步向导含「选笔记本」「处理中」页 | 单 Modal 三 tab，笔记本锁定当前，进度回到卡片上 |
| 10 | 上下文用量 | 聊天栏底部的徽章条（ContextIndicator.tsx），不在左栏 | 左栏底部固定用量卡：来源数 + tokens + 窗口进度条 + 超限警示 |
| 11 | 空态/加载 | 通用 EmptyState + spinner | 定制空态带 CTA；骨架卡片 |

---

## 9. 需要的 API / 数据支持

| # | 需求 | 现状 | 缺口与建议 |
|---|---|---|---|
| 1 | 来源列表基础字段（标题/asset/insights_count/created/status） | ✅ 已具备（`SourceListResponse`，frontend/src/lib/types/api.ts:21-39） | 无 |
| 2 | 处理进度百分比与阶段文案 | ✅ `processing_info.progress` + `statusData.message`（SourceCard.tsx:389、261） | 「阶段词」依赖后端 message 文案质量，建议后端返回结构化 `stage: transcribing/embedding/...`，前端做 i18n 映射 |
| 3 | 上下文总 token 数 | ✅ `POST /chat/context/build` 返回 `token_count`（api/routers/chat.py:510-520，基于 `sunrise_note.utils.token_count`） | 无；前端需把调用时机从「发消息前」扩展为「toggle 变化后防抖调用」 |
| 4 | **每来源 token 估算**（用量卡 tooltip/明细、超限归因） | ❌ 不具备 | 方案 A（推荐 MVP）：后端在 `/chat/context/build` 响应中增加 `per_source: [{id, token_count, mode}]`——build 过程本就逐条拼内容，边际成本低；方案 B：列表接口加 `token_estimate` 字段（存库，嵌入完成后写入） |
| 5 | **模型上下文窗口上限**（进度条分母 32,000） | ❌ 前端无此元数据（仅 Ollama 有 num_ctx 设置，en-US/index.ts:924） | 模型列表接口补充 `context_window`；缺失时隐藏进度条（§6 降级方案） |
| 6 | 列表总数（栏头计数徽章，分页场景） | 需确认：现状无限滚动用 `hasNextPage`（SourcesColumn.tsx:38-40） | 分页响应需含 `total`；若已含则直接用 |
| 7 | 元信息行规格（页数/音视频时长/字数） | ❌ 不具备 | MVP 不渲染该段；后续由 content-core 提取时写入 `asset.metadata`（duration/pages/word_count） |
| 8 | 文件类型细分（PDF/音频/视频） | 半具备：`asset.file_path` / `asset.url` 可推断 | 前端先按扩展名/URL 规则推断即可，无需后端改动 |

---

## 10. i18n key 建议汇总

新增 key 挂在现有 `sources.*` 命名空间下（结构参考 frontend/src/lib/locales/en-US/index.ts:264），需同步全部 15 个 locale 目录（zh-CN 为设计基准文案）：

```ts
sources: {
  columnTitle: '资料 Sources',            // en: 'Sources'
  sourceCount: '{count}',                  // 计数徽章
  addSource: '添加来源',                   // 已有
  importedAgo: '{time}导入',               // en: 'Imported {time}'
  updatedAgo: '{time}更新',
  embeddedWithInsights: '已嵌入 · {count} 条洞察',
  embedded: '已嵌入',
  stageProcessing: '处理中',
  stageTranscribing: '转录中 {percent}%',
  stageQueued: '排队中…',
  failedRetry: '处理失败 · 点击重试',
  modeInsightsOnly: '仅洞察',
  modeFullContent: '全文',
  toggleDisabledProcessing: '处理完成后才能加入对话上下文',
  contextToggleAria: '加入或移出对话上下文',
  contextUsageTitle: '已开启 {count} 个来源 · {tokens} tokens',
  contextUsageHint: '开关开启的资料才会进入对话上下文，关闭后立即移除。',
  contextWindowLabel: '上下文窗口',
  contextNearLimit: '接近上下文上限，建议关闭部分来源或改用「仅洞察」模式',
  contextOverLimit: '已超出上下文窗口，发送时将自动截断较早的内容',
  loadFailed: '资料加载失败',
  contextUpdateFailed: '无法更新上下文设置，请重试',
  emptyTitle: '还没有资料',
  emptyDescription: '添加 PDF、网页、音视频，开始与资料对话',
  addModal: { title, tabUpload, tabLink, tabText, dropHint, submit },
}
```

插值统一用 `{count}` / `{tokens}` 占位（沿用现状 `insightsCount` 的 `.replace('{count}', …)` 约定，en-US/index.ts:323）；数字格式化走 `Intl.NumberFormat(locale)`，保证 en 输出 `12,400`、zh 输出 `12,400`、de 输出 `12.400` 等本地化形式。

---

## 附：实施分期建议

- **P0（视觉重构，纯前端）**：§1–§5、§7、§8 中 1/2/3/5/6/9/11 项；toggle 二元化（§3.3）；用量卡复用现有 buildContext token（分母缺失时降级）。
- **P1（数据增强）**：`/chat/context/build` 返回 per-source token（§9-4）；模型 `context_window`（§9-5）；用量卡进度条启用。
- **P2（锦上添花）**：元信息行规格段（§9-7）；选中态与详情联动高亮；批量操作入口迁移。
