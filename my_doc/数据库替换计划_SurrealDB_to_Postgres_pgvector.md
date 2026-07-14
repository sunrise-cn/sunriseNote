# Sunrise Note 数据库替换计划：旧版 SurrealDB → PostgreSQL + pgvector

> 目标：将后端数据库从 旧版 SurrealDB 迁移到 PostgreSQL（含 pgvector 扩展），保留现有业务功能、API 契约和前端体验。本文档包含现状分析、分阶段实施计划、技术方案、风险与回滚策略、验证方式。
>
> 作者：Kimi Code CLI
> 日期：2026-07-02

---

## 1. 项目背景与目标

### 1.1 背景

当前 Sunrise Note 使用 **旧版 SurrealDB** 作为核心数据库，利用其：

- 图关系（`RELATE` / `in` / `out`）
- 内置向量存储与 `vector::similarity::cosine`
- BM25 全文索引（`search::score`、`search::highlight`）
- SQL 查询语法
- `pg_commands` 异步任务队列（同样依赖 旧版 SurrealDB）

### 1.2 目标

将数据库替换为 **PostgreSQL + pgvector**，实现：

- 使用 PostgreSQL 原生表 + 外键表达图关系
- 使用 `pgvector` 扩展的 `vector` 类型与 `<=>` 余弦距离算子实现语义搜索
- 使用 PostgreSQL `tsvector` / `ts_rank_cd` / `ts_headline` 实现全文搜索
- 使用 Alembic（或等价工具）替代旧版 SurrealDB 迁移脚本
- 使用基于 PostgreSQL 的异步任务队列（或 Arq / Celery）替代 `pg_commands`
- 保持 API、前端、部署体验不变或最小变更

---

## 2. 现状依赖总览

基于代码库调查，旧版 SurrealDB 的依赖集中在以下层次：

| 层次 | 关键文件 | 依赖说明 |
|------|---------|---------|
| **数据库连接层** | `sunrise_note/database/repository.py` | 唯一入口，封装 `asyncpg / SQLAlchemy`、CRUD、UUID primary key 处理 |
| **迁移系统** | `sunrise_note/database/async_migrate.py`、`sunrise_note/database/migrate.py` | 自动读取旧版 SurrealDB 迁移文件并执行 |
| **迁移脚本** | `sunrise_note/database/migrations_pg/versions/*.py`（15 个上行 + 15 个下行） | Schema 定义、索引、函数 |
| **Domain 基类** | `sunrise_note/domain/base.py` | `ObjectModel` / `RecordModel` 调用 repository 函数 |
| **业务模型** | `sunrise_note/domain/notebook.py`、`credential.py`、`provider_config.py`、`transformation.py`、`content_settings.py` | 大量内嵌 SQL、图关系遍历、向量/全文搜索 |
| **AI 模型** | `sunrise_note/ai/models.py`、`model_discovery.py` | 读写 `model` 表、`default_models` 单例 |
| **Podcast** | `sunrise_note/podcasts/models.py`、`migration.py` | 读写 `episode_profile` / `speaker_profile` / `episode` |
| **LangGraph** | `sunrise_note/graphs/source.py`、`ask.py`、`transformation.py`、`chat.py`、`source_chat.py` | 部分节点调用数据库/向量搜索 |
| **异步命令** | `commands/source_commands.py`、`embedding_commands.py`、`podcast_commands.py`、`example_commands.py` | 直接写大量 SQL；`pg_commands` 队列库 |
| **API Routers** | `api/routers/notebooks.py`、`sources.py`、`chat.py`、`source_chat.py`、`credentials.py`、`models.py`、`embedding_rebuild.py`、`config.py` | 直接调用 `repo_query` 写原生 SQL |
| **API Services** | `api/credentials_service.py`、`api/podcast_service.py` | 通过 domain model 或 `repo_query` 访问 DB |
| **API 入口** | `api/main.py` | lifespan 中启动 `AsyncMigrationManager` |
| **部署配置** | `docker-compose.yml`、`examples/*.yml`、`Dockerfile.single`、`supervisord.single.conf` | 运行 `pgvector/pgvector:pg17` 镜像 |
| **环境变量** | `.env.example`、`.env`、`docker-compose.yml` | `SURREAL_*` 系列变量 |
| **前端文案** | `frontend/src/components/errors/ConnectionErrorOverlay.tsx`、13 个 locale 文件 | 错误提示中写死 “旧版 SurrealDB” |
| **文档** | `docs/`、`my_doc/` 多处 | 安装/配置/排错均围绕 旧版 SurrealDB |

