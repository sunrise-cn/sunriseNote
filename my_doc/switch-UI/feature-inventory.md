# 功能与 UI 全量梳理（Feature Inventory）

> 目的：为「三栏 indigo 工作台」重设计提供一份**逐条核实过代码**的功能总账——前端每个页面、每个全局 UI 元素、每个后端 API 能力、每个状态store/hook，并在第 5 章给出每一项在新设计中的去向（保留/改造/合并/入口迁移），确保重设计**不丢任何功能**。
>
> 核实方式：在 `01-current-state-audit.md` 基础上，通读 `frontend/src/app/`（含 `(auth)`、`(dashboard)` 全部路由）、`frontend/src/components/` 全部目录、`frontend/src/lib/`（hooks/stores/api）、`api/routers/` 全部 21 个路由文件逐一核对；本文所有 `路径:行号` 均为本次核实时的真实行号（分支 `feature/ui-redesign-hybrid-3col`）。
>
> 去向映射依据：`draft/00-overview.md` 的设计决策 D1~D10 与 `draft/02-information-architecture.md` §4 路由映射。

---

## 1. 前端页面清单

技术栈：Next.js 16 App Router + React 19，全部页面为 `'use client'`；TanStack Query 管服务端状态，Zustand 管客户端状态，i18next 管文案（14 个语言目录，`frontend/src/lib/locales/`）。

### 1.0 路由总表（15 条）

| # | 路由 | 页面文件 | 外壳 | 一句话说明 |
|---|------|----------|------|-----------|
| 1 | `/` | `frontend/src/app/page.tsx:4` | — | `redirect('/notebooks')` |
| 2 | `/(dashboard)` | `frontend/src/app/(dashboard)/page.tsx:4` | — | 同上，`redirect('/notebooks')` |
| 3 | `/login` | `frontend/src/app/(auth)/login/page.tsx` | 无（仅 ErrorBoundary） | 密码登录页 |
| 4 | `/notebooks` | `(dashboard)/notebooks/page.tsx` | AppShell | 笔记本列表（活跃/归档分组 + 搜索 + 新建） |
| 5 | `/notebooks/[id]` | `(dashboard)/notebooks/[id]/page.tsx` | AppShell | **核心工作台**：三栏 Sources/Notes/Chat |
| 6 | `/sources` | `(dashboard)/sources/page.tsx` | AppShell | 全部来源表格（排序/键盘导航/无限滚动） |
| 7 | `/sources/[id]` | `(dashboard)/sources/[id]/page.tsx` | **无 AppShell** | 来源详情 + 单来源聊天，全屏 |
| 8 | `/search` | `(dashboard)/search/page.tsx` | AppShell | 提问（流式）/搜索双 Tab，`?q=&mode=` 直达 |
| 9 | `/podcasts` | `(dashboard)/podcasts/page.tsx` | AppShell | 剧集（状态分组）+ 模板双 Tab |
| 10 | `/settings` | `(dashboard)/settings/page.tsx` | AppShell | 内容处理/嵌入策略/文件管理 |
| 11 | `/settings/api-keys` | `(dashboard)/settings/api-keys/page.tsx` | AppShell | 凭证与模型管理（1448 行） |
| 12 | `/transformations` | `(dashboard)/transformations/page.tsx` | AppShell | 转换列表 + Playground 双 Tab |
| 13 | `/advanced` | `(dashboard)/advanced/page.tsx` | AppShell | 系统信息 + 重建嵌入索引 |
| 14 | `/config` | `frontend/src/app/config/route.ts:25` | — | 非页面：前端运行时配置 API route（下发 apiUrl） |
| — | 备注 | — | — | 侧边栏不在 layout 内，由每个页面自包 `<AppShell>`；`(dashboard)/layout.tsx:54-62` 只做登录守卫与全局 Provider |

---

### 1.1 `/login` 登录页

- 文件：`frontend/src/app/(auth)/login/page.tsx`（9 行，仅包 `ErrorBoundary` + `LoginForm`）
- 核心功能点：
  - 密码单字段登录（`LoginForm.tsx:17,130-132` → `useAuth().login(password)`）
  - 登录成功回跳 `sessionStorage.redirectAfterLogin`（由 `(dashboard)/layout.tsx:33-34` 在踢出时记录）
  - 加载/错误态展示
- 主要组件：`LoginForm`（`components/auth/LoginForm.tsx`，186 行）
- 弹层：无

### 1.2 `/notebooks` 笔记本列表页

- 文件：`(dashboard)/notebooks/page.tsx`（110 行）
- 核心功能点：
  - 活跃笔记本网格（`NotebookList` → `NotebookCard`），归档组 collapsible 展示（`page.tsx:79-99`）
  - 本地搜索过滤（仅按 name，前端过滤，`:21-45`）
  - 手动刷新按钮（`:57-59`）
  - 新建入口 ×3：页头按钮、空状态按钮、侧边栏全局「+ 新建」
  - 卡片内操作：打开、归档、删除（`NotebookCard.tsx:27,91` 挂 `NotebookDeleteDialog`）
- 主要组件：`AppShell`、`NotebookList`、`NotebookCard`、`Input`
- 弹层：`CreateNotebookDialog`（`:104-107`）、`NotebookDeleteDialog`（AlertDialog，先调 delete-preview 展示将删除的来源/笔记关联数，`NotebookDeleteDialog.tsx:69-174`）

### 1.3 `/notebooks/[id]` 笔记本详情页（重设计主战场）

- 文件：`(dashboard)/notebooks/[id]/page.tsx`（268 行）
- 核心功能点（逐条）：
  1. **笔记本头** `NotebookHeader`：名称内联编辑（InlineEdit）+ 归档徽标；归档/取消归档、删除按钮；描述内联编辑；创建/更新相对时间（`page.tsx:148-150`）
  2. **来源管理**（SourcesColumn）：来源卡列表、无限滚动分页（距底触发 `fetchNextPage`，`page.tsx:43-50`）
  3. **上下文三态**：每来源 off/insights/full（`ContextToggle` 循环切换），每笔记 off/full 两态；选择存于页面 `useState`（`page.tsx:63-66`），不落库
  4. **批量上下文**：来源「全部仅洞察/全部全文/全部排除」（`SourcesColumn.tsx:173-181`）、笔记「全部加入/全部排除」；批量结果记为后加载分页的默认态（`page.tsx:71-74,109-124`，#223/#915）
  5. **添加来源**：`AddSourceDialog`（三步向导，带 defaultNotebookId）与 `AddExistingSourceDialog`（复用已有来源）（`SourcesColumn.tsx:194-201,251-262`）
  6. **来源卡操作**：打开详情（`openModal('source', id)`，`SourcesColumn.tsx:148`）、从笔记本移除、处理失败重试、删除（两个 `ConfirmDialog`，`:264-281`）；处理中进度条、状态 pill
  7. **笔记 CRUD**：新建/编辑走 `NoteEditorDialog`（markdown 编辑器），删除走 `ConfirmDialog`（`NotesColumn.tsx:113,219-237`）；笔记卡显示 AI生成/人工 badge + 相对时间 + 3 行摘要
  8. **笔记本内聊天**：消息流（ReactMarkdown + GFM/KaTeX）、引用编号链接点击开 Modal、发送（⌘/Ctrl+Enter）、**非流式**等待（`ChatColumn.tsx:28-33` → `useNotebookChat`）
  9. **会话管理**：`SessionManager` 对话框（新建/切换/改名/删除）
  10. **模型选择**：`source/ModelSelector` 对话框，写入 `session.model_override`
  11. **上下文用量指示**：`ContextIndicator`（💡/📄/📝 计数 + tokens/chars 数，`ChatColumn.tsx:36-66` 统计）
  12. **消息操作**：`MessageActions`（存为笔记 / 复制）
  13. **栏折叠**：Sources/Notes 栏可收成 w-12 竖条（`CollapsibleColumn`，状态持久化 `notebook-columns-store`，`page.tsx:54,215-263`）
  14. **移动端降级**：三栏变 Tabs（来源/笔记/对话，默认对话，`page.tsx:154-212`）
