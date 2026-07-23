# 04 · 设计令牌 Design Tokens（草稿）

> 适用版本：UI/交互重设计 · hybrid-3col-indigo 方案
> 参考图：`my_doc/switch-UI/14-hybrid-3col-indigo.png`（2880×1800，2x 稿）
> 现状代码：`frontend/src/app/globals.css`（Tailwind v4 + shadcn/ui new-york，CSS 变量为 oklch）
>
> 本文档是所有页面/组件重设计的**唯一取值来源**。任何组件稿中出现的颜色、字号、圆角、阴影，都必须能在这里找到对应 token。

---

## 0. 现状盘点与迁移原则

### 0.1 现状

| 项 | 现状 | 位置 |
|---|---|---|
| 样式体系 | Tailwind CSS v4（`@import "tailwindcss"` + `@theme inline`），无独立 tailwind.config 扩展 | `frontend/src/app/globals.css:1-42`、`frontend/tailwind.config.ts` |
| 主题变量 | shadcn/ui CSS 变量，oklch 取值；`--radius: 0.65rem`（10.4px） | `frontend/src/app/globals.css:44-77` |
| 当前主色 | `--primary: oklch(0.623 0.214 259.815)` ≈ blue-500 `#3B82F6` | `frontend/src/app/globals.css:52` |
| 暗色模式 | `.dark` class 策略（`darkMode: "class"`），已有一套暗色变量 | `frontend/tailwind.config.ts:10`、`frontend/src/app/globals.css:79-111` |
| 基础色板 | shadcn `baseColor: neutral` | `frontend/components.json:9` |
| i18n | react-i18next，语言包为 TS 嵌套对象（`common.search` 风格 key） | `frontend/src/lib/locales/{zh-CN,en-US,...}/index.ts` |

### 0.2 迁移原则

1. **不改机制，只换取值**：沿用 shadcn CSS 变量体系与 `.dark` class 策略，仅替换 `:root` / `.dark` 中的变量值，并新增少量品牌 token。组件代码（`bg-primary`、`text-muted-foreground` 等）零改动即可换肤。
2. **主色从 blue 迁移到 indigo**：参考图实测主色 `#4F50D0`（logo、发送按钮、toggle ON、播放器波形采样一致），与 Tailwind **indigo-600 `#4F46E5`** 色差肉眼不可辨，直接采用标准 indigo 色板，避免自定义色带来的维护成本。
3. **色板用 Tailwind 标准色**，hex 直写；`globals.css` 中同步给出 oklch 等价值（与现状格式保持一致）。
4. **中性灰用 zinc**（比 neutral 略暖、带极轻微蓝相，与 indigo 搭配更干净；参考图页面底色实测 `#F5F5F7`，介于 zinc-100 与 zinc-50 之间，取 `#F5F5F7` 为页面底色 token）。

---

## 1. 色彩

### 1.1 品牌主色：Indigo 色板

| Token | Hex | oklch | 用途 |
|---|---|---|---|
| `indigo-50` | `#EEF2FF` | `oklch(0.962 0.018 272)` | 选中态背景、引用 chip 底色、播客进度卡片底色、hover 浅底 |
| `indigo-100` | `#E0E7FF` | `oklch(0.930 0.033 273)` | 上下文用量卡片底色、次级按钮（「生成播客」）底色、进度环轨道（彩色版） |
| `indigo-200` | `#C7D2FE` | `oklch(0.869 0.057 274)` | 选中态描边、tag 描边 |
| `indigo-300` | `#A5B4FC` | `oklch(0.785 0.115 274)` | 头像/装饰性图形亮色、波形弱化段 |
| `indigo-400` | `#818CF8` | `oklch(0.673 0.182 276)` | 暗色模式下的 hover 主色 |
| **`indigo-500`** | **`#6366F1`** | `oklch(0.585 0.204 277)` | **主操作色（浅色底上的图标/强调图形）；暗色模式主色** |
| **`indigo-600`** | **`#4F46E5`** | `oklch(0.511 0.230 277)` | **主操作色（默认）：实心按钮、toggle ON、激活 tab/pill、进度条/进度环、链接、发送按钮** |
| `indigo-700` | `#4338CA` | `oklch(0.457 0.215 277)` | 主色 hover/按下态；浅底色（indigo-50/100）上的文字色 |
| `indigo-800` | `#3730A3` | `oklch(0.398 0.177 277)` | 按下态加深、暗色模式浅底上的强调文字 |
| `indigo-900` | `#312E81` | `oklch(0.359 0.144 279)` | 极少用：深色强调面 |
| `indigo-950` | `#1E1B4B` | `oklch(0.257 0.090 281)` | 暗色模式中的 indigo 浅底（`indigo-950/60` 替代 indigo-50） |

