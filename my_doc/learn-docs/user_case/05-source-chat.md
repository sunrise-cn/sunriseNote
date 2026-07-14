# Use Case 05：Source Chat

> **说明**：本文档基于项目早期采用 SurrealDB 时编写，当前项目已迁移至 PostgreSQL + pgvector。文中涉及的 SurrealDB 具体命令与端口等内容仅作历史参考。


> 建议先读 [04-notebook-chat.md](04-notebook-chat.md)，因为 Source Chat 和 Notebook Chat 很多概念相通，但 Source Chat 使用了 SSE 流式输出。

**用户故事**：用户打开某个 Source 的详情页，在右侧 Chat 面板针对这个 Source 的内容提问，AI 流式地返回答案。用户可以让 AI 总结 Source、解释某个概念、或基于 Source 内容生成 insight。

这个用例和 Notebook Chat 的关键区别：

- **聚焦单个 Source**：上下文自动来自当前 Source 及其 insights
- **SSE 流式输出**：AI 回复是逐字流式显示的
- **使用 ContextBuilder**：自动构建 Source 上下文

---

## 0. 前置概念

### 0.1 SSE（Server-Sent Events）

SSE 是一种服务器向浏览器单向推送实时数据的技术。

想象你在看视频直播：服务器不断把新的视频帧推给你。SSE 类似，但推的是文本数据。

它的数据格式很简单：

```
data: {"type": "ai_message", "content": "Hello"}

data: {"type": "complete"}

```

浏览器用 `EventSource` 或 `fetch + ReadableStream` 读取。

### 0.2 Source Chat 和 Notebook Chat 的区别

| | Notebook Chat | Source Chat |
|---|---|---|
| 上下文来源 | 用户手动选择多个 Source/Note | 自动使用当前 Source + insights |
| 流式输出 | 否（同步等待完整响应） | 是（SSE 流式） |
| 上下文构建 | `/chat/context` 后端接口 | ContextBuilder 在 LangGraph 节点内构建 |
| Prompt 模板 | `chat/system.jinja` | `source_chat/system.jinja` |
| 关系边 | `refers_to` 到 notebook | `refers_to` 到 source |

---

## 1. 涉及技术总览

| 层级 | 技术 | 在本用例中的作用 |
|------|------|----------------|
| 前端 | Next.js + React | Source 详情页、ChatPanel |
| 前端请求 | fetch + ReadableStream | SSE 流式读取 |
| 后端 | FastAPI | Source Chat REST API、StreamingResponse |
| 工作流 | LangGraph (source_chat.py) | 构建上下文、调用 LLM |
| 上下文构建 | ContextBuilder | 自动获取 Source + insights |
| 模型供应 | provision_langchain_model | 动态选择模型 |
| 历史持久化 | SqliteSaver | 保存多轮对话状态 |
| 数据库 | PostgreSQL + pgvector | chat_session 表、refers_to 边 |

---

## 2. 完整串讲：针对单个 Source 提问

### 故事开始：用户进入 Source 详情页

**文件位置**：`frontend/src/app/(dashboard)/sources/[id]/page.tsx`（第 1 ~ 120 行）

**关键代码**：

```tsx
export default function SourceDetailPage() {
  const params = useParams()
  const sourceId = params?.id ? decodeURIComponent(params.id as string) : ''

  // Initialize source chat
  const chat = useSourceChat(sourceId)

  return (
    <div className="grid grid-cols-1 lg:grid-cols-2 h-full">
      {/* 左侧：Source 详情 */}
      <SourceDetailContent sourceId={sourceId} showChatButton={false} />

      {/* 右侧：Chat */}
      <div className="overflow-y-auto px-4 pb-6">
        <ChatPanel
          messages={chat.messages}
          isStreaming={chat.isStreaming}
          contextIndicators={chat.contextIndicators}
          onSendMessage={(message, model) => chat.sendMessage(message, model)}
          // ... session 管理 props
        />
      </div>
    </div>
  )
}
```

**这里发生了什么？**

- 页面左右分两栏。
- 左侧显示 Source 详情（标题、内容、insights）。
- 右侧显示 ChatPanel。
- `useSourceChat(sourceId)` 初始化 Source Chat 状态。

---

