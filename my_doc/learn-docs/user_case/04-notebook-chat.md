# Use Case 04：Notebook Chat

> **说明**：本文档基于项目早期采用 SurrealDB 时编写，当前项目已迁移至 PostgreSQL + pgvector。文中涉及的 SurrealDB 具体命令与端口等内容仅作历史参考。


> 建议先读 [01-notebook-crud.md](01-notebook-crud.md)、[02-source-upload.md](02-source-upload.md)、[03-note-management.md](03-note-management.md)。

**用户故事**：用户打开一个 Notebook，在右侧 Chat 面板输入问题，AI 根据 Notebook 中用户选中的 Sources 和 Notes 回答。用户可以持续多轮对话，AI 会记住之前的聊天历史。

这个用例引入了：

- LangGraph 工作流编排
- 上下文选择（ContextToggle）
- 聊天历史持久化（SqliteSaver）
- LLM 模型动态选择

---

## 0. 前置概念

### 0.1 什么是 RAG？

RAG = **R**etrieval-**A**ugmented **G**eneration（检索增强生成）。

简单理解：用户提问时，先从知识库中找到最相关的内容，然后把相关内容 + 用户问题一起交给 AI，让 AI 基于这些内容回答。

Notebook Chat 就是一种 RAG：用户手动选择 Source/Note 作为上下文，AI 基于这些上下文回答。

### 0.2 什么是多轮对话？

多轮对话就是 AI 能记住之前的对话历史。比如：

- 用户：「这篇文章讲了什么？」
- AI：「讲了 Transformer 架构。」
- 用户：「它有什么优点？」
- AI：「根据前面的文章，Transformer 的优点是……」

如果 AI 没有历史记忆，第二问就听不懂了。Notebook Chat 会把所有消息保存下来，每次提问都带上历史。

### 0.3 什么是 SSE？

SSE = **Server-Sent Events**，服务器向浏览器推送实时数据。

Notebook Chat 目前是同步调用（等 AI 全部生成完再显示）。但 Source Chat 使用了 SSE，可以一个字一个字地流式显示。后面讲 Source Chat 时会详细说 SSE。

### 0.4 上下文选择的三种模式

Notebook Chat 中，每个 Source/Note 有三种上下文模式：

| 模式 | 含义 |
|------|------|
| `off` | 不包含这个 Source/Note |
| `insights` | 只包含 Source 的 insights（要点摘要） |
| `full` | 包含 Source/Note 的完整内容 |

用户通过 Source/Note 卡片上的 `ContextToggle` 切换。

---

## 1. 涉及技术总览

| 层级 | 技术 | 在本用例中的作用 |
|------|------|----------------|
| 前端 | Next.js + React | Notebook 详情页、Chat 面板 |
| 前端数据 | TanStack Query | Session 管理、发送消息 |
| 前端状态 | React useState | 消息列表、输入框、上下文选择 |
| 上下文选择 | ContextToggle | 选择 Source/Note 的上下文模式 |
| 后端 | FastAPI | Chat Session CRUD、执行聊天 |
| 工作流 | LangGraph (chat.py) | 拼接 system prompt + messages，调用 LLM |
| 模型供应 | provision_langchain_model | 根据 token 数动态选择模型 |
| 历史持久化 | SqliteSaver | 把 LangGraph 状态保存到 SQLite |
| 数据库 | PostgreSQL + pgvector | chat_session 表、refers_to 边 |
| Prompt | Jinja2 (chat/system.jinja) | system prompt 模板 |

---

## 2. 完整串讲：在 Notebook 中和 AI 对话

### 故事开始：用户打开 Notebook 详情页

**文件位置**：`frontend/src/app/(dashboard)/notebooks/[id]/page.tsx`（第 1 ~ 268 行）

Notebook 详情页右侧是 Chat 面板。

**关键代码**（第 254 ~ 262 行）：

