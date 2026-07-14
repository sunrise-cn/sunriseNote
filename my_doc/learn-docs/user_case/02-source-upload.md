# Use Case 02：Source 上传与管理

> **说明**：本文档基于项目早期采用 SurrealDB 时编写，当前项目已迁移至 PostgreSQL + pgvector。文中涉及的 SurrealDB 具体命令与端口等内容仅作历史参考。


> 建议先读 [01-notebook-crud.md](01-notebook-crud.md)，本用例会复用其中很多基础概念。

**用户故事**：用户打开一个 Notebook，点击「Add Source」，选择上传一个 PDF 文件（或粘贴 URL、输入文本），提交后 Source 出现在列表中，状态从 `Processing...` 变成 `Completed`，之后这个 Source 的内容可以被搜索和聊天引用。

这个用例是 Sunrise Note 从「普通笔记应用」迈向「AI 知识库」的关键一步。它涉及：

- 文件上传与表单提交
- 异步任务处理（pg_commands (PostgreSQL-backed command queue)）
- 内容提取（content-core）
- 文本切分（chunking）
- 向量嵌入（embedding）
- 图数据库存储 source-notebook 关系

---

## 0. 前置概念：这个用例需要多知道什么？

### 0.1 什么是异步任务？

想象你在餐厅点了一道需要炖 30 分钟的菜。服务员不会让你在厨房门口干等，而是给你一张单子，让你先回座位，菜好了叫你。

**同步处理**：你站在厨房门口等 30 分钟。
**异步处理**：你回座位，厨房慢慢做，做好通知你。

Source 上传就是后者。上传文件只是第一步，后面的内容提取、文本切分、生成向量可能需要几秒到几分钟（尤其是大文件或本地模型）。如果让用户一直等，浏览器会超时，体验也不好。所以后端创建一个 Source 记录后，立即返回「已排队」，剩下的工作在后台慢慢做。

### 0.2 什么是 Embedding（向量嵌入）？

Embedding 是把文字、图片等内容转换成一串数字（向量）。AI 可以通过比较这些向量的距离，判断两段文字是否语义相近。

比如：

- 「猫在睡觉」和「小猫在打盹」语义相近，向量距离近。
- 「猫在睡觉」和「股票今天涨了」语义无关，向量距离远。

Source 上传后，Sunrise Note 会把内容切成小段，每段生成一个向量，存入数据库。这样用户搜索或提问时，就能找到最相关的内容。

### 0.3 什么是 Content Extraction（内容提取）？

PDF、Word、网页、音频、视频里面都有内容，但格式不同。content-core 库负责把这些不同格式的内容统一提取成纯文本（通常是 Markdown 格式），供后续处理。

### 0.4 什么是 Chunking（文本切分）？

一本书太长，AI 一次读不完。Chunking 就是把长文本切成一个个小块（比如每 1000 字一块），每块单独生成向量。这样搜索时可以精确到某一段内容。

### 0.5 图关系：source 和 notebook 怎么关联？

在 Notebook CRUD 里我们知道了 PostgreSQL + pgvector 是图数据库。Source 和 Notebook 的关系通过 `reference` 这条「边」表示：

```
source:abc123 --reference--> notebook:xyz789
```

意思是：source `abc123` 属于 notebook `xyz789`。一个 Notebook 可以有多个 Source，一个 Source 也可以属于多个 Notebook。

---

## 1. 这个用例涉及的技术总览

| 层级 | 技术 | 在本用例中的作用 |
|------|------|----------------|
| 前端 | Next.js + React | 页面、弹窗、组件 |
| 前端表单 | react-hook-form + zod | Source 表单校验 |
| 前端数据 | TanStack Query | 创建 source、获取列表、轮询状态 |
| 前端请求 | axios | 上传 FormData |
| 后端 | FastAPI | 接收上传请求 |
| 后端校验 | Pydantic | 校验 SourceCreate |
| 内容提取 | content-core | 从 PDF/URL/音视频提取文本 |
| 异步任务 | pg_commands (PostgreSQL-backed command queue) | process_source, embed_source |
| 工作流 | LangGraph | source_graph 编排提取→保存→转换流程 |
| 向量嵌入 | embedding utils + embedding model | 生成文本向量 |
| 文本切分 | chunking utils | 把长文本切小块 |
| 数据库 | PostgreSQL + pgvector | 存 source、source_embedding、reference 边 |
| 文件系统 | ./data/uploads | 临时保存上传文件 |

---

## 2. 完整串讲：上传一个 PDF，代码如何接力

### 故事开始：用户打开 Notebook 详情页

**文件位置**：`frontend/src/app/(dashboard)/notebooks/[id]/page.tsx`（第 1 ~ 268 行）

这个页面是 Notebook 详情页，采用三栏布局：

- 左侧：Sources 列表
- 中间：Notes 列表
- 右侧：Chat 面板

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

页面加载时会调用 `useSources(notebookId)` 和 `useNotes(notebookId)` 获取数据。

---

### 第 1 棒：用户点击「Add Source」

**文件位置**：`frontend/src/app/(dashboard)/notebooks/components/SourcesColumn.tsx`（第 185 ~ 203 行）

**关键代码**：

