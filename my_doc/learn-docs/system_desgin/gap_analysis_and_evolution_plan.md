# 对比分析与进化方案：Sunrise Note vs. gpt-QA.md

> **说明**：本文档基于项目早期采用 SurrealDB 时编写，当前项目已迁移至 PostgreSQL + pgvector。文中涉及的 SurrealDB 具体命令与端口等内容仅作历史参考。


> 本文将 `gpt-QA.md` 中提出的 NotebookLM 设计要点与 Sunrise Note 的真实实现逐条对比，找出项目当前欠缺的能力，并给出可落地的进化方案（含优先级、改动范围、关键文件）。

---

## 1. 对比总表

| gpt-QA.md 要点 | 理想状态 | Sunrise Note 现状 | 差距等级 |
|---------------|---------|------------------|---------|
| **LLM 结果缓存** | 相同 notebook + 问题复用答案 | ❌ 无缓存 | 🔴 高 |
| **小模型前置** | 意图分类/摘要/引用校验用小模型 | ❌ 无小模型分流 | 🔴 高 |
| **上下文压缩** | source-level → chunk-level → rerank → budget | ⚠️ 只有 chunk vector search，无 reranker | 🟡 中 |
| **流式返回** | 先返回再后台 citation 校验 | ✅ Ask 已 stream，但无后台 citation 校验 | 🟡 中 |
| **LLM Gateway** | 统一限流/超时/重试/fallback/预算 | ⚠️ ModelManager 仅基础路由，无统一治理 | 🔴 高 |
| **LLM fallback** | 主模型失败→次级模型→返回引用片段 | ⚠️ 仅 large_context 自动切换 | 🟡 中 |
| **Embedding 异步** | 上传接口不等待 embedding | ✅ `Source.vectorize()` 提交 pg_commands (PostgreSQL-backed command queue) | 🟢 已达标 |
| **Embedding 批处理** | 64/128 chunks/batch | ⚠️ 默认 50，可配，但未利用 provider 最大 batch | 🟡 中 |
| **Embedding 去重** | file/text/chunk hash 三级去重 | ❌ 无去重 | 🔴 高 |
| **增量 embedding** | 文档更新只算 diff | ❌ `embed_source` 全量删除重算 | 🔴 高 |
| **分层 embedding** | source/section/chunk 三级索引 | ❌ 只有 chunk | 🟡 中 |
| **冷热分层** | 热/温/冷 notebook 不同索引策略 | ❌ 无 | 🟡 中 |
| **优先级队列** | query > upload > summary > audio | ⚠️ pg_commands (PostgreSQL-backed command queue) 无优先级概念 | 🟡 中 |
| **成本保护** | quota/budget/rate limit | ❌ 无用户级/实例级预算 | 🔴 高 |
| **Embedding fallback** | embedding 失败 → BM25 | ✅ `text_search` 已支持，且 `vector_search` 失败有 fallback | 🟢 已达标 |
| **多模态 ingest** | PDF/URL/音频/视频统一提取 | ✅ content-core + STT 模型配置 | 🟢 已达标 |

** legend**：🔴 高差距 = 影响成本/可用性/扩展性；🟡 中差距 = 影响质量或效率；🟢 已达标。

---

## 2. 关键差距详解

### 2.1 无 LLM 结果缓存（🔴 高）

**现状**：每次 Ask / Chat / Transformation 都直接调用模型，没有任何答案级、检索级或摘要级缓存。

**影响**：

- 用户重复询问相似问题成本翻倍；
- 预计算摘要（source summary、notebook FAQ）每次重新生成；
- 无法支撑“打开 notebook 时预加载常见问答”这类产品特性。

**进化方案**：

| 优先级 | 缓存层级 | 实现位置 | 说明 |
|-------|---------|---------|------|
| P1 | Query embedding 缓存 | `sunrise_note/utils/embedding.py` | 对相同 query 文本做 hash，缓存 embedding 向量 1~24h |
| P1 | Source summary 缓存 | `SourceInsight` 表新增 `summary_cache` 字段 | 摘要一旦生成写入 DB，按 source_version 失效 |
| P2 | Notebook-level FAQ/Study Guide 缓存 | 新增 `notebook_cache` 表 | 按 notebook_version + prompt_version 失效 |
| P2 | Ask 答案缓存 | API 层新增 Redis/内存缓存 | 需谨慎评估命中率，建议只对“常见事实性问题”开启 |

