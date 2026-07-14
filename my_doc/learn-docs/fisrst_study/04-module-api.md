# API 模块

> **说明**：本文档基于项目早期采用 SurrealDB 时编写，当前项目已迁移至 PostgreSQL + pgvector。文中涉及的 SurrealDB 具体命令与端口等内容仅作历史参考。


## 1. 模块定位

API 模块是基于 **FastAPI** 的 REST 后端，位于 `api/` 目录。它是 Frontend 与后端核心业务之间的唯一接口，负责：

- 暴露 HTTP REST 端点。
- 处理认证与 CORS。
- 编排业务服务。
- 定义请求/响应数据模型。
- 全局异常处理。

---

## 2. 三层架构

```
Routes（routers/*.py）
    │
    ▼
Services（*_service.py）
    │
    ▼
Domain / Graphs / Database / AI
```

| 层 | 职责 | 示例文件 |
|----|------|----------|
| Routes | HTTP 入口，参数解析，调用 Service | `api/routers/sources.py` |
| Services | 业务逻辑编排 | `api/sources_service.py` |
| Models | Pydantic 请求/响应模式 | `api/models.py` |

---

## 3. 目录结构

```
api/
├── main.py                     # FastAPI 入口、生命周期、中间件、路由注册
├── models.py                   # Pydantic schemas
├── auth.py                     # 密码认证中间件
├── client.py                   # 可能的外部客户端
├── *_service.py                # 业务服务
│   ├── chat_service.py
│   ├── sources_service.py
│   ├── notes_service.py
│   ├── podcast_service.py
│   ├── models_service.py
│   ├── credentials_service.py
│   ├── episode_profiles_service.py
│   ├── insights_service.py
│   ├── notebook_service.py
│   ├── search_service.py
│   ├── settings_service.py
│   ├── context_service.py
│   ├── embedding_service.py
│   ├── command_service.py
│   └── transformations_service.py
└── routers/                    # HTTP 路由
    ├── auth.py
    ├── chat.py
    ├── commands.py
    ├── config.py
    ├── context.py
    ├── credentials.py
    ├── embedding.py
    ├── embedding_rebuild.py
    ├── episode_profiles.py
    ├── insights.py
    ├── languages.py
    ├── models.py
    ├── notebooks.py
    ├── notes.py
    ├── podcasts.py
    ├── search.py
    ├── settings.py
    ├── source_chat.py
    ├── sources.py
    ├── speaker_profiles.py
    └── transformations.py
```

---

## 4. 核心文件详解

### 4.1 `main.py`

FastAPI 应用入口，关键职责：

1. **加载环境变量**：`dotenv.load_dotenv()`。
2. **生命周期事件**：
   - 检查 `SUNRISE_NOTE_ENCRYPTION_KEY`。
   - 运行数据库迁移 `AsyncMigrationManager.run_migration_up()`。
   - 迁移播客配置 `migrate_podcast_profiles()`。
3. **中间件**：
   - `PasswordAuthMiddleware`：密码认证（排除 `/docs`、`/health`、`/api/auth/status`、`/api/config` 等）。
   - `CORSMiddleware`：CORS 跨域配置。
4. **全局异常处理器**：将自定义异常映射为 HTTP 状态码。
5. **路由注册**：`app.include_router(...)`。

### 4.2 `auth.py`

- `PasswordAuthMiddleware`：基于 `Authorization: Bearer {password}` 的简单密码验证。
- 默认密码：`sunrise-note-change-me`。
- 生产环境应通过 `SUNRISE_NOTE_PASSWORD` 设置强密码。
- 支持 Docker secrets：`SUNRISE_NOTE_PASSWORD_FILE`。

### 4.3 `models.py`

- Pydantic v2 请求/响应模型。
- 包含：`ChatRequest`、`CreateNoteRequest`、`PodcastGenerationRequest`、`SourceCreateRequest`、`CredentialCreate` 等。
- 自定义校验器处理枚举字段、文件路径、模型引用等。

---

## 5. 路由清单

| 路由文件 | 端点前缀 | 核心端点 |
|----------|----------|----------|
| `auth.py` | `/api/auth` | POST `/password` 登录 |
| `config.py` | `/api/config` | GET `/config` 运行时配置 |
| `notebooks.py` | `/api/notebooks` | CRUD 笔记本 |
| `sources.py` | `/api/sources` | CRUD 来源、上传 |
| `notes.py` | `/api/notes` | CRUD 笔记 |
| `chat.py` | `/api/chat` | POST `/chat` 聊天 |
| `source_chat.py` | `/api/source/{id}/chat` | 来源聚焦聊天 |
| `search.py` | `/api/search` | 语义搜索 |
| `podcasts.py` | `/api/podcasts` | 播客生成、重试 |
| `episode_profiles.py` | `/api/episode-profiles` | 播客剧集配置 |
| `speaker_profiles.py` | `/api/speaker-profiles` | 播客说话人配置 |
| `models.py` | `/api/models` | AI 模型管理 |
| `credentials.py` | `/api/credentials` | 凭证管理 |
| `transformations.py` | `/api/transformations` | 内容转换 |
| `insights.py` | `/api/sources/{id}/insights` | 来源洞察 |
| `embedding.py` | `/api/embeddings` | 嵌入相关 |
| `embedding_rebuild.py` | `/api/embeddings/rebuild` | 重建嵌入 |
| `commands.py` | `/api/commands/{id}` | 查询命令状态 |
| `settings.py` | `/api/settings` | 系统设置 |
| `context.py` | `/api/context` | 上下文构建 |
| `languages.py` | `/api/languages` | 播客语言列表 |

