# Use Case 07：Search 全文/向量搜索

> **说明**：本文档基于项目早期采用 SurrealDB 时编写，当前项目已迁移至 PostgreSQL + pgvector。文中涉及的 SurrealDB 具体命令与端口等内容仅作历史参考。


> 建议先读 [02-source-upload.md](02-source-upload.md)（理解 embedding）和 [06-ask-question.md](06-ask-question.md)（Ask 内部也调用了 vector_search）。

**用户故事**：用户在搜索页面切换到 Search Tab，输入关键词，选择搜索类型（text/vector）和搜索范围（Sources/Notes），点击 Search，页面显示匹配结果列表。

这个用例是 Ask 的底层能力之一，但更简单直接：不经过 LLM，直接查询数据库。

---

## 0. 前置概念

### 0.1 全文搜索 vs 向量搜索

| | 全文搜索（Text Search） | 向量搜索（Vector Search） |
|---|---|---|
| 原理 | 关键词匹配 | 语义相似度 |
| 数据库技术 | BM25 + 倒排索引 | 余弦相似度 |
| 适合场景 | 找包含某个确切词的内容 | 找语义相关但用词不同的内容 |
| 例子 | 搜 "Transformer" 找包含这个词的文档 | 搜 "attention mechanism" 也能找到讲 Transformer 的文档 |
| 索引 | `SEARCH ANALYZER my_analyzer BM25` | 向量字段直接计算相似度 |

### 0.2 混合搜索 fallback

当全文搜索因为某些原因（如高亮位置溢出）失败时，系统会自动 fallback 到向量搜索。这是一种容错机制。

---

## 1. 涉及技术总览

| 层级 | 技术 | 在本用例中的作用 |
|------|------|----------------|
| 前端 | Next.js + React | Search Tab 界面 |
| 前端数据 | TanStack Query | 发起搜索、缓存结果 |
| 后端 | FastAPI | `/search` 端点 |
| 数据库 | PostgreSQL + pgvector | 执行 fn::text_search / fn::vector_search |
| 全文索引 | BM25 + analyzer | 关键词匹配 |
| 向量索引 | 向量字段 + 余弦相似度 | 语义搜索 |
| Embedding | generate_embedding | vector search 时把查询词转成向量 |

---

## 2. 完整串讲：执行一次向量搜索

### 故事开始：用户打开搜索页面

**文件位置**：`frontend/src/app/(dashboard)/search/page.tsx`（第 27 ~ 499 行）

Search Tab 的界面：

```tsx
{/* Search Tab UI: 行 311-495 */}
<TabsContent value="search">
  <Input
    value={searchQuery}
    onChange={(e) => setSearchQuery(e.target.value)}
    placeholder={t('searchPage.searchPlaceholder')}
  />
  <div>
    <label>
      <input type="radio" value="text" checked={searchType === 'text'} onChange={() => setSearchType('text')} />
      {t('searchPage.textSearch')}
    </label>
    <label>
      <input type="radio" value="vector" checked={searchType === 'vector'} onChange={() => setSearchType('vector')} />
      {t('searchPage.vectorSearch')}
    </label>
  </div>
  <div>
    <Checkbox checked={searchSources} onCheckedChange={setSearchSources} />
    {t('searchPage.searchSources')}
    <Checkbox checked={searchNotes} onCheckedChange={setSearchNotes} />
    {t('searchPage.searchNotes')}
  </div>
  <Button onClick={handleSearch}>{t('searchPage.searchButton')}</Button>

  {/* 搜索结果 */}
  {searchResults?.results.map((result) => (
    <SearchResultCard key={result.id} result={result} />
  ))}
</TabsContent>
```

**执行搜索**（第 85 ~ 96 行）：

```tsx
const handleSearch = useCallback(() => {
  if (!searchQuery.trim()) return
  searchMutation.mutate({
    query: searchQuery,
    type: searchType,
    limit: 100,
    search_sources: searchSources,
    search_notes: searchNotes,
    minimum_score: 0.2,
  })
}, [searchQuery, searchType, searchSources, searchNotes, searchMutation])
```

---

### 第 1 棒：useSearch Hook 发起搜索

**文件位置**：`frontend/src/lib/hooks/use-search.ts`（第 1 ~ 80 行）

**关键代码**：

```ts
export function useSearch() {
  return useMutation({
    mutationFn: (params: SearchRequest) => searchApi.search(params),
    onSuccess: (data) => {
      // 可选：toast 提示
    },
  })
}
```

---

### 第 2 棒：searchApi 发 POST 请求

