# Use Case 09：AI Provider / Credential / Model 配置

> **说明**：本文档基于项目早期采用 SurrealDB 时编写，当前项目已迁移至 PostgreSQL + pgvector。文中涉及的 SurrealDB 具体命令与端口等内容仅作历史参考。


> 这个用例是 Sunrise Note 所有 AI 功能的基础设施。建议在学习了 Chat、Ask、Podcast 等 AI 用例后再读，会更有体感。

**用户故事**：用户打开 Settings → Models 页面，添加一个 OpenAI API Key（Credential），然后发现模型列表里出现了 OpenAI 的模型。用户测试连接成功后，把 `gpt-4o` 设为默认 chat 模型，把 `text-embedding-3-small` 设为默认 embedding 模型。之后用户在使用 Chat、Ask、Podcast 时，系统就会自动使用这些模型。

这个用例涉及：

- Credential（API Key 等凭据）管理
- Model（模型）注册与发现
- API Key 加密存储
- 模型连通性测试
- 默认模型分配
- Esperanto 多提供商统一接入

---

## 0. 前置概念

### 0.1 什么是 Credential？

Credential 就是调用 AI 服务的「通行证」，通常包括：

- API Key
- Base URL（有些自定义服务需要）
- 其他 provider 特定参数（如 Azure 的 endpoint、Vertex 的 location 等）

Sunrise Note 把 Credential 存在数据库里，并加密保存 API Key。

### 0.2 什么是 Model 注册？

Model 是具体某个 AI 模型，比如 `gpt-4o`、`claude-3-5-sonnet`、`text-embedding-3-small`。每个 Model 记录包含：

- name：模型名
- provider：提供商
- type：类型（language / embedding / text_to_speech / speech_to_text）
- credential：关联的 Credential ID（可选）

Model 可以手动添加，也可以通过「模型发现」自动从 Provider API 拉取。

### 0.3 默认模型是什么？

系统有 7 个默认模型槽位：

| 槽位 | 用途 |
|------|------|
| default_chat_model | 普通对话 |
| default_transformation_model | Transformation 转换 |
| large_context_model | 大上下文场景 |
| default_text_to_speech_model | 文本转语音（Podcast） |
| default_speech_to_text_model | 语音转文本（Source 上传音频） |
| default_embedding_model | 生成向量嵌入 |
| default_tools_model | 工具调用 |

当某个 AI 功能没有指定模型时，就用对应槽位的默认模型。

---

## 1. 涉及技术总览

| 层级 | 技术 | 在本用例中的作用 |
|------|------|----------------|
| 前端 | Next.js + React | API Keys / Models 设置页面 |
| 前端数据 | TanStack Query | Credential/Model CRUD、测试 |
| 后端 | FastAPI | credentials router、models router |
| 加密 | Fernet (cryptography) | 加密存储 API Key |
| AI 接入 | Esperanto (AIFactory) | 统一创建各类模型 |
| 模型管理 | ModelManager | 按 ID/类型获取模型实例 |
| 模型发现 | model_discovery | 从 Provider API 拉取模型列表 |
| 数据库 | PostgreSQL + pgvector | credential 表、model 表、default_models 记录 |

---

## 2. 完整串讲：添加 OpenAI API Key 并配置默认模型

### 故事开始：用户打开 Models 设置页

**文件位置**：`frontend/src/app/(dashboard)/settings/api-keys/page.tsx`（第 1 ~ 1448 行）

这是 Sunrise Note 中最复杂的前端页面之一，包含：

- Provider 列表
- Credential 表单弹窗
- 模型发现弹窗
- 默认模型选择器
- 测试按钮

**导航入口**：`frontend/src/components/layout/AppSidebar.tsx`（第 69 行）

```tsx
{ name: t('navigation.models'), href: '/settings/api-keys', icon: Bot }
```

---

### 第 1 棒：页面加载 Provider 和 Credential 列表

