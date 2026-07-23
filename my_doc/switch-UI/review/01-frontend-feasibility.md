# 评审 01 · 前端可行性与改造成本

> 评审对象：`my_doc/switch-UI/redesign-plan.md`（v1.0）
> 评审视角：前端可行性与改造成本
> 评审方式：对改造点涉及的 30+ 处代码声明逐条亲自读码核实（非照抄方案），行号以当前 `frontend/` 工作区为准
> 评审日期：2026-07-22

---

## 一、总体结论

**有条件可行。** 方案的技术路线（token 换肤 + 外壳重构 + 三栏改造 + 全局播放器）与代码现状吻合度高，抽核的 30 余处路径/行号/组件职责声明**绝大部分属实**，未发现不可解的技术死结；但存在 1 处会使 G4 目标直接失败的架构性笔误（PlayerBar 挂载点）、1 处机制性误判（Tailwind v4 暗色策略）、1 处与事实不符的换肤成本声明（「组件类名零改动」），且工作量整体低估约 25–35%（本人估计 22–30 人日 vs 方案 16–22 人日）。修正 P1 问题并按 §五 调整估算后可执行。

---

## 二、逐项核查表（方案声明 vs 代码事实）

### 2.1 工作台主战场（§3.1）

| # | 方案声明 | 核实结果 | 偏差 |
|---|---------|---------|------|
| 1 | `notebooks/[id]/page.tsx` 桌面三栏 `:215-263` | 属实，`:215-263` 正是桌面三栏 `hidden lg:flex` 块 | 无 |
| 2 | 移动端 tabs `:152-212`、`mobileActiveTab` useState 在 `:60` | 属实（`:60` useState，`:156-212` Tabs 渲染），现状 tab 序为 资料/笔记/对话、默认 `chat` | 无 |
| 3 | `contextSelections` 在 `:63-75` | 属实（`:63-66` 本体 + `:71`/`:74` 两个 default） | 无 |
| 4 | 去负边距 hack `page.tsx:255` | 属实，`:255` 确为 `lg:pr-6 lg:-mr-6` | 无 |
| 5 | `ChatPanel.tsx:54` 双用途分支 `contextType` | 属实，`:54` 恰为 `contextType?: 'source' \| 'notebook'`；`/sources/[id]` 未传该 prop（默认 `'source'`），`ChatColumn.tsx:97` 传 `"notebook"`。**分支改造可行** | 无 |
| 6 | `SourceCard.tsx:48-52` 现状三种类型图标 | 属实，`SOURCE_TYPE_ICONS = {link, upload, text}` 恰在 `:48-52` | 无 |
| 7 | `SourceCard.tsx:389-404` 有 `processing_info.progress` 轮询进度可复用 | 属实（`:388-404` 渲染进度条，数据来自 `useSourceStatus` 轮询）。**注意**：该进度条用的是字面类 `bg-blue-600`/`bg-gray-200`（`:399`），不随 token 换肤 | 微小：方案未提字面色类 |
| 8 | `ContextToggle.tsx:49-51` 三态循环 | 属实，`:49-51` `availableModes` 二/三态，`:57-59` 循环。组件已 i18n 化，无硬编码债 | 无 |
| 9 | `ContextIndicator.tsx:41,49` 硬编码英文 | 属实但**不止**：`:41`、`:49`、`:61`、`:75`、`:94`、`:104`、`:110` 全组件硬编码英文。反正要删，影响小 | 方案列举不全 |
| 10 | `CollapsibleColumn.tsx:42,54,83,89` 硬编码英文 | 属实，四处全中。另：折叠态 48px 竖条（`w-12`，`:35`）已存在；`createCollapseButton` 固定 `ChevronLeft`（`:85`）、折叠态无徽章槽位，右栏镜像与计数徽章确需改组件 | 无 |
| 11 | `ChatColumn.tsx:36-66` contextStats、`:25` 重复 `useNotes` | 属实。`:25` 与 `page.tsx:51` 重复调用 `useNotes(notebookId)`（TanStack Query 会去重，但确为重复调用点） | 无 |
| 12 | token 数来自 `useNotebookChat.ts:163-172` 的 `buildContext`；R3 性能风险 `:291-300` | 属实。`:163-172` 调 `chatApi.buildContext` 拿 token_count；`:291-300` 的 `useEffect` 依赖 `buildContext`，而 `buildContext` 依赖 `contextSelections`——**每次拨动开关都会全量重建上下文 POST**。R3 防抖判断成立 | 无 |
| 13 | `notebook-columns-store` persist 名 `notebook-columns-storage`，`notesCollapsed`→`studioCollapsed` + version 2 migrate | 属实。现状 store 无 `version` 字段（默认 0），zustand `version: 2` + `migrate()` 路径标准可行 | 无 |

