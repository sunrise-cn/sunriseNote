# Use Case 06：Ask 知识库问答

> **说明**：本文档基于项目早期采用 SurrealDB 时编写，当前项目已迁移至 PostgreSQL + pgvector。文中涉及的 SurrealDB 具体命令与端口等内容仅作历史参考。


> 建议先读 [02-source-upload.md](02-source-upload.md)（理解 embedding）、[05-source-chat.md](05-source-chat.md)（理解 SSE 流式）。

**用户故事**：用户在搜索页面切换到 Ask Tab，输入一个问题，选择 Strategy / Answer / Final Answer 三个模型，点击 Ask。AI 先制定搜索策略，然后并行搜索多个子问题，再综合生成最终答案，整个过程以流式方式展示。

这个用例是 Sunrise Note 中**最复杂的多阶段 AI 工作流**之一，涉及：

- 多阶段 LangGraph 工作流
- 向量搜索
- 并行子任务
- SSE 流式输出
- 引用溯源

---

## 0. 前置概念

### 0.1 什么是多阶段 AI 工作流？

不是一次性把问题和所有内容扔给 AI，而是分步骤：

1. **Strategy 阶段**：AI 分析问题，决定需要搜索哪些子问题。
2. **Search/Answer 阶段**：对每个子问题并行执行向量搜索，并生成中间答案。
3. **Final Answer 阶段**：把所有中间答案综合成最终答案。

这样做的好处：

- 复杂问题被拆解成多个子问题。
- 每个子问题独立检索最相关内容。
- 最终答案更全面、准确。

### 0.2 向量搜索是怎么工作的？

1. 把用户问题通过 embedding model 转成向量。
2. 在数据库中比较这个向量与 `source_embedding.embedding`、`note.embedding`、`source_insight.embedding` 的相似度。
3. 返回最相似的若干条记录。

PostgreSQL + pgvector 用 `vector::similarity::cosine(embedding, $query)` 计算余弦相似度。

### 0.3 什么是引用溯源？

AI 回答中会标注 `[source:abc123]`、`[note:xyz789]`、`[source_insight:def456]`，告诉你这个结论来自哪个 Source/Note/Insight。点击引用可以打开对应内容。

---

## 1. 涉及技术总览

| 层级 | 技术 | 在本用例中的作用 |
|------|------|----------------|
| 前端 | Next.js + React | Ask Tab 界面 |
| 前端请求 | fetch + ReadableStream | SSE 流式读取 |
| 后端 | FastAPI | Ask REST API、StreamingResponse |
| 工作流 | LangGraph (ask.py) | Strategy → Search → Answer → Final Answer |
| 向量搜索 | generate_embedding + fn::vector_search | 检索相关内容 |
| 模型供应 | provision_langchain_model | 为三阶段选择不同模型 |
| 提示词 | Jinja2 (ask/*.jinja) | 各阶段 prompt 模板 |
| 数据库 | PostgreSQL + pgvector | source_embedding、note、source_insight |

---

## 2. 完整串讲：向知识库提一个问题

### 故事开始：用户打开搜索页面

**文件位置**：`frontend/src/app/(dashboard)/search/page.tsx`（第 27 ~ 499 行）

页面有两个 Tab：Ask 和 Search。默认是 Ask。

**关键代码 1：Ask Tab 输入区**（第 179 ~ 309 行）：

```tsx
<Textarea
  value={askQuestion}
  onChange={(e) => setAskQuestion(e.target.value)}
  placeholder={t('searchPage.askPlaceholder')}
/>

{/* 模型显示 */}
<div className="flex gap-2">
  <Badge>Strategy: {models.strategy}</Badge>
  <Badge>Answer: {models.answer}</Badge>
  <Badge>Final: {models.finalAnswer}</Badge>
</div>

<Button onClick={handleAsk}>
  {t('searchPage.askButton')}