### 2.1 核心结论

1. **唯一硬入口**：`sunrise_note/database/repository.py` 是所有业务代码访问 旧版 SurrealDB 的必经之地。
2. **图关系简明**：仅 3 种关系 `reference`（source→notebook）、`artifact`（note→notebook）、`refers_to`（chat_session→notebook/source）。
3. **搜索集中**：向量搜索 `fn::vector_search` 与全文搜索 `fn::text_search` 集中在 `sunrise_note/domain/notebook.py`。
4. **任务队列耦合**：`pg_commands` 既作为任务队列，也依赖 旧版 SurrealDB 存储任务状态。
5. **UUID primary key 泛滥**：`UUID primary key` / `table:id` 字符串在 domain 层和 API 层大量出现，需要统一替换为 PostgreSQL 主键策略。

---

## 3. 目标架构

```
┌─────────────────────────────────────────┐
│              Frontend (Next.js)          │
│              frontend/ @ port 3000       │
└──────────────────┬──────────────────────┘
                   │ HTTP REST
┌──────────────────▼──────────────────────┐
│              API (FastAPI)               │
│              api/ @ port 5055            │
│  - Repository: asyncpg / SQLAlchemy      │
│  - Migrations: Alembic                   │
│  - Queue: pgq / Arq / Celery (可选)      │
└──────────────────┬──────────────────────┘
                   │ SQL / psycopg / asyncpg
┌──────────────────▼──────────────────────┐
│         Database (PostgreSQL)            │
│         port 5432                        │
│  - Tables: source, source_embedding,     │
│            source_insight, note,         │
│            notebook, chat_session, ...   │
│  - Relations: reference, artifact,       │
│               refers_to (junction 表)    │
│  - pgvector: vector 类型 + ivfflat/hnsw  │
│  - full-text: tsvector + GIN 索引        │
└─────────────────────────────────────────┘
```

---

## 4. 替换原则与策略

### 4.1 核心原则

1. **先抽象，后替换**：在 `repository.py` 引入数据库抽象接口，保持 domain/service/router 改动最小化。
2. **自底向上**：先改数据库层 → Domain 基类 → 各业务模型 → API → 部署/文档。
3. **Schema 先行**：用 Alembic 写好 PostgreSQL schema 与种子数据，再改代码。
4. **任务队列最后或单独迁移**：`pg_commands` 可保留短期兼容，或同步替换为基于 PostgreSQL 的队列。
5. **不要重写业务逻辑**：只替换持久化层，不改变业务规则。
6. **灰度验证**：每阶段都有可运行的验证点，确保不回退。

### 4.2 主键策略

- 统一使用 **UUIDv7**（或 `BIGSERIAL` + `bigint`）作为主键。
- 旧 `UUID primary key` 的 `table:id` 字符串在边界处转换，不再进入业务代码。
- URL 中暴露的 ID 使用 UUID 字符串。

### 4.3 ORM / Query Builder 选择

推荐方案（二选一，建议 SQLAlchemy）：

| 方案 | 优点 | 缺点 |
|------|------|------|
| **SQLAlchemy 2.0 + asyncpg** | 生态成熟、Alembic 原生支持、团队熟悉度高 | 需要一定学习成本 |
| **asyncpg + 手写 SQL** | 性能最好、完全可控 | 工作量大、易出错 |

**建议**：使用 **SQLAlchemy 2.0（异步）+ Alembic**，对复杂查询可局部回退到原生 SQL。

---

## 5. 分阶段实施计划

### Phase 0：准备与基线（1-2 天）

- [ ] 创建本计划文档和任务看板。
- [ ] 冻结旧版 SurrealDB schema 变更，停止新增 Alembic 迁移脚本。
- [ ] 准备 PostgreSQL 16+ 环境（本地 Docker）。
- [ ] 安装依赖：`sqlalchemy[asyncio]`、`asyncpg`、`alembic`、`pgvector`（Python 包）。
- [ ] 编写基线测试：覆盖核心 CRUD、搜索、关系查询、任务提交。

**验证点**：

- `pytest tests/` 在当前 旧版 SurrealDB 环境下全部通过。
- 新 PostgreSQL 容器可通过 `psql` 连接并启用 `CREATE EXTENSION vector;`。

### Phase 1：数据库抽象层 + PostgreSQL 连接（3-5 天）

- [ ] 重构 `sunrise_note/database/repository.py`：
  - 定义 `Database` 抽象接口（`query`、`create`、`insert`、`update`、`upsert`、`delete`、`relate`）。
  - 保留现有 旧版 SurrealDB 实现为 `SurrealDatabase`。
  - 新增 `PostgresDatabase` 实现。
