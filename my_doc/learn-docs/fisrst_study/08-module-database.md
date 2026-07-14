# Database 模块

> **说明**：本文档基于项目早期采用 SurrealDB 时编写，当前项目已迁移至 PostgreSQL + pgvector。文中涉及的 SurrealDB 具体命令与端口等内容仅作历史参考。


## 1. 模块定位

Database 模块位于 `sunrise_note/database/`，是 Sunrise Note 的 **PostgreSQL + pgvector 数据访问层**。它提供：

- 异步数据库连接管理。
- 通用 CRUD 与图关系操作。
- 数据库模式迁移管理。
- 工具函数（UUID primary key 解析、类型转换）。

---

## 2. 目录结构

```
sunrise_note/database/
├── repository.py               # CRUD、连接、工具函数
├── async_migrate.py            # 异步迁移管理
├── migrate.py                  # 同步迁移包装（兼容旧代码）
├── migrations_pg/versions/     # Alembic 迁移脚本
│   ├── 001_baseline_schema.py
│   ├── 002_...
│   └── ..._downgrade.py
└── CLAUDE.md                   # 架构说明
```

---

## 3. `repository.py`

### 3.1 连接管理

#### `get_database_url()`

解析数据库 URL：

- 优先 `POSTGRES_URL`。
- 兼容旧版 `POSTGRES_HOST` + `POSTGRES_PORT`。

#### `get_database_password()`

- 优先 `POSTGRES_PASSWORD`。
- 兼容旧版 `POSTGRES_PASSWORD`。

#### `db_connection()`

异步上下文管理器：

```python
async with db_connection() as db:
    result = await db.query(...)
```

职责：

- 打开 `asyncpg / SQLAlchemy` 连接。
- 登录（signin）。
- 选择 namespace 和 database。
- 退出时关闭连接。

**注意**：每个 `repo_*` 操作独立打开/关闭连接，没有连接池。

### 3.2 CRUD 操作

| 函数 | 说明 |
|------|------|
| `repo_query(query_str, vars)` | 执行原始 SQL |
| `repo_create(table, data)` | 插入单条记录，自动加时间戳 |
| `repo_insert(table, data_list, ignore_duplicates)` | 批量插入 |
| `repo_upsert(table, id, data, add_timestamp)` | MERGE 创建或更新 |
| `repo_update(table, id, data)` | 更新记录，自动加 `updated` |
| `repo_delete(record_id)` | 删除记录 |
| `repo_relate(source, relationship, target, data)` | 创建图关系 |

### 3.3 工具函数

| 函数 | 说明 |
|------|------|
| `parse_record_ids(obj)` | 递归将 UUID primary key 转为字符串 |
| `ensure_record_id(value)` | 将字符串或 UUID primary key 统一为 UUID primary key |

---

## 4. `async_migrate.py`

### 4.1 核心类

#### `AsyncMigration`

单个迁移包装：

- `from_file(path)`：加载 Alembic 迁移脚本，去除注释和空白。
- `run(bump=True/False)`：执行 SQL，成功后更新版本。

#### `AsyncMigrationRunner`

迁移执行器：

- `run_all()`：执行所有待执行迁移。
- `run_one_up()`：执行下一个迁移。
- `run_one_down()`：回滚最新迁移。

#### `AsyncMigrationManager`

迁移管理器：

- 硬编码加载 15 个 up/down 迁移文件。
- `get_current_version()`：查询 `alembic_version` 表最大版本。
- `needs_migration()`：检查是否需要迁移。
- `run_migration_up()`：执行所有待执行迁移。

### 4.2 版本追踪

- 使用 `alembic_version` 表记录已应用版本。
- `bump_version()`：插入新版本记录。
- `lower_version()`：删除最新记录（回滚）。

### 4.3 关键迁移

- 迁移 11-12：添加 Credential 系统。
- 迁移 13：添加 Model-Credential 关联。
- 迁移 14：添加 Podcast Model Registry 字段。
- 迁移 15：添加 Credential `config` 对象。

---

## 5. `migrate.py`

同步包装器：

- `MigrationManager` 包装 `AsyncMigrationManager`。
- 使用 `asyncio.run()` 将异步方法转为同步。
- 供旧代码或命令行脚本使用。

---

## 6. 数据库 Schema 概览

### 6.1 主要表

| 表名 | 说明 |
|------|------|
| `notebook` | 笔记本 |
| `source` | 来源内容 |
| `note` | 笔记 |
| `source_insight` | 来源洞察 |
| `chat_session` | 聊天会话 |
| `credential` | AI 凭证 |
| `model` | AI 模型 |
| `default_models` | 默认模型配置（单例） |
| `content_settings` | 内容处理设置（单例） |
| `default_prompts` | 默认提示词（单例） |
| `transformation` | 内容转换定义 |
| `speaker_profile` | 播客说话人配置 |
| `episode_profile` | 播客剧集配置 |
| `podcast_episode` | 播客剧集记录 |
| `alembic_version` | 迁移版本记录 |

### 6.2 关系

| 关系名 | 方向 | 含义 |
|--------|------|------|
| `reference` | Source → Notebook | 来源属于笔记本 |
| `artifact` | Note → Notebook | 笔记属于笔记本 |
| `refers_to` | ChatSession → Notebook | 聊天会话关联笔记本 |

### 6.3 向量字段

- `source.embedding`
- `note.embedding`
- `source_insight.embedding`

用于语义搜索。

---

## 7. 关键设计模式

| 模式 | 说明 |
|------|------|
| 异步优先 | 所有操作使用 `asyncpg` |
| 连接 per 操作 | 每个 CRUD 操作独立连接，适合无状态 API |
| 自动时间戳 | `repo_create`/`repo_update` 自动管理 `created`/`updated` |
| UUID primary key 多态 | 函数接受字符串或 UUID primary key |
| 优雅降级 | 迁移查询遇到表不存在视为版本 0 |

---

## 8. 重要注意事项

- 无连接池，高并发下可能成为瓶颈。
- 迁移文件需硬编码到 `AsyncMigrationManager.__init__`，不是自动发现。
- `repo_update()` 同时接受 `table:id` 字符串和完整 UUID primary key。
- `repo_create()` 会覆盖传入的 `created` 时间戳，无法保留原始时间。
- 事务冲突引发的 `RuntimeError` 在 DEBUG 级别记录，避免日志刷屏。

---

## 9. 使用示例

```python
from sunrise_note.database.repository import repo_create, repo_query, repo_update

# 创建记录
record = await repo_create("notebook", {"name": "Research"})

# 查询
results = await repo_query(
    "SELECT * FROM notebook WHERE name = :name",
    {"name": "Research"}
)

# 更新
await repo_update("notebook", record["id"], {"name": "Updated Research"})

# 创建关系
await repo_relate(source_id, "reference", notebook_id)
```

---

## 10. 启动时的迁移

`api/main.py` 的 lifespan 启动事件：

```python
migration_manager = AsyncMigrationManager()
if await migration_manager.needs_migration():
    await migration_manager.run_migration_up()
```

迁移失败会阻止 API 启动（fail-fast）。

---

## 11. 与其他模块的关系

- **Domain**：所有业务模型通过 `repository.py` 持久化。
- **API**： lifespan 启动时运行迁移。
- **Commands**：后台任务也使用 `repo_*` 更新状态。
- **AI**：不直接使用，但 `Model`、`Credential` 记录存储在 PostgreSQL + pgvector 中。
- **Graphs**：图节点不直接访问数据库，通过 Domain 模型间接使用。
