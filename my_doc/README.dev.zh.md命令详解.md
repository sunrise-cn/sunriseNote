# README.dev.zh.md 命令详解

> 记录时间：2026-07-02
> 说明：本文档逐条解释开发者指南 `README.dev.zh.md` 中提到的常用命令及其背后的实际作用，方便新成员快速理解项目启动与发布流程。

---

## 一、快速总览

### make 是什么？

`make` 是一个**构建自动化工具**，最早用于编译 C/C++ 项目，现在广泛用于将开发中常用的命令封装成可复用的"目标"（target）。

在 Sunrise Note 项目中，`make` 并不编译代码，而是作为**任务运行器**使用：把一长串启动、构建、检查、发布命令写成简短的目标名，开发者只需输入 `make <目标名>` 即可执行。

例如：

```bash
make start-all   # 等价于手动执行启动数据库、API、Worker、前端等多条命令
make ruff        # 等价于 ruff check . --fix
```

项目根目录下的 `Makefile` 就是这些命令的定义文件。`make` 读取 `Makefile`，根据目标名称找到对应的命令并执行。

### 常见 make 概念

| 概念 | 说明 |
|---|---|
| target（目标） | `make` 后面跟的名字，例如 `start-all`、`ruff` |
| recipe（配方） | target 下方以 `Tab` 缩进的命令行 |
| `.PHONY` | 声明某些 target 不是真实文件，例如 `clean`、`ruff` |
| 变量 | 用 `VAR := value` 定义，调用时用 `$(VAR)` |
| 依赖 | `target: dependency` 表示执行 target 前先执行 dependency |

### 命令总览

| 命令 | 作用 | 典型使用阶段 |
|---|---|---|
| `cp .env.example .env` | 创建本地开发环境变量文件 | 首次克隆项目 |
| `cp .env.example docker.env` | 创建 Docker 开发环境变量文件 | 首次克隆项目 |
| `uv sync` | 安装/同步 Python 依赖 | 首次安装、更新依赖后 |
| `make database` | 仅启动 PostgreSQL + pgvector 容器 | 只想跑数据库时 |
| `make start-all` | 一键启动 DB + API + Worker + 前端 | 日常开发 |
| `make stop-all` | 停止所有本地服务与容器 | 结束开发 |
| `make status` | 查看各服务运行状态 | 排查问题 |
| `make dev` | 用 Docker Compose 启动开发栈 | 测试容器化 setup |
| `make full` | 用 Docker Compose 启动完整栈 | 模拟完整部署 |
| `make docker-build-local` | 本地构建生产 Docker 镜像 | 验证 Dockerfile 改动 |
| `make docker-push` | 多平台构建并推送版本标签 | 发布新版本 |
| `make docker-push-latest` | 推送版本并更新 `v1-latest` 标签 | 正式发布 |
| `make docker-release` | 等同于 `docker-push-latest` | 正式发布 |
| `make tag` | 创建并推送与版本号一致的 Git 标签 | 发版前 |
| `make ruff` | 运行 linter 并自动修复 | 提交代码前 |
| `make lint` | 运行 mypy 类型检查 | 提交代码前 |
| `uv run pytest tests/` | 运行测试套件 | 提交代码前 |
| `make clean-cache` | 清理 Python 缓存 | 遇到奇怪问题时 |

---

## 二、环境文件命令

### `cp .env.example .env`

- **作用**：基于模板 `.env.example` 生成本地开发用的 `.env` 文件。
- **给谁用**：`make api`、`make worker`、`make start-all` 等直接通过 `uv run` 在宿主机运行 Python 进程时会读取此文件。
- **关键字段**：
  - `SUNRISE_NOTE_ENCRYPTION_KEY`：必须修改，用于加密数据库存储的 AI 凭证。
  - `POSTGRES_URL`：本地开发时通常是 `postgresql+asyncpg://postgres:postgres@localhost:5432/sunrise_note`。
  - 各类 `*_API_KEY`：可选，也可后续在 UI 中配置。

### `cp .env.example docker.env`

- **作用**：生成 Docker Compose 使用的环境文件。
- **给谁用**：`make dev`、`make full` 等会启动 Docker 容器，容器内通过 `env_file` 读取 `docker.env`。
- **与 `.env` 的区别**：`docker.env` 中的 `POSTGRES_URL` 应指向容器网络中的数据库地址，例如 `postgresql+asyncpg://sunrise:sunrise@postgres:5432/sunrise_note`，而不是 `localhost`。
- **注意**：根目录目前没有 `docker-compose.dev.yml`，`make dev` 会直接引用 `docker-compose.dev.yml`。如果该文件不存在，需要检查是否从 `examples/docker-compose-dev.yml` 复制过来。

---

## 三、uv 相关命令

### `uv sync`

- **作用**：根据 `pyproject.toml` 和 `uv.lock` 同步当前 Python 虚拟环境，安装所有依赖。
- **等价理解**：类似 `pip install -r requirements.txt`，但由 uv 管理虚拟环境和 lock 文件。
- **何时运行**：
  - 首次克隆项目后；
  - 依赖变更后（如执行了 `uv add` 或别人更新了 `uv.lock`）。
