# 评审 02 · 后端与 API 影响

> 评审对象：`my_doc/switch-UI/redesign-plan.md`（重点 §6「前后端改动判定与降级方案」及 §3 中所有涉及数据来源的声明）
> 评审视角：后端与 API 影响。所有关键声明均已对照 `api/`、`sunrise_note/`、`commands/`、`frontend/src/lib/` 代码逐条核实，行号以当前工作区为准。
> 评审日期：2026-07-22

---

## 一、总体结论

**「零后端改动」结论整体成立**：§6 所列 API 缺口（token 统计已有、播客阶段进度拿不到、episode 无 notebook_id、来源元信息缺失、无反馈/分享/播客搜索接口）逐项核实全部属实，且降级路径均不依赖新接口即可落地。**但方案存在 1 处实质性事实错误与 2 处 understatement**：

1. **实质性错误**：§3.1(b)7 声称「转录中 {p}%」进度条可「数据复用 `SourceCard.tsx:389-404` 的 `processing_info.progress` 轮询」——经核实，**后端任何代码路径都不会写入 `processing_info.progress`**，该进度条是现网死代码，照抄会做出一个永不渲染的百分比条（详见验证表 V2）。
2. **Understatement**：§6.1 称「commands 接口有 `progress` 字段但播客流水线未写入」——只说对了半截。实际上 command 表根本没有 `progress` 列、队列层没有任何进度写入 API，接口里的 `progress` 字段是恒为 null 的空壳。这不改变「降级」结论，但意味着未来升级成本高于方案暗示（需迁移 + 队列 API + 流水线插桩三层）。
3. **Understatement**：§6.2 未指出 `notebook_id` 在队列提交边界即被丢弃（不进 command args），**历史与新生成的 episode 均无法事后回溯关联**——这提高了「episode.notebook_id 落库」这一后端增强的紧迫性。

结论：方案可按「零后端改动」执行，但必须先修正 §3.1(b)7 的进度条口径（改不确定态或标注为待后端项）；建议把「episode.notebook_id」作为最高优先级后端 issue 立即排期，避免关联数据持续流失。

---

## 二、逐项验证表

### V1. 上下文 token 统计「真已有」——属实 ✅

| 项 | 内容 |
|---|---|
| 方案判定 | token 数来自 `buildContext`（`useNotebookChat.ts:163-172`），G2 目标无需后端改动 |
| 代码证据 | 后端 `POST /chat/context` 返回 `token_count`/`char_count`：`api/routers/chat.py:421-521`（响应模型 `:85-88`，tiktoken 估算 `:512-514`，fallback `char_count//4` 于 `:517`）；前端类型 `frontend/src/lib/types/api.ts:234-241`；前端调用与落 store `frontend/src/lib/hooks/useNotebookChat.ts:163-172`（`:169-170` setTokenCount/setCharCount） |
| 我的结论 | **属实**。数据链路完整可用。两点提醒：(a) 该 token 数是**估算值**（tiktoken 对全部内容计数，与所选模型的真实 tokenizer 未必一致；无 tiktoken 时退化为字符数/4）；(b) `buildContext` 每次调用都全量拉取并拼接上下文内容（`chat.py:426-506`），方案 R3 的 500ms 防抖是必要的，不是可选项 |

### V2. 播客四阶段进度「真拿不到」——属实，且缺口比方案所述更深 ⚠️

| 项 | 内容 |
|---|---|
| 方案判定 | §6.1：episode 仅有粗粒度 `job_status`（`types/podcasts.ts:1-9`）；commands 接口有 `progress: Dict` 字段（`api/routers/commands.py:27-34`）但播客流水线未写入阶段信息 |
| 代码证据 | (a) 接口字段存在：`api/routers/commands.py:34` `progress: Optional[Dict[str, Any]]`，`api/podcast_service.py:132` 透传；(b) **但 command 表无 progress 列**：`sunrise_note/database/migrations_pg/versions/b08afa18ccf0_add_commands_table.py:23-35`（仅 id/app/command/args/context/status/result/error_message/created/updated）；(c) 队列层 `CommandResult` 无 progress 字段：`sunrise_note/database/pg_commands.py:52-57`，`_update_command_status` 只写 status/result/error_message：`:253-265`；(d) 播客流水线 `commands/podcast_commands.py:69-300` 全文无进度写入，`create_podcast` 是单次阻塞调用 `:247-254`；(e) 上游库 podcast_creator 0.12.0 **无进度回调**（`.venv/.../podcast_creator/core.py`、`graph.py`、`nodes.py` grep `progress`/`callback` 零命中） |
| 我的结论 | **「拿不到」属实，且比方案所述更深**：`progress` 接口字段是恒 null 空壳，即使流水线想写也无写入通道。§6.1 的降级方案（indeterminate + 完成态推断）是当前唯一务实选择，成立。但方案 §8/§6.0 把「播客阶段进度上报」列为普通独立 issue，低估了成本——真实百分比需要改 podcast_creator 库（或 vendor fork），不可控；阶段级粗进度需「迁移 + 队列写入 API + 流水线插桩」三层（见 §四 E2） |

