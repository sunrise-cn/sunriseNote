# 设计方案评审总结

> 评审对象：[`../redesign-plan.md`](../redesign-plan.md)（整体设计与代码改造方案）
> 评审材料：[`../feature-inventory.md`](../feature-inventory.md)、[`../draft/`](../draft/)、[`../mockups/`](../mockups/)
> 评审文档：三路独立评审，结论均经评审者亲自读码验证
>
> - [01 · 前端可行性与成本](./01-frontend-feasibility.md)
> - [02 · 后端与 API 影响](./02-backend-impact.md)
> - [03 · 风险与回归](./03-risk.md)

---

## 1. 总结论

**有条件可行 —— 设计方向与方案骨架成立，按现状文本直接实施不可控；完成 §2 的修正后即可动工。**

三路评审一致认为：

- 设计稿与代码现状的映射基本准确（37 项关键声明抽核，32 项属实）；
- **「零后端改动」成立**，所有降级方案可落地；
- 无不可解的技术死结。

但必须修正 1 处设计错误、1 处事实错误、若干处方案内部冲突与遗漏（见 §2），并把工作量预期从 **16–22 人日修正为 24–30 人日**（三路独立估算收敛于此区间）。

## 2. 动工前必须修正的问题（方案勘误）

### P0 — 不修就会做错

| # | 问题 | 出处 | 修正 |
|---|------|------|------|
| E-1 | **PlayerBar 挂载点错误**：方案把全局播放器挂进 `AppShell`，但 AppShell 每页各自引入、路由切换即卸载，`<audio>` 必被销毁，「跨路由播放不中断」必然失败 | review-01 | 改挂 `frontend/src/app/(dashboard)/layout.tsx`（ModalProvider/CommandPalette 所在的全局层） |
| E-2 | **「转录中 {p}%」复用的是死代码字段**：后端没有任何地方产出 `processing_info.progress`（`sunrise_note/domain/notebook.py:398-424`、`api/routers/sources.py:266-270` 均无），照抄会做出永不渲染的进度条 | review-02 | 处理中状态改**不确定态进度条**；百分比进度依赖后端增强 E2（见 §4） |
| E-3 | **plan 与 inventory 去向映射大面积冲突未清账**：色点、sources/播客/设置 drawer 化、搜索并入 ⌘K 等 8+ 条，inventory §5 与 plan §3 互相矛盾，实施者拿错文档会大面积返工 | review-03 | 以 **redesign-plan + mockups 为唯一准绳**；inventory §5 冲突条目标注作废（本文即裁决） |

### P1 — 不修会返工或破测试

| # | 问题 | 出处 | 修正 |
|---|------|------|------|
| E-4 | Tailwind v4 暗色机制误判：`dark:` 工具类当前跟随系统媒体查询而非 `.dark` class，缺 `@custom-variant dark` 一行 | review-01 | B0 批补 `@custom-variant dark` |
| E-5 | 「组件零改动换肤」不成立：27 个 tsx 文件含字面色类（`SourceCard.tsx:57-59` blue 系、`EpisodeCard.tsx:427-429` red 系等），需逐处改类名 | review-01 | 单独立项认领（估 1–1.5 人日） |
| E-6 | 功能遗漏：`AddExistingSourceDialog` 方案零提及；笔记批量「全部加入/排除」及默认值记忆字段（#223/#915）无承接，且其回归网 `source-context.test.ts` 未进测试清单 | review-03 | 补入方案 §3.2 与 §7 测试清单 |
| E-7 | 「Switch 开默认 full」与现状 `includedMode()` insights 优先矛盾（被 `source-context.test.ts:15-17` 锁定）；「恢复上次模式」的 lastMode 存储缺失 | review-03 | 改为「开=insights 优先（同现状）」；lastMode 存 localStorage |
| E-8 | i18n 门禁硬冲突：`locales/index.test.ts:36-67` 有 Unused Key Detection，「预留 key」策略直接打红 | review-03 | key 随代码同步增删，不预留 |
| E-9 | 智能落地（`/` 直进最近笔记本）需把两个 server redirect 改 client 组件，loading/闪屏处理未展开 | review-01 | 方案补实现路径（client gate 组件 + 骨架屏） |

### P2 — 建议吸收

