# 01 · 现状审计（Current State Audit）

> 目的：在动手重设计前，把 Sunrise Note 前端现状摸清——有哪些页面、每页由什么构成、核心流程怎么跑、状态怎么管、以及与新设计参考图（`my_doc/switch-UI/14-hybrid-3col-indigo.png`）之间的差距。
>
> 审计范围：`frontend/src/app/(dashboard)/`、`frontend/src/components/`（重点 layout / notebooks / source / sources / podcasts / search）、`frontend/src/lib/`（stores、hooks、api）。
> 参考图：2880×1800，已按区域放大核对细节（顶部导航、三栏、底部播放器）。
> 引用代码格式：`路径:行号`（行号以审计时为准，后续重构后可能漂移）。

---

## 1. 页面与路由清单

技术栈：Next.js 16（App Router）+ React 19 + TypeScript；全部页面为 `'use client'` 客户端组件；样式 Tailwind CSS 4 + shadcn/ui；服务端状态 TanStack Query；客户端状态 Zustand；i18n i18next。

| # | 路由 | 页面文件 | 是否带侧边栏 | 一句话说明 |
|---|------|----------|--------------|-----------|
| 1 | `/` | `frontend/src/app/page.tsx` | — | 直接 `redirect('/notebooks')` |
| 2 | `/login` | `frontend/src/app/(auth)/login/page.tsx` | 否 | 密码登录（`LoginForm`），成功后回跳 `redirectAfterLogin` |
| 3 | `/notebooks` | `frontend/src/app/(dashboard)/notebooks/page.tsx` | 是 | 笔记本列表（活跃 + 归档分组、搜索、新建） |
| 4 | `/notebooks/[id]` | `frontend/src/app/(dashboard)/notebooks/[id]/page.tsx` | 是 | **核心页**：笔记本详情，三栏（Sources / Notes / Chat） |
| 5 | `/sources` | `frontend/src/app/(dashboard)/sources/page.tsx` | 是 | 全部来源表格（排序、键盘导航、无限滚动） |
| 6 | `/sources/[id]` | `frontend/src/app/(dashboard)/sources/[id]/page.tsx` | **否** | 来源详情 + 单来源聊天，全屏无侧边栏，靠"返回"按钮退出 |
| 7 | `/search` | `frontend/src/app/(dashboard)/search/page.tsx` | 是 | "提问（Ask)"与"搜索"双 Tab；支持 `?q=&mode=` URL 参数直达 |
| 8 | `/podcasts` | `frontend/src/app/(dashboard)/podcasts/page.tsx` | 是 | 播客剧集（按状态分组）+ 模板（episode/speaker profiles）双 Tab |
| 9 | `/settings` | `frontend/src/app/(dashboard)/settings/page.tsx` | 是 | 内容处理引擎、嵌入策略、文件管理（`SettingsForm`） |
| 10 | `/settings/api-keys` | `frontend/src/app/(dashboard)/settings/api-keys/page.tsx` | 是 | 模型与凭证管理（1448 行大页面）：凭证 CRUD、模型发现/注册、四类默认模型指派 |
| 11 | `/transformations` | `frontend/src/app/(dashboard)/transformations/page.tsx` | 是 | 转换（自定义 prompt）列表 + Playground 双 Tab |
| 12 | `/advanced` | `frontend/src/app/(dashboard)/advanced/page.tsx` | 是 | 系统信息 + 重建嵌入索引 |
| — | `/config` | `frontend/src/app/config/route.ts` | — | 非页面，是 API route（向前端下发运行时配置） |

**全局外壳**：`(dashboard)/layout.tsx:54-62` 做登录守卫，包裹 `ErrorBoundary → CreateDialogsProvider → {children} + ModalProvider + CommandPalette`。注意：**侧边栏不在 layout 里**，而是每个页面自己包 `<AppShell>`（`AppShell.tsx:12-18` = `AppSidebar` + `SetupBanner` + 内容区）。这导致 `/sources/[id]` 没有侧边栏，导航体验不一致。

**导航结构**（`AppSidebar.tsx:46-75`）：四个分组——
- 收集：来源 `/sources`
- 处理：笔记本 `/notebooks`、提问与搜索 `/search`
- 创作：播客 `/podcasts`
- 管理：模型 `/settings/api-keys`、转换 `/transformations`、设置 `/settings`、高级 `/advanced`

侧边栏可折叠（`w-64` ↔ `w-16`，`AppSidebar.tsx:112`，状态持久化于 `sidebar-store.ts`），顶部有「+ 新建」下拉（来源/笔记本/播客，走 `use-create-dialogs.tsx` 的全局对话框），底部有 ⌘K 提示、主题切换、语言切换、退出登录。

---

## 2. 各页面布局结构与组件构成

### 2.1 笔记本列表 `/notebooks`

```
AppShell
└─ p-6 滚动区
   ├─ 标题行：「笔记本」+ 刷新按钮 ｜ 搜索 Input（w-64）+ [+ 新建笔记本]
   ├─ NotebookList（活跃）  → NotebookCard 网格
   └─ NotebookList（归档，collapsible，仅在有归档时显示）
+ CreateNotebookDialog
```