### 第 1 棒：ChatPanel 复用通用聊天组件

**文件位置**：`frontend/src/components/source/ChatPanel.tsx`（第 1 ~ 377 行）

**关键代码**：

```tsx
interface ChatPanelProps {
  messages: SourceChatMessage[]
  isStreaming: boolean
  contextIndicators: SourceChatContextIndicator | null
  onSendMessage: (message: string, modelOverride?: string) => void
  // ...
  contextType?: 'source' | 'notebook'
  // ...
}
```

标题根据 `contextType` 自动切换：

```tsx
{title || (contextType === 'source'
  ? t('chat.chatWith').replace('{name}', t('navigation.sources'))
  : t('chat.chatWith').replace('{name}', t('common.notebook')))}
```

**这里发生了什么？**

- `ChatPanel` 是通用组件，通过 `contextType` 区分 Source Chat 和 Notebook Chat。
- Source Chat 模式下标题显示 "Chat with Source"。

---

### 第 2 棒：useSourceChat 管理状态和处理 SSE

**文件位置**：`frontend/src/lib/hooks/useSourceChat.ts`（第 1 ~ 280 行）

**关键代码 1：发送消息**（第 105 ~ 205 行）：

```ts
const sendMessage = useCallback(async (message: string, modelOverride?: string) => {
  let sessionId = currentSessionId

  // 自动创建 session（如果没有）
  if (!sessionId) {
    const newSession = await sourceChatApi.createSession(sourceId, { title: defaultTitle })
    sessionId = newSession.id
    setCurrentSessionId(sessionId)
  }

  // 乐观添加用户消息
  const userMessage: SourceChatMessage = {
    id: `temp-${Date.now()}`,
    type: 'human',
    content: message,
    timestamp: new Date().toISOString(),
  }
  setMessages(prev => [...prev, userMessage])
  setIsStreaming(true)

  try {
    const response = await sourceChatApi.sendMessage(sourceId, sessionId, {
      message,
      model_override: modelOverride,
    })

    if (!response) throw new Error('No response body')

    const reader = response.getReader()
    const decoder = new TextDecoder()
    let aiMessage: SourceChatMessage | null = null

    while (true) {
      const { done, value } = await reader.read()
      if (done) break

      const text = decoder.decode(value)
      const lines = text.split('\n')

      for (const line of lines) {
        if (line.startsWith('data: ')) {
          const data = JSON.parse(line.slice(6))

          if (data.type === 'ai_message') {
            if (!aiMessage) {
              aiMessage = {
                id: `ai-${Date.now()}`,
                type: 'ai',
                content: data.content || '',
                timestamp: new Date().toISOString(),
              }
              setMessages(prev => [...prev, aiMessage!])
            } else {
              aiMessage.content += data.content || ''
              setMessages(prev => prev.map(msg =>
                msg.id === aiMessage!.id
                  ? { ...msg, content: aiMessage!.content }
                  : msg
              ))
            }
          } else if (data.type === 'context_indicators') {
            setContextIndicators(data.data)
          } else if (data.type === 'error') {
            throw new Error(data.message || 'Stream error')
          }
        }
      }
    }
  } catch (error) { /* ... */ } finally {
    setIsStreaming(false)
    await refetchCurrentSession()
  }
}, [...])
```

**这里发生了什么？**

1. 如果没有当前 Session，自动创建。
2. 乐观添加用户消息到本地状态。
3. 调用 `sourceChatApi.sendMessage()`，用 `fetch` 发起 POST 请求。
4. 获取 `ReadableStream` reader。
5. 循环读取 SSE 数据：
   - `ai_message`：创建或追加 AI 消息内容。
   - `context_indicators`：更新上下文指示器。
   - `error`：抛出错误。
6. 流结束后重新获取 Session 状态。

---

### 第 3 棒：sourceChatApi 用 fetch 发 SSE 请求

**文件位置**：`frontend/src/lib/api/source-chat.ts`（第 1 ~ 100 行）

**关键代码**：

