# 系统架构

> **说明**：本文档基于项目早期采用 SurrealDB 时编写，当前项目已迁移至 PostgreSQL + pgvector。文中涉及的 SurrealDB 具体命令与端口等内容仅作历史参考。


## 1. 总体架构

Sunrise Note 采用经典的三层架构：

```
┌─────────────────────────────────────────────────────────┐
│              Frontend (React / Next.js)                 │
│              端口：3000（开发）/ 8502（Docker）            │
├─────────────────────────────────────────────────────────┤
│ - 笔记本、来源、笔记、聊天、搜索、播客、设置 UI            │
│ - Zustand 全局状态 + TanStack Query 服务端状态           │
│ - Tailwind CSS + Shadcn/ui 组件库                        │
│ - i18n 多语言支持                                        │
└────────────────────────┬────────────────────────────────┘
                         │ HTTP REST / SSE
┌────────────────────────▼────────────────────────────────┐
│              API (FastAPI)                              │
│              端口：5055                                  │
├─────────────────────────────────────────────────────────┤
│ - RESTful 路由层（routers/）                             │
│ - 服务层（*_service.py）处理业务逻辑                      │
│ - Pydantic 请求/响应模型（models.py）                     │
│ - LangGraph 工作流编排（graphs/）                         │
│ - 异步任务队列（commands/）                               │
│ - 多模型 AI 接入（sunrise_note.ai/）                     │
└────────────────────────┬────────────────────────────────┘
                         │ SQL
┌────────────────────────▼────────────────────────────────┐
│         Database (PostgreSQL + pgvector)                            │
│         端口：5432                                       │
├─────────────────────────────────────────────────────────┤
│ - 记录：Notebook, Source, Note, ChatSession, Credential   │
│ - 图关系：reference, artifact, refers_to                 │
│ - 向量嵌入：embedding 字段支持语义搜索                     │
│ - 自动迁移：AsyncMigrationManager                        │
└─────────────────────────────────────────────────────────┘
```

---

## 2. 模块职责一览

| 模块 | 路径 | 核心职责 |
|------|------|----------|
| Frontend | `frontend/` | 用户界面、状态管理、与后端 API 通信 |
| API | `api/` | FastAPI 应用、HTTP 接口、服务编排、认证中间件 |
| Domain | `sunrise_note/domain/` | 业务实体模型与持久化逻辑 |
| Graphs | `sunrise_note/graphs/` | LangGraph 状态机工作流 |
| AI | `sunrise_note/ai/` | 多提供商 AI 模型配置、发现、测试与实例化 |
| Database | `sunrise_note/database/` | PostgreSQL + pgvector 连接、仓库操作、迁移 |
| Commands | `commands/` | 基于 pg_commands (PostgreSQL-backed command queue) 的异步任务处理器 |
| Podcasts | `sunrise_note/podcasts/` | 播客元数据模型与迁移 |
| Prompts | `prompts/` | Jinja2 提示词模板 |
| Utils | `sunrise_note/utils/` | 分块、嵌入、加密、错误分类、Token 等通用工具 |

---

## 3. 部署视图

### 3.1 Docker Compose 部署

```yaml
services:
  postgres:
    image: pgvector/pgvector:pg17
    ports: ["5432:5432"]
    volumes: ["./pg_data:/mydata"]

  sunrise_note:
    image: sunrise-cn/sunrise-note:v1-latest
    ports: ["8502:8502", "5055:5055"]
    environment:
      - SUNRISE_NOTE_ENCRYPTION_KEY=...
      - POSTGRES_URL=postgresql+asyncpg://sunrise:sunrise@postgres:5432/sunrise_note
      - POSTGRES_USER=sunrise
      - POSTGRES_PASSWORD=sunrise
    volumes: ["./notebook_data:/app/data"]
```

### 3.2 服务端口

| 服务 | 端口 | 说明 |
|------|------|------|
| 前端 UI | 8502 | Next.js 生产构建运行 |
| API | 5055 | FastAPI，提供 REST 接口与 Swagger 文档 |
| PostgreSQL + pgvector | 5432 | 图数据库与向量存储 |

---

## 4. 技术栈

### 4.1 前端

| 技术 | 版本/说明 |
|------|-----------|
| Next.js | 16（React 19） |
| TypeScript | 5.x |
| Tailwind CSS | 4.x |
| Shadcn/ui + Radix UI | 组件基础 |
| Zustand | 全局状态 |
| TanStack Query | 服务端状态与缓存 |
| i18next | 国际化 |
| axios | HTTP 客户端 |
| sonner | Toast 通知 |
| vitest | 测试 |