```tsx
<DropdownMenu open={dropdownOpen} onOpenChange={setDropdownOpen}>
  <DropdownMenuTrigger asChild>
    <Button size="sm">
      <Plus className="h-4 w-4 mr-2" />
      {t('sources.addSource')}
      <ChevronDown className="h-4 w-4 ml-2" />
    </Button>
  </DropdownMenuTrigger>
  <DropdownMenuContent align="end">
    <DropdownMenuItem onClick={() => { setDropdownOpen(false); setAddDialogOpen(true); }}>
      <Plus className="h-4 w-4 mr-2" /> {t('sources.addSource')}
    </DropdownMenuItem>
    <DropdownMenuItem onClick={() => { setDropdownOpen(false); setAddExistingDialogOpen(true); }}>
      <Link2 className="h-4 w-4 mr-2" /> {t('sources.addExistingTitle')}
    </DropdownMenuItem>
  </DropdownMenuContent>
</DropdownMenu>
```

**这里发生了什么？**

- 用户看到一个下拉菜单，有两个选项：
  - **Add Source**：上传新文件/URL/文本
  - **Add Existing Source**：把已存在的 Source 关联到当前 Notebook
- 点击第一个选项后，`setAddDialogOpen(true)` 打开 `AddSourceDialog`。

---

### 第 2 棒：AddSourceDialog 收集用户输入

**文件位置**：`frontend/src/components/sources/AddSourceDialog.tsx`（第 1 ~ 634 行）

这个弹窗支持三种 Source 类型：

- **link**：粘贴 URL（支持批量，每行一个）
- **upload**：上传文件
- **text**：直接输入文本

**类型选择组件**：`frontend/src/components/sources/steps/SourceTypeStep.tsx`（第 1 ~ 306 行）

**关键代码**（第 188 ~ 306 行节选）：

```tsx
<TabsList className="grid w-full grid-cols-3">
  {getSourceTypes(t).map((type) => {
    const Icon = type.icon
    return (
      <TabsTrigger key={type.value} value={type.value} className="gap-2">
        <Icon className="h-4 w-4" /> {type.label}
      </TabsTrigger>
    )
  })}
</TabsList>

{/* link 输入 */}
<Textarea ... />

{/* upload 输入 */}
<Input type="file" multiple accept=".pdf,.doc,.docx,..." ... />

{/* text 输入 */}
<Textarea ... />
```

**这里发生了什么？**

- 用户选择 Source 类型。
- 根据类型显示不同的输入控件。
- 上传文件支持多种格式：PDF、Word、PPT、Excel、TXT、Markdown、EPUB、MP4、MP3、图片、ZIP 等。
- 用户还可以选择：
  - 关联到哪些 Notebook
  - 是否启用嵌入（embed）
  - 应用哪些 Transformation

---

### 第 3 棒：前端表单校验与提交

**文件位置**：`frontend/src/components/sources/AddSourceDialog.tsx`（第 300 ~ 422 行）

**关键代码 1：单条提交**（第 300 ~ 320 行）：

```tsx
const submitSingleSource = async (data: CreateSourceFormData): Promise<void> => {
  const createRequest: CreateSourceRequest = {
    type: data.type,
    notebooks: selectedNotebooks,
    url: data.type === 'link' ? data.url : undefined,
    content: data.type === 'text' ? data.content : undefined,
    title: data.title,
    transformations: selectedTransformations,
    embed: data.embed,
    delete_source: false,
    async_processing: true,
  }
  if (data.type === 'upload' && data.file) {
    const file = data.file instanceof FileList ? data.file[0] : data.file
    const requestWithFile = createRequest as CreateSourceRequest & { file?: File }
    requestWithFile.file = file
  }
  await createSource.mutateAsync(createRequest)
}
```

**关键代码 2：提交入口**（第 386 ~ 422 行）：

```tsx
const onSubmit = async (data: CreateSourceFormData) => {
  try {
    setProcessing(true)
    if (isBatchMode) {
      setProcessingStatus({ message: t('sources.processingFiles') })
      const results = await submitBatch(data)
      // ...toast 汇总
      handleClose()
    } else {
      setProcessingStatus({ message: t('sources.submittingSource') })
      await submitSingleSource(data)
      handleClose()
    }
  } catch (error) { /* ... */ }
}
```

**这里发生了什么？**

1. `react-hook-form + zod` 校验表单（和 Notebook CRUD 类似）。
2. 根据 Source 类型，组装 `CreateSourceRequest`。
3. 如果是 upload 类型，把 `File` 对象附加到请求里。
4. 调用 `createSource.mutateAsync(createRequest)`，触发 TanStack Query mutation。
5. `async_processing: true` 表示走异步处理路径。

---

### 第 4 棒：TanStack Query 触发创建请求

**文件位置**：`frontend/src/lib/hooks/use-sources.ts`（第 89 ~ 147 行）

**关键代码**：

```ts
export function useCreateSource() {
  // ...
  return useMutation({
    mutationFn: (data: CreateSourceRequest) => sourcesApi.create(data),
    onSuccess: (result: SourceResponse, variables) => {
      if (variables.async_processing) {
        toast({ title: t('sources.sourceQueued'), description: t('sources.sourceQueuedDesc') })
      } else {
        toast({ title: t('common.success'), description: t('sources.sourceAddedSuccess') })
      }
      // invalidate queries ...
    },
  })
}
```