- [ ] 新增环境变量 `DATABASE_BACKEND=surrealdb|postgres`，默认 `surrealdb`，实现可切换。
- [ ] 新增 `POSTGRES_URL` / `POSTGRES_*` 配置读取。
- [ ] 实现 PostgreSQL 版 `repo_query` 的兼容包装：处理参数化查询、UUID 转换、关系查询返回结构。

**验证点**：

- 启动 API 时，`DATABASE_BACKEND=postgres` 能连接 PostgreSQL 且不报错。
- `DATABASE_BACKEND=surrealdb` 仍保持原有行为，测试通过。

### Phase 2：PostgreSQL Schema + Alembic 迁移（3-5 天）

- [ ] 在 `sunrise_note/database/migrations_pg/`（或 Alembic 默认 `alembic/versions/`）创建初始迁移。
- [ ] 将 15 版 SurrealDB schema 合并/转换为 PostgreSQL schema：
  - 所有业务表：`source`、`source_embedding`、`source_insight`、`note`、`notebook`、`chat_session`、`transformation`、`episode_profile`、`speaker_profile`、`episode`、`credential`、`model`。
  - 关系表：`reference`、`artifact`、`refers_to`。
  - 单例表：`default_models`、`content_settings`、`default_prompts`、`provider_config`。
  - 迁移版本表：`alembic_version`（若保留旧迁移兼容）或 Alembic 自带 `alembic_version`。
- [ ] 创建 pgvector 向量列：`embedding vector(1536)`（维度可配置）。
- [ ] 创建全文搜索索引：GIN on `to_tsvector('english', content)`。
- [ ] 创建外键约束与级联删除。
- [ ] 实现 Alembic 迁移脚本：`env.py`、基础配置、`alembic.ini`。
- [ ] 在 `api/main.py` lifespan 中，当 `DATABASE_BACKEND=postgres` 时调用 Alembic 升级。

**验证点**：

- `alembic upgrade head` 成功创建所有表、索引、扩展。
- `alembic downgrade base` 可清空 schema。
- 新 schema 与旧版 SurrealDB schema 字段一一对应（通过 diff 脚本验证）。

### Phase 3：Domain 层迁移（7-10 天）

- [ ] 重写 `sunrise_note/domain/base.py`：
  - `ObjectModel.get_all/get/save/delete/relate` 改为 SQLAlchemy 操作。
  - `RecordModel._load_from_db/update` 改为单例表查询/upsert。
- [ ] 重写 `sunrise_note/domain/notebook.py`：
  - 图关系查询改为 JOIN 关联表。
  - `text_search()` 改为 PostgreSQL `ts_rank_cd` + `ts_headline`。
  - `vector_search()` 改为 pgvector `<=>` 排序。
  - 级联删除逻辑改为外键 `ON DELETE CASCADE` 或应用层递归删除。
- [ ] 迁移 `credential.py`、`provider_config.py`、`transformation.py`、`content_settings.py`。
- [ ] 迁移 `sunrise_note/ai/models.py`、`model_discovery.py`。
- [ ] 迁移 `sunrise_note/podcasts/models.py`、`migration.py`。

**验证点**：

- `pytest tests/test_domain.py`、`test_models_api.py`、`test_credentials_api.py` 通过。
- 手动调用 `Notebook.create()`、`Source.add_to_notebook()`、`Note.save()` 后，PostgreSQL 中数据正确。
- 向量搜索返回结果与 旧版 SurrealDB 版本在相同数据集上近似（Top-K 一致率 > 90%）。

### Phase 4：API Routers 与 Services 迁移（5-7 天）

- [ ] 重写直接写 SQL 的 routers：
  - `api/routers/notebooks.py`
  - `api/routers/sources.py`
  - `api/routers/chat.py`
  - `api/routers/source_chat.py`
  - `api/routers/credentials.py`
  - `api/routers/models.py`
  - `api/routers/embedding_rebuild.py`
  - `api/routers/config.py`
- [ ] 重写 `api/credentials_service.py`、`api/podcast_service.py`。
- [ ] 统一返回结构：将旧 `UUID primary key` 字符串改为 UUID 字符串。

**验证点**：

- 所有 API 测试（`tests/test_*_api.py`）通过。
- 通过 Swagger `/docs` 手动测试所有核心 endpoint。

### Phase 5：异步任务队列替换（5-7 天）