```tsx
<div className="transition-all duration-150 flex-1 min-w-0 lg:pr-6 lg:-mr-6">
  <ChatColumn
    notebookId={notebookId}
    contextSelections={contextSelections}
    sources={sources}
    sourcesLoading={sourcesLoading}
  />
</div>
```

移动端通过 Tabs 切换到 chat（第 167 ~ 170 行）：

```tsx
<TabsTrigger value="chat" className="gap-2">
  <MessageSquare className="h-4 w-4" />
  {t('common.chat')}
</TabsTrigger>
```

---

### 第 1 棒：ChatColumn 渲染聊天面板

**文件位置**：`frontend/src/app/(dashboard)/notebooks/components/ChatColumn.tsx`（第 1 ~ 115 行）

**关键代码**：

```tsx
export function ChatColumn({ notebookId, contextSelections, sources, sourcesLoading }: ChatColumnProps) {
  return (
    <div className="h-full flex flex-col">
      <ChatPanel
        notebookId={notebookId}
        contextSelections={contextSelections}
        sources={sources}
        sourcesLoading={sourcesLoading}
      />
    </div>
  )
}
```

**这里发生了什么？**

- `ChatColumn` 只是一个容器。
- 真正的聊天逻辑在 `ChatPanel` 组件中。

---

### 第 2 棒：ChatPanel 管理聊天界面

**文件位置**：`frontend/src/components/source/ChatPanel.tsx`（第 1 ~ 377 行）

**关键代码 1：消息列表**（第 180 ~ 226 行）：

```tsx
{messages.map((message) => (
  <div
    key={message.id}
    className={`flex gap-3 ${message.type === 'human' ? 'justify-end' : 'justify-start'}`}
  >
    {message.type === 'ai' && (
      <div className="flex-shrink-0">
        <div className="h-8 w-8 rounded-full bg-primary/10 flex items-center justify-center">
          <Bot className="h-4 w-4" />
        </div>
      </div>
    )}
    <div className="flex flex-col gap-2 max-w-[80%]">
      <div className={`rounded-lg px-4 py-2 ${message.type === 'human' ? 'bg-primary text-primary-foreground' : 'bg-muted'}`}>
        {message.type === 'ai' ? (
          <AIMessageContent content={message.content} onReferenceClick={handleReferenceClick} />
        ) : (
          <p className="text-sm break-all">{message.content}</p>
        )}
      </div>
      {message.type === 'ai' && (
        <MessageActions content={message.content} notebookId={notebookId} />
      )}
    </div>
  </div>
))}
```

**关键代码 2：输入框与发送**（第 295 ~ 320 行）：

```tsx
<Textarea
  id={chatInputId}
  value={input}
  onChange={(e) => setInput(e.target.value)}
  onKeyDown={handleKeyDown}
  placeholder={...}
  disabled={isStreaming}
/>
<Button onClick={handleSend} disabled={!input.trim() || isStreaming}>
  <Send className="h-4 w-4" />
</Button>
```

**关键代码 3：快捷键发送**（第 113 ~ 122 行）：

```tsx
const handleKeyDown = (e: React.KeyboardEvent) => {
  const isMac = typeof navigator !== 'undefined' && navigator.userAgent.toUpperCase().indexOf('MAC') >= 0
  const isModifierPressed = isMac ? e.metaKey : e.ctrlKey
  if (e.key === 'Enter' && isModifierPressed) {
    e.preventDefault()
    handleSend()
  }
}
```

**这里发生了什么？**

- `ChatPanel` 显示消息列表、输入框、Session 管理、模型选择器。
- 用户按 `Cmd/Ctrl + Enter` 或点击发送按钮发送消息。
- AI 消息支持引用点击（`onReferenceClick`）和保存为 Note（`MessageActions`）。

---

### 第 3 棒：用户选择上下文

**文件位置**：`frontend/src/components/common/ContextToggle.tsx`（第 1 ~ 88 行）

**关键代码**：