**关联发现（方案的实质性错误）**：§3.1(b)7 承诺来源卡片「转录中 {p}%」进度条，依据是复用 `SourceCard.tsx:389-404` 的 `processing_info.progress`。经核实：

- `processing_info` 的两个生产者都不产出 `progress` 键：状态端点经 `Source.get_processing_progress()`（`sunrise_note/domain/notebook.py:398-424`，返回 `{status, started_at, completed_at, error, result}`），列表端点内联构造（`api/routers/sources.py:266-270`，仅 started_at/completed_at/error）；
- `commands/source_commands.py` 全文无 `progress` 写入（grep 零命中）；`sunrise_note/` 全包无 `"progress"` 键写入；
- 因此 `SourceCard.tsx:389` 的 `typeof statusData?.processing_info?.progress === 'number'` 永为 false，**该进度条是现网死代码**。轮询机制本身存在且可用（`useSourceStatus` 2s 轮询，`frontend/src/lib/hooks/use-sources.ts:234-240`），方案必须将「转录中 {p}%」降级为「处理中」不确定态，或明确标注依赖后端 E2 增强——否则交付物与 mockup 不符且无人会发现为什么。

### V3. episode「真的无 notebook_id」——属实，且关联在队列边界即丢失 ✅⚠️

| 项 | 内容 |
|---|---|
| 方案判定 | §6.2：`listEpisodes()` 返回全部集，`PodcastEpisode` 无 `notebook_id`（`types/podcasts.ts:52-65`）；生成请求已支持 `notebook_id`（`:72`）但列表不可按笔记本过滤 |
| 代码证据 | 领域模型 `sunrise_note/podcasts/models.py:201-226`（字段：name/episode_profile/speaker_profile/briefing/content/audio_file/transcript/outline/command，无 notebook_id）；响应模型 `api/routers/podcasts.py:19-31`（无）；前端类型 `frontend/src/lib/types/podcasts.ts:52-65`（无）、生成请求含 `notebook_id?: string`（`:72`）✓；后端入口接收 `notebook_id`（`api/podcast_service.py:19,41`） |
| 我的结论 | **属实**。方案未指出的关键细节：`notebook_id` 仅用于取内容（`api/podcast_service.py:58-71`），随后**被丢弃**——`command_args`（`:79-85`）与 `PodcastGenerationInput`（`commands/podcast_commands.py:51-56`）都不含它。后果：(a) 历史 episode 无法从 command args 回溯关联；(b) 每拖一天，新产生的 episode 继续丢失归属数据（§6.2 的 localStorage 本地记录只覆盖本机新生成的集，且清缓存/换浏览器即失效）。另外 `GET /podcasts/episodes` 无分页参数（`api/routers/podcasts.py:86-141`），「前端按笔记本过滤」即便将来有字段，集数大时也应有服务端过滤 |

### V4. 来源元信息（页数/字数/时长）「列表接口真的没有」——属实 ✅

