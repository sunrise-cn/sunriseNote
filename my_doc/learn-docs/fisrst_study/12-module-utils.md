# Utils 模块

> **说明**：本文档基于项目早期采用 SurrealDB 时编写，当前项目已迁移至 PostgreSQL + pgvector。文中涉及的 SurrealDB 具体命令与端口等内容仅作历史参考。


## 1. 模块定位

Utils 模块位于 `sunrise_note/utils/`，提供 Sunrise Note 各模块通用的工具函数：

- 文本分块与内容类型检测。
- 向量嵌入生成。
- 加密解密。
- 错误分类。
- Token 计算。
- 文本处理。
- 上下文构建。
- 图工具辅助。
- 版本管理。

---

## 2. 目录结构

```
sunrise_note/utils/
├── __init__.py                 # 导出常用工具（如 clean_thinking_content）
├── chunking.py                 # 文本分块
├── embedding.py                # 嵌入生成
├── encryption.py               # Fernet 加密
├── error_classifier.py         # 错误分类
├── token_utils.py              # Token 计算
├── text_utils.py               # 文本处理
├── context_builder.py          # 上下文构建
├── graph_utils.py              # 图工具
├── version_utils.py            # 版本管理
├── README.md
└── CLAUDE.md                   # 架构说明
```

---

## 3. 各工具详解

### 3.1 `chunking.py`

文本分块：

- `detect_content_type(text)`：检测 HTML / Markdown / 纯文本。
- `chunk_text(text, chunk_size=1500, chunk_overlap=225)`：按内容类型选择分隔符分块。
- HTML 使用 BeautifulSoup 风格解析。
- Markdown 按标题/段落分割。
- 纯文本按段落/句子分割。
- 超长块（>1800）会二次拆分。

### 3.2 `embedding.py`

向量嵌入：

- `generate_embedding(text, model=None)`：生成单条嵌入。
  - 内容过长时自动分块并 mean pooling。
- `generate_embeddings(texts, model=None)`：批量生成嵌入。
  - 默认每批 50 条。
  - 每批带重试。
- 使用 `model_manager.get_embedding_model()` 获取默认嵌入模型。

### 3.3 `encryption.py`

Fernet 加密：

- `get_secret_from_env(name)`：从环境变量或 Docker secrets 文件读取密钥。
- `encrypt_value(value)`：使用 `SUNRISE_NOTE_ENCRYPTION_KEY` 加密。
- `decrypt_value(value)`：解密。
- Credential 的 `api_key` 通过此模块加密存储。

### 3.4 `error_classifier.py`

错误分类器：

- `classify_error(exception)`：分析异常消息，返回 `(ExceptionClass, user_message)`。
- 映射规则：
  - `401/unauthorized` → `AuthenticationError`
  - `rate limit` → `RateLimitError`
  - `context length` / `too long` → `ExternalServiceError`
  - 网络/连接错误 → `NetworkError`
  - 配置错误 → `ConfigurationError`
- 所有 LangGraph 节点和 SSE 处理器都使用它。

### 3.5 `token_utils.py`

Token 计算：

- `token_count(text)`：使用 `tiktoken` 的 `cl100k_base` 编码估算 token 数。
- 用于 `provision_langchain_model()` 的大上下文检测。
- 注意：这是估算，可能与实际模型计数有偏差。

### 3.6 `text_utils.py`

文本处理：

- `extract_text_content(message_content)`：从 AIMessage 内容中提取纯文本。
- `clean_thinking_content(text)`：去除 `<think>...</think>` 标签。
- 其他文本清理函数。

### 3.7 `context_builder.py`

上下文构建：

- 组装传入 LLM 的上下文。
- 选择要包含的 sources/notes/insights。
- 支持 context size 控制（short/long）。
- 被 `chat.py`、`source_chat.py`、播客生成等使用。

### 3.8 `graph_utils.py`

图工具辅助：

- 提供 LangGraph 节点共用的辅助函数。
- 可能包含状态处理、消息格式化等。

### 3.9 `version_utils.py`

版本管理：

- 获取项目版本号。
- 可能用于 API 健康检查或 UI 显示。

---

## 4. 关键使用场景

| 工具 | 使用场景 |
|------|----------|
| `chunking.py` | `embed_source_command` 分块来源文本 |
| `embedding.py` | 所有嵌入命令 |
| `encryption.py` | `Credential` 加密/解密 API 密钥 |
| `error_classifier.py` | LangGraph 节点错误处理 |
| `token_utils.py` | 大上下文模型自动选择 |
| `text_utils.py` | 聊天响应清理 |
| `context_builder.py` | 聊天、播客上下文组装 |

---

## 5. 错误分类示例

```python
from sunrise_note.utils.error_classifier import classify_error

try:
    result = await model.ainvoke(prompt)
except Exception as e:
    exc_class, message = classify_error(e)
    raise exc_class(message) from e
```

---

## 6. 加密示例

```python
from sunrise_note.utils.encryption import encrypt_value, decrypt_value

encrypted = encrypt_value("sk-...")
decrypted = decrypt_value(encrypted)
```

---

## 7. 嵌入示例

```python
from sunrise_note.utils.embedding import generate_embedding, generate_embeddings

# 单条
embedding = await generate_embedding("hello world")

# 批量
embeddings = await generate_embeddings(["text1", "text2", "text3"])
```

---

## 8. 与其他模块的关系

- **Domain**：`Credential` 使用 `encryption.py`；`Source`/`Note` 的嵌入通过 `embedding.py`。
- **Commands**：`chunking.py` 和 `embedding.py` 是嵌入命令的核心依赖。
- **Graphs**：`error_classifier.py`、`text_utils.py`、`context_builder.py` 被图节点大量使用。
- **AI**：`token_utils.py` 用于 `provision_langchain_model()`。
- **API**：错误处理依赖 `error_classifier.py`；加密配置检查使用 `encryption.py`。
- **Podcasts**：`context_builder.py` 用于组装播客上下文。

---

## 9. 重要注意事项

- `token_count()` 是估算值，不要用于精确计费。
- `encrypt_value()` 依赖 `SUNRISE_NOTE_ENCRYPTION_KEY`，未设置会报错或警告。
- `classify_error()` 基于关键字匹配，可能无法覆盖所有提供商的错误格式。
- `chunk_text()` 默认 1500 字符、225 重叠，适合通用嵌入场景。
- `generate_embeddings()` 批量大小和重试策略隐藏内部实现，调用方无需关心。
