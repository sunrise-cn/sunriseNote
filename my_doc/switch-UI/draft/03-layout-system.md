# 03 · 布局系统（Layout System）

> 重设计草稿 · 布局篇
> 参考图：`my_doc/switch-UI/14-hybrid-3col-indigo.png`（2880×1800，2x 渲染，对应逻辑分辨率 1440×900）
> 适用范围：新「混合三栏」框架 —— 顶部导航 + 笔记本 tabs + 三栏工作区 + 底部全局播放器。

---

## 0. 现状对照（代码基线）

| 现状 | 位置 | 说明 |
|---|---|---|
| 左侧 AppSidebar 导航，`w-64` / 折叠 `w-16` | `frontend/src/components/layout/AppSidebar.tsx:112` | 新设计将其移除，改为顶部导航栏 |
| `AppShell` 用 `flex h-screen overflow-hidden` 包裹侧栏 + 主区 | `frontend/src/components/layout/AppShell.tsx:12` | 新 Shell 改为纵向 flex 结构（见 §1） |
| 桌面三栏：`basis-1/3` + `basis-1/3` + `flex-1`，`gap-6`，页边距 `p-6` | `frontend/src/app/(dashboard)/notebooks/[id]/page.tsx:215-263` | 新设计改为「固定像素侧栏 + 弹性中栏」 |
| 折叠态窄条 `w-12`（48px），竖排文字 + Tooltip | `frontend/src/components/notebooks/CollapsibleColumn.tsx:33-41` | 沿用，右栏（Studio）补齐同款 |
| 折叠状态持久化：Zustand `persist`，key `notebook-columns-storage` | `frontend/src/lib/stores/notebook-columns-store.ts:24` | 扩展 `studioCollapsed` 字段（见 §4） |
| 桌面判定 `(min-width: 1024px)`（Tailwind `lg`） | `frontend/src/lib/hooks/use-media-query.ts:31` | 断点方案升级（见 §5） |
| 移动端单栏 Tabs（资料/笔记/对话） | `frontend/src/app/(dashboard)/notebooks/[id]/page.tsx:156-211` | 沿用交互模式，tab 改为 资料/对话/产出 |

---

## 1. 整体网格（垂直结构）

新框架把全局 chrome 从「左侧边栏」改为「顶部两行 + 底部一条」，工作区夹在中间。页面本身不再整页滚动 —— 滚动只发生在各栏内部（与现状 `h-screen overflow-hidden` 一致）。

建议用 CSS 变量统一管理高度，播放器显隐时一处改动全局生效：

```css
:root {
  --topbar-h: 56px;        /* h-14：logo + 面包屑 + 全局搜索 + 分享/头像 */
  --notebook-tabs-h: 44px; /* h-11：笔记本 tabs 行 */
  --player-h: 64px;        /* h-16：底部全局播放器，未播放时整行不渲染 */
}
```

| 区域 | 高度 | 参考图实测* | 行为 |
|---|---|---|---|
| 顶栏 TopBar | **56px**（`h-14`） | ≈56px | `sticky top-0`，白底 `bg-background/80 backdrop-blur`，下缘 `border-b` 1px |
| 笔记本 tabs 行 | **44px**（`h-11`） | ≈44px | 与顶栏同底色，下缘 `border-b` 1px；内容溢出时横向滚动（`overflow-x-auto`，隐藏滚动条） |
| 三栏工作区 | `flex-1 min-h-0` | ≈736px | 栏内各自 `overflow-y-auto`；工作区容器 `overflow-hidden` |
| 底部播放器条 | **64px**（`h-16`） | ≈56px（渲染稿偏小，规范取 64） | 仅在有当前剧集时渲染；`fixed bottom-0 inset-x-0`，工作区同步加 `padding-bottom: 64px` 防遮挡 |

\* 实测 = 像素稿 ÷ 2（2x 渲染），四舍五入。

总 chrome 高度：常态 **100px**，播放中 **164px**。1440×900 视口下工作区净高约 736–800px，足以容纳左栏 4–5 张来源卡片 + 底部上下文用量卡。