### 2.2 全局外壳与 token（§2、§3.1a）

| # | 方案声明 | 核实结果 | 偏差 |
|---|---------|---------|------|
| 14 | `AppShell.tsx:12` 现状为 `flex h-screen overflow-hidden` + AppSidebar | 属实，`:12-13` | 无 |
| 15 | `AppSidebar.tsx:303-317` kbd 角标平台检测、`:319-376` 头像菜单素材 | 基本属实：`isMac` 定义在 `:88`（`useState(true)` + effect 检测），kbd 在 `:309-311`；`:319-376` 是主题/语言/登出区块，确为迁移素材 | 引用区间略偏，实质正确 |
| 16 | `globals.css:45` radius 0.65rem、`:44-77` :root、`:79-111` .dark、`:52` --primary | 全部属实，行号全中 | 无 |
| 17 | 沿用 `.dark` class 策略（`tailwind.config.ts:10`） | **部分失真**。`tailwind.config.ts:10` 确有 `darkMode: "class"`，但本项目是 **Tailwind v4**（`package.json` `tailwindcss: ^4`、`@tailwindcss/postcss: ^4`），`globals.css` 中**没有 `@config` 引用该配置文件、也没有 `@custom-variant dark`**（全 src 搜索为空）。v4 不自动加载 JS 配置，即 `dark:` 工具类当前实际跟随 `prefers-color-scheme` 媒体查询，而 `ThemeProvider`/`theme-script` 切的是 `.dark` class——二者现存不一致（如 `EpisodeCard` 的 3 处 `dark:`、`ChatPanel` 的 `dark:prose-invert` 不响应手动切换）。CSS 变量换肤本身不受影响 | **机制声明有误，B0 需补 `@custom-variant dark`** |
| 18 | 「组件类名零改动换肤」 | **不成立**。`grep` 显示 **27 个 .tsx 文件**含字面调色板类（`blue-`/`amber-`/`red-`/`emerald-`），如 `SourceCard.tsx:57-59` 状态色、`EpisodeCard.tsx:427-429` 错误框、`podcasts/page.tsx:39` 琥珀警告。这些不随 token 变化，视觉统一必须逐处改类名 | **成本声明与事实不符** |
| 19 | 字体栈扩展在 `globals.css:7-8`，不引入 webfont | 偏差。`:7` 是 `--font-sans: var(--font-geist-sans)`，但 **Geist 变量全项目从未定义**；实际字体由 `src/app/layout.tsx:2,13,31` 的 **Inter（next/font/google，仅 latin 子集）** webfont 提供。「不引入 webfont」与现状矛盾（现状已在用 webfont），且中文本就靠系统回退。正确的改点是 layout.tsx 的 Inter + font-sans 变量链 | **落点引用错误，需裁定 Inter 去留** |
| 20 | `AppSidebar`/`sidebar-store` 可废弃 | 属实，`lib/stores/sidebar-store.ts` 存在且仅服务侧边栏。**但方案遗漏**：`globals.css:146-166` 的 `.app-sidebar`/`.sidebar-menu-item` 专属 CSS、`:9-16` 与 `:69-76/:103-110` 的 `--sidebar-*` token 及 `@theme inline` 对应映射也应一并清理 | 清理清单不全 |
| 21 | `CommandPalette` 暴露 open 供顶栏调用 | 属实为必要改造：现状 `open` 是内部 `useState`（`CommandPalette.tsx:65`），仅 `:88` 键盘事件触发，无外部 API；组件挂载于 `(dashboard)/layout.tsx:59`，与 TopNav 不同层，需 store/ref 桥接 | 无 |