```tsx
const availableModes: ContextMode[] = hasInsights
  ? ['off', 'insights', 'full']
  : ['off', 'full']

const handleClick = (e: React.MouseEvent) => {
  e.stopPropagation()
  const currentIndex = availableModes.indexOf(mode)
  const nextIndex = (currentIndex + 1) % availableModes.length
  onChange(availableModes[nextIndex])
}
```

**上下文模式定义**：`frontend/src/lib/types/notebook-context.ts`（第 1 ~ 7 行）

```ts
export type ContextMode = 'off' | 'insights' | 'full'

export interface ContextSelections {
  sources: Record<string, ContextMode>
  notes: Record<string, ContextMode>
}
```

**SourceCard 集成**：`frontend/src/components/sources/SourceCard.tsx`（第 298 ~ 306 行）

```tsx
{onContextModeChange && contextMode && (
  <ContextToggle
    mode={contextMode}
    hasInsights={source.insights_count > 0}
    onChange={onContextModeChange}
  />
)}
```

**这里发生了什么？**

- 用户在 Source/Note 卡片上看到一个切换按钮。
- 点击在 `off → insights → full → off` 之间循环切换。
- 选择的模式保存在 `contextSelections` 状态中。

---

### 第 4 棒：useNotebookChat 发送消息

**文件位置**：`frontend/src/lib/hooks/useNotebookChat.ts`（第 1 ~ 280 行）

**关键代码 1：构建上下文**（第 133 ~ 173 行）：

```ts
const buildContext = useCallback(async () => {
  const context_config: { sources: Record<string, string>, notes: Record<string, string> } = { sources: {}, notes: {} }

  sources.forEach(source => {
    const mode = contextSelections.sources[source.id]
    if (mode === 'insights') context_config.sources[source.id] = 'insights'
    else if (mode === 'full') context_config.sources[source.id] = 'full content'
    else context_config.sources[source.id] = 'not in'
  })

  notes.forEach(note => {
    const mode = contextSelections.notes[note.id]
    if (mode === 'full') context_config.notes[note.id] = 'full content'
    else context_config.notes[note.id] = 'not in'
  })

  const response = await chatApi.buildContext({ notebook_id: notebookId, context_config })
  setTokenCount(response.token_count)
  setCharCount(response.char_count)
  return response.context
}, [...])
```

**关键代码 2：发送消息**（第 176 ~ 248 行）：

```ts
const sendMessage = useCallback(async (message: string, modelOverride?: string) => {
  let sessionId = currentSessionId

  // 自动创建 session（如果没有）
  if (!sessionId) {
    const newSession = await chatApi.createSession({
      notebook_id: notebookId,
      title: defaultTitle,
      model_override: pendingModelOverride ?? undefined,
    })
    sessionId = newSession.id
    setCurrentSessionId(sessionId)
  }

  // 乐观更新用户消息
  const userMessage: NotebookChatMessage = { id: `temp-${Date.now()}`, type: 'human', content: message }
  setMessages(prev => [...prev, userMessage])
  setIsSending(true)

  // 构建上下文 + 发送
  const context = await buildContext()
  const response = await chatApi.sendMessage({
    session_id: sessionId,
    message,
    context,
    model_override: modelOverride ?? (currentSession?.model_override ?? undefined),
  })

  // 用后端返回的完整消息列表替换
  setMessages(response.messages)
  await refetchCurrentSession()
}, [...])
```

**这里发生了什么？**

1. 如果没有当前 Session，自动创建一个。
2. 把用户消息先加入本地 `messages` 状态（乐观更新）。
3. 调用 `chatApi.buildContext()`，根据用户选择的 Source/Note 模式构建上下文。
4. 调用 `chatApi.sendMessage()` 把问题、上下文、session_id 发给后端。
5. 后端返回完整消息列表，替换本地状态。

---

### 第 5 棒：chatApi 调用后端

**文件位置**：`frontend/src/lib/api/chat.ts`（第 1 ~ 71 行）