- [ ] 评估并选择新队列方案：
  - **方案 A（推荐）**：使用 `arq`（基于 Redis）或 `celery`。
  - **方案 B**：使用 PostgreSQL 表实现轻量队列（如 `pgq` 或自研）。
- [ ] 替换 `pg_commands`：
  - 抽象 `CommandQueue` 接口。
  - 实现 `PostgresCommandQueue` 或基于 Redis 的队列。
  - 重写 `commands/source_commands.py`、`embedding_commands.py`、`podcast_commands.py` 中的命令函数。
- [ ] 更新 `api/command_service.py`、`api/podcast_service.py` 中的提交/查询逻辑。
- [ ] 更新 `api/routers/commands.py`。

**验证点**：

- 上传 PDF/音频后，`source` 处理命令被提交并执行成功。
- Embedding 重建任务可提交并完成。
- Podcast 生成任务可提交并完成。

### Phase 6：部署、前端、文档更新（3-5 天）

- [ ] 更新 `docker-compose.yml`：
  - 移除 `surrealdb` service。
  - 新增 `postgres` service，挂载 `pg_data`，启用 `pgvector` 镜像（如 `pgvector/pgvector:pg16`）。
- [ ] 更新所有 `examples/docker-compose-*.yml`。
- [ ] 更新 `Dockerfile.single`、`supervisord.single.conf`：内嵌 PostgreSQL 或改为依赖外部 PostgreSQL。
- [ ] 更新 `.env.example`：替换 `SURREAL_*` 为 `DATABASE_BACKEND=postgres`、`POSTGRES_URL`。
- [ ] 更新 `Makefile`：`make database` 启动 postgres；修复失效的 `docker-compose.dev.yml` 引用。
- [ ] 更新前端 `ConnectionErrorOverlay.tsx` 和 13 个 locale 文件：将 “旧版 SurrealDB” 改为通用数据库提示或 “PostgreSQL”。
- [ ] 更新 `AGENTS.md`、`docs/`、`my_doc/` 中相关描述。

**验证点**：

- `docker compose up -d` 能完整启动。
- 前端错误提示不再出现 “旧版 SurrealDB”。
- 文档中安装步骤与命令一致。

### Phase 7：回归测试与性能基线（3-5 天）

- [ ] 跑完整测试套件：`uv run pytest tests/`。
- [ ] 执行端到端验证（参考 `my_doc/UI端到端验证.md`）。
- [ ] 向量搜索性能测试：1000/10000/100000 条 source_embedding 下的 Top-K 延迟。
- [ ] 全文搜索性能测试：对比 BM25 与 `ts_rank_cd` 效果。
- [ ] 并发写入测试：多 source 同时上传时的数据库连接池表现。
- [ ] 数据迁移验证（如有旧数据）：编写 旧版 SurrealDB → PostgreSQL 导出导入脚本。

---

## 6. Schema 映射方案

### 6.1 业务表映射

| 旧版 SurrealDB 表 | PostgreSQL 表 | 说明 |
|--------------|--------------|------|
| `source` | `source` | UUID PK，保留 `asset` JSONB |
| `source_embedding` | `source_embedding` | FK → source，向量列 `embedding vector(1536)` |
| `source_insight` | `source_insight` | FK → source，向量列 `embedding vector(1536)` |
| `note` | `note` | UUID PK，向量列 `embedding vector(1536)` |
| `notebook` | `notebook` | UUID PK |
| `chat_session` | `chat_session` | UUID PK |
| `transformation` | `transformation` | UUID PK |
| `episode_profile` | `episode_profile` | UUID PK |
| `speaker_profile` | `speaker_profile` | UUID PK |
| `episode` | `episode` | UUID PK，FK → episode_profile / speaker_profile |
| `credential` | `credential` | UUID PK，`config` JSONB |
| `model` | `model` | UUID PK，FK → credential |

### 6.2 关系表映射

旧版 SurrealDB 的 `TYPE RELATION` 改为显式 junction 表：

```sql
-- reference: source -> notebook
CREATE TABLE reference (
    source_id UUID REFERENCES source(id) ON DELETE CASCADE,
    notebook_id UUID REFERENCES notebook(id) ON DELETE CASCADE,
    created TIMESTAMPTZ DEFAULT NOW(),
    PRIMARY KEY (source_id, notebook_id)
);

-- artifact: note -> notebook
CREATE TABLE artifact (
    note_id UUID REFERENCES note(id) ON DELETE CASCADE,
    notebook_id UUID REFERENCES notebook(id) ON DELETE CASCADE,
    created TIMESTAMPTZ DEFAULT NOW(),
    PRIMARY KEY (note_id, notebook_id)
);

-- refers_to: chat_session -> notebook | source
CREATE TABLE refers_to (
    chat_session_id UUID REFERENCES chat_session(id) ON DELETE CASCADE,
    notebook_id UUID REFERENCES notebook(id) ON DELETE CASCADE,
    source_id UUID REFERENCES source(id) ON DELETE CASCADE,
    created TIMESTAMPTZ DEFAULT NOW(),
    CHECK (
        (notebook_id IS NOT NULL AND source_id IS NULL) OR
        (notebook_id IS NULL AND source_id IS NOT NULL)
    )
);
```