**使用规则**

- 浅色主题主操作色 = `indigo-600`；文字级强调（小字号粗体、链接、图标）在白色底上可用 `indigo-600`，在 indigo-50/100 底上用 `indigo-700`（对比度更稳）。
- `indigo-500` 用于：白底上的状态图标、暗色主题主色、需要更「亮」一级的图形元素（波形、装饰圆点）。
- 参考图中「浅底 indigo 卡片」实测两档：`#EFF0FB`（≈ indigo-50，对话内播客进度卡、引用 chip）与 `#E5E6F3`（≈ indigo-100 略灰，左栏上下文用量卡、「生成播客」按钮）。统一收敛到 **indigo-50 / indigo-100** 两档，不新增第三档。

### 1.2 中性灰（zinc）

| Token | Hex | 用途 |
|---|---|---|
| `zinc-50` | `#FAFAFA` |  hover 浅底（白卡上）、表头底 |
| **页面底色** | **`#F5F5F7`** | 三栏工作区页面背景（自定义 token `--color-page`，参考图实测值；介于 zinc-50/100 之间） |
| `zinc-100` | `#F4F4F5` | 图标容器底（来源类型图标的圆角方块）、用户气泡底、进度条轨道、toggle OFF 轨道 |
| `zinc-200` | `#E4E4E7` | 卡片/输入框边框、分隔线、虚线按钮（「添加来源」「更多能力」）描边 |
| `zinc-300` | `#D4D4D8` | 更强分隔线、禁用态描边 |
| `zinc-400` | `#A1A1AA` | 占位符文字、弱化图标 |
| `zinc-500` | `#71717A` | **次要文字**：卡片 meta 行（「PDF · 24 页 · 2 天前导入」「已嵌入 · 3 条洞察」，参考图实测 `#6E6E73` ≈ zinc-500） |
| `zinc-600` | `#52525B` | 次级按钮文字、tab 未选中文字 |
| `zinc-700` | `#3F3F46` | 深色强调次要文字（暗色模式次主文字） |
| `zinc-900` | `#18181B` | **主文字**：标题、正文、卡片标题（参考图实测标题 `#343435` 为抗锯齿中间值，实色取 zinc-900） |
| `zinc-950` | `#09090B` | 暗色模式页面底色 |
| 纯白 | `#FFFFFF` | 卡片底、顶栏底、底部播放器底、popover 底 |

**文字四级体系**（白底上）：主文字 `zinc-900` → 次要 `zinc-500` → 弱化/占位 `zinc-400` → 反白 `white`（on indigo-600）。

### 1.3 语义色

参考图整体克制，进行中状态直接用品牌 indigo（「转录中 68%」实测 indigo 文字 `#555BC0` + indigo 进度条）。语义色按下表定义，**只在状态语义明确时使用，不用于装饰**：

