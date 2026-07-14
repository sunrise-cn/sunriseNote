# Use Case 03：Note 创建与管理

> **说明**：本文档基于项目早期采用 SurrealDB 时编写，当前项目已迁移至 PostgreSQL + pgvector。文中涉及的 SurrealDB 具体命令与端口等内容仅作历史参考。


> 建议先读 [01-notebook-crud.md](01-notebook-crud.md) 和 [02-source-upload.md](02-source-upload.md)。

**用户故事**：用户在 Notebook 详情页点击「Write Note」，在弹窗里输入标题和内容，保存后 Note 出现在 Notebook 的 Notes 列表中。如果内容是 AI 生成的（比如从 Source Chat 保存），系统会自动给它生成一个标题。

这个用例比 Source 上传简单，但引入了：

- AI 自动生成标题（调用 LangGraph）
- Note 的异步嵌入（embed_note）
- `artifact` 边关联 note 和 notebook

---

## 0. 前置概念

### 0.1 Note 和 Source 有什么区别？

| | Source | Note |
|---|---|---|
| 来源 | 外部内容（PDF、URL、文本） | 用户自己写的内容，或 AI 生成的内容 |
| 内容 | 通常很长，需要切分 | 可长可短 |
| 存储 | `source` 表 + `source_embedding` 分块表 | `note` 表，向量直接存在 `note.embedding` 字段 |
| 关系 | `reference` 边：source → notebook | `artifact` 边：note → notebook |
| 处理 | 需要 content-core 提取、切分、异步嵌入 | 保存后直接异步嵌入 |

简单来说：**Source 是「你收集的资料」，Note 是「你写的笔记」**。

### 0.2 什么是 AI Note？

`note_type` 字段有两种值：

- `human`：用户手动写的笔记
- `ai`：AI 生成的内容被保存为笔记

AI Note 的内容通常来自：

- Source Chat 中某条 AI 回复
- Ask 问答结果
- Transformation 输出

当保存 AI Note 时，如果没有提供标题，后端会自动调用 LLM 生成一个标题。

---

## 1. 涉及技术总览

| 层级 | 技术 | 在本用例中的作用 |
|------|------|----------------|
| 前端 | Next.js + React | Notebook 详情页、Note 列表、编辑弹窗 |
| 前端表单 | react-hook-form + zod | Note 编辑器表单 |
| 前端数据 | TanStack Query | 获取 notes、创建/更新/删除 note |
| 后端 | FastAPI | 接收 note CRUD 请求 |
| 后端校验 | Pydantic | NoteCreate / NoteUpdate / NoteResponse |
| AI 标题生成 | LangGraph (prompt.py) | 为 AI Note 自动生成标题 |
| 异步任务 | pg_commands (PostgreSQL-backed command queue) | embed_note 异步生成向量 |
| 数据库 | PostgreSQL + pgvector | note 表、artifact 边、note.embedding |

---

## 2. 完整串讲：创建一条人工 Note

### 故事开始：用户在 Notebook 详情页

**文件位置**：`frontend/src/app/(dashboard)/notebooks/[id]/page.tsx`（第 1 ~ 268 行）

Notebook 详情页中间一栏是 Notes。

**关键代码**（第 244 ~ 251 行）：

```tsx
<NotesColumn
  notes={notes}
  isLoading={notesLoading}
  notebookId={notebookId}
  contextSelections={contextSelections.notes}
  onContextModeChange={(noteId, mode) => handleContextModeChange(noteId, mode, 'note')}
  onBulkContextModeChange={handleBulkNoteContext}
/>
```

页面加载时调用 `useNotes(notebookId)` 获取 Note 列表。

---

### 第 1 棒：NotesColumn 渲染 Note 列表

**文件位置**：`frontend/src/app/(dashboard)/notebooks/components/NotesColumn.tsx`（第 38 ~ 245 行）

**关键代码 1：新建按钮**（第 109 ~ 118 行）：

```tsx
<Button
  size="sm"
  onClick={() => {
    setEditingNote(null)
    setShowAddDialog(true)
  }}
>
  <Plus className="h-4 w-4 mr-2" />
  {t('common.writeNote')}
</Button>
```

**关键代码 2：Note 卡片渲染**（第 136 ~ 212 行）：