**这里发生了什么？**

- `useCreateSource` 返回 mutation。
- `mutationFn` 调用 `sourcesApi.create(data)`。
- 因为 `async_processing: true`，成功后提示用户「已排队处理」，而不是「已完成」。

---

### 第 5 棒：axios 上传 FormData

**文件位置**：`frontend/src/lib/api/sources.ts`（第 30 ~ 67 行）

**关键代码**：

```ts
export const sourcesApi = {
  create: async (data: CreateSourceRequest & { file?: File }) => {
    const formData = new FormData()
    formData.append('type', data.type)
    if (data.notebooks !== undefined) formData.append('notebooks', JSON.stringify(data.notebooks))
    if (data.notebook_id) formData.append('notebook_id', data.notebook_id)
    if (data.title) formData.append('title', data.title)
    if (data.url) formData.append('url', data.url)
    if (data.content) formData.append('content', data.content)
    if (data.transformations !== undefined) formData.append('transformations', JSON.stringify(data.transformations))
    if (data.file instanceof File) formData.append('file', data.file)
    formData.append('embed', String(data.embed ?? false))
    formData.append('delete_source', String(data.delete_source ?? false))
    formData.append('async_processing', String(data.async_processing ?? false))

    const response = await apiClient.post<SourceResponse>('/sources', formData)
    return response.data
  },
}
```

**这里发生了什么？**

- Source 创建请求用 `multipart/form-data` 格式，因为可能包含文件。
- 数组（如 notebooks、transformations）用 `JSON.stringify` 转成字符串再传。
- axios 的 `apiClient` 检测到 `FormData` 会自动移除 `Content-Type` 头，让浏览器设置 multipart boundary。

---

### 第 6 棒：FastAPI 接收并解析请求

**文件位置**：`api/routers/sources.py`（第 89 ~ 158 行）

**关键代码 1：路由定义**（第 289 ~ 294 行）：

```python
@router.post("/sources", response_model=SourceResponse)
async def create_source(
    form_data: tuple[SourceCreate, Optional[UploadFile]] = Depends(parse_source_form_data),
):
```

**关键代码 2：解析 FormData**（第 97 ~ 158 行）：

```python
async def parse_source_form_data(
    request: Request,
    type: str = Form(...),
    notebooks: Optional[str] = Form(None),
    notebook_id: Optional[str] = Form(None),
    url: Optional[str] = Form(None),
    content: Optional[str] = Form(None),
    title: Optional[str] = Form(None),
    transformations: Optional[str] = Form(None),
    embed: bool = Form(False),
    delete_source: bool = Form(False),
    async_processing: bool = Form(False),
    file: Optional[UploadFile] = File(None),
) -> tuple[SourceCreate, Optional[UploadFile]]:
    # 把表单字段组装成 SourceCreate 对象
    ...
```

**这里发生了什么？**

1. FastAPI 的 `Form(...)` 从 multipart 表单中提取字段。
2. `File(None)` 提取上传的文件。
3. 解析函数把表单字段组装成 `SourceCreate` Pydantic 对象，和 `UploadFile` 一起返回。

---

### 第 7 棒：保存上传文件到本地

**文件位置**：`api/routers/sources.py`（第 41 ~ 94 行）

**关键代码 1：生成唯一文件名**（第 41 ~ 70 行）：

```python
def generate_unique_filename(original_filename: str, upload_folder: str) -> str:
    file_path = Path(upload_folder)
    file_path.mkdir(parents=True, exist_ok=True)
    safe_filename = os.path.basename(original_filename)
    # ... 处理文件名冲突
    counter = 0
    while True:
        if counter == 0: new_filename = safe_filename
        else: new_filename = f"{stem} ({counter}){suffix}"
        full_path = file_path / new_filename
        resolved = full_path.resolve()
        if not str(resolved).startswith(str(file_path.resolve()) + os.sep):
            raise ValueError("Invalid filename: path traversal detected")
        if not resolved.exists(): return str(resolved)
        counter += 1
```

**关键代码 2：保存文件**（第 73 ~ 94 行）：

```python
async def save_uploaded_file(upload_file: UploadFile) -> str:
    if not upload_file.filename:
        raise ValueError("No filename provided")
    file_path = generate_unique_filename(upload_file.filename, UPLOADS_FOLDER)
    with open(file_path, "wb") as f:
        content = await upload_file.read()
        f.write(content)
    logger.info(f"Saved uploaded file to: {file_path}")
    return file_path
```

**文件保存位置**：`sunrise_note/config.py`（第 1 ~ 10 行）

```python
DATA_FOLDER = "./data"
UPLOADS_FOLDER = f"{DATA_FOLDER}/uploads"
os.makedirs(UPLOADS_FOLDER, exist_ok=True)
```

**这里发生了什么？**

1. 后端接收到上传的文件流。
2. 生成一个不重复的文件名（如果重名则加 `(1)`、`(2)`）。
3. 检查路径穿越攻击（path traversal），防止恶意文件名。
4. 把文件写入 `./data/uploads/` 目录。
5. 返回文件路径。

---

### 第 8 棒：创建初始 Source 记录

**文件位置**：`api/routers/sources.py`（第 369 ~ 434 行）

**关键代码**：