### 2.3 播客与播放器（§3.1d/e、§3.6）

| # | 方案声明 | 核实结果 | 偏差 |
|---|---------|---------|------|
| 22 | `EpisodeCard.tsx:150-205` 鉴权音频加载可抽取、`:421` 原生 `<audio>` | 全部属实：`:150-205` Bearer fetch → blob URL（含 `:200-204` revoke 清理），`:421` 恰为 `<audio controls>`。抽取 `usePodcastAudio` 可行 | 无 |
| 23 | `types/podcasts.ts:1-9` job_status 粗粒度、`:52-65` 无 notebook_id、`:72` 请求已支持 notebook_id | 全部属实，行号全中。§6.1/§6.2 降级方案成立 | 无 |
| 24 | `api/routers/commands.py:27-34` 有 `progress: Dict` 字段 | 属实（`:34` `progress: Optional[Dict[str, Any]]`），前端预留 stages 升级的降级设计合理 | 无 |
| 25 | `GeneratePodcastDialog.tsx` 983 行（R11） | 属实，`wc -l` = 983 | 无 |
| 26 | `podcasts/page.tsx:38-46` 未配置警告 | 属实，恰为 `:38-46` Alert | 无 |

### 2.4 其余页面（§3.2–§3.10）

| # | 方案声明 | 核实结果 | 偏差 |
|---|---------|---------|------|
| 27 | `app/page.tsx:4` 与 `(dashboard)/page.tsx:4` 无条件 `redirect('/notebooks')` | 属实，两文件 `:4` 均为 `redirect('/notebooks')`。**但二者是 server component**，智能落地需读 localStorage + 校验 `GET /notebooks/{id}`，必须改为 client component（`useEffect` + `router.replace`），会产生 loading 态/闪屏问题，方案未展开 | 实现路径缺失 |
| 28 | `sources/[id]/page.tsx:28-77` 无 AppShell 全屏页、`lg:grid-cols-[2fr_1fr]` | 属实（`:28` 裸 `div`，`:43` 栅格）。纳入新外壳可行 | 无 |
| 29 | `navigation-store.ts:63,67` 硬编码 "Back to Sources" | 属实，行号全中。**但注意**：该 store 用 sessionStorage 持久化（`:70+`），`returnTo.label` 存的是**字符串字面量**——仅改读取处文案无法翻译已存标签，需改为存 key 或迁移存储结构，方案只说「i18n 化」偏轻 | 复杂度低估 |
| 30 | `advanced/page.tsx:22-23` 两张卡片 | 属实（`SystemInfo`/`RebuildEmbeddings` 相邻两行）。301/迁入可行 | 无 |
| 31 | `search/page.tsx` 双 tab `:35-47`、URL 自动触发 `:117-131`、结果仅 sources/notes | 属实（`:35-47` tab state，`:117-131` auto-trigger effect，`handleSearch` 只传 `search_sources/search_notes`） | 无 |
| 32 | `settings/api-keys/page.tsx` 1448 行 | 属实，`wc -l` = 1448。「先拆子组件再换壳」方向正确 | 无 |
| 33 | `transformations/page.tsx` 双 tab `:45-75` | 属实（`:45-75` Tabs 块） | 无 |
| 34 | `LoginForm.tsx:49` 固定跳 `/notebooks`、`:150-159` 密码框、`:176-181` 版本信息 | 属实（`:48-49` 跳转、`:151-159` Input、`:175-180` configInfo） | 无 |
| 35 | i18n：14 个语言目录、en-US 回退（`i18n.ts:11`）、`locales/index.test.ts` 兜底 | 全部属实：14 目录逐一核对；`i18n.ts:11` `fallbackLng: 'en-US'`；`index.test.ts` 存在 | 无 |
| 36 | shadcn `<Switch>` 需补齐（B0） | 属实：`components/ui/` 无 `switch.tsx`，`package.json` 无 `@radix-ui/react-switch` 依赖 | 无（方案已正确识别） |
| 37 | 测试债：`AppSidebar.test.tsx`、`ChatColumn.test.tsx`、`ConfirmDialog.test.tsx`、`use-translation.test.ts`、`locales/index.test.ts` | 五个测试文件全部存在，方案对测试现状的描述属实 | 无 |

