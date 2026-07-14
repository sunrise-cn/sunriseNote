# Commands 模块

> **说明**：本文档基于项目早期采用 SurrealDB 时编写，当前项目已迁移至 PostgreSQL + pgvector。文中涉及的 SurrealDB 具体命令与端口等内容仅作历史参考。


## 1. 模块定位

Commands 模块位于 `commands/`，基于 **pg_commands (PostgreSQL-backed command queue)** 库定义异步任务处理器。它负责处理所有耗时较长的后台操作：

- 来源内容处理。
- 文本分块与向量嵌入。
- 洞察创建。
- 内容转换。
- 播客生成。

这些任务通常由 API 提交后**立即返回**，前端通过 `/api/commands/{command_id}` 轮询状态。

---

## 2. 目录结构

```
commands/
├── __init__.py
├── source_commands.py          # 来源处理、转换
├── embedding_commands.py       # 嵌入相关命令
├── podcast_commands.py         # 播客生成
├── example_commands.py         # 示例/测试命令
└── CLAUDE.md                   # 架构说明
```

---

## 3. 核心命令

### 3.1 嵌入命令（`embedding_commands.py`）

| 命令 | 函数 | 说明 |
|------|------|------|
| `embed_note` | `embed_note_command` | 嵌入单条笔记 |
| `embed_insight` | `embed_insight_command` | 嵌入单个洞察 |
| `embed_source` | `embed_source_command` | 分块并批量嵌入来源 |
| `create_insight` | `create_insight_command` | 创建洞察记录并嵌入 |
| `rebuild_embeddings` | `rebuild_embeddings_command` | 重建所有来源/笔记/洞察的嵌入 |

#### `embed_source_command`

流程：

1. 获取 Source 全文。
2. 检测内容类型（HTML / Markdown / 纯文本）。
3. 使用 `chunk_text()` 分块（默认 1500 字符，重叠 225）。
4. 使用 `generate_embeddings()` 批量嵌入（每批 50 条，带重试）。
5. 将 embedding 数组写回 Source。

#### `embed_note_command` / `embed_insight_command`

- 使用 `generate_embedding()` 单条嵌入。
- 内容超过分块大小时使用 mean pooling。
- 内容为空时返回 `ValueError`（不重试）。

#### `create_insight_command`

- 创建 `SourceInsight` 记录。
- 提交 `embed_insight_command`（fire-and-forget）。

#### `rebuild_embeddings_command`

- 查询所有 sources/notes/insights。
- 为每个提交单独的 `embed_*` 命令。
- 只提交任务，不等待执行完成。

### 3.2 来源命令（`source_commands.py`）

| 命令 | 函数 | 说明 |
|------|------|------|
| `process_source` | `process_source_command` | 调用 source_graph 处理来源 |
| `run_transformation` | `run_transformation_command` | 对来源执行转换生成洞察 |

#### `process_source_command`

流程：

1. 加载 Source 和 Transformation 列表。
2. 调用 `source_graph.ainvoke(...)`：
   - `content_process`：提取内容。
   - `save_source`：保存 Source，触发嵌入。
   - `transform_content`：可选转换，生成 insights。
3. 返回处理结果。

**重试策略**：

- `max_attempts=15`
- `wait_strategy=exponential_jitter`，1-120 秒。
- `stop_on=[ValueError]`：内容不可提取等永久错误不重试，任务标记为失败。

#### `run_transformation_command`

流程：

1. 加载 Source 和 Transformation。
2. 调用 `transform_graph.ainvoke(...)`。
3. 使用 `create_insight_command` 创建洞察。

### 3.3 播客命令（`podcast_commands.py`）

| 命令 | 函数 | 说明 |
|------|------|------|
| `generate_podcast` | `generate_podcast_command` | 生成播客大纲、对白、音频 |

流程：

1. 解析 EpisodeProfile 和 SpeakerProfile。
2. 解析 outline_llm、transcript_llm、voice_model 的模型配置。
3. 生成大纲（`podcast/outline.jinja`）。
4. 逐段生成 transcript（`podcast/transcript.jinja`）。
5. 调用 `podcast-creator` 合成音频。
6. 更新 `PodcastEpisode.audio_file`。

**重试策略**：

- `max_attempts=1`，避免失败时重复创建 episode 记录。
- 用户可通过 API 手动重试。

### 3.4 示例命令（`example_commands.py`）

用于测试 pg_commands (PostgreSQL-backed command queue) 的示例：

- `process_text_command`：文本转换（uppercase/lowercase/reverse/word_count）。
- `analyze_data_command`：数值聚合。

---

## 4. 命令装饰器模式

所有命令使用 `pg_commands` 的 `@command` 装饰器：

```python
from pg_commands import command
from pydantic import BaseModel

class SourceProcessingInput(BaseModel):
    source_id: str
    transformations: list[str]

class SourceProcessingOutput(BaseModel):
    success: bool
    source_id: str

@command("process_source", app="sunrise_note", retry={
    "max_attempts": 5,
    "wait_strategy": "exponential_jitter",
    "stop_on": [ValueError],
})
async def process_source_command(input_data: SourceProcessingInput) -> SourceProcessingOutput:
    ...
```

特点：

- 使用 Pydantic `CommandInput`/`CommandOutput` 子类做类型安全。
- 重试配置灵活。
- `stop_on=[ValueError]` 表示仅 ValueError 不触发重试，其他异常自动重试。

---

## 5. Fire-and-Forget 模式

Domain 模型中常见的提交方式：

```python
from pg_commands import submit_command

command_id = await submit_command("embed_note", {"note_id": note_id})
```

- 不等待任务完成。
- 返回 command_id 供前端轮询。
- 适用于嵌入、洞察创建等后台任务。

---

## 6. 错误处理

- `ValueError` 表示永久错误（如内容不可提取），不重试。
- 其他异常（网络、数据库事务冲突）自动重试。
- 任务失败状态可通过 `/api/commands/{command_id}` 查询。

---

## 7. 任务状态查询

API 端点：

```
GET /api/commands/{command_id}
```

返回状态：

- `pending`
- `running`
- `completed`
- `failed`

---

## 8. 与其他模块的关系

- **API**：Service 层通过 `submit_command()` 提交任务。
- **Graphs**：`process_source_command` 调用 `source_graph`；`run_transformation_command` 调用 `transform_graph`。
- **Domain**：操作 Source、Note、SourceInsight 等模型。
- **Database**：通过 repository 更新任务状态与记录。
- **AI**：嵌入命令使用 `model_manager.get_embedding_model()`。
- **Podcasts**：`generate_podcast_command` 调用 `podcast-creator`。
- **Utils**：使用 `chunking.py`、`embedding.py` 等工具。

---

## 9. 重要注意事项

- `process_source_command` 的 `ValueError` 不会重试，这样 UI 可以显示失败并允许用户重试。
- `embed_source_command` 对长内容分块，避免超过提供商 payload 限制。
- 批量嵌入默认每批 50 条，带 per-batch 重试。
- 播客任务 `max_attempts=1`，失败需用户手动触发重试。
- `rebuild_embeddings_command` 只负责提交，实际嵌入由单独命令异步完成。
