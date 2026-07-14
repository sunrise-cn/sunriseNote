# 数据流动

> **说明**：本文档基于项目早期采用 SurrealDB 时编写，当前项目已迁移至 PostgreSQL + pgvector。文中涉及的 SurrealDB 具体命令与端口等内容仅作历史参考。


本文档通过几个典型用户场景，梳理 Sunrise Note 中数据从前端到后端、再到数据库与 AI 提供商的完整流动路径。

---

## 1. 整体数据流概览

```
用户操作
   │
   ▼
Frontend 页面/组件
   │
   ▼
TanStack Query Hook / API Module
   │
   ▼
FastAPI Router（api/routers/）
   │
   ▼
Service（api/*_service.py）
   │
   ▼
Domain Model / LangGraph Graph
   │
   ├─► PostgreSQL + pgvector（持久化 + 向量搜索）
   ├─► AI Provider（LLM / Embedding / STT / TTS）
   └─► Command Queue（pg_commands (PostgreSQL-backed command queue)，异步任务）
   │
   ▼
响应返回 Frontend，更新 UI 状态
```

---

## 2. 场景一：创建笔记本

### 2.1 用户路径

1. 用户点击「新建笔记本」按钮，填写名称和描述。
2. 前端调用 `notebooksApi.create()`。
3. 后端 `POST /api/notebooks` 创建 Notebook 记录。

### 2.2 数据流

```
frontend/src/components/notebooks/NotebookDialog.tsx
    │
    ▼
frontend/src/lib/api/notebooks.ts  →  POST /api/notebooks
    │
    ▼
api/routers/notebooks.py  →  notebook_service.create_notebook()
    │
    ▼
api/notebook_service.py  →  Notebook(name, description).save()
    │
    ▼
sunrise_note/domain/notebook.py  →  ObjectModel.save()
    │
    ▼
sunrise_note/database/repository.py  →  repo_create("notebook", data)
    │
    ▼
PostgreSQL + pgvector：INSERT INTO notebook {...}
```

### 2.3 关键点

- `Notebook` 继承 `ObjectModel`，使用 `table_name = "notebook"`。
- `ObjectModel.save()` 自动处理 `created`/`updated` 时间戳。
- 返回的记录 ID 格式为 `notebook:<id>`。

---

## 3. 场景二：上传来源（文件/URL）

### 3.1 用户路径

1. 用户在笔记本中点击「添加来源」。
2. 选择文件或输入 URL，提交表单。
3. 前端通过 FormData 上传。
4. 后端创建 Source 记录并提交异步处理任务。

### 3.2 数据流

```
frontend/src/components/source/SourceDialog.tsx
    │
    ▼
frontend/src/lib/api/sources.ts  →  POST /api/sources (multipart/form-data)
    │
    ▼
api/routers/sources.py  →  sources_service.create_source()
    │
    ▼
api/sources_service.py
    │
    ├─► 创建 Source 记录（状态为 processing）
    │       │
    │       ▼
    │   sunrise_note/domain/notebook.py  →  Source.save()
    │       │
    │       ▼
    │   repo_create("source", {...})
    │       │
    │       ▼
    │   PostgreSQL + pgvector：INSERT INTO source {...}
    │
    ├─► 建立 notebook → source 关系
    │       │
    │       ▼
    │   repo_relate(source_id, "reference", notebook_id)
    │       │
    │       ▼
    │   PostgreSQL + pgvector：RELATE source:xxx -> reference -> notebook:xxx
    │
    └─► 提交异步处理命令
            │
            ▼
        submit_command("process_source", SourceProcessingInput)
            │
            ▼
        commands/source_commands.py  →  process_source_command
```

### 3.3 异步处理任务

`commands/source_commands.py` 中的 `process_source_command` 执行：

```
process_source_command
    │
    ▼
sunrise_note/graphs/source.py  →  source_graph.ainvoke(...)
    │
    ├─ 节点：content_process
    │       │
    │       ▼
    │   content_core.extract_content(state)  →  提取文本、元数据
    │       │ 支持 PDF、Word、网页、YouTube、音频（STT）等 50+ 类型
    │       ▼
    │   返回 ProcessSourceState（title, content, url, file_path 等）
    │
    ├─ 节点：save_source
    │       │
    │       ▼
    │   更新 Source.full_text、title、asset
    │   调用 source.save()
    │   如果 embed=True：调用 source.vectorize()（fire-and-forget）
    │       │
    │       ▼
    │   commands/embedding_commands.py  →  embed_source_command
    │       │
    │       ▼
    │   文本分块 → generate_embeddings → 写入 source.embedding
    │
    └─ 节点：transform_content（可选）
            │
            ▼
        sunrise_note/graphs/transformation.py
            │
            ▼
        对每个 Transformation 执行 LLM 转换
            │
            ▼
        source.add_insight(title, output)  →  创建 SourceInsight 并嵌入
```