**支持的 Provider 列表**（第 85 ~ 89 行）：

```tsx
const ALL_PROVIDERS = [
  'openai', 'anthropic', 'google', 'groq', 'mistral', 'deepseek',
  'xai', 'openrouter', 'dashscope', 'minimax', 'voyage', 'elevenlabs', 'deepgram',
  'ollama', 'azure', 'vertex', 'openai_compatible',
]
```

**Provider 支持的能力类型**（第 92 ~ 110 行）：

```tsx
const PROVIDER_MODALITIES: Record<string, ModelType[]> = {
  openai: ['language', 'embedding', 'text_to_speech', 'speech_to_text'],
  anthropic: ['language'],
  google: ['language', 'embedding', 'text_to_speech', 'speech_to_text'],
  // ...
}
```

**前端 Hooks**：`frontend/src/lib/hooks/use-credentials.ts`（第 1 ~ 230 行）

```ts
export function useCredentials() { ... }
export function useCreateCredential() { ... }
export function useUpdateCredential() { ... }
export function useTestCredential() { ... }
export function useDiscoverModels() { ... }
```

---

### 第 2 棒：用户填写 Credential 表单

**文件位置**：`frontend/src/app/(dashboard)/settings/api-keys/page.tsx`（第 159 ~ 418 行）

**CredentialFormDialog** 收集字段：

- name
- provider
- modalities（该 credential 用于哪些能力）
- api_key
- base_url（可选）
- endpoint / endpoint_llm / endpoint_embedding / endpoint_stt / endpoint_tts（可选）
- api_version（可选）
- project / location / credentials_path（某些 provider 需要）
- num_ctx（Ollama 等本地模型需要）
- config（灵活对象）

提交时调用 `createCredential.mutate(data)` 或 `updateCredential.mutate(...)`。

---

### 第 3 棒：前端 API 发请求到后端

**文件位置**：`frontend/src/lib/api/credentials.ts`（第 1 ~ 100 行）

```ts
export const credentialsApi = {
  create: async (data: CreateCredentialRequest) => {
    const response = await apiClient.post<CredentialResponse>('/credentials', data)
    return response.data
  },
  // ...
}
```

---

### 第 4 棒：后端创建 Credential

**文件位置**：`api/routers/credentials.py`（第 139 ~ 182 行）

**关键代码**：

```python
@router.post("", response_model=CredentialResponse, status_code=201)
async def create_credential(request: CreateCredentialRequest):
    require_encryption_key()

    # URL 校验
    for url_field in [request.base_url, request.endpoint, ...]:
        if url_field:
            validate_url(url_field, request.provider)

    cred = Credential(
        name=request.name,
        provider=request.provider.lower(),
        modalities=request.modalities,
        api_key=SecretStr(request.api_key) if request.api_key else None,
        base_url=request.base_url,
        endpoint=request.endpoint,
        ...
    )
    await cred.save()
    return CredentialResponse(...)
```

**这里发生了什么？**

1. 检查加密 key 是否已配置（`SUNRISE_NOTE_ENCRYPTION_KEY`）。
2. 校验 URL 字段。
3. 创建 `Credential` 领域对象。
4. `cred.save()` 会加密 api_key 后存入数据库。

---

### 第 5 棒：API Key 加密存储

**文件位置**：`sunrise_note/utils/encryption.py`（第 1 ~ 200 行）

**关键代码 1：获取加密 key**（第 29 ~ 59 行）：

```python
def get_secret_from_env(var_name: str) -> Optional[str]:
    file_path = os.environ.get(f"{var_name}_FILE")
    if file_path:
        return Path(file_path).read_text().strip()
    return os.environ.get(var_name)
```

**关键代码 2：加密/解密**（第 128 ~ 198 行）：