- 搜索为**前端本地过滤**（`notebooks/page.tsx:23-45`，仅按 name 匹配），活跃/归档两组分别过滤。
- 新建入口有三处：页头按钮、空状态按钮、侧边栏全局「+ 新建」。

### 2.2 笔记本详情 `/notebooks/[id]`（重设计主战场）

桌面端（`lg` 以上）实际渲染结构（`[id]/page.tsx:145-266`）：

```
AppShell
├─ NotebookHeader（border-b，p-6 pb-0 区内）
│   ├─ InlineEdit 笔记本名（text-2xl）+ [归档]徽标
│   ├─ [归档/取消归档] [删除] 按钮（outline，右侧）
│   ├─ InlineEdit 描述（muted，多行）
│   └─ 「创建于 x 前 • 更新于 y 前」
└─ 三栏区（flex gap-6，p-6）
   ├─ SourcesColumn（basis-1/3，可折叠为 w-12 竖条）
   ├─ NotesColumn（basis-1/3，可折叠为 w-12 竖条）
   └─ ChatColumn（flex-1，恒展开）
```

- **栏顺序是 Sources | Notes | Chat，聊天在最右**；参考图是 Sources | Chat | Studio，聊天居中——顺序和角色都不同。
- 折叠机制：`CollapsibleColumn.tsx:26-58`，收起后是一个 `w-12` 全高按钮，图标 + 竖排文字（CJK 不旋转，英文 `writing-mode: vertical-rl` 旋转 180°），状态持久化 `notebook-columns-store.ts`（localStorage `notebook-columns-storage`）。tooltip 文案 "Expand/Collapse {label}" 为**硬编码英文**（`CollapsibleColumn.tsx:42,54,83,89`）。
- 移动端（`!isDesktop`）：三栏变为 Tabs（来源/笔记/对话，`[id]/page.tsx:157-173`），默认停在对话 Tab。

**SourcesColumn**（`SourcesColumn.tsx`）：

```
Card（h-full）
├─ CardHeader：「来源」 ｜ [批量上下文▾] [+ 添加来源▾] [折叠«]
│   批量：全部仅洞察 / 全部全文 / 全部排除
│   添加：添加来源（AddSourceDialog，带 defaultNotebookId）
│         添加现有来源（AddExistingSourceDialog）
└─ CardContent（无限滚动，距底 200px 触发 fetchNextPage）
   └─ SourceCard × N
```

**SourceCard**（`SourceCard.tsx`）：标题（2 行截断）+ 类型 badge（link/upload/text 三种图标，`SourceCard.tsx:48-52`）+ 洞察数 badge + topics badge（最多 2 个 +「+n」）；未完成时顶部显示状态 pill（new/queued/running 蓝、failed 红、completed 不显示）；处理中带进度条（`processing_info.progress`，`:389-404`）；失败时卡片底部直接给「重试」按钮（`:370-386`）。右上角：**ContextToggle**（循环切换图标按钮）+ 悬停才出现的「⋮」菜单（从笔记本移除/重试/删除）。点击卡片 → `openModal('source', id)`，以 URL 参数驱动的 Modal 打开来源详情，**不跳页**。

**ContextToggle**（`ContextToggle.tsx:49-60`）：单图标按钮，点击循环切换三态：off（EyeOff 灰）→ insights（Lightbulb 琥珀，仅当来源有洞察时出现此态）→ full（FileText 主色）。tooltip 提示"点击循环切换"。

**NotesColumn**（`NotesColumn.tsx`）：

```
Card
├─ CardHeader：「笔记」 ｜ [批量▾] [+ 写笔记] [折叠«]
└─ 笔记卡 × N：Bot/User 图标 + 「AI生成/人工」badge + 相对时间
   + ContextToggle（笔记只有 off/full 两态）+ 悬停「⋮」（仅删除）
   + 标题 + 内容 3 行截断
```

点卡片 → `NoteEditorDialog` 编辑；「+ 写笔记」→ 同一对话框新建。

**ChatColumn**（`ChatColumn.tsx` → `ChatPanel.tsx`）：

```
Card
├─ CardHeader：🤖「与笔记本对话」 ｜ [🕐 会话]（SessionManager 对话框）
├─ 消息流（ScrollArea）
│   ├─ 用户消息：右侧 primary 色气泡 + 右侧圆形 User 头像
│   ├─ AI 消息：左侧 muted 气泡 + Bot 头像
│   │   内容经 ReactMarkdown 渲染（GFM/KaTeX/表格样式齐全，
│   │   ChatPanel.tsx:344-376），引用经
│   │   convertReferencesToCompactMarkdown 转为编号链接，
│   │   点击 openModal(source/note/insight)
│   │   └─ MessageActions：仅 [存为笔记] [复制] 两个图标按钮
│   └─ 发送中：Loader2 转圈占位（非流式）
├─ ContextIndicator（输入框上方横条）：「Context: 💡n 📄n • 📝n」
│   + 右侧「12.4K tokens / 48.2K chars」
├─ 模型选择行：左「模型」文字 + 右侧 outline 按钮（开 ModelSelector 对话框）
└─ Textarea（min-h 40px）+ 发送按钮（40×40 方形 icon 按钮）
    快捷键 ⌘/Ctrl+Enter
```