**注意**：缓存必须带 `notebook_version` / `source_version`，否则资料更新后返回过期答案。

---

### 2.2 缺少小模型前置层（🔴 高）

**现状**：所有 LLM 调用都走大模型，没有 cheap model 做前置过滤。

**影响**：

- 简单问题（如“这篇文档标题是什么？”）也调大模型；
- 无法低成本做 query rewrite、intent classification；
- citation check 缺失，引用准确性依赖 prompt engineering。

**进化方案**：

| 优先级 | 能力 | 实现位置 | 说明 |
|-------|------|---------|------|
| P1 | Intent Router | `sunrise_note/graphs/ask.py` 前新增 `intent_router` | 判断问题是 metadata/simple search/synthesis，分别走不同路径 |
| P2 | Query Rewrite & Expansion | 新增 `sunrise_note/ai/query_rewriter.py` | 用小模型改写多语言、拼写错误、指代消解 |
| P2 | Citation Validator | `ask.py` 的 `provide_answer` 之后增加小模型校验节点 | 校验 LLM 回答是否真正被检索结果支持 |
| P3 | Safety Filter | `provision_langchain_model()` 调用前 | 小模型过滤敏感/非法请求 |

**建议模型选择**：使用 `gpt-4o-mini` / `claude-3-haiku` / 本地 `qwen2.5` 作为小模型，成本远低于主模型。

---

### 2.3 无 reranker，检索质量受限（🟡 中）

**现状**：`vector_search()` 直接按余弦相似度取 top-k，没有交叉编码器重排。

**影响**：

- 向量相似度不等于“对问题最有用”；
- 长文档中可能返回多个语义相近但信息重复的 chunk；
- 缺少对 query-chunk 相关性的精细建模。

**进化方案**：

```text
原始 query
   │
   ▼
┌─────────────────┐
│ 向量召回 top 50 │  ← 扩大召回池
└────────┬────────┘
         │
         ▼
┌─────────────────┐
│ Reranker        │  ← cross-encoder（如 bge-reranker）或 LLM-based
│ 取 top 8~15     │
└────────┬────────┘
         │
         ▼
┌─────────────────┐
│ 去重/多样性过滤  │  ← Maximal Marginal Relevance (MMR)
└─────────────────┘
```

- 实现位置：`sunrise_note/domain/notebook.py::vector_search()` 之后新增 `rerank_chunks()`；
- 默认关闭，通过配置 `SUNRISE_NOTE_RERANKER_MODEL` 开启；
- 对本地部署友好：支持 HuggingFace 本地 reranker。

---

### 2.4 LLM Gateway 缺失，治理能力弱（🔴 高）

**现状**：`ModelManager` 只负责按类型选模型，`provision_langchain_model()` 没有统一重试、超时、预算、成本统计。

**影响**：

- 每个 LangGraph 节点自己处理异常，逻辑分散；
- 没有实例级/用户级 rate limit；
- 无法统计每次调用的 token/cost；
- fallback 策略简陋（仅 large_context 切换）。

**进化方案**：

建议新增 `sunrise_note/ai/llm_gateway.py`：

```python
class LLMGateway:
    async def invoke(
        self,
        prompt,
        task_type,           # chat / ask / transformation / citation
        model_id=None,
        max_tokens=None,
        timeout=60,
        fallback_models=None,
        user_id=None,        # 用于 quota
    ) -> LLMResponse:
        # 1. 检查 quota
        # 2. 选择模型
        # 3. 超时控制 + 重试
        # 4. fallback
        # 5. 记录 cost/token
        # 6. 返回结果
```

| 优先级 | 功能 | 说明 |
|-------|------|------|
| P0 | 统一超时与重试 | 避免 LangGraph 节点被单个慢请求卡住 |
| P0 | Fallback 到次级模型 | 主模型失败时按配置列表尝试 |
| P1 | Token / Cost 统计 | 写入 `llm_call_log` 表，支撑账单与优化 |
| P1 | 用户级 daily quota | 与 `PasswordAuthMiddleware` 或未来 JWT 用户体系结合 |
| P2 | Prompt version 管理 | 与 `transformation` / `prompts/` 目录打通 |