```python
def encrypt_value(value: str) -> str:
    fernet = get_fernet()
    return fernet.encrypt(value.encode()).decode()

def decrypt_value(value: str) -> str:
    fernet = get_fernet()
    try:
        return fernet.decrypt(value.encode()).decode()
    except InvalidToken:
        if looks_like_fernet_token(value):
            raise ValueError("Decryption failed: wrong key")
        return value  # 兼容历史明文
```

**文件位置**：`sunrise_note/domain/credential.py`（第 155 ~ 259 行）

**保存时加密**：

```python
def _prepare_save_data(self) -> Dict[str, Any]:
    data = {}
    for key, value in self.model_dump().items():
        if key == "api_key":
            if self.api_key:
                secret_value = self.api_key.get_secret_value()
                data["api_key"] = encrypt_value(secret_value)
            else:
                data["api_key"] = None
        ...
```

**读取时解密**：

```python
@classmethod
async def get(cls, id: str) -> "Credential":
    instance = await super().get(id)
    if instance.api_key:
        raw = instance.api_key.get_secret_value() if isinstance(instance.api_key, SecretStr) else instance.api_key
        decrypted = decrypt_value(raw)
        object.__setattr__(instance, "api_key", SecretStr(decrypted))
    return instance
```

**这里发生了什么？**

1. 使用 Fernet 对称加密（AES-128-CBC + HMAC-SHA256）。
2. key 来自 `SUNRISE_NOTE_ENCRYPTION_KEY` 或对应的 `_FILE` 文件。
3. 保存时加密，读取时解密。
4. 兼容历史明文 API Key。

---

### 第 6 棒：模型发现

**文件位置**：`api/routers/credentials.py`（第 363 ~ 389 行）

**关键代码**：

```python
@router.post("/{id}/discover", response_model=List[DiscoveredModelResponse])
async def discover_credential_models(id: str):
    credential = await Credential.get(id)
    models = await credentials_service.discover_with_config(
        credential.provider,
        credential.to_esperanto_config(),
    )
    return models
```

**文件位置**：`api/credentials_service.py`（第 477 ~ 671 行）

**关键代码**：

```python
async def discover_with_config(provider: str, config: dict) -> List[DiscoveredModel]:
    provider_lower = provider.lower()

    if provider_lower == "ollama":
        return await _discover_ollama_models(config)
    elif provider_lower == "openai_compatible":
        return await _discover_openai_compatible_models(config)
    elif provider_lower == "azure":
        return await _discover_azure_models(config)
    elif provider_lower == "vertex":
        return await _discover_vertex_models(config)
    # ...
```

**这里发生了什么？**

1. 根据 provider 类型调用不同的发现函数。
2. 大多数标准 provider 调用其 `/models` API。
3. 返回模型名称和类型列表。
4. 前端可以把这些模型注册到数据库。

---

### 第 7 棒：注册发现的模型

**文件位置**：`api/routers/credentials.py`（第 391 ~ 402 行）

**关键代码**：

```python
@router.post("/{id}/register-models", response_model=List[ModelResponse])
async def register_discovered_models(id: str, request: RegisterModelsRequest):
    credential = await Credential.get(id)
    models = []
    for model_data in request.models:
        model = Model(
            name=model_data.name,
            provider=credential.provider,
            type=model_data.type,
            credential=credential.id,
        )
        await model.save()
        models.append(model)
    return models
```

**这里发生了什么？**

1. 为每个发现的模型创建 `Model` 记录。
2. 把 Model 关联到当前 Credential。
3. 保存到数据库。

---

### 第 8 棒：测试 Credential 连通性

**文件位置**：`api/credentials_service.py`（第 365 ~ 475 行）

**关键代码**：