**核查小结**：37 项声明中 32 项属实或基本属实，3 项有实质偏差（#17 暗色机制、#18 零改动换肤、#19 字体落点），2 项实现路径展开不足（#27 智能落地、#29 navigation-store）。方案的代码审计（draft/01）质量整体可信。

---

## 三、关键可行性评估

### 3.1 四个被点名的技术难点

1. **ChatPanel 双场景分支** — **可行，无死结**。`contextType` prop 已存在且默认 `'source'`，两个调用点（`ChatColumn.tsx:97`、`sources/[id]/page.tsx:55-73`）职责清晰。新增 UI 全部包在 `contextType==='notebook'` 条件内即可，R1 的回归要求合理。真正的难点不在分支本身，而在引用角标要改 `source-references.tsx` → `convertReferencesToCompactMarkdown` → ReactMarkdown 自定义 link 组件这条渲染管线（现状是把引用转成 markdown 链接再渲染，`:339-342`），改上标 ①②③ 需要动转换层而不只是加组件——方案把这项工作藏在「新增 `renderCitationBadges()`」一句里，是 B2 最容易超时的点。
2. **PlayerBar 全局音频单例** — **方案写法会使 G4 失败（本评审唯一接近 P0 的发现）**。§3.1(a)1 写「`AppShell` 重构为纵向 flex 骨架：TopNav + TabsBar + main + **PlayerBar 挂载点**」。但 `AppShell` 是**每个页面各自引入**的组件（如 `page.tsx:146`、`sources/[id]` 改造后亦然），Next.js App Router 下页面切换会卸载旧页面整棵树——挂在 AppShell 里的 `<audio>` 元素每次路由跳转都被销毁，「跨路由存活」（G4）必然失败。**正确做法是挂到 `(dashboard)/layout.tsx`**（该 layout 跨页面存活，现已是 ModalProvider/CommandPalette 的挂载层，`:56-60`），AppShell 只留 `padding-bottom: var(--player-h)` 的占位。修复成本极低，但方案文字会误导实施者返工，必须在 B1 前裁定。
3. **CollapsibleColumn 扩展** — **可行，小改**。现状折叠条无 chevron 方向参数、无徽章位（见核查 #10），加 `side?: 'left'|'right'` 与 `badgeCount?: number` 两个 prop 即可，不算风险。
4. **persist 迁移** — **可行**。现 store 无 version（核查 #13），`version: 2 + migrate()` 是 zustand 标准路径；`mobileActiveTab` 从 `page.tsx:60` 上收也无障碍。建议迁移时顺手把 `ContextMode`/`ContextSelections` 类型从 page 文件 re-export 的兼容包袱（`page.tsx:32-33`，类型定义本已在 `lib/types/notebook-context.ts`）一并收编，方案未提。

### 3.2 组件拆分（新增 19 / 改造 ~35 / 废弃 6）

数量与代码现状匹配，无过度设计。具体判断：