</Button>
```

**关键代码 2：执行 Ask**（第 104 ~ 114 行）：

```tsx
const handleAsk = useCallback(() => {
  if (!askQuestion.trim() || !modelDefaults?.default_chat_model) return
  const models = customModels || {
    strategy: modelDefaults.default_chat_model,
    answer: modelDefaults.default_chat_model,
    finalAnswer: modelDefaults.default_chat_model,
  }
  ask.sendAsk(askQuestion, models)
}, [askQuestion, modelDefaults, customModels, ask])
```

**这里发生了什么？**

- 用户输入问题。
- 如果没有自定义模型，使用默认 chat 模型作为所有三个阶段模型。
- 点击 Ask 调用 `ask.sendAsk(question, models)`。

---

### 第 1 棒：useAsk Hook 发起 SSE 请求

**文件位置**：`frontend/src/lib/hooks/use-ask.ts`（第 29 ~ 171 行）

**关键代码**：

```ts
const sendAsk = useCallback(async (question: string, models: AskModels) => {
  setQuestion(question)
  setStrategy(null)
  setAnswers([])
  setFinalAnswer('')
  setError(null)
  setIsStreaming(true)

  try {
    const response = await searchApi.askKnowledgeBase({
      question,
      strategy_model: models.strategy,
      answer_model: models.answer,
      final_answer_model: models.finalAnswer,
    })

    const reader = response.getReader()
    const decoder = new TextDecoder()
    let buffer = ''

    while (true) {
      const { done, value } = await reader.read()
      if (done) break
      buffer += decoder.decode(value, { stream: true })
      const lines = buffer.split('\n')
      buffer = lines.pop() || ''

      for (const line of lines) {
        if (line.startsWith('data: ')) {
          const data: AskStreamEvent = JSON.parse(line.slice(6).trim())
          if (data.type === 'strategy') {
            setStrategy({ reasoning: data.reasoning, searches: data.searches })
          } else if (data.type === 'answer') {
            setAnswers(prev => [...prev, data.content || ''])
          } else if (data.type === 'final_answer') {
            setFinalAnswer(data.final_answer || '')
          } else if (data.type === 'error') {
            throw new Error(data.message)
          }
        }
      }
    }
  } catch (error) { /* ... */ } finally {
    setIsStreaming(false)
  }
}, [])
```

**这里发生了什么？**

1. 重置状态。
2. 调用 `searchApi.askKnowledgeBase()` 发 POST 请求。
3. 用 `ReadableStream` 读取 SSE 流。
4. 根据事件类型更新：
   - `strategy`：显示推理和搜索策略
   - `answer`：累加中间答案
   - `final_answer`：设置最终答案
   - `error`：报错

---

### 第 2 棒：searchApi 用 fetch 发 SSE 请求

**文件位置**：`frontend/src/lib/api/search.ts`（第 4 ~ 61 行）

**关键代码**：

```ts
askKnowledgeBase: async (params: AskRequest) => {
  const url = '/api/search/ask'

  // 从 localStorage 拿 token
  let token = null
  if (typeof window !== 'undefined') {
    const authStorage = localStorage.getItem('auth-storage')
    if (authStorage) {
      try {
        const { state } = JSON.parse(authStorage)
        if (state?.token) token = state.token
      } catch (error) { /* ... */ }
    }
  }

  const response = await fetch(url, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      ...(token && { Authorization: `Bearer ${token}` }),
    },
    body: JSON.stringify(params),
  })

  if (!response.ok) throw new Error(`HTTP error! status: ${response.status}`)
  return response.body
}
```

**这里发生了什么？**

- 和 Source Chat 一样，用原生 `fetch` 获取 SSE 流。
- 请求体包含 question 和三个模型 ID。

---

### 第 3 棒：后端 Ask 端点

**文件位置**：`api/routers/search.py`（第 61 ~ 157 行）

**关键代码**：

```python
@router.post("/search/ask")
async def ask_knowledge_base(ask_request: AskRequest):
    # 校验三个模型 ID 是否存在
    strategy_model = await Model.get(ask_request.strategy_model)
    answer_model = await Model.get(ask_request.answer_model)
    final_answer_model = await Model.get(ask_request.final_answer_model)

    # 校验 embedding 模型
    if not await model_manager.get_embedding_model():
        raise HTTPException(status_code=400, detail="Vector search requires an embedding model")

    return StreamingResponse(
        stream_ask_response(
            ask_request.question,
            strategy_model,
            answer_model,
            final_answer_model,
        ),
        media_type="text/plain",
    )