### 6.3 单例表映射

```sql
CREATE TABLE default_models (
    id TEXT PRIMARY KEY DEFAULT 'sunrise_note:default_models',
    data JSONB NOT NULL,
    updated TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE content_settings (
    id TEXT PRIMARY KEY DEFAULT 'sunrise_note:content_settings',
    data JSONB NOT NULL,
    updated TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE default_prompts (
    id TEXT PRIMARY KEY DEFAULT 'sunrise_note:default_prompts',
    data JSONB NOT NULL,
    updated TIMESTAMPTZ DEFAULT NOW()
);
```

### 6.4 索引映射

| 旧版 SurrealDB 索引 | PostgreSQL 索引 |
|---------------|----------------|
| `idx_source_title` (BM25) | `GIN(to_tsvector('english', title))` |
| `idx_source_full_text` (BM25) | `GIN(to_tsvector('english', full_text))` |
| `idx_source_embed_chunk` | `GIN(to_tsvector('english', content))` |
| `idx_source_insight` | `GIN(to_tsvector('english', content))` |
| `idx_note` | `GIN(to_tsvector('english', content))` |
| `idx_note_title` | `GIN(to_tsvector('english', title))` |
| `idx_source_embedding_source` | B-tree on `source_id` |
| `idx_source_insight_source` | B-tree on `source_id` |
| 向量索引 | `CREATE INDEX ON source_embedding USING ivfflat (embedding vector_cosine_ops);` |

---

## 7. 关键查询重写对照

### 7.1 图关系查询

**旧版 SurrealDB（旧）**：

```sql
-- 获取 notebook 的 sources
select * from (
  select in as source from reference where out=$id fetch source
) order by source.updated desc;
```

**PostgreSQL（新）**：

```sql
SELECT s.*
FROM source s
JOIN reference r ON r.source_id = s.id
WHERE r.notebook_id = :notebook_id
ORDER BY s.updated DESC;
```

### 7.2 关系创建

**旧版 SurrealDB（旧）**：

```sql
RELATE $source_id->reference->$notebook_id;
```

**PostgreSQL（新）**：

```sql
INSERT INTO reference (source_id, notebook_id)
VALUES (:source_id, :notebook_id)
ON CONFLICT DO NOTHING;
```

### 7.3 向量搜索

**旧版 SurrealDB（旧）**：

```sql
SELECT id, content, vector::similarity::cosine(embedding, $query) AS score
FROM source_embedding
WHERE source IN $sources AND embedding IS NOT NULL
ORDER BY score DESC
LIMIT $match_count;
```

**PostgreSQL（新）**：

```sql
SELECT id, content, 1 - (embedding <=> :query_vector) AS score
FROM source_embedding
WHERE source_id = ANY(:source_ids) AND embedding IS NOT NULL
ORDER BY embedding <=> :query_vector
LIMIT :match_count;
```

> 注意：`1 - (a <=> b)` 即余弦相似度。pgvector 的 `<=>` 是余弦距离。

### 7.4 全文搜索

**旧版 SurrealDB（旧）**：

```sql
SELECT id, content, search::score(1) AS score
FROM source_embedding
WHERE content @1@ $query
ORDER BY score DESC;
```

**PostgreSQL（新）**：

```sql
SELECT id, content,
       ts_rank_cd(to_tsvector('english', content), query) AS score,
       ts_headline('english', content, query) AS highlight
FROM source_embedding,
     websearch_to_tsquery('english', :query_text) query
WHERE to_tsvector('english', content) @@ query
ORDER BY score DESC;
```

### 7.5 UPSERT

**旧版 SurrealDB（旧）**：

```sql
UPSERT sunrise_note:default_models MERGE $data;
```

**PostgreSQL（新）**：

```sql
INSERT INTO default_models (id, data, updated)
VALUES (:id, :data, NOW())
ON CONFLICT (id) DO UPDATE SET
    data = EXCLUDED.data,
    updated = NOW();
```

---

## 8. 迁移系统方案

### 8.1 推荐：Alembic

