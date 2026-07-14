# 开发者指南

本指南面向 Sunrise Note 的开发者。终端用户文档请参见 [README.md](README.md) 和 [docs/](docs/)。

> **注意**：单容器内嵌数据库已随迁移至 PostgreSQL 弃用。开发环境请使用外部 PostgreSQL + pgvector 服务。

## 开发快速开始

```bash
# 1. 克隆并设置
git clone https://github.com/sunrise-cn/sunriseNote.git
cd sunrise-note

# 2. 复制环境文件
cp .env.example .env
cp .env.example docker.env

# 3. 安装依赖
uv sync

# 4. 启动所有服务（开发环境推荐）
make start-all
```

`make start-all` 会启动 PostgreSQL（端口 5432）、FastAPI（端口 5055）和 Next.js 前端（端口 3000）；命令队列 worker 已集成到 API 进程，无需单独启动。

## 开发工作流选择

### 该用哪种方式？

| 工作流 | 适用场景 | 速度 | 生产一致性 |
|----------|----------|-------|-------------------|
| **本地服务** (`make start-all`) | 日常开发，最快迭代 | ⚡⚡⚡ 快 | 中 |
| **Docker Compose** (`make dev`) | 测试容器化 setup | ⚡⚡ 中 | 高 |
| **本地 Docker 构建** (`make docker-build-local`) | 测试 Dockerfile 改动 | ⚡ 慢 | 很高 |
| **多平台构建** (`make docker-push`) | 发布版本 | 🐌 很慢 | 完全一致 |

---

## 1. 本地开发（推荐）

**最适合：** 日常开发、热重载、调试

### 设置

```bash
# 启动数据库
make database

# 启动所有服务（DB + API + Frontend）
make start-all
```

### 这会做什么

1. 在 Docker 中启动 PostgreSQL + pgvector（端口 5432）
2. 启动 FastAPI 后端（端口 5055），命令队列 worker 已集成到 API 进程
3. 启动 Next.js 前端（端口 3000）

### 单独启动服务

```bash
# 仅数据库
make database

# 仅 API
make api

# 仅前端
make frontend
```

### 检查状态

```bash
# 查看运行状态
make status

# 停止所有
make stop-all
```

### 优点
- ✅ 迭代最快（热重载）
- ✅ 易于调试（直接访问进程）
- ✅ 资源占用低
- ✅ 直接查看日志

### 缺点
- ❌ 不测试 Docker 构建
- ❌ 环境可能与生产不同
- ❌ 需要本地 Python/Node 环境

---

## 2. Docker Compose 开发

**最适合：** 测试容器化 setup、CI/CD 验证

```bash
# 使用 dev 配置启动
make dev

# 或启动完整栈
make full
```

### 配置文件

- `docker-compose.dev.yml` - 开发环境配置
- `docker-compose.full.yml` - 完整栈配置
- `docker-compose.yml` - 基础配置

### 优点
- ✅ 更接近生产环境
- ✅ 依赖隔离
- ✅ 易于共享精确环境

### 缺点
- ❌ 重建较慢
- ❌ 调试更复杂
- ❌ 资源占用更高

---

## 3. 测试生产 Docker 镜像

**最适合：** 发布前验证 Dockerfile 改动

### 本地构建

```bash
# 仅为当前平台构建生产镜像
make docker-build-local
```

这会创建两个标签：
- `sunrise-cn/sunrise-note:<version>`（来自 pyproject.toml）
- `sunrise-cn/sunrise-note:local`

### 本地运行

```bash
docker run -p 5055:5055 -p 3000:3000 sunrise-cn/sunrise-note:local
```

### 何时使用
- ✅ 推送到镜像仓库前
- ✅ 测试 Dockerfile 改动
- ✅ 调试仅生产环境出现的问题

---

## 4. 发布 Docker 镜像

### 工作流

```bash
# 1. 先在本地测试
make docker-build-local

# 2. 成功后，推送版本标签（不更新 latest）
make docker-push

# 3. 在 staging/production 中测试推送的版本

# 4. 准备好后，提升为 latest
make docker-push-latest
```

### 可用命令

| 命令 | 作用 | 是否更新 Latest？ |
|---------|--------------|-----------------|
| `make docker-build-local` | 仅为当前平台构建 | 不推送仓库 |
| `make docker-push` | 推送版本标签到镜像仓库 | ❌ 否 |
| `make docker-push-latest` | 推送版本并更新 v1-latest | ✅ 是 |
| `make docker-release` | 完整发布（等同于 docker-push-latest） | ✅ 是 |

### 发布详情

- **平台：** `linux/amd64`、`linux/arm64`
- **镜像仓库：** Docker Hub + GitHub Container Registry
- **镜像变体：** 标准版 + 单容器版（`-single`）
- **版本来源：** `pyproject.toml`

### 创建 Git 标签

```bash
# 创建并推送与 pyproject.toml 版本号一致的 git 标签
make tag
```

---

## 代码质量

```bash
# 运行 linter 并自动修复
make ruff

# 运行类型检查
make lint

# 运行测试
uv run pytest tests/

# 清理缓存目录
make clean-cache
```

---

## 常见开发任务

### 添加新功能

1. 创建功能分支
2. 使用 `make start-all` 开发
3. 编写测试
4. 运行 `make ruff` 和 `make lint`
5. 使用 `make docker-build-local` 测试
6. 创建 PR

### 修复 Bug

1. 使用 `make start-all` 在本地复现
2. 添加展示 bug 的测试用例
3. 修复 bug
4. 验证测试通过
5. 使用 `make docker-build-local` 检查