| 项 | 内容 |
|---|---|
| 方案判定 | §6.3：`SourceListResponse`（`types/api.ts:21-39`）只有 `embedded_chunks`、`insights_count`，无页数/时长/字数 |
| 代码证据 | 前端类型 `frontend/src/lib/types/api.ts:21-39` ✓；后端模型 `api/models.py:352-366`（id/title/topics/asset/embedded/embedded_chunks/insights_count/created/updated/file_available/command_id/status/processing_info）✓；列表 SQL 只取 asset/created/title/updated/topics/command + insights/embedding 聚合（`api/routers/sources.py:196-244`） |
| 我的结论 | **属实**。补充两个相关事实：(a) 列表视图中 `embedded_chunks` 恒为 0（`api/routers/sources.py:290` 硬编码 `# Not needed in list view`），方案的 row 卡片不依赖该值，无影响，但若未来想在列表显示 chunk 数需注意；(b) 字数是最易补的元信息——`full_text` 已落库，服务端计算零迁移成本；页数/时长需在 ingest 时从 content-core 提取落库，成本更高（见 §四 E3） |

### V5. 追问建议 / 赞踩 / 分享 / 播客搜索「确实无接口」——属实 ✅

| 项 | 内容 |
|---|---|
| 方案判定 | §6.4 无反馈存储与接口；§6.5 无分享/权限模型；§6.6 附表追问建议无接口、播客搜索仅前端标题过滤 |
| 代码证据 | 全 `api/` 目录 grep `feedback\|thumb\|like\|dislike\|share\|suggest\|follow.?up`：无任何相关端点（仅命中无关词如 `shared_source_count`、`likely_subtags`）；搜索仅覆盖 source/note：`api/routers/search.py:29-43`（`search_sources`/`search_notes` 两个布尔，domain `text_search`/`vector_search` 同样只查 source/note）；`api/routers/` 目录 21 个 router 无 podcast 搜索端点；`frontend/src/lib/api/` 亦无对应模块 |
| 我的结论 | **属实**，四项均无后端支撑。另外注意 `SearchResponse.total_count` 是 `len(results)`（`search.py:45-49`），即被 `limit` 封顶后的条数而非真实总数——方案 §3.5.3 的分组计数 badge 与「查看全部 →」若直接引用该值会虚低，建议 badge 文案用「N+」或按分组内条数渲染 |

### V6. 其余涉及后端的方案声明抽查

| 方案声明 | 核实结果 |
|---|---|
| §1.3「现状 `chatApi.sendMessage` 非流式」 | ✅ `frontend/src/lib/api/chat.ts:50-51` 注释与实现均为同步 POST；流式仅存在于 source chat（`api/routers/source_chat.py`）与 ask（`search.py:61-110`） |
| §3.1(d)16「`GeneratePodcastDialog` 支持 `notebook_id` 预填（类型已支持）」 | ✅ 前后端均已支持（`types/podcasts.ts:72`、`api/podcast_service.py:19,41`），纯前端接线 |
| §3.6.3 播放走鉴权 fetch → blob URL（自 `EpisodeCard.tsx:150-205` 抽取） | ✅ 音频端点 `GET /podcasts/episodes/{id}/audio` 返回 `FileResponse`（`api/routers/podcasts.py:190-212`），经密码中间件鉴权，前端 blob 方案与后端零改动兼容 |
| §7.1「后端 pytest 不动、零回归」 | ✅ 合理：本方案不触碰 `api/` 与 `sunrise_note/`，现有测试面无受影响路径 |

---

## 三、降级方案评估（§6.1–§6.6 逐条）