- **合理**：TopNav/NotebookTabsBar/StudioPanel/PlayerBar/AudioWaveform 均为新职责，独立成件正确；`usePodcastAudio` 从 `EpisodeCard:150-205` 抽取是两处复用的必要重构，不是为抽象而抽象；`notebook-context-store` 有 ContextMeter、对话 pill、ChatPanel 三个真实消费方，上收合理。
- **可更省**：
  - `PodcastInlineCard` 与 `PodcastProgressCard` 的 inline 形态职责重叠——§4.1 已说 PodcastProgressCard 有 full/inline 两形态，则聊天流内嵌卡直接用其 inline 形态即可，**可砍掉 PodcastInlineCard，省 1 个组件**。
  - `StudioEpisodeCard` 与行式改造后的 `EpisodesTab` 列表项应强制共用同一行式组件（方案在 §3.6 已暗示复用，建议写明，避免造两份波形行）。
  - `ContextToggle` 改造不必原地重写：保留三态组件给「⋯」菜单用，另写 15 行的 `ContextSwitch` 更省、回归面更小。
- **废弃 6 项均可执行**，前置条件写法（先迁移入口再删文件）正确；唯清理清单遗漏 sidebar 专属 CSS/token（核查 #20）。

### 3.3 工作量评估（方案 16–22 人日 vs 本人估计）

| 批次 | 方案估 | 本人估 | 判断 | 依据 |
|---|---|---|---|---|
| B0 地基 | 1–2 | **2** | 合理 | token 替换 + Switch 补齐（确缺依赖）+ z-index；但需加 `@custom-variant dark` 修复与字体链裁定（核查 #17/#19），仍装得下 |
| B1 外壳 | 2–3 | **3–4** | 偏乐观 | TopNav 要迁移 AppSidebar（381 行）的头像菜单/创建入口；CommandPalette 跨层 open 桥接（核查 #21）；智能落地需把两个 server redirect 页改 client + 校验 + loading 态（核查 #27），都是方案一句话带过的事 |
| B2 工作台三栏 | 4–5 | **6–8** | 明显偏乐观 | 本评审最重的一批：引用角标动 markdown 渲染管线（§3.1.1）；三态→Switch 的「记忆上次模式」逻辑；`buildContext` 防抖 + promise 缓存（`:291-300` 现状每次全量 POST）；StudioPanel 吞并 NotesColumn（245 行）+ columns-store 迁移 + 移动端 tabs 改造 |
| B3 播客播放器 | 3–4 | **4–5** | 略偏乐观 | Web Audio 解码提 peaks + 缓存 + seek 降级是真细活；若按 §3.2 修正挂载点到 layout.tsx 则不加价；`usePodcastAudio` 抽取本身便宜 |
| B4 其余页面 | 4–5 | **6–7** | 偏乐观 | 9 个页面，其中 api-keys 1448 行「只换壳」实际要先拆子组件（R11 已认）；search 三组渲染 + 播客前端过滤；EpisodesTab 行式重写；27 个文件的字面色类清理（核查 #18）最可能落在这批 |
| B5 打磨 | 2–3 | **3–4** | 偏乐观 | 12 个非中英 locale 的机器翻译 + 校对量未估 key 数；走查矩阵实为 2 主题 × 2 语言 × 4 宽度 × 10 页；`prefers-reduced-motion`、对比度、键盘回归都在这批 |
| **合计** | **16–22** | **24–30** | **方案低估约 25–35%** | 若 B4 由第二人并行，日历约 4 周更现实（方案称 3 周） |

### 3.4 方案遗漏的前端工作

