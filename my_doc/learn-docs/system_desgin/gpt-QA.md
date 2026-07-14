> **说明**：本文档基于项目早期采用 SurrealDB 时编写，当前项目已迁移至 PostgreSQL + pgvector。文中涉及的 SurrealDB 具体命令与端口等内容仅作历史参考。

可以把这块理解成：**大模型调用是高延迟高成本瓶颈，embedding 是高吞吐高成本瓶颈**。优化和兜底要分开设计。

**总体思路**

不要让每一次用户请求都直接打到大模型和 embedding 服务。应该做成多级体系：

```text
Cache
 -> Small Model / Rule
 -> Retrieval
 -> Rerank
 -> Large Model
 -> Degraded Answer / Async Retry
```

核心原则：

| 目标     | 方法                                    |
| ------ | ------------------------------------- |
| 少调用    | cache、去重、预计算                          |
| 小调用    | 小模型、短 context、分层检索                    |
| 慢调用异步化 | ingestion、summary、audio overview 后台处理 |
| 失败可降级  | fallback model、排队、返回引用片段              |
| 成本可控   | quota、rate limit、budget control       |

---

**1. 大模型调用怎么优化**

**第一层：结果缓存**

相同 notebook 版本、相同问题、相同 prompt，可以直接复用答案。

```text
cache_key = hash(user_id + notebook_id + notebook_version + question + prompt_version)
```

注意一定要带 `notebook_version`。用户新增、删除、修改资料后，旧缓存必须失效。

还可以缓存：

* query rewrite 结果
* retrieval top chunks
* source summary
* notebook summary
* generated FAQ / study guide

---

**第二层：小模型前置**

不是所有请求都需要大模型。

可以先用小模型或规则判断 intent：

| 用户请求           | 处理方式          |
| -------------- | ------------- |
| “这篇文档标题是什么？”   | metadata 直接回答 |
| “总结这个 source”  | 用预生成 summary  |
| “找一下 xx 在哪里出现” | search 结果直接返回 |
| “这几篇材料有什么矛盾？”  | 需要大模型         |
| “帮我生成学习指南”     | 需要大模型，但可以异步   |

小模型可做：

* query classification
* query rewrite
* source selection
* citation check
* answer compression
* safety filter

大模型只留给最后的综合生成。

---

**第三层：减少 context token**

大模型成本主要来自 token。

优化方式：

1. 先 source-level retrieval，再 chunk-level retrieval。
2. 对每个 source 设置 chunk quota，避免塞太多重复段落。
3. 使用 chunk summary / section summary。
4. 用 reranker 取最相关的 8 到 15 个 chunk。
5. 对历史对话做摘要，而不是全量拼接。

不要这样：

```text
用户问一句 -> 塞整个 notebook -> 调大模型
```

应该这样：

```text
用户问题
 -> 找相关 source
 -> 找相关 chunk
 -> rerank
 -> 控制 token budget
 -> 调大模型
```

---

**第四层：流式返回**

流式不能减少总成本，但能明显降低感知延迟。

```text
retrieval 300ms
LLM first token 800ms
用户约 1s 看到回答开始
```

同时后台继续做 citation validation。如果发现引用不足，可以在结尾补充：

> 部分结论缺少足够来源支持，建议查看以下引用。

---

**第五层：LLM Gateway 统一治理**

不要每个业务服务直接调模型。统一经过 LLM Gateway：

* 限流
* 超时
* 重试
* fallback model
* prompt version 管理
* token budget 控制
* 用户级 quota
* 成本统计
* 模型路由

模型路由示例：

```text
simple QA -> cheap model
multi-source synthesis -> strong model
long report generation -> async + strong model
citation validation -> small model
```

---

**2. 大模型兜底策略**

大模型失败时，不应该直接报错。可以分层降级。

| 故障            | 兜底                      |
| ------------- | ----------------------- |
| 主模型超时         | fallback 到次级模型          |
| 所有模型不可用       | 返回检索到的引用片段              |
| 用户问题太复杂       | 拆成子问题，分批回答              |
| context 太长    | 使用 summary + top chunks |
| 超出用户额度        | 提示排队或降级为搜索结果            |
| citation 校验失败 | 回答“不确定”，展示证据            |

降级返回可以是：