```python
if source_data.async_processing:
    logger.info("Using async processing path")
    if source_data.type == "link":
        source_asset = Asset(url=source_data.url)
    elif source_data.type == "upload":
        source_asset = Asset(file_path=file_path or source_data.file_path)
    else:
        source_asset = None

    source = Source(
        title=source_data.title or "Processing...",
        topics=[],
        asset=source_asset,
    )
    await source.save()

    # 立即关联 notebook，UI 可立刻显示
    for notebook_id in source_data.notebooks or []:
        await source.add_to_notebook(notebook_id)
```

**这里发生了什么？**

1. 因为 `async_processing=True`，走异步路径。
2. 创建一个初始 Source 记录：
   - `title` 如果没有提供，默认是 `"Processing..."`
   - `topics` 为空数组
   - `asset` 保存 url 或 file_path
   - `full_text` 还是 `None`
3. 调用 `source.save()` 写入数据库。
4. 立即调用 `source.add_to_notebook(notebook_id)` 建立 source 和 notebook 的关系，这样前端列表能立刻显示这个 Source。

---

### 第 9 棒：建立 source 和 notebook 的图关系

**文件位置**：`sunrise_note/domain/notebook.py`（第 472 ~ 475 行）

```python
async def add_to_notebook(self, notebook_id: str) -> Any:
    if not notebook_id:
        raise InvalidInputError("Notebook ID must be provided")
    return await self.relate("reference", notebook_id)
```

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

1. `source.add_to_notebook(notebook_id)` 调用基类的 `relate`。
2. `relate` 调用 `repo_relate`。
3. `repo_relate` 执行 SQL：`RELATE source:abc123->reference->notebook:xyz789`。
4. 数据库创建一条 `reference` 边，表示 source 属于 notebook。

---

### 第 10 棒：提交异步 process_source 任务

**文件位置**：`api/routers/sources.py`（第 394 ~ 434 行）

**关键代码**：

```python
import commands.source_commands  # noqa: F401

command_input = SourceProcessingInput(
    source_id=str(source.id),
    content_state=content_state,
    notebook_ids=source_data.notebooks,
    transformations=transformation_ids,
    embed=source_data.embed,
)

command_id = await CommandService.submit_command_job(
    "sunrise_note",        # app name
    "process_source",      # command name
    command_input.model_dump(),
)
logger.info(f"Submitted async processing command: {command_id}")

source.command = ensure_record_id(command_id)
await source.save()

return SourceResponse(
    id=source.id or "",
    title=source.title,
    # ...
    command_id=command_id,
    status="new",
    processing_info={"async": True, "queued": True},
)
```

**这里发生了什么？**

1. 后端组装 `SourceProcessingInput`，包含：
   - `source_id`：刚创建的 source ID
   - `content_state`：原始内容状态（url/file_path/content）
   - `notebook_ids`：关联的 notebook
   - `transformations`：要应用的转换
   - `embed`：是否生成向量嵌入
2. 调用 `CommandService.submit_command_job("sunrise_note", "process_source", ...)` 提交异步任务。
3. 把返回的 `command_id` 保存到 `source.command` 字段，建立关联。
4. 立即返回 `SourceResponse`，`status="new"`，告诉前端「已排队」。

---

### 第 11 棒：CommandService 提交任务

**文件位置**：`api/command_service.py`（第 11 ~ 44 行）

**关键代码**：

```python
class CommandService:
    @staticmethod
    def submit_command_job(module_name: str, command_name: str, command_args: Dict[str, Any]) -> str:
        cmd_id = submit_command(
            module_name,
            command_name,
            command_args,
        )
        return cmd_id
```

**这里发生了什么？**

- `CommandService` 是对 `pg_commands (PostgreSQL-backed command queue)` 库的薄封装。
- `submit_command` 向 `command` 表插入一条记录，任务进入队列。
- 返回的 `command_id` 形如 `command:xxx`。

---

### 第 12 棒：pg_commands (PostgreSQL-backed command queue) 调度 process_source

**文件位置**：`commands/source_commands.py`（第 1 ~ 155 行）

**关键代码 1：输入输出模型**（第 13 ~ 25 行）：

```python
class SourceProcessingInput(CommandInput):
    source_id: str
    content_state: Dict[str, Any]
    notebook_ids: List[str]
    transformations: List[str]
    embed: bool

class SourceProcessingOutput(CommandOutput):
    success: bool
    source_id: str
    embedded_chunks: int = 0
    insights_created: int = 0
    processing_time: float
    error_message: Optional[str] = None
```

**关键代码 2：命令注册**（第 49 ~ 60 行）：

```python
@command(
    "process_source",
    app="sunrise_note",
    retry={
        "max_attempts": 15,
        "wait_strategy": "exponential_jitter",
        "wait_min": 1,
        "wait_max": 120,
        "stop_on": [ValueError, ConfigurationError],
        "retry_log_level": "debug",
    },
)
async def process_source_command(input_data: SourceProcessingInput) -> SourceProcessingOutput:
```

**关键代码 3：执行体**（第 61 ~ 155 行）：