```

**这里发生了什么？**

1. 校验三个模型 ID 都有效。
2. 校验 embedding 模型已配置（因为 Ask 依赖向量搜索）。
3. 返回 `StreamingResponse`，由 `stream_ask_response` 生成 SSE。

---

### 第 4 棒：stream_ask_response 生成 SSE

**文件位置**：`api/routers/search.py`（第 61 ~ 111 行）

**关键代码**：

```python
async def stream_ask_response(
    question: str,
    strategy_model: Model,
    answer_model: Model,
    final_answer_model: Model,
) -> AsyncGenerator[str, None]:
    async for chunk in ask_graph.astream(
        input=dict(question=question),
        config=dict(configurable=dict(
            strategy_model=strategy_model.id,
            answer_model=answer_model.id,
            final_answer_model=final_answer_model.id,
        )),
        stream_mode="updates",
    ):
        if "agent" in chunk:
            strategy_data = chunk["agent"].get("strategy")
            if strategy_data:
                event = {
                    "type": "strategy",
                    "reasoning": strategy_data.reasoning,
                    "searches": [s.model_dump() for s in strategy_data.searches],
                }
                yield f"data: {json.dumps(event)}\n\n"

        elif "provide_answer" in chunk:
            answers = chunk["provide_answer"].get("answers", [])
            for answer in answers:
                event = {"type": "answer", "content": answer}
                yield f"data: {json.dumps(event)}\n\n"

        elif "write_final_answer" in chunk:
            final_answer = chunk["write_final_answer"].get("final_answer", "")
            event = {"type": "final_answer", "final_answer": final_answer}
            yield f"data: {json.dumps(event)}\n\n"

    # 完成信号
    yield f"data: {json.dumps({'type': 'complete'})}\n\n"
```

**这里发生了什么？**

1. 调用 `ask_graph.astream(..., stream_mode="updates")` 流式获取图节点更新。
2. 根据节点名解析：
   - `"agent"` 节点：生成 strategy 事件
   - `"provide_answer"` 节点：生成 answer 事件
   - `"write_final_answer"` 节点：生成 final_answer 事件
3. 每个事件以 SSE 格式发送。

---

### 第 5 棒：LangGraph ask.py 多阶段工作流

**文件位置**：`sunrise_note/graphs/ask.py`（第 1 ~ 155 行）

**状态定义**（第 20 ~ 48 行）：

```python
class SubGraphState(TypedDict):
    question: str
    term: str
    instructions: str
    results: dict
    answer: str
    ids: list

class ThreadState(TypedDict):
    question: str
    strategy: Strategy
    answers: Annotated[list, operator.add]
    final_answer: str

class Search(BaseModel):
    term: str
    instructions: str

class Strategy(BaseModel):
    reasoning: str
    searches: List[Search] = Field(default_factory=list, description="You can add up to five searches to this strategy")
```

**图结构**（第 147 ~ 155 行）：

```python
agent_state = StateGraph(ThreadState)
agent_state.add_node("agent", call_model_with_messages)
agent_state.add_node("provide_answer", provide_answer)
agent_state.add_node("write_final_answer", write_final_answer)
agent_state.add_edge(START, "agent")
agent_state.add_conditional_edges("agent", trigger_queries, ["provide_answer"])
agent_state.add_edge("provide_answer", "write_final_answer")
agent_state.add_edge("write_final_answer", END)
graph = agent_state.compile()
```

**这个图的意思是**：

```
START → agent（制定策略）→ trigger_queries（并行分发）→ provide_answer（搜索+回答）→ write_final_answer（综合答案）→ END
```

---

### 第 6 棒：agent 节点制定搜索策略

**文件位置**：`sunrise_note/graphs/ask.py`（第 51 ~ 80 行）

**关键代码**：

```python
async def call_model_with_messages(state: ThreadState, config: RunnableConfig) -> dict:
    parser = PydanticOutputParser(pydantic_object=Strategy)
    system_prompt = Prompter(prompt_template="ask/entry", parser=parser).render(data=state)

    model = await provision_langchain_model(
        system_prompt,
        config.get("configurable", {}).get("strategy_model"),
        "tools",
        max_tokens=2000,
        structured=dict(type="json"),
    )

    ai_message = await model.ainvoke(system_prompt)
    cleaned_content = clean_thinking_content(extract_text_content(ai_message.content))
    strategy = parser.parse(cleaned_content)

    return {"strategy": strategy}