- **笔记本聊天是非流式的**（`useNotebookChat.ts:176-248`）：发送后整等响应返回；而 `/search` 页的 Ask 是流式的（`useAsk` + `StreamingResponse`）。体验不一致。
- 无消息时间戳；无引用来源 chips 行；无赞/踩；无追问建议；无播客相关内嵌卡片。
- `ChatColumn.tsx:25` 又调了一次 `useNotes(notebookId)`（页面层已调过）——靠 React Query 缓存去重，但属重复订阅。

### 2.3 来源列表 `/sources`

整页表格（`sources/page.tsx:296-418`）：类型 / 标题（含 URL 副行）/ 创建时间（可排序）/ 洞察数 / 已嵌入 badge / 删除按钮。支持键盘 ↑↓ Home End 导航 + Enter 打开（`:100-145`）；无限滚动每页 30 条；**行点击跳转 `/sources/[id]` 整页**（不是 Modal）。无新建按钮（新建在侧边栏「+ 新建」里），无搜索/筛选。

### 2.4 来源详情 `/sources/[id]`

无 AppShell 全屏页（`sources/[id]/page.tsx:28-77`）：顶部「← 返回」按钮（`navigation-store` 记录来路，1 小时过期，兜底 `/sources`；兜底文案 "Back to Sources" **硬编码英文**，`navigation-store.ts:63,67`），下方 `lg:grid-cols-[2fr_1fr]`：左 `SourceDetailContent`（内容、洞察），右 `ChatPanel`（单来源聊天，contextType='source'，流式与否同 ChatPanel 实现）。

### 2.5 提问与搜索 `/search`

```
H1「提问与搜索」
Tabs：[提问 Beta] [搜索]
├─ Ask Tab：Textarea 提问 + 三个模型 badge（strategy/answer/final）
│   + [高级]（AdvancedModelsDialog）+ [提问] 按钮
│   + StreamingResponse（流式展示三阶段）
│   + 有答案后 [保存到笔记本]（SaveToNotebooksDialog）
└─ Search Tab：Input + [搜索]；类型单选（文本/向量，无嵌入模型时向量禁用）；
    范围勾选（来源/笔记）；结果卡片（标题链接→Modal、score badge、
    matches 折叠列表）
```

URL 参数 `?q=&mode=ask|search` 可直达并自动触发（`search/page.tsx:117-157`），供 CommandPalette 复用。

### 2.6 播客 `/podcasts`

```
H1 + 描述；若 profile 未配模型 → 琥珀色 Alert 提醒
Tabs：[剧集] [模板]
├─ EpisodesTab：
│   ├─ 标题行 + [生成播客]（开 GeneratePodcastDialog）+ [刷新]
│   ├─ 统计 badge 行：总数/处理中/已完成/失败/排队
│   └─ 按状态分组（running → pending → completed → failed）渲染 EpisodeCard
└─ TemplatesTab：EpisodeProfilesPanel + SpeakerProfilesPanel
```

**EpisodeCard**（`EpisodeCard.tsx`）：标题 + 状态 badge（completed 时不显示，`:84-89`）+ profile 名 + 相对时间；操作：[详情]（对话框：音频 + 摘要/大纲/脚本三 Tab）、失败时[重试]、[删除]（AlertDialog）；**音频用原生 `<audio controls>` 渲染在卡片内**（`:420-424`），无波形、无倍速控件、无全局播放器；音频经带鉴权 header 的 fetch 转 blob URL（`:155-196`）。进行中**只有整体状态 badge，无阶段进度、无百分比**。

**GeneratePodcastDialog**（983 行）：选 episode profile → 填集名、briefing → 跨笔记本手风琴式选择内容（每个来源可选 洞察/全文/排除，笔记勾选；用 `chatApi.buildContext` 实时统计 token/char）→ 提交。生成与当前笔记本上下文**完全解耦**。

### 2.7 设置 `/settings` 与 `/settings/api-keys`

- `/settings`：三张卡片——内容处理（文档引擎 auto/docling/simple、URL 引擎 auto/firecrawl/jina/simple）、嵌入与搜索（默认嵌入选项 ask/always/never）、文件管理。
- `/settings/api-keys`：按 provider 的凭证卡片（已配置/未配置）、凭证编辑对话框（apiKey/baseUrl/Vertex 字段/num_ctx）、连接测试、模型发现与注册（选类型 language/embedding/tts/stt）、四类默认模型下拉指派（chat 必填、embedding 必填、tts、stt）、一键自动指派、env 迁移 Banner、更换嵌入模型警告对话框。

### 2.8 转换 `/transformations` 与 高级 `/advanced`

- 转换：列表（TransformationCard）+ 默认 prompt 编辑器 + Playground（选来源/笔记试跑）。
- 高级：`SystemInfo`（版本等）+ `RebuildEmbeddings`（重建向量索引，危险操作）。

---

## 3. 核心交互流程现状

### 3.1 添加来源