```python
async def process_source_command(input_data: SourceProcessingInput) -> SourceProcessingOutput:
    start_time = time.time()
    # 1. 加载 transformations
    transformations = []
    for trans_id in input_data.transformations:
        transformation = await Transformation.get(trans_id)
        transformations.append(transformation)

    # 2. 加载 source 并更新 command 引用
    source = await Source.get(input_data.source_id)
    source.command = ensure_record_id(input_data.execution_context.command_id) if input_data.execution_context else None
    await source.save()

    # 3. 执行 source_graph
    result = await source_graph.ainvoke({
        "content_state": input_data.content_state,
        "notebook_ids": input_data.notebook_ids,
        "apply_transformations": transformations,
        "embed": input_data.embed,
        "source_id": input_data.source_id,
    })
    processed_source = result["source"]

    # 4. 统计 insights
    insights_list = await processed_source.get_insights()
    insights_created = len(insights_list)

    return SourceProcessingOutput(
        success=True,
        source_id=str(processed_source.id),
        embedded_chunks=0,
        insights_created=insights_created,
        processing_time=time.time() - start_time,
    )
```

**这里发生了什么？**

1. pg_commands (PostgreSQL-backed command queue) 调度器从队列中取出 `process_source` 任务。
2. 加载用户选择的 transformations。
3. 加载 source 记录。
4. 调用 `source_graph.ainvoke(...)` 执行 LangGraph 工作流。
5. 工作流完成后，统计生成的 insights 数量。
6. 返回处理结果。

---

### 第 13 棒：LangGraph source_graph 工作流

**文件位置**：`sunrise_note/graphs/source.py`（第 1 ~ 140 行）

**状态定义**（第 13 ~ 21 行）：

```python
class SourceState(TypedDict):
    content_state: Dict[str, Any]
    notebook_ids: List[str]
    apply_transformations: List[Any]
    embed: bool
    source_id: str
    source: Optional[Source]
```

**图结构**（第 130 ~ 140 行）：

```python
agent_state = StateGraph(SourceState)
agent_state.add_node("content_process", content_process)
agent_state.add_node("save_source", save_source)
agent_state.add_node("transform_content", transform_content)
agent_state.add_edge(START, "content_process")
agent_state.add_edge("content_process", "save_source")
agent_state.add_edge("save_source", "transform_content")
agent_state.add_edge("transform_content", END)
graph = agent_state.compile()
```

**这个图的意思是**：

```
START → content_process → save_source → transform_content → END
```

1. `content_process`：提取内容
2. `save_source`：保存 source，触发嵌入
3. `transform_content`：运行 transformation 生成 insights（可选）

---

### 第 14 棒：content_process 节点提取内容

**文件位置**：`sunrise_note/graphs/source.py`（第 34 ~ 107 行）

**关键代码**：

```python
async def content_process(state: SourceState) -> dict:
    content_settings = ContentSettings(
        default_content_processing_engine_doc="auto",
        default_content_processing_engine_url="auto",
        default_embedding_option="ask",
        auto_delete_files="yes",
        youtube_preferred_languages=["en", "pt", "es", "de", "nl", "en-GB", "fr", "hi", "ja"],
    )
    content_state: Dict[str, Any] = state["content_state"]
    content_state["url_engine"] = content_settings.default_content_processing_engine_url or "auto"
    content_state["document_engine"] = content_settings.default_content_processing_engine_doc or "auto"
    content_state["output_format"] = "markdown"

    # 配置 speech-to-text 模型
    try:
        model_manager = ModelManager()
        defaults = await model_manager.get_defaults()
        if defaults.default_speech_to_text_model:
            stt_model = await Model.get(defaults.default_speech_to_text_model)
            content_state["audio_provider"] = stt_model.provider
            content_state["audio_model"] = stt_model.name
    except Exception as e:
        logger.warning(f"Failed to retrieve speech-to-text model configuration: {e}")

    processed_state = await extract_content(content_state)

    # 软失败检测
    if processed_state.title == "Error" and (processed_state.content or "").startswith("Failed to extract content:"):
        raise ValueError("Could not extract content from this source.")

    if not processed_state.content or not processed_state.content.strip():
        raise ValueError("Could not extract any text content from this source.")

    return {"content_state": processed_state}
```

**这里发生了什么？**

1. 准备 `content-core` 的配置：文档/URL 提取引擎、输出格式等。
2. 如果配置了语音转文字模型，设置音频处理参数。
3. 调用 `extract_content(content_state)` 提取内容。
4. 检查提取是否失败：
   - 如果 title 是 `"Error"` 且 content 以失败信息开头，抛出异常。
   - 如果内容为空，抛出异常。
5. 返回处理后的 `content_state`，里面包含 `title`、`content`、`url`、`file_path`。

---

### 第 15 棒：save_source 节点保存并触发嵌入

**文件位置**：`sunrise_note/graphs/source.py`（第 110 ~ 140 行）

**关键代码**：

```python
async def save_source(state: SourceState) -> dict:
    content_state = state["content_state"]
    source = await Source.get(state["source_id"])
    if not source:
        raise ValueError(f"Source with ID {state['source_id']} not found")

    source.asset = Asset(url=content_state.url, file_path=content_state.file_path)
    source.full_text = content_state.content

    if content_state.title and (not source.title or source.title == "Processing..."):
        source.title = content_state.title

    await source.save()

    if state["embed"]:
        if source.full_text and source.full_text.strip():
            logger.debug("Embedding content for vector search")
            await source.vectorize()
        else:
            logger.warning(f"Source {source.id} has no text content to embed, skipping vectorization")

    return {"source": source}
```

