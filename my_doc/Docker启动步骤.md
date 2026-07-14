# Sunrise Note Docker 启动步骤

> 记录时间：2026-07-01
> 当前分支：`explore/project-run`
> 启动方式：Docker Compose（使用项目根目录 `docker-compose.yml`）

---

## 环境信息

- **Docker 版本**：24.0.7
- **Docker Compose 版本**：v2.23.3-desktop.2
- **操作系统**：macOS（Docker Desktop）
- **项目目录**：`/Users/joshua/Documents/项目/sunrise-note-1.10.0`

---

## 启动前准备

### 1. 确认 Docker 已安装并运行

```bash
docker --version
docker compose version
docker info
```

确保 Docker Desktop（或 Docker Engine）正在运行。

### 2. 复制环境变量文件

```bash
cp .env.example .env
```

### 3. 修改加密密钥（必须）

编辑 `.env`，将默认密钥改为自己的密钥：

```bash
# 修改前
SUNRISE_NOTE_ENCRYPTION_KEY=change-me-to-a-secret-string

# 修改后（示例）
SUNRISE_NOTE_ENCRYPTION_KEY=sunrise-note-secret-key-2026
```

> **注意**：此密钥用于加密数据库中存储的 AI 提供商 API 密钥，丢失后无法解密已有凭证。

---

## 启动步骤

### 第一步：拉取镜像

```bash
docker compose pull
```

**本次启动实际情况**：
- 镜像来源为官方 Docker Hub（`pgvector/pgvector:pg17`、`sunrise-cn/sunrise-note:v1-latest`）
- 当前网络环境可直接下载，未出现超时或失败
- 因此**没有使用国内镜像源**

如果下载缓慢或失败，可使用国内镜像源。参考下面的「国内镜像源配置」。

### 第二步：启动容器

```bash
docker compose up -d
```

**输出示例**：
```text
[+] Running 3/3
 ✔ Network sunrise-note-1100_default        Created
 ✔ Container sunrise-note-1100-postgres-1  Started
 ✔ Container sunrise-note-1100-sunrise_note-1  Started
```

### 第三步：等待服务初始化

首次启动需要约 15-30 秒，API 会自动运行数据库迁移。等待后检查状态：

```bash
# 查看容器状态
docker compose ps

# 检查 API 健康状态
curl http://localhost:5055/health

# 检查前端是否可访问
curl -s -o /dev/null -w "%{http_code}" http://localhost:8502
```

**预期结果**：
- `docker compose ps` 显示两个容器均为 `Up`
- `/health` 返回 `{"status":"healthy"}`
- 前端返回 HTTP `307`（重定向到登录页，属于正常）

### 第四步：查看日志确认迁移成功

```bash
docker compose logs --tail=50 sunrise_note
```

**关键日志**：
```text
INFO  - Current database version: 0
WARNING - Database migrations are pending. Running migrations...
INFO  - Running migration 1
...
INFO  - Running migration 15
SUCCESS - Migrations completed successfully. Database is now at version 15
SUCCESS - API initialization completed successfully
INFO  - Application startup complete.
INFO  - Uvicorn running on http://0.0.0.0:5055
```

---

## 访问地址

服务启动后，可通过以下地址访问：

| 服务 | URL | 说明 |
|---|---|---|
| Web UI | http://localhost:8502 | 前端界面 |
| REST API | http://localhost:5055 | 后端 API |
| API 文档 | http://localhost:5055/docs | FastAPI Swagger UI |
| PostgreSQL + pgvector | http://localhost:5432 | 数据库（默认无 UI） |

---

## 常用运维命令

```bash
# 停止服务
docker compose down

# 停止并删除数据卷（慎用）
docker compose down -v

# 查看实时日志
docker compose logs -f

# 查看 sunrise_note 日志
docker compose logs -f sunrise_note

# 查看 PostgreSQL + pgvector 日志
docker compose logs -f postgres

# 重启服务
docker compose restart
```

---

## 国内镜像源配置（备用）

如果 Docker Hub 下载缓慢或失败，可配置国内镜像源。

### 方式一：配置 Docker 全局镜像（推荐）

编辑 Docker Desktop 设置 → Docker Engine，添加 registry mirrors：

```json
{
  "registry-mirrors": [
    "https://docker.mirrors.ustc.edu.cn",
    "https://hub-mirror.c.163.com",
    "https://mirror.baidubce.com"
  ]
}
```

保存并重启 Docker Desktop。

### 方式二：修改 docker-compose.yml 使用镜像前缀

创建 `docker-compose.override.yml`：

```yaml
services:
  postgres:
    image: docker.mirrors.ustc.edu.cn/pgvector/pgvector:pg17
  sunrise_note:
    image: docker.mirrors.ustc.edu.cn/sunrise-cn/sunrise-note:v1-latest
```

然后重新拉取：

```bash
docker compose pull
docker compose up -d
```

> 镜像前缀需根据实际可用镜像源调整。如果某个镜像源没有对应镜像，尝试其他源。

---

## 首次使用配置

启动后，还需要在 UI 中配置 AI 提供商才能使用核心功能：

1. 打开 http://localhost:8502
2. 进入 **Manage → Models**
3. 点击 **Add Credential**
4. 选择提供商（OpenAI、Anthropic、Google、Groq 等）
5. 粘贴 API 密钥，点击 **Save**
6. 点击 **Test Connection** 测试连接
7. 点击 **Discover Models → Register Models**
8. 在 **Default Model Assignments** 中设置默认模型

> 如果不配置 AI 提供商，聊天、搜索、转换、播客等功能无法使用，但系统本身可以正常启动。

---

## 本次启动遇到的问题

### 问题 1：播客 profile 迁移警告

**日志**：
```text
WARNING - No credential found for provider 'openai'. Cannot auto-create model 'gpt-5-mini'. Profile needs manual migration.
```

**原因**：系统内置的播客 episode/speaker profile 默认依赖 OpenAI 模型，但尚未配置 OpenAI 凭证。

**处理**：属于正常现象，不影响系统启动。后续在 UI 中配置 OpenAI 凭证后，可手动迁移或使用默认模板。

---

## 验证清单

- [x] Docker 和 Docker Compose 已安装
- [x] `.env` 文件已创建并配置加密密钥
- [x] 镜像拉取成功
- [x] 容器启动成功
- [x] 数据库迁移完成（version 15）
- [x] API `/health` 返回 healthy
- [x] 前端端口 8502 可访问
- [ ] 已配置 AI 提供商（可选，但影响功能使用）

---

## 下一步建议

1. 在浏览器中打开 http://localhost:8502 确认界面正常
2. 配置至少一个 AI 提供商（OpenAI/Anthropic/Google/Groq）
3. 创建第一个笔记本并添加来源测试核心功能
4. 如需本地离线使用，参考 `examples/docker-compose-ollama.yml` 配置 Ollama
