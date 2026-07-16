# Sunrise Note

开源、隐私优先的 Google Notebook LM 替代品：上传 PDF / 音视频 / 网页等资料，做语义搜索、与 AI 对话、生成笔记和播客。数据全部自控，AI 提供商可自由选择（OpenAI、Anthropic、Ollama、硅基流动等 18+）。

技术栈：FastAPI（Python）+ Next.js（React）+ PostgreSQL/pgvector。

> 本文是面向本机使用者的中文 README（2026-07-16 重写）。英文原版README可在 git 历史中查看。

---

## 一、推荐启动方式（本地开发模式，已实机验证）

**下面的启动与关闭命令已于 2026-07-16 在本机（macOS）实测通过**：启动后 API、前端、数据库均正常响应；关闭后端口全部释放、容器全部移除、无残留进程。

### 前置条件（只需安装一次）

| 依赖 | 检查命令 | 说明 |
|---|---|---|
| Docker Desktop | `docker info` | 只用来跑 PostgreSQL 数据库 |
| uv（Python 包管理） | `uv --version` | <https://docs.astral.sh/uv/> |
| Node.js + npm | `node --version` | 建议 20+ |
| make | `make --version` | macOS 自带 |

### 首次准备（只需执行一次）

```bash
# 1. 配置环境变量
cp .env.example .env
# 然后编辑 .env：
#   - SUNRISE_NOTE_ENCRYPTION_KEY 改成任意一串保密字符串（用于加密存储 API Key，改后旧 Key 无法解密）
#   - POSTGRES_URL 本地开发必须是 localhost：
#     POSTGRES_URL=postgresql+asyncpg://sunrise:sunrise@localhost:5432/sunrise_note

# 2. 安装依赖
uv sync                          # Python 依赖
cd frontend && npm install && cd ..   # 前端依赖
```

> AI 模型的 API Key 不用写进 .env，启动后在网页 UI 的 **Models / Settings** 里配置即可（界面配置更安全）。本机使用硅基流动的配置方法见 `my_doc/硅基流动SiliconFlow配置.md`。

### 启动

```bash
make start-all
```

这一条命令会依次启动三件事：

1. Docker 中的 PostgreSQL + pgvector（端口 **5432**，数据保存在 `./pg_data/`）
2. FastAPI 后端（端口 **5055**，启动时自动执行数据库迁移；后台任务队列已集成在该进程内）
3. Next.js 前端（端口 **3000**，该进程占用当前终端，按 `Ctrl+C` 只会停掉前端）

### 访问

- **网页 UI（日常使用入口）：<http://localhost:3000>**
- API：<http://localhost:5055>
- API 交互文档（Swagger）：<http://localhost:5055/docs>

首次使用：打开网页 → **Models** → 添加 AI 提供商配置（填 API Key）→ Test → Sync Models → 勾选模型 → Auto-Assign Defaults，然后即可创建第一个笔记本。

### 关闭

新开一个终端执行：

```bash
make stop-all
```

会停掉前端、API，并关闭 PostgreSQL 容器。**数据不会丢**：数据库文件在 `./pg_data/`，上传的文件在 `./notebook_data/`。

### 常用辅助命令

```bash
make status      # 查看三个服务的运行状态
make database    # 只启动数据库（写后端脚本时有用）
make api         # 只启动 API
make frontend    # 只启动前端
```

---

## 二、其他启动方式（按需选用）

项目里还有几种启动方式，各有适用场景。**日常使用和开发请认准上面的 `make start-all`**，下面仅作索引：

| 方式 | 命令 | 适用场景 | 参考文档 |
|---|---|---|---|
| Docker Compose 全容器 | `docker compose up -d`（UI 在 **8502** 端口） | 不想装 Python/Node，或部署到服务器 | `docs/1-INSTALLATION/docker-compose.md` |
| 配套 Ollama 本地模型 | `docker compose -f examples/docker-compose-ollama.yml up -d` | 完全离线、零 API 费用 | `docs/0-START-HERE/quick-start-local.md`（有中文版） |
| dev-init.sh | `./dev-init.sh` | 与 `make start-all` 等效的手动脚本版（要求 PostgreSQL 已在运行） | `my_doc/dev-init.sh文件详解.md` |
| 单容器一体化 | `Dockerfile.single` | **已废弃**，v2 将移除，勿用 | `docs/1-INSTALLATION/single-container.md` |

> 注意端口区别：本地开发模式 UI 是 **3000**，Docker 部署模式 UI 是 **8502**。

---

## 三、docs/ 文档索引（怎么读）

`docs/` 是完整的用户与开发文档，按数字前缀分 8 个目录。**带 `.zh.md` 后缀的文件是对应英文版的中文翻译**（如 `index.md` ↔ `index.zh.md`），下表不再重复列出。

推荐阅读路径：