| 语义 | 主色 Hex | 浅底 Hex | 深文字 Hex | 用途 |
|---|---|---|---|---|
| 成功 Success | emerald-600 `#059669` | emerald-50 `#ECFDF5` | emerald-700 `#047857` | 嵌入完成（✓ 已嵌入）、保存成功 toast、阶段完成勾选（大纲✓ 脚本✓） |
| 警告 Warning | amber-600 `#D97706` | amber-50 `#FFFBEB` | amber-700 `#B45309` | 上下文接近上限（用量 ≥80% 时上下文卡片数字/进度条变色）、凭据即将过期 |
| 错误 Error | red-600 `#DC2626` | red-50 `#FEF2F2` | red-700 `#B91C1C` | 嵌入失败、播客生成失败、表单校验错误、删除确认 |
| 进行中 Info | **indigo-600 `#4F46E5`** | indigo-50 `#EEF2FF` | indigo-700 `#4338CA` | 转录中/嵌入中/播客合成中（与参考图一致，进行中 = 品牌色，不另用蓝色） |

**规则**

- 状态行配色公式：`状态图标 + 状态文字（语义色或 zinc-500）+ meta 行（zinc-500）`。已完成态文字用 zinc-500（参考图实测「已嵌入」为灰），✓ 图标用 emerald-600 点缀；进行中态整行用 indigo-600；失败态整行用 red-600。
- 上下文窗口进度条：默认 indigo-600；≥80% amber-500 `#F59E0B`；≥95% red-500 `#EF4444`。
- destructive 操作沿用 shadcn `--destructive` = red-600。

### 1.4 参考图采样对照（证据表）

以下为本稿取值的实测依据（Python/PIL 对原图采样，2880×1800 原尺寸坐标）：

| 采样对象 | 实测值 | 收敛 token |
|---|---|---|
| logo 方块、发送按钮圆 | `#4F56D6` | indigo-600 `#4F46E5` |
| toggle ON 轨道、「全部」pill、进度环、播放器波形、头像 | `#4850D0` | indigo-600 |
| 浅底粗体文字（「生成播客」「大纲✓」「在右栏查看详情→」「转录中 68%」） | `#3840B8`~`#555BC0` | indigo-700（文字）/ indigo-600 |
| 对话内播客进度卡底、引用 chip 底 | `#EFF0FB` | indigo-50 `#EEF2FF` |
| 上下文用量卡底、「生成播客」按钮底 | `#E5E6F3` | indigo-100 `#E0E7FF` |
| 页面背景 | `#F5F5F7` | `--color-page: #F5F5F7` |
| 图标容器底、用户气泡底、追问 chip 底边 | `#F0F0F2` | zinc-100 `#F4F4F5` |
| 卡片底、播放器条底 | `#FFFFFF` | white |
| 卡片 meta/状态完成文字 | `#6E6E73` | zinc-500 `#71717A` |

---

## 2. 字体

### 2.1 字体栈

```css
--font-sans:
  ui-sans-serif, system-ui, -apple-system, "SF Pro Text", "Segoe UI",
  "PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", "Noto Sans SC",
  "Helvetica Neue", Arial, sans-serif,
  "Apple Color Emoji", "Segoe UI Emoji";

--font-mono:
  ui-monospace, "SF Mono", "JetBrains Mono", Menlo, Consolas,
  "Liberation Mono", monospace;
```

- 西文走系统 UI 字体（macOS SF / Windows Segoe UI），中文走 PingFang SC / 雅黑 / Noto Sans SC；不引入 webfont，保证离线可用与首屏速度（隐私自托管场景也不外联字体 CDN）。
- 等宽字体用于：token 数、代码块、时间码（`03:12 / 12:34`）、引用页码。
- 现状 `--font-geist-sans/-mono`（`globals.css:7-8`）可保留为首选项，但必须在栈内补中文字体回退，避免中文落不到 PingFang。

### 2.2 字号阶梯