**这里发生了什么？**

1. 从数据库加载 source 记录。
2. 更新 `asset`、`full_text`、`title`。
3. 调用 `source.save()` 写入数据库。
4. 如果用户选择了 `embed=True` 且内容不为空，调用 `source.vectorize()`。

---

### 第 16 棒：source.vectorize() 提交 embed_source 任务

**文件位置**：`sunrise_note/domain/notebook.py`（第 477 ~ 523 行）

**关键代码**：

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

**这里发生了什么？**

- `vectorize()` 不直接生成向量，而是提交另一个异步任务 `embed_source`。
- 这种「fire-and-forget」方式让 `process_source` 不用等待嵌入完成。
- `embed_source` 任务进入队列，由另一个 worker 处理。

---

### 第 17 棒：embed_source 任务切分文本并生成 embedding

**文件位置**：`commands/embedding_commands.py`（第 365 ~ 501 行）

**关键代码**：

```python
@command("embed_source", app="sunrise_note", retry={...})
async def embed_source_command(input_data: EmbedSourceInput) -> EmbedSourceOutput:
    start_time = time.time()

    # 1. 加载 source
    source = await Source.get(input_data.source_id)
    if not source.full_text or not source.full_text.strip():
        raise ValueError(f"Source '{input_data.source_id}' has no text to embed")

    # 2. 删除旧 embedding
    await repo_query("DELETE source_embedding WHERE source = $source_id", {"source_id": ensure_record_id(input_data.source_id)})

    # 3. 检测 content type
    file_path = source.asset.file_path if source.asset else None
    content_type = detect_content_type(source.full_text, file_path)

    # 4. 切分文本
    chunks = chunk_text(source.full_text, content_type=content_type)
    total_chunks = len(chunks)

    # 5. 批量生成 embeddings
    embeddings = await generate_embeddings(chunks, command_id=cmd_id)

    # 6. 批量插入 source_embedding
    records = [
        {
            "source": ensure_record_id(input_data.source_id),
            "order": idx,
            "content": chunk,
            "embedding": embedding,
        }
        for idx, (chunk, embedding) in enumerate(zip(chunks, embeddings))
    ]
    await repo_insert("source_embedding", records)

    return EmbedSourceOutput(
        success=True,
        source_id=input_data.source_id,
        chunks_created=total_chunks,
        processing_time=time.time() - start_time,
    )
```

**这里发生了什么？**

1. 加载 source。
2. 删除该 source 旧的 embeddings（支持重新嵌入）。
3. 检测内容类型（代码、Markdown、普通文本等）。
4. `chunk_text()` 把全文切成小段。
5. `generate_embeddings()` 批量调用 embedding model，把每段文本转成向量。
6. 把 `(source_id, order, content, embedding)` 批量插入 `source_embedding` 表。

---

### 第 18 棒：transform_content 节点生成 Insights（可选）

如果用户在上传时选择了 Transformation，`source_graph` 会进入 `transform_content` 节点。

**文件位置**：`sunrise_note/graphs/source.py`（第 143 ~ 180 行）

**关键代码**：

```python
async def transform_content(state: SourceState) -> dict:
    source = state["source"]
    transformations = state.get("apply_transformations", [])
    if not transformations or not source:
        return {"source": source}

    for transformation in transformations:
        # 调用 transformation graph
        result = await transformation_graph.ainvoke({
            "source_id": str(source.id),
            "transformation_id": str(transformation.id),
            "content": source.full_text,
        })

    return {"source": source}
```

**这里发生了什么？**

1. 遍历用户选择的 transformations。
2. 对每个 transformation，调用 `transformation_graph`。
3. `transformation_graph` 会用 LLM 处理 source 全文，生成 insight。
4. insight 会被保存到 `source_insight` 表。

> Transformation 本身就是一个完整用例，会在 [10-transformation.md](10-transformation.md) 详细讲。

---

### 第 19 棒：前端轮询 Source 处理状态

**文件位置**：`frontend/src/components/sources/SourceCard.tsx`（第 125 ~ 178 行）

**关键代码**：

```tsx
const shouldFetchStatus =
  sourceWithStatus.status === 'new' ||
  sourceWithStatus.status === 'queued' ||
  sourceWithStatus.status === 'running' ||
  (!!sourceWithStatus.command_id && !sourceWithStatus.status)

const { data: statusData, isLoading: statusLoading } = useSourceStatus(source.id, shouldFetchStatus)
```

**文件位置**：`frontend/src/lib/hooks/use-sources.ts`（第 234 ~ 259 行）

**关键代码**：

```ts
export function useSourceStatus(sourceId: string, enabled: boolean = false) {
  return useQuery({
    queryKey: [...QUERY_KEYS.source(sourceId), 'status'],
    queryFn: () => sourcesApi.getStatus(sourceId),
    enabled: !!sourceId && enabled,
    refetchInterval: (query) => {
      const data = query.state.data as SourceStatusResponse | undefined
      if (data?.status === 'running' || data?.status === 'queued' || data?.status === 'new') {
        return 2000  // 每 2 秒轮询一次
      }
      return false
    },
  })
}
```

**这里发生了什么？**