### 更新依赖

```bash
# 添加 Python 依赖
uv add package-name

# 更新依赖
uv sync

# 前端依赖
cd frontend && npm install package-name
```

### 添加新语言（i18n）

Sunrise Note 支持国际化。添加新语言步骤：

1. **创建 locale 文件**：复制现有 locale 作为模板
   ```bash
   cp frontend/src/lib/locales/en-US/index.ts frontend/src/lib/locales/pt-BR/index.ts
   ```

2. **翻译新文件中的所有字符串**。结构包括：
   - `common`：共享 UI 元素（按钮、标签）
   - `notebooks`、`sources`、`notes`：功能特定字符串
   - `chat`、`search`、`podcasts`：模块特定字符串
   - `apiErrors`：错误消息翻译

3. **在 `frontend/src/lib/locales/index.ts` 中注册 locale**：
   ```typescript
   import { ptBR } from './pt-BR'

   export const locales = {
     'en-US': enUS,
     'zh-CN': zhCN,
     'zh-TW': zhTW,
     'pt-BR': ptBR,  // 添加你的 locale
   }
   ```

4. **在 `frontend/src/lib/utils/date-locale.ts` 中添加 date-fns locale**：
   ```typescript
   import { zhCN, enUS, zhTW, ptBR } from 'date-fns/locale'

   const LOCALE_MAP: Record<string, Locale> = {
     'zh-CN': zhCN,
     'zh-TW': zhTW,
     'en-US': enUS,
     'pt-BR': ptBR,  // 添加你的 locale
   }
   ```

5. **测试**：使用 UI 顶部的语言切换器切换语言。

### 数据库迁移

数据库迁移在 API 启动时**自动运行**。

1. 使用 Alembic 生成迁移：`uv run alembic revision --autogenerate -m "description"`
2. 在 `sunrise_note/database/migrations_pg/versions/` 中检查生成的 SQLAlchemy 迁移
3. 必要时手动调整迁移脚本
4. 重启 API - Alembic 迁移在启动时运行

---

## 故障排除

### 服务无法启动

```bash
# 检查状态
make status

# 检查数据库
docker compose ps postgres

# 查看日志
docker compose logs postgres

# 重启所有
make stop-all
make start-all
```

### 端口已被占用

```bash
# 查找占用端口的进程
lsof -i :5055
lsof -i :3000
lsof -i :5432

# 结束卡住进程
make stop-all
```

### 数据库连接问题

```bash
# 验证 PostgreSQL 是否运行
docker compose ps postgres

# 检查 .env 中的连接设置
cat .env | grep POSTGRES
```

### Docker 构建失败

```bash
# 清理 Docker 缓存
docker builder prune

# 重置 buildx
make docker-buildx-reset

# 先尝试本地构建
make docker-build-local
```

---

## 项目结构

```
sunrise-note/
├── api/                    # FastAPI 后端
├── frontend/               # Next.js React 前端
├── sunrise_note/          # Python 核心库
│   ├── domain/            # 领域模型
│   ├── graphs/            # LangGraph 工作流
│   ├── ai/                # AI 提供商集成
│   └── database/          # PostgreSQL + pgvector 操作与 Alembic 迁移
├── sunrise_note/database/migrations_pg/  # Alembic + SQLAlchemy 数据库迁移
├── tests/                  # 测试套件
├── docs/                   # 用户文档
└── Makefile               # 开发命令
```

详细架构请查看各组件专属的 CLAUDE.md 文件：
- [frontend/CLAUDE.md](frontend/CLAUDE.md)
- [api/CLAUDE.md](api/CLAUDE.md)
- [sunrise_note/CLAUDE.md](sunrise_note/CLAUDE.md)

---

## 环境变量

### 本地开发必需

```bash
# .env 文件
POSTGRES_URL=postgresql+asyncpg://postgres:postgres@localhost:5432/sunrise_note

# AI 提供商（至少需要一个）
OPENAI_API_KEY=sk-...
# 或
ANTHROPIC_API_KEY=sk-ant-...
# 或配置其他提供商（见 docs/5-CONFIGURATION/）
```

完整配置指南请见 [docs/5-CONFIGURATION/](docs/5-CONFIGURATION/)。

---

## 性能优化建议

### 加速本地开发

1. **日常使用 `make start-all`** 而不是 Docker
2. **保持 PostgreSQL 运行** 在会话之间（`make database`）
3. **仅在测试 Dockerfile 改动时使用 `make docker-build-local`**
4. **准备发布前跳过多平台构建**

### 减少资源占用

```bash
# 停止未使用的服务
make stop-all

# 清理 Docker
docker system prune -a

# 清理 Python 缓存
make clean-cache
```

---

## 待补充章节

- [ ] 前端开发指南（热重载、组件结构）
- [ ] API 开发指南（添加端点、服务）
- [ ] LangGraph 工作流开发
- [ ] 测试策略与覆盖率
- [ ] 调试技巧（VSCode/PyCharm 设置）
- [ ] CI/CD 流水线概览
- [ ] 发布流程检查清单
- [ ] 常见错误消息与解决方案

---

## 资源

- **文档：** https://sunrise-note.ai
- **Discord：** https://discord.gg/37XJPXfz2w
- **Issues：** https://github.com/sunrise-cn/sunriseNote/issues
- **贡献指南：** [CONTRIBUTING.md](CONTRIBUTING.md)
- **维护者指南：** [MAINTAINER_GUIDE.md](MAINTAINER_GUIDE.md)

---

**最后更新：** 2025 年 1 月

**中文翻译版本生成时间：** 2026-07-01