**关键代码**：

```ts
export const chatApi = {
  listSessions: async (notebookId: string) => { ... },
  createSession: async (data: CreateNotebookChatSessionRequest) => { ... },
  getSession: async (sessionId: string) => { ... },
  updateSession: async (sessionId: string, data: UpdateNotebookChatSessionRequest) => { ... },
  deleteSession: async (sessionId: string) => { ... },
  sendMessage: async (data: SendNotebookChatMessageRequest) => {
    const response = await apiClient.post<{
      session_id: string
      messages: NotebookChatMessage[]
    }>('/chat/execute', data)
    return response.data
  },
  buildContext: async (data: BuildContextRequest) => {
    const response = await apiClient.post<BuildContextResponse>('/chat/context', data)
    return response.data
  },
}
```

**这里发生了什么？**

- `sendMessage` 是同步 POST，等待后端完整返回。
- `buildContext` 先请求后端组装上下文。

---

### 第 6 棒：后端构建上下文

**文件位置**：`api/routers/chat.py`（第 421 ~ 526 行）

**关键代码**：

```python
@router.post("/chat/context", response_model=BuildContextResponse)
async def build_context(request: BuildContextRequest):
    notebook = await Notebook.get(request.notebook_id)

    context_data: dict[str, list[dict[str, str]]] = {"sources": [], "notes": []}
    total_content = ""

    # 处理 sources
    for source_id, status in request.context_config.get("sources", {}).items():
        if "not in" in status:
            continue
        source = await Source.get(full_source_id)
        if "insights" in status:
            source_context = await source.get_context(context_size="short")
        elif "full content" in status:
            source_context = await source.get_context(context_size="long")
        context_data["sources"].append(source_context)
        total_content += str(source_context)

    # 处理 notes
    for note_id, status in request.context_config.get("notes", {}).items():
        if "not in" in status:
            continue
        note = await Note.get(full_note_id)
        if "full content" in status:
            note_context = note.get_context(context_size="long")
        context_data["notes"].append(note_context)
        total_content += str(note_context)

    char_count = len(total_content)
    estimated_tokens = token_count(total_content) if total_content else 0

    return BuildContextResponse(context=context_data, token_count=estimated_tokens, char_count=char_count)
```

**这里发生了什么？**

1. 根据 `context_config` 中的 source/note 模式：
   - `insights`：调用 `source.get_context("short")` 获取要点。
   - `full content`：调用 `source.get_context("long")` 或 `note.get_context("long")` 获取完整内容。
   - `not in`：跳过。
2. 计算 token 数和字符数，返回给前端显示。

---

### 第 7 棒：后端创建 Chat Session

**文件位置**：`api/routers/chat.py`（第 137 ~ 172 行）

**关键代码**：

```python
@router.post("/chat/sessions", response_model=ChatSessionResponse)
async def create_session(request: CreateSessionRequest):
    notebook = await Notebook.get(request.notebook_id)
    if not notebook:
        raise HTTPException(status_code=404, detail="Notebook not found")

    session = ChatSession(
        title=request.title or f"Chat Session {asyncio.get_event_loop().time():.0f}",
        model_override=request.model_override,
    )
    await session.save()

    await session.relate_to_notebook(request.notebook_id)

    return ChatSessionResponse(...)
```

**这里发生了什么？**

1. 创建 `ChatSession` 记录。
2. 调用 `relate_to_notebook()` 建立 `refers_to` 边。

---

### 第 8 棒：后端执行聊天

**文件位置**：`api/routers/chat.py`（第 330 ~ 418 行）

**关键代码**：

