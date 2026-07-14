# Use Case 08：Podcast 生成

> **说明**：本文档基于项目早期采用 SurrealDB 时编写，当前项目已迁移至 PostgreSQL + pgvector。文中涉及的 SurrealDB 具体命令与端口等内容仅作历史参考。


> 建议先读 [02-source-upload.md](02-source-upload.md)（理解异步任务）和 [04-notebook-chat.md](04-notebook-chat.md)（理解上下文构建）。

**用户故事**：用户打开 Podcast 页面，选择一个 Episode Profile 和一个 Speaker Profile，选择要基于的 Notebook 内容，点击 Generate。系统后台生成播客脚本和音频。几分钟后，用户在 Episodes 列表看到新生成的播客，可以播放、下载或重试。

这个用例涉及：

- 配置文件管理（Episode Profile / Speaker Profile）
- 上下文构建
- 异步任务队列
- podcast-creator 库
- TTS（文本转语音）
- 状态轮询

---

## 0. 前置概念

### 0.1 什么是 Podcast Profile？

生成播客需要两个配置文件：

| Profile | 作用 | 包含什么 |
|---------|------|---------|
| **Episode Profile** | 定义节目风格 | 语言模型（写大纲/脚本）、语言、段落数、默认 briefing |
| **Speaker Profile** | 定义说话人 | 1-4 个 speaker，每个有名字、音色、性格、背景故事、TTS 模型 |

可以想象 Episode Profile 是「剧本导演」，Speaker Profile 是「演员配置」。

### 0.2 什么是 TTS？

TTS = **Text-to-Speech**（文本转语音）。AI 把文字脚本转换成可播放的音频。

Sunrise Note 支持多种 TTS 提供商，比如 ElevenLabs、Deepgram、OpenAI 等。

### 0.3 异步任务队列回顾

和 Source 上传一样，Podcast 生成也是一个耗时操作：

1. 写大纲（outline）
2. 写完整脚本（transcript）
3. 调用 TTS 生成音频

这几步可能要几分钟，所以走 `pg_commands (PostgreSQL-backed command queue)` 异步任务。

---

## 1. 涉及技术总览

| 层级 | 技术 | 在本用例中的作用 |
|------|------|----------------|
| 前端 | Next.js + React | Podcast 页面、Profile 管理、生成对话框 |
| 前端数据 | TanStack Query | Profile CRUD、Episodes 列表、状态轮询 |
| 后端 | FastAPI | Podcasts / Speaker Profiles / Episode Profiles 路由 |
| 异步任务 | pg_commands (PostgreSQL-backed command queue) | `generate_podcast` 命令 |
| 播客生成 | podcast-creator 库 | 生成 outline、transcript、audio |
| TTS | text_to_speech model | 把脚本转成音频 |
| LLM | language model | 写大纲和脚本 |
| 数据库 | PostgreSQL + pgvector | episode_profile、speaker_profile、episode 表 |

---

## 2. 完整串讲：生成一个播客

### 故事开始：用户打开 Podcast 页面

**文件位置**：`frontend/src/app/(dashboard)/podcasts/page.tsx`（第 1 ~ 79 行）

**关键代码**：

```tsx
export default function PodcastsPage() {
  const [activeTab, setActiveTab] = useState<'episodes' | 'templates'>('episodes')

  const { episodeProfiles } = useEpisodeProfiles()
  const { speakerProfiles } = useSpeakerProfiles(episodeProfiles)

  const hasUnconfiguredProfiles = useMemo(() => {
    return episodeProfiles.some(needsModelSetup) || speakerProfiles.some(needsModelSetup)
  }, [episodeProfiles, speakerProfiles])

  return (
    <Tabs value={activeTab} onValueChange={setActiveTab}>
      <TabsList>
        <TabsTrigger value="episodes">Episodes</TabsTrigger>
        <TabsTrigger value="templates">Templates</TabsTrigger>
      </TabsList>
      <TabsContent value="episodes">
        <EpisodesTab />
      </TabsContent>
      <TabsContent value="templates">
        <TemplatesTab />
      </TabsContent>
    </Tabs>
  )
}
```

