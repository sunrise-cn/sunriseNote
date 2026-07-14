# Makefile 详解

> 记录时间：2026-07-02
> 说明：本文档逐段解释项目根目录下 `Makefile` 的定义、各目标命令的作用，以及其中涉及的 Makefile、Docker、Git 等知识点。

---

## 一、文件作用

`Makefile` 是 `make` 工具的配置文件，用于把 Sunrise Note 项目开发中常用的复杂命令封装成简单的目标名。

通过 `make <target>`，开发者可以快速执行：

- 启动/停止开发服务（`make start-all`、`make stop-all`）
- 代码检查（`make ruff`、`make lint`）
- Docker 镜像构建与发布（`make docker-build-local`、`make docker-push`）
- 文档导出、缓存清理等辅助任务

---

## 二、Makefile 基础知识

| 概念 | 说明 |
|---|---|
| target（目标） | `make` 命令后跟随的名字，例如 `api`、`docker-push` |
| prerequisites（依赖） | target 冒号后的其他 target 或文件，表示执行前需要先满足的条件 |
| recipe（配方） | target 下方以 **Tab 缩进** 的命令行 |
| `.PHONY` | 声明某些 target 不对应真实文件，避免与同名文件冲突 |
| 变量 | 用 `VAR := value` 或 `VAR = value` 定义，调用时用 `$(VAR)` |
| 命令抑制 | 在命令前加 `@`，执行时不显示命令本身 |
| shell 命令 | 用 `$(shell ...)` 执行 shell 命令并获取输出 |

> **注意**：Makefile 的 recipe 命令必须**使用 Tab 缩进**，不能用空格，否则 make 会报错。

---

## 三、逐段解析

### 1. 伪目标声明

```makefile
.PHONY: run frontend check ruff database lint api start-all stop-all status clean-cache worker worker-start worker-stop worker-restart
.PHONY: docker-buildx-prepare docker-buildx-clean docker-buildx-reset
.PHONY: docker-push docker-push-latest docker-release docker-build-local tag export-docs
```

- **作用**：声明这些 target 不是真实文件，即使目录中存在同名文件，也应该执行对应的命令。
- **知识点**：`.PHONY` 是 Makefile 的标准指令，常用于 `clean`、`install`、`run` 等不生成文件的 target。

### 2. 变量定义

```makefile
# Get version from pyproject.toml
VERSION := $(shell grep -m1 version pyproject.toml | cut -d'"' -f2)

# Image names for both registries
DOCKERHUB_IMAGE := sunrise-cn/sunrise-note
GHCR_IMAGE := ghcr.io/sunrise-cn/sunrise-note

# Build platforms
PLATFORMS := linux/amd64,linux/arm64
```

- `VERSION`：
  - 通过 `$(shell ...)` 执行 shell 命令，从 `pyproject.toml` 中提取版本号。
  - `grep -m1 version pyproject.toml`：查找第一行包含 `version` 的行。
  - `cut -d'"' -f2`：以双引号为分隔符，取第二个字段，即版本号字符串。
- `DOCKERHUB_IMAGE` / `GHCR_IMAGE`：分别定义 Docker Hub 和 GitHub Container Registry 的镜像名。
- `PLATFORMS`：定义多平台构建的目标架构，支持 `linux/amd64`（x86）和 `linux/arm64`（ARM，如 Apple Silicon、云服务器 ARM 实例）。

### 3. 本地开发目标

#### `database`

```makefile
database:
	docker compose -f examples/docker-compose-dev.yml up -d postgres
```

- **作用**：在后台启动 `PostgreSQL + pgvector` 容器。
- `-d`：后台运行（detached 模式）。

#### `run` / `frontend`

```makefile
run:
	@echo "⚠️  Warning: Starting frontend only. For full functionality, use 'make start-all'"
	cd frontend && npm run dev

frontend:
	cd frontend && npm run dev
```

- **作用**：启动前端开发服务器。
- `run` 会额外提示用户应该使用 `make start-all` 以获得完整功能。
- `@` 抑制命令回显，只显示输出内容。

#### `api`

```makefile
api:
	uv run --env-file .env run_api.py
```

- **作用**：在 uv 虚拟环境中启动 API，并加载 `.env`。

### 4. 代码质量目标

#### `lint`

```makefile
lint:
	uv run python -m mypy .
```

- **作用**：使用 mypy 对当前目录进行静态类型检查。

#### `ruff`

```makefile
ruff:
	ruff check . --fix
```