1. **新代码的测试为零安排**：§7.1 只列了 5 个既有测试的更新/替换，对 player-store、`usePodcastAudio`、`usePodcastProgress`、notebook-context-store、ContextMeter、StudioPanel、TopNav/TabsBar 这些**全新**状态/组件没有任何新测试计划——与项目既有测试习惯（stores/hooks 有 `use-modal-manager.test.ts` 等先例）不符。
2. **`ChatColumn.test.tsx` 需重写而非「更新」**：contextStats 上收 store 后，现有 mock `useNotebookChat` + 直传 props 的测法整体失效，方案措辞低估。
3. **暗色机制修复**（核查 #17）：不加 `@custom-variant dark`，「暗色同步交付」的走查会在 `dark:` 工具类上翻车。
4. **字面色类清理 27 文件**（核查 #18）：无批次认领。
5. **死代码清理清单不全**：sidebar 专属 CSS（`globals.css:146-166`）、`--sidebar-*` token 三组、`@theme inline` 的 sidebar 映射、Inter webfont 去留、page 文件的类型 re-export 包袱（核查 #20/#19/§3.1.4）。
6. **i18n 实陆**：流程写得完整（先行双语 + 机翻 + 门禁测试，均与现状吻合），但 12 个 locale 的翻译/校对人日未进任何批次估算；中英混排标题「资料 Sources」按 D10 整 key 处理与现状 `navigation.sources` 等拆 key 习惯不同，需确认 locales index.test.ts 的 key 集合比较逻辑不受影响。
7. **类型与 lint**：`processing_info` 为 `Record<string, unknown>`，row 变体取值需类型收窄；`npm run lint`（`eslint src/`）在 1448 行文件拆分时易冒新 warning，B4 应留缓冲。
8. **移动端适配**：768–1023 双 Sheet 抽屉与 <768 三 tab 是**新构建**而非「复核」，方案文字有（§2.2）但工作量藏在 B2/B4 未单列；PlayerBar 移动端 mini 条（R6）同理。

---

## 四、发现的问题（分级）

### P0 阻塞

- **无不可解死结**。唯一方案级错误（PlayerBar 挂载点）修复成本极低，故降级为 P1 首位，但**必须在 B1 动工前裁定**，否则 B3 返工。

### P1 重要

1. **PlayerBar 挂载点错误（G4 必失败）**：§3.1(a)1 将 PlayerBar 挂进 AppShell，而 AppShell 随每个页面卸载（`page.tsx:146` 等），音频元素跨路由必被销毁。应挂 `(dashboard)/layout.tsx`（现已是全局 Provider 层），AppShell 仅留底部占位。证据见 §3.1.2。
2. **暗色机制声明失真**：Tailwind v4 下 `tailwind.config.ts:10` 的 `darkMode:"class"` 未被加载（无 `@config`）、globals.css 无 `@custom-variant dark`，`dark:` 工具类现随媒体查询而非手动切换。B0 必须补 `@custom-variant dark (&:where(.dark, .dark *));`，否则暗色走查失败。证据见核查 #17。
3. **「组件类名零改动换肤」不成立**：27 个 tsx 文件含字面调色板类（`SourceCard.tsx:57-59`、`EpisodeCard.tsx:427-429`、`podcasts/page.tsx:39` 等），视觉统一需逐处替换，方案未在任何批次认领。证据见核查 #18。
4. **工作量低估 25–35%**：B2/B4/B5 三批偏乐观（逐项见 §3.3），总盘应按 24–30 人日排期；「3 周日历」需两人并行且 B4 顺利才成立。
5. **智能落地实现路径缺失**：两个 `redirect('/notebooks')` 页是 server component（`app/page.tsx:4`、`(dashboard)/page.tsx:4`），读 localStorage + 404 校验必须改 client component，引入 loading 态与首屏闪烁处理，方案仅一句话。证据见核查 #27。

### P2 建议

6. `navigation-store` 的 returnTo 标签以字面量持久化在 sessionStorage，i18n 化需改存储结构（存 key）而非替换两处文案（核查 #29）。
7. 字体声明落点错误：实际字体是 `layout.tsx` 的 Inter webfont（latin-only），`globals.css:7` 引用的 `--font-geist-sans` 从未定义；「不引入 webfont」需先裁定 Inter 去留（核查 #19）。
8. 死代码清理清单补：sidebar 专属 CSS 与 `--sidebar-*` token、`@theme inline` sidebar 映射、page 文件类型 re-export（`page.tsx:32-33`）。
9. 新组件/store/hook 全无新测试安排；`ChatColumn.test.tsx` 应按重写计（§3.4.1/2）。
10. `PodcastInlineCard` 可与 `PodcastProgressCard` inline 形态合并，省 1 组件；`ContextSwitch` 新写优于原地重写 `ContextToggle`（§3.2）。
11. `ContextIndicator` 硬编码英文实际 7 处（`:41,49,61,75,94,104,110`），方案只列 2 处；反正删除，仅作记录（核查 #9）。
12. 12 个机翻 locale 的翻译/校对工作量应显式入 B5 并估 key 数；「资料 Sources」混排整 key 与现有拆 key 习惯冲突，需先验证 `locales/index.test.ts` 的比较逻辑（§3.4.6）。