- 主要组件：`NotebookHeader`、`SourcesColumn`、`SourceCard`、`ContextToggle`、`NotesColumn`、`ChatColumn` → `ChatPanel`、`ContextIndicator`、`CollapsibleColumn`
- 弹层：`AddSourceDialog`、`AddExistingSourceDialog`、`NoteEditorDialog`、`SessionManager`、`source/ModelSelector`、`NotebookDeleteDialog`、`ConfirmDialog` ×3（删来源/移出笔记本/删笔记）、经 ModalProvider 的 `SourceDialog`/`SourceInsightDialog`

### 1.4 `/sources` 全部来源页

- 文件：`(dashboard)/sources/page.tsx`（432 行）
- 核心功能点：
  - 全量来源表格：类型图标 / 标题（含 URL 副行）/ 创建时间（可排序）/ 洞察数 / 已嵌入 badge / 删除按钮
  - 键盘导航 ↑↓ Home End + Enter 打开（`:105-134`）
  - 无限滚动，`PAGE_SIZE = 30`（`:40`）
  - 行点击跳 `/sources/[id]` 整页（非 Modal）；删除走 `ConfirmDialog`（`:10`）
  - 无新建按钮、无搜索/筛选
- 主要组件：`AppShell`、表格（原生 table）、`ConfirmDialog`
- 弹层：`ConfirmDialog`

### 1.5 `/sources/[id]` 来源详情页

- 文件：`(dashboard)/sources/[id]/page.tsx`（78 行）
- 核心功能点：
  - 全屏无侧边栏；「← 返回」按钮（`navigation-store` 记录来路，1h 过期，兜底 `/sources`，`:21-25`）
  - 左侧 `SourceDetailContent`：来源内容、洞察列表、**生成自定义洞察**（填 prompt → command 排队轮询，`SourceDetailContent.tsx:125-169`）、删除洞察
  - 右侧 `ChatPanel`：单来源聊天（contextType='source'），带完整会话管理（`:55-73`）
  - 桌面 `lg:grid-cols-[2fr_1fr]` 双栏（`:43`）
- 主要组件：`SourceDetailContent`（860 行）、`ChatPanel`、`useSourceChat`
- 弹层：`SourceInsightDialog`、`SessionManager`、`source/ModelSelector`（经 ChatPanel）

### 1.6 `/search` 提问与搜索页

- 文件：`(dashboard)/search/page.tsx`（500 行）
- 核心功能点：
  - **Ask Tab**：Textarea 提问；三个模型 badge（strategy/answer/finalAnswer，默认取全局默认 chat 模型）；「高级」开 `AdvancedModelsDialog` 自定义三模型；**流式**输出（`StreamingResponse` 三阶段展示，后端 SSE，`api/routers/search.py:140-147` + `use-ask.ts:66-80`）；答案可「保存到笔记本」→ `SaveToNotebooksDialog`（多选笔记本）
  - **Search Tab**：关键词输入；类型单选（文本/向量，无嵌入模型时向量禁用，`:79`）；范围勾选（来源/笔记，`search_sources/search_notes`，`:88-96`）；结果卡片（标题→`openModal`、score badge、matches 折叠列表）；limit=100、minimum_score=0.2 固定
  - URL 参数 `?q=&mode=ask|search` 直达并自动触发一次（`:117-157`），供 CommandPalette 复用
- 主要组件：`Tabs`、`StreamingResponse`（197 行）、`useSearch`、`useAsk`
- 弹层：`AdvancedModelsDialog`（内用 `common/ModelSelector`）、`SaveToNotebooksDialog`、经 ModalProvider 的 source/note/insight 弹层

### 1.7 `/podcasts` 播客页

- 文件：`(dashboard)/podcasts/page.tsx`（79 行）
- 核心功能点：
  - profile 未配模型时顶部琥珀色 Alert 提醒（`:38-46`）
  - **剧集 Tab**（`EpisodesTab`）：统计 badge 行（总数/处理中/已完成/失败/排队）；按状态分组渲染（running → pending → completed → failed，`EpisodesTab.tsx:17-36`）；「生成播客」「刷新」按钮；活跃剧集时每 15s 轮询（`use-podcasts.ts:42-59`）
  - **EpisodeCard**：状态 badge、profile 名、相对时间；详情对话框（音频 + 摘要/大纲/脚本三 Tab）；失败可重试；删除走 AlertDialog；音频经带鉴权 fetch 转 blob URL 后用原生 `<audio controls>` 播放（`EpisodeCard.tsx:143-157`）
  - **模板 Tab**（`TemplatesTab`）：`EpisodeProfilesPanel` + `SpeakerProfilesPanel`，各自支持新建/编辑/复制/删除
- 主要组件：`EpisodesTab`、`EpisodeCard`、`TemplatesTab`、`EpisodeProfilesPanel`、`SpeakerProfilesPanel`
- 弹层：`GeneratePodcastDialog`（983 行：选 profile → 集名+briefing → **跨笔记本**手风琴选内容（来源三态/笔记勾选，实时 token 统计）→ 提交）、`EpisodeProfileFormDialog`、`SpeakerProfileFormDialog`（内用 `common/ModelSelector`）、剧集详情 Dialog、删除 AlertDialog

### 1.8 `/settings` 设置页

- 文件：`(dashboard)/settings/page.tsx`（32 行）
- 核心功能点：手动刷新；`SettingsForm` 三区块——内容处理（文档引擎 auto/docling/simple、URL 引擎 auto/firecrawl/jina/simple）、嵌入与搜索（默认嵌入选项 ask/always/never）、文件管理
- 主要组件：`SettingsForm`（`settings/components/SettingsForm.tsx`）、`useSettings`/`useUpdateSettings`
- 弹层：无

### 1.9 `/settings/api-keys` 模型与凭证页

- 文件：`(dashboard)/settings/api-keys/page.tsx`（1448 行）
- 核心功能点：
  - 按 provider 的凭证卡片（已配置/未配置状态）；凭证新增/编辑对话框（apiKey、baseUrl、Vertex 字段、num_ctx 等）
  - 连接测试（结果走 `ModelTestResultDialog`）；发现模型（discover）→ 勾选注册（指定 language/embedding/tts/stt 类型）
  - 四类默认模型下拉指派（chat 必填、embedding 必填、tts、stt）+ 一键自动指派
  - 更换嵌入模型弹 `EmbeddingModelChangeDialog` 警告（需重建索引）
  - `MigrationBanner`：env 环境变量凭证迁移引导
