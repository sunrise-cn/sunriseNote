# 系统设计面试题：如何设计一个 NotebookLM（基于 Sunrise Note 真实架构）

> **说明**：本文档基于项目早期采用 SurrealDB 时编写，当前项目已迁移至 PostgreSQL + pgvector。文中涉及的 SurrealDB 具体命令与端口等内容仅作历史参考。


> 本文以开源项目 **Sunrise Note**（Google NotebookLM 的隐私优先替代品）的真实实现为蓝本，回答“设计一个 NotebookLM”的系统设计面试题。所有架构决策、代码路径与技术选型均可在项目仓库中对应到具体文件。

---

## 1. 需求分析（Functional & Non-Functional Requirements）

### 1.1 功能需求

| 模块 | 核心能力 | 对应 NotebookLM 能力 |
|------|---------|---------------------|
| 资料 ingest | 上传/抓取 PDF、网页、音视频、文本，提取结构化文本 | 上传 Sources |
| 向量化 & 检索 | 对资料分块、生成 embedding、支持语义/全文检索 | Source-grounded search |
| 问答 | 基于资料生成带引用的答案 | Ask / Q&A |
| 对话 | 多轮聊天，用户可控制上下文范围 | Chat |
| 笔记 | 生成或手写笔记，并参与检索 | Notes |
| 播客 | 多说话人、自定义风格的音频概览生成 | Audio Overview |
| 内容转换 | 摘要、要点、问答、引用等自定义处理 | Transformations |
| 多模型支持 | 支持 18+ AI 提供商，用户可配置默认模型 | Model picker |

### 1.2 非功能需求

1. **隐私优先**：数据可完全自托管，用户自主选择模型与 API Key。
2. **多租户隔离**：Notebook 是顶层隔离单元，Source/Note 通过关系图与 Notebook 关联。
3. **异步可扩展**：长耗时任务（embedding、播客生成、大文件解析）必须异步化，避免阻塞 HTTP。
4. **成本可控**：支持本地模型（Ollama）与云模型混用；按任务选择模型。
5. **可观测性**：命令状态可轮询、日志结构化、错误分类清晰。

---

## 2. 高层架构：三层异步架构

Sunrise Note 采用经典的三层架构：

```text
┌──────────────────────────────────────────────┐
│  Frontend (Next.js 16 / React 19)            │
│  端口 8502（Docker 部署） / 3000（开发）        │
│  - 状态：Zustand + TanStack Query              │
│  - UI：Tailwind + Shadcn/ui                    │
└──────────────┬───────────────────────────────┘
               │ REST / SSE
               ▼
┌──────────────────────────────────────────────┐
│  API (FastAPI 0.104+, Python 3.11+)          │
│  端口 5055                                   │
│  - Routers: api/routers/*.py                   │
│  - Services: api/*_service.py                  │
│  - LangGraph Workflows: sunrise_note/graphs/  │
│  - Job Queue: pg_commands (PostgreSQL-backed command queue)                 │
└──────────────┬───────────────────────────────┘
               │ SQL / WebSocket
               ▼
┌──────────────────────────────────────────────┐
│  Database (PostgreSQL + pgvector)                     │
│  端口 5432                                   │
│  - Graph + Document + Vector 三模一体          │
│  - BM25 全文索引 + 余弦相似度向量检索           │
└──────────────────────────────────────────────┘
```

**关键设计决策**：

- **单一数据库承担图、文档、向量三种角色**，避免引入独立的向量数据库，降低自托管复杂度。
- **LangGraph 负责编排多步 AI 工作流**（Ask、Chat、Source ingestion、Transformation、Podcast）。
- **pg_commands (PostgreSQL-backed command queue) 作为轻量级任务队列**，替代 Celery/RabbitMQ，降低部署依赖。
- **Esperanto 统一封装 18+ 提供商的 LLM / Embedding / TTS / STT 调用**。

---

## 3. 数据模型设计

核心表与关系见 `sunrise_note/database/migrations_pg/versions/`。

### 3.1 实体表