| Token | px | rem | Tailwind | 字重 | 行高 | 用途（对应参考图） |
|---|---|---|---|---|---|---|
| `text-caption` | 12 | 0.75 | `text-xs` | 400/500 | 1.4 | 卡片 meta（「PDF · 24 页 · 2 天前导入」）、badge（「AI 生成」）、阶段标签（「大纲✓」）、tab 计数角标、播放器时间码 |
| `text-mini` | 13 | 0.8125 | `text-[13px]` | 400/500/600 | 1.45 | chip 文字（引用 chip、追问 chip）、次级按钮（「生成播客」「新建笔记」）、tab 文字、输入框占位 |
| `text-body` | 14 | 0.875 | `text-sm` | 400/600 | 1.6 | **全局默认**：正文、AI 回答、卡片标题（600）、列表标题（600）、输入框 |
| `text-lead` | 16 | 1 | `text-base` | 400/600 | 1.6 | 栏目标题（「资料 Sources」「产出 Studio」，600）、对话框正文、播客卡片标题（600） |
| `text-title` | 18 | 1.125 | `text-lg` | 600 | 1.4 | 对话区标题（「笔记对话」）、弹窗标题 |
| `text-h2` | 20 | 1.25 | `text-xl` | 600 | 1.35 | 页面级标题、空状态标题 |
| `text-h1` | 24 | 1.5 | `text-2xl` | 700 | 1.3 | 笔记本名（面包屑末级）、设置页标题 |

**规则**

- 正文中文行高 ≥1.55（CJK 字形全高，行高过低会「粘行」）；西文为主的 meta 行可用 1.4。
- 卡片标题/列表标题一律 `14px / 600`；栏目标题 `16px / 600`；全局限两级标题（18/20），24 只用于面包屑末级与页面大标题。
- 数字与单位混排（`12,400 tokens`、`45%`）：数字用 600 字重 + `tabular-nums`，单位小一号或 zinc-500。

---

## 3. 间距 · 圆角 · 阴影

### 3.1 间距（4px 基准）

| Token | px | 用途 |
|---|---|---|
| `space-1` | 4 | 图标与文字间距、chip 内边距纵向 |
| `space-2` | 8 | 紧凑元素间距、按钮内边距纵向 |
| `space-3` | 12 | 卡片间距、卡片内分组间距、chip 水平内边距 |
| `space-4` | 16 | **卡片内边距（默认）**、栏目内边距、消息间距 |
| `space-5` | 20 | 卡片大内边距（播客卡）、栏目区块间距 |
| `space-6` | 24 | 栏与栏间距、区块大间距 |
| `space-8` | 32 | 区块分隔、空状态内边距 |
| `space-10` | 40 | 页面级留白 |
| `space-12` | 48 | 大区块间距 |

对应参考图实测：三栏栏间距 ≈16px（内容区）~24px（栏与栏）、卡片内边距 16px、来源卡片间距 12px、栏目标题与列表间距 16px。组件内一律用 Tailwind 间距类（`p-4`、`gap-3`、`space-y-3`），禁止魔法数。

### 3.2 圆角

| Token | 值 | 用途 |
|---|---|---|
| `radius-sm` | 8px | 按钮、输入框、小卡片内嵌元素、chip 容器（非全圆角类） |
| `radius-md` | 10px | 消息气泡、引用 chip 容器、表格 |
| `radius-lg` | 12px | **所有卡片**（来源卡/笔记卡/播客卡/上下文卡）、列容器 |
| `radius-xl` | 16px | 弹窗、底部播放器条、大面板 |
| `radius-full` | 9999px | chip、pill tab（「全部/播客/笔记」）、toggle、头像、进度条、发送按钮 |

落地方式：把 `--radius` 从现状 `0.65rem` 改为 `0.75rem`（12px）。shadcn 公式自动派生：`radius-sm = radius-4px = 8px`、`radius-md = 10px`、`radius-lg = 12px`、`radius-xl = 16px`（`globals.css:38-41`），与上表一一对应，组件类名（`rounded-lg` 等）无需修改。

### 3.3 阴影层级