- 使用 `alembic init` 创建迁移目录。
- `env.py` 中读取 `DATABASE_BACKEND` 与 `POSTGRES_URL`。
- 将现有 15 版 SurrealDB schema 合并为 **1 个初始 PostgreSQL 迁移**（因为当前 schema 已稳定），后续增量变更再单独生成 migration。
- 保留 `alembic_version` 表或直接使用 `alembic_version` 表做版本控制。

### 8.2 旧迁移兼容

- 在切换期间，可保留 `sunrise_note/database/async_migrate.py` 与旧版 SurrealDB 迁移文件。
- 当 `DATABASE_BACKEND=postgres` 时跳过 旧版 SurrealDB 迁移；当 `DATABASE_BACKEND=surrealdb` 时保持原逻辑。
- 完成全部切换后，再删除 旧版 SurrealDB 相关代码。

---

## 9. 任务队列替代方案

### 9.1 方案 A：Arq（推荐，基于 Redis）

- 优点：异步原生、类型安全、与 FastAPI 配合好。
- 缺点：引入 Redis 依赖。
- 适用：项目中已经有 Redis 使用计划或生产环境有 Redis。

### 9.2 方案 B：PostgreSQL 轻量队列

- 优点：不引入新组件，与数据库共用。
- 缺点：需要自研或集成 `pgq`，功能较弱。
- 适用：极简部署、无 Redis 场景。

### 9.3 最小改动建议

先抽象 `CommandQueue` 接口，保持 `submit_command` / `get_command_status` 签名不变：

```python
class CommandQueue(ABC):
    @abstractmethod
    async def submit(self, command_name: str, payload: dict) -> str: ...

    @abstractmethod
    async def get_status(self, command_id: str) -> CommandStatus: ...
```

实现一个基于 PostgreSQL + `apscheduler`/`arq` 的版本，替换 `pg_commands`。

---

## 10. 环境配置与部署变更

### 10.1 新增环境变量

```bash
# 数据库后端选择
DATABASE_BACKEND=postgres

# PostgreSQL 连接
POSTGRES_URL=postgresql+asyncpg://user:password@postgres:5432/sunrise_note
# 或分项
POSTGRES_HOST=postgres
POSTGRES_PORT=5432
POSTGRES_USER=sunrise
POSTGRES_PASSWORD=sunrise
POSTGRES_DB=sunrise_note

# 可选：向量维度
EMBEDDING_DIMENSION=1536
```

### 10.2 废弃环境变量（完成切换后）

```bash
POSTGRES_URL
POSTGRES_USER
POSTGRES_PASSWORD
POSTGRES_PASSWORD
POSTGRES_HOST
POSTGRES_PORT
POSTGRES_DB
POSTGRES_DB
```

### 10.3 Docker Compose 变更

```yaml
services:
  postgres:
    image: pgvector/pgvector:pg16
    environment:
      POSTGRES_USER: sunrise
      POSTGRES_PASSWORD: sunrise
      POSTGRES_DB: sunrise_note
    volumes:
      - ./pg_data:/var/lib/postgresql/data
    ports:
      - "5432:5432"

  api:
    environment:
      DATABASE_BACKEND: postgres
      POSTGRES_URL: postgresql+asyncpg://sunrise:sunrise@postgres:5432/sunrise_note
```

---

## 11. 前端与文档变更

### 11.1 前端

- `frontend/src/components/errors/ConnectionErrorOverlay.tsx`：移除 “旧版 SurrealDB” 特定提示和 `docker compose ps | grep surrealdb` 命令。
- 13 个 locale 文件：将 `connectionErrors.checkSurreal` 改为 `connectionErrors.checkDatabase` 或具体数据库名。
- 若后端返回的 ID 从 `table:id` 变为 UUID，前端无需改动（都是字符串）。

### 11.2 文档

- `docs/5-CONFIGURATION/database.md`：重写为 PostgreSQL 配置指南。
- `docs/1-INSTALLATION/docker-compose.md`、`single-container.md`：更新服务名称和命令。
- `docs/7-DEVELOPMENT/development-setup.md`：更新本地启动步骤。
- `docs/6-TROUBLESHOOTING/connection-issues.md`：更新排错命令。
- `AGENTS.md`：更新架构图和数据库说明。
- `my_doc/`：更新个人笔记中的启动步骤和 Makefile 说明。

---

## 12. 风险与回滚方案