- 主要组件：页面内大型表单（react-hook-form）、`MigrationBanner`、`useCredentials` 族、`useModels` 族
- 弹层：凭证编辑对话框、`ModelTestResultDialog`、`EmbeddingModelChangeDialog`

### 1.10 `/transformations` 转换页

- 文件：`(dashboard)/transformations/page.tsx`（80 行）
- 核心功能点：
  - 转换列表 Tab：`DefaultPromptEditor`（默认 prompt）+ `TransformationsList`（`TransformationCard`：新建/编辑/删除/去 Playground）
  - Playground Tab：选转换 + 选来源/笔记 + 选模型，试跑看输出（`TransformationPlayground`，内用 `common/ModelSelector`）
- 主要组件：`DefaultPromptEditor`、`TransformationsList`、`TransformationCard`、`TransformationPlayground`
- 弹层：`TransformationEditorDialog`

### 1.11 `/advanced` 高级页

- 文件：`(dashboard)/advanced/page.tsx`（29 行）
- 核心功能点：`SystemInfo`（版本等系统信息）+ `RebuildEmbeddings`（重建向量索引，危险操作，带确认与进度）
- 主要组件：`SystemInfo`、`RebuildEmbeddings`（`advanced/components/`）
- 弹层：重建确认（组件内）

### 1.12 `/config`（非页面）

- `frontend/src/app/config/route.ts:25-67`：GET 下发运行时 `apiUrl`（优先级：`API_URL`/`NEXT_PUBLIC_API_URL` env → 请求头自动探测 → localhost:5055 兜底），供 `lib/config.ts` 在运行期获取后端地址，解决 NEXT_PUBLIC_* 构建期固化问题。

---

## 2. 全局 UI 元素清单

### 2.1 全局外壳与 Provider 栈

| 层 | 组件 | 位置 | 职责 |
|----|------|------|------|
| 根布局 | `frontend/src/app/layout.tsx:26-44` | 全应用 | themeScript 防闪烁（`:28`）；`ErrorBoundary → ThemeProvider → QueryProvider → I18nProvider → ConnectionGuard → {children} + Toaster`（sonner） |
| Dashboard 布局 | `(dashboard)/layout.tsx:54-62` | 登录态页面 | 登录守卫（未登录存 `redirectAfterLogin` 后踢 `/login`，`:25-38`）；每会话一次 `useVersionCheck`（`:23`）；`ErrorBoundary → CreateDialogsProvider → {children} + ModalProvider + CommandPalette` |
| 页面外壳 | `AppShell.tsx`（20 行） | 每页自包 | `AppSidebar` + `SetupBanner` + 内容区；**不在 layout 里**，导致 `/sources/[id]` 无外框 |

### 2.2 导航

- **AppSidebar**（`components/layout/AppSidebar.tsx`，381 行）：
  - 四组导航（`:46-75`）：收集（来源）/ 处理（笔记本、提问与搜索）/ 创作（播客）/ 管理（模型、转换、设置、高级）
  - 顶部「+ 新建」下拉：来源/笔记本/播客 → `useCreateDialogs` 三个全局对话框（`:95-105`）
  - 折叠 `w-64 ↔ w-16`，状态持久化 `sidebar-store`
  - 底部：⌘K 提示（平台检测显示 ⌘/Ctrl，`:88-93`）、`ThemeToggle`、`LanguageToggle`、退出登录
- **CommandPalette**（`components/common/CommandPalette.tsx`，293 行）：⌘K/Ctrl+K 唤起（`:73-95`，捕获阶段监听、输入框内不触发）；四组命令——导航 8 项（`:35-44`）、新建 3 项（`:47-51`）、主题 3 项（`:53-57`）、「搜索 xxx」「提问 xxx」（拼 `/search?q=&mode=` 跳转）
- **URL 驱动 Modal**：`use-modal-manager.ts:6-27`（`?modal=source|note|insight&id=`），`ModalProvider.tsx:22-51` 全局挂 `SourceDialog`/`NoteEditorDialog`/`SourceInsightDialog` 三个弹层，任何位置 `openModal()` 可预览

### 2.3 主题 / 语言 / 版本

- `ThemeToggle`（明/暗/系统，`theme-store` 持久化）；`theme-script.ts` 防 FOUC
- `LanguageToggle`（14 语言）；`I18nProvider` + `LanguageLoadingOverlay`（语言包加载时全屏遮罩）
- `useVersionCheck`（`use-version-check.ts:14-39`）：有新版本时 toast 提示（带「查看 GitHub」动作，sessionStorage 记住关闭）

### 2.4 认证

- 后端：`api/auth.py:12-28` `PasswordAuthMiddleware`——所有 API 请求校验密码（Bearer），默认密码可配 `SUNRISE_NOTE_PASSWORD`，豁免 `/health` `/docs` 等
- 前端：`auth-store`（token 持久化 localStorage `auth-storage`）、`use-auth`（login/logout/isAuthenticated）、`(dashboard)/layout.tsx` 守卫、`LoginForm`
- `api/routers/auth.py:13` `GET /auth/status`：查询认证状态

### 2.5 守卫 / 横幅 / 反馈

| 元素 | 位置 | 职责 |
|------|------|------|
| `ConnectionGuard` | `components/common/ConnectionGuard.tsx:31-58` | 启动时探测 API/DB 连通性；失败全屏 `ConnectionErrorOverlay`（database-offline / API 不可达两类，可重试） |
| `ConnectionErrorOverlay` | `components/errors/ConnectionErrorOverlay.tsx`（177 行） | 连接失败遮罩 |
| `SetupBanner` | `components/layout/SetupBanner.tsx:11-31` | 两种横幅：①加密密钥未配置（红）②env 凭证待迁移（琥珀，链 `/settings/api-keys`） |
| `MigrationBanner` | `components/settings/MigrationBanner.tsx` | api-keys 页内 env 迁移引导 |
| `Toaster` + `useToast` | `ui/sonner.tsx`、`hooks/use-toast.ts` | 全局 toast（成功/失败/信息） |
| `ErrorBoundary` | `components/common/ErrorBoundary.tsx` | 渲染错误兜底（根布局与 dashboard 布局各一层） |
| `LoadingSpinner` / `EmptyState` | `components/common/` | 通用加载/空态 |

### 2.6 全局对话框（挂在 Provider 上，任意页面可唤起）

| 对话框 | 挂载点 | 触发方式 |
|--------|--------|----------|
| `AddSourceDialog` | `CreateDialogsProvider`（`use-create-dialogs.tsx:34`） | 侧边栏「+ 新建」、⌘K、SourcesColumn |
| `CreateNotebookDialog` | 同上（`:35`） | 侧边栏、⌘K、列表页 |
| `GeneratePodcastDialog` | 同上（`:36`） | 侧边栏、⌘K、播客页 |
| `SourceDialog` / `NoteEditorDialog` / `SourceInsightDialog` | `ModalProvider`（`ModalProvider.tsx:25-50`） | 任何 `openModal()` 调用（来源卡、引用链接、搜索结果） |
| `CommandPalette` | `(dashboard)/layout.tsx:59` | ⌘K |

### 2.7 弹层/对话框全量索引（按域）

