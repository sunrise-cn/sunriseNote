# AI 提供商 - 比较与选择指南

Open Notebook 支持 17+ AI 提供商。本指南帮助你**根据自己的需求选择合适的提供商**。

> 💡 **只想设置提供商？** 跳转到 [配置指南](../5-CONFIGURATION/ai-providers.md) 获取详细设置说明。

---

## 快速决策：选择哪个提供商？

### 云端提供商（最简单）

**OpenAI（推荐）**
- 成本：~$0.03-0.15 per 1K tokens
- 速度：非常快
- 质量：优秀
- 最适合：大多数用户（最佳质量/价格平衡）

→ [设置指南](../5-CONFIGURATION/ai-providers.md#openai)

**Anthropic (Claude)**
- 成本：~$0.80-3.00 per 1M tokens
- 速度：快
- 质量：优秀
- 最适合：长上下文（200K tokens）、推理、最新 AI
- 优势：卓越的长上下文处理

→ [设置指南](../5-CONFIGURATION/ai-providers.md#anthropic-claude)

**Google Gemini**
- 成本：~$0.075-0.30 per 1K tokens
- 速度：非常快
- 质量：良好到优秀
- 最适合：多模态（图片、音频、视频）
- 优势：最长上下文（最高 2M tokens）

→ [设置指南](../5-CONFIGURATION/ai-providers.md#google-gemini)

**Groq（超快）**
- 成本：~$0.05 per 1M tokens（最便宜）
- 速度：超快（可用最快）
- 质量：良好
- 最适合：预算意识、转换、速度关键任务
- 劣势：模型选择有限

→ [设置指南](../5-CONFIGURATION/ai-providers.md#groq)

**OpenRouter（100+ 模型）**
- 成本：按模型付费（差异大）
- 速度：因模型而异
- 质量：因模型而异
- 最适合：模型比较、测试、统一计费
- 优势：一个 API 密钥访问 100+ 不同提供商模型

→ [设置指南](../5-CONFIGURATION/ai-providers.md#openrouter)

**DashScope (Qwen)**
- 成本：~$0.01-0.06 per 1K tokens
- 速度：快
- 质量：良好
- 最适合：亚洲用户、阿里云生态
- 优势：有竞争力的价格、强大多语言支持

→ [设置指南](../5-CONFIGURATION/ai-providers.md#dashscope-qwen)

**MiniMax**
- 成本：因模型而异
- 速度：快
- 质量：良好
- 最适合：长上下文任务（204K tokens）
- 优势：非常长的上下文窗口

→ [设置指南](../5-CONFIGURATION/ai-providers.md#minimax)

### 本地 / 自托管（免费）

**Ollama（本地推荐）**
- 成本：免费（仅电费）
- 速度：取决于硬件（CPU 慢，GPU 快）
- 质量：良好（开源模型）
- 设置：10 分钟
- 最适合：隐私优先、离线使用
- 隐私：100% 本地， nothing leaves your machine

→ [设置指南](../5-CONFIGURATION/ai-providers.md#ollama-recommended-for-local)

**LM Studio（替代方案）**
- 成本：免费（仅电费）
- 速度：取决于硬件
- 质量：良好（与 Ollama 相同模型）
- 设置：15 分钟（GUI 界面）
- 最适合：偏好 GUI 而非 CLI 的非技术用户
- 隐私：100% 本地

→ [设置指南](../5-CONFIGURATION/ai-providers.md#lm-studio-local-alternative)

### 企业

**Azure OpenAI**
- 成本：与 OpenAI 相同（按量付费）
- 速度：非常快
- 质量：优秀（与 OpenAI 相同模型）
- 设置：10 分钟（更复杂）
- 最适合：企业、合规（HIPAA、SOC2）、VPC 集成

→ [设置指南](../5-CONFIGURATION/ai-providers.md#azure-openai)

---

## 比较表

| Provider | Speed | Cost | Quality | Privacy | Setup | Context |
|----------|-------|------|---------|---------|-------|---------|
| **OpenAI** | Very Fast | $$ | Excellent | Low | 5 min | 128K |
| **Anthropic** | Fast | $$ | Excellent | Low | 5 min | 200K |
| **Google** | Very Fast | $$ | Good-Excellent | Low | 5 min | 2M |
| **Groq** | Ultra Fast | $ | Good | Low | 5 min | 32K |
| **OpenRouter** | Varies | Varies | Varies | Low | 5 min | Varies |
| **DashScope** | Fast | $ | Good | Low | 5 min | Varies |
| **MiniMax** | Fast | $$ | Good | Low | 5 min | 204K |
| **Ollama** | Slow-Medium | Free | Good | Max | 10 min | Varies |
| **LM Studio** | Slow-Medium | Free | Good | Max | 15 min | Varies |
| **Azure** | Very Fast | $$ | Excellent | High | 10 min | 128K |

---

## 选择你的提供商

### 我想要最简单的设置
→ **OpenAI** — 最受欢迎，最佳社区支持

### 我有无限预算
→ **OpenAI** — 最佳质量

### 我想省钱
→ **Groq** — 最便宜云端（$0.05 per 1M tokens）

### 我想要隐私/离线
→ **Ollama** — 免费、本地、私密

### 我想要 GUI（非 CLI）
→ **LM Studio** — 桌面应用

### 我在企业环境
→ **Azure OpenAI** — 合规、支持

### 我需要长上下文（200K+ tokens）
→ **Anthropic** — 最佳长上下文模型

### 我需要多模态（图片、音频、视频）
→ **Google Gemini** — 最佳多模态支持

### 我想要一个 API 密钥访问许多模型
→ **OpenRouter** — 100+ 模型，统一计费

---

## 准备设置你的提供商？

现在你已经选择了提供商，跟随详细设置说明：

→ **[AI 提供商配置指南](../5-CONFIGURATION/ai-providers.md)**

本指南包括：
- 通过 Settings UI 为每个提供商进行逐步设置
- 如何添加凭证、测试连接、发现模型
- 模型选择和推荐
- 每个提供商的故障排除
- 硬件要求（本地提供商）
- 成本优化技巧

---

## 成本估算

### OpenAI
```
Light use (10 chats/day): $1-5/month
Medium use (50 chats/day): $10-30/month
Heavy use (all-day use): $50-100+/month
```

### Anthropic
```
Light use: $1-3/month
Medium use: $5-20/month
Heavy use: $20-50+/month
```

### Groq
```
Light use: $0-1/month
Medium use: $2-5/month
Heavy use: $5-20/month
```

### Ollama
```
Any use: Free (electricity only)
8GB GPU running 24/7: ~$10/month electricity
```

---

## 下一步

1. **你已选择提供商**（来自本比较指南）
2. **跟随设置指南**：[AI 提供商配置](../5-CONFIGURATION/ai-providers.md)
3. **在 Settings → API Keys 添加你的凭证**
4. **测试连接并发现模型**
5. **开始使用 Open Notebook！**

---

## 需要帮助？

- **设置问题？** 参见 [AI 提供商配置](../5-CONFIGURATION/ai-providers.md) 获取每个提供商的详细故障排除
- **一般问题？** 参见 [故障排除指南](../6-TROUBLESHOOTING/index.md)
- **问题？** 加入 [Discord 社区](https://discord.gg/37XJPXfz2w)
