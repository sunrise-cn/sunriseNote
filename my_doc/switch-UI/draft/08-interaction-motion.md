# 08 · 交互与动效规范（草稿）

> 适用范围：Sunrise Note 新三栏界面（资料 Sources / 笔记对话 / 产出 Studio + 顶栏 + 底部播放器）。
> 参考图：`my_doc/switch-UI/14-hybrid-3col-indigo.png`。
> 目标：所有交互状态、异步反馈、快捷键、动效、可访问性规则统一收口到本文档，开发与走查以此为唯一依据。

**色板约定**（Tailwind 语义 token，走查以实际 CSS 变量为准）：

- 主题色 Primary：`indigo-600` `#4F46E5`；hover 加深：`indigo-700` `#4338CA`
- 主题浅底：`indigo-50` `#EEF2FF`；chip/标签底：`indigo-100` `#E0E7FF`
- 页面背景：`gray-50` `#F9FAFB`；卡片：白 `#FFFFFF`，圆角 12px（卡片）/ 20px（底部输入条、播放器胶囊）
- 边框：`gray-200` `#E5E7EB`；正文：`gray-900`；次要文字：`gray-500`；占位/禁用文字：`gray-400`
- 成功：`emerald-500`；警告：`amber-500`；错误：`red-500` `#EF4444`

---

## 1. 全局交互状态规范

所有可交互元素必须具备 5 态：**默认 / hover / 聚焦（focus-visible）/ 按下（active）/ 禁用（disabled）**。
现有基座：`frontend/src/components/ui/button.tsx:8` 已有 `focus-visible:ring-[3px]` 与 `disabled:opacity-50`，新组件沿用同一套 ring 规范，只替换色值。

### 1.1 按钮（Button）

| 变体 | 默认 | hover | active | disabled |
|---|---|---|---|---|
| 主按钮（发送 ↑、生成播客） | `bg-indigo-600` 白字，圆角 8px（发送按钮为 36px 正圆） | `bg-indigo-700`，150ms 颜色过渡 | `scale-95`（transform 100ms） | `opacity-50` + `cursor-not-allowed`，不响应 hover |
| 次按钮（新建笔记、添加来源） | 白底 + `border-gray-200` | `bg-indigo-50` + 边框变 `indigo-200` | `bg-indigo-100` | 同上 |
| 虚线按钮（+ 更多能力、+ 添加来源） | 白底 + `border-dashed border-gray-300`，文字 `gray-500` | 边框变 `indigo-400`，文字变 `indigo-600`，底色 `indigo-50` | — | 不适用（这两个入口不禁用） |
| 图标按钮（复制/赞/踩、折叠列） | 无底色，`gray-400` 图标 | `bg-gray-100` + 图标 `gray-700`；赞/踩激活后变 `indigo-600` 实心 | `scale-90` | `opacity-40` |
| 文字按钮（+ 新建笔记本、在右栏查看详情 →） | `indigo-600` | 下划线出现 / 色值加深 | — | `gray-400` |

- 焦点：所有按钮 `focus-visible` 显示 `ring-2 ring-indigo-600 ring-offset-2`（白底上 offset 白色）。
- 危险操作（删除来源/笔记）确认按钮用 `bg-red-500 hover:bg-red-600`。

### 1.2 卡片（来源卡 / 播客卡 / 笔记卡 / 音频卡）

| 状态 | 表现 |
|---|---|
| 默认 | 白底、`rounded-xl`（12px）、`border border-gray-200`、无阴影 |
| hover | `shadow-sm`（`0 1px 3px rgb(0 0 0 / 0.08)`）+ 边框变 `gray-300`，过渡 150ms；标题变 `indigo-600`（仅可点击卡片） |
| 按下/点击 | 整卡可点区域 ≥ 44×44px；点击触发选中或跳转，不做 scale |
| 进行中（转录中 68%、语音合成 45%） | 卡片底边或标题下出现 3px 进度条（`bg-indigo-600`，轨道 `bg-indigo-100`）；状态文字 `indigo-600` |
| 禁用/失效（处理失败） | 卡片保持可读，左侧状态行变红字「处理失败 · 点击重试」，toggle 禁用 |

