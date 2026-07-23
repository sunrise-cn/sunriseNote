# 02 · 信息架构与导航（设计草稿）

> 版本：draft v0.1 ｜ 参考图：`my_doc/switch-UI/14-hybrid-3col-indigo.png`
> 现状代码：`frontend/src/components/layout/AppSidebar.tsx`、`frontend/src/app/(dashboard)/layout.tsx`
> 本文只描述信息架构（IA）与全局导航，三栏工作区内部（Sources / Chat / Studio）见后续文档。

---

## 0. 现状回顾与问题

### 0.1 现状

当前采用「左侧边栏 + 多页面」结构（`frontend/src/components/layout/AppSidebar.tsx:107-113`）：

- 侧边栏宽 256px（`w-64`），可折叠为 64px（`w-16`），状态存于 `useSidebarStore`（`AppSidebar.tsx:84`）。
- 导航分 4 组 9 项（`AppSidebar.tsx:46-75`）：
  - 采集 → `/sources`
  - 处理 → `/notebooks`、`/search`
  - 创作 → `/podcasts`
  - 管理 → `/settings/api-keys`、`/transformations`、`/settings`、`/advanced`
- 顶部有一个「+ 创建」下拉（来源 / 笔记本 / 播客，`AppSidebar.tsx:172-240`）。
- 底部为 ⌘K 提示、主题/语言切换、退出登录（`AppSidebar.tsx:295-377`）。
- `/` 与 `(dashboard)/page.tsx` 直接 `redirect('/notebooks')`（`frontend/src/app/(dashboard)/page.tsx:4`）。

### 0.2 核心问题

1. **笔记本不是中心**。用户 90% 的时间在单个笔记本内工作（看来源、提问、写笔记、生成播客），但导航把「笔记本」降级为与「设置」「高级」平级的一个菜单项。进入工作区需要 `/notebooks`（列表页）→ `/notebooks/[id]` 两次跳转。
2. **页面割裂了工作流**。`/sources`、`/podcasts` 是全局列表页，与笔记本内的 Sources 列、Studio 列功能重叠且数据视图重复；用户在「全局列表」和「笔记本内列」之间来回切换，心智负担高。
3. **侧边栏占用了宝贵的横向空间**。笔记本详情页已是三栏结构（`SourcesColumn / ChatColumn / NotesColumn`），左侧再挂 256px 边栏，中间 Chat 列被挤压。
4. **缺少全局搜索入口**。现有 `/search` 是一个页面，打断当前工作流；`CommandPalette`（`frontend/src/components/common/CommandPalette.tsx`）只有导航/创建/主题命令，不搜内容。

### 0.3 重设计目标

> **以笔记本为中心的工作台（Notebook-centric Workspace）**：导航从「页面菜单」变为「工作台框架」——顶部两层导航条替代左侧边栏，用户始终「在某个笔记本里」工作，所有低频全局功能收进 modal / drawer / 头像菜单。

---

## 1. 新信息架构

### 1.1 导航模型对比

```
现状：应用 → 页面                          新模型：应用 → 笔记本 → 工作区
┌────────────┐                             ┌──────────────────────────────┐
│ 侧边栏      │                             │ 顶部导航：logo · 面包屑 · 搜索 │
│ ├ 来源      │   页面平铺、                │ 笔记本 tabs（当前=人工智能研究）│
│ ├ 笔记本 ───┼──▶ 列表页 ──▶ 详情页(三栏)  ├────────┬──────────┬─────────┤
│ ├ 搜索      │                             │Sources │   Chat   │ Studio  │
│ ├ 播客      │                             │ (资料) │ (笔记对话)│ (产出)  │
│ └ 管理×4    │                             └────────┴──────────┴─────────┘
└────────────┘                             全局音频播放器条（底部，按需出现）
```

原则：

- **单容器**：任意时刻只有一个「当前笔记本」（active notebook），顶栏、三栏、底部播放器全部围绕它渲染。
- **一层切换**：切换笔记本 = 点第二行 tab，一步完成，不再经过列表页。
- **低频功能收拢**：全局来源库、全部播客、设置、转换、高级等入口移出主导航，进入头像菜单 / modal / drawer（见 §4 路由映射）。
- **持久上下文**：面包屑和 tabs 常驻，用户永远不会「迷路在页面层级里」。

### 1.2 整体框架（ASCII）

