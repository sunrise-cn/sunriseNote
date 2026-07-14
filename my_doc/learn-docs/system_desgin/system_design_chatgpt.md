> **说明**：本文档基于项目早期采用 SurrealDB 时编写，当前项目已迁移至 PostgreSQL + pgvector。文中涉及的 SurrealDB 具体命令与端口等内容仅作历史参考。

下面我按系统设计面试的方式回答：先给设计思路，再给完整方案。

**设计思路**

设计 NotebookLM 这类系统，核心不是“做一个聊天机器人”，而是做一个**基于用户私有资料的可信 RAG 系统**。

我会先拆成两条主链路：

1. **离线链路：资料 ingestion**
   用户上传 PDF、网页、Google Docs、音频、视频等资料后，系统需要解析、清洗、切分、向量化、建立索引，并保存可追溯的引用位置。

2. **在线链路：问答与生成**
   用户提问时，系统从当前 notebook 的资料里检索相关片段，交给 LLM 生成答案，并返回引用、出处和置信信息。

设计重点有四个：

* **Grounding**：回答必须基于用户资料，不能随意幻觉。
* **Citation**：每句话最好能追溯到原文位置。
* **Multi-source reasoning**：能跨多个文档综合回答。
* **低延迟与低成本**：LLM 和 embedding 调用都贵，需要缓存、异步化和分层模型。

---

**系统目标**

假设我们设计的是类似 NotebookLM 的产品，用户可以：

* 创建 notebook。
* 上传资料：PDF、文档、网页、音频、视频、图片。
* 对资料提问。
* 生成摘要、学习指南、FAQ、时间线、播客式音频。
* 查看引用来源。
* 与他人共享 notebook。

非功能需求：

* 查询延迟：普通问答 2 到 5 秒内返回首 token。
* 支持大文档和多文档 notebook。
* 用户数据隔离，权限严格。
* 高可用，异步处理上传任务。
* 支持增量更新和删除资料。
* 成本可控。

---

**高层架构**

```mermaid
flowchart TD
    U["User"] --> API["API Gateway"]
    API --> NB["Notebook Service"]
    API --> Q["Query Service"]
    API --> UP["Upload Service"]

    UP --> P["Parsing Pipeline"]
    P --> C["Chunking + Metadata"]
    C --> E["Embedding Service"]
    E --> V["Vector DB"]
    C --> S["Object Storage"]

    Q --> R["Retriever"]
    R --> V
    R --> M["Metadata Store"]
    Q --> LLM["LLM Gateway"]
    LLM --> A["Answer + Citations"]

    NB --> DB["Relational DB"]
```

---

**核心服务设计**

**1. Notebook Service**

负责 notebook 的生命周期：

* 创建 notebook。
* 管理 source。
* 管理权限。
* 管理用户协作关系。

核心表：

```text
users(id, email, plan, created_at)

notebooks(id, owner_id, title, created_at, updated_at)

notebook_members(
  notebook_id,
  user_id,
  role -- owner/editor/viewer
)

sources(
  id,
  notebook_id,
  type, -- pdf/doc/web/audio/video
  title,
  uri,
  status, -- uploaded/processing/ready/failed
  created_at
)
```

---

**2. Upload / Ingestion Pipeline**

上传后不要同步处理，应该进入异步队列。

流程：

1. 用户上传文件到 object storage。
2. 写入 `sources` 表，状态为 `processing`。
3. 发送任务到 queue。
4. Worker 解析文件。
5. 抽取文本、页码、段落、时间戳等 metadata。
6. 切 chunk。
7. 生成 embedding。
8. 写入 vector DB。
9. source 状态变成 `ready`。

不同文件类型处理方式：

| 类型       | 处理方式          |
| -------- | ------------- |
| PDF      | 文本抽取，必要时 OCR  |
| Docs     | 调用文档导出接口，解析结构 |
| Web page | 抓取正文，去广告、导航   |
| Audio    | ASR 转写，保留时间戳  |
| Video    | 抽音频转写，可选抽帧    |
| Image    | OCR + 图像理解    |

Chunk 设计：

```text
chunk_id
source_id
notebook_id
text
embedding
page_number
section_title
start_offset
end_offset
timestamp_start
timestamp_end
```

Chunk 大小可以是：

* 300 到 800 tokens。
* 保留 overlap，比如 50 到 100 tokens。
* 优先按标题、段落、页码切分，而不是硬切。

---

**3. Query Service**

用户提问时，在线流程是：

1. 校验用户对 notebook 的权限。
2. 查询 notebook 下所有 ready sources。
3. 对用户 query 生成 embedding。
4. 从 vector DB 检索 top K chunks。
5. 可选 rerank，提高相关性。
6. 组装 prompt。
7. 调用 LLM 生成答案。
8. 返回答案、引用、相关 source。

典型 RAG 流程：

```text
User Question
  -> Query Embedding
  -> Vector Search
  -> Metadata Filter: notebook_id + ACL
  -> Reranker
  -> Context Packing
  -> LLM
  -> Answer with Citations
```

检索策略不要只用向量搜索，可以混合：

