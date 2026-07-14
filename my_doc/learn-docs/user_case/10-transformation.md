# Use Case 10：Transformation 自定义 AI 转换

> **说明**：本文档基于项目早期采用 SurrealDB 时编写，当前项目已迁移至 PostgreSQL + pgvector。文中涉及的 SurrealDB 具体命令与端口等内容仅作历史参考。


> 建议先读 [02-source-upload.md](02-source-upload.md)（理解 Source 异步处理）和 [09-ai-configuration.md](09-ai-configuration.md)（理解模型配置）。

**用户故事**：用户打开 Transformations 页面，创建一个新的 Transformation，写一个 Prompt：「请把这段内容总结成 3 个要点」。然后用户在上传 Source 时选择这个 Transformation。Source 处理完成后，会自动多出一个 Insight：「3 个要点」。用户也可以在 Playground 里直接测试这个 Transformation。

这个用例涉及：

- Transformation CRUD
- Jinja2 模板渲染
- LangGraph 执行
- Insight 创建和嵌入
- 默认 Prompt 配置

---

## 0. 前置概念

### 0.1 什么是 Transformation？

Transformation 是一个**自定义 AI 转换模板**。你可以定义：

- name / title：模板名称
- description：描述
- prompt：告诉 AI 如何转换内容的指令
- apply_default：是否在上传新 Source 时自动应用

### 0.2 什么是 Insight？

Insight 是 Source 的「AI 生成要点」。比如：

- 3 个关键结论
- 文章摘要
- 术语解释
- 反思问题

Insights 会显示在 Source 详情页，也可以作为 Notebook Chat 的上下文。

---

## 1. 涉及技术总览

| 层级 | 技术 | 在本用例中的作用 |
|------|------|----------------|
| 前端 | Next.js + React | Transformations 页面、编辑器、Playground |
| 前端表单 | react-hook-form + zod | Transformation 表单校验 |
| 后端 | FastAPI | Transformation CRUD / 执行 |
| 工作流 | LangGraph (transformation.py) | 渲染 prompt + 调用 LLM |
| 提示词 | Jinja2 / ai-prompter | 渲染 transformation prompt |
| 异步任务 | pg_commands (PostgreSQL-backed command queue) | create_insight / embed_insight |
| 数据库 | PostgreSQL + pgvector | transformation、source_insight、default_prompts |

---

## 2. 完整串讲：创建一个 Transformation 并应用到 Source

### 故事开始：用户打开 Transformations 页面

**文件位置**：`frontend/src/app/(dashboard)/transformations/page.tsx`（第 1 ~ 100 行）

**关键代码**：

```tsx
export default function TransformationsPage() {
  const [activeTab, setActiveTab] = useState<'transformations' | 'playground'>('transformations')

  return (
    <Tabs value={activeTab} onValueChange={setActiveTab}>
      <TabsList>
        <TabsTrigger value="transformations">Transformations</TabsTrigger>
        <TabsTrigger value="playground">Playground</TabsTrigger>
      </TabsList>
      <TabsContent value="transformations">
        <DefaultPromptEditor />
        <TransformationsList transformations={transformations} />
      </TabsContent>
      <TabsContent value="playground">
        <TransformationPlayground transformations={transformations} />
      </TabsContent>
    </Tabs>
  )
}
```

---

### 第 1 棒：创建 Transformation

**文件位置**：`frontend/src/app/(dashboard)/transformations/components/TransformationEditorDialog.tsx`（第 36 ~ 250 行）

**关键代码 1：zod schema**（第 20 ~ 26 行）：

```ts
const transformationSchema = z.object({
  name: z.string().min(1),
  title: z.string().min(1),
  description: z.string().optional(),
  prompt: z.string().min(1),
  apply_default: z.boolean().optional(),
})
```

**关键代码 2：提交**（第 83 ~ 108 行）：

```tsx
const onSubmit = async (data: TransformationFormData) => {
  if (isEditing && transformation) {
    await updateTransformation.mutateAsync({ id: transformation.id, data })
  } else {
    await createTransformation.mutateAsync({
      name: data.name,
      title: data.title,
      description: data.description,
      prompt: data.prompt,
      apply_default: data.apply_default,
    })
  }
  onOpenChange(false)
}
```

**这里发生了什么？**

