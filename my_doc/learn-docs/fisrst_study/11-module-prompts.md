# Prompts 模块

> **说明**：本文档基于项目早期采用 SurrealDB 时编写，当前项目已迁移至 PostgreSQL + pgvector。文中涉及的 SurrealDB 具体命令与端口等内容仅作历史参考。


## 1. 模块定位

Prompts 模块位于 `prompts/`，是 Sunrise Note 的**提示词模板仓库**。它使用 Jinja2 模板将提示工程与 Python 应用逻辑分离，便于：

- 统一管理提示词。
- 复用多阶段提示链。
- 支持条件注入与循环。
- 快速迭代提示内容。

提示词通过 `ai-prompter` 库在 LangGraph 工作流中渲染。

---

## 2. 目录结构

```
prompts/
├── ask/                        # 问答/搜索综合
│   ├── entry.jinja
│   ├── query_process.jinja
│   └── final_answer.jinja
├── chat/                       # 笔记本聊天
│   └── system.jinja
├── source_chat/                # 来源聚焦聊天
│   └── system.jinja
├── podcast/                    # 播客生成
│   ├── outline.jinja
│   └── transcript.jinja
└── CLAUDE.md                   # 架构说明
```

---

## 3. 渲染模式

```python
from ai_prompter import Prompter

# 普通渲染
system_prompt = Prompter(prompt_template="chat/system").render(data=state)

# 带结构化输出解析器
parser = PydanticOutputParser(pydantic_object=Strategy)
prompt = Prompter(prompt_template="ask/entry", parser=parser).render(data=state)
```

注意：

- 模板路径使用正斜杠，不带 `.jinja` 后缀。
- 数据通过 `data=...` 传入，模板中直接访问字典键。

---

## 4. 各工作流模板

### 4.1 `ask/` — 搜索综合

三阶段提示链：

```
ask/entry.jinja
    │
    ▼ 生成搜索策略（JSON：reasoning + searches 列表）
ask/query_process.jinja
    │
    ▼ 每个搜索词生成子答案（并行）
ask/final_answer.jinja
    │
    ▼ 综合所有子答案，带引用
```

#### `entry.jinja`

- 分析用户问题。
- 生成搜索策略：多个搜索词 + 每个搜索的说明。
- 输出 JSON。

#### `query_process.jinja`

- 输入一个搜索词和检索结果。
- 生成子答案，使用 `[source:id]` 等格式引用来源。

#### `final_answer.jinja`

- 合并所有子答案。
- 输出最终答案，强调引用格式。

### 4.2 `chat/` — 笔记本聊天

#### `system.jinja`

- 系统提示词。
- 条件注入 notebook 上下文、source/note 上下文。
- 强调引用格式：
  - `[source:id]`
  - `[note:id]`
  - `[insight:id]`
- 多次强调「不要编造文档 ID」。

### 4.3 `source_chat/` — 来源聚焦聊天

#### `system.jinja`

- 针对单个 Source 的系统提示。
- 注入 Source 元数据：ID、标题、主题。
- 注入 Source 内容或 insights 作为上下文。
- 条件注入 notebook 上下文。

### 4.4 `podcast/` — 播客生成

#### `outline.jinja`

- 输入：briefing、content、speaker profiles。
- 输出 JSON：segments 列表（name、description、size）。
- 支持 extended thinking 标签说明。

#### `transcript.jinja`

- 输入：outline、segment index、已有 transcript。
- 输出 JSON：dialogue 数组（speaker、dialogue）。
- 使用 for-loop 遍历 speakers。

---

## 5. 提示工程模式

### 5.1 多阶段链

将复杂任务拆成多个 LLM 调用，每个阶段专注一个子任务。

### 5.2 条件注入

```jinja
{% if notebook %}
# PROJECT INFORMATION
{{ notebook }}
{% endif %}
```

处理可选上下文。

### 5.3 外部格式指令

```jinja
# OUTPUT FORMATTING
{{ format_instructions }}
```

由调用方传入 `PydanticOutputParser` 的格式说明。

### 5.4 重复强调引用

ask/chat/source_chat 模板多次重复：

- 引用格式示例。
- 「不要编造来源 ID」。
- 减少 LLM 幻觉引用。

### 5.5 Extended Thinking 支持

```jinja
IMPORTANT OUTPUT FORMAT:
- If you use extended thinking with <think> tags, put ALL your reasoning inside <think></think> tags
- Put the final JSON output OUTSIDE and AFTER any <think> tags
```

适配 DeepSeek-R1、Qwen3 等思考模型。

---

## 6. 模板变量约定

| 模板 | 常用变量 |
|------|----------|
| `chat/system` | `notebook`, `context`, `messages` |
| `source_chat/system` | `source`, `insights`, `context`, `notebook` |
| `ask/entry` | `question` |
| `ask/query_process` | `term`, `results`, `question` |
| `ask/final_answer` | `question`, `answers` |
| `podcast/outline` | `briefing`, `context`, `speaker_profiles`, `num_segments` |
| `podcast/transcript` | `outline`, `segment`, `segment_index`, `transcript`, `speaker_profiles` |

---

## 7. 重要注意事项

- 模板路径使用正斜杠，如 `"ask/entry"`。
- 变量通过 `data=dict` 传入，模板中直接访问键名。
- 使用 `PydanticOutputParser` 时，模板中必须包含 `{{ format_instructions }}` 占位符。
- Jinja2 条件判断对空字符串为 False，非空字符串为 True。
- for-loop 若传入字符串会按字符迭代，需确保传入列表。
- 模板是扁平的，不使用 `extends` 或 `include`。
- 模板可能被缓存，修改后可能需要重启应用。

---

## 8. 测试模板

```python
from ai_prompter import Prompter

prompt = Prompter(prompt_template="ask/entry").render(
    data={"question": "What is RAG?"}
)
print(prompt)
```

---

## 9. 与其他模块的关系

- **Graphs**：所有 LangGraph 节点使用 Prompter 渲染模板。
- **AI**：提示词最终交给 LLM 模型。
- **API**：不直接使用，但通过 Graphs 间接影响所有 AI 功能。
- **Domain**：提示词中注入的 notebook/source/note 上下文来自 Domain 模型。

---

## 10. 添加新模板

1. 在 `prompts/` 下创建子目录（如 `new_workflow/`）。
2. 创建 `.jinja` 文件。
3. 使用 `{{ variable }}`、`{% if %}`、`{% for %}` 语法。
4. 在 Graph 节点中使用 `Prompter(prompt_template="new_workflow/name").render(data=...)`。
5. 如需结构化输出，传入 `PydanticOutputParser`。