1. 刚装好想上手 → `docs/0-START-HERE/`（任选一个 quick-start 跟着做）
2. 想知道某功能怎么用 → `docs/3-USER-GUIDE/`
3. 想配模型 / 改配置 → `docs/4-AI-PROVIDERS/` + `docs/5-CONFIGURATION/`
4. 出问题了 → `docs/6-TROUBLESHOOTING/`
5. 想改代码 → `docs/7-DEVELOPMENT/`

### docs/0-START-HERE —— 新手入门（按 AI 提供商分流的快速上手）

- `docs/0-START-HERE/index.md` — 入门总入口，按「用 OpenAI / 其他云厂商 / 本地运行」三条路线引导
- `docs/0-START-HERE/quick-start-openai.md` — 有 OpenAI API Key 的最快路径
- `docs/0-START-HERE/quick-start-cloud.md` — Anthropic / Google / Groq / OpenRouter 等 17+ 云厂商
- `docs/0-START-HERE/quick-start-local.md` — Docker Compose + Ollama/LM Studio 完全本地运行
- `docs/0-START-HERE/quick-start-external-ollama.md` — 已自装 Ollama 的接入方式

### docs/1-INSTALLATION —— 各种部署方式的安装指南

- `docs/1-INSTALLATION/index.md` — 安装方式导航（按场景推荐路线）
- `docs/1-INSTALLATION/docker-compose.md` — 官方推荐的多容器部署完整步骤
- `docs/1-INSTALLATION/from-source.md` — 源码安装（开发者/贡献者）
- `docs/1-INSTALLATION/windows-native.md` — Windows 原生安装（不用 Docker/WSL）
- `docs/1-INSTALLATION/single-container.md` — 单容器安装（已废弃，仅供托管平台场景参考）

### docs/2-CORE-CONCEPTS —— 核心概念（理解设计思路）

- `docs/2-CORE-CONCEPTS/index.md` — 概念导航页
- `docs/2-CORE-CONCEPTS/notebooks-sources-notes.md` — 「笔记本—来源—笔记」三层数据模型
- `docs/2-CORE-CONCEPTS/ai-context-rag.md` — AI 如何感知资料：Chat 全文上下文 vs Ask 的 RAG 检索
- `docs/2-CORE-CONCEPTS/chat-vs-transformations.md` — Chat / Ask / Transformations 三种交互模式的取舍
- `docs/2-CORE-CONCEPTS/podcasts-explained.md` — 播客功能的设计理念

### docs/3-USER-GUIDE —— 用户操作手册（分功能）

- `docs/3-USER-GUIDE/index.md` — 用户指南导航页
- `docs/3-USER-GUIDE/interface-overview.md` — 三栏式界面导览（先认路）
- `docs/3-USER-GUIDE/creating-notebooks.zh.md` — 创建和设置笔记本（目前仅有中文版）
- `docs/3-USER-GUIDE/adding-sources.md` — 添加来源：上传文件、网页链接、音视频转写、粘贴文本
- `docs/3-USER-GUIDE/working-with-notes.md` — 笔记的创建、保存与整理
- `docs/3-USER-GUIDE/chat-effectively.md` — 高效聊天：上下文三级管理（全文/摘要/排除）
- `docs/3-USER-GUIDE/search.md` — 关键词搜索 vs 向量语义搜索
- `docs/3-USER-GUIDE/transformations.md` — Transformations：对多个来源批量执行同一分析
- `docs/3-USER-GUIDE/citations.md` — 引用功能：核实 AI 回答的来源
- `docs/3-USER-GUIDE/creating-podcasts.md` — 播客生成完整流程
- `docs/3-USER-GUIDE/api-configuration.md` — 在 Settings 界面管理加密的 AI 凭据与模型

### docs/4-AI-PROVIDERS —— AI 提供商选型

- `docs/4-AI-PROVIDERS/index.md` — 17+ 提供商对比：成本、速度、质量、适用场景

### docs/5-CONFIGURATION —— 配置参考（怎么配）

- `docs/5-CONFIGURATION/index.md` — 配置章节入口
- `docs/5-CONFIGURATION/ai-providers.md` — 各提供商添加凭据、测试、注册模型的步骤
- `docs/5-CONFIGURATION/environment-reference.md` — 全部环境变量参考表
- `docs/5-CONFIGURATION/database.md` — 各种部署形态下的 PostgreSQL 连接配置
- `docs/5-CONFIGURATION/security.md` — 密码认证、加密密钥、生产加固
- `docs/5-CONFIGURATION/ollama.md` — Ollama 本地模型的安装与接入
- `docs/5-CONFIGURATION/openai-compatible.md` — 接入任意 OpenAI 兼容服务（LM Studio、vLLM 等；硅基流动也属此类）
- `docs/5-CONFIGURATION/local-tts.md` / `local-stt.md` — 免费本地的语音合成 / 转写
- `docs/5-CONFIGURATION/mcp-integration.md` — 通过 MCP 接入 Claude Desktop、VS Code
- `docs/5-CONFIGURATION/reverse-proxy.md` — nginx/Caddy/Traefik 反向代理与 HTTPS
- `docs/5-CONFIGURATION/advanced.md` — 性能调优、超时与并发、调试技巧