| 风险 | 影响 | 应对策略 |
|------|------|---------|
| **pgvector 性能不及预期** | 向量搜索慢 | 预先测试 HNSW/IVFFlat 索引；必要时应用层 ANN 或换专用向量数据库 |
| **全文搜索效果差异** | 搜索结果排序不同 | 用 `ts_rank_cd` + 调优权重；建立与 BM25 的效果对照集 |
| **任务队列替换复杂** | source/podcast 处理失败 | 保留 `pg_commands` 作为 fallback，先跑通主流程再替换 |
| **UUID primary key 遗漏** | 某些 API 返回旧格式导致前端异常 | 全局搜索 `UUID primary key`、`table:id`、`ensure_record_id` 并统一替换 |
| **数据迁移丢失** | 老用户数据无法导入 | 编写并测试 旧版 SurrealDB → PostgreSQL 导出导入脚本；备份 `pg_data/` |
| **并发与连接池** | 高并发下 API 阻塞 | 配置 `asyncpg` 连接池；监控活跃连接数 |
| **开发环境碎片化** | 团队成员环境不一致 | 更新 devcontainer / docker-compose，确保一键启动 |

### 12.1 回滚策略

- 整个替换期间保持 `DATABASE_BACKEND=surrealdb` 可运行。
- 生产切换时：
  1. 先并行部署 PostgreSQL 版 API（只读或 shadow）。
  2. 对比一段时间内的搜索结果与业务数据一致性。
  3. 确认无误后切换流量；保留 旧版 SurrealDB 实例 1-2 周作为回滚目标。

---

## 13. 验证方式

### 13.1 自动化测试

| 测试文件 | 验证内容 |
|---------|---------|
| `tests/test_domain.py` | Notebook/Source/Note CRUD、关系查询、搜索 |
| `tests/test_models_api.py` | Model 管理、默认模型 |
| `tests/test_credentials_api.py` | Credential 增删改查 |
| `tests/test_sources_api.py` | Source 上传、状态、insights |
| `tests/test_notes_api.py` | Note 创建、更新、embedding |
| `tests/test_embedding_commands.py` | Embedding 命令提交与执行 |
| `tests/test_graphs.py` | LangGraph workflow 调用数据库/搜索 |
| `tests/test_search_api.py` | 全文/向量搜索 API |

**命令**：

```bash
# 全部测试
uv run pytest tests/

# 单独测试核心 domain
uv run pytest tests/test_domain.py tests/test_search_api.py -v
```

### 13.2 数据库 Schema 验证

```bash
# 连接 PostgreSQL 检查扩展与表
psql $POSTGRES_URL -c "\dx"                    # 应显示 pgvector
psql $POSTGRES_URL -c "\dt"                    # 应显示所有业务表
psql $POSTGRES_URL -c "\di"                    # 应显示所有索引
```

### 13.3 API 端点手动验证清单

| 模块 | 操作 | 成功标准 |
|------|------|---------|
| Notebook | 创建、列出、更新、删除 | Notebook 数据正确，关联 source/note 计数正确 |
| Source | 上传 PDF、获取状态、列出 insights | source 处理命令完成，source_embedding 生成 |
| Note | 创建、更新、删除 | note 保存并生成 embedding |
| Chat | 创建 session、发送消息 | 消息历史保存，模型可调用 |
| Source Chat | 针对 source 聊天 | 上下文构建正确 |
| Search | 全文搜索、向量搜索 | 返回相关 source/note |
| Models | 创建、删除、设置默认 | 默认模型单例更新 |
| Credentials | 创建、加密保存、关联 model | API 密钥加密存储 |
| Podcast | 创建 profile、生成 episode | 任务提交并生成音频 |

### 13.4 端到端验证

参考 `my_doc/UI端到端验证.md`，在浏览器中完成：

1. 启动 `docker compose up`。
2. 访问 http://localhost:3000 登录。
3. 创建 Notebook。
4. 上传 PDF，等待 processing 完成。
5. 查看 source insights 和 source chat。
6. 创建 Note。
7. 执行全文/向量搜索。
8. 创建 Chat session 并对话。
9. 创建 Podcast profile 并生成 episode。
10. 检查 `postgres` 容器日志无 ERROR。

### 13.5 性能基准

| 场景 | 数据集规模 | 目标 |
|------|-----------|------|
| 向量搜索 Top-10 | 1K / 10K / 100K embeddings | P95 < 200ms（有索引） |
| 全文搜索 | 1K / 10K / 100K documents | P95 < 100ms（有 GIN 索引） |
| Source 上传并发 | 10 并发 | 全部成功，无死锁 |
| API 健康检查 | — | < 50ms |

### 13.6 数据一致性验证（如有旧数据）