**文件位置**：`frontend/src/lib/api/search.ts`（第 4 ~ 35 行）

**关键代码**：

```ts
export const searchApi = {
  search: async (params: SearchRequest) => {
    const response = await apiClient.post<SearchResponse>('/search', params)
    return response.data
  },
  // ...
}
```

---

### 第 3 棒：后端 Search 端点

**文件位置**：`api/routers/search.py`（第 17 ~ 58 行）

**关键代码**：

```python
@router.post("/search", response_model=SearchResponse)
async def search_knowledge_base(search_request: SearchRequest):
    if search_request.type == "vector":
        if not await model_manager.get_embedding_model():
            raise HTTPException(status_code=400, detail="Vector search requires an embedding model")
        results = await vector_search(
            keyword=search_request.query,
            results=search_request.limit,
            source=search_request.search_sources,
            note=search_request.search_notes,
            minimum_score=search_request.minimum_score,
        )
    else:
        results = await text_search(
            keyword=search_request.query,
            results=search_request.limit,
            source=search_request.search_sources,
            note=search_request.search_notes,
        )

    return SearchResponse(results=results, total_count=len(results), search_type=search_request.type)
```

**这里发生了什么？**

1. 根据 `type` 字段决定走 vector search 还是 text search。
2. vector search 前检查 embedding 模型是否已配置。
3. 调用对应的搜索函数。
4. 返回搜索结果。

---

### 第 4 棒：text_search 函数

**文件位置**：`sunrise_note/domain/notebook.py`（第 696 ~ 735 行）

**关键代码**：

```python
async def text_search(
    keyword: str, results: int, source: bool = True, note: bool = True
):
    try:
        search_results = await repo_query(
            """
            select * from fn::text_search($keyword, $results, $source, $note)
            """,
            {"keyword": keyword, "results": results, "source": source, "note": note},
        )
        return search_results
    except RuntimeError as e:
        if "position overflow" in str(e):
            logger.warning(f"Highlight position overflow, falling back to vector search: {str(e)}")
            try:
                return await vector_search(keyword, results, source, note)
            except Exception as ve:
                logger.error(f"Vector search fallback also failed: {str(ve)}")
                raise DatabaseOperationError(ve)
        raise
```

**这里发生了什么？**

1. 调用 PostgreSQL + pgvector 函数 `fn::text_search(...)`。
2. 如果出现 `position overflow` 错误，自动 fallback 到 vector_search。

---

### 第 5 棒：数据库全文搜索函数

**文件位置**：`sunrise_note/database/migrations_pg/versions/`（第 5 ~ 70 行）

**关键代码**（简化）：

```sql
DEFINE FUNCTION IF NOT EXISTS fn::text_search(
    $query_text: string,
    $match_count: int,
    $sources: bool,
    $show_notes: bool
) {
    let $source_title_search = IF $sources {(
        SELECT id, title, search::highlight('`', '`', 1) as content,
               id as parent_id, math::max(search::score(1)) AS relevance
        FROM source WHERE title @1@ $query_text GROUP BY id
    )} ELSE { [] };

    let $source_full_text_search = IF $sources {(
        SELECT id, title, search::highlight('`', '`', 1) as content,
               id as parent_id, math::max(search::score(1)) AS relevance
        FROM source WHERE full_text @1@ $query_text GROUP BY id
    )} ELSE { [] };

    let $source_embedding_search = IF $sources {(
        SELECT source.id as id, source.title as title, search::highlight('`', '`', 1) as content,
               source.id as parent_id, math::max(search::score(1)) AS relevance
        FROM source_embedding WHERE content @1@ $query_text GROUP BY source
    )} ELSE { [] };

    let $source_insight_search = IF $sources {(
        SELECT id, source.id as parent_id, source.title as title, search::highlight('`', '`', 1) as content,
               math::max(search::score(1)) AS relevance
        FROM source_insight WHERE content @1@ $query_text GROUP BY id
    )} ELSE { [] };

    let $note_search = IF $show_notes {(
        SELECT id, id as parent_id, title, search::highlight('`', '`', 1) as content,
               math::max(search::score(1)) AS relevance
        FROM note WHERE title @1@ $query_text OR content @1@ $query_text GROUP BY id
    )} ELSE { [] };

    let $final_results = array::union(
        $source_title_search, $source_full_text_search,
        $source_embedding_search, $source_insight_search, $note_search
    );

    RETURN (select id, parent_id, title, math::max(relevance) as relevance
        from $final_results where id is not None
        group by id, parent_id, title
        ORDER BY relevance DESC LIMIT $match_count);
};
```

**这里发生了什么？**