```tsx
{notes?.map((note) => (
  <div
    key={note.id}
    onClick={() => setEditingNote(note)}
    // ...
  >
    <h4>{note.title || t('notebooks.untitledNote')}</h4>
    <p>{note.content?.slice(0, 120)}...</p>
  </div>
))}
```

**这里发生了什么？**

- NotesColumn 显示 Note 列表。
- 点击「Write Note」打开 `NoteEditorDialog`。
- 点击某个 Note 也打开弹窗，进入编辑模式。

---

### 第 2 棒：NoteEditorDialog 编辑表单

**文件位置**：`frontend/src/app/(dashboard)/notebooks/components/NoteEditorDialog.tsx`（第 31 ~ 197 行）

**关键代码 1：zod schema**（第 37 ~ 41 行）：

```tsx
const noteSchema = z.object({
  title: z.string().optional(),
  content: z.string().min(1, 'Content is required'),
})
```

**关键代码 2：useForm 配置**（第 54 ~ 67 行）：

```tsx
const {
  register,
  handleSubmit,
  formState: { errors, isValid },
  reset,
  setValue,
  watch,
} = useForm<CreateNoteFormData>({
  resolver: zodResolver(noteSchema),
  mode: 'onChange',
})
```

**关键代码 3：提交逻辑**（第 84 ~ 112 行）：

```tsx
const onSubmit = async (data: CreateNoteFormData) => {
  if (note) {
    await updateNote.mutateAsync({ id: noteIdWithPrefix, data: { ... } })
    if (notebookId) {
      queryClient.invalidateQueries({ queryKey: QUERY_KEYS.notes(notebookId) })
    }
  } else {
    await createNote.mutateAsync({
      title: data.title || undefined,
      content: data.content,
      note_type: 'human',
      notebook_id: notebookId,
    })
  }
  reset()
  onOpenChange(false)
}
```

**这里发生了什么？**

1. 表单校验：content 必填，title 可选。
2. 编辑器是 `MarkdownEditor`（支持 Markdown 格式）。
3. 如果是新建 Note，`note_type` 固定为 `'human'`。
4. 调用 `createNote.mutateAsync(...)` 或 `updateNote.mutateAsync(...)`。

---

### 第 3 棒：useCreateNote mutation

**文件位置**：`frontend/src/lib/hooks/use-notes.ts`（第 16 ~ 46 行）

**关键代码**：

```ts
export function useCreateNote() {
  return useMutation({
    mutationFn: (data: CreateNoteRequest) => notesApi.create(data),
    onSuccess: (_, variables) => {
      queryClient.invalidateQueries({ queryKey: QUERY_KEYS.notes(variables.notebook_id) })
      toast({ title: t('common.success'), description: t('notebooks.noteCreatedSuccess') })
    },
  })
}
```

**这里发生了什么？**

- `mutationFn` 调用 `notesApi.create(data)`。
- 成功后让 `notes` 缓存失效，自动刷新列表。

---

### 第 4 棒：notesApi 发 POST 请求

**文件位置**：`frontend/src/lib/api/notes.ts`（第 4 ~ 28 行）

**关键代码**：

```ts
export const notesApi = {
  create: async (data: CreateNoteRequest) => {
    const response = await apiClient.post<NoteResponse>('/notes', data)
    return response.data
  },
  // ...
}
```

**这里发生了什么？**

- Note 创建请求是普通的 JSON POST，不需要 FormData（因为没有文件）。
- 请求体包含 `title`、`content`、`note_type`、`notebook_id`。

---

### 第 5 棒：FastAPI 后端接收请求

**文件位置**：`api/routers/notes.py`（第 49 ~ 107 行）

**关键代码**：

```python
@router.post("/notes", response_model=NoteResponse)
async def create_note(note_data: NoteCreate):
    title = note_data.title

    # AI 笔记且没标题时，自动生成标题
    if not title and note_data.note_type == "ai" and note_data.content:
        from sunrise_note.graphs.prompt import graph as prompt_graph
        prompt = "Based on the Note below, please provide a Title for this content, with max 15 words"
        result = await prompt_graph.ainvoke({
            "input_text": note_data.content,
            "prompt": prompt,
        })
        title = result.get("output", "Untitled Note")

    new_note = Note(title=title, content=note_data.content, note_type=note_type)
    command_id = await new_note.save()  # 保存并异步嵌入

    if note_data.notebook_id:
        notebook = await Notebook.get(note_data.notebook_id)
        await new_note.add_to_notebook(note_data.notebook_id)

    return NoteResponse(
        id=new_note.id or "",
        ...,
        command_id=str(command_id) if command_id else None,
    )
```