1. 从 旧版 SurrealDB 导出核心表数据为 JSON/CSV。
2. 使用迁移脚本导入 PostgreSQL。
3. 抽样对比以下指标：
   - Notebook / Source / Note 数量一致。
   - 每个 notebook 的 source/note 数量一致。
   - 随机抽样 100 条 embedding，pgvector 与 旧版 SurrealDB 的 cosine similarity 排序一致。
   - 随机抽样 50 条搜索关键词，Top-5 结果一致率 > 80%。

---

## 14. 工作量与优先级评估

| 阶段 | 预计人天 | 优先级 |
|------|---------|--------|
| Phase 0：准备与基线 | 1-2 | P0 |
| Phase 1：数据库抽象层 | 3-5 | P0 |
| Phase 2：PostgreSQL Schema + Alembic | 3-5 | P0 |
| Phase 3：Domain 层迁移 | 7-10 | P0 |
| Phase 4：API Routers / Services | 5-7 | P0 |
| Phase 5：任务队列替换 | 5-7 | P1 |
| Phase 6：部署/前端/文档 | 3-5 | P1 |
| Phase 7：回归测试与性能基线 | 3-5 | P0 |
| **总计** | **30-46 人天** | — |

> 注：若采用 **保留 `pg_commands` 短期兼容** 的策略，可先完成 Phase 0-4 后上线读写作业，再择机替换队列，降低一次性改动风险。

---

## 15. 附录：核心改动文件清单

### 15.1 必改文件

- `sunrise_note/database/repository.py`
- `sunrise_note/database/async_migrate.py`
- `sunrise_note/database/migrate.py`
- `sunrise_note/database/migrations_pg/`（新增 Alembic 迁移目录）
- `sunrise_note/domain/base.py`
- `sunrise_note/domain/notebook.py`
- `sunrise_note/domain/credential.py`
- `sunrise_note/domain/provider_config.py`
- `sunrise_note/domain/transformation.py`
- `sunrise_note/domain/content_settings.py`
- `sunrise_note/ai/models.py`
- `sunrise_note/ai/model_discovery.py`
- `sunrise_note/podcasts/models.py`
- `sunrise_note/podcasts/migration.py`
- `api/main.py`
- `api/credentials_service.py`
- `api/podcast_service.py`
- `api/command_service.py`
- `api/routers/notebooks.py`
- `api/routers/sources.py`
- `api/routers/chat.py`
- `api/routers/source_chat.py`
- `api/routers/credentials.py`
- `api/routers/models.py`
- `api/routers/embedding_rebuild.py`
- `api/routers/config.py`
- `commands/source_commands.py`
- `commands/embedding_commands.py`
- `commands/podcast_commands.py`
- `commands/example_commands.py`

### 15.2 部署与配置

- `docker-compose.yml`
- `examples/docker-compose-*.yml`
- `Dockerfile.single`
- `supervisord.single.conf`
- `.env.example`
- `.env`
- `Makefile`
- `pyproject.toml` / `requirements*.txt`

### 15.3 前端

- `frontend/src/components/errors/ConnectionErrorOverlay.tsx`
- `frontend/src/lib/locales/*`（13 个 locale 文件）

### 15.4 文档

- `AGENTS.md`
- `AGENTS.zh.md`
- `docs/5-CONFIGURATION/database.md`
- `docs/5-CONFIGURATION/index.md`
- `docs/5-CONFIGURATION/environment-reference.md`
- `docs/1-INSTALLATION/docker-compose.md`
- `docs/1-INSTALLATION/single-container.md`
- `docs/7-DEVELOPMENT/development-setup.md`
- `docs/6-TROUBLESHOOTING/connection-issues.md`
- `docs/6-TROUBLESHOOTING/faq.md`
- `my_doc/Docker启动步骤.md`
- `my_doc/Makefile详解.md`
- `my_doc/README.dev.zh.md命令详解.md`
- `my_doc/项目根目录文件说明.md`
- `my_doc/UI端到端验证.md`

---

## 16. 下一步行动建议

1. **确认方案**：review 本计划，确认 ORM/队列/主键策略。
2. **创建分支**：使用 `using-superpowers` / `using-git-worktrees` skill 创建独立开发分支或 worktree。
3. **启动 Phase 0**：安装依赖、准备 PostgreSQL 环境、跑通基线测试。
4. **小步快跑**：每完成一个 Phase 就进行对应的“验证点”检查，不要积压到最后。
5. **保持沟通**：涉及架构改动较大，建议每个 Phase 结束后做一次 review。

---

*本文档将根据实际实施情况持续更新。*