- **来源域**：`AddSourceDialog`（三步向导 `SourceTypeStep`/`NotebooksStep`/`ProcessingStep`）、`AddExistingSourceDialog`、`SourceDialog`、`SourceInsightDialog`、`ConfirmDialog`（删除/移出）
- **笔记域**：`NoteEditorDialog`、`ConfirmDialog`
- **笔记本域**：`CreateNotebookDialog`、`NotebookDeleteDialog`
- **聊天域**：`SessionManager`、`source/ModelSelector`
- **搜索域**：`AdvancedModelsDialog`、`SaveToNotebooksDialog`
- **播客域**：`GeneratePodcastDialog`、剧集详情 Dialog、`EpisodeProfileFormDialog`、`SpeakerProfileFormDialog`、删除 AlertDialog
- **设置域**：凭证编辑对话框（页面内）、`ModelTestResultDialog`、`EmbeddingModelChangeDialog`
- **转换域**：`TransformationEditorDialog`
- **通用**：`ConfirmDialog`、`CommandPalette`（CommandDialog）、`ConnectionErrorOverlay`
- 备注：任务中提到的 "DeleteDialog" 在代码中实际为 `ConfirmDialog`（通用确认框）+ `NotebookDeleteDialog`（带删除预览的 AlertDialog）+ EpisodeCard 内 AlertDialog 三种实现；`AddSourceButton`（43 行）目前无任何引用，属死代码。

---

## 3. 后端 API 能力清单

挂载：21 个 router 全部以 `/api` 前缀注册（`api/main.py:290-312`）；`PasswordAuthMiddleware` 统一鉴权。以下按 router 文件分组（端点行号均为 decorator 所在行）。

### 3.1 `notebooks.py` — 笔记本

| 端点 | 说明 |
|------|------|
| `GET /notebooks`（:20） | 笔记本列表（含归档过滤、来源计数） |
| `POST /notebooks`（:105） | 新建笔记本 |
| `GET /notebooks/{id}`（:163） | 单个笔记本详情 |
| `PUT /notebooks/{id}`（:216） | 更新（改名/描述/归档） |
| `DELETE /notebooks/{id}`（:370） | 删除笔记本 |
| `GET /notebooks/{id}/delete-preview`（:134） | 删除前预览将波及的关联数据 |
| `POST /notebooks/{id}/sources/{source_id}`（:295） | 把已有来源挂进笔记本 |
| `DELETE /notebooks/{id}/sources/{source_id}`（:340） | 从笔记本移除来源（不删来源本体） |

### 3.2 `sources.py` — 来源

| 端点 | 说明 |
|------|------|
| `GET /sources`（:161） | 来源列表（支持笔记本过滤、分页、排序） |
| `POST /sources`（:309） | 创建来源（multipart：链接/上传/文本，异步处理） |
| `POST /sources/json`（:600） | JSON 创建（ legacy 兼容） |
| `GET /sources/{id}`（:647） | 来源详情 |
| `PUT /sources/{id}`（:801） | 更新来源 |
| `DELETE /sources/{id}`（:972） | 删除来源 |
| `GET /sources/{id}/status`（:739） | 处理状态轮询（含 `processing_info.progress` 百分比） |
| `POST /sources/{id}/retry`（:843） | 失败/卡死重试 |
| `GET /sources/{id}/download`（:722） | 下载原始文件（前有 check） |
| `GET /sources/{id}/insights`（:990） | 洞察列表 |
| `POST /sources/{id}/insights`（:1019） | 生成自定义洞察（command 排队） |

### 3.3 `notes.py` — 笔记

| 端点 | 说明 |
|------|------|
| `GET /notes`（:13） | 笔记列表（可按笔记本过滤） |
| `POST /notes`（:49） | 新建笔记（人工/AI 类型） |
| `GET /notes/{id}`（:110） | 单条笔记 |
| `PUT /notes/{id}`（:133） | 更新笔记 |
| `DELETE /notes/{id}`（:174） | 删除笔记 |

### 3.4 `chat.py` — 笔记本聊天

| 端点 | 说明 |
|------|------|
| `GET /chat/sessions?notebook_id=`（:96） | 会话列表 |
| `POST /chat/sessions`（:137） | 新建会话 |
| `GET /chat/sessions/{id}`（:175） | 会话含消息 |
| `PUT /chat/sessions/{id}`（:250） | 改会话（标题/模型覆盖） |
| `DELETE /chat/sessions/{id}`（:306） | 删会话 |
| `POST /chat/execute`（:330） | 发送消息拿 AI 回复（**非流式**） |
| `POST /chat/context`（:421） | 按上下文配置构建上下文，返回 token/char 计数 |

### 3.5 `source_chat.py` — 单来源聊天

| 端点 | 说明 |
|------|------|
| `POST /sources/{id}/chat/sessions`（:87） | 建会话 |
| `GET /sources/{id}/chat/sessions`（:132） | 会话列表 |
| `GET .../sessions/{sid}`（:193） | 会话含消息 |
| `PUT .../sessions/{sid}`（:290） | 改会话 |
| `DELETE .../sessions/{sid}`（:362） | 删会话 |
| `POST .../sessions/{sid}/messages`（:483） | 发消息 |

### 3.6 `search.py` — 搜索与提问

| 端点 | 说明 |
|------|------|
| `POST /search`（:17） | 文本/向量搜索（来源+笔记，带 score） |
| `POST /search/ask`（:113） | 三模型级联提问，**SSE 流式**（`StreamingResponse`，:140-147） |
| `POST /search/ask/simple`（:160） | 非流式提问 |

### 3.7 `podcasts.py` — 播客

| 端点 | 说明 |
|------|------|
| `POST /podcasts/generate`（:41） | 提交生成任务（command 排队） |
| `GET /podcasts/jobs/{id}`（:72） | 任务状态 |
| `GET /podcasts/episodes`（:86） | 剧集列表 |
| `GET /podcasts/episodes/{id}`（:144） | 剧集详情 |
| `GET /podcasts/episodes/{id}/audio`（:190） | 音频流 |
| `POST /podcasts/episodes/{id}/retry`（:215） | 失败重试 |
| `DELETE /podcasts/episodes/{id}`（:272） | 删除剧集（含音频文件） |

### 3.8 `episode_profiles.py` / `speaker_profiles.py` — 播客模板

- episode-profiles：列表/详情/新建/更新/删除/复制（`episode_profiles.py:47,60,100,129,155,179`）
- speaker-profiles：同上六端点（`speaker_profiles.py:35,48,82,105,131,155`）

### 3.9 `models.py` — 模型注册与默认指派

| 端点 | 说明 |
|------|------|
| `GET /models`（:169） / `POST /models`（:197） / `DELETE /models/{id}`（:252） | 模型注册 CRUD |
| `POST /models/{id}/test`（:270） | 连通性测试 |
| `GET/PUT /models/defaults`（:293,315） | 四类默认模型（chat/embedding/tts/stt）查询与指派 |
| `GET /models/providers`（:365） | provider 可用性 |
| `GET /models/discover/{provider}`（:491） | 发现 provider 模型 |
| `POST /models/sync/{provider}`（:522） / `POST /models/sync`（:549） | 同步模型清单 |
| `GET /models/count/{provider}`（:587） / `GET /models/by-provider/{provider}`（:610） | 计数/按 provider 列模型 |
| `POST /models/auto-assign`（:688） | 一键自动指派默认模型 |