```python
async def test_credential(credential_id: str) -> dict:
    cred = await Credential.get(credential_id)
    config = cred.to_esperanto_config()
    provider = cred.provider.lower()

    if provider == "ollama":
        return await _test_ollama_connection(base_url)
    elif provider == "openai_compatible":
        return await _test_openai_compatible_connection(base_url, api_key)
    elif provider == "azure":
        return await _test_azure_connection(...)

    # 标准 Provider：用 Esperanto 创建最小模型并调用
    test_model, test_type = TEST_MODELS[provider]
    if test_type == "language":
        model = AIFactory.create_language(model_name=test_model, provider=provider, config=config)
        lc_model = model.to_langchain()
        await lc_model.ainvoke("Hi")
    elif test_type == "embedding":
        model = AIFactory.create_embedding(...)
        await model.aembed(["test"])
    elif test_type == "text_to_speech":
        AIFactory.create_text_to_speech(...)
    # ...
```

**测试模型映射**：`sunrise_note/ai/connection_tester.py`（第 18 ~ 37 行）

```python
TEST_MODELS = {
    "openai": ("gpt-3.5-turbo", "language"),
    "anthropic": ("claude-3-haiku-20240307", "language"),
    "google": ("gemini-2.0-flash", "language"),
    "groq": ("llama-3.1-8b-instant", "language"),
    "mistral": ("mistral-small-latest", "language"),
    "deepseek": ("deepseek-chat", "language"),
    "xai": ("grok-beta", "language"),
    "openrouter": ("openai/gpt-3.5-turbo", "language"),
    "voyage": ("voyage-3-lite", "embedding"),
    "elevenlabs": ("eleven_multilingual_v2", "text_to_speech"),
    "deepgram": ("aura-2-thalia-en", "text_to_speech"),
    "ollama": (None, "language"),
    "vertex": ("gemini-2.0-flash", "language"),
    "azure": ("gpt-35-turbo", "language"),
    "openai_compatible": (None, "language"),
    "dashscope": ("qwen-plus", "language"),
    "minimax": ("MiniMax-M2.5", "language"),
}
```

**这里发生了什么？**

1. 根据 provider 选择一个小型测试模型。
2. 用 Esperanto 创建模型实例。
3. 调用一个简单请求（如 "Hi"）。
4. 返回成功/失败信息。

---

### 第 9 棒：配置默认模型

**文件位置**：`frontend/src/app/(dashboard)/settings/api-keys/page.tsx`（第 1099 ~ 1318 行）

**DefaultModelSelectors** 提供 7 个槽位选择：

```tsx
const primaryConfigs = [
  { key: 'default_chat_model', modelType: 'language', required: true },
  { key: 'default_embedding_model', modelType: 'embedding', required: true },
  { key: 'default_text_to_speech_model', modelType: 'text_to_speech' },
  { key: 'default_speech_to_text_model', modelType: 'speech_to_text' },
]
const advancedConfigs = [
  { key: 'default_transformation_model', modelType: 'language', required: true },
  { key: 'default_tools_model', modelType: 'language' },
  { key: 'large_context_model', modelType: 'language' },
]
```

**后端更新默认模型**：`api/routers/models.py`（第 315 ~ 363 行）

```python
@router.put("/models/defaults", response_model=DefaultModelsResponse)
async def update_default_models(request: DefaultModelsUpdateRequest):
    defaults = await DefaultModels.get_instance()
    defaults.default_chat_model = request.default_chat_model
    defaults.default_embedding_model = request.default_embedding_model
    defaults.default_transformation_model = request.default_transformation_model
    defaults.large_context_model = request.large_context_model
    defaults.default_text_to_speech_model = request.default_text_to_speech_model
    defaults.default_speech_to_text_model = request.default_speech_to_text_model
    defaults.default_tools_model = request.default_tools_model
    await defaults.update()
    return DefaultModelsResponse(...)
```

**这里发生了什么？**

1. 用户在每个槽位选择一个已注册的 Model。
2. 保存到 `sunrise_note:default_models` 单例记录。
3. 之后 AI 功能按需读取对应槽位。

---

### 第 10 棒：ModelManager 按类型选择模型

**文件位置**：`sunrise_note/ai/models.py`（第 98 ~ 264 行）

**按 ID 实例化模型**（第 98 ~ 177 行）：