```
┌─────────────────────────────────────────────────────────────────────────┐
│ ▓ Logo │ 笔记本 / 人工智能研究 ▾ │   🔍 搜索笔记、来源、播客…   ⌘K   │ ●●●●●● │ ⤴分享 │ 林 │  ← 顶栏 h=56px
├─────────────────────────────────────────────────────────────────────────┤
│ [🤖 人工智能研究 5]  🧠 产品心理学 8   📚 读书笔记 21          + 新建笔记本 │  ← tabs h=48px
├───────────────┬──────────────────────────────────────┬──────────────────┤
│ 资料 Sources  │            笔记对话 (Chat)            │  产出 Studio      │
│  （左栏）      │            （中栏，自适应）            │  （右栏）         │
├───────────────┴──────────────────────────────────────┴──────────────────┤
│ ▶ 第2期：注意力机制详解  ▓▓▓▓▓░░░░░ 03:12/12:34  1.0×  ✕  ← 全局播放器 h=64px（按需）
└─────────────────────────────────────────────────────────────────────────┘
```

- 顶栏与 tabs 常驻不滚动；三栏各自内部滚动。
- 底部播放器仅在存在播放中/暂停的剧集时挂载（见音频播放器文档）。

### 1.3 层级与导航规则

| 层级 | 内容 | 导航行为 |
|---|---|---|
| L0 应用框架 | 顶栏 + tabs + 播放器 | 常驻，不随路由卸载 |
| L1 当前笔记本 | 由选中 tab 决定 | 切 tab = 切换 `/notebooks/[id]` |
| L2 工作区三栏 | Sources / Chat / Studio | 栏内交互，不产生路由 |
| L3 全局浮层 | 搜索 modal、设置 drawer、来源库 drawer、创建 dialog | 覆盖在 L0-L2 之上，Esc 关闭，URL 不变（或仅加 query） |

「当前笔记本」持久化：写入 `localStorage`（key 建议 `sunrise.lastActiveNotebookId`），刷新 / 重新登录后恢复；`/notebooks`（列表）与 `/` 均重定向到该笔记本。

---

## 2. 顶部导航栏（Top Bar）规格

参考图区域：`y 0–108`（原图 2880×1800，逻辑宽度 1440）。

### 2.1 结构与尺寸（ASCII）

```
┌────────────────────────────────────────────────────────────────────────────────┐
│ [▓] Sunrise Note │ 笔记本 / 人工智能研究 ▾ │ [🔍 搜索笔记、来源、播客…      ⌘K] │ ●●●●●● [⤴ 分享] (林) │
└────────────────────────────────────────────────────────────────────────────────┘
  ←── 左组（自适应）──→   ←── 中组（居中, max-w 480px）──→   ←── 右组（自适应）──→
```

| 属性 | 值 |
|---|---|
| 高度 | `h-14`（56px），padding `px-4` |
| 背景 | `bg-background/80 backdrop-blur` + `border-b border-border` |
| 布局 | `grid grid-cols-[1fr_auto_1fr]`：左组左对齐，搜索框绝对居中，右组右对齐 |
| 层级 | `z-40`（低于 modal `z-50`，高于三栏内容） |

### 2.2 左组：Logo + 面包屑

- **Logo**：32×32 圆角方块（`rounded-lg`，indigo `#6366F1` 底，白色 sunrise 图标，沿用 `/logo.svg`），右侧文字 `Sunrise Note`，`text-[15px] font-semibold`，与图标间距 `gap-2`。点击 → 回到「全部笔记本」视图（见 §4，`/notebooks` 保留为网格页）。
- **分隔**：Logo 与面包屑间距 `mx-3`，中间可用 `/` 或直接留白（参考图为留白）。
- **面包屑**（`nav.breadcrumb`）：
  - 结构：`笔记本`（父级，`text-sm text-muted-foreground`，点击 → `/notebooks`）+ `ChevronRight h-3.5 w-3.5` + `人工智能研究`（当前笔记本名，`text-sm font-medium`）+ `ChevronDown h-3.5 w-3.5`。
  - 当前笔记本名 + chevron 整体是一个 **DropdownMenu 触发器**：下拉列出全部笔记本（带来源计数与 emoji 图标），等价于 tabs 行的溢出清单；顶部放「✏️ 重命名」「🗑 删除」两项管理操作。
  - 名称过长：`max-w-[240px] truncate`。
  - i18n key：`nav.breadcrumb.notebooks`（"笔记本"）。