1. 多路并行搜索：
   - source.title
   - source.full_text
   - source_embedding.content
   - source_insight.content
   - note.title / note.content
2. 使用 `@1@` 运算符进行 BM25 全文搜索。
3. `search::highlight` 高亮匹配片段。
4. `search::score(1)` 获取 BM25 分数。
5. 合并结果，按 relevance 排序，返回前 N 条。

---

### 第 6 棒：vector_search 函数

**文件位置**：`sunrise_note/domain/notebook.py`（第 738 ~ 768 行）

```python
async def vector_search(
    keyword, results, source=True, note=True, minimum_score=0.2
):
    from sunrise_note.utils.embedding import generate_embedding
    embed = await generate_embedding(keyword)
    search_results = await repo_query(
        """
        SELECT * FROM fn::vector_search($embed, $results, $source, $note, $minimum_score);
        """,
        {"embed": embed, "results": results, "source": source, "note": note, "minimum_score": minimum_score},
    )
    return search_results
```

已经在 [06-ask-question.md](06-ask-question.md) 中详细讲过，这里不再重复。

---

### 第 7 棒：前端显示搜索结果

**文件位置**：`frontend/src/app/(dashboard)/search/page.tsx`（第 311 ~ 495 行）

搜索结果卡片显示：

- 标题
- 最终分数（relevance 或 similarity）
- 匹配片段（高亮部分）
- 类型（Source / Note / Insight）

用户点击结果可以跳转到对应 Source/Note 详情。

---

## 3. Search 完整数据流

```
用户打开 /search，切换到 Search Tab
        │
        ▼
输入关键词，选择 text/vector，选择 Sources/Notes
        │
        ▼
点击 Search → useSearch.mutate() → searchApi.search()
        │
        ▼
axios POST /search
        │
        ▼
api/routers/search.py::search_knowledge_base()
        │
        ├─ type='text' → text_search() → fn::text_search()
        │       └─ 多路 BM25 搜索 source/note/insight
        │
        └─ type='vector' → vector_search() → generate_embedding() + fn::vector_search()
                └─ 余弦相似度搜索 source_embedding/note/source_insight
        │
        ▼
返回 SearchResponse
        │
        ▼
前端渲染搜索结果列表
```

---

## 4. 关键代码地图

| 步骤 | 文件路径 | 关键函数/组件 | 行号 |
|------|----------|--------------|------|
| Search 页面 | `frontend/src/app/(dashboard)/search/page.tsx` | `SearchPage` / `handleSearch` | 27 ~ 499 |
| Search Hook | `frontend/src/lib/hooks/use-search.ts` | `useSearch` | 1 ~ 80 |
| Search API | `frontend/src/lib/api/search.ts` | `searchApi.search` | 4 ~ 35 |
| 后端 Router | `api/routers/search.py` | `search_knowledge_base` | 17 ~ 58 |
| 全文搜索 | `sunrise_note/domain/notebook.py` | `text_search` | 696 ~ 735 |
| 向量搜索 | `sunrise_note/domain/notebook.py` | `vector_search` | 738 ~ 768 |
| 全文搜索函数 | `sunrise_note/database/migrations_pg/versions/` | `fn::text_search` | 5 ~ 70 |
| 向量搜索函数 | `sunrise_note/database/migrations_pg/versions/` | `fn::vector_search` | 4 ~ 66 |
| 生成 embedding | `sunrise_note/utils/embedding.py` | `generate_embedding` | 209 ~ 274 |
| 索引定义 | `sunrise_note/database/migrations_pg/versions/` | BM25 索引 | 64 ~ 72 |

---

## 5. 这个用例学到的核心概念

| 概念 | 解释 |
|------|------|
| 全文搜索 | 关键词匹配，基于 BM25 |
| 向量搜索 | 语义相似度，基于余弦距离 |
| BM25 | 经典文本排序算法 |
| 余弦相似度 | 衡量两个向量方向有多接近 |
| fallback | text search 失败时自动降级到 vector search |
| 多路搜索 | 同时搜 title/full_text/embedding/insight |

---

## 6. 下一步

Search 是底层检索能力。下一步可以学习：

1. **Podcast 生成**：把 Source/Notebook 内容变成播客 → [08-podcast-generation.md](08-podcast-generation.md)
2. **AI 配置**：了解模型和凭证如何配置 → [09-ai-configuration.md](09-ai-configuration.md)
3. **Transformation**：自定义 AI 转换 → [10-transformation.md](10-transformation.md)

建议先读 **Podcast 生成**，它是另一个有趣的异步 AI 用例。