```python
@router.post("/chat/execute", response_model=ExecuteChatResponse)
async def execute_chat(request: ExecuteChatRequest):
    full_session_id = request.session_id if request.session_id.startswith("chat_session:") else f"chat_session:{request.session_id}"
    session = await ChatSession.get(full_session_id)

    # 查询 session 关联的 notebook
    notebook_query = await repo_query(
        "SELECT out FROM refers_to WHERE in = $session_id",
        {"session_id": ensure_record_id(full_session_id)},
    )
    notebook = None
    if notebook_query:
        notebook = await Notebook.get(notebook_query[0]["out"])

    # 确定模型 override
    model_override = (
        request.model_override
        if request.model_override is not None
        else getattr(session, "model_override", None)
    )

    # 获取当前 LangGraph 状态（历史消息）
    current_state = await asyncio.to_thread(
        chat_graph.get_state,
        config=RunnableConfig(configurable={"thread_id": full_session_id}),
    )

    # 准备状态
    state_values = current_state.values if current_state else {}
    state_values["messages"] = state_values.get("messages", [])
    state_values["context"] = request.context
    state_values["notebook"] = notebook
    state_values["model_override"] = model_override

    # 追加用户消息
    user_message = HumanMessage(content=request.message)
    state_values["messages"].append(user_message)

    # 调用 LangGraph
    result = chat_graph.invoke(
        input=state_values,
        config=RunnableConfig(configurable={
            "thread_id": full_session_id,
            "model_id": model_override,
        }),
    )

    # 更新 session 时间戳并返回
    await session.save()
    messages = [...]
    return ExecuteChatResponse(session_id=request.session_id, messages=messages)
```

**这里发生了什么？**

1. 获取 Session 关联的 Notebook。
2. 从 `chat_graph.get_state()` 读取历史消息。
3. 组装 `state_values`：messages、context、notebook、model_override。
4. 追加用户新消息。
5. 调用 `chat_graph.invoke()` 执行 LangGraph。
6. LangGraph 返回 AI 回复，构造消息列表返回前端。

---

### 第 9 棒：LangGraph chat.py 工作流

**文件位置**：`sunrise_note/graphs/chat.py`（第 1 ~ 98 行）

**状态定义**（第 22 ~ 28 行）：

```python
class ThreadState(TypedDict):
    messages: Annotated[list, add_messages]
    notebook: Optional[Notebook]
    context: Optional[str]
    context_config: Optional[dict]
    model_override: Optional[str]
```

**图结构**（第 94 ~ 98 行）：

```python
agent_state = StateGraph(ThreadState)
agent_state.add_node("agent", call_model_with_messages)
agent_state.add_edge(START, "agent")
agent_state.add_edge("agent", END)
graph = agent_state.compile(checkpointer=memory)
```

**这个图非常简单**：`START → agent → END`，只有一个节点。

---

### 第 10 棒：agent 节点调用 LLM

**文件位置**：`sunrise_note/graphs/chat.py`（第 30 ~ 85 行）

**关键代码**：

```python
def call_model_with_messages(state: ThreadState, config: RunnableConfig) -> dict:
    system_prompt = Prompter(prompt_template="chat/system").render(data=state)
    payload = [SystemMessage(content=system_prompt)] + state.get("messages", [])
    model_id = config.get("configurable", {}).get("model_id") or state.get("model_override")

    # 异步模型供应在同步 LangGraph 节点中的兼容处理
    def run_in_new_loop():
        new_loop = asyncio.new_event_loop()
        try:
            asyncio.set_event_loop(new_loop)
            return new_loop.run_until_complete(
                provision_langchain_model(str(payload), model_id, "chat", max_tokens=8192)
            )
        finally:
            new_loop.close()

    try:
        asyncio.get_running_loop()
        import concurrent.futures
        with concurrent.futures.ThreadPoolExecutor() as executor:
            future = executor.submit(run_in_new_loop)
            model = future.result()
    except RuntimeError:
        model = asyncio.run(provision_langchain_model(...))

    ai_message = model.invoke(payload)

    content = extract_text_content(ai_message.content)
    cleaned_content = clean_thinking_content(content)
    cleaned_message = ai_message.model_copy(update={"content": cleaned_content})

    return {"messages": cleaned_message}
```