**这里发生了什么？**

1. 如果 note_type 是 `ai` 且没有标题，调用 `prompt_graph` 让 LLM 生成标题。
2. 创建 `Note` 领域对象。
3. `await new_note.save()`：保存到数据库，并异步提交 `embed_note` 任务。
4. 如果传了 `notebook_id`，调用 `add_to_notebook` 建立 `artifact` 边。
5. 返回 `NoteResponse`，包含 `command_id`（嵌入任务 ID）。

---

### 第 6 棒：AI 自动生成标题（仅 AI Note）

**文件位置**：`sunrise_note/graphs/prompt.py`（第 13 ~ 45 行）

**关键代码**：

```python
class PatternChainState(TypedDict):
    prompt: str
    parser: Optional[Any]
    input_text: str
    output: str

async def call_model(state: dict, config: RunnableConfig) -> dict:
    content = state["input_text"]
    system_prompt = Prompter(template_text=state["prompt"], parser=state.get("parser")).render(data=state)
    payload = [SystemMessage(content=system_prompt)] + [HumanMessage(content=content)]
    chain = await provision_langchain_model(
        str(payload),
        config.get("configurable", {}).get("model_id"),
        "transformation",
        max_tokens=5000,
    )
    response = await chain.ainvoke(payload)
    output = clean_thinking_content(extract_text_content(response.content))
    return {"output": output}

agent_state = StateGraph(PatternChainState)
agent_state.add_node("agent", call_model)
agent_state.add_edge(START, "agent")
agent_state.add_edge("agent", END)
graph = agent_state.compile()
```

**这里发生了什么？**

1. `prompt_graph` 是一个极简的 LangGraph：一个节点直接调用 LLM。
2. 把用户定义的 prompt 和输入文本传给 LLM。
3. LLM 返回一个标题（最多 15 个词）。
4. `clean_thinking_content` 去除模型的思考过程（某些模型会输出 `<think>...</think>`）。

---

### 第 7 棒：Note 领域模型保存并触发嵌入

**文件位置**：`sunrise_note/domain/notebook.py`（第 623 ~ 676 行）

**关键代码**：

```python
class Note(ObjectModel):
    table_name: ClassVar[str] = "note"
    title: Optional[str] = None
    note_type: Optional[Literal["human", "ai"]] = None
    content: Optional[str] = None

    async def save(self) -> Optional[str]:
        await super().save()  # 调用 ObjectModel.save() 写入数据库
        if self.id and self.content and self.content.strip():
            command_id = submit_command(
                "sunrise_note",
                "embed_note",
                {"note_id": str(self.id)},
            )
            return command_id
        return None

    async def add_to_notebook(self, notebook_id: str) -> Any:
        return await self.relate("artifact", notebook_id)
```

**这里发生了什么？**

1. `Note` 继承 `ObjectModel`，字段包括 `title`、`note_type`、`content`。
2. 覆盖 `save()` 方法：
   - 先调用父类 `save()` 写入数据库。
   - 如果有 content，fire-and-forget 提交 `embed_note` 异步任务。
3. `add_to_notebook()` 通过 `artifact` 边关联 note 和 notebook。

---

### 第 8 棒：ObjectModel.save 写入数据库

**文件位置**：`sunrise_note/domain/base.py`（第 146 ~ 193 行）

**关键代码**：

```python
async def save(self) -> None:
    self.model_validate(self.model_dump(), strict=True)
    data = self._prepare_save_data()
    data["updated"] = datetime.now().strftime("%Y-%m-%d %H:%M:%S")

    if self.id is None:
        data["created"] = datetime.now().strftime("%Y-%m-%d %H:%M:%S")
        repo_result = await repo_create(self.__class__.table_name, data)
    else:
        repo_result = await repo_update(self.__class__.table_name, self.id, data)

    # 用数据库返回结果更新当前对象
    result_list = repo_result if isinstance(repo_result, list) else [repo_result]
    for key, value in result_list[0].items():
        if hasattr(self, key):
            setattr(self, key, value)
```