```

**这里发生了什么？**

1. 使用 `ask/entry.jinja` prompt。
2. 要求模型输出 JSON，格式符合 `Strategy` 模型：
   - `reasoning`：思考过程
   - `searches`：搜索子问题列表（最多 5 个）
3. 调用 strategy_model。
4. 解析输出为 `Strategy` 对象。

---

### 第 7 棒：trigger_queries 并行分发搜索任务

**文件位置**：`sunrise_note/graphs/ask.py`（第 83 ~ 95 行）

**关键代码**：

```python
def trigger_queries(state: ThreadState) -> List[Send]:
    return [
        Send("provide_answer", {
            "question": state["question"],
            "instructions": s.instructions,
            "term": s.term,
        })
        for s in state["strategy"].searches
    ]
```

**这里发生了什么？**

- 根据 strategy 中的 `searches` 列表，向 `provide_answer` 节点发送多个并行任务。
- 每个任务包含：原始问题、搜索词、搜索指令。

---

### 第 8 棒：provide_answer 节点执行向量搜索并生成中间答案

**文件位置**：`sunrise_note/graphs/ask.py`（第 98 ~ 124 行）

**关键代码**：

```python
async def provide_answer(state: SubGraphState, config: RunnableConfig) -> dict:
    results = await vector_search(state["term"], 10, True, True)

    if len(results) == 0:
        return {"answers": []}

    ids = [r["id"] for r in results]

    payload = {
        "question": state["question"],
        "term": state["term"],
        "instructions": state["instructions"],
        "results": results,
        "ids": ids,
    }

    system_prompt = Prompter(prompt_template="ask/query_process").render(data=payload)
    model = await provision_langchain_model(
        system_prompt,
        config.get("configurable", {}).get("answer_model"),
        "tools",
        max_tokens=2000,
    )

    ai_message = await model.ainvoke(system_prompt)
    ai_content = extract_text_content(ai_message.content)

    return {"answers": [clean_thinking_content(ai_content)]}
```

**这里发生了什么？**

1. 对 `term` 执行 `vector_search(term, 10, True, True)`，搜索 sources 和 notes。
2. 如果没有结果，返回空答案。
3. 用 `ask/query_process.jinja` prompt 渲染：问题、搜索词、搜索结果、相关 IDs。
4. 调用 answer_model 生成中间答案，要求引用文档 ID。
5. 返回答案。

---

### 第 9 棒：write_final_answer 节点综合最终答案

**文件位置**：`sunrise_note/graphs/ask.py`（第 127 ~ 143 行）

**关键代码**：

```python
async def write_final_answer(state: ThreadState, config: RunnableConfig) -> dict:
    system_prompt = Prompter(prompt_template="ask/final_answer").render(data=state)
    model = await provision_langchain_model(
        system_prompt,
        config.get("configurable", {}).get("final_answer_model"),
        "tools",
        max_tokens=2000,
    )

    ai_message = await model.ainvoke(system_prompt)
    final_content = extract_text_content(ai_message.content)

    return {"final_answer": clean_thinking_content(final_content)}