1. 如果 Source 还在处理中（status 为 new/queued/running），前端每 2 秒请求一次 `/sources/{id}/status`。
2. TanStack Query 自动管理轮询。
3. 当状态变为 completed 或 failed 时，停止轮询。

---

### 第 20 棒：后端返回 Source 状态

**文件位置**：`api/routers/sources.py`（第 719 ~ 778 行）

**关键代码**：

```python
@router.get("/sources/{source_id}/status", response_model=SourceStatusResponse)
async def get_source_status(source_id: str):
    source = await Source.get(source_id)
    if not source.command:
        return SourceStatusResponse(
            status=None,
            message="Legacy source (completed before async processing)",
            processing_info=None,
            command_id=None,
        )
    status = await source.get_status()
    processing_info = await source.get_processing_progress()
    # ... 返回 status/message/processing_info
```

**文件位置**：`sunrise_note/domain/notebook.py`（第 384 ~ 396 行）

```python
async def get_status(self) -> Optional[str]:
    if not self.command: return None
    try:
        from pg_commands import get_command_status
        status = await get_command_status(str(self.command))
        return status.status if status else "unknown"
    except Exception as e:
        logger.warning(f"Failed to get command status for {self.command}: {e}")
        return "unknown"
```

**这里发生了什么？**

1. 后端根据 source.command 字段找到对应的 command 记录。
2. 调用 `pg_commands (PostgreSQL-backed command queue)` 的 `get_command_status` 获取状态。
3. 返回状态给前端。
4. 状态值可能是：`new`、`queued`、`running`、`completed`、`failed`、`unknown`。

---

### 第 21 棒：前端显示处理结果

**文件位置**：`frontend/src/components/sources/SourceCard.tsx`（第 389 ~ 404 行）

**关键代码**：

```tsx
{isProcessing && typeof statusData?.processing_info?.progress === 'number' && (
  <div className="mt-3 pt-2 border-t">
    <div className="flex justify-between items-center mb-1">
      <span className="text-xs text-gray-600">{t('common.progress')}</span>
      <span>{Math.round(statusData.processing_info.progress as number)}%</span>
    </div>
    <div className="w-full bg-gray-200 rounded-full h-1.5">
      <div className="bg-blue-600 h-1.5 rounded-full transition-all duration-300"
           style={{ width: `${statusData.processing_info.progress as number}%` }} />
    </div>
  </div>
)}
```

**这里发生了什么？**

1. 如果 Source 还在处理，显示进度条。
2. 处理完成后，SourceCard 显示 title、topics、insights 数量等信息。
3. 如果失败，显示错误信息和重试按钮。

---

### 第 22 棒：失败时重试

**文件位置**：`api/routers/sources.py`（第 823 ~ 951 行）

**关键代码**：

```python
@router.post("/sources/{source_id}/retry", response_model=SourceResponse)
async def retry_source_processing(source_id: str):
    # ...
    # 重新提交 process_source 命令
    command_id = await CommandService.submit_command_job(
        "sunrise_note",
        "process_source",
        command_input.model_dump(),
    )
    # ...
```

**这里发生了什么？**

- 用户点击重试按钮后，后端重新组装 `SourceProcessingInput`。
- 再次提交 `process_source` 命令。
- 前端重新进入轮询状态。

---

## 3. Source 上传的完整数据流

```
用户打开 Notebook 详情页
        │
        ▼
SourcesColumn 渲染 Add Source 按钮
        │
        ▼
用户点击 Add Source → 打开 AddSourceDialog
        │
        ▼
用户选择 upload/link/text，填写内容，选择 notebook/transformations/embed
        │
        ▼
react-hook-form + zod 校验表单
        │
        ▼
useCreateSource.mutateAsync() → sourcesApi.create()
        │
        ▼
axios POST /sources (multipart/form-data)
        │
        ▼
api/routers/sources.py::create_source()
        │
        ├─ parse_source_form_data() 解析 FormData
        ├─ save_uploaded_file() 保存文件到 ./data/uploads
        ├─ Source(...) 创建初始记录
        ├─ source.save() 写入 PostgreSQL + pgvector
        ├─ source.add_to_notebook() 创建 reference 边
        ├─ CommandService.submit_command_job("process_source", ...)
        └─ 返回 SourceResponse(status="new", command_id=...)
        │
        ▼
前端收到响应，显示 "Processing..."
        │
        ▼
pg_commands (PostgreSQL-backed command queue) worker 调度 process_source_command
        │
        ▼
source_graph.ainvoke()
        │
        ├─ content_process: content-core.extract_content() 提取文本
        ├─ save_source: 更新 source.title/full_text/asset
        │             └─ 如果 embed=True，source.vectorize() → submit_command("embed_source")
        └─ transform_content: 运行 transformation_graph 生成 insights（可选）
        │
        ▼
embed_source_command 异步执行
        │
        ├─ DELETE 旧 source_embedding
        ├─ chunk_text() 切分文本
        ├─ generate_embeddings() 批量生成向量
        └─ repo_insert("source_embedding", records)
        │
        ▼
前端 useSourceStatus 每 2 秒轮询 /sources/{id}/status
        │
        ▼
状态 completed → 停止轮询 → 刷新列表 → 显示 Source 详情
状态 failed → 显示错误 → 用户可重试
```