### 1.3 Toggle 开关（来源上下文开关）

> 注意：`frontend/src/components/ui/` 目前**没有** `switch.tsx`，需按 shadcn 官方方式新增（`@radix-ui/react-switch`），样式按下表定制。

- 尺寸：track 36×20px，thumb 16px 圆。
- 开启：track `bg-indigo-600`，thumb 白色居右；关闭：track `bg-gray-300`，thumb 居左。
- 切换动画：thumb 位移 + track 变色，**150ms `ease-out`**。
- hover：thumb 外圈加 4px `indigo-600/10` 光晕；focus-visible：`ring-2 ring-indigo-600 ring-offset-2`。
- 处理中的来源（转录中/嵌入中）toggle 置灰不可开，附 tooltip「处理完成后可加入上下文」。

### 1.4 Tab（笔记本 tabs、产出 Studio 全部/播客/笔记）

- 顶行笔记本 tab（人工智能研究 5 / 产品心理学 8 …）：默认灰字 `gray-600` + 图标；hover `bg-gray-100` 圆角 8px；选中态 = 白底卡片 + `shadow-sm` + 文字 `gray-900` 加粗，数量角标 `gray-400`。切换时下划线/底色位移 **200ms**。
- Studio 内 tab（全部/播客/笔记，胶囊形）：默认透明灰字；选中 = `bg-indigo-600` 白字胶囊；胶囊位置滑动 **200ms `ease-in-out`**（用 `layoutId` 动画，不跳变）。
- 焦点：tab 序列纳入 Tab 键顺序，方向键 ←/→ 在同级 tab 间移动（遵循 WAI-ARIA tabs 模式）。

### 1.5 Chip（来源 chips、追问建议 chips、tag）

- 来源 chip（① Attention Is All You Need · 第 3 页）：`bg-indigo-100` + `indigo-700` 文字，圆角 8px，高 28px；hover 底色加深为 `indigo-200`；点击跳转左栏对应来源并高亮闪烁（见 2.2）。
- 追问 chip（✦ 和 RNN 有什么区别？）：白底 + `border-indigo-200` + `indigo-600` 文字，全圆角胶囊；hover `bg-indigo-50`；active `scale-95`。
- tag（#RAG）：`bg-gray-100` 灰字，hover 变 `indigo-100` + `indigo-700`。
- 所有 chip 高 28–32px，水平内边距 12px，可聚焦（`tabIndex=0`），Enter/Space 触发。

---

## 2. 关键交互细节

### 2.1 来源 toggle：即时反馈 + 上下文联动

1. 点击 toggle → **立即**切换视觉状态（乐观更新，不等后端）。
2. 同一帧内联动两处：
   - 左栏底部上下文卡片数值刷新：「已开启 **4** 个来源 · **12,400** tokens」，数字用 300ms 滚动/淡入过渡；上下文窗口进度条 `12,400 / 32,000` 宽度过渡 300ms。
   - 中栏对话头部胶囊「● 上下文：4 个来源 · 12,400 tokens」同步刷新。
3. 后端写入失败 → toggle 回弹 + 错误 toast「开关状态保存失败，请重试」（见 §7）。
4. token 占比 > 80% 时进度条变 `amber-500`，> 100% 变红并 toast 警告「上下文窗口已超上限，请关闭部分来源」。
5. 关闭某来源时，对话中已存在的该来源引用**不回溯删除**，仅影响后续提问。

### 2.2 引用角标悬停预览

