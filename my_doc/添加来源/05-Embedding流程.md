# Embedding 流程

> 本文件讲解 source 正文抓取完成后，如何被切分、生成向量、写入数据库，以及如何被向量搜索使用。

---

## 一、触发时机

### 1.1 创建 Source 时

在 `sunrise_note/graphs/source.py` 的 `save_source` 节点：

```python
if state["embed"]:
    if source.full_text and source.full_text.strip():
        logger.debug("Embedding content for vector search")
        await source.vectorize()
```

`state["embed"]` 来自前端传入的 `embed` 参数。

### 1.2 Source.vectorize()

**文件**：`sunrise_note/domain/notebook.py`

```python
async def vectorize(self) -> str:
    logger.info(f"Submitting embed_source job for source {self.id}")

    if not self.full_text or not self.full_text.strip():
        raise ValueError(f"Source {self.id} has no text to vectorize")

    command_id = submit_command(
        "sunrise_note",
        "embed_source",
        {"source_id": str(self.id)},
    )
    return str(command_id)
```

这是一个 fire-and-forget 的提交，不等待 embedding 完成。

### 1.3 手动触发

Source 详情页的「Embed Content」按钮会调用：

```python
@router.post("/sources/{source_id}/embed")
async def embed_source(source_id: str):
    source = await Source.get(source_id)
    if not source.full_text:
        raise HTTPException(status_code=400, detail="Source has no content to embed")
    command_id = await source.vectorize()
    return {"command_id": command_id, "message": "Embedding started"}
```

---

## 二、embed_source 命令

**文件**：`commands/embedding_commands.py`

```python
@command(
    "embed_source",
    app="sunrise_note",
    retry={
        "max_attempts": 5,
        "wait_strategy": "exponential_jitter",
        "wait_min": 1,
        "wait_max": 60,
        "stop_on": [ValueError, ConfigurationError],
        "retry_log_level": "debug",
    },
)
async def embed_source_command(input_data: EmbedSourceInput) -> EmbedSourceOutput:
```

### 2.1 加载 Source

```python
source = await Source.get(input_data.source_id)
if not source:
    raise ValueError(f"Source '{input_data.source_id}' not found")

if not source.full_text or not source.full_text.strip():
    raise ValueError(f"Source '{input_data.source_id}' has no text to embed")
```

### 2.2 清理旧 Embedding

```python
await repo_query(
    "DELETE FROM source_embedding WHERE source_id = :source_id",
    {"source_id": ensure_record_id(input_data.source_id)},
)
```

保证幂等性：每次重新嵌入都会先删除旧 chunk。

### 2.3 检测内容类型

```python
file_path = source.asset.file_path if source.asset else None
content_type = detect_content_type(source.full_text, file_path)
```

`detect_content_type` 优先根据文件扩展名，其次根据内容启发式判断 HTML / Markdown / Plain。

### 2.4 分块

```python
chunks = chunk_text(source.full_text, content_type=content_type)
```

默认 `CHUNK_SIZE = 400` tokens，`CHUNK_OVERLAP = 15% * CHUNK_SIZE = 60` tokens。

### 2.5 批量生成 Embedding

```python
embeddings = await generate_embeddings(chunks, command_id=cmd_id)
```

### 2.6 写入 source_embedding 表

```python
records = [
    {
        "source_id": ensure_record_id(input_data.source_id),
        "order": idx,
        "content": chunk,
        "embedding": embedding,
    }
    for idx, (chunk, embedding) in enumerate(zip(chunks, embeddings))
]

await repo_insert("source_embedding", records)
```

---

## 三、分块策略

**文件**：`sunrise_note/utils/chunking.py`

### 3.1 ContentType

```python
class ContentType(Enum):
    HTML = "html"
    MARKDOWN = "markdown"
    PLAIN = "plain"
```

### 3.2 内容类型检测

```python
def detect_content_type(text: str, file_path: Optional[str] = None) -> ContentType:
    # 1. 优先文件扩展名
    extension_type = detect_content_type_from_extension(file_path)
    # 2. 启发式判断
    heuristic_type, confidence = detect_content_type_from_heuristics(text)
    # 3. 扩展名未知或纯文本但启发式高置信时，使用启发式
    ...
```