### 2.3 中组：全局搜索框

- 宽度：`w-full max-w-[480px]`，高度 `h-9`，`rounded-full`，背景 `bg-muted`（浅灰 `#F4F4F5`），hover `bg-muted/80`，focus 时整个顶栏不变、直接打开搜索 modal（见 §5）。
- 内部：左侧 `Search h-4 w-4 text-muted-foreground`；占位符「搜索笔记、来源、播客…」；右侧 `<kbd>` 胶囊显示 `⌘K`（Windows/Linux 显示 `Ctrl K`，复用 `AppSidebar.tsx:90-93` 的平台检测逻辑）。
- 行为：搜索框是 **只读触发器**（`readOnly` input 或 button 伪装），点击或 `⌘K` / `Ctrl+K` 打开全局搜索 modal。不在框内直接输入——保证「跳转导航」与「内容搜索」统一在一个交互里。
- i18n key：`nav.search.placeholder`（zh-CN: "搜索笔记、来源、播客…"）。

### 2.4 右组：主题色、分享、头像

自左向右，间距 `gap-3`：

1. **主题色点组（Theme Accent Picker）**：6 个色点横排，直径 14px（`h-3.5 w-3.5 rounded-full`），间距 `gap-1.5`：
   - 橙 `#F97316`、**靛 `#6366F1`（默认）**、绿 `#22C55E`、蓝 `#3B82F6`、品红 `#EC4899`、黑 `#18181B`。
   - 选中态：色点外圈 2px ring（`ring-2 ring-offset-2 ring-current`，颜色同点）。
   - 作用：只切换主题色（CSS 变量 `--primary`），不切换明/暗模式；写入 `theme-store` 持久化。明/暗/系统切换收进头像菜单（复用 `ThemeToggle`）。
   - 窄屏降级（< 1280px）：色点组整体收进头像菜单的「外观」子菜单。
2. **分享按钮**：`variant="outline" size="sm"`，`h-9 rounded-full px-3`，图标 `Share2 h-4 w-4` + 文案「分享」。点击打开分享 popover：复制只读链接 / 导出 / 协作者占位（隐私优先：默认关闭公网分享，仅本地导出；按钮置灰态文案「分享（需配置）」）。
   - i18n key：`nav.top.share`（"分享"）。
3. **头像**：36px 圆形（`h-9 w-9 rounded-full`），indigo 底 + 用户姓氏首字符（示例「林」）；无用户名时 fallback 为 `User` 图标。
   - 下拉菜单（DropdownMenu，align=end）：
     - 用户信息头（用户名 / 版本号）
     - 设置（→ `/settings`）`nav.menu.settings`
     - 模型与 API Keys（→ `/settings/api-keys`）`nav.menu.models`
     - 转换（→ `/transformations`）`nav.menu.transformations`
     - 高级（→ `/advanced`）`nav.menu.advanced`
     - ─ separator ─
     - 外观（明/暗/系统，三级 radio）`nav.menu.appearance`
     - 语言（复用 `LanguageToggle` 逻辑）`nav.menu.language`
     - ─ separator ─
     - 退出登录 `nav.menu.signOut`（复用 `useAuth().logout`，`AppSidebar.tsx:83`）

> 说明：参考图中顶栏右侧没有单独的明/暗切换按钮，明/暗与语言从侧边栏底部（`AppSidebar.tsx:344-349`）迁入头像菜单，保持顶栏干净。

---

## 3. 第二行：笔记本 Tabs 规格

参考图区域：`y 108–216`。

### 3.1 结构与尺寸（ASCII）

```
┌────────────────────────────────────────────────────────────────────────┐
│ [🤖 人工智能研究 ⁵]   🧠 产品心理学 ⁸   📚 读书笔记 ²¹   ⋯    + 新建笔记本 │
└────────────────────────────────────────────────────────────────────────┘
   选中（白底胶囊+投影）    未选中（透明）              溢出菜单    固定右置
```

| 属性 | 值 |
|---|---|
| 高度 | `h-12`（48px），`px-4`，`border-b border-border`，背景与顶栏一致 |
| 布局 | `flex items-center`：左侧 tab 列表（可横向滚动），右侧「+ 新建笔记本」固定 |

### 3.2 单个 Tab 构成

```
[ 🤖  人工智能研究  5 ]
 图标   名称      计数
```