```
层级0  页面/嵌套面        无阴影，靠底色差（#F5F5F7 vs #FFF）分层
层级1  卡片(默认)        0 1px 2px rgb(16 24 40 / 4%), 0 1px 3px rgb(16 24 40 / 6%)
层级2  卡片 hover/浮起    0 4px 12px rgb(0 0 0 / 10%)
层级3  弹层(popover/menu) 0 8px 24px rgb(0 0 0 / 12%), 0 2px 6px rgb(0 0 0 / 6%) + 1px 边框
层级4  弹窗 dialog       0 16px 48px rgb(0 0 0 / 16%)
特殊   底部播放器条       0 -2px 12px rgb(0 0 0 / 8%)（向上投影）
```

- 层级1 即参考图卡片效果：极轻投影 + 白色卡片浮在 `#F5F5F7` 底上，**不要**给卡片加明显边框（边框只用于输入态与虚线按钮）。
- 层级2 与现状 `.card-hover` 一致（`globals.css:169-178`），保留。
- 暗色模式阴影透明度 ×2（`rgb(0 0 0 / 20%)` 起步），同时卡片加 `1px solid rgb(255 255 255 / 6%)` 边框补偿分层。

---

## 4. 暗色模式策略

- 机制不变：`.dark` class + `darkMode: "class"`（`frontend/tailwind.config.ts:10`），系统跟随 + 手动切换（现有 `theme-script.ts`）。
- 主色提亮一档：浅色用 indigo-600 → 暗色用 **indigo-500 `#6366F1`**（深底上 indigo-600 对比度不足）；浅底 indigo（indigo-50/100）→ 用 `indigo-950` 加透明度（`#1E1B4B99` / `#1E1B4B66`）或 `indigo-500/12`、`indigo-500/20`。
- 中性灰整体翻转到 zinc 暗端：页面底 `zinc-950 #09090B`、卡片底 `zinc-900 #18181B`、次级面 `zinc-800 #27272A`、边框 `white/10%`、主文字 `zinc-50 #FAFAFA`、次要文字 `zinc-400 #A1A1AA`。
- 语义色在暗色下统一提亮到 500 档（emerald-500 `#10B981`、amber-500 `#F59E0B`、red-500 `#EF4444`），浅底用语义色 10% 透明度叠加。
- 图片/波形/头像不反色；播放器条暗色下用 `zinc-900` + 上边框线替代投影。

---

## 5. Tailwind / shadcn CSS 变量映射表

替换 `frontend/src/app/globals.css` 中 `:root`（44-77 行）与 `.dark`（79-111 行）的取值。hex 为实际值，oklch 为等价写法（与现状格式一致，二选一，建议保留 oklch 写法）：

| 变量 | 浅色（新值） | 暗色（新值） | 说明 |
|---|---|---|---|
| `--radius` | `0.75rem` | 同左 | 10.4px → 12px |
| `--background` | `#F5F5F7` `oklch(0.971 0.003 286)` | `#09090B` `oklch(0.141 0.004 286)` | 页面底 |
| `--foreground` | `#18181B` `oklch(0.210 0.006 286)` | `#FAFAFA` `oklch(0.985 0 0)` | 主文字 |
| `--card` | `#FFFFFF` `oklch(1 0 0)` | `#18181B` `oklch(0.210 0.006 286)` | 卡片底 |
| `--card-foreground` | `#18181B` | `#FAFAFA` | |
| `--popover` | `#FFFFFF` | `#18181B` | |
| `--popover-foreground` | `#18181B` | `#FAFAFA` | |
| `--primary` | **`#4F46E5` `oklch(0.511 0.230 277)`** | **`#6366F1` `oklch(0.585 0.204 277)`** | indigo-600 / indigo-500 |
| `--primary-foreground` | `#FFFFFF` `oklch(1 0 0)` | `#FFFFFF` | 主色上文字（对比度 4.5:1+，达标） |
| `--secondary` | `#F4F4F5` `oklch(0.967 0.001 286)` | `#27272A` `oklch(0.274 0.006 286)` | 次级按钮底 |
| `--secondary-foreground` | `#18181B` | `#FAFAFA` | |
| `--muted` | `#F4F4F5` | `#27272A` | 气泡/图标容器 |
| `--muted-foreground` | `#71717A` `oklch(0.552 0.014 286)` | `#A1A1AA` `oklch(0.705 0.015 286)` | 次要文字 |
| `--accent` | `#EEF2FF` `oklch(0.962 0.018 272)` | `#1E1B4B` `oklch(0.257 0.090 281)` | **改为 indigo-50**：选中/hover 浅底 |
| `--accent-foreground` | `#4338CA` `oklch(0.457 0.215 277)` | `#A5B4FC` `oklch(0.785 0.115 274)` | accent 上文字（indigo-700/300） |
| `--destructive` | `#DC2626` `oklch(0.577 0.215 27)` | `#EF4444` `oklch(0.637 0.208 26)` | |
| `--border` | `#E4E4E7` `oklch(0.920 0.004 286)` | `rgb(255 255 255 / 10%)` | |
| `--input` | `#E4E4E7` | `rgb(255 255 255 / 15%)` | |
| `--ring` | `#4F46E5` | `#6366F1` | focus 环 |
| `--sidebar-*` 系列 | 本次重设计移除常驻侧栏（改顶栏导航），变量保留不动以兼容旧页 | 同左 | 见布局稿 01 |
| `--chart-1..5` | indigo-600 / emerald-500 / amber-500 / indigo-300 / zinc-400 | 同浅色 | 图表色顺 |