**这里发生了什么？**

- 页面有两个 Tab：Episodes（已生成播客）和 Templates（Profile 管理）。
- 检查是否有 Profile 还没有配置模型（比如从旧版本迁移来的）。

---

### 第 1 棒：用户配置 Episode Profile 和 Speaker Profile

**文件位置**：

- `frontend/src/components/podcasts/forms/EpisodeProfileFormDialog.tsx`（第 1 ~ 300 行）
- `frontend/src/components/podcasts/forms/SpeakerProfileFormDialog.tsx`（第 1 ~ 300 行）

**Speaker Profile schema**（第 32 ~ 48 行）：

```tsx
const speakerConfigSchema = (t: TFunction) => z.object({
  name: z.string().min(1),
  voice_id: z.string().min(1),
  backstory: z.string().min(1),
  personality: z.string().min(1),
  voice_model: z.string().nullable().optional(),  // per-speaker TTS 覆盖
})

const speakerProfileSchema = (t: TFunction) => z.object({
  name: z.string().min(1),
  description: z.string().min(1),
  voice_model: z.string().min(1),  // profile-level TTS model
  speakers: z.array(speakerConfigSchema(t)).min(1).max(4),
})
```

**这里发生了什么？**

- Episode Profile：选择写大纲和脚本的 LLM、Speaker Profile、语言、段落数。
- Speaker Profile：选择 TTS 模型，配置 1-4 个 speaker，每个有名字、音色 ID、性格、背景故事。

---

### 第 2 棒：用户打开发布生成对话框

**文件位置**：`frontend/src/components/podcasts/GeneratePodcastDialog.tsx`（第 397 ~ 983 行）

**关键代码 1：内容选择**（第 36 ~ 50 行）：

```tsx
type SourceMode = 'off' | 'insights' | 'full'

interface GeneratePodcastDialogProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  notebookId?: string
}
```

**关键代码 2：构建内容**（第 724 ~ 780 行）：

```tsx
const buildContentFromSelections = async () => {
  // 如果没有 notebookId，让用户选择 notebook
  // 如果有 notebookId，调用 chatApi.buildContext 拼接 sources/notes 全文
  const response = await chatApi.buildContext({
    notebook_id: selectedNotebookId,
    context_config: selections,
  })
  return response.context
}
```

**这里发生了什么？**

- 用户选择要基于哪个 Notebook 生成播客。
- 对 Notebook 中的 Sources/Notes 选择上下文模式（off/insights/full）。
- 调用 `chatApi.buildContext()` 拼接内容。

---

### 第 3 棒：提交生成任务

**文件位置**：`frontend/src/components/podcasts/GeneratePodcastDialog.tsx`（第 782 ~ 853 行）

**关键代码**：

```tsx
const handleSubmit = useCallback(async () => {
  setIsBuildingContext(true)
  try {
    const content = await buildContentFromSelections()
    const payload: PodcastGenerationRequest = {
      episode_profile: selectedEpisodeProfile.name,
      speaker_profile: selectedEpisodeProfile.speaker_config,
      episode_name: episodeName.trim(),
      content,
      briefing_suffix: instructions.trim() ? instructions.trim() : undefined,
    }
    await generatePodcast.mutateAsync(payload)
    handleClose()
  } catch (error) { /* ... */ }
}, [...])
```

**这里发生了什么？**

1. 构建内容上下文。
2. 组装 `PodcastGenerationRequest`。
3. 调用 `generatePodcast.mutateAsync(payload)`。

---

### 第 4 棒：前端 API 提交到后端

**文件位置**：`frontend/src/lib/api/podcasts.ts`（第 1 ~ 100 行）

```ts
export const podcastsApi = {
  generate: async (data: PodcastGenerationRequest) => {
    const response = await apiClient.post<PodcastGenerationResponse>('/podcasts/generate', data)
    return response.data
  },
  // ...
}
```

---

### 第 5 棒：后端接收并提交异步任务

**文件位置**：`api/routers/podcasts.py`（第 41 ~ 69 行）

**关键代码**：