```text
我暂时无法生成完整回答，但找到以下相关资料：
1. source A page 3 ...
2. source B page 8 ...
```

这比直接 500 好很多。

---

**3. Embedding 工作怎么优化**

Embedding 重主要体现在上传侧：大量 chunk 要生成向量。

**第一层：异步处理**

上传接口不要等 embedding 完成。

```text
用户上传成功
 -> source status = processing
 -> 后台 embedding
 -> source status = ready
```

用户可以先看到文件，稍后才能问答。

---

**第二层：批处理**

Embedding API 或自托管模型都适合 batch。

```text
单条调用：1 chunk/request，吞吐低，成本高
批量调用：64/128 chunks/request，吞吐高
```

Embedding worker 从队列里攒 batch：

```text
最多 128 chunks
或者等待 100ms
凑够就发
```

这样可以显著提高吞吐。

---

**第三层：去重**

非常重要。

可以做三层 hash：

| 粒度                   | 用途                 |
| -------------------- | ------------------ |
| file hash            | 同一个文件不重复解析         |
| normalized text hash | 同一段文本不重复 embedding |
| chunk hash           | 文档小修改时只重算变化 chunk  |

例如用户上传了同一份 PDF，或者企业里多人上传同一份制度文档，embedding 可以复用。

---

**第四层：增量 embedding**

文档更新后，不要整篇重算。

```text
old chunks
new chunks
diff by chunk_hash
只对新增/变化 chunk 做 embedding
```

未变化 chunk 复用旧 embedding。

---

**第五层：分层 embedding**

不是所有内容都要一开始做完整 embedding。

可以分三层：

```text
source summary embedding
section summary embedding
chunk embedding
```

大文档可以先生成 source/section-level index，让用户能尽快检索大方向。详细 chunk embedding 后台慢慢补齐。

---

**第六层：冷热分层**

不是所有 notebook 都同等活跃。

| 数据类型       | 策略                                   |
| ---------- | ------------------------------------ |
| 热 notebook | 全量 chunk embedding，放高性能 vector index |
| 温 notebook | 保留索引，但降低副本或迁移低成本节点                   |
| 冷 notebook | 只保留 summary index，需要时 lazy rehydrate |
| 删除/过期数据    | tombstone 后异步清理 vector               |

这对大规模成本影响很大。

---

**4. Embedding 兜底策略**

Embedding 服务不可用或积压时，可以降级：

| 情况                | 兜底                            |
| ----------------- | ----------------------------- |
| embedding 服务超时    | job retry + DLQ               |
| 队列积压严重            | 优先处理活跃用户/付费用户/小文件             |
| 新文件未 embedding 完成 | 使用 keyword search / BM25 临时检索 |
| 大文件处理慢            | 先生成摘要和目录，chunk embedding 后台完成 |
| 向量索引写入失败          | embedding 结果先落对象存储或 DB，稍后补写   |
| 查询 embedding 失败   | fallback 到 BM25 检索            |

也就是说，系统不要强依赖“向量检索一定可用”。临时可以变成：

```text
BM25 search
 -> top snippets
 -> LLM answer with citations
```

质量会下降，但系统可用。

---

**5. 优先级队列**

大模型和 embedding 都应该有优先级。

优先级可以按：

```text
interactive query > 用户刚打开的 notebook > 普通上传 embedding > 批量摘要 > 音频生成
```

队列示例：

| 队列                       | 优先级 |
| ------------------------ | --- |
| query_embedding_queue    | P0  |
| interactive_llm_queue    | P0  |
| upload_embedding_queue   | P1  |
| summary_generation_queue | P2  |
| audio_overview_queue     | P3  |

用户在线等待的请求永远优先。

---

**6. 成本保护**

还需要预算控制，否则大模型成本可能失控。

可以做：

* 用户每日 query quota。
* 单 notebook 最大 source 数。
* 单文件最大页数。
* 单次请求最大 context tokens。
* 免费用户低优先级队列。
* 企业用户独立预算池。
* 超预算时切换便宜模型。
* 异常流量自动限流。

---

一句话总结：
大模型侧重点是**少调用、短上下文、小模型分流、失败降级**；embedding 侧重点是**异步化、批处理、去重、增量、冷热分层**。兜底时，即使模型或向量服务不可用，也至少要能返回 keyword search 结果和原文引用，保证系统“可用但降级”。