```

**这里发生了什么？**

1. 用 `ask/final_answer.jinja` prompt 渲染：原始问题、策略、所有中间答案。
2. 调用 final_answer_model 生成最终综合答案。
3. 返回最终答案。

---

### 第 10 棒：vector_search 向量搜索

**文件位置**：`sunrise_note/domain/notebook.py`（第 738 ~ 768 行）

**关键代码**：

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

**这里发生了什么？**

1. 用 `generate_embedding(keyword)` 把搜索词转成向量。
2. 调用 PostgreSQL + pgvector 函数 `fn::vector_search(...)`。
3. 返回最相关的 source_embedding、source_insight、note 记录。

---

### 第 11 棒：数据库向量搜索函数

**文件位置**：`sunrise_note/database/migrations_pg/versions/`（第 4 ~ 66 行）

**关键代码**：

```sql
DEFINE FUNCTION IF NOT EXISTS fn::vector_search(
    $query: array<float>,
    $match_count: int,
    $sources: bool,
    $show_notes: bool,
    $min_similarity: float
) {
    let $source_embedding_search = IF $sources {(
        SELECT source.id as id, source.title as title, content, source.id as parent_id,
               vector::similarity::cosine(embedding, $query) as similarity
        FROM source_embedding
        WHERE embedding != none and array::len(embedding)=array::len($query)
          AND vector::similarity::cosine(embedding, $query) >= $min_similarity
        ORDER BY similarity DESC LIMIT $match_count
    )} ELSE { [] };

    let $source_insight_search = IF $sources {(
        SELECT id, source.id as parent_id, source.title as title, content,
               vector::similarity::cosine(embedding, $query) as similarity
        FROM source_insight
        WHERE embedding != none and array::len(embedding)=array::len($query)
          AND vector::similarity::cosine(embedding, $query) >= $min_similarity
        ORDER BY similarity DESC LIMIT $match_count
    )} ELSE { [] };

    let $note_search = IF $show_notes {(
        SELECT id, id as parent_id, title, content,
               vector::similarity::cosine(embedding, $query) as similarity
        FROM note
        WHERE embedding != none and array::len(embedding)=array::len($query)
          AND vector::similarity::cosine(embedding, $query) >= $min_similarity
        ORDER BY similarity DESC LIMIT $match_count
    )} ELSE { [] };

    let $all_results = array::union($source_embedding_search, $source_insight_search, $note_search);

    RETURN (select id, parent_id, title, math::max(similarity) as similarity,
            array::flatten(content) as matches
        from $all_results where id is not None
        group by id, parent_id, title ORDER BY similarity DESC LIMIT $match_count);
};
```

**这里发生了什么？**

1. 同时搜索 `source_embedding`、`source_insight`、`note` 三张表。
2. 过滤掉 `embedding` 为空或维度不匹配的记录。
3. 计算余弦相似度，只保留 >= `min_similarity` 的结果。
4. 合并结果，按相似度排序，返回前 `match_count` 条。

---

### 第 12 棒：前端渲染流式结果

**文件位置**：`frontend/src/components/search/StreamingResponse.tsx`（第 28 ~ 159 行）

**关键代码**：

```tsx
<div className="space-y-4">
  {/* Strategy 折叠面板 */}
  <Collapsible>
    <CollapsibleTrigger>Strategy</CollapsibleTrigger>
    <CollapsibleContent>
      <p>{strategy.reasoning}</p>
      {strategy.searches.map((search, idx) => (
        <div key={idx}>{search.term}</div>
      ))}
    </CollapsibleContent>
  </Collapsible>

  {/* Individual Answers 折叠面板 */}
  <Collapsible>
    <CollapsibleTrigger>Individual Answers</CollapsibleTrigger>
    <CollapsibleContent>
      {answers.map((answer, idx) => (
        <ReactMarkdown key={idx}>{convertReferencesToMarkdownLinks(answer)}</ReactMarkdown>
      ))}
    </CollapsibleContent>
  </Collapsible>

  {/* Final Answer 始终展开 */}
  <div>
    <h3>Final Answer</h3>
    <ReactMarkdown remarkPlugins={[remarkGfm]}>
      {convertReferencesToMarkdownLinks(finalAnswer)}
    </ReactMarkdown>
  </div>
</div>
```

**这里发生了什么？**

1. Strategy 部分显示 AI 的推理和搜索策略。
2. Individual Answers 显示每个子问题的中间答案。
3. Final Answer 显示最终综合答案。
4. 用 `ReactMarkdown` 渲染，并把 `[source:id]` 等引用转换成可点击链接。

---

### 第 13 棒：保存 Ask 结果到 Note

**文件位置**：`frontend/src/components/search/SaveToNotebooksDialog.tsx`（第 46 ~ 69 行）

```tsx
for (const notebookId of selectedNotebooks) {
  await createNote.mutateAsync({
    title: question,
    content: answer,
    note_type: 'ai',
    notebook_id: notebookId,
  })
}
```

**这里发生了什么？**

- 用户可以把最终答案保存为 AI Note。
- 这会调用 [03-note-management.md](03-note-management.md) 中讲过的 Note 创建流程。

---

## 3. Ask 完整数据流

```
用户打开 /search，切换到 Ask Tab
        │
        ▼
用户输入问题，选择三个模型（Strategy/Answer/Final）
        │
        ▼
点击 Ask → useAsk.sendAsk()
        │
        ▼
searchApi.askKnowledgeBase() → fetch POST /api/search/ask
        │
        ▼
api/routers/search.py::ask_knowledge_base()
        │
        ▼
stream_ask_response() → ask_graph.astream(stream_mode="updates")
        │
        ▼