```ts
sendMessage: (sourceId: string, sessionId: string, data: SendMessageRequest) => {
  // 从 localStorage 拿 token（和 axios 拦截器同样逻辑）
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

  const url = `/api/sources/${sourceId}/chat/sessions/${sessionId}/messages`

  return fetch(url, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      ...(token && { Authorization: `Bearer ${token}` }),
    },
    body: JSON.stringify(data),
  }).then(response => {
    if (!response.ok) {
      throw new Error(`HTTP error! status: ${response.status}`)
    }
    return response.body
  })
}
```

**这里发生了什么？**

- SSE 请求不能用 axios，因为 axios 默认不支持 ReadableStream 读取。
- 所以这里用原生 `fetch`。
- URL 被 Next.js rewrite 代理到后端（见 `frontend/next.config.ts`）。
- 手动从 localStorage 读取 token 并加 Authorization 头。

---

### 第 4 棒：后端创建 Source Chat Session

**文件位置**：`api/routers/source_chat.py`（第 87 ~ 129 行）

**关键代码**：

```python
@router.post("/sources/{source_id}/chat/sessions", response_model=ChatSessionResponse)
async def create_source_chat_session(source_id: str, request: CreateSourceChatSessionRequest):
    # 验证 source 存在
    full_source_id = source_id if source_id.startswith("source:") else f"source:{source_id}"
    source = await Source.get(full_source_id)
    if not source:
        raise HTTPException(status_code=404, detail="Source not found")

    session = ChatSession(
        title=request.title or f"Source Chat {asyncio.get_event_loop().time():.0f}",
        model_override=request.model_override,
    )
    await session.save()

    # 通过 refers_to 关系关联到 source
    await session.relate("refers_to", full_source_id)

    return ChatSessionResponse(...)
```

**这里发生了什么？**

1. 验证 source 存在。
2. 创建 `ChatSession` 记录。
3. 用 `refers_to` 边把 session 关联到 source。

---

### 第 5 棒：后端发送消息并返回 SSE

**文件位置**：`api/routers/source_chat.py`（第 483 ~ 554 行）

**关键代码**：

```python
@router.post("/sources/{source_id}/chat/sessions/{session_id}/messages")
async def send_message_to_source_chat(
    source_id: str,
    session_id: str,
    request: SendSourceChatMessageRequest,
):
    full_session_id = session_id if session_id.startswith("chat_session:") else f"chat_session:{session_id}"
    full_source_id = source_id if source_id.startswith("source:") else f"source:{source_id}"

    session = await ChatSession.get(full_session_id)
    source = await Source.get(full_source_id)

    # 验证 session 和 source 的关系
    relation_query = await repo_query(
        "SELECT * FROM refers_to WHERE in = $session_id AND out = $source_id",
        {
            "session_id": ensure_record_id(full_session_id),
            "source_id": ensure_record_id(full_source_id),
        },
    )
    if not relation_query:
        raise HTTPException(status_code=404, detail="Session not found for this source")

    model_override = request.model_override or getattr(session, "model_override", None)

    await session.save()

    return StreamingResponse(
        stream_source_chat_response(
            session_id=full_session_id,
            source_id=full_source_id,
            message=request.message,
            model_override=model_override,
        ),
        media_type="text/plain",
        headers={
            "Cache-Control": "no-cache",
            "Connection": "keep-alive",
            "Content-Type": "text/plain; charset=utf-8",
        },
    )
```

**这里发生了什么？**

1. 验证 session 属于当前 source。
2. 确定模型 override。
3. 返回 `StreamingResponse`，由 `stream_source_chat_response` 生成 SSE 流。

---

### 第 6 棒：stream_source_chat_response 生成 SSE 流

**文件位置**：`api/routers/source_chat.py`（第 417 ~ 481 行）

**关键代码**：