**这里发生了什么？**

- 和 Source/Notebook 一样，调用 `repo_create("note", data)` 或 `repo_update`。
- 新记录会生成 `note:xxx` ID。

---

### 第 9 棒：建立 note 和 notebook 的 artifact 关系

**文件位置**：`sunrise_note/domain/base.py`（第 217 ~ 229 行）

```python
async def relate(self, relationship: str, target_id: str, data: Optional[Dict] = {}) -> Any:
    return await repo_relate(source=self.id, relationship=relationship, target=target_id, data=data)
```

**文件位置**：`sunrise_note/database/repository.py`（第 106 ~ 120 行）

```python
async def repo_relate(source, relationship, target, data=None):
    query = f"RELATE {source}->{relationship}->{target} CONTENT $data;"
    return await repo_query(query, {"data": data})
```

**这里发生了什么？**

- `new_note.add_to_notebook(notebook_id)` 调用 `relate("artifact", notebook_id)`。
- 执行 SQL：`RELATE note:abc->artifact->notebook:xyz`。
- 创建 `artifact` 边，表示 note 属于 notebook。

---

### 第 10 棒：embed_note 异步生成向量

**文件位置**：`commands/embedding_commands.py`（第 173 ~ 265 行）

**关键代码**：

```python
@command("embed_note", app="sunrise_note", retry={...})
async def embed_note_command(input_data: EmbedNoteInput) -> EmbedNoteOutput:
    note = await Note.get(input_data.note_id)
    if not note.content or not note.content.strip():
        raise ValueError(...)

    embedding = await generate_embedding(
        note.content, content_type=ContentType.MARKDOWN, command_id=cmd_id
    )

    await repo_query(
        "UPDATE $note_id SET embedding = $embedding",
        {"note_id": ensure_record_id(input_data.note_id), "embedding": embedding},
    )
    return EmbedNoteOutput(success=True, note_id=input_data.note_id, processing_time=...)
```

**这里发生了什么？**

1. 加载 note。
2. 调用 `generate_embedding()` 生成向量。
3. 把向量直接更新到 `note` 表的 `embedding` 字段。
4. Note 不需要切分（通常比 Source 短），所以直接对整个 content 生成一个向量。

---

### 第 11 棒：前端刷新 Note 列表

**文件位置**：`frontend/src/lib/hooks/use-notes.ts`（第 9 ~ 14 行）

```ts
export function useNotes(notebookId?: string) {
  return useQuery({
    queryKey: QUERY_KEYS.notes(notebookId),
    queryFn: () => notesApi.list({ notebook_id: notebookId }),
    enabled: !!notebookId,
  })
}
```

**这里发生了什么？**

- `useCreateNote` 的 `onSuccess` 让 `notes` 缓存失效。
- `useNotes` 自动重新获取列表。
- 页面刷新，新 Note 出现。

---

### 第 12 棒：AI Note 的另一种入口——保存 AI 回复

除了手动写 Note，AI 回复也可以保存为 Note。

**入口 1：Source Chat 保存消息**

**文件位置**：`frontend/src/components/source/MessageActions.tsx`（第 21 ~ 33 行）

```tsx
const handleSaveToNote = () => {
  createNote.mutate({
    content,
    note_type: 'ai',
    notebook_id: notebookId,
  })
}
```

**入口 2：Ask 问答结果保存**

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

- 调用 `createNote` 时，`note_type` 设为 `'ai'`。
- 后端检测到没有 title 且是 ai 类型，调用 `prompt_graph` 自动生成标题。
- 然后执行和普通 Note 相同的保存+嵌入流程。

---

## 3. Note 创建的完整数据流