- **作用**：使用 Ruff 进行 Python lint 检查，并自动修复可修复的问题。

### 5. Docker Buildx 相关目标

#### `docker-buildx-prepare`

```makefile
docker-buildx-prepare:
	@docker buildx inspect multi-platform-builder >/dev/null 2>&1 || \
		docker buildx create --use --name multi-platform-builder --driver docker-container
	@docker buildx use multi-platform-builder
```

- **作用**：检查是否存在名为 `multi-platform-builder` 的 Docker Buildx builder，不存在则创建并使用它。
- **知识点**：
  - Docker Buildx 是 Docker 的增强构建工具，支持多平台构建、缓存优化等。
  - `--driver docker-container`：使用容器作为构建环境，这是支持多平台构建的必要条件。
  - `|| \`：命令续行，表示如果左侧命令失败，则执行右侧命令。
  - `>/dev/null 2>&1`：隐藏命令的标准输出和标准错误。

#### `docker-buildx-clean`

```makefile
docker-buildx-clean:
	@echo "🧹 Cleaning up buildx builders..."
	@docker buildx rm multi-platform-builder 2>/dev/null || true
	@docker ps -a | grep buildx_buildkit | awk '{print $$1}' | xargs -r docker rm -f 2>/dev/null || true
	@echo "✅ Buildx cleanup complete!"
```

- **作用**：删除 buildx builder 及其相关的 buildkit 容器。
- **知识点**：
  - `awk '{print $$1}'`：`$$` 在 Makefile 中表示单个 `$`，用于获取容器 ID。
  - `xargs -r docker rm -f`：将容器 ID 作为参数传递给 `docker rm -f` 强制删除。
  - `|| true`：即使命令失败，也继续执行，避免中断目标。

#### `docker-buildx-reset`

```makefile
docker-buildx-reset: docker-buildx-clean docker-buildx-prepare
	@echo "✅ Buildx reset complete!"
```

- **作用**：先清理再重新创建 buildx builder。
- **知识点**：`docker-buildx-reset` 依赖于 `docker-buildx-clean` 和 `docker-buildx-prepare`，会先执行这两个目标。

### 6. Docker 镜像构建与发布目标

#### `docker-build-local`

```makefile
docker-build-local:
	@echo "🔨 Building production image locally ($(shell uname -m))..."
	docker build \
		-t $(DOCKERHUB_IMAGE):$(VERSION) \
		-t $(DOCKERHUB_IMAGE):local \
		.
	@echo "✅ Built $(DOCKERHUB_IMAGE):$(VERSION) and $(DOCKERHUB_IMAGE):local"
	@echo "Run with: docker run -p 5055:5055 -p 3000:3000 $(DOCKERHUB_IMAGE):local"
```

- **作用**：为当前平台构建生产镜像，不推送仓库。
- **生成标签**：
  - `sunrise-cn/sunrise-note:<version>`
  - `sunrise-cn/sunrise-note:local`
- `$(shell uname -m)`：显示当前机器架构（如 `arm64`、`x86_64`）。

#### `docker-push`

```makefile
docker-push: docker-buildx-prepare
	@echo "📤 Building and pushing version $(VERSION) to both registries..."
	@echo "🔨 Building regular image..."
	docker buildx build --pull \
		--platform $(PLATFORMS) \
		--progress=plain \
		-t $(DOCKERHUB_IMAGE):$(VERSION) \
		-t $(GHCR_IMAGE):$(VERSION) \
		--push \
		.
	@echo "🔨 Building single-container image..."
	docker buildx build --pull \
		--platform $(PLATFORMS) \
		--progress=plain \
		-f Dockerfile.single \
		-t $(DOCKERHUB_IMAGE):$(VERSION)-single \
		-t $(GHCR_IMAGE):$(VERSION)-single \
		--push \
		.
```

- **作用**：
  - 先确保 buildx builder 已准备好。
  - 分别为标准版（`Dockerfile`）和单容器版（`Dockerfile.single`）构建镜像。
  - 同时推送到 Docker Hub 和 GHCR。
- **关键参数**：
  - `--platform $(PLATFORMS)`：多平台构建。
  - `--pull`：构建前拉取最新基础镜像。
  - `--progress=plain`：输出详细构建日志。
  - `--push`：构建完成后直接推送。
- **是否更新 latest**：否。

#### `docker-push-latest`

```makefile
docker-push-latest: docker-buildx-prepare
	...
	-t $(DOCKERHUB_IMAGE):v1-latest \
	-t $(GHCR_IMAGE):v1-latest \
	...
