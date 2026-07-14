# 安装指南

根据你的设置和使用场景选择安装路径。

## 快速决策：选择哪条路径？

### 🚀 我想要最简单的设置（大多数人推荐）
**→ [Docker Compose](docker-compose.md)** - 多容器设置，生产就绪
- ✅ 所有功能正常工作
- ✅ 服务分离清晰
- ✅ 易于扩展
- ✅ 支持 Mac、Windows、Linux
- ⏱️ 5 分钟即可运行

---

### 🏠 我想把所有东西放在一个容器中（已弃用）
**→ [单容器](single-container.md)** - 已弃用，将在 v2 中移除
- ⚠️ **已弃用** — 请改用 Docker Compose
- 在 v2 发布前仍受支持

---

### 👨‍💻 我想开发/贡献（仅开发者）
**→ [从源码安装](from-source.zh.md)** - 克隆仓库，本地设置
- ✅ 完全控制代码
- ✅ 易于调试
- ✅ 可修改和测试
- ⚠️ 需要 Python 3.11+、Node.js
- ⏱️ 10 分钟即可运行

---

### 🪟 我在 Windows 上，无法使用 Docker/WSL
**→ [Windows 原生安装](windows-native.md)** - 原生运行，无需 Docker 或 WSL
- ✅ 支持 Windows ARM64
- ✅ 适用于没有 Hyper-V/Docker Desktop 的系统
- ⚠️ 需要 Python 3.12+、Node.js、PostgreSQL（+ pgvector）、uv
- ⏱️ 15 分钟即可运行

---

## 系统要求

### 最低配置
- **内存**：4GB
- **存储**：2GB 应用空间 + 文档空间
- **CPU**：任何现代处理器
- **网络**：互联网（离线设置可选）

### 推荐配置
- **内存**：8GB+
- **存储**：10GB+（文档和模型）
- **CPU**：多核处理器
- **GPU**：可选（加速本地 AI 模型）

---

## AI 提供商选项

### 云端（按量付费）
- **OpenAI** - GPT-4、GPT-4o，快速且强大
- **Anthropic (Claude)** - Claude 3.5 Sonnet，推理能力出色
- **Google Gemini** - 多模态，性价比高
- **Groq** - 超快推理
- **其他**：Mistral、DeepSeek、xAI、OpenRouter

**成本**：通常每 1K tokens $0.01-$0.10
**速度**：快（亚秒级）
**隐私**：数据发送到云端

### 本地（免费、私密）
- **Ollama** - 本地运行开源模型
- **LM Studio** - 本地模型桌面应用
- **Hugging Face 模型** - 下载并运行

**成本**：$0（只需电费）
**速度**：取决于硬件（慢到中等）
**隐私**：100% 离线

---

## 选择路径

**已经知道该走哪条路？** 选择你的安装路径：

- [Docker Compose](docker-compose.md) - **大多数用户**
- [单容器](single-container.md) - **已弃用**
- [从源码安装](from-source.zh.md) - **开发者**

> **隐私优先？** 任何安装方式都可以搭配 Ollama 实现 100% 本地 AI。参见 [本地快速开始](../0-START-HERE/quick-start-local.zh.md)。

---

## 安装前检查清单

安装前需要准备：

- [ ] **Docker**（Docker 方式）或 **Node.js 18+**（源码方式）
- [ ] **AI 提供商 API 密钥**（OpenAI、Anthropic 等）或愿意使用免费本地模型
- [ ] **至少 4GB 可用内存**
- [ ] **稳定的网络**（或使用 Ollama 离线设置）

---

## 详细安装说明

### Docker 用户
1. 安装 [Docker Desktop](https://docker.com/products/docker-desktop)
2. 跟随 [Docker Compose](docker-compose.md) 安装
3. 跟随逐步指南
4. 访问 `http://localhost:8502`

### 源码安装（开发者）
1. 安装 Python 3.11+、Node.js 18+、Git
2. 跟随 [从源码安装](from-source.zh.md)
3. 运行 `make start-all`
4. 访问 `http://localhost:8502`（前端）或 `http://localhost:5055`（API）

---

## 安装完成后

启动后：

1. **配置模型** - 在 Settings 中选择 AI 提供商
2. **创建第一个笔记本** - 开始组织研究
3. **添加来源** - PDF、网页链接、文档
4. **探索功能** - 聊天、搜索、转换
5. **阅读完整指南** - [用户指南](../3-USER-GUIDE/index.zh.md)

---

## 安装期间故障排除

**遇到问题？** 查看所选安装指南中的故障排除部分，或参见 [快速修复](../6-TROUBLESHOOTING/quick-fixes.zh.md)。

---

## 生产部署

用于生产环境？查看额外资源：

- [安全加固](../5-CONFIGURATION/security.zh.md)
- [反向代理设置](../5-CONFIGURATION/reverse-proxy.md)
- [性能调优](../5-CONFIGURATION/advanced.md)