### 4.2 后端

| 技术 | 版本/说明 |
|------|-----------|
| Python | 3.11+ |
| FastAPI | 0.104+ |
| Pydantic v2 | 数据验证 |
| LangGraph | 工作流编排 |
| LangChain | LLM 抽象 |
| PostgreSQL + pgvector | 图数据库 |
| Esperanto | 多 AI 提供商统一接口 |
| content-core | 文件/URL 内容提取 |
| ai-prompter | Jinja2 提示词渲染 |
| podcast-creator | 播客生成 |
| pg_commands (PostgreSQL-backed command queue) | 异步任务队列 |
| loguru | 日志 |

---

## 5. 核心设计特点

### 5.1 异步优先

- 所有数据库查询、图调用、AI 调用均为 `async/await`。
- FastAPI 高效处理并发请求。
- 嵌入、播客生成等耗时操作通过任务队列异步执行。

### 5.2 多模型 AI 支持

- 通过 Esperanto 库统一接入 18+ 提供商。
- Credential 系统支持 UI 配置加密存储 API 密钥。
- ModelManager 提供模型发现、智能回退、大上下文检测。

### 5.3 图数据库关系

- Notebook 与 Source 通过 `reference` 关系关联。
- Notebook 与 Note 通过 `artifact` 关系关联。
- ChatSession 与 Notebook 通过 `refers_to` 关系关联。
- 向量搜索直接利用 PostgreSQL + pgvector 的 embedding 字段。

### 5.4 工作流驱动

- 内容摄取：`source.py`（提取 → 保存 → 可选转换 → 嵌入）
- 聊天：`chat.py` / `source_chat.py`（带消息历史与上下文）
- 问答：`ask.py`（检索 → 综合答案）
- 转换：`transformation.py`（自定义提示转换）

### 5.5 错误处理体系

- 自定义异常层次结构：`SunriseNoteError` 基类。
- 子类包括：`AuthenticationError`、`ConfigurationError`、`RateLimitError`、`ExternalServiceError`、`NetworkError` 等。
- `utils/error_classifier.py` 将 LLM 提供商原始异常映射为友好异常。
- FastAPI 全局异常处理器映射到对应 HTTP 状态码。

---

## 6. 目录结构速览

```
sunrise-note-1.10.0/
├── api/                       # FastAPI 后端
│   ├── main.py                # 应用入口
│   ├── routers/               # HTTP 路由
│   ├── *_service.py           # 业务服务
│   └── models.py              # Pydantic 模型
├── frontend/                  # Next.js 前端
│   ├── src/app/               # 页面路由
│   ├── src/components/        # UI 组件
│   ├── src/lib/api/           # API 客户端
│   ├── src/lib/hooks/         # 数据钩子
│   ├── src/lib/stores/        # 状态管理
│   └── src/lib/locales/       # 翻译文件
├── sunrise_note/             # Python 核心包
│   ├── ai/                    # AI 模型管理
│   ├── database/              # PostgreSQL + pgvector 与迁移
│   ├── domain/                # 业务模型
│   ├── graphs/                # LangGraph 工作流
│   ├── podcasts/              # 播客模型
│   ├── utils/                 # 通用工具
│   └── config.py              # 配置项
├── commands/                  # 异步任务命令
├── prompts/                   # 提示词模板
├── tests/                     # 测试用例
├── docker-compose.yml         # 容器编排
└── pyproject.toml             # Python 项目配置
```

---

## 7. 关键入口与启动顺序

1. **PostgreSQL + pgvector 必须先启动**：API 启动时尝试连接数据库。
2. **API 启动后自动运行迁移**：`AsyncMigrationManager.run_migration_up()`。
3. **API 启动后迁移播客配置**：`migrate_podcast_profiles()` 将旧字符串配置转为 Model 注册表引用。
4. **前端依赖 API**：首次请求时会通过 `/api/config` 获取运行时配置（API 基地址）。
5. **用户访问前端**：默认重定向到 `/notebooks`。

---

## 8. 安全与生产注意

- 当前认证为简单密码中间件（`PasswordAuthMiddleware`），生产环境应替换为 OAuth/JWT。
- `SUNRISE_NOTE_ENCRYPTION_KEY` 用于加密 Credential 中的 API 密钥。
- 默认 CORS 允许所有来源，生产需通过 `CORS_ORIGINS` 限制。
- 无内置请求限流，需通过反向代理实现。