```python
class ModelManager:
    async def get_model(self, model_id: str, **kwargs) -> Optional[ModelType]:
        model: Model = await Model.get(model_id)

        config: dict = {}
        if model.credential:
            credential = await model.get_credential_obj()
            config = credential.to_esperanto_config()
        else:
            await provision_provider_keys(model.provider)

        provider = model.provider.replace("_", "-")

        if model.type == "language":
            return AIFactory.create_language(model_name=model.name, provider=provider, config=config)
        elif model.type == "embedding":
            return AIFactory.create_embedding(...)
        elif model.type == "speech_to_text":
            return AIFactory.create_speech_to_text(...)
        elif model.type == "text_to_speech":
            return AIFactory.create_text_to_speech(...)
```

**按类型选择默认模型**（第 221 ~ 264 行）：

```python
async def get_default_model(self, model_type: str, **kwargs) -> Optional[ModelType]:
    defaults = await self.get_defaults()
    model_id = None

    if model_type == "chat":
        model_id = defaults.default_chat_model
    elif model_type == "transformation":
        model_id = defaults.default_transformation_model or defaults.default_chat_model
    elif model_type == "tools":
        model_id = defaults.default_tools_model or defaults.default_chat_model
    elif model_type == "embedding":
        model_id = defaults.default_embedding_model
    elif model_type == "text_to_speech":
        model_id = defaults.default_text_to_speech_model
    elif model_type == "speech_to_text":
        model_id = defaults.default_speech_to_text_model
    elif model_type == "large_context":
        model_id = defaults.large_context_model

    return await self.get_model(model_id, **kwargs)
```

**这里发生了什么？**

1. `get_model(model_id)` 加载 Model 记录，找到关联 Credential，组装 config。
2. 用 `AIFactory.create_*()` 创建 Esperanto 模型实例。
3. `get_default_model(type)` 根据类型读取 default_models 对应槽位。
4. 如果某个槽位没配，会用 chat model 兜底（transformation/tools）。

---

### 第 11 棒：Credential → 环境变量兜底

**文件位置**：`sunrise_note/ai/key_provider.py`（第 113 ~ 280 行）

**关键代码**：

```python
async def provision_provider_keys(provider: str) -> bool:
    provider_lower = provider.lower()
    if provider_lower == "vertex":
        return await _provision_vertex()
    elif provider_lower == "azure":
        return await _provision_azure()
    elif provider_lower in ("openai-compatible", "openai_compatible"):
        return await _provision_openai_compatible()
    return await _provision_simple_provider(provider_lower)

async def _provision_simple_provider(provider: str) -> bool:
    config_info = PROVIDER_CONFIG.get(provider_lower)
    env_var = config_info["env_var"]
    cred = await _get_default_credential(provider_lower)
    if cred.api_key:
        os.environ[env_var] = cred.api_key.get_secret_value()
    if cred.base_url:
        os.environ[f"{provider_upper}_API_BASE"] = cred.base_url
```

**这里发生了什么？**

- 如果 Model 没有关联 Credential，系统会尝试把数据库中该 Provider 的第一个 Credential 同步到对应环境变量。
- Esperanto 会按环境变量读取 API Key。
- 这样旧的「环境变量配置」和新的「数据库 Credential」可以共存。

---

## 3. AI 配置完整数据流

```
用户打开 /settings/api-keys
        │
        ▼
填写 Credential 表单（provider, api_key, modalities, ...）
        │
        ▼
POST /credentials
        │
        ▼
api/routers/credentials.py::create_credential()
        │
        ├─ require_encryption_key()
        ├─ validate_url()
        └─ Credential.save() → 加密 api_key → repo_create("credential", data)
        │
        ▼
Credential 创建成功
        │
        ▼
用户点击 Discover Models
        │
        ▼
POST /credentials/{id}/discover
        │
        ▼
credentials_service.discover_with_config(provider, config)
        │
        ├─ 标准 provider：调用 /models API
        └─ 特殊 provider：自定义发现逻辑
        │
        ▼
前端显示发现的模型列表
        │
        ▼
用户点击 Register Models
        │
        ▼
POST /credentials/{id}/register-models
        │
        ▼
为每个模型创建 Model 记录，关联 Credential
        │
        ▼
用户在 Default Model Selectors 中选择默认模型
        │
        ▼
PUT /models/defaults
        │
        ▼
更新 sunrise_note:default_models 记录
        │
        ▼
之后 Chat/Ask/Podcast 等功能调用 ModelManager.get_default_model(type)
```

