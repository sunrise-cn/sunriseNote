# Sunrise Note - 根目录 CLAUDE.md（中文版）

本文件为在 Sunrise Note 项目上工作的贡献者提供架构层面的指导。

## 项目概述

**Sunrise Note** 是一个开源、注重隐私的 Google Notebook LM 替代品。它是一款 AI 驱动的研究助手，支持用户上传多模态内容（PDF、音频、视频、网页）、生成智能笔记、进行语义搜索、与 AI 模型对话，并制作专业播客——同时完全掌控数据并自由选择 AI 提供商。

**核心价值观**：隐私优先、多提供商 AI 支持、完全可自托管、开源透明。

---

## 三层架构

```
┌─────────────────────────────────────────────────────────┐
│              前端（React/Next.js）                        │
│              frontend/ @ 端口 3000                       │
├─────────────────────────────────────────────────────────┤
│ - 笔记本、来源、笔记、聊天、播客、搜索 UI                │
│ - Zustand 状态管理，TanStack Query（React Query）        │
│ - Shadcn/ui 组件库 + Tailwind CSS                      │
└────────────────────────┬────────────────────────────────┘
                         │ HTTP REST
┌────────────────────────▼────────────────────────────────┐
│              API（FastAPI）                              │
│              api/ @ 端口 5055                            │
├─────────────────────────────────────────────────────────┤
│ - 笔记本、来源、笔记、聊天的 REST 端点                   │
│ - LangGraph 工作流编排                                   │
│ - 异步操作任务队列（播客）                               │
│ - 通过 Esperanto 实现多提供商 AI 供给                    │
└────────────────────────┬────────────────────────────────┘
                         │ SQL（asyncpg + SQLAlchemy）
┌────────────────────────▼────────────────────────────────┐
│         数据库（PostgreSQL + pgvector）                  │
│         关系型 + 向量数据库 @ 端口 5432                   │
├─────────────────────────────────────────────────────────┤
│ - 表：notebook、source、note、chat_session、credential    │
│ - 关联表：reference、artifact、refers_to                 │
│ - 通过 pgvector 存储向量嵌入，用于语义搜索                │
└─────────────────────────────────────────────────────────┘
```

---

## 有用资源

用户文档位于 @docs/

## 技术栈

### 前端（`frontend/`）
- **框架**：Next.js 16（React 19）
- **语言**：TypeScript
- **状态管理**：Zustand
- **数据获取**：TanStack Query（React Query）
- **样式**：Tailwind CSS + Shadcn/ui
- **构建工具**：Webpack（通过 Next.js）
- **国际化兼容**：所有前端改动必须同时考虑翻译 key

### API 后端（`api/` + `sunrise_note/`）
- **框架**：FastAPI 0.104+
- **语言**：Python 3.11+
- **工作流**：LangGraph 状态机
- **数据库**：PostgreSQL + pgvector，通过 asyncpg/SQLAlchemy 2.0 访问
- **AI 提供商**：Esperanto 库（8+ 提供商：OpenAI、Anthropic、Google、Groq、Ollama、Mistral、DeepSeek、xAI）
- **任务队列**：PostgreSQL 支持的命令队列（sunrise_note.database.pg_commands）
- **日志**：Loguru
- **校验**：Pydantic v2
- **测试**：Pytest

### 数据库
- **PostgreSQL + pgvector**：关系型数据库，配合 pgvector 扩展存储嵌入并执行向量搜索
- **Schema 迁移**：API 启动时自动应用 Alembic 迁移

### 附加服务
- **内容处理**：content-core 库（文件/URL 提取）
- **提示词**：AI-Prompter，使用 Jinja2 模板
- **播客生成**：podcast-creator 库
- **嵌入**：通过 Esperanto 实现多提供商嵌入

---

## 架构亮点

### 1. 异步优先设计
- 所有数据库查询、图调用和 API 调用都是异步（await）
- PostgreSQL 异步驱动（asyncpg），配合 SQLAlchemy 2.0 连接池
- FastAPI 高效处理并发请求

### 2. LangGraph 工作流
- **source.py**：内容摄取（提取 → 嵌入 → 保存）
- **chat.py**：带消息历史的对话代理
- **ask.py**：搜索 + 综合（检索相关来源 → LLM）
- **transformation.py**：对来源的自定义转换
- 全部使用 `provision_langchain_model()` 进行智能模型选择

### 3. 多提供商 AI
- **Esperanto 库**：8+ AI 提供商的统一接口
- **凭证系统**：每个提供商独立的加密凭证记录；模型链接到凭证以实现直接配置
- **ModelManager**：工厂模式 + 回退逻辑；优先使用凭证配置，环境变量作为后备
- **智能选择**：检测大上下文，优先使用长上下文模型
- **覆盖支持**：按请求配置模型

### 4. 数据库 Schema
- **自动迁移**：API 启动时运行 Alembic 迁移
- **PostgreSQL 关系模型**：使用关联表处理多对多关系
- **向量搜索**：通过 pgvector HNSW 索引实现跨所有内容的语义搜索
- **事务**：Repo 函数处理 ACID 操作