- 用户填写 Transformation 的 name、title、description、prompt。
- `apply_default` 表示是否在上传 Source 时默认选中。
- 提交时调用 create/update mutation。

---

### 第 2 棒：后端保存 Transformation

**文件位置**：`api/routers/transformations.py`（第 49 ~ 78 行）

**关键代码**：

```python
@router.post("/transformations", response_model=TransformationResponse)
async def create_transformation(transformation_data: TransformationCreate):
    new_transformation = Transformation(
        name=transformation_data.name,
        title=transformation_data.title,
        description=transformation_data.description,
        prompt=transformation_data.prompt,
        apply_default=transformation_data.apply_default,
    )
    await new_transformation.save()
    return TransformationResponse(...)
```

**文件位置**：`sunrise_note/domain/transformation.py`（第 8 ~ 14 行）

```python
class Transformation(ObjectModel):
    table_name: ClassVar[str] = "transformation"
    name: str
    title: str
    description: str
    prompt: str
    apply_default: bool
```

**数据库表**：`sunrise_note/database/migrations_pg/versions/`（第 8 ~ 16 行）

```sql
DEFINE TABLE IF NOT EXISTS transformation SCHEMAFULL;
DEFINE FIELD IF NOT EXISTS name ON TABLE transformation TYPE string;
DEFINE FIELD IF NOT EXISTS title ON TABLE transformation TYPE string;
DEFINE FIELD IF NOT EXISTS description ON TABLE transformation TYPE string;
DEFINE FIELD IF NOT EXISTS prompt ON TABLE transformation TYPE string;
DEFINE FIELD IF NOT EXISTS apply_default ON TABLE transformation TYPE bool DEFAULT False;
```

---

### 第 3 棒：Source 上传时选择 Transformation

**文件位置**：`frontend/src/components/sources/AddSourceDialog.tsx`（第 143 ~ 162 行）

**关键代码**：

```tsx
const defaultTransformations = transformations
  .filter(t => t.apply_default)
  .map(t => t.id)
setSelectedTransformations(defaultTransformations)
```

**文件位置**：`frontend/src/components/sources/steps/ProcessingStep.tsx`（第 47 ~ 60 行）

```tsx
<FormSection title={`${t('navigation.transformations')} (${t('common.optional')})`}>
  <CheckboxList
    items={transformationItems}
    selectedIds={selectedTransformations}
    onToggle={onToggleTransformation}
  />
</FormSection>
```

**这里发生了什么？**

- 上传 Source 时，默认选中了 `apply_default=true` 的 Transformations。
- 用户可以手动增删。
- 选中的 Transformation IDs 会随 Source 创建请求一起提交。

---

### 第 4 棒：后端 Source Router 处理 Transformations

**文件位置**：`api/routers/sources.py`（第 359 ~ 411 行）

**关键代码**：

```python
transformation_ids = source_data.transformations or []
for trans_id in transformation_ids:
    transformation = await Transformation.get(trans_id)
    if not transformation:
        raise HTTPException(status_code=404, detail=f"Transformation {trans_id} not found")

command_input = SourceProcessingInput(
    source_id=str(source.id),
    content_state=content_state,
    notebook_ids=source_data.notebooks,
    transformations=transformation_ids,
    embed=source_data.embed,
)
command_id = await CommandService.submit_command_job(
    "sunrise_note", "process_source", command_input.model_dump()
)
```

**这里发生了什么？**

1. 校验每个 Transformation ID 都存在。
2. 把 Transformation IDs 放进 `SourceProcessingInput`。
3. 提交 `process_source` 异步任务。

---

### 第 5 棒：process_source 命令调用 source_graph

**文件位置**：`commands/source_commands.py`（第 61 ~ 155 行）

**关键代码**：

```python
async def process_source_command(input_data: SourceProcessingInput) -> SourceProcessingOutput:
    # 加载 transformations
    transformations = []
    for trans_id in input_data.transformations:
        transformation = await Transformation.get(trans_id)
        transformations.append(transformation)

    # 调用 source_graph
    result = await source_graph.ainvoke({
        "content_state": input_data.content_state,
        "notebook_ids": input_data.notebook_ids,
        "apply_transformations": transformations,
        "embed": input_data.embed,
        "source_id": input_data.source_id,
    })
```

---

### 第 6 棒：source_graph 执行 Transformation