| 表 | 作用 | 关键字段 |
|---|---|---|
| `notebook` | 研究项目/笔记本 | `name`, `description`, `archived` |
| `source` | 资料（PDF/URL/音频/视频） | `title`, `topics`, `full_text`, `asset` |
| `source_embedding` | 资料分块后的向量 | `source`, `order`, `content`, `embedding` |
| `source_insight` | 转换结果（摘要/要点等） | `source`, `insight_type`, `content`, `embedding` |
| `note` | 用户或 AI 笔记 | `title`, `content`, `note_type`, `embedding` |
| `chat_session` | 聊天会话 | `title`, `model_override` |
| `model` | 可配置模型元数据 | `name`, `provider`, `type`, `credential` |
| `credential` | 加密存储的 API Key | `provider`, `config`（加密） |

### 3.2 关系（Graph）

```sql
-- Source 与 Notebook 多对多
DEFINE TABLE reference TYPE RELATION FROM source TO notebook;

-- Note 与 Notebook 多对多
DEFINE TABLE artifact TYPE RELATION FROM note TO notebook;

-- ChatSession 与 Notebook 多对多
-- 通过 refers_to 关系表实现
```

**设计理由**：

- Source/Note 可被多个 Notebook 复用（项目路线图中的“Cross-Notebook Sources”）。
- 删除 Source 时通过 `DEFINE EVENT` 级联删除 `source_embedding` 与 `source_insight`，避免脏数据。

---

## 4. 多模态资料 Ingestion 流程

### 4.1 流程图

```text
用户上传 / 粘贴 URL / 输入文本
        │
        ▼
┌───────────────┐
│ 创建 source 记录 │  ← 状态：processing
│ 关联 notebook   │
└───────┬───────┘
        │
        ▼
┌─────────────────┐
│ content-core 提取 │  ← PDF/URL/音频/视频 → markdown
│ 支持 50+ 文件类型  │
└────────┬────────┘
         │
         ▼
┌─────────────────┐
│ 保存 full_text   │
│ 更新 source 标题  │
└────────┬────────┘
         │
         ▼
┌─────────────────┐     ┌─────────────────┐
│ 异步 embed_source │ ──▶│ pg_commands (PostgreSQL-backed command queue) │
│ 异步 transformation│   │   任务队列       │
└─────────────────┘     └─────────────────┘
         │
         ▼
┌─────────────────┐
│ chunk_text()    │  ← 按 HTML/Markdown/Plain 选择 splitter
│ 默认 400 tokens │
└────────┬────────┘
         │
         ▼
┌─────────────────┐
│ generate_embeddings│  ← batch=50（可配）, retry=3
│ 写入 source_embedding│
└─────────────────┘
         │
         ▼
    source status = ready
```

### 4.2 关键代码路径

- `sunrise_note/graphs/source.py`：LangGraph 编排 content-core 提取、保存、转换。
- `sunrise_note/utils/chunking.py`：按内容类型分块（HTML Header / Markdown Header / Recursive）。
- `sunrise_note/utils/embedding.py`：统一 embedding 入口，支持长文本自动 chunk + mean pool。
- `commands/embedding_commands.py`：pg_commands (PostgreSQL-backed command queue) 注册 `embed_source` / `embed_note` / `embed_insight`。

### 4.3 异步化理由

大文件（如 50 页 PDF、1 小时视频转录）的 embedding 可能耗时数十秒。若同步等待：

- HTTP 连接/超时风险高；
- FastAPI worker 被阻塞，并发下降。

因此 `Source.vectorize()` 仅提交命令，UI 通过 `/commands/{id}` 轮询进度。

---

## 5. RAG / Ask 设计

### 5.1 检索增强生成（RAG）流程

Ask 功能对应 `sunrise_note/graphs/ask.py`：

