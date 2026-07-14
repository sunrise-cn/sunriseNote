# dev-init.sh 文件详解

> 记录时间：2026-07-02
> 说明：本文档解释项目根目录下 `dev-init.sh` 脚本的作用、执行流程及其中涉及的 Bash 与开发环境知识点。

---

## 一、文件作用

`dev-init.sh` 是一个 **Bash 开发环境启动脚本**，用于在**外部 PostgreSQL + pgvector 已经运行**的前提下，一键启动 Sunrise Note 的其余服务：

1. 同步 Python 依赖（`uv sync`）
2. 安装前端依赖（`npm install`）
3. 后台启动 API 服务（`run_api.py`）
4. 后台启动异步任务 Worker（`pg-commands-worker`）
5. 前台启动 Next.js 前端开发服务器

与 `make start-all` 最大的区别是：**`dev-init.sh` 不自己启动 PostgreSQL + pgvector，而是假设数据库已经在外部运行**（例如通过 Docker 手动启动，或使用远程 PostgreSQL + pgvector）。

---

## 二、逐行解析

### 1. Shebang 与注释

```bash
#!/bin/bash
# Development environment startup for Sunrise Note
# Assumes PostgreSQL + pgvector is already running externally (per .env config)
```

- `#!/bin/bash`：告诉系统使用 `/bin/bash` 解释执行该脚本。
- 注释说明：该脚本假设 PostgreSQL + pgvector 已在外部运行。

### 2. 错误处理

```bash
set -e
```

- **作用**：开启"遇错即退"模式。脚本中任何一条命令返回非零退出码时，整个脚本会立即停止。
- **知识点**：`set -e` 是 Bash 脚本常用的防御性写法，避免前半段失败、后半段继续执行导致更难排查问题。
- **注意**：`set -e` 对管道、条件判断中的命令有一些特殊行为，复杂脚本中通常配合 `set -o pipefail` 使用。

### 3. 检查 PostgreSQL + pgvector 连通性

```bash
POSTGRES_PORT=${POSTGRES_PORT:-5432}
echo "Checking PostgreSQL + pgvector on port $POSTGRES_PORT..."
if ! nc -z localhost "$POSTGRES_PORT" 2>/dev/null; then
  echo "❌ PostgreSQL + pgvector not reachable on port $POSTGRES_PORT. Please start it first."
  exit 1
fi
echo "✅ PostgreSQL + pgvector is running"
```

- `POSTGRES_PORT=${POSTGRES_PORT:-5432}`：
  - **作用**：读取环境变量 `POSTGRES_PORT`，如果未设置则使用默认值 `5432`。
  - **知识点**：`${VAR:-default}` 是 Bash 参数扩展（Parameter Expansion），不会修改变量本身，只影响本次取值。
- `nc -z localhost "$POSTGRES_PORT"`：
  - **作用**：使用 `nc`（netcat）检查本地主机的指定端口是否开放。
  - `-z` 选项表示"零 I/O 模式"，只探测端口，不发送数据。
  - **注意**：脚本默认使用端口 `5432`，与项目默认一致。
- `2>/dev/null`：
  - **作用**：将标准错误重定向到 `/dev/null`，避免 nc 失败时输出冗余错误信息。
- `if ! ...; then ... fi`：
  - **作用**：如果 nc 探测失败，打印错误信息并退出脚本（`exit 1`）。

### 4. 安装 Python 依赖

```bash
echo "Syncing Python dependencies..."
uv sync
```

- `uv sync`：
  - **作用**：根据 `pyproject.toml` 和 `uv.lock` 同步 Python 虚拟环境，安装项目依赖。
  - **前提**：系统已安装 `uv`（Python 包管理器）。

### 5. 安装前端依赖

```bash
echo "Syncing frontend dependencies..."
cd frontend && npm install && cd ..
```

- `cd frontend && npm install && cd ..`：
  - **作用**：进入 `frontend/` 目录执行 `npm install`，安装完成后返回项目根目录。
  - `&&` 表示只有前一条命令成功才执行下一条。
  - **注意**：`cd ..` 在前端目录安装失败时不会执行，但由于前面有 `set -e`，脚本会提前退出。

### 6. 后台启动 API

```bash
echo "Starting API backend (port 5055)..."
uv run --env-file .env run_api.py &
sleep 3
```