**文件位置**：`sunrise_note/graphs/source.py`（第 143 ~ 196 行）

**关键代码**：

```python
async def transform_content(state: SourceState) -> dict:
    source = state["source"]
    transformations = state.get("apply_transformations", [])
    if not transformations or not source:
        return {"source": source}

    for transformation in transformations:
        result = await transform_graph.ainvoke(
            dict(input_text=source.full_text, transformation=transformation)
        )
        await source.add_insight(transformation.title, result["output"])

    return {"source": source}
```

**这里发生了什么？**

1. 遍历每个 Transformation。
2. 调用 `transform_graph`（即 `sunrise_note/graphs/transformation.py`）。
3. 输入是 source 全文和 transformation 对象。
4. 得到输出后，调用 `source.add_insight()` 创建 Insight。

---

### 第 7 棒：transformation_graph 渲染 Prompt 并调用 LLM

**文件位置**：`sunrise_note/graphs/transformation.py`（第 1 ~ 75 行）

**关键代码**：

```python
class TransformationState(TypedDict):
    input_text: str
    source: Source
    transformation: Transformation
    output: str

async def run_transformation(state: dict, config: RunnableConfig) -> dict:
    source_obj = state.get("source")
    source: Source = source_obj if isinstance(source_obj, Source) else None
    content = state.get("input_text")
    transformation: Transformation = state["transformation"]

    if not content:
        content = source.full_text

    transformation_template_text = transformation.prompt

    # 合并默认 instructions
    default_prompts: DefaultPrompts = DefaultPrompts(transformation_instructions=None)
    if default_prompts.transformation_instructions:
        transformation_template_text = f"{default_prompts.transformation_instructions}\n\n{transformation_template_text}"

    transformation_template_text = f"{transformation_template_text}\n\n# INPUT"

    # 使用 ai_prompter 渲染 Jinja2 模板
    system_prompt = Prompter(template_text=transformation_template_text).render(data=state)

    content_str = str(content) if content else ""
    payload = [SystemMessage(content=system_prompt), HumanMessage(content=content_str)]

    chain = await provision_langchain_model(
        str(payload),
        config.get("configurable", {}).get("model_id"),
        "transformation",
        max_tokens=8192,
    )

    response = await chain.ainvoke(payload)
    response_content = extract_text_content(response.content)
    cleaned_content = clean_thinking_content(response_content)

    if source:
        await source.add_insight(transformation.title, cleaned_content)

    return {"output": cleaned_content}

agent_state = StateGraph(TransformationState)
agent_state.add_node("agent", run_transformation)
agent_state.add_edge(START, "agent")
agent_state.add_edge("agent", END)
graph = agent_state.compile()
```

**这里发生了什么？**

1. 获取 input_text（如果没有，用 source.full_text）。
2. 把用户写的 prompt 和系统默认 instructions 合并。
3. 用 Jinja2 渲染 prompt（`Prompter`）。
4. system prompt + 用户内容 组成 payload。
5. 调用 transformation 默认模型。
6. 清洗思考内容。
7. 如果有 source，保存 insight。
8. 返回 output。

---

### 第 8 棒：source.add_insight 异步创建 Insight

**文件位置**：`sunrise_note/domain/notebook.py`（第 525 ~ 570 行）

**关键代码**：

```python
async def add_insight(self, insight_type: str, content: str) -> str:
    command_id = submit_command(
        "sunrise_note",
        "create_insight",
        {
            "source_id": str(self.id),
            "insight_type": insight_type,
            "content": content,
        },
    )
    return str(command_id)
```

**这里发生了什么？**

- `add_insight` 不直接写数据库，而是提交 `create_insight` 异步任务。
- 这样 Insight 的创建和嵌入可以异步完成。

---

### 第 9 棒：create_insight 命令保存 Insight 并触发嵌入

**文件位置**：`commands/embedding_commands.py`（第 731 ~ 820 行）

**关键代码**：

```python
@command("create_insight", app="sunrise_note", retry={...})
async def create_insight_command(input_data: CreateInsightInput) -> CreateInsightOutput:
    # 创建 source_insight 记录
    result = await repo_query(
        """
        CREATE source_insight CONTENT {
            "source": $source_id,
            "insight_type": $insight_type,
            "content": $content
        };
        """,
        {
            "source_id": ensure_record_id(input_data.source_id),
            "insight_type": input_data.insight_type,
            "content": input_data.content,
        },
    )

    insight_id = result[0]["id"]

    # 提交 embed_insight 任务
    submit_command("sunrise_note", "embed_insight", {"insight_id": str(insight_id)})

    return CreateInsightOutput(success=True, insight_id=str(insight_id))
```