```python
async def stream_source_chat_response(
    session_id: str,
    source_id: str,
    message: str,
    model_override: Optional[str] = None,
) -> AsyncGenerator[str, None]:
    # 获取当前 LangGraph 状态
    current_state = await asyncio.to_thread(
        source_chat_graph.get_state,
        config=RunnableConfig(configurable={"thread_id": session_id}),
    )

    state_values = current_state.values if current_state else {}
    state_values["messages"] = state_values.get("messages", [])
    state_values["source_id"] = source_id
    state_values["model_override"] = model_override

    # 追加用户消息
    user_message = HumanMessage(content=message)
    state_values["messages"].append(user_message)

    # 发送 user_message 事件
    user_event = {"type": "user_message", "content": message, "timestamp": None}
    yield f"data: {json.dumps(user_event)}\n\n"

    # 同步调用 source_chat_graph
    result = source_chat_graph.invoke(
        input=state_values,
        config=RunnableConfig(configurable={"thread_id": session_id, "model_id": model_override}),
    )

    # 发送 AI 消息
    if "messages" in result:
        for msg in result["messages"]:
            if hasattr(msg, "type") and msg.type == "ai":
                ai_event = {
                    "type": "ai_message",
                    "content": msg.content if hasattr(msg, "content") else str(msg),
                    "timestamp": None,
                }
                yield f"data: {json.dumps(ai_event)}\n\n"

    # 发送 context_indicators 事件
    if "context_indicators" in result:
        context_event = {"type": "context_indicators", "data": result["context_indicators"]}
        yield f"data: {json.dumps(context_event)}\n\n"

    # 发送完成信号
    completion_event = {"type": "complete"}
    yield f"data: {json.dumps(completion_event)}\n\n"
```

**这里发生了什么？**

1. 读取 LangGraph 当前状态（历史消息）。
2. 组装 state，追加用户消息。
3. 先发送 `user_message` 事件给前端。
4. 调用 `source_chat_graph.invoke()` 执行 LangGraph。
5. 把 AI 消息、上下文指示器、完成信号以 SSE 事件形式发送。

---

### 第 7 棒：LangGraph source_chat.py 工作流

**文件位置**：`sunrise_note/graphs/source_chat.py`（第 1 ~ 260 行）

**状态定义**（第 23 ~ 30 行）：

```python
class SourceChatState(TypedDict):
    messages: Annotated[list, add_messages]
    source_id: str
    source: Optional[Source]
    insights: Optional[List[SourceInsight]]
    context: Optional[str]
    model_override: Optional[str]
    context_indicators: Optional[Dict[str, List[str]]]
```

**图结构**（第 243 ~ 255 行）：

```python
conn = sqlite3.connect(LANGGRAPH_CHECKPOINT_FILE, check_same_thread=False)
memory = SqliteSaver(conn)

source_chat_state = StateGraph(SourceChatState)
source_chat_state.add_node("source_chat_agent", call_model_with_source_context)
source_chat_state.add_edge(START, "source_chat_agent")
source_chat_state.add_edge("source_chat_agent", END)
source_chat_graph = source_chat_state.compile(checkpointer=memory)
```

**这里发生了什么？**

- 和 Notebook Chat 类似，也是单节点图。
- 节点内调用 `ContextBuilder` 构建 Source 上下文。
- 用 `SqliteSaver` 持久化状态。

---

### 第 8 棒：ContextBuilder 构建 Source 上下文

**文件位置**：`sunrise_note/utils/context_builder.py`（第 59 ~ 208 行）

**关键代码**：

```python
async def build(self) -> Dict[str, Any]:
    logger.info("Starting context building")
    self.items = []

    if self.source_id:
        await self._add_source_context(self.source_id)

    if self.notebook_id:
        await self._add_notebook_context(self.notebook_id)

    await self._process_custom_params()
    self.remove_duplicates()
    self.prioritize()

    if self.max_tokens:
        self.truncate_to_fit(self.max_tokens)

    return self._format_response()
```

**添加 Source 上下文**（第 142 ~ 208 行）：

```python
async def _add_source_context(self, source_id: str, inclusion_level: str = "insights") -> None:
    full_source_id = source_id if source_id.startswith("source:") else f"source:{source_id}"
    source = await Source.get(full_source_id)
    if not source:
        logger.warning(f"Source {source_id} not found")
        return

    context_size = "long" if "full content" in inclusion_level else "short"
    source_context = await source.get_context(context_size=context_size)

    item = ContextItem(id=source.id or "", type="source", content=source_context, priority=100)
    self.add_item(item)

    if self.include_insights and "insights" in inclusion_level:
        insights = await source.get_insights()
        for insight in insights:
            insight_item = ContextItem(
                id=insight.id or "",
                type="insight",
                content={...},
                priority=75,
            )
            self.add_item(insight_item)
```

**这里发生了什么？**