### 3.10 `credentials.py` — 凭证（prefix `/credentials`）

状态（:73）、env 状态（:86）、列表/按 provider（:101,124）、新建（:139）、详情（:184）、更新（:196）、删除（:259）、测试连接（:357）、发现模型（:363）、注册模型（:391）、从 provider-config 迁移（:409）、从 env 迁移（:421）。

### 3.11 `settings.py` / `context.py` / `embedding*.py`

- `GET/PUT /settings`（`settings.py:11,31`）：全局设置读写
- `POST /notebooks/{id}/context`（`context.py:12`）：构建笔记本上下文
- `POST /embed`（`embedding.py:12`）：内容向量化
- `POST /rebuild` + `GET /rebuild/{command_id}/status`（`embedding_rebuild.py:18,117`）：重建嵌入索引（异步 + 进度）

### 3.12 `transformations.py` — 转换

列表（:23）、新建（:49）、执行（:81，对文本/来源/笔记试跑）、默认 prompt 读/写（:121,138）、单条 GET/PUT/DELETE（:159,188,235）。

### 3.13 `insights.py` / `commands.py` / 其他

- insights：GET（:11）、DELETE（:37）、`POST /insights/{id}/save-as-note`（:55，洞察转笔记）
- commands：`POST /commands/jobs`（:37，通用命令提交）、`GET /commands/jobs/{id}`（:74，状态）、`GET /commands/jobs`（:88，列表）、`DELETE /commands/jobs/{id}`（:108，取消）、`GET /commands/registry/debug`（:122）
- `config.py:123` `GET /config`：版本、DB 状态、更新检查（前端 `getConfig` 消费）
- `languages.py:37` `GET /languages`：播客可用语言（BCP 47）
- `auth.py:13` `GET /auth/status`：认证状态

---

## 4. 状态管理清单

### 4.1 Zustand stores（5 个，全部 persist）

| Store | 文件 | 持久化 key（介质） | 内容 |
|-------|------|---------------------|------|
| `useAuthStore` | `lib/stores/auth-store.ts:21` | `auth-storage`（localStorage） | token、login/logout；EpisodeCard 直接读它拉音频 |
| `useSidebarStore` | `sidebar-store.ts:10` | `sidebar-storage`（localStorage） | 侧边栏折叠 |
| `useNotebookColumnsStore` | `notebook-columns-store.ts:13` | `notebook-columns-storage`（localStorage） | 笔记本详情 Sources/Notes 栏折叠 |
| `useNavigationStore` | `navigation-store.ts:20` | `navigation-storage`（sessionStorage，1h 过期） | 来源详情页「返回」目标与文案 |
| `useThemeStore` / `useTheme` | `theme-store.ts:13,52` | 是（localStorage） | light/dark/system |

### 4.2 关键 hooks（`frontend/src/lib/hooks/`，23 个文件）

| Hook | 职责 |
|------|------|
| `useNotebookChat`（useNotebookChat.ts:26） | 笔记本聊天编排：会话加载/新建/切换、buildContext token 统计、非流式发送、乐观消息、pendingModelOverride |
| `useSourceChat`（useSourceChat.ts:17） | 单来源聊天同上 |
| `useAsk`（use-ask.ts:29） | Ask 流式提问（SSE reader 逐段解析 strategy/answers/finalAnswer） |
| `useSearch` | 文本/向量搜索 mutation |
| `useNotebooks` / `useNotebook` / `useCreateNotebook` / `useUpdateNotebook` / `useNotebookDeletePreview` / `useDeleteNotebook` | 笔记本 CRUD + 删除预览 |
| `useSources` / `useNotebookSources`（无限分页）/ `useSource` / `useCreateSource` / `useUpdateSource` / `useDeleteSource` / `useFileUpload` / `useSourceStatus`（条件轮询）/ `useRetrySource` / `useAddSourcesToNotebook` / `useRemoveSourceFromNotebook` | 来源全生命周期 |
| `useNotes` / `useNote` / `useCreateNote` / `useUpdateNote` / `useDeleteNote` | 笔记 CRUD |
| `useInsight` | 单条洞察查询 |
| `usePodcastEpisodes`（活跃时 15s 轮询）/ `useRetryPodcastEpisode` / `useDeletePodcastEpisode` / `useGeneratePodcast` / `useEpisodeProfiles` 族 / `useSpeakerProfiles` 族 / `useLanguages` | 播客剧集与模板 |
| `useModels` / `useModel` / `useCreateModel` / `useDeleteModel` / `useModelDefaults` / `useUpdateModelDefaults` / `useProviders` / `useAutoAssignDefaults` / `useTestModel` | 模型与默认指派 |
| `useCredentials` 族（status/env-status/CRUD/test/discover/register/migrate × 2） | 凭证管理 |
| `useTransformations` 族（CRUD/execute/default-prompt） | 转换 |
| `useSettings` / `useUpdateSettings` | 设置 |
| `useAuth` | 认证状态与登录登出 |
| `useCreateDialogs` + `CreateDialogsProvider` | 三个全局创建对话框 |
| `useModalManager` | URL 驱动 modal（`?modal=&id=`） |
| `useNavigation` | 返回路径记录 |
| `useTranslation` | i18n（i18next） |
| `useToast` | sonner 封装 |
| `useMediaQuery` / `useIsDesktop` | 响应式断点（lg） |
| `useVersionCheck` | 新版本 toast |

### 4.3 API 客户端（`frontend/src/lib/api/`，15 个文件）

`client.ts:21`（axios 实例，注入 Bearer token）、`query-client.ts`（QueryClient + 集中 `QUERY_KEYS`），按域分装：`notebooks` / `sources` / `notes` / `chat` / `source-chat` / `search` / `podcasts`（含 `resolvePodcastAssetUrl`）/ `models` / `credentials` / `settings` / `transformations` / `embedding` / `insights`。

### 4.4 URL 状态与组件本地状态

- URL 状态：modal 类型与 id（`use-modal-manager.ts:13-14`）、搜索页 `q`/`mode`（`search/page.tsx:30-33`）、登录回跳 `redirectAfterLogin`（sessionStorage）
- 组件本地状态（useState）：对话框开合、表单、**笔记本页 contextSelections（刷新即失）**、移动端 Tab、来源页 selectedIndex 等

---

## 5. 功能去向映射表（核心）

去向定义：**保留**＝位置/形态基本不变；**改造**＝功能保留但 UI/交互重做；**合并**＝并入其他组件/页面；**入口迁移**＝功能不变但入口挪位置；**新增**＝新设计有、现状无（需补功能）。依据列为 00-overview 决策编号（D1~D10）与 02 §4.1 路由映射。

### 5.1 导航与框架