---

### 2.5 Embedding 去重与增量缺失（🔴 高）

**现状**：`embed_source_command()` 每次先 `DELETE` 全部旧 embedding，再重新生成。

**影响**：

- 用户仅修改一处，也要重算所有 chunk；
- 企业多人上传同一制度文档时重复计费；
- 大文档更新成本不可接受。

**进化方案**：

| 优先级 | 功能 | 实现位置 |
|-------|------|---------|
| P1 | File-level dedup | 上传时计算文件 hash，命中则复用已有 source 文本 |
| P1 | Chunk-level dedup | `source_embedding` 表增加 `content_hash` 字段 |
| P2 | Incremental update | `embed_source` 时对比新旧 chunk hash，只生成新增/变化的 embedding |
| P2 | Cross-notebook embedding 复用 | Source 被多个 notebook 引用时只 embedding 一次 |

**关键改动**：

- `source` 表增加 `content_hash`、`file_hash`；
- `source_embedding` 表增加 `content_hash` 与 `embedding_model_id`；
- `commands/embedding_commands.py::embed_source_command()` 增量 diff 逻辑。

---

### 2.6 无用户级成本保护（🔴 高）

**现状**：没有任何 quota、budget、rate limit。任何人拿到密码就能无限调用。

**影响**：

- 公网部署时 API Key 费用失控；
- 无法区分免费/付费用户；
- 单用户异常流量会拖垮整个实例。

**进化方案**：

| 优先级 | 功能 | 实现 |
|-------|------|------|
| P0 | 实例级 rate limit | 在 `api/main.py` 增加 SlowAPI / fastapi-limiter 中间件 |
| P1 | 用户级 daily query quota | 新增 `user_quota` 表，每次 LLM 调用扣减 |
| P1 | 单 notebook source 数/页数限制 | 在 `api/routers/sources.py` 校验 |
| P2 | 预算告警 | 当实例月度费用达到阈值时发通知 |
| P2 | 超预算降级 | 自动切换到便宜模型或本地模型 |

---

### 2.7 冷热分层与优先级队列（🟡 中）

**现状**：所有 notebook 同等待遇，没有冷热识别；pg_commands (PostgreSQL-backed command queue) 队列没有优先级。

**影响**：

- 长期不用的 notebook 占用同等级索引资源；
- 用户在线等待的 query 可能与后台大文件 embedding 抢资源。

**进化方案**：

| 优先级 | 功能 | 说明 |
|-------|------|------|
| P2 | Notebook 活跃度评分 | 按最后访问时间、查询频率给 notebook 打分 |
| P2 | 冷数据归档 | 对冷 notebook 仅保留 source/section summary index，删除 chunk embeddings |
| P2 | 查询时 lazy rehydrate | 冷 notebook 被查询时后台异步恢复 chunk embeddings |
| P1 | 队列优先级 | pg_commands (PostgreSQL-backed command queue) 或替换为支持优先级的队列（如 Celery + Redis） |

**注意**：pg_commands (PostgreSQL-backed command queue) 目前不支持优先级。若要认真做，需要评估是否迁移到 Celery/RabbitMQ/Redis Queue。

---

### 2.8 上下文管理与对话摘要（🟡 中）

**现状**：Chat 把完整历史消息拼入 prompt，长对话会撑爆 context window；没有对话摘要机制。

**影响**：

- 长会话成本线性增长；
- 模型可能遗忘早期重要信息；
- 超出上下文后报错。

**进化方案**：

| 优先级 | 功能 | 实现 |
|-------|------|------|
| P1 | 对话历史摘要 | 当消息数 > N 时，用小模型对早期消息做 rolling summary |
| P1 | Token budget 截断 | 在 `chat/graph.py` 中按 token budget 选择性保留最近 N 条 + summary |
| P2 | Source-level context quota | Chat 中每个 source 限制最大 chunk 数 |

---

## 3. 进化路线图

### Phase 1：稳定性与成本保护（1~2 个月）