### 3.3 分片器

| 类型 | 分片器 | 特点 |
|------|--------|------|
| HTML | `HTMLHeaderTextSplitter` | 按 h1/h2/h3 切分 |
| Markdown | `MarkdownHeaderTextSplitter` | 按 #/##/### 切分 |
| Plain | `RecursiveCharacterTextSplitter` | 按段落/句子/词语递归切分 |

### 3.4 二级分块

HTML/Markdown 按标题切分后，若某个 chunk 仍超过 `CHUNK_SIZE`，会再用 `RecursiveCharacterTextSplitter` 二次切分：

```python
def _apply_secondary_chunking(chunks: List[str]) -> List[str]:
    result = []
    secondary_splitter = _get_plain_splitter()
    for chunk in chunks:
        if token_count(chunk) > CHUNK_SIZE:
            sub_chunks = secondary_splitter.split_text(chunk)
            result.extend(sub_chunks)
        else:
            result.append(chunk)
    return result
```

### 3.5 过滤小块

```python
if MIN_CHUNK_SIZE > 0 and len(chunks) > 1:
    kept = [c for c in chunks if token_count(c) >= MIN_CHUNK_SIZE]
    if kept:
        chunks = kept
```

避免过短的标点/单字符块产生无意义向量。

---

## 四、Embedding 生成

**文件**：`sunrise_note/utils/embedding.py`

### 4.1 generate_embeddings（批量）

```python
async def generate_embeddings(texts: List[str], command_id: Optional[str] = None) -> List[List[float]]:
    if not texts:
        return []

    from sunrise_note.ai.models import model_manager
    embedding_model = await model_manager.get_embedding_model()
    if not embedding_model:
        raise ValueError("No embedding model configured. ...")

    model_name = getattr(embedding_model, "model_name", "unknown")

    all_embeddings: List[List[float]] = []
    total_batches = (len(texts) + EMBEDDING_BATCH_SIZE - 1) // EMBEDDING_BATCH_SIZE

    for batch_idx in range(total_batches):
        batch = texts[batch_idx*EMBEDDING_BATCH_SIZE : (batch_idx+1)*EMBEDDING_BATCH_SIZE]
        for attempt in range(1, EMBEDDING_MAX_RETRIES + 1):
            try:
                batch_embeddings = await embedding_model.aembed(batch)
                all_embeddings.extend(batch_embeddings)
                break
            except Exception as e:
                if attempt < EMBEDDING_MAX_RETRIES:
                    await asyncio.sleep(EMBEDDING_RETRY_DELAY)
                else:
                    raise RuntimeError(f"Failed to generate embeddings ...") from e

    return all_embeddings
```

- 批量大小默认 50，可通过环境变量 `SUNRISE_NOTE_EMBEDDING_BATCH_SIZE` 调整
- 每批失败重试 3 次，间隔 2 秒

### 4.2 generate_embedding（单条，自动分块+mean pool）

```python
async def generate_embedding(
    text: str,
    content_type: Optional[ContentType] = None,
    file_path: Optional[str] = None,
    command_id: Optional[str] = None,
) -> List[float]:
    text = text.strip()
    text_tokens = token_count(text)

    if text_tokens <= CHUNK_SIZE:
        embeddings = await generate_embeddings([text], command_id=command_id)
        return embeddings[0]

    chunks = chunk_text(text, content_type=content_type, file_path=file_path)
    embeddings = await generate_embeddings(chunks, command_id=command_id)

    if len(chunks) == 1:
        return embeddings[0]

    return await mean_pool_embeddings(embeddings)
```

Note/Insight 嵌入时使用这个函数：
- 短文本直接 embed
- 长文本先分块，然后 mean pool 成一个向量

### 4.3 Mean Pooling

```python
async def mean_pool_embeddings(embeddings: List[List[float]]) -> List[float]:
    arr = np.array(embeddings, dtype=np.float64)
    norms = np.linalg.norm(arr, axis=1, keepdims=True)
    normalized = arr / np.where(norms > 0, norms, 1.0)
    mean = np.mean(normalized, axis=0)
    mean_norm = np.linalg.norm(mean)
    if mean_norm > 0:
        mean = mean / mean_norm
    return mean.tolist()
```