| # | 功能/UI | 现状位置 | 去向 | 新设计中的位置 | 依据/说明 |
|---|---------|----------|------|----------------|-----------|
| 1 | 四组侧边栏导航 | `AppSidebar.tsx:46-75` | **合并+入口迁移** | 撤销侧边栏；笔记本/搜索由顶栏+tabs 承接；模型/转换/设置/高级 4 项收入头像下拉 | D1；02 §2.4 |
| 2 | 侧边栏折叠 | `sidebar-store.ts` | **淘汰** | 侧边栏整体退役，store 随之删除 | D1 |
| 3 | 「+ 新建」下拉（来源/笔记本/播客） | `AppSidebar.tsx:95-105` | **入口迁移（拆分）** | 新建笔记本→tabs 行右侧；添加来源→资料栏底部虚线按钮；生成播客→Studio 栏顶部按钮 | 02 §4.2「创建入口贴着内容走」 |
| 4 | 全局登录守卫 + redirectAfterLogin | `(dashboard)/layout.tsx:25-38` | **保留** | 不动 | 02 §7.3 |
| 5 | AppShell 每页自包 | `AppShell.tsx` | **改造** | 外壳上收 `(dashboard)/layout.tsx`：TopBar + NotebookTabs + GlobalPlayer + children；修掉 `/sources/[id]` 无外框问题 | 02 §4.3 |
| 6 | 顶栏（logo/面包屑/搜索/色点/分享/头像） | 无 | **新增** | TopBar h=56；面包屑下拉承担笔记本切换+重命名/删除 | D1/D6/D9；02 §2 |
| 7 | 笔记本 Tabs 行 | 无（切笔记本须回列表页） | **新增** | NotebookTabs h=48；emoji+名称+来源数；`localStorage` 记当前笔记本与 tab 顺序 | 02 §3 |
| 8 | `/notebooks` 列表页 | `notebooks/page.tsx` | **保留** | 降为网格页（Logo/面包屑父级进入）；搜索/新建/归档/删除全部保留 | 02 §4.1 |
| 9 | `/`、`/(dashboard)` 重定向 | 两处 `page.tsx:4` | **改造** | 目标改为最近活跃笔记本（无则回网格页） | 02 §4.1 |
| 10 | 主题切换（明/暗/系统） | 侧边栏底部 ThemeToggle | **入口迁移** | 头像菜单「外观」子菜单 | 02 §2.4 |
| 11 | 语言切换 | 侧边栏底部 LanguageToggle | **入口迁移** | 头像菜单「语言」 | 02 §2.4 |
| 12 | 退出登录 | `AppSidebar.tsx`（useAuth.logout） | **入口迁移** | 头像菜单底部 | 02 §2.4 |
| 13 | 主题色 6 色点 | 无 | **新增** | 顶栏右组；只换 `--primary` CSS 变量，写 theme-store | D9 |
| 14 | 分享按钮 | 无 | **新增（占位）** | 顶栏右组，置灰态「分享（需配置）」；后端无分享概念，二期 | 02 §2.4；01 §5.C.6 |
| 15 | ⌘K 快捷键 | `CommandPalette.tsx:73-95` | **保留+合并** | 唤起新全局搜索 modal；原导航/新建/主题命令并入「命令」分组 | D6；02 §5.1 |

### 5.2 资料栏（Sources）

| # | 功能/UI | 现状位置 | 去向 | 新设计中的位置 | 依据/说明 |
|---|---------|----------|------|----------------|-----------|
| 16 | 来源卡列表 + 无限滚动 | `SourcesColumn.tsx` | **保留** | 资料栏 w=320 固定 | 00 §4.1 |
| 17 | 上下文三态循环按钮 | `ContextToggle.tsx:49-60` | **改造** | iOS 风格二元开关（开=full）；「仅洞察」降为 hover/长按高级项（二期），接口三态不动 | D4 |
| 18 | 批量上下文（全部仅洞察/全文/排除） | `SourcesColumn.tsx:173-181` | **入口迁移** | 资料栏头「⋯」菜单或用量卡片内 | D4 配套；功能不丢 |
| 19 | 上下文默认值记忆（#223/#915） | `[id]/page.tsx:71-74,109-124` | **保留** | 逻辑随开关迁移，行为不变 | 功能不丢 |
| 20 | 添加来源（三步向导） | `AddSourceDialog`（634 行） | **保留** | 入口改栏底「+ 添加来源」虚线按钮；对话框原样 | 01 §5.A10 |
| 21 | 添加现有来源 | `AddExistingSourceDialog` | **保留** | 并入添加入口（下拉或向导内选项） | 功能不丢 |
| 22 | 来源卡状态 pill + 进度条 | `SourceCard.tsx:389-404` | **改造** | 卡片内 indigo 进度条 + 阶段文案（如「转录中 68%」，取 `processing_info.message`） | P5；01 §5.A9 |
| 23 | 来源卡 ⋮ 菜单（移除/重试/删除） | `SourceCard.tsx` | **保留** | 卡片 hover 菜单，样式换新 | 功能不丢 |
| 24 | 点击来源卡开详情 Modal | `SourcesColumn.tsx:148` | **保留** | 继续走 `openModal('source', id)`；`/sources/[id]` 整页作深链兜底 | B10 |
| 25 | 来源卡类型图标（link/upload/text） | `SourceCard.tsx:48-52` | **改造** | 细分 PDF/网页/视频/音频/笔记图标（按扩展名/url 推导） | 01 §5.A7 |
| 26 | 来源卡元信息（页数/时长/字数/时间） | 无（仅类型+洞察数+topics） | **新增** | 卡片副行；页数/时长需后端元数据，缺失先上时间 | 01 §5.A8 |
| 27 | 上下文用量卡片（tokens + 窗口进度条） | 无（ContextIndicator 在聊天栏） | **新增（重组）** | 资料栏底部常驻；token 数来自 `chatApi.buildContext`；窗口上限按模型 context window（数据缺口） | D5；01 §5.A11 |
| 28 | `/sources` 全部来源表格页 | `sources/page.tsx` | **入口迁移（drawer 化）** | 全局来源库 drawer（左滑 480px），排序/键盘导航/无限滚动/删除全保留；旧 URL 301 | 02 §4.1 |
| 29 | `/sources/[id]` 全屏详情+单来源聊天 | `sources/[id]/page.tsx` | **改造（modal 化）** | 来源详情 modal 720px；**单来源聊天能力需安置**（modal 内 Tab 或保留整页深链） | 02 §4.1；⚠️ 单来源聊天是 modal 化后最易丢的功能，须显式承接 |
| 30 | 自定义洞察生成/删除 | `SourceDetailContent.tsx:125-203` | **保留** | 随来源详情 modal 迁移 | 功能不丢 |

### 5.3 对话栏（Chat）

