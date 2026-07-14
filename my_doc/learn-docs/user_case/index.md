# Sunrise Note 核心功能串讲导航

> **说明**：本文档基于项目早期采用 SurrealDB 时编写，当前项目已迁移至 PostgreSQL + pgvector。文中涉及的 SurrealDB 具体命令与端口等内容仅作历史参考。


本目录按「用户功能（Use Case）」组织学习文档。每个文档会用一条完整的用户操作流程，把涉及的前端、后端、数据库、AI 技术逐个拆开讲解。

阅读方式：**建议按顺序阅读**，因为后面的用例会复用前面已经讲过的基础概念。

---

## 推荐学习路径

```
1. Notebook CRUD（基础容器）
        ↓
2. Source 上传与管理（向 Notebook 添加内容）
        ↓
3. Note 创建与管理（记录想法或保存 AI 输出）
        ↓
4. Notebook Chat（基于 Notebook 多轮对话）
        ↓
5. Source Chat（基于单个 Source 问答）
        ↓
6. Ask 知识库问答（向整个知识库提问）
        ↓
7. Search 全文/向量搜索
        ↓
8. Podcast 生成（基于 Notebook 生成播客）
        ↓
9. AI Provider / Credential / Model 配置
        ↓
10. Transformation 自定义 AI 转换
```

---

## 各用例简介

| 序号 | 文档 | 功能 | 一句话描述 | 关键技术 |
|------|------|------|-----------|---------|
| 1 | [01-notebook-crud.md](01-notebook-crud.md) | Notebook CRUD | 创建、查看、归档、删除笔记本 | Next.js, FastAPI, Pydantic, PostgreSQL + pgvector |
| 2 | [02-source-upload.md](02-source-upload.md) | Source 上传与管理 | 上传文件/URL/文本，提取内容并生成可检索来源 | content-core, pg_commands (PostgreSQL-backed command queue), embedding, chunking |
| 3 | [03-note-management.md](03-note-management.md) | Note 创建与管理 | 创建人工笔记或保存 AI 输出 | react-hook-form, LangGraph(prompt), embed_note |
| 4 | [04-notebook-chat.md](04-notebook-chat.md) | Notebook Chat | 基于 Notebook 的 Source/Note 上下文与 AI 多轮对话 | LangGraph(chat), SqliteSaver, context builder |
| 5 | [05-source-chat.md](05-source-chat.md) | Source Chat | 针对单个 Source 的内容进行聚焦式问答 | SSE 流式, LangGraph(source_chat), ContextBuilder |
| 6 | [06-ask-question.md](06-ask-question.md) | Ask 知识库问答 | 向整个知识库提问，AI 自动检索并综合回答 | LangGraph(ask), 向量搜索, 多阶段 LLM |
| 7 | [07-search.md](07-search.md) | Search 搜索 | 全文/向量搜索 Sources 和 Notes | BM25, vector search, fn::text_search |
| 8 | [08-podcast-generation.md](08-podcast-generation.md) | Podcast 生成 | 基于 Notebook 内容生成播客脚本和音频 | podcast-creator, TTS, 异步任务队列 |
| 9 | [09-ai-configuration.md](09-ai-configuration.md) | AI 配置 | 配置多供应商 API Key、注册模型、测试连通性 | Credential, ModelManager, Esperanto, 加密 |
| 10 | [10-transformation.md](10-transformation.md) | Transformation | 创建自定义 Prompt 模板，对内容执行 AI 转换 | Jinja2, ai-prompter, LangGraph(transformation) |

---

## 阅读建议

### 如果你是纯新手

1. 先读 `01-notebook-crud.md`，它会帮你建立「前端 → 后端 → 数据库」的整体认知。
2. 读的时候不要纠结每一行代码，先理解「数据是怎么流动的」。
3. 遇到不懂的技术名词，文档里会有「它是什么 / 解决什么问题 / 在本项目中负责什么」三段式解释。

### 如果你有一定基础

1. 可以直接跳到感兴趣的用例。
2. 每个文档的「完整串讲」章节都给出了具体文件路径和行号，可以直接对照源码阅读。
3. 重点关注那些涉及 AI/异步/图数据库的用例，比如 Source 上传、Chat、Ask、Podcast。

### 如何对照源码

每个用例文档都会给出关键文件路径。建议你打开项目，同时打开文档和源码：

```bash
# 用 VS Code 打开项目
code /Users/joshua/Documents/项目/sunriseNote
```

然后在文档里点击文件路径，或者用 VS Code 的全局搜索（`Cmd+Shift+F`）找到对应代码。

---

## 前置知识

在阅读具体用例之前，建议先了解以下概念：

- **浏览器 / 服务器 / 数据库** 三者的关系
- **HTTP 请求**：GET / POST / PUT / DELETE
- **API**：前后端通信的接口约定
- **JSON**：前后端交换数据的格式
- **异步任务**：为什么有些操作不能立即完成
- **向量 / Embedding**：AI 如何理解文本语义

如果你对这些概念不熟悉，`01-notebook-crud.md` 的第 0 章「前置概念」会帮你补齐。

---

## 技术栈总览

| 层级 | 主要技术 | 作用 |
|------|---------|------|
| 前端 | Next.js 16, React 19, TypeScript | 页面、组件、路由 |
| 前端状态 | TanStack Query, Zustand | 数据获取、缓存、全局状态 |
| 前端 UI | Tailwind CSS, Shadcn/ui, Radix UI | 样式和组件 |
| 前端表单 | react-hook-form + zod | 表单校验 |
| 前端请求 | axios | HTTP 通信 |
| 后端 | FastAPI, Pydantic v2 | REST API、数据校验 |
| 工作流 | LangGraph, LangChain | AI 流程编排 |
| AI 接入 | Esperanto | 多供应商 AI 统一接入 |
| 数据库 | PostgreSQL + pgvector | 文档 + 图数据库 |
| 异步队列 | pg_commands (PostgreSQL-backed command queue) | 异步任务处理 |
| 内容处理 | content-core | PDF/URL/音视频文本提取 |
| 播客 | podcast-creator | 播客脚本和音频生成 |
| 提示词 | ai-prompter (Jinja2) | 提示词模板渲染 |

---

> **提示**：本系列文档基于 Sunrise Note 1.10.0 源码整理。如果项目后续版本有变化，部分文件路径和代码可能略有不同，但整体架构和数据流保持一致。