- 角标样式：上标小圆徽章（14px），`bg-indigo-100` + `indigo-700` 数字。
- hover（延迟 200ms 触发，防误触）→ 弹出预览卡片（Popover，复用 `frontend/src/components/ui/popover.tsx`）：
  - 内容：来源图标 + 标题 + 被引用片段原文（≤ 3 行，关键句高亮 `bg-indigo-50`）+「查看来源 →」。
  - 尺寸：宽 320px，`rounded-xl`，`shadow-lg`，出现动效 150ms fade + 4px 上移。
- 点击角标或 chip → 左栏滚动定位到该来源卡片，卡片边框 `ring-2 ring-indigo-600` 闪烁 2 次（每次 400ms）后消退。
- Esc 或点击外部关闭预览；hover 移出后 150ms 内不关闭（允许移入预览卡）。

### 2.3 追问 chips：点击即发送

- 点击 chip → 文案立即填入输入框**并直接发送**（不停留在草稿态）。
- 发送后该组 chips 淡出（200ms），新一轮回答完成后生成新的建议 chips，淡入 + 自下而上 8px 位移（250ms，三条各延迟 60ms stagger）。
- 输入框非空时点击 chip：覆盖前二次确认不做——直接把现有草稿替换为 chip 文案并发送（草稿成本极低，确认弹层反而打断流程）。输入框草稿保留在撤销栈，发送后 toast 提供「已发送 · 撤销」3 秒。

### 2.4 Tab 切换

- 笔记本 tab：切换时三栏内容整体 150ms 淡出 → 新内容 150ms 淡入；不做横向滑动（三栏数据量大，滑动易露白屏）。切换期间显示骨架屏（见 §3.5）。
- Studio tab：列表项就地过滤，仅做 150ms 淡入淡出 + 选中胶囊滑动（§1.4）。
- 切换后焦点归位：键盘触发的 tab 切换，焦点留在 tab 本身，不跳入内容区。

---

## 3. 异步流程反馈规范

总原则：**任何 > 300ms 的操作必须有可见反馈；> 3s 的操作必须有进度或分步状态；失败必须可重试。**

### 3.1 文件上传 → 转录 → 嵌入：分步进度

来源卡片状态机（卡片内联展示，不弹窗）：

```
待处理 → 上传中 → 提取文本中 → 转录中 x% → 嵌入中 → 已嵌入 ✓
                                    ↘ 失败 → 重试
```

- 状态行位于标题下方（图标 + 状态文字 + 百分比），处理中文字 `indigo-600`，完成 `gray-500` 前缀 ✓（emerald-500 图标），失败 `red-500`。
- 进度条：高 3px，全宽贴卡片内容区，300ms 平滑推进，**禁止回退**；无明确百分比时（提取/嵌入阶段）用不确定态（indeterminate）条纹动画。
- 步骤切换时旧状态 150ms 淡出、新状态淡入。
- 完成：状态行变「✓ 已嵌入 · N 条洞察」，toggle 自动从禁用变为可开（**不自动开启**，开启是用户决策）。

### 3.2 播客四阶段进度

两处呈现同一数据源（轮询 `/commands/{command_id}`，进行中 2s 一次，页面不可见时暂停）：

- 右栏播客卡：环形进度（直径 56px，描边 5px，`bg-indigo-100` 轨道 + `indigo-600` 进度，圆角端点）+ 下方四阶段网格「大纲 ✓ / 脚本 ✓ / 语音 45% / 混音 ○」。完成阶段 emerald ✓；进行中 indigo + 百分比；未开始 `gray-400` + 空心圆 ○。
- 中栏内嵌进度卡：`bg-indigo-50` 底，顶部进度条 + 阶段行 +「在右栏查看详情 →」链接（点击聚焦右栏对应卡片，高亮闪烁同 2.2）。
- 阶段推进时 ✓ 图标带一次 300ms「打勾弹入」（scale 0→1.2→1）。
- 全部完成：进度卡 500ms 后折叠收起，右栏卡片变为音频卡（播放按钮 + 波形），toast「播客已生成」。

### 3.3 Chat streaming

