# Graphs 模块

> **说明**：本文档基于项目早期采用 SurrealDB 时编写，当前项目已迁移至 PostgreSQL + pgvector。文中涉及的 SurrealDB 具体命令与端口等内容仅作历史参考。


## 1. 模块定位

Graphs 模块位于 `sunrise_note/graphs/`，基于 **LangGraph** 构建工作流编排。它定义了内容处理、聊天、问答、转换等 AI 驱动流程的状态机和节点函数。

核心职责：

- 将复杂 AI 流程拆解为可组合节点。
- 管理状态流转与并行执行。
- 统一模型调用与错误处理。
- 通过提示词模板与 LLM 交互。

---

## 2. 目录结构

```
sunrise_note/graphs/
├── ask.py                      # 多策略搜索 + 综合回答
├── chat.py                     # 笔记本聊天
├── source_chat.py              # 来源聚焦聊天
├── source.py                   # 内容摄取流程
├── transformation.py           # 单节点转换执行
├── prompt.py                   # 通用提示链
├── tools.py                    # 工具函数（目前仅时间戳）
└── CLAUDE.md                   # 架构说明
```

---

## 3. 核心工作流

### 3.1 `source.py` — 内容摄取

处理文件/URL 上传后的完整流程：

```
START
  │
  ▼
content_process    # 使用 content-core 提取文本
  │
  ▼
save_source        # 保存 Source，触发向量化
  │
  ▼
transform_content  # 可选：对每个 Transformation 生成 Insight
  │
  ▼
END
```

**状态 `SourceState`**：

- `content_state`：`ProcessSourceState`（content-core 状态）。
- `apply_transformations`：要应用的转换列表。
- `source_id`：待更新的 Source ID。
- `notebook_ids`：关联的笔记本。
- `embed`：是否嵌入。

**关键节点**：

| 节点 | 函数 | 说明 |
|------|------|------|
| `content_process` | `content_process()` | 调用 `extract_content()`，检测提取失败，要求非空内容 |
| `save_source` | `save_source()` | 更新 Source 字段，调用 `source.vectorize()` |
| `transform_content` | `transform_content()` | 对每个 Transformation 调用 `transform_graph`，生成 Insight |

### 3.2 `chat.py` — 笔记本聊天

简单的单节点图，带消息历史持久化：

```
START
  │
  ▼
agent  →  渲染 system prompt → 调用 LLM → 返回 AI 消息
  │
  ▼
END
```

**状态 `ThreadState`**：

- `messages`：消息列表（使用 `add_messages` 累加）。
- `notebook`：当前笔记本上下文。
- `context`：附加上下文。
- `context_config`：上下文配置。
- `model_override`：模型覆盖。

**持久化**：

- 使用 `SqliteSaver` 保存消息历史。
- 路径由 `LANGGRAPH_CHECKPOINT_FILE` 环境变量控制。

**异步桥接**：

- LangGraph 节点是同步函数，但 `provision_langchain_model()` 是异步。
- 使用 `asyncio.new_event_loop()` + `ThreadPoolExecutor`  workaround。

### 3.3 `source_chat.py` — 来源聚焦聊天

与 `chat.py` 类似，但专注于单个 Source：

- 注入 Source 元数据（标题、主题）。
- 可注入 Source 的 insights 或选定段落作为上下文。
- 使用 `ContextBuilder` 组装上下文。

### 3.4 `ask.py` — 问答/搜索

多阶段搜索综合流程：

```
START
  │
  ▼
entry              # LLM 分析用户问题，生成搜索策略
  │
  ▼
retrieve           # 对每个搜索词执行 vector_search
  │
  ▼
query_process      # 每个搜索词生成子答案（并行）
  │
  ▼
final_answer       # 综合所有子答案，带引用
  │
  ▼
END
```

**关键特性**：

- 使用 `Send` 实现并行检索与处理。
- `ask.py` 当前硬编码使用 `vector_search`。
- 输出要求 LLM 使用 `[source:id]`、`[note:id]`、`[insight:id]` 引用来源。

### 3.5 `transformation.py` — 内容转换

单节点图：

- 输入：`input_text` 或 `source.full_text`。
- 使用 `Prompter` 渲染 transformation 提示词。
- 调用 LLM 生成转换后的文本。
- 输出：`output`。

### 3.6 `prompt.py` — 通用提示链

用于任意基于提示词的 LLM 调用。

### 3.7 `tools.py`

目前仅提供 `get_current_timestamp()`，供 LLM 工具调用使用。

---

## 4. 错误处理

所有图节点统一使用 `classify_error()`：

```python
from sunrise_note.utils.error_classifier import classify_error

try:
    result = await model.ainvoke(...)
except Exception as e:
    exc_class, message = classify_error(e)
    raise exc_class(message) from e
```

作用：

- 将 LLM 提供商原始异常转换为友好的 `SunriseNoteError` 子类。
- 用户看到的是可操作的错误信息，而非堆栈跟踪。

---

## 5. 模型调用方式

图节点通过 `provision_langchain_model()` 获取模型：

```python
from sunrise_note.ai.provision import provision_langchain_model

model = await provision_langchain_model(
    content=str(payload),
    model_id=model_id,
    default_type="chat",
    max_tokens=8192
)
```

特性：

- 根据 token 数自动选择 `large_context_model`（阈值 105,000）。
- 支持 `model_id` 覆盖。
- 返回 LangChain 兼容模型。

---

## 6. 提示词模板使用

图节点使用 `ai_prompter.Prompter` 渲染 Jinja2 模板：

```python
from ai_prompter import Prompter

system_prompt = Prompter(prompt_template="chat/system").render(data=state)
```

模板路径对应 `prompts/` 目录：

- `chat/system`
- `source_chat/system`
- `ask/entry`
- `ask/query_process`
- `ask/final_answer`
- `podcast/outline`
- `podcast/transcript`

---

## 7. 关键注意事项

| 注意点 | 说明 |
|--------|------|
| 异步桥接脆弱 | `chat.py`/`source_chat.py` 用 `new_event_loop()` 处理同步节点调用异步函数，事件循环状态变化可能引发问题 |
| thinking 标签清理 | `clean_thinking_content()` 广泛用于去除 `<think>...</think>` |
| source_chat 重复构建上下文 | `ContextBuilder` 执行两次，低效但安全 |
| source.py 嵌入 fire-and-forget | `source.vectorize()` 不等待 |
| ask.py 无文本搜索回退 | 当前仅使用向量搜索 |
| SqliteSaver 共享 | 聊天检查点文件跨图共享 |

---

## 8. 调用示例

```python
# 调用聊天图
result = await chat_graph.ainvoke(
    {"messages": [HumanMessage(content="...")], "notebook": notebook},
    config={"configurable": {"model_id": "model:custom_id"}}
)

# 调用内容摄取图
result = await source_graph.ainvoke({
    "content_state": {...},
    "apply_transformations": [t1, t2],
    "source_id": "source:123",
    "embed": True
})
```

---

## 9. 与其他模块的关系

- **AI**：所有图节点通过 `provision_langchain_model()` 获取 LLM。
- **Prompts**：图节点使用 `prompts/` 下的 Jinja2 模板。
- **Domain**：传递 `Notebook`、`Source`、`Note` 等模型作为状态。
- **Commands**：`source.py` 由 `process_source_command` 调用；转换由 `run_transformation_command` 调用。
- **API**：Service 层调用图并返回结果。
- **Utils**：使用 `error_classifier`、`clean_thinking_content`、`text_utils` 等工具。