---

## 4. 关键代码地图

| 步骤 | 文件路径 | 关键函数/组件 | 行号 |
|------|----------|--------------|------|
| 打开 Notebook 页 | `frontend/src/app/(dashboard)/notebooks/[id]/page.tsx` | `NotebookPage` | 1 ~ 268 |
| Source 列表 | `frontend/src/app/(dashboard)/notebooks/components/SourcesColumn.tsx` | `SourcesColumn` | 185 ~ 255 |
| 上传弹窗 | `frontend/src/components/sources/AddSourceDialog.tsx` | `AddSourceDialog` | 1 ~ 634 |
| 类型选择 | `frontend/src/components/sources/steps/SourceTypeStep.tsx` | `SourceTypeStep` | 188 ~ 306 |
| 创建 Source Hook | `frontend/src/lib/hooks/use-sources.ts` | `useCreateSource` | 89 ~ 147 |
| Source API | `frontend/src/lib/api/sources.ts` | `sourcesApi.create` | 30 ~ 67 |
| axios 实例 | `frontend/src/lib/api/client.ts` | `apiClient` | 21 ~ 75 |
| 后端 Router | `api/routers/sources.py` | `create_source` | 289 ~ 434 |
| 解析 FormData | `api/routers/sources.py` | `parse_source_form_data` | 97 ~ 158 |
| 保存文件 | `api/routers/sources.py` | `save_uploaded_file` | 73 ~ 94 |
| 生成文件名 | `api/routers/sources.py` | `generate_unique_filename` | 41 ~ 70 |
| 上传目录 | `sunrise_note/config.py` | `UPLOADS_FOLDER` | 1 ~ 10 |
| Source Domain | `sunrise_note/domain/notebook.py` | `Source` | 384 ~ 523 |
| 基类 | `sunrise_note/domain/base.py` | `ObjectModel.save/relate` | 146 ~ 229 |
| Repository | `sunrise_note/database/repository.py` | `repo_create/relate/insert/query` | 65 ~ 120 |
| CommandService | `api/command_service.py` | `submit_command_job` | 11 ~ 44 |
| process_source 命令 | `commands/source_commands.py` | `process_source_command` | 49 ~ 155 |
| source_graph | `sunrise_note/graphs/source.py` | `graph` | 130 ~ 140 |
| 内容提取 | `sunrise_note/graphs/source.py` | `content_process` | 34 ~ 107 |
| 保存 Source | `sunrise_note/graphs/source.py` | `save_source` | 110 ~ 140 |
| 触发嵌入 | `sunrise_note/domain/notebook.py` | `Source.vectorize` | 477 ~ 523 |
| embed_source 命令 | `commands/embedding_commands.py` | `embed_source_command` | 365 ~ 501 |
| 文本切分 | `sunrise_note/utils/chunking.py` | `chunk_text` | - |
| 生成 embedding | `sunrise_note/utils/embedding.py` | `generate_embeddings` | 111 ~ 206 |
| 状态轮询 Hook | `frontend/src/lib/hooks/use-sources.ts` | `useSourceStatus` | 234 ~ 259 |
| Source 卡片 | `frontend/src/components/sources/SourceCard.tsx` | `SourceCard` | 125 ~ 178, 389 ~ 404 |
| 状态接口 | `api/routers/sources.py` | `get_source_status` | 719 ~ 778 |
| 重试接口 | `api/routers/sources.py` | `retry_source_processing` | 823 ~ 951 |
| source 表 | `sunrise_note/database/migrations_pg/versions/` | source 定义 | 2 ~ 14 |
| source_embedding 表 | `sunrise_note/database/migrations_pg/versions/` | source_embedding 定义 | 16 ~ 20 |
| reference 边 | `sunrise_note/database/migrations_pg/versions/` | reference 定义 | 54 ~ 56 |
| command 字段 | `sunrise_note/database/migrations_pg/versions/` | source.command | 12 |

---

## 5. 这个用例学到的核心概念

| 概念 | 解释 |
|------|------|
| 异步任务 | 上传后立即返回，后台慢慢处理，避免浏览器超时 |
| content-core | 把 PDF/URL/音视频等不同格式内容提取成 Markdown 文本 |
| chunking | 把长文本切小段，方便生成向量和精确搜索 |
| embedding | 把文本转成向量，实现语义搜索 |
| source_embedding | 存储 source 切分后的文本块和对应向量 |
| reference 边 | source 和 notebook 之间的图关系 |
| pg_commands (PostgreSQL-backed command queue) | 异步任务队列，管理 process_source/embed_source 等任务 |
| LangGraph | 用图结构编排 content_process → save_source → transform_content 流程 |
| Transformation | 对 source 内容执行自定义 AI 转换，生成 insight |

---

## 6. 下一步

Source 上传完成后，你就可以：

1. **写 Note** 来整理想法：[03-note-management.md](03-note-management.md)
2. **基于 Source 聊天**：[05-source-chat.md](05-source-chat.md)
3. **向整个 Notebook 提问**：[04-notebook-chat.md](04-notebook-chat.md)
4. **执行全文/向量搜索**：[07-search.md](07-search.md)

建议下一步先读 **Note 创建与管理**，它和 Source 一样也是内容容器，但流程更简单。