- 高度 `h-9`，`rounded-full`，`px-3 gap-2`。
- **图标**：笔记本 emoji（数据已有 `icon` 字段则复用；无则用 `Book h-4 w-4` fallback）。16px。
- **名称**：`text-sm`，`max-w-[160px] truncate`。
- **来源计数**：`text-xs text-muted-foreground`，纯数字（参考图：5 / 8 / 21），语义为「该笔记本的来源数」，复用笔记本列表接口的 `source_count`。
- **选中态**：`bg-card shadow-sm border border-border font-medium`（白底胶囊 + 轻投影），名称与图标颜色不变。
- **未选中**：`bg-transparent text-muted-foreground hover:bg-muted hover:text-foreground`。
- **右键 / 长按**：上下文菜单——重命名、归档、删除、在新标签打开。

### 3.3 排序与持久化

- 默认排序：最近访问在前（`last_visited_at` desc），保证最常用的笔记本永远可见。
- 支持拖拽排序（dnd-kit，项目已在 shadcn 生态内），用户手动排序后写入 `localStorage`（key `sunrise.notebookTabOrder`），优先级高于默认排序。
- tabs 顺序 = 「已打开的工作区集合」概念：参考 NotebookLM / 浏览器心智——tab 即「固定 + 最近」的并集，上限建议 10 个，超出部分进溢出菜单。

### 3.4 溢出处理

- tab 列表容器 `flex-1 overflow-x-auto scrollbar-none`，末端渐隐遮罩提示可滚。
- 当可见宽度放不下全部 tab 时，末尾出现 `⋯`（`ChevronDown`）按钮，下拉列出全部笔记本（含未固定的），每项：emoji + 名称 + 计数 + 「打开」；选中已打开的 tab 会滚动到可视区（`scrollIntoView`）。
- 键盘：`⌘+1..9` 切换前 9 个 tab；`⌘+⇧+[` / `⌘+⇧+]` 左右循环。

### 3.5 「+ 新建笔记本」入口

- 固定在 tabs 行最右，`variant="ghost" size="sm"`，indigo 文字 `text-primary`，图标 `Plus h-4 w-4` + 文案「新建笔记本」。
- 点击行为：复用现有 `useCreateDialogs().sunriseNoteDialog()`（`AppSidebar.tsx:85,101`），创建成功后：① 新笔记本插入 tab 列表首位并自动选中；② 路由跳转 `/notebooks/[newId]`。
- i18n key：复用现有 `common.newNotebook`（`zh-CN` 已有该 key 族），新 key `nav.tabs.newNotebook` 可选。

---

## 4. 路由方案与映射

### 4.1 映射总表

| 现有路由 | 新结构 | 处理方式 |
|---|---|---|
| `/`、`/(dashboard)` | → 最近活跃笔记本 | 保留重定向逻辑，目标从 `/notebooks` 改为 `/notebooks/[lastActiveId]`（无笔记本时回退 `/notebooks` 网格页 + 空状态引导） |
| `/notebooks` | 全部笔记本网格页 | **保留**，但不再是主入口；改为「Logo 点击 / 面包屑父级」到达的网格视图，卡片含 emoji、名称、来源数、最近活跃时间 |
| `/notebooks/[id]` | **新工作台主页** | **保留并升级**：三栏 + 顶栏 tabs，是用户 90% 时间所在页面 |
| `/sources` | 全局来源库 drawer | **改为 drawer**：从左滑入的宽 480px 抽屉，保留原列表/筛选能力；笔记本内 Sources 列为其子集视图。旧 URL 301 到 `/notebooks?panel=sources` |
| `/sources/[id]` | 来源详情 modal | **改为 modal**（宽 720px），保留全文/转录展示；URL 可用 query `?source=[id]` 深链 |
| `/search` | 全局搜索 modal | **合并**：页面能力（ask / search 双 tab，`search/page.tsx:35-47`）迁入 ⌘K modal 的「深度模式」；旧 URL 301 到 `?search=...` 触发 modal 打开 |
| `/podcasts` | 全部播客 drawer | **改为 drawer**（右侧滑入，与 Studio 列同侧），列表能力保留；笔记本内 Studio 列播客卡片为子集视图 |
| `/transformations` | 设置 drawer 内的二级页 | **迁移**：作为「设置 → 转换」子页，同时保留 `+更多能力` 菜单里的快捷入口（Studio 列） |
| `/settings` | 设置 modal/drawer | **改为 drawer**（左 720px），分节：通用 / 外观 / 语言 / 关于 |
| `/settings/api-keys` | 设置 drawer 二级页 | **迁移**：「设置 → 模型与 API Keys」 |
| `/advanced` | 设置 drawer 二级页 | **迁移**：「设置 → 高级」 |
| `/login` | 不变 | **保留**，独立 `(auth)` 布局 |