1. 根据 `source_id` 加载 Source。
2. 根据 inclusion_level 决定获取 `short`（insights）或 `long`（全文）上下文。
3. 如果包含 insights，把每个 insight 也作为上下文项。
4. 去重、排序、按 max_tokens 截断。
5. 返回格式化的上下文数据。

---

### 第 9 棒：agent 节点调用 LLM

**文件位置**：`sunrise_note/graphs/source_chat.py`（第 54 ~ 187 行）

**关键代码**：

```python
async def _call_model_with_source_context_inner(...) -> dict:
    source_id = state["source_id"]

    # 构建上下文
    def build_context():
        new_loop = asyncio.new_event_loop()
        try:
            asyncio.set_event_loop(new_loop)
            context_builder = ContextBuilder(
                source_id=source_id,
                include_insights=True,
                include_notes=False,
                max_tokens=50000,
            )
            return new_loop.run_until_complete(context_builder.build())
        finally:
            new_loop.close()
            asyncio.set_event_loop(None)

    context_data = await asyncio.to_thread(build_context)

    # 提取 source 和 insights
    source = None
    insights = []
    context_indicators = {"sources": [], "insights": []}
    if context_data.get("sources"):
        source_info = context_data["sources"][0]
        source = Source(**source_info) if isinstance(source_info, dict) else source_info
        context_indicators["sources"].append(source.id)

    if context_data.get("insights"):
        for insight_data in context_data["insights"]:
            insight = SourceInsight(**insight_data) if isinstance(insight_data, dict) else insight_data
            insights.append(insight)
            context_indicators["insights"].append(insight.id)

    # 格式化上下文
    formatted_context = _format_source_context(context_data)

    # 渲染 prompt
    prompt_data = {
        "source": source.model_dump() if source else None,
        "insights": [insight.model_dump() for insight in insights] if insights else [],
        "context": formatted_context,
        "context_indicators": context_indicators,
    }
    system_prompt = Prompter(prompt_template="source_chat/system").render(data=prompt_data)
    payload = [SystemMessage(content=system_prompt)] + state.get("messages", [])

    # 调用 LLM
    model = await provision_langchain_model(str(payload), model_id, "chat", max_tokens=8192)
    ai_message = model.invoke(payload)

    content = extract_text_content(ai_message.content)
    cleaned_content = clean_thinking_content(content)
    cleaned_message = ai_message.model_copy(update={"content": cleaned_content})

    return {
        "messages": cleaned_message,
        "source": source,
        "insights": insights,
        "context": formatted_context,
        "context_indicators": context_indicators,
    }
```

**这里发生了什么？**

1. 用 `ContextBuilder` 获取 Source + insights。
2. 格式化上下文（标记 Source 内容、Insight 内容）。
3. 渲染 `source_chat/system.jinja` 模板。
4. system prompt + 历史消息 组成 payload。
5. 调用 LLM。
6. 返回 AI 消息和上下文指示器。

---

### 第 10 棒：Source Chat 的 Prompt 模板

**文件位置**：`prompts/source_chat/system.jinja`

关键内容：

```jinja
# SYSTEM ROLE
You are a specialized research assistant focused on helping users deeply understand and analyze a specific source document.

{% if source %}
# SOURCE INFORMATION
**Source ID:** {{ source.id }}
**Title:** {{ source.title or "No title" }}
{% if source.topics %}
**Topics:** {{ source.topics | join(", ") }}
{% endif %}
{% endif %}

{% if context %}
# SOURCE CONTEXT
{{ context }}
{% endif %}

# CITING INSTRUCTIONS
When referencing information from the source or its insights, always include citations using the document IDs.
- For source content: [{{ source.id if source else "source:id" }}]
- For insights: [insight_id]
```

**这里发生了什么？**

- 模板告诉 AI：你是一个研究助手，专注于帮助用户理解某个 Source。
- 把 Source 信息、上下文、引用规则注入。
- AI 回答时会引用 Source ID 或 Insight ID。

---

## 3. Source Chat 完整数据流