```text
用户提问
   │
   ▼
┌────────────────────┐
│ Strategy LLM       │  ← 规划 1~5 个子搜索
│ 生成搜索词 + 指令   │
└────────┬───────────┘
         │
         ▼ 并行触发
┌────────────────────┐
│ vector_search()    │  ← 每个子问题生成 query embedding
│ 取 top 10 chunks   │     余弦相似度，默认 threshold 0.2
└────────┬───────────┘
         │
         ▼ 每个子问题
┌────────────────────┐
│ Answer LLM         │  ← 基于检索结果生成中间答案
└────────┬───────────┘
         │
         ▼
┌────────────────────┐
│ Final Answer LLM   │  ← 综合所有中间答案
│ 流式返回           │
└────────────────────┘
```

### 5.2 向量检索实现

PostgreSQL + pgvector 中同时存在 BM25 与向量函数：

```sql
-- 全文索引
DEFINE INDEX idx_source_full_text ON TABLE source COLUMNS full_text
  SEARCH ANALYZER my_analyzer BM25 HIGHLIGHTS;

-- 向量函数
SELECT source, vector::similarity::cosine(embedding, $query) AS similarity
FROM source_embedding
ORDER BY similarity DESC LIMIT $limit;
```

对应代码：

- `sunrise_note/domain/notebook.py::vector_search()`：query embedding + `fn::vector_search()`。
- `sunrise_note/domain/notebook.py::text_search()`：BM25 + `fn::text_search()`，并在 `position overflow` 时 fallback 到向量检索。

### 5.3 Chat 的上下文策略

与 Ask 不同，Chat 采用**全量上下文**而非 RAG：

- 用户在 UI 选择 Source/Note 的参与级别：`full content` / `insights only` / `not in context`。
- 系统把选定内容完整拼入 system prompt（见 `api/routers/chat.py::build_context`）。
- 当上下文超过 105k tokens 时，`provision_langchain_model()` 自动切换到 `large_context_model`。

---

## 6. AI 模型编排：ModelManager + Esperanto

### 6.1 多层模型选择

```text
provision_langchain_model(content, model_id, default_type)
        │
        ▼
  tokens > 105,000 ?
        │
   YES ─┼──▶ large_context_model
   NO   │
        ▼
  model_id 存在 ?
        │
   YES ─┼──▶ 指定模型
   NO   │
        ▼
   default_type 对应默认模型
```

代码：`sunrise_note/ai/provision.py`。

### 6.2 Credential 与多租户

- 每个 `model` 可关联一个 `credential`；
- `ModelManager.get_model()` 优先读取 credential 配置，否则回退到环境变量（`key_provider.py`）；
- API Key 加密存储，加密密钥由 `SUNRISE_NOTE_ENCRYPTION_KEY` 提供（`sunrise_note/utils/encryption.py`）。

### 6.3 错误分类

`error_classifier.py` 将 LLM 返回的异常映射为：

- `AuthenticationError`（401 / 无效 key）
- `RateLimitError`（429 / quota）
- `NetworkError`（连接超时）
- `ExternalServiceError`（provider 5xx / 上下文过长）
- `ConfigurationError`（模型未配置）

---

## 7. 异步任务队列与长任务处理

### 7.1 pg_commands (PostgreSQL-backed command queue) 队列

项目使用 `pg_commands.submit_command(app, command, args)` 提交任务：

| 命令 | 作用 | 注册文件 |
|------|------|---------|
| `embed_source` | 为 Source 生成 chunk embedding | `commands/embedding_commands.py` |
| `embed_note` | 为 Note 生成 embedding | `commands/embedding_commands.py` |
| `embed_insight` | 为 Insight 生成 embedding | `commands/embedding_commands.py` |
| `create_insight` | 创建转换结果并触发 embedding | `commands/embedding_commands.py` |
| `generate_podcast` | 生成播客音频与脚本 | `commands/podcast_commands.py` |

### 7.2 重试策略

以 `embed_source` 为例：

```python
@command(
    "embed_source", app="sunrise_note",
    retry={
        "max_attempts": 5,
        "wait_strategy": "exponential_jitter",
        "wait_min": 1,
        "wait_max": 60,
        "stop_on": [ValueError, ConfigurationError],
    }
)
```

- 网络/超时等瞬态错误自动指数退避重试；
- 配置/校验错误直接失败，避免无效重试。

### 7.3 状态轮询

前端/UI 通过 `/api/commands/{command_id}` 查询状态，返回：