### 3.4 关键点

- 文件上传使用 `multipart/form-data`，前端会移除 `Content-Type` 头让浏览器自动设置 boundary。
- Source 创建后立即返回 UI，内容处理异步执行。
- 嵌入通过 `pg_commands (PostgreSQL-backed command queue)` 异步队列完成。
- 处理失败会更新 Source 状态，用户可重试。

---

## 4. 场景三：语义搜索 / 问答（Ask）

### 4.1 用户路径

1. 用户在搜索框输入问题。
2. 前端调用搜索 API。
3. 后端执行向量检索 + LLM 综合回答。

### 4.2 数据流

```
frontend/src/components/search/SearchPanel.tsx
    │
    ▼
frontend/src/lib/hooks/useAsk.ts  →  SSE 流式请求
    │
    ▼
api/routers/search.py  →  POST /api/search
    │
    ▼
api/search_service.py
    │
    ▼
sunrise_note/graphs/ask.py  →  ask_graph.ainvoke(...)
    │
    ├─ 节点：entry
    │       │
    │       ▼
    │   Prompter("ask/entry")  →  LLM 生成搜索策略
    │   输出：多个搜索词 + 搜索指令
    │
    ├─ 节点：retrieve（并行）
    │       │
    │       ▼
    │   sunrise_note/domain/notebook.py  →  vector_search(term, ...)
    │       │
    │       ▼
    │   PostgreSQL + pgvector：SELECT * FROM source WHERE embedding <|...|> ...
    │
    ├─ 节点：query_process（每个搜索词并行）
    │       │
    │       ▼
    │   Prompter("ask/query_process")  →  生成子答案
    │
    └─ 节点：final_answer
            │
            ▼
        Prompter("ask/final_answer")  →  综合子答案并带引用
```

### 4.3 关键点

- Ask 使用多搜索策略：一个问题拆成多个搜索词，分别检索后综合。
- 默认使用 `vector_search`，阈值 `minimum_score=0.2`。
- 回答中要求 LLM 使用 `[source:id]`、`[note:id]`、`[insight:id]` 格式引用来源。

---

## 5. 场景四：笔记本聊天

### 5.1 用户路径

1. 用户在笔记本聊天界面发送消息。
2. 前端流式接收 AI 回复。
3. 后端维护消息历史并注入笔记本上下文。

### 5.2 数据流

```
frontend/src/components/chat/ChatColumn.tsx
    │
    ▼
frontend/src/lib/hooks/useNotebookChat.ts
    │
    ▼
frontend/src/lib/api/chat.ts  →  POST /api/chat
    │
    ▼
api/routers/chat.py
    │
    ▼
api/chat_service.py
    │
    ▼
sunrise_note/graphs/chat.py  →  chat_graph.ainvoke(...)
    │
    ├─ 构建 system_prompt：Prompter("chat/system")
    │   注入：notebook 上下文、选定 source/note 上下文
    │
    ├─ 加载消息历史：SqliteSaver（LangGraph 检查点）
    │
    └─ 调用 LLM
            │
            ▼
        sunrise_note/ai/provision.py  →  provision_langchain_model()
            │
            ▼
        Esperanto → 对应 AI Provider
```

### 5.3 关键点

- 聊天消息历史通过 SQLite 检查点持久化（`LANGGRAPH_CHECKPOINT_FILE`）。
- 上下文通过 `context_builder.py` 组装，可精确控制传入 LLM 的来源/笔记。
- 支持模型覆盖（`model_override`）。
- 大上下文（>105k tokens）自动切换为 `large_context_model`。

---

## 6. 场景五：生成播客

### 6.1 用户路径

1. 用户选择 EpisodeProfile 和 SpeakerProfile。
2. 点击生成播客。
3. 后端提交异步任务，UI 轮询状态。
4. 完成后播放/下载音频。

### 6.2 数据流

```
frontend/src/components/podcasts/PodcastGenerator.tsx
    │
    ▼
frontend/src/lib/api/podcasts.ts  →  POST /api/podcasts
    │
    ▼
api/routers/podcasts.py
    │
    ▼
api/podcast_service.py
    │
    ├─ 解析 EpisodeProfile / SpeakerProfile
    ├─ 验证 outline_llm、transcript_llm、voice_model 已配置
    └─ submit_command("generate_podcast", PodcastGenerationInput)
            │
            ▼
        commands/podcast_commands.py  →  generate_podcast_command
            │
            ├─ 生成大纲
            │       │
            │       ▼
            │   Prompter("podcast/outline")  →  LLM 生成 JSON 大纲
            │
            ├─ 生成逐段 transcript
            │       │
            │       ▼
            │   Prompter("podcast/transcript")  →  每段生成对话 JSON
            │
            └─ 调用 podcast-creator 合成音频
                    │
                    ▼
                Esperanto TTS → 音频文件
                    │
                    ▼
                更新 PodcastEpisode.audio_file
```

