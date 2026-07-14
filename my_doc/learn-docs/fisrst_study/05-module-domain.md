# Domain 模块

> **说明**：本文档基于项目早期采用 SurrealDB 时编写，当前项目已迁移至 PostgreSQL + pgvector。文中涉及的 SurrealDB 具体命令与端口等内容仅作历史参考。


## 1. 模块定位

Domain 模块位于 `sunrise_note/domain/`，是 Sunrise Note 的**核心业务模型层**。它定义了笔记本、来源、笔记、凭证等业务实体，并封装了：

- 数据模型的字段与校验规则。
- 与 PostgreSQL + pgvector 的异步持久化逻辑。
- 实体之间的关系导航。
- 向量嵌入的触发逻辑。
- 搜索函数（全文搜索与语义搜索）。

---

## 2. 目录结构

```
sunrise_note/domain/
├── __init__.py
├── base.py                     # ObjectModel / RecordModel 基类
├── notebook.py                 # Notebook, Source, Note, ChatSession 等
├── content_settings.py         # ContentSettings 单例
├── transformation.py           # Transformation / DefaultPrompts
├── credential.py               # Credential 凭证模型
└── provider_config.py          # 旧版 ProviderConfig（仅迁移用）
```

---

## 3. 基类设计

### 3.1 `ObjectModel`（`base.py`）

可变记录基类，所有业务记录都继承它：

| 方法 | 说明 |
|------|------|
| `save()` | 创建或更新记录，自动管理 `created`/`updated` 时间戳 |
| `delete()` | 删除记录 |
| `get(id)` | 多态获取：根据 `table:id` 前缀解析子类 |
| `get_all(order_by)` | 获取表中所有记录 |
| `relate(relationship, target_id)` | 创建图关系（reference/artifact/refers_to） |

**关键特性**：

- 使用 `table_name` ClassVar 声明表名。
- `nullable_fields` ClassVar 声明数据库中可为 null 的字段。
- 保存时自动移除 `id` 字段，避免冲突。
- `get()` 的多态解析依赖所有子类已被导入。

### 3.2 `RecordModel`（`base.py`）

单例配置基类：

- 固定 `record_id`。
- `update()`：upsert 到数据库。
- `_load_from_db()`：懒加载。
- `clear_instance()`：测试时清除单例缓存。

用于：`ContentSettings`、`DefaultPrompts`、`DefaultModels`。

---

## 4. 核心实体

### 4.1 `Notebook`（`notebook.py`）

研究项目容器：

| 字段 | 说明 |
|------|------|
| `name` | 笔记本名称 |
| `description` | 描述 |
| `archived` | 是否归档 |

**关键方法**：

- `get_sources(include_full_text)`：获取关联的来源。
- `get_notes(include_content)`：获取关联的笔记。
- `get_chat_sessions()`：获取关联的聊天会话。
- `get_context()`：组装长文本上下文（用于播客、LLM）。
- `get_delete_preview()`：预览删除影响范围。
- `delete(delete_exclusive_sources)`：级联删除笔记，可选删除独占来源，解绑共享来源。

### 4.2 `Source`（`notebook.py`）

内容项（文件或 URL）：

| 字段 | 说明 |
|------|------|
| `title` | 标题 |
| `asset` | `Asset`（url/file_path） |
| `full_text` | 提取的完整文本 |
| `embedding` | 向量嵌入 |
| `status` | 处理状态 |
| `command` | 关联的异步命令 ID |

**关键方法**：

- `vectorize()`：提交 `embed_source_command`（fire-and-forget）。
- `get_status()` / `get_processing_progress()`：跟踪处理状态。
- `get_context(context_size)`：生成 LLM 上下文摘要。
- `add_insight(title, content)`：提交 `create_insight_command`。

### 4.3 `Note`（`notebook.py`）

笔记：

| 字段 | 说明 |
|------|------|
| `title` | 标题 |
| `content` | Markdown 内容 |
| `embedding` | 向量嵌入 |

**关键方法**：

- `save()`：保存后自动提交 `embed_note_command`。
- `add_to_notebook(notebook_id)`：关联到笔记本。
- `get_context(short)`：获取上下文文本。

### 4.4 `SourceInsight`（`notebook.py`）

来源洞察：