---

## 6. 服务清单

| 服务文件 | 职责 |
|----------|------|
| `chat_service.py` | 调用 `chat.py` 图，处理消息历史 |
| `sources_service.py` | 内容摄取、向量化、元数据 |
| `notes_service.py` | 笔记创建，关联来源/洞察 |
| `podcast_service.py` | 编排大纲 + 对白生成 |
| `models_service.py` | 模型配置覆盖 |
| `credentials_service.py` | 凭证 CRUD、测试、发现、迁移 |
| `episode_profiles_service.py` | 播客剧集配置 CRUD |
| `insights_service.py` | 生成/获取来源洞察 |
| `notebook_service.py` | 笔记本业务逻辑 |
| `search_service.py` | 搜索服务 |
| `transformations_service.py` | 应用转换 |
| `settings_service.py` | 内容设置、默认提示词 |
| `context_service.py` | 上下文组装 |
| `embedding_service.py` | 嵌入服务 |
| `command_service.py` | 命令状态查询 |

---

## 7. 全局异常处理

`main.py` 中注册的异常处理器：

| 异常类 | HTTP 状态码 | 场景 |
|--------|-------------|------|
| `NotFoundError` | 404 | 资源不存在 |
| `InvalidInputError` | 400 | 请求数据无效 |
| `AuthenticationError` | 401 | 认证失败 |
| `RateLimitError` | 429 | 提供商限流 |
| `ConfigurationError` | 422 | 模型名错误或配置缺失 |
| `NetworkError` | 502 | 无法连接 AI 提供商 |
| `ExternalServiceError` | 502 | 提供商返回错误 |
| `SunriseNoteError` | 500 | 其他应用错误 |

所有错误响应都包含 CORS 头，避免跨域时前端无法读取错误信息。

---

## 8. 认证流程

```
Frontend 登录
    │
    ▼
POST /api/auth/password
    │
    ▼
PasswordAuthMiddleware 验证 SUNRISE_NOTE_PASSWORD
    │
    ▼
返回成功响应
    │
    ▼
Frontend 将 token 存入 localStorage
    │
    ▼
后续请求自动携带 Authorization: Bearer {token}
```

---

## 9. 启动流程

```
uvicorn api.main:app
    │
    ▼
load_dotenv()
    │
    ▼
 lifespan startup
    │
    ├─ 检查 SUNRISE_NOTE_ENCRYPTION_KEY
    ├─ 运行数据库迁移
    └─ 迁移播客配置
    │
    ▼
注册路由
    │
    ▼
监听 5055 端口
```

---

## 10. 关键设计模式

| 模式 | 说明 |
|------|------|
| 服务直接注入 | Router 直接 import Service，无 DI 框架 |
| 全异步 | 所有 DB、图、AI 调用均为 async/await |
| 配置覆盖 | 通过 `RunnableConfig` 向 LangGraph 传递模型覆盖 |
| 响应规范化 | 标准 data + metadata 结构 |
| 无状态服务 | 服务不缓存结果，每次请求重新查询 |

---

## 11. 生产注意事项

- `PasswordAuthMiddleware` 为简单密码验证，生产应替换为 OAuth/JWT。
- 默认 CORS 允许所有来源，生产应设置 `CORS_ORIGINS`。
- 无内置限流，需在反向代理层实现。
- Swagger UI (`/docs`) 默认公开，生产应限制访问。
- 服务不做按笔记本的权限校验，完全依赖认证层。

---

## 12. 与其他模块的关系

- **Frontend**：API 的唯一消费者。
- **Domain**：Service 调用 `Notebook`、`Source`、`Note` 等模型。
- **Graphs**：聊天、搜索、内容处理通过 LangGraph 工作流实现。
- **AI**：通过 `ModelManager` 和 `provision_langchain_model()` 获取模型实例。
- **Database**：通过 `repository.py` 的 `repo_*` 函数操作 PostgreSQL + pgvector。
- **Commands**：异步任务通过 `pg_commands` 提交。
- **Podcasts**：播客生成通过 `podcast_service.py` 协调。