| # | 功能/UI | 现状位置 | 去向 | 新设计中的位置 | 依据/说明 |
|---|---------|----------|------|----------------|-----------|
| 31 | 栏位顺序 Sources｜Notes｜Chat | `[id]/page.tsx:215-263` | **改造** | Sources｜Chat｜Studio，对话居中 flex-1 | D2 |
| 32 | 消息流（ReactMarkdown/KaTeX/表格） | `ChatPanel.tsx:344-376` | **保留** | 中栏 | 功能不丢 |
| 33 | 引用编号链接 → openModal | `source-references.tsx` | **改造** | 行内上标 ①②③ + 回答下方来源 chips 行；「第 x 页」为数据缺口 | P4；01 §5.A13/A14 |
| 34 | 消息操作（存为笔记/复制） | `MessageActions.tsx` | **保留+新增** | 保留两操作，新增赞/踩（反馈存储为数据缺口，可先前端占位） | 01 §5.A16 |
| 35 | 消息时间戳 | 有字段未渲染 | **新增** | 气泡下小字 | 01 §5.A15 |
| 36 | 非流式发送 | `useNotebookChat.ts:176-248` | **保留（建议升级为流式）** | 体验对齐 Ask；需后端支持，一期可不动 | 01 §7.3 |
| 37 | SessionManager 多会话 | `SessionManager.tsx` | **保留** | 栏头「🕐」按钮不变；是否简化待 06 文档决策 | 01 §5.B11 |
| 38 | ModelSelector 对话框 | `source/ModelSelector.tsx` | **改造** | 输入框左侧紧凑模型 pill「GPT-4o ⌄」（下拉气泡替代对话框）；`session.model_override` 机制不变 | 01 §5.A20 |
| 39 | ContextIndicator（tokens/chars） | `ContextIndicator.tsx` | **合并** | 拆为：栏头上下文 chip（简版）+ 左栏用量卡片（完整版） | D5 |
| 40 | 发送框 + ⌘Enter | `ChatPanel.tsx:303` | **改造** | 占位文案改「基于本笔记本内容提问…（/ 生成播客）」；新增斜杠命令解析 | 01 §5.A19 |
| 41 | 追问建议 chips | 无 | **新增** | AI 回答下方；需后端建议接口或模板占位 | 01 §5.A18 |
| 42 | 聊天内嵌播客进度卡 | 无 | **新增** | 进度卡 + 「在右栏查看详情→」；需 episode↔笔记本关联数据 | 01 §5.A17 |
| 43 | 栏折叠（w-12 竖条 + 持久化） | `CollapsibleColumn.tsx` | **保留（视觉换新）** | 桌面端保留；移动端 Tabs 逻辑沿用 | 01 §5.B3 |
| 44 | 移动端三栏 Tabs | `[id]/page.tsx:154-212` | **保留** | 降级方案不变（资料/对话/产出） | 00 §4.4 |
| 45 | 上下文选择不落库（刷新即失） | `[id]/page.tsx:63-66` | **改造（待定）** | 开关态建议持久化（localStorage 按笔记本 id）；决策见 05 文档 | 01 §7.4 |

### 5.4 产出栏（笔记 + 播客 → Studio）

| # | 功能/UI | 现状位置 | 去向 | 新设计中的位置 | 依据/说明 |
|---|---------|----------|------|----------------|-----------|
| 46 | 笔记栏（NotesColumn） | 中栏 | **合并** | 并入右栏 Studio「全部/播客/笔记」混合流 | D3 |
| 47 | 写笔记（NoteEditorDialog） | `NoteEditorDialog` | **保留** | Studio 顶部「新建笔记」按钮；编辑器对话框原样 | D3 |
| 48 | 笔记卡（AI/人工 badge + 时间 + 摘要） | `NotesColumn.tsx` | **改造** | Studio 笔记卡；新增 tags、「引用 n 处」（数据缺口，可前端解析） | 01 §5.A24 |
| 49 | 笔记上下文两态开关 | `NotesColumn.tsx` | **保留** | 笔记卡开关（off/full）随卡迁入 Studio | 功能不丢 |
| 50 | 笔记批量上下文 | `NotesColumn.tsx` | **入口迁移** | Studio 栏头「⋯」菜单 | 功能不丢 |
| 51 | 聊天「存为笔记」 | `MessageActions.tsx:27-33` | **保留** | 消息操作行 | 功能不丢 |
| 52 | 洞察转笔记 | `insights.py:55`（前端 SourceInsightDialog） | **保留** | 洞察弹层内按钮 | 功能不丢 |
| 53 | `/podcasts` 剧集页（状态分组+统计） | `podcasts/page.tsx` + `EpisodesTab` | **合并+入口迁移** | 消费并入 Studio 播客卡；全集管理改「全部播客 drawer」（右滑）；状态统计行可删 | 02 §4.1；01 §5.B7 |
| 54 | 播客模板管理（episode/speaker profiles CRUD+复制） | `TemplatesTab` 等 5 组件 | **入口迁移** | 设置区二级页（「设置 → 播客模板」或头像菜单） | 01 §5.B7 |
| 55 | GeneratePodcastDialog（跨笔记本选内容） | 983 行对话框 | **改造** | Studio「生成播客」一键流：默认取当前笔记本已开启上下文 + profile + briefing；跨笔记本高级版保留为次级入口 | 01 §5.B8 |
| 56 | 剧集状态 badge + 15s 轮询 | `EpisodeCard.tsx:84-100`、`use-podcasts.ts:48-59` | **改造** | Studio 播客生成卡：环形进度 + 四阶段（大纲/脚本/语音/混音）；阶段态由 episode 字段推导，百分比需 command status 扩展（数据缺口） | D7；01 §5.A22 |
| 57 | 剧集详情对话框（摘要/大纲/脚本） | `EpisodeCard.tsx` | **保留** | Studio 播客卡「详情」 | 功能不丢 |
| 58 | 失败重试 / 删除 | `EpisodeCard.tsx` | **保留** | 卡片操作 | 功能不丢 |
| 59 | 卡片内原生 `<audio controls>` | `EpisodeCard.tsx:420-424` | **改造** | 音频卡（播放钮+波形+时长+倍速 chip）+ 点击进全局播放器；波形数据为缺口（可假波形） | 01 §5.A23 |
| 60 | 带鉴权音频拉取（blob URL） | `EpisodeCard.tsx:143-157` | **保留** | 全局播放器复用同一逻辑 | 功能不丢 |
| 61 | 底部全局播放器 | 无 | **新增** | GlobalPlayer h=64，Zustand player store + 音频单例，跨路由存活 | D8 |
| 62 | profile 未配模型 Alert | `podcasts/page.tsx:38-46` | **入口迁移** | 生成播客流程内校验提示 | 功能不丢 |

### 5.5 搜索与提问

| # | 功能/UI | 现状位置 | 去向 | 新设计中的位置 | 依据/说明 |
|---|---------|----------|------|----------------|-----------|
| 63 | `/search` 双 Tab 页 | `search/page.tsx` | **合并** | 能力迁入 ⌘K 全局搜索 modal；旧 URL 301 到 modal 触发 query | 02 §4.1 |
| 64 | 文本/向量搜索 + 范围勾选 | `search/page.tsx:85-96` | **保留（迁入）** | 搜索 modal 深度模式；「范围：当前笔记本/全部」分段开关为新交互 | D6；02 §5.2 |
| 65 | Ask 流式三模型提问 | `use-ask.ts` + `StreamingResponse` | **保留（迁入）** | modal「提问」模式（800px 面板）；三模型 badge 与 AdvancedModelsDialog 保留 | 02 §5.3.4 |
| 66 | SaveToNotebooksDialog | `search/SaveToNotebooksDialog.tsx` | **保留** | 随 Ask 迁入 modal | 功能不丢 |
| 67 | URL `?q=&mode=` 直达 | `search/page.tsx:117-157` | **改造** | 改为 modal 触发 query，CommandPalette/搜索框共用 | 02 §7.1 |
| 68 | 搜索结果点击 openModal | `search/page.tsx:65` | **保留** | modal 结果 → 跳所属笔记本并定位（先切 active notebook） | 02 §5.4 |
| 69 | 顶栏全局搜索框 | 无 | **新增** | 只读触发器 = 打开搜索 modal；占位「搜索笔记、来源、播客… ⌘K」 | D6 |
| 70 | 播客纳入搜索结果 | 无（现仅来源/笔记） | **新增** | 结果分组：笔记/来源/播客/命令；播客搜索需后端支持（现 search 不覆盖 episode） | 02 §5.3；⚠️ 后端缺口 |