```
入口A：侧边栏 [+ 新建] → 来源（无默认笔记本）
入口B：笔记本内 SourcesColumn [+ 添加来源▾] → 添加来源（带 defaultNotebookId）
入口C：SourcesColumn [+ 添加来源▾] → 添加现有来源（复用已有来源）

AddSourceDialog 三步向导（AddSourceDialog.tsx:95-99）：
 Step1 SourceTypeStep：选类型 链接/上传/文本
   · 链接支持批量（多行 URL，校验、去重，≤50 条，:28）
   · 上传支持多文件（≤50）；文本需标题+内容
 Step2 NotebooksStep：勾选归属笔记本（多选）
 Step3 ProcessingStep：勾选转换（apply_default 预选）
   + 是否嵌入（默认值跟随 settings.default_embedding_option）
 底部：[取消] [上一步] [下一步] [完成]（完成各步均可点）

提交 → createSource mutation（async_processing:true）
 → 批量时逐条顺序提交 + 进度视图（:453-531）
 → toast 反馈；卡片进入轮询

状态轮询（SourceCard.tsx:140-150）：
 仅当 status ∈ {new,queued,running} 或有 command_id 无 status，
 或"刚处理完待最后一次确认"时才轮询 useSourceStatus；
 完成后延迟 500ms 触发列表刷新（:174-176）。
 进度数据来自 status 接口的 processing_info.progress（百分比）。
```

### 3.2 聊天提问（笔记本内）

```
1) 选上下文：点卡片上的 ContextToggle 循环 off→insights→full
   （笔记只有 off/full）；或栏头批量操作。
   选择存于 notebook 页面 useState（contextSelections），
   不落库、刷新即失（[id]/page.tsx:63-75）。
2) 选择变化 → useEffect 调 chatApi.buildContext
   → 拿 token_count/char_count → ContextIndicator 显示
   （useNotebookChat.ts:291-300）。
3) 发送：
   · 无会话时自动建会话（标题=消息前 30 字符，:179-203）
   · 乐观插入用户消息 → buildContext → POST sendMessage
   · 非流式等待 → 整体替换消息列表；失败撤掉乐观消息 + toast
4) 会话：SessionManager 对话框（新建/切换/改名/删除），
   加载后自动选最近会话（:66-72）。
5) 模型：ModelSelector 对话框选 language 模型，
   写入 session.model_override；无会话时暂存 pendingModelOverride（:277-288）。
6) 引用：AI 文本中的引用被转为紧凑编号链接，
   点击 → URL 参数 modal=source|note|insight&id=... → ModalProvider 开对应对话框。
```

### 3.3 生成播客

```
入口：/podcasts EpisodesTab [生成播客]，或侧边栏 [+ 新建] → 播客
（笔记本内无入口）
GeneratePodcastDialog：
 选 episode profile（含 outline/transcript 模型配置）
 → 填集名 + briefing
 → 跨笔记本选内容（来源三态、笔记勾选，实时 token 统计）
 → 提交 useGeneratePodcast → 后端 command 排队
进度跟踪：
 usePodcastEpisodes 轮询：有活跃剧集时每 15s 刷新（use-podcasts.ts:48-59）
 EpisodeCard 只显示整体 job_status badge（pending/running/completed/failed）
 无阶段进度、无百分比；失败显示 error_message，可重试。
播放：卡片内原生 <audio controls>；无全局播放器，离开 /podcasts 即不可播。
```

### 3.4 做笔记

```
手写：NotesColumn [+ 写笔记] → NoteEditorDialog（markdown 编辑器）
AI 沉淀：聊天气泡下 MessageActions [存为笔记] → createNote(note_type='ai')，
   标题由后端自动生成（MessageActions.tsx:27-33）
Ask 页：finalAnswer → [保存到笔记本]（SaveToNotebooksDialog，可选多个笔记本）
编辑：点笔记卡 → 同一对话框；删除：悬停「⋮」→ ConfirmDialog
笔记卡仅显示：类型 badge（AI生成/人工）、相对时间、标题、内容 3 行摘要。
无 tags、无引用计数、无播客式进度等富元信息。
```

### 3.5 搜索

```
页内：/search 双 Tab（Ask 流式 / Search 非流式列表）。
全局：⌘K CommandPalette（CommandPalette.tsx:73-95）
 → 导航项 / 新建三项 / 主题切换 / 「搜索 xxx」/「提问 xxx」
 → 后两者跳 /search?q=...&mode=search|ask 自动触发（:115-123）。
搜索结果点击 → openModal（不跳页）。
```

### 3.6 设置模型

```
/settings/api-keys：
 添加凭证（选 provider → apiKey/baseUrl 等）→ [测试连接]
 → [发现模型]（discoverModels）→ 勾选注册（指定模型类型）
 → 下方四类默认模型下拉指派（chat/embedding/tts/stt）
 → 可 [自动指派]；更换 embedding 模型弹警告（需重建索引）
env 遗留：顶部 MigrationBanner 引导从环境变量迁移到凭证。
```

---

## 4. 状态管理与数据流现状

### 4.1 分层

| 层 | 技术 | 内容 |
|----|------|------|
| 服务端状态 | TanStack Query | 所有 API 数据；hook 集中在 `lib/hooks/use-*.ts`；query key 集中在 `lib/api/query-client.ts` 的 `QUERY_KEYS` |
| API 访问 | 自封装 client | `lib/api/*.ts` 按域分文件（sources/notes/chat/podcasts/search/models/credentials…），axios 实例带鉴权 |
| 客户端全局状态 | Zustand + persist | 见下表 |
| URL 状态 | searchParams | 模态（`modal`,`id`，`use-modal-manager.ts:21-27`）、搜索页 `q`,`mode`、登录回跳 `redirectAfterLogin`（sessionStorage） |
| 组件本地状态 | useState | 对话框开合、表单、笔记本页的 contextSelections、移动端 Tab |