### 5. 认证
- **当前**：简单密码中间件（不安全，仅开发用）
- **生产环境**：替换为 OAuth/JWT（参见 CONFIGURATION.md）

---

## 重要注意事项与陷阱

### API 启动
- **迁移自动运行**；检查日志中的错误
- **必须先启动 API 再启动 UI**：UI 依赖 API 获取所有数据
- **PostgreSQL 必须正在运行**：没有数据库连接 API 会失败

### 前后端通信
- **基础 API URL**：在 `.env.local` 中配置（默认：http://localhost:5055）
- **CORS**：在 `api/main.py` 中配置（开发环境允许所有来源）
- **限流**：未内置；在生产环境的代理层添加

### LangGraph 工作流
- **阻塞操作**：聊天/播客工作流可能运行数分钟；无超时
- **状态持久化**：使用 `/data/sqlite-db/` 中的 SQLite checkpoint 存储
- **模型回退**：如果主模型失败，回退到更便宜/更小的模型

### 播客生成
- **异步任务队列**：`podcast_service.py` 提交任务但不等待
- **跟踪状态**：使用 `/commands/{command_id}` 端点轮询状态
- **TTS 失败**：如果语音合成失败，回退到静音音频

### 内容处理
- **文件提取**：使用 content-core 库；支持 50+ 文件类型
- **URL 处理**：从网页提取文本 + 元数据
- **大文件**：内容处理是同步的；可能会短暂阻塞 API

---

## 组件参考

详细指导请查看专门的 CLAUDE.md 文件：

- **[frontend/CLAUDE.md](frontend/CLAUDE.md)**：React/Next.js 架构、状态管理、API 集成
- **[api/CLAUDE.md](api/CLAUDE.md)**：FastAPI 结构、服务模式、端点开发
- **[sunrise_note/CLAUDE.md](sunrise_note/CLAUDE.md)**：后端核心、领域模型、LangGraph 工作流、AI 供给
- **[sunrise_note/domain/CLAUDE.md](sunrise_note/domain/CLAUDE.md)**：数据模型、仓库模式、搜索函数
- **[sunrise_note/ai/CLAUDE.md](sunrise_note/ai/CLAUDE.md)**：ModelManager、AI 提供商集成、Esperanto 使用
- **[sunrise_note/graphs/CLAUDE.md](sunrise_note/graphs/CLAUDE.md)**：LangGraph 工作流设计、状态机
- **[sunrise_note/database/CLAUDE.md](sunrise_note/database/CLAUDE.md)**：PostgreSQL 操作、迁移、异步模式

---

## 文档地图

- **[README.md](README.md)**：项目概述、功能、快速开始
- **[docs/index.md](docs/index.md)**：完整的用户与部署文档
- **[CONFIGURATION.md](CONFIGURATION.md)**：环境变量、模型配置
- **[CONTRIBUTING.md](CONTRIBUTING.md)**：贡献指南
- **[MAINTAINER_GUIDE.md](MAINTAINER_GUIDE.md)**：发布与维护流程

---

## 测试策略

- **单元测试**：`tests/test_domain.py`、`test_models_api.py`
- **图测试**：`tests/test_graphs.py`（工作流集成）
- **工具测试**：`tests/test_utils.py`、`tests/test_chunking.py`、`tests/test_embedding.py`
- **运行全部**：`uv run pytest tests/`
- **覆盖率**：使用 `pytest --cov` 检查

---

## 常见任务

### 新增 API 端点
1. 在 `api/routers/feature.py` 创建路由
2. 在 `api/feature_service.py` 创建服务
3. 在 `api/models.py` 定义 schema
4. 在 `api/main.py` 注册路由
5. 通过 http://localhost:5055/docs 测试

### 新增 LangGraph 工作流
1. 创建 `sunrise_note/graphs/workflow_name.py`
2. 定义 StateDict 和节点函数
3. 使用 `.add_node()` / `.add_edge()` 构建图
4. 在 service 中调用：`graph.ainvoke({"input": ...}, config={"..."})`
5. 在 `tests/` 中用样本数据测试

### 新增数据库迁移
1. 使用 Alembic 生成迁移：`uv run alembic revision --autogenerate -m "description"`
2. 在 `sunrise_note/database/migrations_pg/versions/` 中检查生成的 SQLAlchemy 迁移
3. 必要时手动调整迁移脚本
4. Alembic 迁移在 API 启动时自动运行

### 部署到生产
1. 查看 [CONFIGURATION.md](CONFIGURATION.md) 中的安全设置
2. 使用 `make docker-release` 构建多平台镜像
3. 推送到 Docker Hub / GitHub Container Registry
4. 部署 `docker compose --profile multi up`
5. 通过 API 日志验证迁移

---

## 支持与社区

- **文档**：https://sunrise-note.ai
- **Discord**：https://discord.gg/37XJPXfz2w
- **Issues**：https://github.com/sunrise-cn/sunriseNote/issues
- **许可证**：MIT（见 LICENSE）