---

### 第 10 棒：embed_insight 生成 Insight 向量

**文件位置**：`commands/embedding_commands.py`（第 283 ~ 365 行）

**关键代码**：

```python
@command("embed_insight", app="sunrise_note", retry={...})
async def embed_insight_command(input_data: EmbedInsightInput) -> EmbedInsightOutput:
    insight = await SourceInsight.get(input_data.insight_id)
    if not insight.content or not insight.content.strip():
        raise ValueError(...)

    embedding = await generate_embedding(
        insight.content, content_type=ContentType.MARKDOWN, command_id=cmd_id
    )

    await repo_query(
        "UPDATE $insight_id SET embedding = $embedding",
        {"insight_id": ensure_record_id(input_data.insight_id), "embedding": embedding},
    )

    return EmbedInsightOutput(success=True, insight_id=input_data.insight_id)
```

---

### 第 11 棒：Playground 测试 Transformation

**文件位置**：`frontend/src/app/(dashboard)/transformations/components/TransformationPlayground.tsx`（第 23 ~ 150 行）

**关键代码**：

```tsx
const result = await executeTransformation.mutateAsync({
  transformation_id: selectedId,
  input_text: inputText,
  model_id: modelId,
})
setOutput(result.output)
```

**文件位置**：`api/routers/transformations.py`（第 81 ~ 118 行）

**关键代码**：

```python
@router.post("/transformations/execute", response_model=TransformationExecuteResponse)
async def execute_transformation(execute_request: TransformationExecuteRequest):
    transformation = await Transformation.get(execute_request.transformation_id)

    result = await transformation_graph.ainvoke(
        dict(
            input_text=execute_request.input_text,
            transformation=transformation,
        ),
        config=dict(configurable={"model_id": execute_request.model_id}),
    )

    return TransformationExecuteResponse(output=result["output"])
```

**这里发生了什么？**

1. Playground 直接调用 transformation_graph。
2. 不保存 insight，只返回 output 给用户预览。

---

### 第 12 棒：默认 Prompt 配置

**文件位置**：`frontend/src/app/(dashboard)/transformations/components/DefaultPromptEditor.tsx`（第 13 ~ 80 行）

**关键代码**：

```tsx
const { data: defaultPrompt, isLoading } = useDefaultPrompt()
const updateDefaultPrompt = useUpdateDefaultPrompt()

const handleSave = () => {
  updateDefaultPrompt.mutate({ transformation_instructions: prompt })
}
```

**文件位置**：`api/routers/transformations.py`（第 121 ~ 156 行）

**关键代码**：

```python
@router.put("/transformations/default-prompt", response_model=DefaultPromptResponse)
async def update_default_prompt(prompt_update: DefaultPromptUpdate):
    default_prompts: DefaultPrompts = await DefaultPrompts.get_instance()
    default_prompts.transformation_instructions = prompt_update.transformation_instructions
    await default_prompts.update()
    return DefaultPromptResponse(...)
```

**文件位置**：`sunrise_note/domain/transformation.py`（第 17 ~ 21 行）

```python
class DefaultPrompts(RecordModel):
    record_id: ClassVar[str] = "sunrise_note:default_prompts"
    transformation_instructions: Optional[str] = None
```

**这里发生了什么？**

- 用户可以配置全局默认 instructions。
- 执行每个 Transformation 时，会把默认 instructions 拼在 prompt 前面。
- 这样所有 Transformation 共享一些基础规则。

---

## 3. Transformation 完整数据流