**新增品牌 token**（追加到 `@theme inline` 与 `:root`，供参考图特有组件使用）：

```css
:root {
  --color-page: #F5F5F7;            /* 三栏页底色（background 之外的显式命名） */
  --brand: #4F46E5;                 /* = primary，语义化别名 */
  --brand-strong: #4338CA;          /* 浅底上的品牌文字 */
  --brand-soft: #EEF2FF;            /* 品牌浅底（选中/chip） */
  --brand-softer: #E0E7FF;          /* 品牌浅底二级（上下文卡/次级按钮） */
  --success: #059669;  --success-soft: #ECFDF5;
  --warning: #D97706;  --warning-soft: #FFFBEB;
  --info: #4F46E5;     --info-soft: #EEF2FF;   /* 进行中=品牌色 */
  --shadow-card: 0 1px 2px rgb(16 24 40 / 4%), 0 1px 3px rgb(16 24 40 / 6%);
  --shadow-float: 0 4px 12px rgb(0 0 0 / 10%);
  --shadow-popover: 0 8px 24px rgb(0 0 0 / 12%), 0 2px 6px rgb(0 0 0 / 6%);
  --shadow-player: 0 -2px 12px rgb(0 0 0 / 8%);
}
.dark {
  --color-page: #09090B;
  --brand: #6366F1;  --brand-strong: #A5B4FC;
  --brand-soft: rgb(99 102 241 / 12%);
  --brand-softer: rgb(99 102 241 / 20%);
  /* 阴影透明度整体 ×2 */
}
```

**组件级速查**（写组件稿时直接引用）：

| 组件元素 | 取值 |
|---|---|
| toggle ON / OFF | 轨道 indigo-600 / zinc-200；圆钮 white；尺寸 36×20，圆钮 16 |
| 进度条 | 轨道 zinc-100，填充 indigo-600，高 4px，`rounded-full` |
| 进度环（45%） | 轨道 zinc-100，弧 indigo-600，直径 40px，线宽 4px，中央数字 12px/600 indigo-700 |
| 引用 chip | 底 indigo-50，文字 indigo-700 13px/500，序号 ①②③ 用 indigo-600，`rounded-full`，`px-3 py-1` |
| 追问 chip | 底 white，边框 zinc-200，文字 zinc-700 13px，hover 边框 indigo-200 + 底 indigo-50 |
| 「AI 生成」badge | 底 indigo-50，文字 indigo-700 12px/500，`rounded-full px-2 py-0.5` |
| 上下文用量卡 | 底 indigo-100（hover indigo-200/60），标题 13px/600 indigo-700，进度条同上 |
| 用户气泡 | 底 zinc-100，文字 zinc-900 14px，`rounded-2xl rounded-br-sm`，max-w 75% |
| AI 消息 | 无底色（直接排布在栏内），头像 28px 圆 indigo-600 底 + ✦ 图标 |
| 发送按钮 | 36px 圆，indigo-600，hover indigo-700，图标 white 18px |