- **常见搭配**：
  ```bash
  uv add package-name   # 添加新依赖
  uv sync               # 同步到虚拟环境
  ```

### `uv add <package>`

- **作用**：安装某个 Python 包，并自动更新 `pyproject.toml` 和 `uv.lock`。
- **与 pip 的区别**：会写入项目配置，其他开发者运行 `uv sync` 即可获得相同版本。

### `uv run <command>`

- **作用**：在 uv 管理的虚拟环境中运行指定命令，无需手动激活虚拟环境。
- **示例**：
  - `uv run run_api.py`：启动 API。
  - `uv run --env-file .env pg-commands-worker --import-modules commands`：启动后台 worker 并加载 `.env`。
  - `uv run pytest tests/`：运行测试。

---

## 四、本地开发命令（推荐）

### `make database`

- **实际执行**：`docker compose -f examples/docker-compose-dev.yml up -d postgres`
- **作用**：仅在后台启动 PostgreSQL + pgvector 容器，端口为 `5432`。
- **适用场景**：
  - 只想单独跑数据库；
  - 想让数据库在会话之间保持运行，避免每次 `make start-all` 都重复启动。

### `make api`

- **实际执行**：`uv run --env-file .env run_api.py`
- **作用**：在宿主机启动 FastAPI 后端服务，端口 `5055`。
- **前提**：PostgreSQL + pgvector 已启动，`.env` 配置正确。

### `make frontend`

- **实际执行**：`cd frontend && npm run dev`
- **作用**：启动 Next.js 开发服务器，端口 `3000`，支持热重载。

### `make worker`（等价于 `make worker-start`）

- **实际执行**：`uv run --env-file .env pg-commands-worker --import-modules commands`
- **作用**：启动 pg_commands (PostgreSQL-backed command queue) 后台 worker，负责执行异步任务（如播客生成）。
- **配套命令**：
  - `make worker-stop`：停止 worker 进程。
  - `make worker-restart`：重启 worker。

### `make start-all`

- **作用**：一键按顺序启动完整开发栈：
  1. `docker compose -f examples/docker-compose-dev.yml up -d postgres`：启动 PostgreSQL + pgvector；
  2. `uv run run_api.py`：启动 API；
  3. `uv run --env-file .env pg-commands-worker --import-modules commands`：启动 worker；
  4. `cd frontend && npm run dev`：启动前端（会阻塞终端）。
- **注意**：
  - 该命令会把 API 和 worker 放到后台，但前端 `npm run dev` 会占用当前终端。
  - 如果 `docker-compose.dev.yml` 不存在，启动数据库的步骤会失败。

### `make stop-all`

- **实际执行**：
  - `pkill -f "next dev"`
  - `pkill -f "pg-commands-worker"`
  - `pkill -f "run_api.py"`
  - `pkill -f "uvicorn api.main:app"`
  - `docker compose down`
- **作用**：停止所有由 `make start-all` 启动的服务和容器。

### `make status`

- **作用**：检查 PostgreSQL + pgvector、API、Worker、Frontend 是否在运行。
- **输出示例**：
  ```text
  📊 Sunrise Note Service Status:
  Database (PostgreSQL + pgvector):
    ✅ Running
  API Backend:
    ✅ Running
  Background Worker:
    ❌ Not running
  Next.js Frontend:
    ✅ Running
  ```

---

## 五、Docker Compose 开发命令

### `make dev`

- **实际执行**：`docker compose -f docker-compose.dev.yml up --build`
- **作用**：使用开发版 Docker Compose 文件构建并启动整个栈。
- **适用场景**：
  - 测试容器化配置；
  - 不希望在宿主机安装 Python/Node 环境。
- **注意**：目前根目录缺少 `docker-compose.dev.yml`，需要从 `examples/docker-compose-dev.yml` 复制或自行创建。

### `make full`

- **实际执行**：`docker compose -f docker-compose.full.yml up --build`
- **作用**：启动完整栈配置。
- **注意**：根目录同样缺少 `docker-compose.full.yml`，实际使用前需确认文件是否存在。

---

## 六、Docker 镜像构建与发布命令

### `make docker-build-local`

- **实际执行**：`docker build -t sunrise-cn/sunrise-note:<version> -t sunrise-cn/sunrise-note:local .`
- **作用**：仅为当前平台构建生产镜像，不推送仓库。
- **产出标签**：
  - `sunrise-cn/sunrise-note:<version>`（`version` 来自 `pyproject.toml`）
  - `sunrise-cn/sunrise-note:local`
- **适用场景**：
  - 修改 Dockerfile 后本地验证；
  - 调试仅生产环境出现的问题。
- **本地运行**：
  ```bash
  docker run -p 5055:5055 -p 3000:3000 sunrise-cn/sunrise-note:local
  ```