```
用户创建 Transformation（填写 name/title/prompt）
        │
        ▼
POST /transformations → Transformation.save()
        │
        ▼
Transformation 保存到 PostgreSQL + pgvector
        │
        ▼
用户上传 Source，选中 Transformation
        │
        ▼
POST /sources → process_source 命令
        │
        ▼
source_graph.ainvoke()
        │
        ├─ content_process 提取内容
        ├─ save_source 保存 source
        └─ transform_content 应用 Transformation
                │
                ▼
        transformation_graph.ainvoke()
                │
                ├─ 合并默认 instructions + transformation.prompt
                ├─ Prompter 渲染 Jinja2 模板
                ├─ provision_langchain_model 调用 LLM
                └─ 返回 output
                │
                ▼
        source.add_insight(title, output)
                │
                ▼
        submit_command("create_insight")
                │
                ▼
        create_insight_command 写入 source_insight 表
                │
                ▼
        submit_command("embed_insight")
                │
                ▼
        embed_insight_command 生成并保存 embedding
```

---

## 4. 关键代码地图

| 步骤 | 文件路径 | 关键函数/组件 | 行号 |
|------|----------|--------------|------|
| Transformations 页面 | `frontend/src/app/(dashboard)/transformations/page.tsx` | `TransformationsPage` | 1 ~ 100 |
| Transformation 列表 | `frontend/src/app/(dashboard)/transformations/components/TransformationsList.tsx` | `TransformationsList` | 20 ~ 100 |
| Transformation 卡片 | `frontend/src/app/(dashboard)/transformations/components/TransformationCard.tsx` | `TransformationCard` | 21 ~ 100 |
| 编辑器弹窗 | `frontend/src/app/(dashboard)/transformations/components/TransformationEditorDialog.tsx` | `TransformationEditorDialog` | 36 ~ 250 |
| Playground | `frontend/src/app/(dashboard)/transformations/components/TransformationPlayground.tsx` | `TransformationPlayground` | 23 ~ 150 |
| 默认 Prompt 编辑器 | `frontend/src/app/(dashboard)/transformations/components/DefaultPromptEditor.tsx` | `DefaultPromptEditor` | 13 ~ 80 |
| Transformation API | `frontend/src/lib/api/transformations.ts` | `transformationsApi` | 1 ~ 100 |
| Transformation Hooks | `frontend/src/lib/hooks/use-transformations.ts` | `useTransformations/useExecuteTransformation` | 1 ~ 150 |
| Source 上传选择 | `frontend/src/components/sources/steps/ProcessingStep.tsx` | `ProcessingStep` | 47 ~ 60 |
| 后端 Router | `api/routers/transformations.py` | `create_transformation/execute_transformation` | 49 ~ 118 |
| Source Router | `api/routers/sources.py` | 处理 transformations | 359 ~ 411 |
| Source Graph | `sunrise_note/graphs/source.py` | `transform_content` | 143 ~ 196 |
| Transformation Graph | `sunrise_note/graphs/transformation.py` | `run_transformation` | 23 ~ 62 |
| Source.add_insight | `sunrise_note/domain/notebook.py` | `add_insight` | 525 ~ 570 |
| create_insight 命令 | `commands/embedding_commands.py` | `create_insight_command` | 731 ~ 820 |
| embed_insight 命令 | `commands/embedding_commands.py` | `embed_insight_command` | 283 ~ 365 |
| Transformation Domain | `sunrise_note/domain/transformation.py` | `Transformation/DefaultPrompts` | 1 ~ 21 |
| transformation 表 | `sunrise_note/database/migrations_pg/versions/` | transformation 定义 | 8 ~ 16 |
| source_insight 表 | `sunrise_note/database/migrations_pg/versions/` | source_insight 定义 | 22 ~ 26 |
| default_prompts | `sunrise_note/database/migrations_pg/versions/` | 默认 prompts 记录 | 158 ~ 168 |

---

## 5. 这个用例学到的核心概念

| 概念 | 解释 |
|------|------|
| Transformation | 自定义 AI 转换模板 |
| Insight | AI 生成的 Source 要点 |
| Jinja2 | 模板引擎，用于渲染 prompt |
| apply_default | 上传 Source 时自动应用 |
| create_insight | 异步创建 insight 的命令 |
| embed_insight | 为 insight 生成向量的命令 |
| Default Prompts | 全局默认 transformation instructions |

---

## 6. 系列完结

到这里，Sunrise Note 的 10 个核心用例已经全部串讲完毕。建议你：

1. 回顾 [index.md](index.md) 的学习路径。
2. 按兴趣深入某个用例的源码。
3. 尝试修改某个 prompt 或添加一个小功能。

如果在阅读过程中遇到任何不理解的地方，可以回到对应用例重新阅读，或查看源码中的注释和测试用例。