### 4.2 Zustand stores 清单

| Store | 持久化 | 内容 |
|-------|--------|------|
| `auth-store.ts` | localStorage `auth-storage` | token、登录/登出；EpisodeCard 直接解析它拿 token 拉音频（`EpisodeCard.tsx:166-176`） |
| `sidebar-store.ts` | localStorage `sidebar-storage` | 侧边栏折叠 |
| `notebook-columns-store.ts` | localStorage `notebook-columns-storage` | 笔记本详情左/中栏折叠 |
| `navigation-store.ts` | sessionStorage `navigation-storage` | 来源详情页"返回"目标，1h 过期 |
| `theme-store.ts` | 是 | light/dark/system |

### 4.3 数据流特点（重设计需继承或改善的点）

- **上下文选择是前端本地状态**：哪些来源/笔记进上下文只存在笔记本页内存里（不落库、不随会话保存），每次发送前整体 `buildContext` 重算并取 token 数。参考图的"上下文用量卡片 + 窗口进度条"可直接复用 `buildContext` 的 token_count，但**容量上限（32,000）目前无出处**，需新增配置或按模型 context window 推导。
- **笔记本聊天非流式**，Ask 页流式——两条链路不同 API（`chatApi.sendMessage` vs `useAsk` 的 SSE）。
- **轮询策略各异**：来源卡片按条件轮询（`useSourceStatus`）；播客列表活跃时 15s 轮询；其余靠手动刷新按钮 + mutation 后 `invalidateQueries`。
- **模态系统 URL 驱动**：`ModalProvider` 全局挂三个对话框（source/note/insight），任何位置 `openModal()` 即可预览——这套机制可继续沿用。
- **i18n**：`useTranslation()`（i18next），语言文件每语言一个 TS 模块（如 `lib/locales/zh-CN/index.ts`），按命名空间分组（common/navigation/sources/notebooks/chat/podcasts/searchPage/apiKeys/models/settings/transformations/advanced）。已知硬编码英文债：`ContextIndicator.tsx:41`（空上下文提示）、`CollapsibleColumn.tsx`（Expand/Collapse tooltip）、`navigation-store.ts:63,67`（Back to Sources）。
- **主题**：`globals.css:44-77` 浅色主题——白底（`--background: oklch(1 0 0)`）、primary 为蓝色（`oklch(0.623 0.214 259.815)`，`:52`）、圆角 `--radius: 0.65rem`（`:45`）、sidebar 近白 `oklch(0.985 0 0)`。参考图是**浅灰底 + 白卡片 + indigo 主色 + 大圆角卡片**，需调整 token。

---

## 5. 与参考图的差距清单

参考图核心结构（已从 2880×1800 原图分区域放大确认）：

```
┌──────────────────────────────────────────────────────────────────┐
│ 顶栏 h≈64：logo「Sunrise Note」｜面包屑「笔记本 / 人工智能研究⌄」│
│ ｜中央全局搜索框「搜索笔记、来源、播客…  ⌘K」｜6 色圆点｜[分享]｜头像│
├──────────────────────────────────────────────────────────────────┤
│ Tabs 行：🤖人工智能研究 ⁵｜🧠产品心理学 ⁸｜📚读书笔记 ²¹｜右侧[+ 新建笔记本]│
├────────────┬──────────────────────────────┬──────────────────────┤
│ 资料 Sources⁵│ 笔记对话（副标题：回答均可溯源） │ 产出 Studio⁴          │
│ 来源卡×5    │ 上下文 chip（右上）           │ [生成播客][新建笔记]  │
│ （类型图标   │ 用户气泡（含时间戳）          │ [+更多能力]          │
│  +状态+元信息│ AI 回答：上标①②③+表格        │ Tabs 全部/播客/笔记   │
│  +右侧开关） │ 引用 chips（①xx·第3页）       │ 播客卡：环形45%+      │
│ [+ 添加来源] │ 复制/赞/踩                   │ 四阶段 大纲✓脚本✓     │
│ （虚线按钮） │ 内嵌播客进度卡（→右栏）       │ 语音45% 混音○        │
│ 上下文用量卡 │ 追问 chips ×2                │ 音频卡：波形+1.0x     │
│ 12,400/32,000│ 输入框（/ 生成播客）          │ 笔记卡：AI生成 badge  │
│ 进度条      │ [GPT-4o⌄] [↑发送]            │ +#tags+引用3处        │
├──────────────────────────────────────────────────────────────────┤
│ 底部播放器 h≈72：▶ 第2期…｜波形｜03:12/12:34｜1.0x｜✕             │
└──────────────────────────────────────────────────────────────────┘
风格：浅灰底（≈#F4F5F7）+ 白圆角卡片（≈16px）+ indigo 主色（≈#4F46E5）+ 中文界面
```

### 5.A 参考图有而现状**没有**的（新增能力缺口）