**这里发生了什么？**

1. 用 Jinja2 模板 `chat/system.jinja` 渲染 system prompt。
2. system prompt + 历史消息 + 当前用户消息 组成完整 payload。
3. `provision_langchain_model()` 根据 token 数动态选择模型。
4. 调用 LLM。
5. 清洗思考内容，返回 AI 消息。

---

### 第 11 棒：provision_langchain_model 模型选择

**文件位置**：`sunrise_note/ai/provision.py`（第 10 ~ 61 行）

**关键代码**：

```python
async def provision_langchain_model(content, model_id, default_type, **kwargs):
    tokens = token_count(content)
    model = None

    if tokens > 105_000:
        model = await model_manager.get_default_model("large_context", **kwargs)
    elif model_id:
        model = await model_manager.get_model(model_id, **kwargs)
    else:
        model = await model_manager.get_default_model(default_type, **kwargs)

    if model is None:
        raise ConfigurationError(...)

    return model.to_langchain()
```

**这里发生了什么？**

- 如果上下文 token 超过 105k，自动切换到大上下文模型。
- 如果用户指定了 model_override，使用指定模型。
- 否则使用默认 chat 模型。
- 返回 LangChain 可用的模型对象。

---

### 第 12 棒：SqliteSaver 持久化聊天历史

**文件位置**：`sunrise_note/config.py`（第 6 ~ 9 行）

```python
sqlite_folder = f"{DATA_FOLDER}/sqlite-db"
os.makedirs(sqlite_folder, exist_ok=True)
LANGGRAPH_CHECKPOINT_FILE = f"{sqlite_folder}/checkpoints.sqlite"
```

**文件位置**：`sunrise_note/graphs/chat.py`（第 88 ~ 92 行）

```python
conn = sqlite3.connect(
    LANGGRAPH_CHECKPOINT_FILE,
    check_same_thread=False,
)
memory = SqliteSaver(conn)
```

**这里发生了什么？**

- `chat_graph.compile(checkpointer=memory)` 把 `SqliteSaver` 作为检查点。
- 每次 `chat_graph.invoke()` 后，状态自动保存到 SQLite。
- 下次用同一个 `thread_id`（即 session_id）调用时，可以读取历史状态。

---

### 第 13 棒：ChatSession 数据库存储

**文件位置**：`sunrise_note/database/migrations_pg/versions/`（第 1 ~ 7 行）

```sql
DEFINE TABLE IF NOT EXISTS chat_session SCHEMALESS;

DEFINE TABLE IF NOT EXISTS refers_to
TYPE RELATION 
FROM chat_session TO notebook;
```

**文件位置**：`sunrise_note/database/migrations_pg/versions/`（第 5 ~ 10 行）

```sql
DEFINE TABLE OVERWRITE refers_to
TYPE RELATION 
FROM chat_session TO notebook|source;

DEFINE FIELD model_override ON chat_session TYPE option<string>;
```

**文件位置**：`sunrise_note/domain/notebook.py`（第 679 ~ 693 行）

```python
class ChatSession(ObjectModel):
    table_name: ClassVar[str] = "chat_session"
    nullable_fields: ClassVar[set[str]] = {"model_override"}
    title: Optional[str] = None
    model_override: Optional[str] = None

    async def relate_to_notebook(self, notebook_id: str) -> Any:
        return await self.relate("refers_to", notebook_id)
```

**这里发生了什么？**

- `chat_session` 表只存 session 元数据（title、model_override、created、updated）。
- 消息历史存在 SQLite（LangGraph checkpoint）。
- `refers_to` 边关联 session 和 notebook/source。

---

## 3. Notebook Chat 完整数据流

