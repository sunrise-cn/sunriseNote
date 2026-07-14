<a id="readme-dev-top"></a>

<div align="center">
  <h1 align="center">Sunrise Note · 开发者指南</h1>

  <p align="center">
    为二次开发与本地调试准备的快速参考手册。
  </p>

  <p align="center">
    <a href="https://www.python.org/"><img src="https://img.shields.io/badge/Python-3.11+-3776AB?style=for-the-badge&logo=python&logoColor=white&labelColor=1a1a1a" alt="Python"></a>
    <a href="https://nextjs.org/"><img src="https://img.shields.io/badge/Next.js-16-000000?style=for-the-badge&logo=next.js&logoColor=white&labelColor=1a1a1a" alt="Next.js"></a>
    <a href="https://www.postgresql.org/"><img src="https://img.shields.io/badge/PostgreSQL-17-4169E1?style=for-the-badge&logo=postgresql&logoColor=white&labelColor=1a1a1a" alt="PostgreSQL"></a>
    <a href="https://www.langchain.com/"><img src="https://img.shields.io/badge/LangGraph-Workflow-3A3A3A?style=for-the-badge&logo=chainlink&logoColor=white&labelColor=1a1a1a" alt="LangGraph"></a>
  </p>

  <p align="center">
    <a href="README.zh.md">用户 README</a> ·
    <a href="docs/7-DEVELOPMENT/index.zh.md">开发文档</a>
  </p>
</div>

---

## 🚀 开发快速开始

### 前置条件

- Python 3.11+
- Node.js 20+
- [uv](https://docs.astral.sh/uv/) 包管理器
- Docker Desktop（用于 PostgreSQL + pgvector）

### 一键启动

```bash
# 1. 安装依赖
uv sync

# 2. 复制环境变量
cp .env.example .env

# 3. 启动数据库 + API + Worker + 前端
make start-all
```

服务启动后：
- 前端：**http://localhost:3000**
- API 文档：**http://localhost:5055/docs**
- 数据库：**postgresql://localhost:5432/sunrise_note**

---

## 🛠️ 本地开发工作流

| 命令 | 作用 |
|---|---|
| `make start-all` | 启动全部服务（推荐日常开发） |
| `make database` | 仅启动 PostgreSQL |
| `make api` | 仅启动 FastAPI 后端 |
| `make frontend` | 仅启动 Next.js 前端 |
| `make worker` | 仅启动后台 Worker |
| `make status` | 查看运行状态 |
| `make stop-all` | 停止所有服务 |

### 代码质量

```bash
make ruff      # 自动修复代码风格
make lint      # 类型检查
uv run pytest tests/   # 运行测试
make clean-cache       # 清理缓存
```

---

## 📦 常用开发任务

### 添加新的 API 端点

1. 在 `api/routers/` 创建路由文件
2. 在 `api/` 下创建对应 service
3. 在 `api/models.py` 定义请求/响应模型
4. 在 `api/main.py` 注册路由

### 添加新的 LangGraph 工作流

1. 创建 `sunrise_note/graphs/workflow_name.py`
2. 定义 `StateDict` 与节点函数
3. 使用 `.add_node()` / `.add_edge()` 构建图
4. 在 service 中调用：`graph.ainvoke({"input": ...})`

### 添加数据库迁移

1. 使用 Alembic 生成迁移：`uv run alembic revision --autogenerate -m "description"`
2. 在 `sunrise_note/database/migrations_pg/versions/` 中检查生成的 SQLAlchemy 迁移
3. 必要时手动调整迁移脚本
4. 重启 API，Alembic 迁移在启动时自动执行

---

## 🌲 项目结构

```
sunriseNote/
├── api/                  # FastAPI 后端与 REST 端点
├── frontend/             # Next.js + React 前端
├── sunrise_note/         # Python 核心库
│   ├── ai/               # AI 提供商集成（Esperanto / ModelManager）
│   ├── database/         # PostgreSQL + pgvector 异步操作与 Alembic 迁移
│   ├── domain/           # 领域模型与仓库
│   └── graphs/           # LangGraph 工作流
├── commands/             # 异步命令与任务
├── sunrise_note/database/migrations_pg/  # Alembic + SQLAlchemy 迁移文件
├── prompts/              # Jinja2 提示词模板
├── tests/                # 测试套件
└── docs/                 # 用户与开发文档
```

详细架构请参考各模块 CLAUDE.md：
- [frontend/CLAUDE.md](frontend/CLAUDE.md)
- [api/CLAUDE.md](api/CLAUDE.md)
- [sunrise_note/CLAUDE.md](sunrise_note/CLAUDE.md)
- [sunrise_note/domain/CLAUDE.md](sunrise_note/domain/CLAUDE.md)
- [sunrise_note/ai/CLAUDE.md](sunrise_note/ai/CLAUDE.md)
- [sunrise_note/graphs/CLAUDE.md](sunrise_note/graphs/CLAUDE.md)
- [sunrise_note/database/CLAUDE.md](sunrise_note/database/CLAUDE.md)

---

## 🔐 环境变量

本地开发最小配置：

```bash
POSTGRES_URL=postgresql+asyncpg://postgres:postgres@localhost:5432/sunrise_note

# 至少配置一个 AI 提供商
OPENAI_API_KEY=sk-...
# 或 ANTHROPIC_API_KEY / GOOGLE_API_KEY / GROQ_API_KEY 等
```

完整配置请参考 [docs/5-CONFIGURATION/index.zh.md](docs/5-CONFIGURATION/index.zh.md)。

---

## 🧯 故障排除

### 服务无法启动

```bash
make status                         # 查看运行状态
docker compose ps postgres          # 检查数据库容器
docker compose logs postgres        # 查看数据库日志
make stop-all && make start-all     # 重启全部
```

### 端口占用

```bash
lsof -i :5055   # API 端口
lsof -i :3000   # 前端端口
lsof -i :5432   # 数据库端口
```

### 数据库连接失败

```bash
docker compose ps postgres
grep POSTGRES .env
```

### Docker 构建失败

```bash
docker builder prune                # 清理构建缓存
make docker-buildx-reset            # 重置 buildx
make docker-build-local             # 先本地单平台构建测试
```

---

## 📄 许可证

Sunrise Note 使用 [MIT License](LICENSE) 开源。

<p align="right">(<a href="#readme-dev-top">返回顶部</a>)</p>