### `make docker-push`

- **实际执行**：
  - 准备多平台 builder（`docker buildx`）；
  - 分别为 `linux/amd64` 和 `linux/arm64` 构建标准镜像和单容器镜像；
  - 推送到 Docker Hub 和 GitHub Container Registry（GHCR）。
- **推送标签**：
  - `sunrise-cn/sunrise-note:<version>`
  - `ghcr.io/sunrise-cn/sunrise-note:<version>`
  - `sunrise-cn/sunrise-note:<version>-single`
  - `ghcr.io/sunrise-cn/sunrise-note:<version>-single`
- **是否更新 latest**：**否**。仅推送版本标签，便于先在 staging/production 测试。

### `make docker-push-latest`

- **作用**：在 `docker-push` 的基础上，额外给镜像打上并推送 `v1-latest` / `v1-latest-single` 标签。
- **是否更新 latest**：**是**。
- **适用场景**：版本已在生产环境验证通过，正式提升为 latest。

### `make docker-release`

- **实际执行**：直接依赖 `docker-push-latest`，与其完全等价。
- **作用**：完整发布流程，推送版本标签并更新 latest。

### `make tag`

- **实际执行**：读取 `pyproject.toml` 中的版本号，创建并推送 `v<version>` 的 Git 标签。
- **作用**：确保 Docker 镜像版本与 Git 标签一致，便于追溯。
- **示例**：若 `pyproject.toml` 中版本为 `1.10.0`，则创建标签 `v1.10.0` 并推送到 origin。

---

## 七、代码质量与测试命令

### `make ruff`

- **实际执行**：`ruff check . --fix`
- **作用**：使用 Ruff 对 Python 代码进行 lint 检查，并自动修复可修复的问题。
- **何时运行**：提交代码前。

### `make lint`

- **实际执行**：`uv run python -m mypy .`
- **作用**：使用 mypy 进行静态类型检查。
- **何时运行**：提交代码前，尤其是修改了类型注解或核心逻辑后。

### `uv run pytest tests/`

- **作用**：在 uv 虚拟环境中运行整个测试套件。
- **测试覆盖**：`test_domain.py`、`test_graphs.py`、`test_embedding.py` 等。
- **何时运行**：修复 bug、新增功能或提交 PR 前。

### `make clean-cache`

- **实际执行**：删除 `__pycache__`、`.mypy_cache`、`.ruff_cache`、`.pytest_cache` 以及 `.pyc`、`.pyo`、`.pyd` 文件。
- **作用**：清理 Python 缓存，解决因缓存导致的奇怪行为或导入问题。

---

## 八、前端相关命令

README.dev.zh.md 中提到的前端命令多在 `frontend/` 目录下执行：

| 命令 | 作用 |
|---|---|
| `cd frontend && npm install package-name` | 安装新的前端依赖 |
| `cd frontend && npm run dev` | 启动开发服务器（同 `make frontend`） |
| `cd frontend && npm run build` | 构建生产版本 |
| `cd frontend && npm run lint` | 运行 ESLint |
| `cd frontend && npm run test` | 运行 vitest 测试 |

---

## 九、使用建议与注意事项

### 日常开发推荐流程

```bash
# 首次设置
uv sync
cp .env.example .env
cp .env.example docker.env

# 日常开发
make start-all        # 启动全部服务
# ... 编码 ...
make stop-all         # 结束开发
```

### 环境文件注意事项

- `.env` 用于宿主机直接运行（`make api`、`make worker`、`make start-all`）。
- `docker.env` 用于 Docker Compose 运行（`make dev`、`make full`）。
- 两者内容可能不同，尤其是 `POSTGRES_URL`：
  - `.env`：`POSTGRES_URL=postgresql+asyncpg://postgres:postgres@localhost:5432/sunrise_note`
  - `docker.env`：`POSTGRES_URL=postgresql+asyncpg://sunrise:sunrise@postgres:5432/sunrise_note`

### Docker Compose 文件现状

- `README.dev.zh.md` 和 `Makefile` 均引用了根目录的 `docker-compose.dev.yml` 和 `docker-compose.full.yml`。
- 当前项目根目录下只有 `docker-compose.yml` 和 `examples/docker-compose-dev.yml` 等示例文件。
- 若要使用 `make dev` / `make full`，需要先将对应文件从 `examples/` 复制到项目根目录，或自行创建。

### 发布流程建议

```bash
# 1. 本地测试镜像
make docker-build-local

# 2. 推送版本标签（不更新 latest）
make docker-push

# 3. 在 staging/production 测试推送的版本

# 4. 验证通过后，提升为 latest
make docker-push-latest

# 5. 可选：创建 Git 标签
make tag
```

---

## 十、参考文件

- 开发者指南：`README.dev.zh.md`
- Makefile：`Makefile`
- 环境模板：`.env.example`
- Docker Compose 示例：`examples/docker-compose-dev.yml`
- 项目架构说明：`AGENTS.md`、`CLAUDE.md`（各子目录）