| 降级项 | 是否成立 | 评估 |
|---|---|---|
| §6.1 播客进度 → indeterminate + 字段推断勾选 | **成立** | 当前唯一务实选择。`outline`/`transcript`/`audio_url` 只在 `create_podcast` 返回后一次性写入（`podcast_commands.py:256-263`），故「过程中长时间停在大纲✓」不会发生——实际是从零勾选直接跳到全亮，方案自述影响比真实表现略保守，可接受。建议进度卡阶段行在 `running` 期间干脆只显示一个脉冲态，避免「假勾选」 |
| §3.1(b)7 来源「转录中 {p}%」 | **不成立（方案错误）** | 见 V2 关联发现：`processing_info.progress` 后端从不产出，照抄会得到永不渲染的死 UI。必须改为不确定态文案（「处理中…」复用现有 `statusData.message`，`sources.py:762-774` 已有分状态文案），或显式依赖 E2 |
| §6.2 Studio 显示全部集 + localStorage 关联 | **成立，有残留风险** | (a) localStorage 跨浏览器/清缓存失效，方案已披露「仅本机生成过的集能正确归类」，底线达到；(b) 「全部播客 {count}」计数会混入他笔记本的集，文案已明示，可接受；(c) 生成提交后到 episode 出现在列表之间存在窗口期（episode 记录在命令开始执行时才创建，`podcast_commands.py:216-229`），PodcastInlineCard 的数据源需覆盖「已提交未建档」状态，建议用 job_id 轮询 `/podcasts/jobs/{job_id}` 兜底 |
| §6.3 来源元信息 → 类型 · 相对时间 | **成立** | 无误导，信息密度损失已如实披露 |
| §6.4 赞踩 → 仅 toast | **成立但建议收紧** | 「假按钮」是双刃剑：可获得点击意向信号，但无持久化意味着信号落不了地。文案不暗示「已记录」的约束正确；更稳妥的做法是点击 toast 写明「反馈功能即将推出」，或直接不渲染按钮。尊重方案选择，标注为产品决策点 |
| §6.5 分享 → 仅复制链接 | **成立** | 同部署实例 + 已登录才可用的限制已如实说明；密码中间件下单实例语义自洽 |
| §6.6 上下文窗口前端常量表 | **成立，注意误差叠加** | 分子（token_count）本身是估算（V1），分母（窗口）是前端常量表，比值「X / 32,000」是双重估算。>85% 变 amber 的阈值设计合理，能吸收误差；建议文案用「约 X」弱化精确感 |
| §6.6 播客搜索 → 前端标题过滤 | **成立** | `listEpisodes` 本就全量拉取（无分页），前端过滤零额外成本；集数大时与 V3 的服务端过滤/分页一并解决 |
| §6.6 页码 locator 不显示 / 追问启发式 / tags 徽标 | **成立** | 均无数据支撑、无假入口，符合「不假装」原则 |

**降级方案总体评价**：除「转录中 {p}%」一处外，全部降级路径成立且遵守了「不假装有数据」的纪律（draft/10 R5），多数残留影响已在方案中如实披露。

---

## 四、后端增强建议（若允许最小改动，按性价比排序）

### E1 · episode.notebook_id 落库（约 0.5–1 人日）——最高优先级

- **改法**：① Alembic 迁移：`episode` 表加 `notebook_id Text NULL`；② `sunrise_note/podcasts/models.py:201-226` `PodcastEpisode` 加字段；③ `commands/podcast_commands.py:51-56` `PodcastGenerationInput` 加 `notebook_id: Optional[str]`，`:216-228` 建档时写入；④ `api/podcast_service.py:79-85` `command_args` 透传；⑤ `api/routers/podcasts.py:19-31` 响应模型加字段，`/podcasts/episodes` 加 `?notebook_id=` 过滤参数（顺带解决无分页问题中的过滤一半）。
- **收益**：§6.2 的 localStorage hack 与归属误导整体消除，Studio「播客」tab 从「全部集 + 文案解释」升级为真实按笔记本过滤——这是 mockup 的核心心智（工作台 = 当前笔记本）。
- **紧迫性**：每延迟一天，新 episode 的归属数据就继续丢失（V3），且无法回溯。即使本方案零后端改动，此 issue 应在 UI 上线前排期，让新生成的集从第一天起带归属。

### E2 · 命令队列 progress 地基（地基约 1 人日；生产者各 0.5–1 人日）——一地基解锁两特性

- **改法**：① 迁移：`command` 表加 `progress JSONB NULL`；② `sunrise_note/database/pg_commands.py` 加 `update_command_progress(command_id, progress: dict)`（合并写，复用 `_update_command_status` 的 UPDATE 路径 `:253-265`），`CommandResult`（`:52-57`）与 `get_command_status`（`:375-389`）带出该字段；③ 此时 `api/routers/commands.py:34` 与 `api/podcast_service.py:132` 的空壳字段自动生效，无需再改。
- **生产者写入（按需分期）**：(a) 来源处理：`commands/source_commands.py` 在处理节点写 `{"percent": p}`，直接救活 `SourceCard.tsx:389-404` 的既有死代码与方案「转录中 {p}%」；(b) 播客：`commands/podcast_commands.py` 在阶段边界写 `{"stage": "outline|transcript|tts|mix", "percent": 粗估值}`——注意 `create_podcast` 是单次阻塞调用（`:247-254`）且 podcast_creator 无回调，**真实阶段内百分比需给上游库加回调或 vendor 修改，工作量不可控**，建议先写「配置完成 10% → 生成中 10-90% 时间插值 → 完成 100%」的粗进度。
- **收益**：G3「所有长任务进度在场」从降级态升级为真进度；§3.1(b)7 与 §6.1 两个降级同时解除。