```python
@router.post("/podcasts/generate", response_model=PodcastGenerationResponse)
async def generate_podcast(request: PodcastGenerationRequest):
    job_id = await PodcastService.submit_generation_job(
        episode_profile_name=request.episode_profile,
        speaker_profile_name=request.speaker_profile,
        episode_name=request.episode_name,
        notebook_id=request.notebook_id,
        content=request.content,
        briefing_suffix=request.briefing_suffix,
    )
    return PodcastGenerationResponse(
        job_id=job_id,
        status="submitted",
        message=f"Podcast generation started for episode '{request.episode_name}'",
    )
```

**文件位置**：`api/podcast_service.py`（第 37 ~ 112 行）

**关键代码**：

```python
class PodcastService:
    @staticmethod
    async def submit_generation_job(
        episode_profile_name: str,
        speaker_profile_name: str,
        episode_name: str,
        content: str,
        notebook_id: Optional[str] = None,
        briefing_suffix: Optional[str] = None,
    ) -> str:
        command_args = {
            "episode_profile": episode_profile_name,
            "speaker_profile": speaker_profile_name,
            "episode_name": episode_name,
            "content": str(content),
            "briefing_suffix": briefing_suffix,
        }

        try:
            import commands.podcast_commands  # noqa: F401
        except ImportError as import_err:
            ...

        job_id = submit_command("sunrise_note", "generate_podcast", command_args)
        return job_id
```

**这里发生了什么？**

1. 后端组装命令参数。
2. 调用 `submit_command("sunrise_note", "generate_podcast", ...)`。
3. 返回 job_id 给前端。

---

### 第 6 棒：generate_podcast 异步命令执行

**文件位置**：`commands/podcast_commands.py`（第 1 ~ 300 行）

**关键代码 1：命令注册**（第 69 行）：

```python
@command("generate_podcast", app="sunrise_note", retry={"max_attempts": 1})
async def generate_podcast_command(input_data: PodcastGenerationInput) -> PodcastGenerationOutput:
```

**关键代码 2：输入输出模型**（第 51 ~ 67 行）：

```python
class PodcastGenerationInput(CommandInput):
    episode_profile: str
    speaker_profile: str
    episode_name: str
    content: str
    briefing_suffix: Optional[str] = None

class PodcastGenerationOutput(CommandOutput):
    success: bool
    episode_id: Optional[str] = None
    audio_file_path: Optional[str] = None
    transcript: Optional[dict] = None
    outline: Optional[dict] = None
    processing_time: float
    error_message: Optional[str] = None
```

**关键代码 3：执行流程**（第 137 ~ 263 行）：

```python
async def generate_podcast_command(input_data: PodcastGenerationInput) -> PodcastGenerationOutput:
    start_time = time.time()

    # 1. 加载 EpisodeProfile 和 SpeakerProfile
    episode_profile = await EpisodeProfile.get_by_name(input_data.episode_profile)
    speaker_profile = await SpeakerProfile.get_by_name(input_data.speaker_profile)

    # 2. 解析模型配置
    await episode_profile.resolve_llm_configs()
    await speaker_profile.resolve_tts_config()

    # 3. 配置 podcast-creator
    configure("speakers_config", {"profiles": speaker_profiles_dict})
    configure("episode_config", {"profiles": episode_profiles_dict})

    # 4. 创建输出目录
    episode_dir_name, output_dir = build_episode_output_dir(DATA_FOLDER)
    output_dir.mkdir(parents=True, exist_ok=True)

    # 5. 创建 PodcastEpisode 记录（初始状态）
    episode = PodcastEpisode(
        name=input_data.episode_name,
        episode_profile=full_model_dump(episode_profile.model_dump()),
        speaker_profile=full_model_dump(speaker_profile.model_dump()),
        command=ensure_record_id(input_data.execution_context.command_id),
        briefing=briefing,
        content=input_data.content,
    )
    await episode.save()

    # 6. 生成播客
    result = await create_podcast(
        content=input_data.content,
        briefing=briefing,
        episode_name=episode_dir_name,
        output_dir=str(output_dir),
        speaker_config=speaker_profile.name,
        episode_profile=episode_profile.name,
    )

    # 7. 更新 PodcastEpisode 记录
    episode.audio_file = str(result.get("final_output_file_path"))
    episode.transcript = {"transcript": full_model_dump(result["transcript"])}
    episode.outline = full_model_dump(result["outline"])
    await episode.save()

    return PodcastGenerationOutput(
        success=True,
        episode_id=str(episode.id),
        audio_file_path=episode.audio_file,
        transcript=episode.transcript,
        outline=episode.outline,
        processing_time=time.time() - start_time,
    )
```