* **Vector search**：语义相关。
* **Keyword search / BM25**：专有名词、数字、术语更准。
* **Metadata filter**：限定 notebook、source、时间、页码。
* **Reranker**：对 top 50 重新排序，取 top 8 到 15。

---

**4. LLM Gateway**

不要让业务服务直接调用模型，应该通过 LLM Gateway：

职责：

* 统一模型调用。
* Prompt 模板管理。
* 成本统计。
* 限流。
* 重试。
* fallback 模型。
* 流式输出。
* 安全过滤。
* 结果缓存。

Prompt 需要强约束：

```text
You are answering based only on the provided sources.
If the sources do not contain enough information, say you don't know.
Cite source ids for claims.
Do not invent facts.
```

回答格式可以要求模型输出结构化 JSON：

```json
{
  "answer": "...",
  "citations": [
    {
      "source_id": "src_123",
      "chunk_id": "chk_456",
      "page": 12
    }
  ]
}
```

---

**5. Citation 设计**

Citation 是 NotebookLM 的关键体验。

每个 chunk 必须保留原始位置：

* PDF：页码、bounding box、段落 offset。
* 网页：URL、标题、DOM path 或文本 offset。
* 音频：start time、end time。
* 视频：timestamp。
* 文档：heading、paragraph id。

模型生成答案后，可以做一次 citation validation：

* 检查引用 chunk 是否真的支持答案。
* 对高风险答案要求引用。
* 对无引用答案降级为“资料中没有足够信息”。

---

**API 设计**

```http
POST /notebooks
GET /notebooks/{id}
POST /notebooks/{id}/sources
GET /notebooks/{id}/sources
DELETE /sources/{id}

POST /notebooks/{id}/query
POST /notebooks/{id}/summarize
POST /notebooks/{id}/generate-study-guide
POST /notebooks/{id}/audio-overview
```

问答请求：

```json
{
  "question": "这几篇材料的核心结论是什么？",
  "source_ids": ["src_1", "src_2"],
  "mode": "grounded_qa"
}
```

响应：

```json
{
  "answer": "核心结论是...",
  "citations": [
    {
      "source_id": "src_1",
      "page": 3,
      "text_snippet": "..."
    }
  ]
}
```

---

**扩展能力**

**摘要生成**

可以在 ingestion 后异步生成 source summary：

* document summary
* section summary
* notebook-level summary

这样用户打开 notebook 时体验更快。

**音频概览**

流程：

1. 基于 notebook 资料生成结构化大纲。
2. 生成双人对话脚本。
3. citation-aware 校验。
4. TTS 生成音频。
5. 保存音频文件和时间戳。

这是长任务，必须异步：

```text
request -> job queue -> script generation -> TTS -> storage -> notify user
```

---

**数据隔离与安全**

关键点：

* 所有 vector 查询必须带 `notebook_id` 和 ACL filter。
* source 删除时，要删除 object storage、chunk、embedding。
* 企业用户可能需要 data retention policy。
* LLM Gateway 需要记录哪些内容发给了模型。
* 敏感资料不能进入公共缓存。
* 对共享 notebook 做 role-based access control。

---

**性能与扩展**

上传处理：

* 使用 queue + worker 水平扩展。
* 大文件分片处理。
* embedding batch 化。
* OCR / ASR 单独 worker pool。

查询处理：

* embedding 缓存常见 query。
* notebook summary 缓存。
* top chunks 缓存。
* 流式输出降低感知延迟。
* 大 notebook 使用分层检索：先找 source，再找 chunk。

大规模下可以这样分层：

```text
Notebook-level index
  -> Source-level retrieval
  -> Chunk-level retrieval
  -> Rerank
  -> LLM answer
```

---

**可靠性**

* Ingestion job 要幂等。
* 每个 source 有处理状态。
* Worker 失败可重试。
* 解析失败要给用户可理解的错误。
* Vector DB 和 metadata DB 最终一致即可。
* 删除操作要用 tombstone，异步清理 embedding。

---

**监控指标**

业务指标：

* 上传成功率。
* 资料处理耗时。
* 问答延迟。
* 引用点击率。
* “答案无帮助”反馈率。

质量指标：

* citation precision。
* answer groundedness。
* retrieval recall。
* hallucination rate。
* source coverage。

成本指标：

* 每次 query LLM tokens。
* embedding 成本。
* OCR / ASR 成本。
* TTS 成本。

---

**瓶颈与权衡**

| 问题        | 方案                                     |
| --------- | -------------------------------------- |
| 文档很大      | 分层索引，source summary，chunk summary      |
| 答案幻觉      | 强 grounding prompt，citation validation |
| 检索不准      | hybrid search + reranker               |
| 上传慢       | 异步 pipeline，状态可见                       |
| 成本高       | 缓存、小模型预处理、大模型最终生成                      |
| 权限复杂      | 查询时强制 metadata filter                  |
| 删除资料后仍被引用 | tombstone + vector index cleanup       |

---

一句话总结：NotebookLM 的核心架构是一个**多租户、权限隔离、citation-aware 的 RAG 系统**。离线侧负责把用户资料可靠地解析成可检索知识，在线侧负责用混合检索和 LLM 生成可信答案，难点主要在引用准确性、权限隔离、长文档检索、异步处理和成本控制。