- 由 Transformation 或自动分析生成。
- 存储 `insight_type` 和 `content`。
- 创建后自动嵌入。

### 4.5 `ChatSession`（`notebook.py`）

聊天会话：

- 关联到 Notebook（`refers_to` 关系）。
- 可设置 `model_override`。

### 4.6 `Asset`（`notebook.py`）

简单的 `BaseModel`：

- `file_path`
- `url`

### 4.7 `Credential`（`credential.py`）

AI 提供商凭证：

| 字段 | 说明 |
|------|------|
| `name` | 显示名称 |
| `provider` | 提供商名称 |
| `modalities` | 支持的模态 |
| `api_key` | `SecretStr` 加密存储的密钥 |
| `base_url` / `endpoint` / `api_version` | 提供商特定配置 |

**关键方法**：

- `to_esperanto_config()`：生成 Esperanto 配置。
- `get_by_provider(provider)`：按提供商查询凭证。
- `get_linked_models()`：获取关联的模型。
- `_prepare_save_data()`：加密 `api_key` 后存储。

### 4.8 `Model`（`sunrise_note/ai/models.py`）

AI 模型记录：

- `name`、`provider`、`type`。
- 可选关联 `Credential`。
- `get_models_by_type(model_type)`。
- `get_credential_obj()`。

### 4.9 `DefaultModels`（`sunrise_note/ai/models.py`）

默认模型配置单例：

- `default_chat_model`
- `default_transformation_model`
- `large_context_model`
- `default_text_to_speech_model`
- `default_speech_to_text_model`
- `default_embedding_model`
- `default_tools_model`

`get_instance()` 每次都从数据库重新获取，保证实时更新。

---

## 5. 内容设置与转换

### 5.1 `ContentSettings`（`content_settings.py`）

处理引擎配置单例：

- 默认文档/URL 内容处理引擎。
- 默认嵌入选项。
- 是否自动删除文件。
- YouTube 首选语言。

### 5.2 `Transformation`（`transformation.py`）

可复用的内容转换提示：

- `name`、`title`、`prompt`。
- 用于 Source 处理时自动生成 Insight。

### 5.3 `DefaultPrompts`（`transformation.py`）

默认转换指令单例。

---

## 6. 搜索函数

### 6.1 `text_search()`

全文关键字搜索：

- 使用 PostgreSQL + pgvector `search::highlight`。
- 遇到 "position overflow" 大文本/多字节问题时回退到 `vector_search()`。
- 两者都失败则抛出 `DatabaseOperationError`，不静默返回空列表。

### 6.2 `vector_search()`

语义向量搜索：

- 使用 `embedding` 字段计算相似度。
- 默认 `minimum_score=0.2`。
- 可指定 `results` 数量。

---

## 7. 关键模式

| 模式 | 说明 |
|------|------|
| 多态 `get()` | 通过 ID 前缀自动解析子类 |
| Fire-and-forget 嵌入 | `Source.vectorize()`、`Note.save()` 提交异步命令 |
| 关系导航 | `Notebook.get_sources()` 通过图关系查询 |
| 级联删除 | `Notebook.delete()` 处理笔记与来源关联 |
| 加密凭证 | `Credential` 使用 Fernet 加密存储 API 密钥 |
| 单例配置 | `RecordModel` 用于全局配置项 |

---

## 8. 重要注意事项

- `ObjectModel.get()` 多态解析依赖所有子类被导入，否则可能失败。
- `Note.save()` 会自动提交嵌入命令，但 `Source.save()` 不会，必须显式调用 `vectorize()`。
- `Source.add_insight()` 会创建 `SourceInsight` 并异步嵌入。
- 关系字符串必须与 PostgreSQL + pgvector schema 一致：`reference`、`artifact`、`refers_to`。
- `DefaultModels.get_instance()` 不缓存，每次都从数据库读取。

---

## 9. 与其他模块的关系

- **Database**：Domain 模型调用 `repository.py` 进行 CRUD。
- **AI**：`ObjectModel.save()` 集成 `ModelManager` 进行嵌入；`DefaultModels` 由 AI 模块使用。
- **Graphs**：Source、Notebook、Note 作为工作流状态的一部分被传递。
- **Commands**：Source/Note 的嵌入、洞察创建通过 `pg_commands` 异步执行。
- **API**：Service 层大量操作 Domain 模型。