---

## 五、修改建议（按批次落位）

1. **B1 前裁定两处架构**：PlayerBar 改挂 `(dashboard)/layout.tsx`（改 §3.1(a)1 与 §4.1 player-store 行）；CommandPalette open 用一个小 ui-store 桥接而非 ref 穿透。
2. **B0 加三项**：`@custom-variant dark` 修复；Inter 去留与 `--font-sans` 链裁定；字面色类清理单列任务卡（27 文件，建议 B0 出规则、B2/B4 顺手执行、B5 扫尾）。
3. **B2 拆出引用管线子任务**：`renderCitationBadges()` 明确改动 `convertReferencesToCompactMarkdown` 转换层 + ReactMarkdown components 映射，单独估 1–1.5 人日；`ContextSwitch` 新写、`PodcastInlineCard` 砍掉。
4. **智能落地写明 client 化方案**：两 redirect 页改 `'use client'` + `useEffect` 校验 + 全屏 loading，R16 补「首屏闪烁」条目。
5. **navigation-store 改存 label key**：随 i18n 化一并做存储结构小迁移（sessionStorage 无需版本号，旧值自然过期）。
6. **估算修正**：总盘 24–30 人日；若维持 16–22 需砍范围（建议候选：搜索页播客分组、AudioWaveform 降级为纯进度条先行、设置页锚点导航简化）。
7. **测试计划补齐**：新 store/hook 各配一个 vitest 文件（player-store、notebook-context-store、usePodcastProgress 优先级最高），`ChatColumn.test.tsx` 按重写排期。

---

## 附：本次抽核的文件清单（全部亲读源码核实）

`app/(dashboard)/notebooks/[id]/page.tsx`、`components/source/ChatPanel.tsx`、`components/sources/SourceCard.tsx`、`components/common/ContextToggle.tsx`、`components/common/ContextIndicator.tsx`、`components/notebooks/CollapsibleColumn.tsx`、`components/podcasts/EpisodeCard.tsx`、`app/globals.css`、`tailwind.config.ts`、`lib/stores/notebook-columns-store.ts`、`lib/stores/navigation-store.ts`、`lib/stores/theme-store.ts`、`lib/types/podcasts.ts`、`lib/types/api.ts`、`lib/i18n.ts`、`lib/locales/`（14 目录）、`lib/hooks/useNotebookChat.ts`、`lib/hooks/use-media-query.ts`、`lib/hooks/use-create-dialogs.tsx`、`lib/utils/source-references.tsx`、`components/layout/AppShell.tsx`、`components/layout/AppSidebar.tsx`、`components/common/CommandPalette.tsx`、`app/layout.tsx`、`app/page.tsx`、`app/(dashboard)/page.tsx`、`app/(dashboard)/layout.tsx`、`app/(dashboard)/notebooks/components/ChatColumn.tsx`、`SourcesColumn.tsx`、`NotesColumn.tsx`、`app/(dashboard)/sources/[id]/page.tsx`、`sources/page.tsx`、`search/page.tsx`、`podcasts/page.tsx`、`transformations/page.tsx`、`advanced/page.tsx`、`settings/page.tsx`、`settings/api-keys/page.tsx`（行数）、`components/podcasts/GeneratePodcastDialog.tsx`（行数）、`components/auth/LoginForm.tsx`、`api/routers/commands.py`、`frontend/package.json`。