**这里发生了什么？**

1. 加载 Episode Profile 和 Speaker Profile。
2. 解析里面引用的 LLM/TTS 模型配置。
3. 配置 `podcast-creator` 库。
4. 创建输出目录 `./data/podcasts/`。
5. 先创建一个 `PodcastEpisode` 记录，状态是处理中。
6. 调用 `create_podcast()` 生成：
   - outline（大纲）
   - transcript（脚本）
   - audio（音频文件）
7. 更新 episode 记录，保存结果。

---

### 第 7 棒：TTS 模型解析

**文件位置**：`commands/podcast_commands.py`（第 175 ~ 209 行）

**关键代码**：

```python
for sp_name in list(speaker_profiles_dict.keys()):
    sp_dict = speaker_profiles_dict[sp_name]
    if sp_dict.get("voice_model"):
        prov, model, conf = await _resolve_model_config(str(sp_dict["voice_model"]))
        sp_dict["tts_provider"] = prov
        sp_dict["tts_model"] = model
        sp_dict["tts_config"] = conf
```

**文件位置**：`sunrise_note/podcasts/models.py`（第 182 ~ 189 行）

```python
async def resolve_tts_config(self) -> Tuple[str, str, dict]:
    if not self.voice_model:
        raise ValueError(...)
    return await _resolve_model_config(self.voice_model)
```

**这里发生了什么？**

- Speaker Profile 中配置的是 `model:<id>`。
- `_resolve_model_config` 把它解析成 `(provider, model_name, config)`。
- podcast-creator 根据 provider/model_name/config 调用对应的 TTS API。

---

### 第 8 棒：前端轮询 Episodes 状态

**文件位置**：`frontend/src/lib/hooks/use-podcasts.ts`（第 42 ~ 89 行）

**关键代码**：

```ts
export function usePodcastEpisodes(options?: { autoRefresh?: boolean }) {
  const { autoRefresh = true } = options ?? {}
  const query = useQuery({
    queryKey: QUERY_KEYS.podcastEpisodes,
    queryFn: podcastsApi.listEpisodes,
    refetchInterval: (current) => {
      const data = current.state.data as PodcastEpisode[] | undefined
      if (!data || !autoRefresh) return false
      return hasActiveEpisodes(data) ? 15_000 : false  // 每 15 秒刷新
    },
  })
  return query
}
```

**这里发生了什么？**

- 如果还有正在处理的 episode，每 15 秒自动刷新列表。
- 处理完成后停止轮询。

---

### 第 9 棒：播放音频

**文件位置**：`frontend/src/components/podcasts/EpisodeCard.tsx`（第 141 ~ 205 行）

**关键代码**：

```tsx
const directAudioUrl = await resolvePodcastAssetUrl(episode.audio_url ?? episode.audio_file)
const response = await fetch(directAudioUrl, { headers })
const blob = await response.blob()
revokeUrl = URL.createObjectURL(blob)
setAudioSrc(revokeUrl)

// 渲染
<audio controls preload="none" src={audioSrc} className="w-full" />
```

**这里发生了什么？**

1. 解析音频文件 URL。
2. 用 fetch 下载音频文件（带认证头）。
3. 创建 Blob URL。
4. 用 HTML5 `<audio>` 播放。

---

## 3. Podcast 生成完整数据流