目标：让系统在多用户/公网场景下“不会崩、不会贵”。

1. **LLM Gateway**：统一超时、重试、fallback、cost log。
2. **Rate Limit & Quota**：实例级 + 用户级限制。
3. **Query Embedding 缓存**：低成本高收益。
4. **Source Summary 缓存**：避免重复生成摘要。
5. **对话 Token Budget**：防止长对话爆 context。

### Phase 2：检索质量与效率（2~3 个月）

目标：让 Ask/Chat 答案更准、更便宜。

1. **Reranker**：cross-encoder + MMR 多样性。
2. **Intent Router**：简单问题走 metadata/search，复杂问题才调大模型。
3. **Query Rewrite**：拼写、多语言、指代消解。
4. **Embedding 去重**：file hash + chunk hash。
5. **增量 Embedding**：diff 更新。

### Phase 3：规模与运营（3~6 个月）

目标：支撑更多用户、更大文档量、更精细运营。

1. **冷热分层**：活跃度评分 + lazy rehydrate。
2. **优先级队列**：替换/增强 pg_commands (PostgreSQL-backed command queue)。
3. **Prompt Version / A/B**：实验平台。
4. **Citation Validator**：引用准确性自动评估。
5. **多租户/团队**：workspace、RBAC。

---

## 4. 关键文件改动清单

| 文件 | 当前职责 | 建议改动 |
|------|---------|---------|
| `sunrise_note/ai/llm_gateway.py` | 不存在 | 新增：统一 LLM 调用治理 |
| `sunrise_note/ai/provision.py` | 模型选择 | 接入 LLM Gateway |
| `sunrise_note/ai/intent_router.py` | 不存在 | 新增：意图路由 |
| `sunrise_note/domain/notebook.py` | 检索函数 | 增加 reranker、hash 字段 |
| `sunrise_note/utils/embedding.py` | embedding 生成 | 增加 query embedding 缓存 |
| `commands/embedding_commands.py` | embedding 任务 | 增量 diff、去重逻辑 |
| `sunrise_note/database/migrations_pg/versions/*.py` | schema | 增加 hash、cache、quota 表 |
| `api/main.py` | FastAPI 入口 | 增加 rate limit 中间件 |
| `api/routers/chat.py` | Chat API | token budget、历史摘要 |
| `api/routers/search.py` | Search API | 接入 reranker |
| `sunrise_note/graphs/ask.py` | Ask 工作流 | 增加 intent router、citation validator |

---

## 5. 设计原则与 trade-off

### 5.1 保持隐私优先

任何缓存、quota、成本统计都要注意：

- 缓存敏感研究内容需加密或限制在本地 Redis；
- 用户级 quota 不应记录完整 query 内容；
- 本地模型（Ollama）路径必须保留。

### 5.2 避免过度工程

Sunrise Note 当前定位是“可自托管的隐私替代品”，不是 Google 级别的 SaaS。因此：

- 冷热分层、多租户 RBAC 可以放在 Phase 3；
- 不要为了优化而引入 Redis/Celery 等重依赖，除非确实成为瓶颈。

### 5.3 可观测先于优化

在引入缓存、小模型、reranker 之前，先建立：

- 每次 LLM 调用的 cost/token 日志；
- 检索结果的 click-through / feedback；
- 答案质量的标注数据。

没有数据支撑的优化容易做反。

---

## 6. 结论

**Sunrise Note 已经做好的是**：

- 清晰的三层架构与异步设计；
- 多模型支持、credential 加密；
- embedding 批处理与异步任务队列；
- BM25 + 向量双路检索与基础 fallback。

**与 gpt-QA.md 对标后，最迫切需要补齐的是**：

1. **LLM Gateway**：统一治理超时/重试/fallback/成本；
2. **成本保护**：quota、rate limit、budget；
3. **检索增强**：reranker、intent router、query rewrite；
4. **Embedding 效率**：去重、增量更新；
5. **缓存体系**：embedding 缓存、摘要缓存、可控的答案缓存。

这些改进不会让 Sunrise Note 变成另一个“重 SaaS 平台”，而是让它在保持自托管、隐私优先的前提下，拥有接近 NotebookLM 的响应速度、成本效率与答案质量。
