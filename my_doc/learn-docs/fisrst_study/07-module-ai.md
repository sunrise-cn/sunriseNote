# AI 模块

> **说明**：本文档基于项目早期采用 SurrealDB 时编写，当前项目已迁移至 PostgreSQL + pgvector。文中涉及的 SurrealDB 具体命令与端口等内容仅作历史参考。


## 1. 模块定位

AI 模块位于 `sunrise_note/ai/`，负责 Sunrise Note 的**多模型 AI 生命周期管理**：

- 定义 `Model` 和 `DefaultModels` 数据模型。
- 提供 `ModelManager` 工厂，根据配置实例化 LLM、Embedding、STT、TTS 模型。
- 实现凭证到环境变量的回退机制。
- 提供模型连接测试与模型发现功能。
- 为 LangGraph 提供智能模型选择（大上下文检测、回退）。

所有模型最终通过 **Esperanto** 库与具体 AI 提供商交互。

---

## 2. 目录结构

```
sunrise_note/ai/
├── __init__.py
├── assets/                     # 静态资源
├── models.py                   # Model / DefaultModels / ModelManager
├── provision.py                # provision_langchain_model 工厂
├── key_provider.py             # 凭证→环境变量回退
├── connection_tester.py        # 连接测试
├── model_discovery.py          # 模型发现
└── CLAUDE.md                   # 架构说明
```

---

## 3. 核心组件

### 3.1 `models.py`

#### `Model`（ObjectModel）

AI 模型记录：

| 字段 | 说明 |
|------|------|
| `name` | 模型名称 |
| `provider` | 提供商（openai、anthropic 等） |
| `type` | 类型：language / embedding / speech_to_text / text_to_speech |
| `credential` | 可选关联 Credential |

**关键方法**：

- `get_models_by_type(model_type)`：按类型查询模型。
- `get_credential_obj()`：获取关联凭证。
- `get_by_credential(credential_id)`：查询某凭证下的所有模型。

#### `DefaultModels`（RecordModel）

默认模型配置单例，记录 ID 为 `sunrise_note:default_models`：

| 字段 | 说明 |
|------|------|
| `default_chat_model` | 默认聊天模型 |
| `default_transformation_model` | 默认转换模型 |
| `large_context_model` | 大上下文模型 |
| `default_text_to_speech_model` | 默认 TTS 模型 |
| `default_speech_to_text_model` | 默认 STT 模型 |
| `default_embedding_model` | 默认嵌入模型 |
| `default_tools_model` | 默认工具模型 |

**特点**：

- `get_instance()` 每次从数据库重新读取，不缓存，确保实时更新。

#### `ModelManager`

无状态工厂，全局单例 `model_manager`：

| 方法 | 说明 |
|------|------|
| `get_model(model_id)` | 按 ID 获取模型实例；优先使用关联 Credential |
| `get_defaults()` | 获取 DefaultModels |
| `get_default_model(model_type)` | 智能查找默认模型 |
| `get_embedding_model()` | 获取嵌入模型 |
| `get_speech_to_text()` | 获取 STT 模型 |
| `get_text_to_speech()` | 获取 TTS 模型 |

**模型实例化逻辑**：

1. 加载 `Model` 记录。
2. 如果有关联 `Credential`，使用 `credential.to_esperanto_config()`。
3. 否则调用 `key_provider.provision_provider_keys(provider)` 从数据库/env 设置环境变量。
4. 调用 Esperanto `AIFactory.create_*()`。

### 3.2 `provision.py`

#### `provision_langchain_model()`

为 LangGraph 节点提供模型：

```python
async def provision_langchain_model(
    content: str,
    model_id: Optional[str] = None,
    default_type: str = "chat",
    **kwargs
)
```

**选择逻辑**：

1. 如果 `content` token 数 > 105,000：使用 `large_context_model`。
2. 否则如果指定了 `model_id`：使用指定模型。
3. 否则：使用 `default_type` 对应的默认模型。

返回 `.to_langchain()` 包装后的 LangChain 兼容模型。

### 3.3 `key_provider.py`

实现**数据库优先、环境变量回退**的密钥策略：

| 函数 | 说明 |
|------|------|
| `get_api_key(provider)` | 获取 API 密钥（DB 优先，env 回退） |
| `provision_provider_keys(provider)` | 将 DB 凭证设置到环境变量 |
| `provision_all_keys()` | 加载所有提供商密钥 |

**支持的提供商配置**：

- `PROVIDER_CONFIG`：简单 API key（OpenAI、Anthropic、Google 等）。
- `VERTEX_CONFIG`：Google Vertex AI（project、location、credentials）。
- `AZURE_CONFIG`：Azure OpenAI（endpoint、api_version、mode-specific endpoints）。
- `OPENAI_COMPATIBLE_CONFIG`：通用 OpenAI 兼容端点。