```

- **作用**：在推送版本标签的同时，额外推送 `v1-latest` 和 `v1-latest-single` 标签。
- **是否更新 latest**：是。

#### `docker-release`

```makefile
docker-release: docker-push-latest
	@echo "✅ Full release complete for version $(VERSION)"
```

- **作用**：等同于 `docker-push-latest`，表示完整发布流程完成。

### 7. Git 标签目标

```makefile
tag:
	@version=$$(grep '^version = ' pyproject.toml | sed 's/version = "\(.*\)"/\1/'); \
	echo "Creating tag v$$version"; \
	git tag "v$$version"; \
	git push origin "v$$version"
```

- **作用**：读取 `pyproject.toml` 中的版本号，创建并推送 Git 标签。
- **知识点**：
  - `$$` 在 Makefile 中表示单个 `$`。
  - `; \` 用于将多行 shell 命令连接成一行执行。
  - `sed 's/version = "\(.*\)"/\1/'`：提取双引号中的版本号。

### 8. Docker Compose 开发目标

```makefile
dev:
	docker compose -f docker-compose.dev.yml up --build 

full:
	docker compose -f docker-compose.full.yml up --build 
```

- `make dev`：使用 `docker-compose.dev.yml` 构建并启动开发栈。
- `make full`：使用 `docker-compose.full.yml` 构建并启动完整栈。
- **注意**：当前项目根目录下**没有** `docker-compose.dev.yml` 和 `docker-compose.full.yml`，实际使用前需要从 `examples/` 目录复制或自行创建。

### 9. Worker 管理目标

```makefile
worker: worker-start

worker-start:
	@echo "Starting pg_commands (PostgreSQL-backed command queue) worker..."
	uv run --env-file .env pg-commands-worker --import-modules commands

worker-stop:
	@echo "Stopping pg_commands (PostgreSQL-backed command queue) worker..."
	pkill -f "pg-commands-worker" || true

worker-restart: worker-stop
	@sleep 2
	@$(MAKE) worker-start
```

- `worker`：默认 target，等价于 `worker-start`。
- `worker-start`：启动异步任务 worker。
- `worker-stop`：通过 `pkill` 停止 worker 进程。
- `worker-restart`：先停止，等待 2 秒，再启动。
- `$(MAKE)`：递归调用 make，推荐使用这种方式而不是直接写 `make`。

### 10. 服务管理目标

#### `start-all`

```makefile
start-all:
	@echo "🚀 Starting Sunrise Note (Database + API + Worker + Frontend)..."
	@echo "📊 Starting PostgreSQL + pgvector..."
	@docker compose -f examples/docker-compose-dev.yml up -d postgres
	@sleep 3
	@echo "🔧 Starting API backend..."
	@uv run run_api.py &
	@sleep 3
	@echo "⚙️ Starting background worker..."
	@uv run --env-file .env pg-commands-worker --import-modules commands &
	@sleep 2
	@echo "🌐 Starting Next.js frontend..."
	@echo "✅ All services started!"
	@echo "📱 Frontend: http://localhost:3000"
	@echo "🔗 API: http://localhost:5055"
	@echo "📚 API Docs: http://localhost:5055/docs"
	cd frontend && npm run dev
```

- **作用**：一键启动数据库、API、Worker 和前端。
- **流程**：
  1. 启动 PostgreSQL + pgvector（依赖 `docker-compose.dev.yml`）
  2. 等待 3 秒
  3. 后台启动 API
  4. 等待 3 秒
  5. 后台启动 Worker
  6. 等待 2 秒
  7. 前台启动前端（阻塞终端）
- **注意**：如果 `docker-compose.dev.yml` 不存在，第一步会失败。

#### `stop-all`

```makefile
stop-all:
	@echo "🛑 Stopping all Sunrise Note services..."
	@pkill -f "next dev" || true
	@pkill -f "pg-commands-worker" || true
	@pkill -f "run_api.py" || true
	@pkill -f "uvicorn api.main:app" || true
	@docker compose -f examples/docker-compose-dev.yml down
	@echo "✅ All services stopped!"