### E3 · 来源字数统计（约 0.5 人日；页数/时长另计 1–2 人日）——按需

- **改法（字数）**：`api/models.py:352-366` `SourceListResponse` 加 `word_count: Optional[int]`，列表 SQL（`api/routers/sources.py:196-244`）用 `length(s.full_text)` 或 ingest 时落列——零迁移方案是查询期 `length()`，量大后再物化。
- **页数/时长**：需在 `commands/source_commands.py` 处理完成时从 content-core 结果提取 metadata 落 `source` 表新列（迁移 + 写入 + 响应透出），约 1–2 人日；且对存量数据需要回填或容忍为空。
- **收益**：§6.3 降级部分解除，来源卡片信息密度对齐 mockup。优先级低于 E1/E2——元信息是「锦上添花」，归属与进度是「功能真伪」。

**明确不建议纳入最小改动的项**：消息反馈表、分享/权限模型——二者都是完整子系统（表设计 + 权限语义 + 多端一致性），不属于「最小改动」，维持方案的独立 issue 定位。

---

## 五、风险点

| # | 风险 | 等级 | 说明与建议 |
|---|---|---|---|
| B1 | 「转录中 {p}%」照抄死代码 | **高** | 见 V2：不改方案则交付物此处必然与 mockup 不符。改法二选一：改不确定态（零成本）或依赖 E2(a) |
| B2 | episode 归属数据持续流失 | **高** | 见 V3：notebook_id 不过队列边界，历史不可回溯。E1 越晚做，localStorage hack 的生命周期被迫越长 |
| B3 | ContextMeter 数值双重估算 | 中 | 分子 tiktoken 估算（可退化 char/4）× 分母前端常量表（V1、§6.6）。阈值告警设计可吸收，但「X / 32,000 tokens」的精确呈现方式建议弱化 |
| B4 | `buildContext` 全量重算成本 | 中 | 每次调用全量拉取拼接上下文（`chat.py:426-506`），左栏每拨一次 Switch 触发一次。方案 R3 防抖必须落实；笔记本来源多/全文大时是真实延迟源 |
| B5 | `/podcasts/episodes` 无分页 | 中 | 全量拉取（`podcasts.py:86-141`），且每集串行 `get_job_detail()`（`:101-107`）是 N+1 查询。集数增长后播客中心与 Studio 首屏都会变慢；E1 顺带加过滤参数可缓解 |
| B6 | 搜索 `total_count` 语义偏差 | 低 | `len(results)` 被 limit 封顶（`search.py:45-49`），分组计数 badge 勿当真实总数用 |
| B7 | 播客「已提交未建档」窗口期 | 低 | episode 记录在命令执行开始时才创建（`podcast_commands.py:216-229`），PodcastInlineCard 需用 job_id 轮询兜底，否则生成后短暂「消失」 |
| B8 | 赞踩假按钮的信任成本 | 低 | 见 §三 §6.4 行；建议 toast 文案明确「即将推出」 |

---

## 附 · 核实范围与未覆盖项

- 已通读：`api/routers/{commands,podcasts,search,sources,chat}.py`、`api/{podcast_service,models}.py`、`commands/{podcast_commands,source_commands}.py`、`sunrise_note/{podcasts/models.py,domain/notebook.py(部分),database/pg_commands.py,database/migrations_pg/versions/(command 表相关)}`、`frontend/src/lib/{types/podcasts.ts,types/api.ts,api/chat.ts,api/podcasts.ts,hooks/useNotebookChat.ts(部分),hooks/use-sources.ts(部分),components/sources/SourceCard.tsx(部分)}`。
- 未逐项核实（与本视角无关或低风险）：§3 各页纯前端布局声明、i18n 流程、persist 迁移、`EpisodeCard.tsx:150-205` 音频抽取的具体行号（仅确认了端点与鉴权方式兼容）。
- podcast_creator 为 `.venv` 内 0.12.0 版第三方包，结论基于其源码 grep；若项目可升级该库获得进度回调，E2(b) 的成本结构会改变。