```json
{
  "job_id": "...",
  "status": "queued|running|completed|failed",
  "result": {...},
  "error_message": "...",
  "progress": 0.75
}
```

---

## 8. 播客生成（Audio Overview）

NotebookLM 的标志性功能是“Audio Overview”。Sunrise Note 的实现：

```text
Notebook context / 用户自定义内容
        │
        ▼
┌─────────────────────┐
│ Episode Profile     │  ← 风格、时长、目标听众
│ Speaker Profile     │  ← 1~4 位说话人、音色
└─────────┬───────────┘
          │
          ▼
┌─────────────────────┐
│ generate_podcast    │  ← 提交异步任务
│ podcast-creator lib │
└─────────┬───────────┘
          │
          ▼
┌─────────────────────┐
│ 1. Outline LLM      │
│ 2. Transcript LLM   │
│ 3. TTS per speaker  │
│ 4. 混音输出 MP3     │
└─────────────────────┘
```

代码：`commands/podcast_commands.py`、`api/podcast_service.py`。

---

## 9. 部署与扩展

### 9.1 单节点 Docker Compose

```yaml
services:
  postgres:
    image: pgvector/pgvector:pg17
    environment:
      POSTGRES_USER: sunrise
      POSTGRES_PASSWORD: sunrise
      POSTGRES_DB: sunrise_note
    ports: ["5432:5432"]
    volumes: ["./pg_data:/var/lib/postgresql/data"]

  sunrise_note:
    image: sunrise-cn/sunrise-note:v1-latest
    ports: ["8502:8502", "5055:5055"]
    environment:
      - SUNRISE_NOTE_ENCRYPTION_KEY=...
      - POSTGRES_URL=postgresql+asyncpg://sunrise:sunrise@postgres:5432/sunrise_note
    volumes: ["./notebook_data:/app/data"]
```

### 9.2 水平扩展要点

- **API 层**：FastAPI 本身无状态，可横向扩展；但 `pg_commands (PostgreSQL-backed command queue)` 目前依赖本地进程注册，多实例需注意任务去重。
- **数据库层**：PostgreSQL + pgvector 支持分布式部署，但向量检索在大规模时建议评估专用向量索引或分片。
- **文件存储**：当前使用本地 `/data/uploads/`，多实例需切换为 S3/MinIO。

---

## 10. 当前架构的优势与权衡

### 优势

1. **隐私优先**：自托管 PostgreSQL + pgvector + 可选本地 Ollama，数据不出境。
2. **多模型灵活**：18+ 提供商，按任务配置不同模型。
3. **单一数据库简化运维**：图 + 文档 + 向量统一在 PostgreSQL + pgvector。
4. **异步优先**：长任务通过 pg_commands (PostgreSQL-backed command queue) 异步化，UI 响应快。
5. **可观测**：命令状态、结构化日志、错误分类一应俱全。

### 权衡

1. **缓存缺失**：无 Redis/结果缓存，相同问题重复调 LLM。
2. **限流缺失**：无用户级 quota，依赖反向代理层限流。
3. **无显式 LLM Gateway**：模型路由简单，缺少统一重试、预算控制。
4. **向量检索无 reranker**：直接取 top-k 相似度，未做交叉编码器重排。
5. **冷启动/热分层未做**：所有 notebook 同等对待，未按活跃度分层。

---

## 11. 总结

Sunrise Note 的系统设计以“**隐私优先、多模型、自托管、异步化**”为核心：

- 用 **PostgreSQL + pgvector** 统一承载图关系、文档与向量；
- 用 **LangGraph** 编排 Ask/Chat/Source/Podcast 工作流；
- 用 **Esperanto** 屏蔽 18+ AI 提供商差异；
- 用 **pg_commands (PostgreSQL-backed command queue)** 作为轻量异步队列；
- 用 **Next.js + FastAPI** 构建现代前后端。

这是一个已经可运行、可部署、可扩展的 NotebookLM 替代方案。下一篇文章将对比《gpt-QA.md》中的优化思路，分析 Sunrise Note 还缺少什么，以及如何演化。