### 4.2 保留 vs 合并 vs 浮层化的判断标准

- **保留页面**：高频 + 需要完整上下文（笔记本工作台、网格页）。
- **改 drawer/modal**：「以当前笔记本为上下文的查看/管理动作」（来源库、播客库、搜索、设置）——用户看完即回，drawer 不打断工作区状态（聊天滚动位置、输入草稿不丢失）。
- **删除入口**：侧边栏「采集/处理/创作/管理」四组分组标题随侧边栏整体移除；「+ 创建」下拉（`AppSidebar.tsx:172-240`）拆分——「新建笔记本」进 tabs 行、「添加来源」进 Sources 列底部、「生成播客」进 Studio 列，创建入口贴着内容走。

### 4.3 布局组件调整（预告，详见对应文档）

- `frontend/src/app/(dashboard)/layout.tsx`：新增 `<TopBar />` + `<NotebookTabs />` + `<GlobalPlayer />`，挂载在 `{children}` 外层；现有 `ModalProvider / CommandPalette / CreateDialogsProvider`（`layout.tsx:55-61`）保留。
- `AppSidebar` 组件退役；其中可复用逻辑（平台检测、`logout`、create dialogs 分发）迁入 `TopBar` / hooks。
- `(dashboard)/page.tsx:4` 的重定向目标按 §4.1 调整。

---

## 5. 全局搜索交互流程

### 5.1 触发

- 点击顶栏搜索框（只读触发器，§2.3）
- 快捷键 `⌘K`（macOS）/ `Ctrl+K`（Windows/Linux）——沿用现有 `CommandPalette` 快捷键，新 modal 直接**替换** CommandPalette（其导航/创建/主题命令作为搜索结果的一部分保留分组，见下）
- 任意页面可触发（登录态内），登录页除外

### 5.2 Modal 结构（ASCII）

```
┌──────────────────────────────────────────────────────┐
│ 🔍 搜索笔记、来源、播客…                        esc ✕ │  ← input, h-12, text-base
├──────────────────────────────────────────────────────┤
│ 范围： (●) 当前笔记本   ( ) 全部笔记本                │  ← 分段开关（默认=当前笔记本）
├──────────────────────────────────────────────────────┤
│ 最近访问                                              │
│  📄 Attention Is All You Need        来源 · 3天前     │
│  📝 注意力机制小结                    笔记 · 昨天     │
├──────────────────────────────────────────────────────┤
│ 快速操作                                              │
│  ➕ 新建笔记本      ➕ 添加来源      🎙 生成播客      │
└──────────────────────────────────────────────────────┘
   宽 640px · 距顶 15vh · 圆角 16px · 阴影 xl
```

### 5.3 状态机

1. **空态（未输入）**：显示「最近访问」（来源/笔记/播客混合，最近 5 条）+「快速操作」（原 CommandPalette 的创建命令）。
2. **输入态（debounce 300ms）**：调用现有搜索 API（复用 `useSearch`，`search/page.tsx:18`），结果分组渲染：
   - 笔记（标题 + 命中片段高亮 + 所属笔记本）
   - 来源（标题 + 类型图标 + 所属笔记本）
   - 播客（集名 + 时长）
   - 命令（「新建笔记本」等，关键词匹配，复用 `CommandPalette.tsx:35-50` 的 keywords 机制）
   - 每组最多 5 条，组尾「查看全部 N 条 →」切换 modal 内列表视图。
3. **无结果**：空插画 + 「换个关键词试试」+ 快捷入口「用 AI 提问 →」（跳转 `?mode=ask&q=...`，即原 `/search` ask 模式，落在笔记本 Chat 列）。
4. **深度模式**：输入框左侧可切「搜索 / 提问」tab——「提问」模式承接原 `/search` 页 ask 能力（流式回答，`StreamingResponse` 组件可复用），在 modal 内展开为宽 800px 面板。

### 5.4 结果跳转

