# Podcasts 模块

> **说明**：本文档基于项目早期采用 SurrealDB 时编写，当前项目已迁移至 PostgreSQL + pgvector。文中涉及的 SurrealDB 具体命令与端口等内容仅作历史参考。


## 1. 模块定位

Podcasts 模块位于 `sunrise_note/podcasts/`，负责播客生成的**元数据模型与数据迁移**。它不直接执行音频合成（由 `commands/podcast_commands.py` 调用 `podcast-creator` 完成），但定义了：

- 说话人配置（SpeakerProfile）。
- 剧集配置（EpisodeProfile）。
- 播客剧集记录（PodcastEpisode）。
- 旧配置到新 Model Registry 的迁移逻辑。

---

## 2. 目录结构

```
sunrise_note/podcasts/
├── __init__.py
├── models.py                   # SpeakerProfile, EpisodeProfile, PodcastEpisode
├── migration.py                # 旧配置迁移到 Model Registry
└── CLAUDE.md                   # 架构说明
```

---

## 3. 核心模型

### 3.1 `SpeakerProfile`

说话人配置：

| 字段 | 说明 |
|------|------|
| `name` | 配置名称 |
| `voice_model` | TTS 模型引用（`record<model>`） |
| `speakers` | 1-4 个说话人配置列表 |

每个说话人包含：

- `name`：说话人名称。
- `voice_id`：TTS 声音 ID。
- `backstory`：背景故事。
- `personality`：性格描述。
- `voice_model`：可选的 per-speaker TTS 模型覆盖。

**关键方法**：

- `resolve_tts_config()`：解析 `voice_model` 为 `(provider, model_name, config)`。
- `get_by_name(name)`：按名称查询。

**遗留字段**：`tts_provider`、`tts_model` 保留用于迁移兼容。

### 3.2 `EpisodeProfile`

剧集配置：

| 字段 | 说明 |
|------|------|
| `name` | 配置名称 |
| `outline_llm` | 大纲生成 LLM 引用 |
| `transcript_llm` | 对白生成 LLM 引用 |
| `language` | BCP 47 语言代码（如 `pt-BR`、`en-US`） |
| `num_segments` | 片段数量（3-20） |
| `briefing` | 简报模板 |
| `speaker_config` | 引用的 SpeakerProfile 名称 |

**关键方法**：

- `resolve_outline_config()`：解析大纲模型配置。
- `resolve_transcript_config()`：解析对白模型配置。
- `get_by_name(name)`：按名称查询。

**遗留字段**：`outline_provider`、`outline_model`、`transcript_provider`、`transcript_model` 保留用于迁移兼容。

### 3.3 `PodcastEpisode`

生成的播客剧集记录：

| 字段 | 说明 |
|------|------|
| `title` | 标题 |
| `episode_profile` | 剧集配置快照（dict） |
| `speaker_profile` | 说话人配置快照（dict） |
| `outline` | 生成的大纲 |
| `transcript` | 生成的对白 |
| `audio_file` | 音频文件路径 |
| `command` | 关联的异步命令 ID |

**关键方法**：

- `get_job_status()`：查询 pg_commands (PostgreSQL-backed command queue) 任务状态。
- `get_job_detail()`：返回状态和错误信息。

---

## 4. 模型引用解析

`_resolve_model_config(model_id)` 辅助函数：

1. 加载 `Model` 记录。
2. 如果有 Credential，使用 `credential.to_esperanto_config()`。
3. 否则回退到 `provision_provider_keys()`。
4. 返回 `(provider, model_name, config_dict)`。

被 `resolve_outline_config()`、`resolve_transcript_config()`、`resolve_tts_config()` 使用。

---

## 5. 迁移逻辑（`migration.py`）

### 5.1 目的

将旧的 provider/model 字符串配置迁移到新的 Model Registry 引用。

### 5.2 流程

1. `_find_model_record(provider, name, type)`：查找匹配 Model 记录。
2. `_find_or_create_model(...)`：找不到时，如果有对应 Credential，自动创建 Model 记录。
3. `migrate_podcast_profiles()`：遍历所有 SpeakerProfile 和 EpisodeProfile，填充 `voice_model`/`outline_llm`/`transcript_llm`。

### 5.3 特点

- 幂等：已迁移的配置会被跳过。
- 在 `api/main.py` lifespan 启动时自动执行。
- 失败不阻止 API 启动（记录 warning）。

---

## 6. 播客生成完整流程

```
用户选择 EpisodeProfile + SpeakerProfile
    │
    ▼
api/podcast_service.py
    │
    ▼
submit_command("generate_podcast", PodcastGenerationInput)
    │
    ▼
commands/podcast_commands.py → generate_podcast_command
    │
    ├─ resolve_outline_config()
    ├─ Prompter("podcast/outline") → LLM 生成 JSON 大纲
    ├─ resolve_transcript_config()
    ├─ Prompter("podcast/transcript") → 逐段生成 JSON 对白
    ├─ resolve_tts_config()
    └─ podcast-creator → 合成音频
        │
        ▼
    更新 PodcastEpisode.audio_file
```

---

## 7. 关键设计模式

| 模式 | 说明 |
|------|------|
| 配置快照 | Episode/speaker profile 以 dict 保存，避免后续修改影响历史剧集 |
| Model Registry 引用 | profile 字段引用 Model 记录，而非原始 provider/model 字符串 |
| 凭证解析回退 | 无直接 Credential 时回退到 key_provider |
| 任务关联 | PodcastEpisode.command 指向 pg_commands (PostgreSQL-backed command queue) 任务 |
| 幂等迁移 | migration.py 可安全重复执行 |

---

## 8. 重要注意事项

- 遗留 provider/model 字段在运行时不再使用，仅用于数据迁移。
- 说话人数量必须在 1-4 之间。
- `num_segments` 必须在 3-20 之间。
- 删除 profile 不会级联删除关联的 episode。
- `get_job_status()` 异常时返回 `"unknown"`。
- 播客任务无自动重试，失败需用户手动触发。

---

## 9. 与其他模块的关系

- **Domain**：SpeakerProfile/EpisodePodcastEpisode 继承 `ObjectModel`。
- **AI**：通过 `_resolve_model_config()` 解析 Model 和 Credential。
- **Commands**：`generate_podcast_command` 实际执行生成。
- **Prompts**：使用 `podcast/outline.jinja` 和 `podcast/transcript.jinja`。
- **API**：`podcast_service.py` 提交生成任务，`episode_profiles_service.py` 管理配置。
- **Database**：所有模型持久化到 PostgreSQL + pgvector。