```
用户进入 /sources/{id}
        │
        ▼
SourceDetailPage 调用 useSourceChat(sourceId)
        │
        ▼
useSourceChat 加载 sessions 列表
        │
        ▼
用户在 ChatPanel 输入问题，点击发送
        │
        ▼
useSourceChat.sendMessage()
        │
        ├─ 如果没有 session，创建 chat_session，建立 refers_to → source
        │
        └─ sourceChatApi.sendMessage() 用 fetch 发起 POST
           │
           ▼
        Next.js rewrite → FastAPI
           │
           ▼
        send_message_to_source_chat()
           │
           ▼
        stream_source_chat_response() 生成 SSE
           │
           ▼
        source_chat_graph.invoke()
           │
           ▼
        call_model_with_source_context()
           │
           ├─ ContextBuilder 构建 source + insights 上下文
           ├─ Prompter 渲染 source_chat/system.jinja
           ├─ provision_langchain_model 选择模型
           └─ LLM 生成回复
           │
           ▼
        SSE 流返回：user_message → ai_message → context_indicators → complete
           │
           ▼
        前端解析 SSE，追加/更新 AI 消息
```

---

## 4. 关键代码地图

| 步骤 | 文件路径 | 关键函数/组件 | 行号 |
|------|----------|--------------|------|
| Source 详情页 | `frontend/src/app/(dashboard)/sources/[id]/page.tsx` | `SourceDetailPage` | 1 ~ 120 |
| Source 列表 | `frontend/src/app/(dashboard)/sources/page.tsx` | `SourcesPage` | 1 ~ 280 |
| 通用 ChatPanel | `frontend/src/components/source/ChatPanel.tsx` | `ChatPanel` | 1 ~ 377 |
| Source Chat Hook | `frontend/src/lib/hooks/useSourceChat.ts` | `useSourceChat` | 1 ~ 280 |
| Source Chat API | `frontend/src/lib/api/source-chat.ts` | `sourceChatApi.sendMessage` | 49 ~ 84 |
| Next.js 重写 | `frontend/next.config.ts` | rewrites | 18 ~ 31 |
| 后端 Router | `api/routers/source_chat.py` | `create_source_chat_session` | 87 ~ 129 |
| 后端 Router | `api/routers/source_chat.py` | `send_message_to_source_chat` | 483 ~ 554 |
| SSE 生成器 | `api/routers/source_chat.py` | `stream_source_chat_response` | 417 ~ 481 |
| Source Chat Graph | `sunrise_note/graphs/source_chat.py` | `graph` / `call_model_with_source_context` | 1 ~ 260 |
| ContextBuilder | `sunrise_note/utils/context_builder.py` | `ContextBuilder.build` | 59 ~ 208 |
| 模型供应 | `sunrise_note/ai/provision.py` | `provision_langchain_model` | 10 ~ 61 |
| Prompt 模板 | `prompts/source_chat/system.jinja` | system prompt | - |
| ChatSession Domain | `sunrise_note/domain/notebook.py` | `ChatSession` | 679 ~ 693 |
| refers_to 边 | `sunrise_note/database/migrations_pg/versions/` | refers_to 扩展 | 5 ~ 10 |
| SQLite Checkpoint | `sunrise_note/config.py` | `LANGGRAPH_CHECKPOINT_FILE` | 6 ~ 9 |

---

## 5. 这个用例学到的核心概念

| 概念 | 解释 |
|------|------|
| SSE | 服务器向浏览器单向推送实时数据 |
| ReadableStream | 浏览器读取流式响应的 API |
| ContextBuilder | 自动构建 Source/Notebook 上下文的工具 |
| Source Context | source 的 short（insights）或 long（全文）表示 |
| 引用 | AI 回答中标注 `[source:id]` 或 `[insight_id]` |
| SqliteSaver | LangGraph 用 SQLite 持久化状态 |

---

## 6. 下一步

Source Chat 让你能和单个 Source 对话。下一步可以学习：

1. **Ask 知识库问答**：向整个知识库自动检索并综合回答 → [06-ask-question.md](06-ask-question.md)
2. **Search 搜索**：手动执行全文/向量搜索 → [07-search.md](07-search.md)
3. **Podcast 生成**：把 Source/Notebook 内容生成播客 → [08-podcast-generation.md](08-podcast-generation.md)

建议先读 **Ask 知识库问答**，它是 Source Chat 的「升级版」——自动检索多个 Source 并综合回答。
