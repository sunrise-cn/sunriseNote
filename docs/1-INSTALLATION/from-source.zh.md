# 从源码安装

克隆仓库并在本地运行。**面向开发者和贡献者。**

## 前置要求

- **Python 3.11+** - [下载](https://www.python.org/)
- **Node.js 18+** - [下载](https://nodejs.org/)
- **Git** - [下载](https://git-scm.com/)
- **Docker**（用于 SurrealDB）- [下载](https://docker.com/)
- **uv**（Python 包管理器）- `curl -LsSf https://astral.sh/uv/install.sh | sh`
- OpenAI 或类似 API 密钥（或使用免费的 Ollama）

## 快速设置（10 分钟）

### 1. 克隆仓库

```bash
git clone https://github.com/sunrise-cn/sunriseNote.git
cd sunrise-note

# 如果你 fork 了：
git clone https://github.com/YOUR_USERNAME/sunrise-note.git
cd sunrise-note
git remote add upstream https://github.com/sunrise-cn/sunriseNote.git
```

### 2. 安装 Python 依赖

```bash
uv sync
uv pip install python-magic
```

#### 2.1 替代方案：Conda 设置（可选）

如果你更喜欢用 **Conda** 管理环境：

```bash
conda create -n sunrise-note python=3.11 -y
conda activate sunrise-note
conda install -c conda-forge uv nodejs -y
uv sync
```

> **注意**：在 Conda 环境中安装 `uv` 可确保 `make start-all` 和 `make api` 等命令正常工作。

### 3. 启动 SurrealDB

```bash
# 终端 1
make database
# 或：docker compose up surrealdb
```

### 4. 设置环境变量

```bash
cp .env.example .env
# 编辑 .env 并设置：
# SUNRISE_NOTE_ENCRYPTION_KEY=my-secret-key
```

启动应用后，通过浏览器中的 **Manage → Models** UI 配置 AI 提供商。

### 5. 启动 API

```bash
# 终端 2
make api
# 或：uv run --env-file .env uvicorn api.main:app --host 0.0.0.0 --port 5055
```

### 6. 启动 Worker

来源和笔记处理（内容提取、嵌入、洞察）以后台任务形式派发，由**单独的 worker** 进程消费。没有它，所有来源都会卡在 `Source processing status: CommandStatus.NEW`。

```bash
# 终端 3
make worker
# 或：uv run --env-file .env surreal-commands-worker --import-modules commands
```

> `make start-all` 会同时启动 Database + API + Worker + Frontend；上面的步骤单独运行各进程，方便查看每个进程的日志。

### 7. 启动前端

```bash
# 终端 4
cd frontend && npm install && npm run dev
```

### 8. 访问

- **前端**：http://localhost:3000
- **API 文档**：http://localhost:5055/docs
- **数据库**：http://localhost:8000

### 9. 配置 AI 提供商

1. 打开 http://localhost:3000
2. 进入 **Manage** → **Models**
3. 点击 **Add Credential** → 选择提供商 → 粘贴 API 密钥
4. 点击 **Save**，然后 **Test Connection**
5. 点击 **Discover Models** → **Register Models**

---

## 开发工作流

### 代码质量

```bash
# 格式化并 lint Python
make ruff
# 或：ruff check . --fix

# 类型检查
make lint
# 或：uv run python -m mypy .
```

### 运行测试

```bash
uv run pytest tests/
```

### 常用命令

```bash
# 启动所有
make start-all

# 查看 API 文档
open http://localhost:5055/docs

# 检查数据库迁移
# （API 启动时自动运行）

# 清理
make clean
```

---

## 故障排除

### Python 版本太旧

```bash
python --version  # 检查版本
uv sync --python 3.11  # 使用特定版本
```

### npm: command not found

从 https://nodejs.org/ 安装 Node.js

### 数据库连接错误

```bash
docker ps  # 检查 SurrealDB 是否运行
docker logs surrealdb  # 查看日志
```

### 端口 5055 已被占用

```bash
# 使用不同端口
uv run uvicorn api.main:app --port 5056
```

---

## 下一步

1. 阅读 [开发指南](../7-DEVELOPMENT/quick-start.md)
2. 查看 [架构概览](../7-DEVELOPMENT/architecture.md)
3. 查看 [贡献指南](../7-DEVELOPMENT/contributing.md)

---

## 获取帮助

- **Discord**：[社区](https://discord.gg/37XJPXfz2w)
- **Issues**：[GitHub Issues](https://github.com/sunrise-cn/sunriseNote/issues)