| # | 参考图元素 | 现状 | 差距性质 |
|---|-----------|------|----------|
| A1 | 顶部全局导航栏（logo + 面包屑「笔记本 / xxx⌄」） | 无顶栏；导航全靠左侧边栏；笔记本名在 NotebookHeader 大标题 | **新结构** |
| A2 | 顶栏中央全局搜索框（占位「搜索笔记、来源、播客…」，右侧 ⌘K kbd） | 只有 ⌘K CommandPalette（导航/动作为主），搜索须跳 `/search` 页 | **新组件**（可复用 CommandPalette 触发逻辑） |
| A3 | 分享按钮 + 用户头像 | 无分享概念；无头像/账户区，仅侧边栏「退出登录」按钮（`AppSidebar.tsx:366-376`） | **新功能**（后端无分享 API，需标注为占位/二期） |
| A4 | 笔记本 Tabs 行：emoji 图标 + 名称 + 来源数徽标，右侧「+ 新建笔记本」 | 切换笔记本必须回 `/notebooks` 列表页再点卡片 | **新组件**（数据已有：`useNotebooks` + 各笔记本 sources 计数需补充） |
| A5 | 顶栏右侧 6 个彩色圆点（笔记本颜色标记？） | 无颜色概念 | **新数据字段**（notebook 表无 color 字段，需后端加列或前端本地存） |
| A6 | 来源卡右侧 **iOS 风格开关**（indigo 开/灰关） | 三态循环图标按钮 ContextToggle（off/insights/full） | **交互变更 + 语义简化**（见 B4） |
| A7 | 来源卡类型细分图标：PDF=文档、网页=地球、视频=播放钮、音频=耳机、笔记=铅笔 | 仅 link/upload/text 三种（`SourceCard.tsx:48-52`） | **增强**（可从 asset.file_path 扩展名/url 推导） |
| A8 | 来源卡元信息行：「PDF · 24 页 · 2 天前导入」「音频 · 58:10 · 上周导入」「笔记 · 1,200 字 · 昨天更新」 | 仅类型 badge + 洞察数 + topics；时间信息**没有** | **增强**（页数/时长/字数后端未必有，需清点 source 元数据字段） |
| A9 | 来源处理中卡：「转录中 68%」+ indigo 进度条 | 有进度条（`SourceCard.tsx:389-404`）但无"转录中"这类阶段文案，样式为蓝色小条 | **样式/文案增强**（数据已有 processing_info.progress + message） |
| A10 | 栏内底部「+ 添加来源」虚线按钮 | 添加入口在栏头下拉 | **位置变更** |
| A11 | 上下文用量卡片（固定左栏底部）：「已开启 4 个来源 · 12,400 tokens」+ 说明文案 + 上下文窗口进度条「12,400 / 32,000」 | ContextIndicator 在**聊天栏**输入框上方，只有 badges + tokens/chars 数字（`ContextIndicator.tsx`），无容量条、无说明文案 | **重组 + 增强**（token 数已有；32,000 上限无数据来源，需定义） |
| A12 | 聊天栏头副标题「回答均可溯源至已开启来源」+ 右上角上下文 chip「上下文：4 个来源 · 12,400 tokens」 | 头部只有标题 + 会话按钮 | **新增**（数据同 A11） |
| A13 | AI 回答行内上标引用 ①②③（indigo 小圆圈数字） | 引用渲染为 markdown 编号链接（`source-references.tsx`），样式非上标圆数字 | **渲染增强** |
| A14 | 回答下方引用来源 chips 行：「① Attention Is All You Need · 第 3 页」 | 无 chips；无"第 x 页"定位信息 | **新组件 + 数据缺口**（引用含页码需后端/解析支持） |
| A15 | 消息时间戳（用户气泡下「10:24」） | 消息有 timestamp 字段但未渲染 | **小增强** |
| A16 | 消息操作：复制 / 赞 / 踩 | 只有 存为笔记 / 复制（`MessageActions.tsx`） | **新功能**（反馈需后端存储或仅前端占位；注意保留"存为笔记"入口） |
| A17 | 聊天内嵌播客生成进度卡：「🎧 第 3 期 · 正在合成语音 45%」+ 四阶段行 +「在右栏查看详情 →」 | 无；播客与笔记本完全隔离 | **新组件**（需"播客剧集↔笔记本"关联数据，目前 episode 无 notebook 维度展示） |
| A18 | 追问建议 chips：「✦ 和 RNN 有什么区别？」 | 无 | **新功能**（需后端生成建议问题，或前端规则占位） |
| A19 | 输入框占位「基于本笔记本内容提问…（/ 生成播客）」——斜杠命令 | 占位为「输入消息…(⌘+Enter 发送)」（`ChatPanel.tsx:303`）；无斜杠命令 | **新交互**（/ 命令解析器） |
| A20 | 输入框左侧紧凑模型 pill「GPT-4o ⌄」+ 圆形 indigo 发送钮（↑图标） | 「模型」文字标签 + outline 按钮开对话框（`ChatPanel.tsx:284-293`）；发送为 40×40 方形按钮 Send 图标 | **样式/交互变更**（可改下拉气泡替代对话框） |
| A21 | **右栏 产出 Studio**：[生成播客][新建笔记][+更多能力] 按钮组 + 全部/播客/笔记 过滤 Tabs + 混合卡片流 | 无此栏；笔记在中栏，播客在独立页面 | **最大新增** |
| A22 | Studio 播客生成卡：环形进度 45% + 四阶段格子「阶段1 大纲✓ / 阶段2 脚本✓ / 阶段3 语音45% / 阶段4 混音○」 | 仅整体 job_status badge（`EpisodeCard.tsx:84-100`） | **新组件 + 数据缺口**（episode 有 outline/transcript/audio_url 字段，可推导阶段完成态；百分比需 command status 扩展） |
| A23 | 音频卡：indigo 播放钮 + 波形图（已播部分 indigo）+ 时长 + 主播名 + 1.0x 倍速 chip | 原生 `<audio controls>`（`EpisodeCard.tsx:420-424`），无波形无倍速 | **新组件**（波形需生成 peaks 数据，可前端 wavesurfer 类库或预计算） |
| A24 | Studio 笔记卡：「AI 生成」/「我的」badge + tags（#RAG #LLM）+「引用 3 处」+ 相对时间 | 笔记卡只有类型 badge + 时间 + 摘要；**笔记无 tags、无引用计数字段** | **增强 + 数据缺口** |
| A25 | 底部全局音频播放器条：当前集信息 + 波形 + 03:12/12:34 + 倍速 + 关闭 | 无全局播放器 | **新组件 + 新全局状态**（需 player store + 音频单例） |
| A26 | 「+ 更多能力」入口（暗示转换/总结等 AI 能力挂到笔记本） | 转换只在独立 `/transformations` 页 + 添加来源向导第 3 步 | **新入口**（可先做对话框挂载现有 transformations 列表） |

