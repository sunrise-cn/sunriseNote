# docs/ 目录文件说明

> 目的：帮助二开者快速了解 `docs/` 下每个文件/目录的作用。
> 生成时间：2026-07-01
> 当前分支：`explore/project-run`

---

## 目录总览

```
docs/
├── 0-START-HERE/        # 新用户入门：快速开始、路径选择
├── 1-INSTALLATION/      # 安装指南：Docker、源码、Windows、单容器
├── 2-CORE-CONCEPTS/     # 核心概念：笔记本/来源/笔记、RAG、Chat vs 转换、播客
├── 3-USER-GUIDE/        # 用户指南：界面、添加来源、聊天、搜索、转换、笔记
├── 4-AI-PROVIDERS/      # AI 提供商介绍与选择
├── 5-CONFIGURATION/     # 配置指南：安全、反向代理、MCP、本地 TTS/STT 等
├── 6-TROUBLESHOOTING/   # 故障排除：常见问题、连接问题、AI 聊天问题、FAQ
├── 7-DEVELOPMENT/       # 开发文档：架构、API、贡献、测试、维护
├── assets/              # 文档中使用的图片和静态资源
├── index.md             # 文档首页/导航
└── SECURITY_REVIEW.md   # 安全审查文档
```

---

## 0-START-HERE/ - 新用户从这里开始

| 文件 | 作用 | 中文版本 |
|---|---|---|
| `index.md` | 入口页面：介绍 Sunrise Note、选择路径（OpenAI/云端/本地）、前置要求 | `index.zh.md` |
| `quick-start-cloud.md` | 使用云端 AI 提供商（Anthropic、Google、OpenRouter 等）的 5 分钟快速开始 | - |
| `quick-start-external-ollama.md` | 使用已安装的外部 Ollama 实例的快速开始 | - |
| `quick-start-local.md` | 使用 Ollama 完全本地运行的 5 分钟快速开始 | `quick-start-local.zh.md` |
| `quick-start-openai.md` | 使用 OpenAI 的最快快速开始 | - |

---

## 1-INSTALLATION/ - 安装指南

| 文件 | 作用 | 中文版本 |
|---|---|---|
| `index.md` | 安装方式总览：Docker Compose、单容器、源码、Windows 原生；系统要求 | `index.zh.md` |
| `docker-compose.md` | Docker Compose 多容器安装详细步骤 | - |
| `from-source.md` | 从源码安装：克隆、uv、PostgreSQL + pgvector、前后端启动 | `from-source.zh.md` |
| `single-container.md` | 单容器安装（已弃用，v2 将移除） | - |
| `windows-native.md` | Windows 原生安装（无 Docker/WSL） | - |

---

## 2-CORE-CONCEPTS/ - 核心概念

| 文件 | 作用 | 中文版本 |
|---|---|---|
| `index.md` | 核心概念总览：五个心智模型导航 | `index.zh.md` |
| `ai-context-rag.md` | 解释 AI 上下文、Chat（完整上下文）vs Ask（RAG 检索） | - |
| `chat-vs-transformations.md` | Chat 与 Transformations 的区别和使用场景 | - |
| `notebooks-sources-notes.md` | 笔记本、来源、笔记三层容器模型详细解释 | `notebooks-sources-notes.zh.md` |
| `podcasts-explained.md` | 播客功能架构、多说话人、TTS、失败重试 | `podcasts-explained.zh.md` |

---

## 3-USER-GUIDE/ - 用户指南

| 文件 | 作用 | 中文版本 |
|---|---|---|
| `index.md` | 用户指南首页：八大功能导航、15 分钟上手清单 | `index.zh.md` |
| `adding-sources.md` | 如何添加 PDF、URL、音频、视频、文本等来源 | `adding-sources.zh.md` |
| `api-configuration.md` | 在 Settings UI 中配置 AI 提供商 API 密钥 | - |
| `chat-effectively.md` | 如何有效使用 Chat：上下文管理、提问技巧、追问 | `chat-effectively.zh.md` |
| `citations.md` | 引用系统：验证 AI 声明、点击引用 | - |
| `creating-notebooks.md` | 如何创建和管理笔记本（原项目无此文件，为中文 README 引用新建） | `creating-notebooks.zh.md` |
| `creating-podcasts.md` | 创建播客的步骤：选择说话人、TTS、生成下载 | - |
| `interface-overview.md` | 界面布局说明：三栏设计、导航、上下文指示器 | `interface-overview.zh.md` |
| `search.md` | 搜索功能：文本搜索、向量搜索、Ask 自动综合 | `search.zh.md` |
| `transformations.md` | 转换功能：批量处理来源、内置模板、自定义模板 | `transformations.zh.md` |
| `working-with-notes.md` | 笔记功能：手动/AI 笔记、标签、导出、组织 | `working-with-notes.zh.md` |

---

## 4-AI-PROVIDERS/ - AI 提供商