- 用户消息立即上屏（乐观），AI 气泡先出现「思考中」三点跳动动画（1.2s 循环）。
- 首个 token 到达后进入打字流式渲染：Markdown 增量解析，表格/代码块等块级元素在闭合前显示骨架占位，避免布局抖动。
- 流式期间发送按钮变为「停止」方块图标；点击停止保留已生成部分并显示「已停止生成」。
- 流结束后引用 chips、复制/赞/踩、追问 chips 依次淡入（各间隔 80ms）。
- 断流/报错：气泡底部红字「生成中断」+「重试」按钮，重试复用同一问题重新请求，不清空已有上下文。

### 3.4 失败重试通用规则

- 行内可重试的失败（来源处理、消息生成）：行内「重试」文字按钮，最多自动重试 1 次（指数退避 2s），之后交给用户手动。
- 后台任务失败（播客）：卡片阶段格变红「语音合成失败 · 重试」，点击从**失败阶段**续跑，不重头开始。
- 重试中按钮变 loading spinner + 禁用，防止连点。

### 3.5 加载骨架屏

- 三栏首次进入、tab 切换：骨架屏（`bg-gray-100` 圆角块 + 1.5s shimmer 扫光），骨架形状与真实内容一致（卡片列表 → 卡片骨架；对话 → 气泡骨架）。
- 骨架屏不使用 spinner 居中菊花。

---

## 4. 空态 / 错误态文案规范

语气：陈述事实 + 给出下一步动作；不用「哦」「啦」等口吻词；错误文案说明「发生了什么 + 怎么办」。

### 4.1 空态（居中插画位 + 标题 + 说明 + 主行动按钮）

| 场景 | 标题 | 说明 | 按钮 |
|---|---|---|---|
| 左栏无来源 | 还没有资料 | 添加 PDF、网页、音视频或文字，AI 将基于它们回答问题 | ＋ 添加来源 |
| 中栏无对话 | 向你的资料提问 | 回答均可溯源到已开启的来源，试试下面的建议问题 | （显示 2–3 条建议 chip，无按钮） |
| 右栏无产出 | 这里会放你的产出 | 生成的播客和笔记会出现在这里，随时可以回听和编辑 | 🎧 生成播客 |
| 搜索无结果 | 没有找到「{关键词}」 | 换个关键词试试，或检查是否在当前笔记本内 | 清除搜索 |

### 4.2 错误态

| 场景 | 文案 |
|---|---|
| 网络断开 | 网络连接已断开，操作将在恢复后自动重试 |
| 来源处理失败 | 「{文件名}」处理失败：{原因}。点击重试，或删除后重新添加 |
| 模型调用失败 | 当前模型暂时不可用，已为你切换到备用模型，可重试发送 |
| 上下文超限 | 已开启的资料超出上下文窗口，请关闭部分来源后再提问 |

i18n key 建议（命名空间 `interaction` / `emptyState` / `error`）：

```
emptyState.sources.title / emptyState.sources.desc / emptyState.sources.cta
emptyState.chat.title / emptyState.chat.desc
emptyState.studio.title / emptyState.studio.desc / emptyState.studio.cta
emptyState.search.title / emptyState.search.desc / emptyState.search.clear
error.network.offline / error.source.failed / error.model.fallback / error.context.overflow
```

现有翻译文件位于 `frontend/src/lib/locales/en-US/index.ts`，新增 key 需中英两份同步。

---

## 5. 键盘快捷键表