### docs/6-TROUBLESHOOTING —— 排错（坏了怎么办）

- `docs/6-TROUBLESHOOTING/index.md` — 按症状导航
- `docs/6-TROUBLESHOOTING/quick-fixes.md` — 11 个最常见问题的一分钟修复
- `docs/6-TROUBLESHOOTING/connection-issues.md` — 前端连不上 API 等连接问题
- `docs/6-TROUBLESHOOTING/ai-chat-issues.md` — 模型配置错误、聊天报错
- `docs/6-TROUBLESHOOTING/faq.md` — 常见问题解答

### docs/7-DEVELOPMENT —— 开发文档（怎么参与开发）

- `docs/7-DEVELOPMENT/index.md` — 开发者文档入口
- `docs/7-DEVELOPMENT/quick-start.md` — 5 分钟跑起开发环境
- `docs/7-DEVELOPMENT/development-setup.md` — 完整开发环境搭建
- `docs/7-DEVELOPMENT/architecture.md` — 三层架构详解
- `docs/7-DEVELOPMENT/design-principles.md` — 设计原则（提变更前必读）
- `docs/7-DEVELOPMENT/change-playbooks.md` — 常见变更（加字段、加端点）的分步手册
- `docs/7-DEVELOPMENT/code-standards.md` / `testing.md` — 编码规范 / 测试指南
- `docs/7-DEVELOPMENT/api-reference.md` — REST API 参考
- `docs/7-DEVELOPMENT/contributing.md` / `maintainer-guide.md` — 贡献流程 / 维护者手册
- `docs/7-DEVELOPMENT/security.md` — 开发安全规范

### docs/ 其他

- `docs/index.md` — 文档总入口（按读者身份导航）
- `docs/SECURITY_REVIEW.md` — 2026-01 的 API 密钥管理安全审查报告
- `docs/superpowers/` — 内部工作流产物存档，非用户向文档，可忽略

---

## 四、本仓库特有的其他资料

- `my_doc/` — 个人学习笔记（中文）：`Docker启动步骤.md`、`Makefile详解.md`、`dev-init.sh文件详解.md`、`docs目录文件说明.md`、`项目根目录文件说明.md`、`硅基流动SiliconFlow配置.md`、`数据库替换计划_SurrealDB_to_Postgres_pgvector.md`、`UI端到端验证.md` 等
- `README.dev.zh.md` — 开发者指南中文版（四种开发工作流对比、发布流程、i18n 指南）
- `AGENTS.md` / 各目录下的 `CLAUDE.md` — 架构说明（前端、API、数据库、LangGraph 工作流各有一份）
- `examples/` — 各种 Docker Compose 变体（dev、ollama、speaches 语音、单容器等），见 `examples/README.md`

---

## 五、常见问题

**端口被占用**

```bash
lsof -i :3000   # 或 :5055 / :5432
make stop-all   # 先停干净再重启
```

**API 起不来、报 `column cannot have more than 2000 dimensions for hnsw index`**

已在 2026-07-16 修复：pgvector 的 HNSW 索引最多支持 2000 维，当 `.env` 中 `EMBEDDING_DIMENSION` 大于 2000（本机为 4096，对应 Qwen3-Embedding）时，迁移会自动跳过 HNSW 索引的创建（向量搜索仍可用，只是大数据量时略慢；FTS 全文索引不受影响）。涉及 `sunrise_note/database/models.py` 和 `sunrise_note/database/migrations_pg/versions/001_baseline_schema.py`。

**数据库连不上**

```bash
docker ps                          # 确认 postgres 容器在运行
make database                      # 没在运行就启动它
```

**改代码后不生效**：API 默认带热重载（`API_RELOAD=true`）；前端 Next.js 也是热重载。若行为异常，`make stop-all && make start-all` 重启即可。

更多问题见 `docs/6-TROUBLESHOOTING/`。

---

## 六、验证记录（2026-07-16，本机 macOS）

- `make database` → PostgreSQL 17 + pgvector 容器启动成功（首次会自动拉取 `pgvector/pgvector:pg17` 镜像）
- `make start-all` → 数据库迁移执行到最新版本（`e6609e4485ac`）；`curl http://localhost:5055/docs` 返回 200；`curl http://localhost:5055/api/notebooks` 返回 200；`curl http://localhost:3000` 正常返回页面
- `make stop-all` → 3000/5055/5432 端口全部释放，容器全部移除，无残留进程

---

## 许可证

MIT，见 `LICENSE`。
