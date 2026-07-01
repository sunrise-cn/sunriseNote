# 硅基流动（SiliconFlow）模型配置指南

> 配置时间：2026-07-01
> 当前分支：`explore/project-run`
> 适用场景：Open Notebook 通过 Docker 运行，使用 SiliconFlow 提供的 OpenAI 兼容 API

---

## 提供商信息

- **名称**：硅基流动（SiliconFlow）
- **API 类型**：OpenAI 兼容
- **Base URL**：`https://api.siliconflow.cn/v1`
- **语言模型**：`deepseek-ai/DeepSeek-V3`
- **Embedding 模型**：`BAAI/bge-m3`

> 你需要先注册 SiliconFlow 账号并获取 API Key：https://siliconflow.cn

---

## 配置步骤

### 第一步：获取 API Key

1. 访问 https://siliconflow.cn 并登录
2. 进入控制台 → API 密钥
3. 创建新的 API Key
4. 复制并妥善保存（只显示一次）

### 第二步：在 Open Notebook 中添加 Credential

1. 打开 Open Notebook Web UI：http://localhost:8502
2. 进入 **Manage → Models**（或 **Settings → API Keys**）
3. 点击 **Add Credential**
4. 选择提供商：**OpenAI-Compatible**
5. 填写以下信息：

| 字段 | 值 |
|---|---|
| Name | `SiliconFlow` |
| Base URL | `https://api.siliconflow.cn/v1` |
| API Key | 你的 SiliconFlow API Key |
| Modalities | `language`（语言模型）+ `embedding`（嵌入模型） |

6. 点击 **Save**
7. 点击 **Test Connection**，确认连接成功

### 第三步：注册模型

#### 1. 注册语言模型

1. 在 **Manage → Models** 中点击 **Add Model** 或 **Discover Models**
2. 配置语言模型：

| 字段 | 值 |
|---|---|
| Provider | `openai_compatible` / SiliconFlow |
| Model ID | `deepseek-ai/DeepSeek-V3` |
| Display Name | `SiliconFlow DeepSeek-V3` |
| Type | Language Model |
| Max Tokens | 64000（DeepSeek-V3 支持长上下文，可根据需要调整） |

3. 点击 **Save**

#### 2. 注册 Embedding 模型

1. 再次点击 **Add Model**
2. 配置 Embedding 模型：

| 字段 | 值 |
|---|---|
| Provider | `openai_compatible` / SiliconFlow |
| Model ID | `BAAI/bge-m3` |
| Display Name | `SiliconFlow bge-m3` |
| Type | Embedding Model |
| Dimensions | 1024（bge-m3 默认输出维度） |

3. 点击 **Save**

> 如果自动发现模型失败，请手动添加上述两个模型。

### 第四步：设置默认模型

1. 进入 **Manage → Models**
2. 找到 **Default Model Assignments** 区域
3. 设置：
   - **Default Language Model**：`SiliconFlow DeepSeek-V3`
   - **Default Embedding Model**：`SiliconFlow bge-m3`
4. 点击 **Save** 或 **Auto-Assign Defaults**

---

## 验证配置

### 方法一：在 UI 中测试

1. 进入 **Manage → Models**
2. 找到 SiliconFlow credential
3. 点击 **Test Connection**
4. 应显示连接成功

### 方法二：通过 API 测试

在终端中执行：

```bash
# 测试语言模型
curl https://api.siliconflow.cn/v1/chat/completions \
  -H "Authorization: Bearer $SILICONFLOW_API_KEY" \
  -H "Content-Type: application/json" \
  -d '{
    "model": "deepseek-ai/DeepSeek-V3",
    "messages": [{"role": "user", "content": "Hello"}],
    "max_tokens": 50
  }'

# 测试 Embedding 模型
curl https://api.siliconflow.cn/v1/embeddings \
  -H "Authorization: Bearer $SILICONFLOW_API_KEY" \
  -H "Content-Type: application/json" \
  -d '{
    "model": "BAAI/bge-m3",
    "input": "Hello world"
  }'
```

将 `$SILICONFLOW_API_KEY` 替换为你的实际 API Key。

### 方法三：创建笔记本测试

1. 在 Open Notebook 中创建一个新笔记本
2. 添加一个文本来源："Open Notebook 是一个开源的 AI 研究助手。"
3. 等待处理完成（状态变为 Ready）
4. 进入 Chat，选择该来源，提问："这是什么工具？"
5. 如果 DeepSeek-V3 回复，说明语言模型配置成功
6. 进入 Search，搜索 "AI 助手"，如果返回结果，说明 Embedding 模型配置成功

---

## 常见问题

### 问题 1：Test Connection 失败

**可能原因**：
- API Key 错误
- Base URL 拼写错误
- 网络无法访问 `api.siliconflow.cn`
- 余额不足

**排查**：
```bash
curl https://api.siliconflow.cn/v1/models \
  -H "Authorization: Bearer 你的API_KEY"
```

如果返回 401，检查 API Key；如果超时，检查网络。

### 问题 2：模型未显示在列表中

**解决**：
- 手动添加模型，不要依赖自动发现
- 确保 Model ID 完全匹配：`deepseek-ai/DeepSeek-V3` 和 `BAAI/bge-m3`
- 检查模型是否关联到 SiliconFlow credential

### 问题 3：聊天时报错 "model not found"

**解决**：
- 确认默认语言模型已正确设置为 `deepseek-ai/DeepSeek-V3`
- 确认该模型关联的 credential 是 SiliconFlow
- 检查 SiliconFlow 控制台中是否有该模型的调用权限

### 问题 4：搜索无结果或 Embedding 失败

**解决**：
- 确认默认 Embedding 模型已设置为 `BAAI/bge-m3`
- 重新处理已有来源（删除后重新添加，或等待新来源处理完成）
- 检查 API 日志：`docker compose logs -f open_notebook`

---

## 可选：通过环境变量预配置（不推荐）

虽然 Open Notebook 推荐通过 UI 配置，但也可以在 `.env` 中设置（legacy 方式，功能可能受限）：

```bash
# .env
OPENAI_COMPATIBLE_BASE_URL=https://api.siliconflow.cn/v1
OPENAI_COMPATIBLE_API_KEY=你的API_KEY
```

修改后重启容器：

```bash
docker compose restart open_notebook
```

> **注意**：环境变量方式不如 UI 配置灵活，且 Embedding 模型仍需在 UI 中单独设置。建议优先使用 UI 配置。

---

## 配置检查清单

- [ ] 已注册 SiliconFlow 账号并获取 API Key
- [ ] 在 Open Notebook 中添加了 OpenAI-Compatible credential
- [ ] Base URL 为 `https://api.siliconflow.cn/v1`
- [ ] Test Connection 成功
- [ ] 已添加语言模型 `deepseek-ai/DeepSeek-V3`
- [ ] 已添加 Embedding 模型 `BAAI/bge-m3`
- [ ] 默认语言模型设置为 DeepSeek-V3
- [ ] 默认 Embedding 模型设置为 bge-m3
- [ ] 已创建笔记本并测试 Chat 和 Search

---

## 参考链接

- SiliconFlow 官网：https://siliconflow.cn
- SiliconFlow 模型广场：https://siliconflow.cn/models
- Open Notebook OpenAI 兼容提供商文档：[docs/5-CONFIGURATION/openai-compatible.md](../docs/5-CONFIGURATION/openai-compatible.md)