| 快捷键 | 作用域 | 行为 |
|---|---|---|
| `⌘K` / `Ctrl+K` | 全局 | 打开/聚焦顶部全局搜索（复用 `command.tsx` 的 CommandPalette 模式） |
| `/` | 笔记本页（焦点不在输入框时） | 聚焦对话输入框 |
| `Esc` | 弹层/对话框/预览卡 | 关闭最上层弹层；无弹层时清空搜索、取消输入框焦点 |
| `⌘↵` / `Ctrl+↵` | 对话输入框 | 发送（Enter 换行，与主流 IM 反置可在设置中切换） |
| `↑` | 对话输入框为空时 | 调出上一条发送的问题重新编辑 |
| `⌘B` | 笔记本页 | 折叠/展开左栏（Sources） |
| `⌘.` | 笔记本页 | 折叠/展开右栏（Studio） |
| `Space` | 底部播放器获得焦点时 | 播放/暂停 |
| `← / →` | 播放器焦点时 | 快退/快进 15s |
| `?`（Shift+/） | 全局 | 打开快捷键速查弹层 |

规则：

- 输入框、编辑器聚焦时，`/`、`?`、`Space` 等单字符快捷键不生效。
- 所有快捷键在速查弹层和对应按钮 tooltip 中标注（如「发送 ⌘↵」）。
- 列折叠已有点击实现（`frontend/src/components/notebooks/CollapsibleColumn.tsx:31`），快捷键复用同一 `onToggle`。

---

## 6. 动效规范

### 6.1 时长与缓动

| 级别 | 时长 | 缓动 | 适用 |
|---|---|---|---|
| 微交互 | 100–150ms | `ease-out` | hover 变色、toggle、按钮 active、图标按钮 |
| 组件级 | 200–250ms | `cubic-bezier(0.16, 1, 0.3, 1)`（easeOutExpo 近似） | chip 进出、卡片进出、toast、popover |
| 面板级 | 250–300ms | 同上 | 列折叠展开、tab 内容切换、上下文进度条 |

> 现有代码已用 `transition-all duration-150`（`CollapsibleColumn.tsx:38`），与本规范微交互档一致，继续沿用。

### 6.2 动效清单（只给这些元素做动效，其余不做）

- **列折叠/展开**：宽度 250ms + 内容 150ms 延迟淡入；折叠态竖排文字不旋转动画。
- **卡片进出**：新增卡片（来源添加完成、播客生成完成）fade + 上移 8px，250ms；列表内 stagger 60ms。
- **进度条**：宽度/百分比 300ms `ease-out`，只前进不跳变。
- **toast**：右下角滑入（translateY 16px → 0 + fade），250ms。
- **popover/预览卡**：fade + 4px 位移，150ms。
- **tab 选中胶囊**：`layoutId` 位移 200ms。
- **不做**动效：整页跳转、hover 阴影渐变超过 150ms、任何循环呼吸灯（思考中三点除外）。

### 6.3 性能约束

- 只动 `transform` 与 `opacity`；禁止动画触发 layout（宽度动画用 `scaleX` 或固定两档 class 过渡，进度条除外——进度条允许 width，频率低）。
- 长列表（来源 > 50 条）不做 stagger，直接整体淡入。

---

## 7. Toast / 通知规范

基座：sonner（`frontend/src/components/ui/sonner.tsx`），全局唯一 Toaster，位置 `bottom-right`（避开底部播放器，播放器展开时 toast 上偏移 72px）。

| 类型 | 用法 | 时长 | 示例文案 |
|---|---|---|---|
| success | 后台任务完成、保存成功 | 3s | 播客已生成，可在右侧收听 |
| error | 操作失败且需用户知晓 | 5s，附「重试」action | 开关状态保存失败 · 重试 |
| info | 状态变更确认 | 2.5s | 已将「{来源名}」移出上下文 |
| warning | 接近限额等非阻断问题 | 4s | 上下文窗口已用 80% |

规则：

- 带 action 的 toast（重试/撤销/查看）必须可键盘聚焦，action 按钮为焦点首站。
- 同类 toast 2s 内合并（「已保存」不刷屏）；错误 toast 不合并、不自动覆盖。
- 页面内已有行内反馈的（如卡片内进度）**不再发** toast，避免双通道噪音；toast 只用于「发生在别处」的结果（后台任务完成、保存失败）。
- 通知不打断屏幕阅读器：toast 容器 `role="status"`（错误用 `role="alert"`）。