- `PodcastInlineCard` 与 `PodcastProgressCard variant="inline"` 合并，省 1 个组件（review-01）。
- `ContextSwitch` 新写 15 行优于原地重写 `ContextToggle`（review-01）。
- `ContextMeter` 的「X / 32,000」是分子（tiktoken 估算）×分母（常量表）双重估算，呈现上弱化为「约/估算」（review-02）。
- `GET /podcasts/episodes` 无分页且 N+1 查状态，Studio 列表只能客户端分页（review-02）。
- 搜索结果分组计数 badge 不是真实总数（`search.py:45-49`），UI 不显示精确总数（review-02）。
- 运行时：PlayerBar blob URL revoke 时机、同集音频双下载防护、15s 轮询预算、`mobileActiveTab` 进 persist 的行为变更声明、`sn.lastNotebookId` 与 recent-store 双事实源合并（review-03）。
- plan 引用 mockup 文件名补序号前缀（`03-notebooks-list.png` 等）（review-03）。

## 3. 改造成本重估

| 批次 | 内容 | 方案原估 | 评审修正 |
|------|------|---------|---------|
| B0 | 地基（token 换肤 + @custom-variant + 字面色类清理 + Switch 组件） | 1–2 | 2.5–3.5 |
| B1 | 顶栏 + tabs + 外壳（含智能落地） | 3–4 | 3–4 |
| B2 | 三栏改造（引用角标需动 ReactMarkdown 渲染管线，非「加个函数」） | 4–5 | 6–8 |
| B3 | Studio + 播放器 | 3–4 | 3.5–4.5 |
| B4 | 其余 9 页（api-keys 1448 行拆分） | 4–5 | 6–7 |
| B5 | i18n（14 locale）+ 全站走查打磨 | 2–3 | 3–4 |
| **合计** | | **16–22** | **24–30** |

结论：成本不算「低」，但属于一次性换肤+重构的正常量级；无更省的替代路径（评审确认组件拆分合理，仅有 2 处可再省约 1 人日，已计入）。

## 4. 前后端改动判定

**判定：前端改造即可完成全部设计；后端零改动可行，但有 2 处 UI 承诺需降级**（E-2 转录百分比改不确定态、播客进行中仅不确定进度）。

若允许最小后端增强，性价比排序（详见 review-02 §四）：

| # | 增强 | 工作量 | 解锁 |
|---|------|--------|------|
| BE-1 | episode 落 `notebook_id`（队列边界目前直接丢弃，**历史不可回溯，越拖越亏**） | 0.5–1 人日 | Studio 按笔记本过滤播客 |
| BE-2 | command 表加 `progress` JSONB + 流水线写入 | ~1 人日 + podcast-creator 插桩另计 | 转录百分比、播客四阶段真进度 |
| BE-3 | 来源字数/页数元数据 | 0.5–2 人日 | 来源卡元信息行 |

## 5. 用户裁决（已定）

1. **后端策略：严格零后端** —— 通过砍掉/简化降级功能实现，不做 BE-1/BE-2/BE-3。功能处置清单：
   - **砍掉**（不做）：赞/踩按钮、顶栏分享按钮、引用页码定位、笔记 tags、播客搜索分组、来源页数/时长元信息、输入框斜杠命令（Studio 有「生成播客」入口）、笔记本 emoji（用固定图标）、顶栏主题色点
   - **保留但简化**（纯前端，不依赖后端）：播客「生成中」进度卡改不确定态（完成时四阶段一次点亮）；Studio 播客列表显示全部集并诚实标注（不按笔记本过滤）；来源处理中改不确定态进度条（无百分比）；上下文窗口分母用前端模型常量表并加「约」；追问建议 chips 用前端模板启发式
   - 待用户最终确认：以上「保留但简化」5 项是否同意保留（评审建议保留，均为核心反馈交互）
2. **设置页：保持「手动保存」**（不做即时保存，不改变现有行为语义）
3. **移动端 tab 不记忆**：刷新即回默认 tab，mobileActiveTab 不进 persist
4. **页面铺满与适配**：所有页面内容铺满视口（网格 auto-fill、表单页拉伸，取消居中小容器）；实现时必须做响应式——≥1440 完整三栏 / 1024–1439 紧凑三栏（右栏默认折叠）/ 768–1023 对话满宽+左右抽屉 / <768 单栏三 tab；多档分辨率与浏览器走查纳入验收

## 6. 交付物索引

- 功能基线：[`../feature-inventory.md`](../feature-inventory.md)（15 路由 / 25+ 弹层 / 21 组 API / 85 条去向映射）
- 设计方案：[`../redesign-plan.md`](../redesign-plan.md) + 本文勘误（§2 效力高于 plan 原文）
- 设计稿：[`../mockups/`](../mockups/)（11 张 PNG + 10 个 HTML 源文件）
- 评审明细：[`./01-frontend-feasibility.md`](./01-frontend-feasibility.md) / [`./02-backend-impact.md`](./02-backend-impact.md) / [`./03-risk.md`](./03-risk.md)