### 5.B 现状有而参考图**改变/消失**的（迁移决策点）

| # | 现状 | 参考图变化 | 决策建议 |
|---|------|-----------|---------|
| B1 | 左侧边栏四组导航（收集/处理/创作/管理，`AppSidebar.tsx:46-75`） | **整个侧边栏消失**，改顶栏 | 管理类页面（模型/转换/设置/高级）入口需安置：建议收入顶栏头像下拉；来源/播客独立页是否保留见 B6/B7 |
| B2 | 栏顺序 Sources ｜ Notes ｜ Chat（聊天最右，`[id]/page.tsx:219-262`） | Sources ｜ **Chat** ｜ **Studio**（聊天居中，笔记并入 Studio） | 重排三栏；NotesColumn 卡片样式迁入 Studio 流 |
| B3 | 栏折叠机制（w-12 竖条 + 竖排文字，持久化） | 图中三栏固定，无折叠 UI | 可保留折叠（桌面端有用），但视觉语言需换新；移动端 Tab 逻辑可沿用 |
| B4 | 上下文三态 off/insights/full（`ContextToggle`） | 简化为**二元开关**（开=进上下文） | 关键取舍：①开关只控 off/full，insights 态移到别处；②或保留三态改分段控件。后端 context_config 已支持三态（`useNotebookChat.ts:140-160`），建议 UI 二元 + 高级菜单保留"仅洞察" |
| B5 | NotebookHeader：大标题内联编辑 + 描述 + 归档/删除按钮 + 创建/更新时间（`NotebookHeader.tsx`） | 头部收敛为面包屑「笔记本 / 人工智能研究⌄」；归档/删除/描述不出现 | 名称编辑移入面包屑下拉或笔记本菜单（⌄）；归档/删除收进「⋯」菜单；描述降为 tooltip/popover 或设置抽屉 |
| B6 | 独立 `/sources` 表格页（排序、键盘导航） | 无独立来源页，来源全在笔记本左栏 | 建议保留为"全部来源"管理页（跨笔记本检索删除仍需要），入口收进头像菜单或全局搜索结果；键盘导航可移植 |
| B7 | 独立 `/podcasts` 页（状态分组 + 模板管理） | 播客消费与生成进度全在 Studio 栏 | 剧集消费并入 Studio；**模板（episode/speaker profiles）管理**仍需独立页（建议并入设置区）；状态统计行可删 |
| B8 | GeneratePodcastDialog：跨笔记本选内容 + profile + briefing（983 行） | Studio 一键「生成播客」，上下文=当前笔记本已开启来源 | 简化为单笔记本流程：profile + briefing + 默认取当前上下文选择；高级版（跨笔记本）保留为对话框次级入口 |
| B9 | `/search` 独立页双 Tab（Ask 流式 / Search 列表） | 顶栏全局搜索框；Ask 形态与笔记本内聊天趋同 | 全局搜索框聚焦"找"（跳转定位）；Ask 全库提问保留为搜索框一个模式或 ⌘K 内命令 |
| B10 | `/sources/[id]` 全屏详情页（无侧边栏，返回按钮） | 图中来源详情以弹出层呈现（推断，现状 Modal 已支持） | 统一走 `openModal('source', id)` 弹层；整页路由保留作深链兜底 |
| B11 | SessionManager 多会话（新建/切换/改名/删除） | 聊天区无会话 UI | 建议保留但收进栏头「🕐」不变；或简化为单会话 + 历史抽屉，需在后续文档决策 |
| B12 | ⌘K CommandPalette（独立 cmdk 对话框） | ⌘K 与顶栏搜索框合一（kbd 提示画在框内） | 顶栏输入框聚焦态=打开同一 CommandPalette，实现复用 |
| B13 | 主题/语言切换（侧边栏底部两个按钮） | 图中未出现 | 移入头像下拉菜单 |
| B14 | 视觉 token：白底、蓝 primary `oklch(0.623 0.214 259.815)`、radius 0.65rem（`globals.css:44-77`） | 浅灰底（≈#F4F5F7）、白卡片、indigo primary（≈#4F46E5， oklch ≈ 0.51 0.23 277）、卡片圆角 ≈16px | 改 `--background`/`--primary`/`--radius` 与 sidebar token；卡片加柔和投影；中文界面已由 zh-CN locale 覆盖，新增文案须同步 14 个语言文件（至少补齐 zh-CN/en） |
| B15 | 播客轮询 15s（`use-podcasts.ts:58`）+ 卡片状态 badge | 图中实时感强（45% 百分比、四阶段） | 若做阶段百分比需更细粒度状态接口；短期可 5s 轮询 + 阶段推导 |