---

## 8. 可访问性（a11y）

### 8.1 焦点管理

- 焦点环统一：`ring-2 ring-indigo-600 ring-offset-2`，仅 `:focus-visible` 出现（鼠标点击不显示）。
- 打开对话框/抽屉：焦点进入第一个可交互元素；关闭：焦点**回到触发元素**。
- 引用预览卡、快捷键弹层：Esc 关闭，焦点返回触发的角标/按钮。
- 三栏折叠后，被折叠栏内的可交互元素移出 Tab 序（`display:none`，非仅视觉隐藏）。

### 8.2 键盘可达

- 所有交互元素（卡片、chip、toggle、tab、波形进度）均可 Tab 到达、Enter/Space 激活；禁止 `div onClick` 裸奔——用 `<button>` 或补 `role="button" tabIndex={0}` + 键盘事件。
- toggle 用原生 switch 语义：`role="switch" aria-checked`（Radix Switch 自带）。
- tab 列表遵循 ARIA Tabs：`role="tablist/tab/tabpanel"`，方向键导航。

### 8.3 对比度（WCAG AA：正文 ≥ 4.5:1，大字号/图标 ≥ 3:1）

- `indigo-600 #4F46E5` 白字：对比度 ≈ 6.0:1，**过 AA**（正文可用）。
- `indigo-600` 文字配 `indigo-100 #E0E7FF` 底：≈ 5.2:1，过 AA。
- `gray-400 #9CA3AF` 白底：仅 2.8:1，**不得用于正文/状态文字**，仅限占位符与纯装饰；次要说明文字最低用 `gray-500 #6B7280`（4.8:1）。
- 进度条、波形等非文字信息 ≥ 3:1：`indigo-600` on `indigo-100` 满足。

### 8.4 aria-label 要求

- 图标按钮必须有 `aria-label`：发送按钮 `aria-label="发送消息"`，复制 `aria-label="复制回答"`，关闭播放器 `aria-label="关闭播放器"`。文案随语言包走（`a11y.send` / `a11y.copy` / `a11y.closePlayer` 等 key）。
- 角标引用：`aria-label="引用 1：{来源标题}"`。
- 上下文进度条：`role="progressbar" aria-valuenow={12400} aria-valuemax={32000} aria-label="上下文窗口用量"`。
- 四阶段进度：每格 `aria-label="阶段 3：语音合成，进行中 45%"`。
- 现有 `CollapsibleColumn.tsx:42` 的 `aria-label={\`Expand ${collapsedLabel}\`}` 硬编码英文，需改为 i18n key（`a11y.expandColumn`）。

### 8.5 减少动效 `prefers-reduced-motion`

全局 CSS 兜底层（加在 `globals.css`）：

```css
@media (prefers-reduced-motion: reduce) {
  *, *::before, *::after {
    animation-duration: 0.01ms !important;
    transition-duration: 0.01ms !important;
  }
}
```

- 功能等价不缺失：进度条仍更新数值（瞬变），toast 仍出现（无滑入），tab 仍切换（无胶囊滑动）。
- 「思考中」三点动画降级为静态「思考中…」文字。
- 打字流式渲染不受影响（那是数据更新，非装饰动效），但自动滚动跟随在 reduce 模式下改为不自动滚动。

---

## 附：实施依赖清单

1. 新增 `frontend/src/components/ui/switch.tsx`（Radix Switch，§1.3）。
2. `globals.css` 增加 indigo 主题变量、骨架 shimmer keyframes、reduced-motion 兜底（§6、§8.5）。
3. `CollapsibleColumn.tsx:42/54/83` 三处英文 aria-label/tooltip 文案改 i18n（§8.4）。
4. 快捷键 hook（§5）新建 `useGlobalShortcuts`，挂到 `(dashboard)` 布局。
5. sonner Toaster 增加 `offset`/`position` 配置以避开底部播放器（§7）。