```
用户打开 Notebook 详情页
        │
        ▼
NotesColumn 渲染 Note 列表和 Write Note 按钮
        │
        ▼
用户点击 Write Note → 打开 NoteEditorDialog
        │
        ▼
用户输入 title 和 content
        │
        ▼
react-hook-form + zod 校验
        │
        ▼
createNote.mutateAsync() → notesApi.create()
        │
        ▼
axios POST /notes (JSON)
        │
        ▼
api/routers/notes.py::create_note()
        │
        ├─ 如果是 ai note 且无 title → prompt_graph 生成标题
        ├─ Note(...) 创建领域对象
        ├─ new_note.save() → ObjectModel.save() → repo_create("note", data)
        ├─ 如果 notebook_id 存在 → add_to_notebook() → RELATE note->artifact->notebook
        └─ save() 内部 submit_command("embed_note")
        │
        ▼
返回 NoteResponse
        │
        ▼
前端缓存失效 → useNotes 重新获取 → NotesColumn 刷新
        │
        ▼
pg_commands (PostgreSQL-backed command queue) worker 执行 embed_note
        │
        ├─ generate_embedding(note.content)
        └─ UPDATE note SET embedding = $embedding
        │
        ▼
Note 可被搜索和聊天引用
```

---

## 4. 关键代码地图

| 步骤 | 文件路径 | 关键函数/组件 | 行号 |
|------|----------|--------------|------|
| Notebook 详情页 | `frontend/src/app/(dashboard)/notebooks/[id]/page.tsx` | `NotebookPage` | 1 ~ 268 |
| Note 列表 | `frontend/src/app/(dashboard)/notebooks/components/NotesColumn.tsx` | `NotesColumn` | 38 ~ 245 |
| Note 编辑弹窗 | `frontend/src/app/(dashboard)/notebooks/components/NoteEditorDialog.tsx` | `NoteEditorDialog` | 31 ~ 197 |
| Note API | `frontend/src/lib/api/notes.ts` | `notesApi` | 4 ~ 28 |
| Note Hooks | `frontend/src/lib/hooks/use-notes.ts` | `useNotes/useCreateNote` | 9 ~ 46 |
| 后端 Router | `api/routers/notes.py` | `create_note` | 49 ~ 107 |
| Pydantic 模型 | `api/models.py` | `NoteCreate/NoteResponse` | 173 ~ 197 |
| AI 标题生成 | `sunrise_note/graphs/prompt.py` | `graph` | 13 ~ 45 |
| Note Domain | `sunrise_note/domain/notebook.py` | `Note` | 623 ~ 676 |
| 基类 | `sunrise_note/domain/base.py` | `ObjectModel.save/relate` | 146 ~ 229 |
| Repository | `sunrise_note/database/repository.py` | `repo_create/relate/query` | 65 ~ 120 |
| embed_note 命令 | `commands/embedding_commands.py` | `embed_note_command` | 173 ~ 265 |
| Embedding 工具 | `sunrise_note/utils/embedding.py` | `generate_embedding` | 209 ~ 274 |
| Source Chat 保存 | `frontend/src/components/source/MessageActions.tsx` | `handleSaveToNote` | 21 ~ 33 |
| Ask 保存 | `frontend/src/components/search/SaveToNotebooksDialog.tsx` | `handleSave` | 46 ~ 69 |
| note 表 | `sunrise_note/database/migrations_pg/versions/` | note 定义 | 34 ~ 42 |
| note_type 字段 | `sunrise_note/database/migrations_pg/versions/` | note_type | 1 |
| artifact 边 | `sunrise_note/database/migrations_pg/versions/` | artifact 定义 | 58 ~ 60 |

---

## 5. 这个用例学到的核心概念

| 概念 | 解释 |
|------|------|
| Note vs Source | Note 是用户/AI 产生的内容，Source 是外部收集的资料 |
| note_type | `human` 手写，`ai` AI 生成 |
| artifact 边 | note 和 notebook 的关系边 |
| prompt_graph | 极简 LangGraph，用于给 AI Note 生成标题 |
| embed_note | 异步任务，为 note content 生成单个向量 |
| Note embedding | 直接存在 `note` 表的 `embedding` 字段，不需要分块 |

---

## 6. 下一步

现在你已经理解了 Notebook、Source、Note 这三种核心实体。下一步可以学习：

1. **Notebook Chat**：基于 Source/Note 上下文与 AI 对话 → [04-notebook-chat.md](04-notebook-chat.md)
2. **Source Chat**：针对单个 Source 问答 → [05-source-chat.md](05-source-chat.md)
3. **Search**：全文/向量搜索 → [07-search.md](07-search.md)

建议先读 **Notebook Chat**，因为它会用到 Source/Note 的上下文选择。