垂直结构（`AppShell` 新骨架）：

```tsx
<div className="flex h-screen flex-col overflow-hidden">
  <TopBar />                              {/* 56px */}
  <NotebookTabsBar />                     {/* 44px，仅笔记本上下文显示 */}
  <main className="flex flex-1 min-h-0"   {/* 工作区：三栏 */}
        style={{ paddingBottom: playerOpen ? 'var(--player-h)' : 0 }}>
    {children}
  </main>
  {playerOpen && <GlobalPlayerBar />}     {/* fixed，64px */}
</div>
```

---

## 2. 三栏宽度策略

### 2.1 参考图实测（1440 逻辑宽）

| 栏 | 实测宽 | 占比 | 名义比例 |
|---|---|---|---|
| 左栏 · 资料 Sources | ≈315px | ≈22% | **23%** |
| 中栏 · 笔记对话 | ≈660px | ≈46% | **50%**（含两侧 gap 弹性吸收） |
| 右栏 · 产出 Studio | ≈372px | ≈26% | **27%** |

### 2.2 规范：固定像素侧栏 + 弹性中栏

不用百分比布局（现状 `basis-1/3` 在超宽屏会把侧栏拉到不可用宽度）。侧栏固定像素、设上下限，中栏吃剩余空间：

| 栏 | 默认宽 | 最小宽 | 最大宽 | 说明 |
|---|---|---|---|---|
| 左栏 Sources | **320px**（`w-80`） | 280px | 400px | 低于 280px 来源卡片的信息行（图标+标题+状态+toggle）会换行破版 |
| 中栏 Chat | `flex-1` | **480px**（`min-w-[480px]`） | 无上限 | 对话气泡、表格、播客进度卡的最小可读宽度；跌破则触发断点退化（§5） |
| 右栏 Studio | **360px**（`w-[360px]`） | 320px | 480px | 播客四阶段进度条 + 波形卡的最小宽度约 320px |

超宽屏（≥1920）：两侧栏到达最大宽后封顶（`max-w-[400px]` / `max-w-[480px]`），中栏继续弹性变宽；**不**给中栏设 `max-width` 居中 —— 对话是主工作区，宽屏用户理应利用空间（长表格/代码块受益）。

Tailwind 落法（工作区容器 `flex gap-6 px-6`）：

```tsx
<aside className="w-80 min-w-[280px] max-w-[400px] flex-shrink-0">…Sources…</aside>
<section className="flex-1 min-w-[480px] min-h-0">…Chat…</section>
<aside className="w-[360px] min-w-[320px] max-w-[480px] flex-shrink-0">…Studio…</aside>
```

折叠态见 §4，各断点下的覆盖值见 §5。

---

## 3. 间距与节奏

| 项 | 值 | Tailwind | 说明 |
|---|---|---|---|
| 页面左右 padding | 24px | `px-6` | 参考图实测 ≈12–16px 偏小，规范取 24 与现状 `p-6` 一致；≥1920 可升至 `px-8` |
| 工作区顶部 padding | 16px | `pt-4` | tabs 行与首屏卡片的呼吸位（现状是 `pt-6`，新框架上方多了一行 tabs，收紧到 16） |
| 栏间距 | **24px** | `gap-6` | 参考图实测 ≈24–32px，取 24，与现状 `gap-6` 一致 |
| 栏内卡片垂直间距 | 16px | `space-y-4` | 来源卡/播客卡/笔记卡统一 |
| 卡片圆角 | 12px | `rounded-xl` | 全框架统一（按钮 `rounded-lg` 8px，chips/徽章 `rounded-full`） |
| 卡片内边距 | 16px | `p-4` | 来源卡片实测紧凑，统一 16 |
| 栏头（栏标题行）高度 | 40px | `h-10` | 「资料 Sources 5 / 笔记对话 / 产出 Studio 4」行，栏内 `sticky top-0` 吸顶 + 渐变遮罩背景 |
| 顶栏水平 padding | 24px | `px-6` | 与页面 padding 对齐 |
| 顶栏内元素间距 | 16px | `gap-4` | logo / 面包屑 / 搜索框 / 操作区 |
| 全局搜索框宽度 | 480px | `w-[480px]`（<1440 时 `w-[360px]`，<1024 收起为图标按钮） | 参考图中央搜索框实测 ≈470px，高 36px（`h-9`），`rounded-full` |
| 播放器条内边距 | `px-6`，内容垂直居中 | — | 左：封面+播放钮+标题两行；中：波形；右：时间+倍速+关闭 |