### 5.C 数据/后端缺口汇总（纯前端做不了、需对齐的）

1. **播客四阶段进度**：episode 现有 `outline`/`transcript`/`audio_url` 字段可推导"已完成"态，但"语音 45%"的百分比需要 command status 的 `processing_info` 携带阶段信息（来源处理已有类似机制，可复用模式）。
2. **上下文窗口上限 32,000**：需按当前聊天模型的 context window 提供（模型元数据或 settings），前端暂无可取字段。
3. **笔记 tags 与"引用 3 处"**：note 表无 tags 字段；引用计数需统计 AI 笔记中引用标记数（可前端解析内容生成，不必落库）。
4. **播客剧集 ↔ 笔记本归属**：生成请求已带内容选择，但 episode 列表无 notebook 维度，Studio 栏"本笔记本的播客"需要查询支持。
5. **追问建议**：需 LLM 生成接口（或一期用固定模板/从洞察派生）。
6. **分享**：无后端概念，建议参考图元素标注为二期，UI 先放占位禁用态或隐藏。
7. **笔记本颜色/emoji 图标**：notebook 表无此字段；可前端 localStorage 先跑，或后端加列。

---

## 6. i18n 新增 key 建议（供后续设计文档引用）

现有命名空间风格：`命名空间.驼峰key`，插值用 `{name}`（如 `t('sources.insightsCount').replace('{count}', n)`）。新增建议：

```
nav.breadcrumb.notebooks        笔记本
nav.share                       分享
nav.globalSearchPlaceholder     搜索笔记、来源、播客…
notebooks.tabs.newNotebook      新建笔记本
notebooks.tabs.sourceCount      {count} 个来源
sources.addSourceDashed         添加来源
sources.contextCard.title       已开启 {count} 个来源 · {tokens} tokens
sources.contextCard.desc        开关开启的资料才会进入对话上下文，关闭后立即移除。
sources.contextCard.window      上下文窗口
sources.status.transcribing     转录中 {percent}%
chat.subtitle                   回答均可溯源至已开启来源
chat.contextChip                上下文：{count} 个来源 · {tokens} tokens
chat.inputPlaceholder           基于本笔记本内容提问…（/ 生成播客）
chat.followUp.title             追问建议（或直接渲染问题文本）
message.feedback.up / message.feedback.down   赞 / 踩
studio.title                    产出 Studio
studio.generatePodcast          生成播客
studio.newNote                  新建笔记
studio.moreCapabilities         更多能力
studio.filter.all / .podcasts / .notes   全部 / 播客 / 笔记
studio.podcast.stage.outline / .script / .tts / .mixing   大纲 / 脚本 / 语音 / 混音
studio.podcast.viewDetail       在右栏查看详情 →（按实际位置调整文案）
studio.note.aiBadge / .myBadge  AI 生成 / 我的
studio.note.citations           引用 {count} 处
player.speed                    {rate}x
player.close                    关闭播放器
```

---

## 7. 附：现状技术债与重设计注意点

1. **侧边栏装配方式**：AppShell 由每页自包而非 layout 统一挂（`AppShell.tsx`），改顶栏结构时应顺势收到 `(dashboard)/layout.tsx`，并解决 `/sources/[id]` 无外框的不一致。
2. **硬编码英文文案**（i18n 债）：`ContextIndicator.tsx:41`、`CollapsibleColumn.tsx:42,54,83,89`、`navigation-store.ts:63,67`。
3. **两条聊天链路**：笔记本聊天非流式 vs Ask 流式；重设计聊天栏时统一为流式体验更佳（需后端支持）。
4. **上下文选择不落库**：刷新即丢；参考图的开关态若想持久需加存储（localStorage 按笔记本 id 或后端字段）。
5. **`ChatColumn.tsx:25` 重复 `useNotes`**：靠缓存去重但属冗余订阅，重构时清理。
6. **桌面端聊天栏有 `lg:pr-6 lg:-mr-6` 负边距 hack**（`[id]/page.tsx:255`），新布局应避免。
7. **api-keys 页 1448 行、GeneratePodcastDialog 983 行**：重设计涉及这两处时应先拆组件。
8. **测试**：已有 `ChatColumn.test.tsx`、`AppSidebar.test.tsx` 等少量组件测试（Vitest），改结构时同步更新。