### 3.4 `connection_tester.py`

测试提供商连接：

- `test_provider_connection(provider, model_type, config_id)`：最小化 API 调用。
- `TEST_MODELS`：每个提供商对应最便宜/最小的测试模型。
- 特殊处理：Ollama、OpenAI Compatible、Azure。
- 返回 `(success, message)`。

### 3.5 `model_discovery.py`

发现提供商可用模型：

- 通过 Credential 调用提供商模型列表 API。
- 用于 UI 的「发现模型」功能。

---

## 4. 凭证与模型关系

```
Credential（多个 per provider）
    │
    │ 1:N
    ▼
Model（可关联一个 Credential）
    │
    │ N:1 引用
    ▼
DefaultModels（单例）
```

- 一个提供商可配置多个 Credential（如「个人 OpenAI」和「工作 OpenAI」）。
- 每个 Model 记录可关联一个 Credential。
- DefaultModels 引用具体的 Model ID。

---

## 5. 模型类型

| 类型 | 用途 | Esperanto 方法 |
|------|------|----------------|
| language | 聊天、转换、问答、大纲生成 | `create_language()` |
| embedding | 文本向量嵌入 | `create_embedding()` |
| speech_to_text | 语音转文字 | `create_speech_to_text()` |
| text_to_speech | 文字转语音（播客） | `create_text_to_speech()` |

---

## 6. 关键设计模式

| 模式 | 说明 |
|------|------|
| 工厂模式 | `ModelManager` 是无状态工厂，Esperanto 实际缓存实例 |
| 数据库优先 | Credential 存在数据库时优先使用，否则回退 env |
| 智能回退 | token >105k 自动升级大上下文模型 |
| 类型断言 | `get_speech_to_text()`/`get_embedding_model()` 断言返回类型 |
| 实时默认配置 | `DefaultModels.get_instance()` 不缓存 |

---

## 7. 重要注意事项

- Token 计数是估算（使用 cl100k_base），可能与实际模型计数有 5-10% 偏差。
- 大上下文阈值 105,000 是硬编码的，不可配置。
- `ModelManager` 不缓存模型实例，Esperanto 负责缓存。
- 模型未找到时抛出 `ConfigurationError`（HTTP 422）。
- `key_provider` 会修改 `os.environ`，仅在没有 Credential 关联时使用。

---

## 8. 使用示例

```python
from sunrise_note.ai.models import model_manager

# 获取默认聊天模型
chat_model = await model_manager.get_default_model("chat")

# 获取指定嵌入模型
embedding_model = await model_manager.get_model("model:openai_embedding")

# 为 LangGraph 智能选择模型
from sunrise_note.ai.provision import provision_langchain_model
model = await provision_langchain_model(
    content=long_text,
    model_id=None,
    default_type="chat",
    temperature=0.7
)
```

---

## 9. 支持的 AI 提供商

| 提供商 | LLM | Embedding | STT | TTS |
|--------|-----|-----------|-----|-----|
| OpenAI | ✅ | ✅ | ✅ | ✅ |
| Anthropic | ✅ | ❌ | ❌ | ❌ |
| Google (GenAI) | ✅ | ✅ | ✅ | ✅ |
| Groq | ✅ | ❌ | ✅ | ❌ |
| Ollama | ✅ | ✅ | ❌ | ❌ |
| Mistral | ✅ | ✅ | ✅ | ✅ |
| DeepSeek | ✅ | ❌ | ❌ | ❌ |
| xAI | ✅ | ❌ | ❌ | ✅ |
| OpenRouter | ✅ | ✅ | ❌ | ❌ |
| Voyage | ❌ | ✅ | ❌ | ❌ |
| ElevenLabs | ❌ | ❌ | ✅ | ✅ |
| Azure OpenAI | ✅ | ✅ | ✅ | ✅ |
| Vertex AI | ✅ | ✅ | ❌ | ✅ |
| OpenAI Compatible | ✅ | ✅ | ✅ | ✅ |

---

## 10. 与其他模块的关系

- **Domain**：`Model`、`DefaultModels` 继承自 Domain 基类；`Credential` 与 `Model` 关联。
- **Graphs**：所有 LangGraph 节点通过 `provision_langchain_model()` 获取模型。
- **API**：`credentials_service.py`、`models_service.py` 调用 AI 模块。
- **Commands**：嵌入命令使用 `model_manager.get_embedding_model()`。
- **Podcasts**：播客命令解析 SpeakerProfile/EpisodeProfile 中的模型引用。
- **Utils**：`token_utils.py` 用于大上下文检测。