---

## 4. 可折叠行为

### 4.1 折叠态规格

左右两栏均可折叠为 **48px（`w-12`）** 竖条，完全沿用现状 `CollapsibleColumn` 的形态（`frontend/src/components/notebooks/CollapsibleColumn.tsx:26-58`）：

- 竖条内容：顶部栏图标 + 竖排栏名（CJK 用 `writing-mode: vertical-rl`，拉丁文 `rotate(180deg)`，现状已实现）+ 悬停 Tooltip「展开资料 / 展开 Studio」。
- 右栏折叠条建议追加一个**进行中任务计数徽章**（如播客「语音 45%」时显示 `1`），用户折叠 Studio 时仍感知后台生成进度。徽章：`absolute top-2 right-2`，16px 圆点，indigo 底白字。
- 整根竖条即点击热区（现状如此，保留）。

### 4.2 触发方式

| 方式 | 说明 |
|---|---|
| 栏头折叠按钮 | 每栏标题行右侧 chevron 按钮（现状 `createCollapseButton`，`CollapsibleColumn.tsx:69`），左栏用 `ChevronLeft`，右栏镜像用 `ChevronRight` |
| 折叠条点击 | 点击 48px 竖条任意处展开 |
| 快捷键（新增，建议） | `[` 切换左栏，`]` 切换右栏；输入框聚焦时不触发（沿用现有快捷键守卫模式） |
| 断点联动 | 窗口拖窄进入 1024–1440 档时右栏自动折叠（见 §5），拖宽回来**不自动展开**，尊重用户显式选择 |

### 4.3 状态持久化

沿用 Zustand `persist`（`notebook-columns-store.ts`），key 不变：`notebook-columns-storage`，结构扩展：

```ts
{
  sourcesCollapsed: boolean   // 现状，保留
  notesCollapsed: boolean     // 现状字段，语义迁移为 studioCollapsed（见下）
  studioCollapsed: boolean    // 新增：右栏 Studio
  // 可选增强：sourcesWidth / studioWidth（若后续支持拖拽调宽）
}
```

迁移说明：现状 store 的 `notesCollapsed` 对应旧三栏里的 Notes 列；新框架右栏是 Studio（产出），语义不同 —— 发版时把 persist `version` 从 0 升到 1，写 `migrate()` 把 `notesCollapsed` 值带入 `studioCollapsed`，避免老用户布局突变。

折叠/展开动画：沿用现状 `transition-all duration-150`（150ms ease），宽度变化时中栏 `flex-1` 自然收放，无需 JS 计算。

### 4.4 折叠后的空间分配

- 左栏折叠：中栏左扩，布局变为 `48px + flex-1 + 360px`。
- 右栏折叠：`320px + flex-1 + 48px`。
- 双折叠：`48px + flex-1 + 48px`，中栏在 1440 视口下可达 ≈1250px，适合深度阅读/长表格场景。

---

## 5. 响应式断点方案

核心原则：**中栏（对话）是主角**，屏幕越窄越优先保住中栏可用宽度；退化顺序 = 先折右栏 → 右栏变抽屉 → 左栏变抽屉 → 单栏 tabs。