### 6.3 关键点

- 播客生成是长时间任务，使用 `pg_commands (PostgreSQL-backed command queue)` 异步执行。
- UI 通过 `GET /api/commands/{command_id}` 轮询任务状态。
- 失败可通过 `POST /api/podcasts/episodes/{id}/retry` 重试。
- 播客任务 `max_attempts=1`，避免失败时重复创建 episode 记录。

---

## 7. 场景六：AI 模型配置

### 7.1 用户路径

1. 用户进入 Settings → Models。
2. 添加 Credential（API 密钥）。
3. 测试连接、发现模型、注册模型。
4. 分配默认模型用途。

### 7.2 数据流

```
frontend/src/components/settings/ModelsSettings.tsx
    │
    ▼
frontend/src/lib/api/credentials.ts
    │
    ▼
api/routers/credentials.py
    │
    ├─ POST /api/credentials
    │       │
    │       ▼
    │   Credential.save()  →  加密 api_key 后存入 PostgreSQL + pgvector
    │
    ├─ POST /api/credentials/{id}/test
    │       │
    │       ▼
    │   sunrise_note/ai/connection_tester.py  →  最小化 API 调用验证
    │
    ├─ POST /api/credentials/{id}/discover
    │       │
    │       ▼
    │   sunrise_note/ai/model_discovery.py  →  拉取模型列表
    │
    └─ POST /api/credentials/{id}/register-models
            │
            ▼
        创建 Model 记录并关联 Credential
```

### 7.3 关键点

- Credential 使用 Fernet 加密存储 API 密钥。
- 支持 13+ 提供商：OpenAI、Anthropic、Google、Groq、Mistral、DeepSeek、xAI、OpenRouter、Voyage、ElevenLabs、Ollama、Azure、Vertex、OpenAI Compatible。
- `Model` 记录可关联 `Credential`，运行时优先使用关联凭证。
- `DefaultModels` 单例记录保存各类默认模型分配。

---

## 8. 数据持久化关系图

```
┌─────────────┐     reference     ┌─────────────┐
│   Source    │ ◄────────────────► │  Notebook   │
└──────┬──────┘                   └──────┬──────┘
       │                                 │
       │ artifact                        │ artifact
       │                                 │
       ▼                                 ▼
┌─────────────┐                   ┌─────────────┐
│   Insight   │                   │    Note     │
└─────────────┘                   └──────┬──────┘
                                        │
                                        │ refers_to
                                        │
                                        ▼
                                  ┌─────────────┐
                                  │ ChatSession │
                                  └─────────────┘
```

关系说明：

- `reference`：Source → Notebook（多对多，来源可属于多个笔记本）。
- `artifact`：Note → Notebook（笔记属于笔记本）。
- `refers_to`：ChatSession → Notebook（聊天会话关联笔记本）。

---

## 9. 异步任务与状态查询

### 9.1 提交任务

```python
from pg_commands import submit_command

command_id = await submit_command("process_source", input_data)
```

### 9.2 查询任务状态

```python
GET /api/commands/{command_id}
```

### 9.3 常见命令类型

| 命令 | 文件 | 作用 |
|------|------|------|
| `process_source` | `commands/source_commands.py` | 内容提取与处理 |
| `embed_source` | `commands/embedding_commands.py` | 来源向量嵌入 |
| `embed_note` | `commands/embedding_commands.py` | 笔记向量嵌入 |
| `embed_insight` | `commands/embedding_commands.py` | 洞察向量嵌入 |
| `create_insight` | `commands/embedding_commands.py` | 创建洞察并嵌入 |
| `rebuild_embeddings` | `commands/embedding_commands.py` | 重建所有嵌入 |
| `run_transformation` | `commands/source_commands.py` | 对来源执行转换 |
| `generate_podcast` | `commands/podcast_commands.py` | 生成播客 |

---

## 10. 数据流总结

| 场景 | 同步/异步 | 关键模块 |
|------|-----------|----------|
| 创建笔记本 | 同步 | Frontend → API → Domain → PostgreSQL + pgvector |
| 上传来源 | 异步 | Frontend → API → Domain → Command → Graph → PostgreSQL + pgvector + Embedding |
| 语义搜索 | 同步（可流式） | Frontend → API → Graph → PostgreSQL + pgvector + LLM |
| 笔记本聊天 | 同步（流式） | Frontend → API → Graph → SqliteSaver + LLM |
| 生成播客 | 异步 | Frontend → API → Command → Graph → TTS → 音频文件 |
| AI 配置 | 同步 | Frontend → API → AI → Credential/Model → PostgreSQL + pgvector |