- `uv run --env-file .env run_api.py`：
  - **作用**：在 uv 管理的虚拟环境中运行 `run_api.py`，并加载 `.env` 中的环境变量。
  - `run_api.py` 是项目的 API 启动入口。
- `&`：
  - **作用**：将命令放到后台执行，脚本继续向下执行。
- `sleep 3`：
  - **作用**：等待 3 秒，让 API 完成初始化，再启动 worker。

### 7. 后台启动 Worker

```bash
echo "Starting background worker..."
uv run --env-file .env pg-commands-worker --import-modules commands &
sleep 2
```

- `pg-commands-worker --import-modules commands`：
  - **作用**：启动 `pg_commands (PostgreSQL-backed command queue)` 异步任务 worker，并加载 `commands/` 模块中的任务定义。
  - Worker 负责执行耗时较长的异步操作，例如播客生成。
- `sleep 2`：等待 worker 初始化。

### 8. 前台启动前端

```bash
echo "Starting Next.js frontend (port 3000)..."
echo ""
echo "✅ All services starting!"
echo "  Frontend: http://localhost:3000"
echo "  API:      http://localhost:5055"
echo "  API Docs: http://localhost:5055/docs"
echo ""
cd frontend && npm run dev
```

- `cd frontend && npm run dev`：
  - **作用**：启动 Next.js 开发服务器，监听端口 `3000`。
  - 该命令在前台运行，会占用终端；按 `Ctrl+C` 可停止前端。
  - 由于前面有 `set -e`，如果前端启动失败，脚本会退出。

---

## 三、涉及知识点总结

| 知识点 | 说明 |
|---|---|
| Bash Shebang | `#!/bin/bash` 指定解释器 |
| `set -e` | 遇错即退，提升脚本健壮性 |
| 参数扩展 | `${VAR:-default}` 设置默认值 |
| 进程后台执行 | `&` 将进程放入后台 |
| 端口探测 | `nc -z` 使用 netcat 检测端口是否开放 |
| 重定向 | `2>/dev/null` 隐藏错误输出 |
| 条件判断 | `if ! command; then ... fi` |
| uv | Python 包管理与虚拟环境工具 |
| npm | Node.js 包管理器 |
| PostgreSQL + pgvector | 项目使用的图数据库 |
| pg_commands (PostgreSQL-backed command queue) | 项目使用的异步任务队列框架 |

---

## 四、与 `make start-all` 的区别

| 对比项 | `dev-init.sh` | `make start-all` |
|---|---|---|
| 启动 PostgreSQL + pgvector | ❌ 不启动，要求已外部运行 | ✅ 通过 `docker compose` 启动 |
| 默认 PostgreSQL + pgvector 端口 | `5432`（可通过环境变量覆盖） | `5432`（由 docker-compose 决定） |
| 安装依赖 | 会执行 `uv sync` 和 `npm install` | 不自动安装依赖 |
| 前端运行方式 | 前台，占用终端 | 前台，占用终端 |
| API/Worker 运行方式 | 后台 | 后台 |
| 使用场景 | 数据库单独管理时使用 | 从零开始一键启动完整环境 |

---

## 五、使用建议

### 适用场景

- 你已经用自己喜欢的方式启动了 PostgreSQL + pgvector（例如用 Docker Desktop 单独运行）。
- 你想让 PostgreSQL + pgvector 在多个开发会话之间保持稳定，不想每次 `make start-all` 都重启数据库。
- 你的 PostgreSQL + pgvector 监听在 `5432` 端口，或者你愿意通过环境变量指定端口：
  ```bash
  POSTGRES_PORT=5432 ./dev-init.sh
  ```

### 不适用场景

- 你完全没有启动 PostgreSQL + pgvector，应该使用 `make database` 或 `make start-all`。
- 你只想测试 Docker 化部署，应该使用 `make dev` 或 `make full`。

### 停止服务

`dev-init.sh` 没有提供停止脚本。停止时可以：

```bash
# 停止前端：在运行 dev-init.sh 的终端按 Ctrl+C

# 停止 API 和 Worker
pkill -f "run_api.py"
pkill -f "pg-commands-worker"

# 或者使用 Makefile 的 stop-all（也会停止 Docker 容器）
make stop-all
```

---

## 六、参考文件

- `dev-init.sh`：脚本本体
- `Makefile`：`make start-all` 等命令定义
- `README.dev.zh.md`：开发者指南
- `.env.example`：环境变量模板