| 断点 | 视口宽 | 布局 | 具体规则 |
|---|---|---|---|
| **桌面宽屏** | ≥1440px | 完整三栏 | §2.2 规范值：320 / flex-1 / 360；侧栏可超宽封顶 |
| **桌面** | 1024–1439px | 紧凑三栏 | 左栏 280px、右栏 320px、中栏 `flex-1`；**右栏默认进入折叠态**（仅当用户从未手动操作过时，用 persist 字段是否为空判断）；若用户手动展开右栏导致中栏 <480px，允许横向挤压到 440px，再窄强制折叠右栏 |
| **平板** | 768–1023px | 单栏 + 双抽屉 | 中栏（对话）占满工作区；左栏变为**左侧 overlay 抽屉**（宽 320px，`fixed left-0 top-[100px] bottom-0`，带 backdrop）；右栏变为**右侧 overlay 抽屉**（宽 360px）；顶栏面包屑右侧与工作区栏头提供「资料」「产出」入口按钮（图标 + 计数徽章）；抽屉打开时页面不位移 |
| **手机** | <768px | 单栏 tabs | 沿用现状移动 Tabs 模式（`page.tsx:156-211`），tabs 改为「资料 / 对话 / 产出」三个，默认激活「对话」；抽屉不再使用；顶栏搜索框收起为 🔍 图标（点开为全屏搜索层）；笔记本 tabs 行横向滚动，「+ 新建笔记本」收起为 `+` 图标按钮 |

判定 hook 调整建议（`use-media-query.ts`）：

```ts
useIsDesktop()      // ≥1024：是否显示多栏框架（保持现状语义）
useIsWideDesktop()  // 新增，≥1440：三栏全展开档
useIsTablet()       // 新增，768–1023：抽屉档
```

注意 SSR：`useMediaQuery` 在 SSR 返回 `false`（`use-media-query.ts:17-24`），平板的「双抽屉」与手机的「单栏 tabs」在首屏渲染都是「非桌面」分支，与现状移动端处理一致，不会引入 hydration 抖动；桌面三栏用 CSS `hidden lg:flex` 渲染、移动分支用 `lg:hidden`，维持现状「双树并存、CSS 决定可见性」的思路，避免 JS 判定闪烁。

底部播放器条在所有断点保持 `fixed bottom-0`，手机档收缩为：封面+标题（截断单行）+ 播放/暂停 + 进度细条（2px 置顶），隐藏波形与倍速。

---

## 6. z-index 层级表

与 shadcn/ui 默认值对齐（Dialog/Overlay 默认 `z-50`），新增层尽量向空档插入，不改动组件库默认：

| z 值 | 层 | 说明 |
|---|---|---|
| 0 | 工作区内容 | 各栏卡片、消息流 |
| 10 | 栏内 sticky 栏头 | 「资料 Sources / 产出 Studio」吸顶行 + 滚动遮罩 |
| 20 | 顶栏 + 笔记本 tabs 行 | `sticky top-0`，须压住栏内 sticky（栏头吸顶不上探到 chrome 区，双保险） |
| 30 | 底部全局播放器条 | `fixed bottom-0`；低于抽屉 —— 平板档抽屉打开时允许盖住播放器（抽屉是用户当前意图） |
| 40 | 抽屉 backdrop | 半透明黑 `bg-black/40`，点击关闭抽屉 |
| 45 | 左/右抽屉面板 | 平板档资料/产出抽屉 |
| 50 | Modal / Dialog / AlertDialog | shadcn 默认，不动 |
| 55 | 全局命令面板（⌘K 搜索） | 顶栏搜索框展开的命令面板，须高于普通 Dialog（用户可能在 Dialog 之上唤起搜索） |
| 60 | Popover / Dropdown / Select / HoverCard | shadcn 默认 `z-50` 同档冲突时手动升到此值 |
| 70 | Tooltip | 永远在控件之上 |
| 80 | Toast（Sonner） | 成功/失败反馈不被任何弹层遮挡 |

规则补充：

- 新增浮层只能从本表取值，禁止散落的 `z-10/z-20/z-50` 魔法数；建议在 `tailwind.config` 或 `src/lib/z-index.ts` 集中声明常量。
- 播放器条（30）与 Modal（50）并存时，Modal 盖住播放器属预期 —— 但播放器**不暂停**，音频继续。

---

## 7. ASCII 布局示意图