| 文件 | 作用 | 中文版本 |
|---|---|---|
| `index.md` | AI 提供商比较与选择：OpenAI、Anthropic、Google、Groq、Ollama 等 | `index.zh.md` |

---

## 5-CONFIGURATION/ - 配置指南

| 文件 | 作用 | 中文版本 |
|---|---|---|
| `index.md` | 配置总览 | - |
| `advanced.md` | 高级配置与性能调优 | - |
| `ai-providers.md` | 各 AI 提供商详细配置步骤 | - |
| `database.md` | 数据库配置：PostgreSQL + pgvector 调优 | - |
| `environment-reference.md` | 完整环境变量参考 | - |
| `local-stt.md` | 本地语音转文字配置 | - |
| `local-tts.md` | 本地文字转语音配置 | - |
| `mcp-integration.md` | Model Context Protocol 集成：Claude Desktop、VS Code | `mcp-integration.zh.md` |
| `ollama.md` | Ollama 本地模型配置 | - |
| `openai-compatible.md` | OpenAI 兼容端点配置（LM Studio 等） | - |
| `reverse-proxy.md` | Nginx/Caddy/Traefik 反向代理配置 | - |
| `security.md` | 安全配置：密码、加密密钥、生产加固、API 认证 | `security.zh.md` |

---

## 6-TROUBLESHOOTING/ - 故障排除

| 文件 | 作用 | 中文版本 |
|---|---|---|
| `index.md` | 故障排除总览 | - |
| `ai-chat-issues.md` | AI 和聊天相关问题 | - |
| `connection-issues.md` | 连接问题：前端连不上 API、数据库连接等 | - |
| `faq.md` | 常见问题 FAQ | - |
| `quick-fixes.md` | 11 个最常见问题及 1 分钟解决方案 | `quick-fixes.zh.md` |

---

## 7-DEVELOPMENT/ - 开发文档

| 文件 | 作用 | 中文版本 |
|---|---|---|
| `index.md` | 开发文档首页 | - |
| `api-reference.md` | REST API 参考：端点、认证、常见模式 | `api-reference.zh.md` |
| `architecture.md` | 系统架构详解 | - |
| `change-playbooks.md` | 变更操作手册 | - |
| `code-standards.md` | 代码规范 | - |
| `contributing.md` | 贡献指南 | - |
| `design-principles.md` | 设计原则 | - |
| `development-setup.md` | 开发环境设置 | - |
| `maintainer-guide.md` | 维护者指南 | - |
| `quick-start.md` | 开发者快速开始 | - |
| `security.md` | 开发安全注意事项 | - |
| `testing.md` | 测试策略 | - |

---

## 根目录文档文件

| 文件 | 作用 |
|---|---|
| `docs/index.md` | 文档首页，汇总所有文档链接 |
| `docs/SECURITY_REVIEW.md` | 安全审查报告/检查清单 |

---

## 中文文档说明

本次二开新增了以下中文文档（`.zh.md`），对应 README.zh.md 中引用的链接：

```
docs/0-START-HERE/index.zh.md
docs/0-START-HERE/quick-start-local.zh.md
docs/1-INSTALLATION/index.zh.md
docs/1-INSTALLATION/from-source.zh.md
docs/2-CORE-CONCEPTS/index.zh.md
docs/2-CORE-CONCEPTS/notebooks-sources-notes.zh.md
docs/2-CORE-CONCEPTS/podcasts-explained.zh.md
docs/3-USER-GUIDE/index.zh.md
docs/3-USER-GUIDE/adding-sources.zh.md
docs/3-USER-GUIDE/chat-effectively.zh.md
docs/3-USER-GUIDE/creating-notebooks.zh.md
docs/3-USER-GUIDE/interface-overview.zh.md
docs/3-USER-GUIDE/search.zh.md
docs/3-USER-GUIDE/transformations.zh.md
docs/3-USER-GUIDE/working-with-notes.zh.md
docs/4-AI-PROVIDERS/index.zh.md
docs/5-CONFIGURATION/mcp-integration.zh.md
docs/5-CONFIGURATION/security.zh.md
docs/6-TROUBLESHOOTING/quick-fixes.zh.md
docs/7-DEVELOPMENT/api-reference.zh.md
```

> 注意：中文版本为**精简实用版**，保留核心信息和命令示例，便于二开者快速理解项目。未引用的英文文档暂未翻译。

---

## 二开建议

1. **新手上路**：先看 `0-START-HERE/index.zh.md` 和 `1-INSTALLATION/from-source.zh.md`
2. **理解产品**：阅读 `2-CORE-CONCEPTS/` 下的中文文档
3. **开发参考**：重点看 `7-DEVELOPMENT/api-reference.zh.md` 和 `architecture.md`
4. **部署生产**：必看 `5-CONFIGURATION/security.zh.md` 和 `reverse-proxy.md`
5. **排查问题**：参考 `6-TROUBLESHOOTING/quick-fixes.zh.md`