### 5.6 设置与管理页

| # | 功能/UI | 现状位置 | 去向 | 新设计中的位置 | 依据/说明 |
|---|---------|----------|------|----------------|-----------|
| 71 | `/settings`（处理引擎/嵌入策略/文件管理） | `settings/page.tsx` + `SettingsForm` | **入口迁移（drawer 化）** | 设置 drawer「通用」节；功能原样 | 02 §4.1 |
| 72 | `/settings/api-keys`（凭证 CRUD/测试/发现/注册/默认指派/迁移） | 1448 行页面 | **入口迁移** | 设置 drawer「模型与 API Keys」二级页；**先拆组件再迁移** | 02 §4.1；01 §7.7 |
| 73 | EmbeddingModelChangeDialog / ModelTestResultDialog / MigrationBanner | `components/settings/` | **保留** | 随 api-keys 迁移 | 功能不丢 |
| 74 | `/transformations`（列表+默认 prompt+Playground） | `transformations/page.tsx` | **入口迁移** | 设置 drawer 二级页；同时挂 Studio「+ 更多能力」快捷入口 | 02 §4.1；01 §5.A26 |
| 75 | `/advanced`（SystemInfo + RebuildEmbeddings） | `advanced/page.tsx` | **入口迁移** | 设置 drawer「高级」二级页 | 02 §4.1 |
| 76 | SetupBanner（加密/迁移提醒） | `SetupBanner.tsx` | **保留** | 挂新外壳（TopBar 之下或设置 drawer 内） | 功能不丢 |
| 77 | useVersionCheck 更新 toast | `(dashboard)/layout.tsx:23` | **保留** | 不动 | 功能不丢 |

### 5.7 全局能力与反馈

| # | 功能/UI | 现状位置 | 去向 | 新设计中的位置 | 依据/说明 |
|---|---------|----------|------|----------------|-----------|
| 78 | URL 驱动 Modal 系统 | `use-modal-manager.ts` + `ModalProvider` | **保留** | 机制沿用；note/insight 弹层不变，source 弹层即新来源详情 | 01 §4.3 |
| 79 | CreateDialogsProvider 三全局对话框 | `use-create-dialogs.tsx:34-36` | **保留** | 机制沿用；触发点改到各栏 | 02 §4.3 |
| 80 | ConnectionGuard + ConnectionErrorOverlay | `layout.tsx:35-38`（根） | **保留** | 不动 | 功能不丢 |
| 81 | Toaster / useToast | 根布局 + `use-toast.ts` | **保留** | 不动 | 功能不丢 |
| 82 | ErrorBoundary 双层 | 两个 layout | **保留** | 不动 | 功能不丢 |
| 83 | i18n（14 语言 + t() 机制） | `lib/locales/`、`use-translation.ts:9` | **保留+清债** | 新增 key 走全语言；顺手清 3 处硬编码英文（`ContextIndicator.tsx:41`、`CollapsibleColumn.tsx:42,54,83,89`、`navigation-store.ts:63,67`） | P7/G5 |
| 84 | 视觉 token（白底/蓝 primary/radius 0.65rem） | `globals.css:44-77` | **改造** | 浅灰底 + 白卡 + indigo `#4F46E5` + radius 0.75rem；详见 04 设计令牌 | P6；01 §5.B14 |
| 85 | 栏目标题中英混排 | 无 | **新增** | 「资料 Sources」「产出 Studio」作单一 i18n key 取值 | D10 |

### 5.8 覆盖核对（不丢功能 Checklist）

以下能力在映射表中均有落点，重设计任何一期都不得遗漏：

- 来源：增（三步向导/批量链接≤50/多文件≤50/文本）、挂现有、移除、删除、重试、状态轮询、进度、下载原文件、洞察列表/生成/删除/转笔记、单来源聊天（含多会话） → #16~30
- 笔记本：列表（活跃/归档/搜索）、新建、改名/描述内联编辑、归档、删除（带预览）、来源计数 → #6~9、5.1
- 上下文：三态（含仅洞察）、批量、默认值记忆、token/char 统计 → #17~19、27、39
- 聊天：多会话 CRUD、模型覆盖、引用跳转、存为笔记、复制、非流式发送、⌘Enter → #32~40
- 笔记：CRUD、AI/人工类型、上下文开关、批量 → #46~52
- 播客：生成（profile/briefing/跨笔记本选内容/token 统计）、状态轮询、重试、删除、详情（摘要/大纲/脚本）、音频播放（鉴权）、模板双 profile CRUD+复制、语言列表、未配置提醒 → #53~62
- 搜索：文本/向量、范围勾选、Ask 三模型流式、保存到笔记本、URL 直达 → #63~68
- 设置：处理引擎、嵌入策略、文件管理、凭证全套、模型发现/注册/测试/默认指派/自动指派、env 迁移、换嵌入模型警告 → #71~73
- 转换：CRUD、默认 prompt、Playground 试跑 → #74
- 高级：系统信息、重建嵌入索引（异步+进度） → #75
- 框架：认证、连接守卫、版本检查、主题、语言、toast、错误边界、⌘K → #4、10~12、15、76~82
- 已知死代码可清理：`AddSourceButton`（无引用）、`ChatColumn.tsx:25` 重复 `useNotes` 订阅、`[id]/page.tsx:255` 负边距 hack

### 5.9 纯新增（现状无对应功能，需排期决策）

| # | 新能力 | 缺口类型 | 出处 |
|---|--------|----------|------|
| N1 | 播客四阶段百分比进度 | 后端 command status 需携带阶段 payload | D7；01 §5.C.1 |
| N2 | 上下文窗口上限（32,000） | 需按模型 context window 提供 | D5；01 §5.C.2 |
| N3 | 笔记 tags / 引用计数 | note 表无字段；计数可前端解析 | 01 §5.C.3 |
| N4 | 播客剧集 ↔ 笔记本归属查询 | episode 无 notebook 维度 | 01 §5.C.4 |
| N5 | 追问建议 | 需 LLM 接口或模板 | 01 §5.C.5 |
| N6 | 分享 | 无后端概念，先占位禁用 | 01 §5.C.6 |
| N7 | 笔记本 emoji/颜色 | notebook 表无字段，可前端 localStorage 先行 | 01 §5.C.7；02 §3.2 |
| N8 | 消息赞/踩反馈 | 无存储，先前端占位 | 01 §5.A16 |
| N9 | 全局播放器 store + 波形 | 新全局状态；波形数据需生成或假波形 | D8；01 §5.A23 |
| N10 | 斜杠命令（/ 生成播客） | 新交互解析器 | 01 §5.A19 |
| N11 | 搜索结果覆盖播客 | 后端 search 不含 episode | #70 |

---

## 附：本文与既有文档的关系

- 现状细节（布局树、交互流程、技术债）见 `01-current-state-audit.md`；本文侧重点是**全量清单 + 去向映射**，两者互补。
- 去向映射的落地规格：IA 与导航见 `02-information-architecture.md`，栏内规格见 05（资料）/06（对话）/07（产出），组件级实施计划见 `10-component-mapping.md`。