### 7.1 桌面宽屏（≥1440）：完整三栏

```
┌──────────────────────────────────────────────────────────────────────────────────┐
│ ◉ Sunrise Note   笔记本 / 人工智能研究 ▾      [ 🔍 搜索笔记、来源、播客…   ⌘K ]   ●●●●●  ⇪分享  (林) │ 56px
├──────────────────────────────────────────────────────────────────────────────────┤
│ [🤖 人工智能研究 5]  🧠 产品心理学 8   📚 读书笔记 21                      ＋ 新建笔记本 │ 44px
├──────────────┬──────────────────────────────────────────────┬───────────────────┤
│ 资料 Sources 5│ 笔记对话                        ⋯上下文 4来源·12,400 tok│ 产出 Studio      4  │
│ ┌──────────┐ │  ┌───────────────────────────────┐         │ ┌───────────────┐ │
│ │📄 Attention│ │  │ AI 回答，带引用角标①②③…        │         │ │[生成播客][新建笔记]│ │
│ │已嵌入·3洞察 🔘│ │  │ ┌─表格─┐  ①来源A ②来源B      │         │ │▓▓ 45% AI研究播客│ │
│ └──────────┘ │  │  └──────┘  [复制][👍][👎]      │         │ │大纲✓脚本✓语音45%│ │
│ ┌──────────┐ │  └───────────────────────────────┘         │ └───────────────┘ │
│ │🌐 架构详解 🔘│ │  ┌─ 第3期·正在合成语音 ──────── 45% ─┐     │ ┌───────────────┐ │
│ └──────────┘ │  │ 大纲✓ 脚本✓ 语音45% 混音○          │     │ │🎵 第2期 ∿∿∿∿ 1.0x│ │
│      ⋮       │  └───────────────────────────────────┘     │ └───────────────┘ │
│ ┌──────────┐ │  [和 RNN 有什么区别?] [Multi-Head 的作用?]  │ ┌───────────────┐ │
│ │＋ 添加来源  │ │ ┌──────────────────────────[GPT-4o ▾][➤]┐│ │📝 RAG要点  AI生成│ │
│ └──────────┘ │ └────────────────────────────────────────┘│ └───────────────┘ │
│ ┌──────────┐ │                                            │        ⋮          │
│ │已开启4来源  │ │                                            │                   │
│ │▓▓▓▓▓░░ 12.4k│ │                                            │                   │
│ └──────────┘ │                                            │                   │
│   320px      │                flex-1 (≈640px)              │      360px        │
├──────────────┴──────────────────────────────────────────────┴───────────────────┤
│ ▶ 第2期：注意力机制详解   AI研究播客·小宇&晓晓   ∿∿▓▓▓∿∿∿∿∿∿   03:12/12:34  [1.0x] [✕] │ 64px
└──────────────────────────────────────────────────────────────────────────────────┘
   ←24px→        ←gap 24→                              ←gap 24→          ←24px→
```

### 7.2 右栏折叠态（1440 档常见形态）

```
├──────────────┬────────────────────────────────────────────────────────┬───┤
│ 资料 Sources │ 笔记对话（中栏自动左扩，≈1000px）                         │ ▸ │
│  …来源卡片…  │   …消息流 / 输入框…                                     │产S│
│ ┌──────────┐ │                                                        │出 │ 48px
│ │上下文用量卡│ │                                                        │竖 │
│ └──────────┘ │                                                        │条 │
└──────────────┴────────────────────────────────────────────────────────┴───┘
```

### 7.3 平板（768–1023）：单栏 + overlay 抽屉

```
┌────────────────────────────────────────────┐
│ TopBar（搜索框收窄为 360px）                │
├────────────────────────────────────────────┤
│ 笔记本 tabs 行                              │
├────────────────────────────────────────────┤
│ [📄资料 5]                    [产出 4 🎙]   │ ← 抽屉入口（带计数徽章）
│ ┌────────────────────────────────────────┐ │
│ │           对话（占满工作区）            │ │
│ └────────────────────────────────────────┘ │
└────────────────────────────────────────────┘
打开「资料」时：                          z-index
┌──────────────┐███████████████████████████  │
│ 资料 Sources │█  backdrop (bg-black/40)   █  │  drawer 45 / backdrop 40
│  …来源卡片…  │█  点击空白处关闭            █  │  播放器 30（被盖住，音频继续）
│  320px 抽屉  │█                           █  │
└──────────────┘█████████████████████████████┘
```