| 结果类型 | Enter 行为 | ⌘+Enter |
|---|---|---|
| 笔记 | 跳转到所属笔记本，Studio 列定位该笔记 | 新标签打开 |
| 来源 | 跳转到所属笔记本，打开来源详情 modal | 新标签打开 |
| 播客 | 跳转到所属笔记本，Studio 列定位并开始播放 | — |
| 命令 | 直接执行（如打开新建 dialog） | — |

- 键盘：`↑↓` 选择，`Enter` 确认，`Tab` 在分组间跳，`Esc` 关闭。
- 跳转前若目标属于非当前笔记本：先切换 active notebook（同步 tabs 选中态），再执行定位——保证「搜索无处不在，落地必在工作区」。

### 5.5 i18n key 建议（新增）

```
nav.search.placeholder        搜索笔记、来源、播客…
nav.search.scope.current      当前笔记本
nav.search.scope.all          全部笔记本
nav.search.recent             最近访问
nav.search.quickActions       快速操作
nav.search.group.notes        笔记
nav.search.group.sources      来源
nav.search.group.podcasts     播客
nav.search.group.commands     命令
nav.search.empty              换个关键词试试
nav.search.askInstead         用 AI 提问 →
nav.search.viewAll            查看全部 {{count}} 条 →
```

（现有 `navigation.*` 族 key 见 `frontend/src/lib/locales/zh-CN/index.ts:205-219`，侧边栏退役后 `collect/process/create/manage` 四个分组 key 可标记废弃；`sources/notebooks/podcasts/...` 单项 key 被头像菜单与命令面板复用，保留。）

---

## 6. 导航结构 ASCII 总图

### 6.1 页面/浮层地图

```
Sunrise Note
├── /login                          （独立 auth 布局，不变）
│
└── (dashboard)  顶栏 + 笔记本 Tabs + 全局播放器（常驻框架）
    ├── /notebooks                  全部笔记本网格页（Logo / 面包屑父级进入）
    │     └─ 空状态：「创建你的第一个笔记本」
    │
    ├── /notebooks/[id]  ★ 主工作台（三栏）
    │     ├── Sources 列 ── 添加来源 dialog · 来源详情 modal(?source=)
    │     ├── Chat 列    ── 对话 / 追问
    │     └── Studio 列  ── 生成播客 · 笔记 · 更多能力(转换)
    │
    └── 全局浮层（不改变 URL 层级）
          ├── ⌘K 全局搜索 modal（搜索 + 提问 + 命令）
          ├── 全部来源 drawer   （原 /sources）
          ├── 全部播客 drawer   （原 /podcasts）
          └── 设置 drawer       （通用/外观/语言 · 模型与API Keys · 转换 · 高级）
```

### 6.2 顶栏双层导航（复刻参考图）

```
┌────────────────────────────────────────────────────────────────────────────────┐
│ ▓ Sunrise Note   笔记本 / 人工智能研究 ▾    🔍 搜索笔记、来源、播客…  ⌘K   ●●●●●● ⤴分享 (林) │
├────────────────────────────────────────────────────────────────────────────────┤
│ [🤖 人工智能研究 5]  🧠 产品心理学 8  📚 读书笔记 21  ⋯              + 新建笔记本 │
├──────────────┬─────────────────────────────────────────┬───────────────────────┤
│ 资料 Sources │              笔记对话                    │     产出 Studio        │
│              │                                         │                        │
│  （文档 03） │              （文档 04）                │      （文档 05）       │
└──────────────┴─────────────────────────────────────────┴───────────────────────┘
```

---

## 7. 迁移兼容性清单（实施时注意）

1. **URL 兼容**：旧书签 `/sources`、`/podcasts`、`/search` 做 301 重定向到对应 drawer/modal 触发 query，不直接 404。
2. **CommandPalette 合并**：`CommandPalette.tsx` 的命令项并入新搜索 modal 的「命令」分组，避免两套 ⌘K 并存；过渡期可先用新 modal 代理旧组件。
3. **auth 流程不变**：`layout.tsx:25-38` 的登录守卫与 `redirectAfterLogin` 逻辑原样保留。
4. **i18n**：新增 key 需同步 `frontend/src/lib/locales/` 下全部 14 个语言文件（先以 zh-CN / en-US 为准，其余 fallback 英文）。
5. **响应式**：< 1024px 时三栏折叠为单栏（tabs 顶部增加 Sources/Chat/Studio 切换），顶栏搜索框退化为图标按钮，色点组进头像菜单——详见响应式文档。