---

## 五、Embedding 模型配置

**文件**：`sunrise_note/ai/models.py`（相关部分）

通过 `model_manager.get_embedding_model()` 获取默认 embedding 模型：

```python
embedding_model = await model_manager.get_embedding_model()
```

模型配置在 Settings 页面设置 `default_embedding_model`，对应 `default_models` 表。

---

## 六、向量搜索

**文件**：`sunrise_note/domain/notebook.py`

```python
async def vector_search(
    keyword: str,
    results: int,
    source: bool = True,
    note: bool = True,
    minimum_score=0.2,
):
    from sunrise_note.utils.embedding import generate_embedding
    embed = await generate_embedding(keyword)

    sql = """
    SELECT id, parent_id, title, content, MAX(similarity) AS similarity
    FROM (
        SELECT e.id AS id, e.source_id AS parent_id, s.title, e.content,
               1 - (e.embedding <=> :embed) AS similarity
        FROM source_embedding e
        JOIN source s ON s.id = e.source_id
        WHERE e.embedding IS NOT NULL AND 1 - (e.embedding <=> :embed) >= :minimum_score
        UNION ALL
        SELECT i.id AS id, i.source_id AS parent_id,
               i.insight_type || ' - ' || COALESCE(s.title, '') AS title,
               i.content, 1 - (i.embedding <=> :embed) AS similarity
        FROM source_insight i
        JOIN source s ON s.id = i.source_id
        WHERE i.embedding IS NOT NULL AND 1 - (i.embedding <=> :embed) >= :minimum_score
        UNION ALL
        SELECT n.id AS id, n.id AS parent_id, n.title, n.content,
               1 - (n.embedding <=> :embed) AS similarity
        FROM note n
        WHERE n.embedding IS NOT NULL AND 1 - (n.embedding <=> :embed) >= :minimum_score
    ) sub
    GROUP BY id, parent_id, title, content
    ORDER BY similarity DESC
    LIMIT :results
    """
    return await repo_query(sql, {"embed": embed, "results": results, "minimum_score": minimum_score})
```

- 使用 pgvector 的 `<=>` 运算符计算 cosine distance
- `1 - distance` 即为 cosine similarity
- 默认阈值 `minimum_score=0.2`
- 同时搜索 `source_embedding`、`source_insight`、`note`

调用点：
- `sunrise_note/graphs/ask.py` 的 `provide_answer` 节点
- 前端搜索页面（通过 `/search` 接口）

---

## 七、数据库索引

**文件**：`sunrise_note/database/migrations_pg/versions/001_baseline_schema.py`

```python
op.create_table(
    "source_embedding",
    sa.Column("id", sa.UUID(), nullable=False),
    sa.Column("source_id", sa.UUID(), nullable=False),
    sa.Column("order", sa.Integer(), nullable=False),
    sa.Column("content", sa.Text(), nullable=False),
    sa.Column("embedding", Vector(EMBEDDING_DIMENSION), nullable=False),
    ...
)

op.create_index(
    "idx_source_embedding_hnsw",
    "source_embedding",
    ["embedding"],
    postgresql_using="hnsw",
    postgresql_ops={"embedding": "vector_cosine_ops"},
)
```

- `Vector(EMBEDDING_DIMENSION)` 维度默认 1536，可通过环境变量 `EMBEDDING_DIMENSION` 调整
- HNSW 索引仅在维度 ≤ 2000 时创建
- 同时有 GIN 全文索引 `idx_source_embedding_content_fts`

---

## 八、关键设计点

| 设计点 | 说明 |
|--------|------|
| Source 整体不存单个向量 | 只有 chunk 才存向量，搜索命中 chunk 后通过 source_id 找到 source |
| Note/Insight 存单个向量 | 直接存在 `note.embedding` / `source_insight.embedding` |
| 分块策略因内容类型而异 | HTML/Markdown 按标题切，纯文本递归切 |
| 幂等性 | 每次 embed_source 先 DELETE 旧记录 |
| Fire-and-forget | 嵌入任务异步执行，不阻塞 source 创建请求 |
| Mean pooling | 长文本的 Note/Insight 通过 mean pool 合并多 chunk 向量 |