### 7.4 手机（<768）：单栏 tabs

```
┌──────────────────────────┐
│ ◉ Sunrise   [🔍]  [⇪](林) │ ← 搜索收起为图标
├──────────────────────────┤
│ [🤖AI研究5] 🧠心理8 …  [+]│ ← 横向滚动，新建收起为 +
├──────────────────────────┤
│ [ 资料 ][ 对话• ][ 产出 ] │ ← Tabs，默认「对话」
│ ┌──────────────────────┐ │
│ │      当前 tab 内容     │ │
│ │   （满宽单栏卡片流）   │ │
│ └──────────────────────┘ │
├──────────────────────────┤
│ ▶ 第2期：注意力机制…  ▓▓░ │ ← 迷你播放器：单行+2px进度
└──────────────────────────┘
```

---

## 8. i18n 文案 key 建议

现有可复用 key：`navigation.sources`、`common.notes`、`common.chat`（`page.tsx:161-169` 移动 tabs 已在用）。新增建议：

| key | zh-CN | en | 用途 |
|---|---|---|---|
| `layout.searchPlaceholder` | 搜索笔记、来源、播客… | Search notes, sources, podcasts… | 顶栏搜索框 |
| `layout.newNotebook` | 新建笔记本 | New notebook | tabs 行右侧按钮 |
| `layout.sources` | 资料 | Sources | 左栏标题 / 手机 tab |
| `layout.studio` | 产出 | Studio | 右栏标题 / 手机 tab |
| `layout.collapseSources` | 收起资料栏 | Collapse sources | 折叠按钮 aria-label / tooltip |
| `layout.expandSources` | 展开资料栏 | Expand sources | 折叠条 tooltip |
| `layout.collapseStudio` | 收起产出栏 | Collapse studio | 同上 |
| `layout.expandStudio` | 展开产出栏 | Expand studio | 同上 |
| `layout.openSourcesDrawer` | 打开资料面板 | Open sources panel | 平板抽屉入口 aria-label |
| `layout.openStudioDrawer` | 打开产出面板 | Open studio panel | 同上 |
| `player.collapse` | 收起播放器 | Minimize player | 播放器条 |
| `player.close` | 关闭播放器 | Close player | 播放器条 ✕ |

注意：现状 `CollapsibleColumn.tsx:42` 的 aria-label 与 `:54` 的 Tooltip 是硬编码英文 `"Expand ${collapsedLabel}"`，本次改造需一并改为走 i18n key（拼接方式对语序不同的语言不友好，应使用整句插值：`t('layout.expandColumn', { name })`）。

---

## 9. 实施要点（给开发的 checklist）

1. 新 `AppShell` 改纵向 flex（§1 骨架），`AppSidebar` 在笔记本路由下线；其余路由的导航迁入顶栏（详见《01-信息架构》文档）。
2. 三栏容器从 `basis-1/3` 改为「固定 px + `flex-1` 中栏」（§2.2），`page.tsx:215-263` 是主要改造点。
3. `CollapsibleColumn` 增加右栏镜像（chevron 方向、Tooltip `side="left"`）与进度徽章（§4.1）。
4. `notebook-columns-store` 加 `studioCollapsed` 字段 + persist `version: 1` 迁移（§4.3）。
5. 新增 `useIsWideDesktop` / `useIsTablet` hooks；平板抽屉用 shadcn `Sheet`（`side="left"/"right"`）实现，z-index 按 §6 覆写。
6. z-index 常量化，清理散落魔法数（§6）。
7. 所有新增文案走 i18n key（§8），并修掉 `CollapsibleColumn` 的硬编码英文。
