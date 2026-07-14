# Sunrise Note 1.10.0 学习指引

> **说明**：本文档基于项目早期采用 SurrealDB 时编写，当前项目已迁移至 PostgreSQL + pgvector。文中涉及的 SurrealDB 具体命令与端口等内容仅作历史参考。


本目录包含对 **Sunrise Note 1.10.0** 项目的系统性学习笔记，覆盖系统架构、数据流动以及各核心模块的详细内容。

## 项目简介

Sunrise Note 是一个开源、隐私优先的 AI 研究助手，可作为 Google Notebook LM 的替代方案。它支持：

- 多模态内容上传（PDF、视频、音频、网页、Office 文档等）
- 多模型 AI 支持（OpenAI、Anthropic、Google、Ollama、Groq 等 18+ 提供商）
- 智能笔记生成与上下文聊天
- 全文检索与向量语义搜索
- 多说话人播客生成
- 自定义内容转换（Transformation）

技术栈：Python + FastAPI + LangGraph + PostgreSQL + pgvector（后端），Next.js + React + TypeScript + Tailwind（前端）。

---

## 学习文档导航

| 序号 | 文档 | 说明 |
|------|------|------|
| 1 | [系统架构](01-system-architecture.md) | 三层架构、核心组件、部署视图与技术栈总览 |
| 2 | [数据流动](02-data-flow.md) | 用户操作到数据库持久化的完整数据链路 |
| 3 | [Frontend 模块](03-module-frontend.md) | Next.js 前端：页面、组件、状态、API 通信 |
| 4 | [API 模块](04-module-api.md) | FastAPI 后端：路由、服务、模型、认证、错误处理 |
| 5 | [Domain 模块](05-module-domain.md) | 核心业务模型：Notebook、Source、Note、Credential |
| 6 | [Graphs 模块](06-module-graphs.md) | LangGraph 工作流：内容处理、聊天、问答、转换 |
| 7 | [AI 模块](07-module-ai.md) | 多模型管理：ModelManager、凭证、模型发现与测试 |
| 8 | [Database 模块](08-module-database.md) | PostgreSQL + pgvector 仓库层、迁移管理、异步连接 |
| 9 | [Commands 模块](09-module-commands.md) | 异步任务队列：嵌入、内容处理、播客生成 |
| 10 | [Podcasts 模块](10-module-podcasts.md) | 播客生成：SpeakerProfile、EpisodeProfile、任务状态 |
| 11 | [Prompts 模块](11-module-prompts.md) | Jinja2 提示词模板与多阶段提示链 |
| 12 | [Utils 模块](12-module-utils.md) | 通用工具：分块、嵌入、加密、错误分类、Token 计算 |

---

## 推荐学习路径

1. **先读架构**：从 [01-system-architecture.md](01-system-architecture.md) 建立整体认知。
2. **再看数据流**：通过 [02-data-flow.md](02-data-flow.md) 理解一次用户操作如何贯穿前后端与数据库。
3. **逐模块深入**：按 Frontend → API → Domain → Graphs → AI → Database → Commands → Podcasts → Prompts → Utils 的顺序阅读。
4. **结合源码**：文档中标注了关键文件路径，建议对照源码阅读。

---

## 关键入口文件

| 入口 | 路径 | 作用 |
|------|------|------|
| 前端入口 | `frontend/src/app/layout.tsx` | 根布局、Providers 挂载 |
| 前端首页 | `frontend/src/app/page.tsx` | 重定向到 `/notebooks` |
| API 入口 | `api/main.py` | FastAPI 应用、生命周期、路由注册 |
| 核心包 | `sunrise_note/__init__.py` | 后端核心模块 |
| 配置与依赖 | `pyproject.toml` | Python 依赖、构建配置 |
| Docker 部署 | `docker-compose.yml` | PostgreSQL + pgvector + Sunrise Note 服务编排 |

---

## 版本信息

- **项目版本**：1.10.0
- **Python 版本**：>=3.11,<3.13
- **FastAPI 版本**：>=0.104.0
- **Next.js 版本**：^16.2.6
- **PostgreSQL + pgvector 镜像**：pgvector/pgvector:pg17

---

> 提示：本文档基于项目源码与 `CLAUDE.md` 系列架构说明整理而成，重点在于帮助快速建立对 Sunrise Note 整体结构与各模块职责的系统理解。