```

- **作用**：停止前端、worker、API 进程，并停止 Docker Compose 容器。
- `|| true`：防止某个进程不存在时命令失败中断。

#### `status`

```makefile
status:
	@echo "📊 Sunrise Note Service Status:"
	@echo "Database (PostgreSQL + pgvector):"
	@docker compose -f examples/docker-compose-dev.yml ps postgres 2>/dev/null || echo "  ❌ Not running"
	@echo "API Backend:"
	@pgrep -f "run_api.py\|uvicorn api.main:app" >/dev/null && echo "  ✅ Running" || echo "  ❌ Not running"
	@echo "Background Worker:"
	@pgrep -f "pg-commands-worker" >/dev/null && echo "  ✅ Running" || echo "  ❌ Not running"
	@echo "Next.js Frontend:"
	@pgrep -f "next dev" >/dev/null && echo "  ✅ Running" || echo "  ❌ Not running"
```

- **作用**：检查数据库、API、Worker、前端是否运行。
- **知识点**：
  - `pgrep -f "pattern"`：按完整命令行匹配进程。
  - `pattern1\|pattern2`：匹配多个模式，其中 `\|` 在 Makefile 中代表 `|`。

### 11. 文档导出与清理目标

#### `export-docs`

```makefile
export-docs:
	@echo "📚 Exporting documentation..."
	@uv run python scripts/export_docs.py
	@echo "✅ Documentation export complete!"
```

- **作用**：运行 `scripts/export_docs.py` 导出文档。

#### `clean-cache`

```makefile
clean-cache:
	@echo "🧹 Cleaning cache directories..."
	@find . -name "__pycache__" -type d -exec rm -rf {} + 2>/dev/null || true
	@find . -name ".mypy_cache" -type d -exec rm -rf {} + 2>/dev/null || true
	@find . -name ".ruff_cache" -type d -exec rm -rf {} + 2>/dev/null || true
	@find . -name ".pytest_cache" -type d -exec rm -rf {} + 2>/dev/null || true
	@find . -name "*.pyc" -type f -delete 2>/dev/null || true
	@find . -name "*.pyo" -type f -delete 2>/dev/null || true
	@find . -name "*.pyd" -type f -delete 2>/dev/null || true
	@echo "✅ Cache directories cleaned!"
```

- **作用**：清理 Python 相关的缓存文件和目录。
- **注意**：`rm -rf` 和 `find` 组合使用时要小心，确保搜索范围正确。

---

## 四、涉及知识点总结

| 知识点 | 说明 |
|---|---|
| Makefile 语法 | target、prerequisite、recipe、变量、伪目标 |
| Tab 缩进 | recipe 命令必须使用 Tab，不能用空格 |
| `@` 抑制回显 | 不显示命令本身 |
| `$(shell ...)` | 在 Makefile 中执行 shell 命令 |
| `$$` 转义 | Makefile 中 `$` 需要写成 `$$` |
| Docker | `docker build`、`docker run`、`docker compose` |
| Docker Buildx | 多平台镜像构建、`docker buildx create` |
| 多平台构建 | `linux/amd64`、`linux/arm64` |
| Git 标签 | `git tag`、`git push origin` |
| Bash 命令 | `pkill`、`pgrep`、`find`、`awk`、`xargs` |
| uv | Python 包管理与虚拟环境 |
| npm | Node.js 包管理 |

---

## 五、使用建议与注意事项

### 日常开发推荐

```bash
# 首次启动
make database      # 保持数据库长期运行
make start-all     # 启动 API + Worker + 前端

# 结束开发
# 在前端终端按 Ctrl+C，然后
make stop-all
```

### 发布镜像推荐流程

```bash
# 1. 本地验证
make docker-build-local

# 2. 推送版本标签
make docker-push

# 3. 验证通过后发布 latest
make docker-release

# 4. 可选：创建 Git 标签
make tag
```

### 当前注意事项

- `make dev` 和 `make full` 依赖的 `docker-compose.dev.yml` 和 `docker-compose.full.yml` 目前不在项目根目录，需要从 `examples/` 复制或自行创建。
- `make start-all` 也依赖 `docker-compose.dev.yml` 来启动数据库。
- `make stop-all` 会调用 `docker compose down`（不带 `-f`），默认使用 `docker-compose.yml`，会停止根目录默认 Compose 栈中的所有服务。

---

## 六、参考文件

- `Makefile`：配置本体
- `dev-init.sh`：另一种开发启动脚本
- `README.dev.zh.md`：开发者指南
- `Dockerfile` / `Dockerfile.single`：Docker 镜像构建文件
- `docker-compose.yml`：默认 Docker Compose 配置
- `examples/docker-compose-dev.yml`：开发版 Docker Compose 示例
- `pyproject.toml`：版本号来源