```
用户打开 Notebook 详情页
        │
        ▼
ChatColumn → ChatPanel 渲染
        │
        ▼
用户在 Sources/Notes 列表上选择上下文（off/insights/full）
        │
        ▼
用户在 ChatPanel 输入问题，点击发送
        │
        ▼
useNotebookChat.sendMessage()
        │
        ├─ 如果没有 session，chatApi.createSession() 创建 chat_session
        │  └─ 后端创建 ChatSession 记录，建立 refers_to 边
        │
        ├─ buildContext() → POST /chat/context
        │  └─ 后端根据 source/note 模式组装上下文
        │
        └─ chatApi.sendMessage() → POST /chat/execute
           └─ 后端 chat_graph.invoke()
              ├─ chat_graph.get_state(thread_id=session_id) 读历史
              ├─ 追加用户消息
              ├─ agent 节点：渲染 system prompt + 调用 LLM
              └─ SqliteSaver 自动保存新状态
        │
        ▼
后端返回完整消息列表
        │
        ▼
前端 setMessages(response.messages) → 刷新聊天界面
```

---

## 4. 关键代码地图

| 步骤 | 文件路径 | 关键函数/组件 | 行号 |
|------|----------|--------------|------|
| Notebook 详情页 | `frontend/src/app/(dashboard)/notebooks/[id]/page.tsx` | `NotebookPage` | 1 ~ 268 |
| Chat 列 | `frontend/src/app/(dashboard)/notebooks/components/ChatColumn.tsx` | `ChatColumn` | 1 ~ 115 |
| 聊天面板 | `frontend/src/components/source/ChatPanel.tsx` | `ChatPanel` | 1 ~ 377 |
| 上下文切换 | `frontend/src/components/common/ContextToggle.tsx` | `ContextToggle` | 1 ~ 88 |
| 上下文类型 | `frontend/src/lib/types/notebook-context.ts` | `ContextMode` | 1 ~ 7 |
| Notebook Chat Hook | `frontend/src/lib/hooks/useNotebookChat.ts` | `useNotebookChat` | 1 ~ 280 |
| Chat API | `frontend/src/lib/api/chat.ts` | `chatApi` | 1 ~ 71 |
| 后端 Router | `api/routers/chat.py` | `create_session/execute_chat/build_context` | 137 ~ 526 |
| Chat Graph | `sunrise_note/graphs/chat.py` | `graph` / `call_model_with_messages` | 1 ~ 98 |
| 模型供应 | `sunrise_note/ai/provision.py` | `provision_langchain_model` | 10 ~ 61 |
| 提示词模板 | `prompts/chat/system.jinja` | system prompt | - |
| ChatSession Domain | `sunrise_note/domain/notebook.py` | `ChatSession` | 679 ~ 693 |
| chat_session 表 | `sunrise_note/database/migrations_pg/versions/` | chat_session 定义 | 1 ~ 7 |
| refers_to 边 | `sunrise_note/database/migrations_pg/versions/` | refers_to 扩展 | 5 ~ 10 |
| SQLite 配置 | `sunrise_note/config.py` | `LANGGRAPH_CHECKPOINT_FILE` | 6 ~ 9 |

---

## 5. 这个用例学到的核心概念

| 概念 | 解释 |
|------|------|
| RAG | 检索增强生成，基于上下文让 AI 回答 |
| 多轮对话 | AI 记住历史消息，连续对话 |
| Context Mode | `off/insights/full` 三种上下文模式 |
| LangGraph checkpoint | 用 SqliteSaver 持久化图状态 |
| thread_id | LangGraph 用 session_id 作为线程 ID 读取历史 |
| provision_langchain_model | 根据 token 数自动选择模型 |
| System Prompt | 告诉 AI 角色、任务、约束的提示词 |

---

## 6. 下一步

Notebook Chat 是同步调用。如果你想学习流式输出，继续读：

- **Source Chat**：基于单个 Source 的流式问答 → [05-source-chat.md](05-source-chat.md)

如果你想学习更复杂的自动检索：

- **Ask 知识库问答**：自动制定检索策略并综合回答 → [06-ask-question.md](06-ask-question.md)