---

## 4. 关键代码地图

| 步骤 | 文件路径 | 关键函数/组件 | 行号 |
|------|----------|--------------|------|
| 设置页面 | `frontend/src/app/(dashboard)/settings/api-keys/page.tsx` | `ApiKeysPage` | 1 ~ 1448 |
| 侧边栏入口 | `frontend/src/components/layout/AppSidebar.tsx` | Models 导航 | 69 |
| Credential Hooks | `frontend/src/lib/hooks/use-credentials.ts` | `useCreateCredential/useTestCredential/useDiscoverModels` | 1 ~ 230 |
| Credential API | `frontend/src/lib/api/credentials.ts` | `credentialsApi` | 1 ~ 100 |
| Model Hooks | `frontend/src/lib/hooks/use-models.ts` | `useModels/useModelDefaults/useTestModel` | 1 ~ 230 |
| Model API | `frontend/src/lib/api/models.ts` | `modelsApi` | 1 ~ 100 |
| 后端 Router | `api/routers/credentials.py` | `create_credential/discover/register-models/test` | 139 ~ 430 |
| 后端 Router | `api/routers/models.py` | `get_defaults/update_defaults/test_model/auto-assign` | 169 ~ 780 |
| Credential Service | `api/credentials_service.py` | `test_credential/discover_with_config` | 365 ~ 671 |
| 加密工具 | `sunrise_note/utils/encryption.py` | `encrypt_value/decrypt_value` | 128 ~ 198 |
| Credential Domain | `sunrise_note/domain/credential.py` | `Credential._prepare_save_data/get` | 155 ~ 259 |
| ModelManager | `sunrise_note/ai/models.py` | `get_model/get_default_model` | 98 ~ 264 |
| 模型测试 | `sunrise_note/ai/connection_tester.py` | `test_individual_model` / `TEST_MODELS` | 18 ~ 329 |
| 模型发现 | `sunrise_note/ai/model_discovery.py` | `discover_provider_models` | 719 ~ 761 |
| Key Provider | `sunrise_note/ai/key_provider.py` | `provision_provider_keys` | 113 ~ 280 |
| Provision | `sunrise_note/ai/provision.py` | `provision_langchain_model` | 10 ~ 61 |
| credential 表 | `sunrise_note/database/migrations_pg/versions/` | credential 定义 | 6 ~ 29 |
| model 表外键 | `sunrise_note/database/migrations_pg/versions/` | model.credential | 28 ~ 29 |
| default_models | `sunrise_note/ai/models.py` | `DefaultModels` | 62 ~ 95 |

---

## 5. 这个用例学到的核心概念

| 概念 | 解释 |
|------|------|
| Credential | AI 服务凭据（API Key 等） |
| Model | 具体某个 AI 模型记录 |
| 模型发现 | 从 Provider API 自动拉取模型列表 |
| 默认模型 | 7 个槽位，供各 AI 功能默认使用 |
| Fernet 加密 | 对称加密存储 API Key |
| Esperanto | 统一接入多提供商 AI 的库 |
| ModelManager | 按 ID/类型实例化模型 |
| 环境变量兜底 | 无 Credential 时从环境变量读 key |

---

## 6. 下一步

最后一个用例是 **Transformation**，它让你能自定义 AI 转换 Prompt：

→ [10-transformation.md](10-transformation.md)