---

## 6. i18n 注意事项（尺寸相关）

本项目语言包含 zh-CN/zh-TW/en-US/ja-JP/de-DE/ru-RU/fr-FR 等 15 种（`frontend/src/lib/locales/`），令牌与组件尺寸必须按最宽语言兜底：

1. **宽度膨胀系数**：以英文为基准，中文 ≈ 0.6~0.7×（更短），德语/俄语 ≈ 1.3~1.4×。所有按钮、chip、tab **不设固定宽度**，用 `padding + min-width + truncate`：
   - 按钮：`px-4 h-9 min-w-[72px]`，文字超长时 `max-w-[200px] truncate`；
   - pill tab（全部/播客/笔记）：`px-4`，容器横向滚动（`overflow-x-auto`）而非换行；
   - 栏目标题行（「资料 Sources 5」）：标题 truncate，计数角标 `flex-none`。
2. **CJK 与拉丁混排**：中文全角字宽 = 1em（14px 字号即 14px/字），「资料 Sources」这类中英混排标题按 ~8 全角字 ≈ 112px@14px 预留；中英文之间加 0.25em 空隙（CSS `font-feature-settings` 无法自动做，文案 key 里直接写空格，如 `"资料 Sources"`）。
3. **行高**：CJK 正文行高 ≥1.55（见 2.2），ja-JP/zh-TW 同样适用；西文 meta 行 1.4 即可。竖向间距 token 不因语言调整，靠行高吸收。
4. **数字格式**：token 数、页数、时长统一 `Intl.NumberFormat` 按 locale 格式化（`12,400` vs `12.400`），文案 key 用 ICU 插值：
   - `context.usage`: `"已开启 {{count}} 个来源 · {{tokens}}"` / `"{{count}} sources on · {{tokens}}"`
   - `podcast.stages.outline/script/tts/mixing`: `"大纲" "脚本" "语音合成" "混音"` / `"Outline" "Script" "Voice" "Mix"`
   - `sources.status.embedded`: `"✓ 已嵌入"` / `"Embedded"`；`sources.status.transcribing`: `"转录中 {{percent}}%"` / `"Transcribing {{percent}}%"`
   - key 命名沿用现有 `模块.功能` 风格（参照 `common.search`、`common.newNotebook`，`frontend/src/lib/locales/en-US/index.ts`）。
5. **日期/相对时间**（「2 天前导入」）：用相对时间库按 locale 输出，key 只留插值位，不拼字符串。
6. **截断测试**：每个新增文案位至少在 zh-CN（最短）与 de-DE（最长）下走查一次；表格、面包屑（「笔记本 / 人工智能研究」）末级 `max-w-[240px] truncate`。

---

## 7. 落地清单（后续实施时）

1. `frontend/src/app/globals.css`：替换 `:root`/`.dark` 变量值（§5 表），`--radius` 改 `0.75rem`，新增品牌 token 块；字体栈补中文回退。
2. `frontend/tailwind.config.ts`：无需改动（v4 以 CSS 为准；如需 `shadow-card` 等工具类，在 `@theme` 中注册 `--shadow-*`）。
3. shadcn 组件（`frontend/src/components/ui/*`）：零改动换肤；Button 的 `default` variant 自动变为 indigo。
4. 语言包：新增 §6.4 所列 key 到全部 15 个 locale（先 zh-CN/en-US，其余标记 TODO 翻译）。
5. 走查：浅色 + 暗色 × zh-CN + de-DE 四组合截图核对对比度（主文字 ≥7:1，次要 ≥4.5:1）。