LangGraph ask.py
        │
        ├─ agent 节点：Prompter('ask/entry') → Strategy(reasoning + searches)
        │       └─ 发送 strategy SSE 事件
        │
        ├─ trigger_queries：并行 Send 到 provide_answer
        │
        ├─ provide_answer 节点（并行）：
        │       ├─ vector_search(term, 10, True, True)
        │       ├─ Prompter('ask/query_process') → 中间答案
        │       └─ 发送 answer SSE 事件
        │
        └─ write_final_answer 节点：
                ├─ Prompter('ask/final_answer') → 最终答案
                └─ 发送 final_answer SSE 事件
        │
        ▼
前端 StreamingResponse 渲染 strategy / answers / final_answer
        │
        ▼
用户可保存结果到 Note
```

---

## 4. 关键代码地图

| 步骤 | 文件路径 | 关键函数/组件 | 行号 |
|------|----------|--------------|------|
| Search 页面 | `frontend/src/app/(dashboard)/search/page.tsx` | `SearchPage` / `handleAsk` | 27 ~ 499 |
| Ask Hook | `frontend/src/lib/hooks/use-ask.ts` | `useAsk` | 29 ~ 171 |
| Search API | `frontend/src/lib/api/search.ts` | `searchApi.askKnowledgeBase` | 4 ~ 61 |
| 后端 Router | `api/routers/search.py` | `ask_knowledge_base` | 113 ~ 157 |
| SSE 生成器 | `api/routers/search.py` | `stream_ask_response` | 61 ~ 111 |
| Ask Graph | `sunrise_note/graphs/ask.py` | `graph` | 147 ~ 155 |
| Strategy 节点 | `sunrise_note/graphs/ask.py` | `call_model_with_messages` | 51 ~ 80 |
| 并行分发 | `sunrise_note/graphs/ask.py` | `trigger_queries` | 83 ~ 95 |
| 中间答案 | `sunrise_note/graphs/ask.py` | `provide_answer` | 98 ~ 124 |
| 最终答案 | `sunrise_note/graphs/ask.py` | `write_final_answer` | 127 ~ 143 |
| 向量搜索 | `sunrise_note/domain/notebook.py` | `vector_search` | 738 ~ 768 |
| 向量函数 | `sunrise_note/database/migrations_pg/versions/` | `fn::vector_search` | 4 ~ 66 |
| Embedding 工具 | `sunrise_note/utils/embedding.py` | `generate_embedding` | 209 ~ 274 |
| 流式结果组件 | `frontend/src/components/search/StreamingResponse.tsx` | `StreamingResponse` | 28 ~ 159 |
| 高级模型对话框 | `frontend/src/components/search/AdvancedModelsDialog.tsx` | `AdvancedModelsDialog` | 31 ~ 105 |
| 保存结果 | `frontend/src/components/search/SaveToNotebooksDialog.tsx` | `SaveToNotebooksDialog` | 46 ~ 69 |
| Prompt 模板 | `prompts/ask/entry.jinja` | 策略生成 | - |
| Prompt 模板 | `prompts/ask/query_process.jinja` | 中间答案 | - |
| Prompt 模板 | `prompts/ask/final_answer.jinja` | 最终答案 | - |

---

## 5. 这个用例学到的核心概念

| 概念 | 解释 |
|------|------|
| 多阶段工作流 | Strategy → Search → Answer → Final Answer |
| 并行子任务 | LangGraph `Send` 同时执行多个 provide_answer |
| 向量搜索 | 把问题转成向量，找语义最相关的内容 |
| SSE 流式 | 实时显示每阶段结果 |
| 引用溯源 | 答案中标注 `[source:id]`、`[note:id]` |
| PydanticOutputParser | 强制 LLM 输出指定 JSON 结构 |

---

## 6. 下一步

Ask 已经覆盖了自动检索+综合回答。下一步可以学习：

1. **Search 手动搜索**：直接执行 text/vector 搜索，不经过 LLM → [07-search.md](07-search.md)
2. **Podcast 生成**：把 Source/Notebook 内容生成播客 → [08-podcast-generation.md](08-podcast-generation.md)
3. **AI 配置**：了解模型、凭证如何配置 → [09-ai-configuration.md](09-ai-configuration.md)

建议先读 **Search 手动搜索**，它和 Ask 共享底层搜索函数。