```
用户打开 /podcasts
        │
        ▼
配置 Episode Profile 和 Speaker Profile（如果没有）
        │
        ▼
打开 GeneratePodcastDialog，选择 Notebook 和内容范围
        │
        ▼
buildContentFromSelections() → chatApi.buildContext() 拼接内容
        │
        ▼
generatePodcast.mutateAsync() → POST /api/podcasts/generate
        │
        ▼
api/routers/podcasts.py::generate_podcast()
        │
        ▼
PodcastService.submit_generation_job() → submit_command("generate_podcast")
        │
        ▼
pg_commands (PostgreSQL-backed command queue) worker 执行 commands/podcast_commands.py::generate_podcast_command()
        │
        ├─ 加载 EpisodeProfile / SpeakerProfile
        ├─ resolve_llm_configs / resolve_tts_config
        ├─ 配置 podcast-creator
        ├─ 创建 PodcastEpisode 记录
        ├─ create_podcast(content, briefing, ...)
        │    ├─ outline_llm 生成 outline
        │    ├─ transcript_llm 生成 transcript
        │    └─ tts 模型生成音频
        └─ 更新 PodcastEpisode（audio_file, transcript, outline）
        │
        ▼
前端 usePodcastEpisodes 每 15 秒轮询
        │
        ▼
EpisodeCard 显示 completed / failed，可播放音频
```

---

## 4. 关键代码地图

| 步骤 | 文件路径 | 关键函数/组件 | 行号 |
|------|----------|--------------|------|
| Podcast 页面 | `frontend/src/app/(dashboard)/podcasts/page.tsx` | `PodcastsPage` | 1 ~ 79 |
| 生成对话框 | `frontend/src/components/podcasts/GeneratePodcastDialog.tsx` | `GeneratePodcastDialog` | 397 ~ 983 |
| Episode Profile 表单 | `frontend/src/components/podcasts/forms/EpisodeProfileFormDialog.tsx` | `EpisodeProfileFormDialog` | 1 ~ 300 |
| Speaker Profile 表单 | `frontend/src/components/podcasts/forms/SpeakerProfileFormDialog.tsx` | `SpeakerProfileFormDialog` | 1 ~ 300 |
| Episodes 列表 | `frontend/src/components/podcasts/EpisodesTab.tsx` | `EpisodesTab` | 1 ~ 182 |
| Episode 卡片 | `frontend/src/components/podcasts/EpisodeCard.tsx` | `EpisodeCard` | 1 ~ 435 |
| Podcast Hooks | `frontend/src/lib/hooks/use-podcasts.ts` | `usePodcastEpisodes` | 42 ~ 89 |
| Podcast API | `frontend/src/lib/api/podcasts.ts` | `podcastsApi.generate` | 1 ~ 100 |
| 后端 Router | `api/routers/podcasts.py` | `generate_podcast` | 41 ~ 69 |
| 后端 Service | `api/podcast_service.py` | `submit_generation_job` | 37 ~ 112 |
| 异步命令 | `commands/podcast_commands.py` | `generate_podcast_command` | 1 ~ 300 |
| Podcast 模型 | `sunrise_note/podcasts/models.py` | `EpisodeProfile/SpeakerProfile/PodcastEpisode` | 1 ~ 277 |
| 数据库迁移 | `sunrise_note/database/migrations_pg/versions/` | episode/speaker_profile/episode 表 | 1 ~ 42 |
| 模型字段升级 | `sunrise_note/database/migrations_pg/versions/` | Model registry 字段 | - |

---

## 5. 这个用例学到的核心概念

| 概念 | 解释 |
|------|------|
| Episode Profile | 定义播客风格：LLM、语言、段落数 |
| Speaker Profile | 定义 1-4 个说话人及 TTS 配置 |
| TTS | 文本转语音 |
| podcast-creator | 生成 outline、transcript、audio 的库 |
| 异步任务 | 生成播客耗时几分钟，走 pg_commands (PostgreSQL-backed command queue) |
| 状态轮询 | 前端每 15 秒刷新 episodes 列表 |

---

## 6. 下一步

Podcast 生成是 Sunrise Note 的特色功能。最后两个用例是支撑所有 AI 功能的基础设施：

1. **AI Provider / Credential / Model 配置** → [09-ai-configuration.md](09-ai-configuration.md)
2. **Transformation 自定义 AI 转换** → [10-transformation.md](10-transformation.md)

建议先读 **AI 配置**，因为所有 AI 功能都依赖它。
