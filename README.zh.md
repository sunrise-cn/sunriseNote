<a id="readme-top"></a>

[![Forks][forks-shield]][forks-url]
[![Stargazers][stars-shield]][stars-url]
[![Issues][issues-shield]][issues-url]
[![MIT License][license-shield]][license-url]

<!-- 项目 LOGO -->
<br />
<div align="center">
  <a href="https://github.com/sunrise-cn/sunriseNote">
    <img src="docs/assets/hero.svg" alt="Logo">
  </a>

  <h3 align="center">Sunrise Note</h3>

  <p align="center">
    一个开源、注重隐私的 Google Notebook LM 替代品！
    <br /><strong>加入我们的 <a href="https://discord.gg/37XJPXfz2w">Discord 服务器</a>，获取帮助、分享工作流想法、建议新功能！</strong>
    <br />
    <a href="https://www.sunrise-note.ai"><strong>访问官网 »</strong></a>
    <br />
    <br />
    <a href="docs/0-START-HERE/index.zh.md">📚 开始使用</a>
    ·
    <a href="docs/3-USER-GUIDE/index.zh.md">📖 用户指南</a>
    ·
    <a href="docs/2-CORE-CONCEPTS/index.zh.md">✨ 功能特性</a>
    ·
    <a href="docs/1-INSTALLATION/index.zh.md">🚀 部署</a>
  </p>
</div>

<p align="center">
<a href="https://trendshift.io/repositories/14536" target="_blank"><img src="https://trendshift.io/api/badge/repositories/14536" alt="sunrise-cn%2Fsunrise-note | Trendshift" style="width: 250px; height: 55px;" width="250" height="55"/></a>
</p>

<div align="center">
  <!-- 保留这些链接，翻译版本会自动随 README 更新 -->
  <a href="https://zdoc.app/de/sunrise-cn/sunriseNote">Deutsch</a> | 
  <a href="https://zdoc.app/es/sunrise-cn/sunriseNote">Español</a> | 
  <a href="https://zdoc.app/fr/sunrise-cn/sunriseNote">français</a> | 
  <a href="https://zdoc.app/ja/sunrise-cn/sunriseNote">日本語</a> | 
  <a href="https://zdoc.app/ko/sunrise-cn/sunriseNote">한국어</a> | 
  <a href="https://zdoc.app/pt/sunrise-cn/sunriseNote">Português</a> | 
  <a href="https://zdoc.app/ru/sunrise-cn/sunriseNote">Русский</a> | 
  <a href="https://zdoc.app/zh/sunrise-cn/sunriseNote">中文</a>
</div>

## 一个私密、多模型、100% 本地、功能齐全的 Notebook LM 替代品

![New Notebook](docs/assets/asset_list.png)

在人工智能主导的世界中，拥有思考 🧠 和获取新知识 💡 的能力，不应成为少数人的特权，也不应被单一提供商所限制。

**Sunrise Note 让你能够：**
- 🔒 **掌控你的数据** - 让你的研究保持私密和安全
- 🤖 **选择你的 AI 模型** - 支持 18+ 家提供商，包括 OpenAI、Anthropic、Ollama、LM Studio 等
- 📚 **组织多模态内容** - PDF、视频、音频、网页等
- 🎙️ **生成专业播客** - 高级多说话人播客生成
- 🔍 **智能搜索** - 跨所有内容的全文和向量搜索
- 💬 **上下文聊天** - 由你的研究材料驱动的 AI 对话
- 🌐 **多语言 UI** - 支持英语、葡萄牙语、简体中文、繁体中文、日语、俄语和孟加拉语

了解更多项目信息请访问 [https://www.sunrise-note.ai](https://www.sunrise-note.ai)

---

## 🆚 Sunrise Note vs Google Notebook LM

| 功能 | Sunrise Note | Google Notebook LM | 优势 |
|---------|---------------|--------------------|-----------|
| **隐私与控制** | 自托管，数据归你 | 仅限 Google 云端 | 完全数据主权 |
| **AI 提供商选择** | 18+ 提供商（OpenAI、Anthropic、Ollama、LM Studio 等） | 仅限 Google 模型 | 灵活且可优化成本 |
| **播客说话人** | 1-4 位说话人，支持自定义 profile | 仅 2 位说话人 | 极高灵活性 |
| **内容转换** | 自定义与内置转换 | 选项有限 | 无限处理能力 |
| **API 访问** | 完整 REST API | 无 API | 完全自动化 |
| **部署** | Docker、云端或本地 | 仅 Google 托管 | 随处部署 |
| **引用** | 基础引用（将持续改进） | 带来源的全面引用 | 研究完整性 |
| **定制化** | 开源，完全可定制 | 封闭系统 | 无限可扩展性 |
| **成本** | 仅支付 AI 使用费 | 免费层 + 月订阅 | 透明且可控 |

**为什么选择 Sunrise Note？**
- 🔒 **隐私优先**：你的敏感研究完全私密
- 💰 **成本控制**：选择更便宜的 AI 提供商，或使用 Ollama 本地运行
- 🎙️ **更优秀的播客**：完整脚本控制和多说话人灵活性，胜过有限的 2 说话人深度探讨格式
- 🔧 **无限定制**：按需修改、扩展和集成
- 🌐 **无供应商锁定**：切换提供商、随处部署、拥有自己的数据

### 构建技术

[![Python][Python]][Python-url] [![Next.js][Next.js]][Next-url] [![React][React]][React-url] [![SurrealDB][SurrealDB]][SurrealDB-url] [![LangChain][LangChain]][LangChain-url]

## 🚀 快速开始（2 分钟）

### 前置要求
- 已安装 [Docker Desktop](https://www.docker.com/products/docker-desktop/)
- 就这些！（API 密钥稍后可在 UI 中配置）

### 第一步：获取 docker-compose.yml

**选项 A：** 直接下载
```bash
curl -o docker-compose.yml https://raw.githubusercontent.com/sunrise-cn/sunriseNote/main/docker-compose.yml
```

**选项 B：** 手动创建文件
复制以下内容到名为 `docker-compose.yml` 的新文件：

```yaml
services:
  surrealdb:
    image: surrealdb/surrealdb:v2
    command: start --log info --user root --pass root rocksdb:/mydata/mydatabase.db
    user: root
    ports:
      - "8000:8000"
    volumes:
      - ./surreal_data:/mydata
    restart: always

  sunrise_note:
    image: sunrise-cn/sunrise-note:v1-latest
    ports:
      - "8502:8502"
      - "5055:5055"
    environment:
      - SUNRISE_NOTE_ENCRYPTION_KEY=change-me-to-a-secret-string
      - SURREAL_URL=ws://surrealdb:8000/rpc
      - SURREAL_USER=root
      - SURREAL_PASSWORD=root
      - SURREAL_NAMESPACE=sunrise_note
      - SURREAL_DATABASE=sunrise_note
    volumes:
      - ./notebook_data:/app/data
    depends_on:
      - surrealdb
    restart: always
```

### 第二步：设置加密密钥
编辑 `docker-compose.yml`，修改这一行：
```yaml
- SUNRISE_NOTE_ENCRYPTION_KEY=change-me-to-a-secret-string
```
改为任意密钥（例如 `my-super-secret-key-123`）

### 第三步：启动服务
```bash
docker compose up -d
```

等待 15-20 秒，然后打开：**http://localhost:8502**

### 第四步：配置 AI 提供商
1. 进入 **Models**，选择你的提供商（OpenAI、Anthropic、Google 等）
2. 点击 **+ Add Configuration**
3. 粘贴你的 API 密钥并根据需要填写其他信息，然后点击 **Add Configuration**
4. 点击 **Test** 测试连接
5. 点击 **Sync Models**，勾选要包含的模型
6. 在 **Default Model Assignments** 下，点击 **Auto-Assign Defaults** 或手动指定各用途的模型

完成！你可以创建第一个笔记本了。

> **需要 API 密钥？** 从以下渠道获取：
> [OpenAI](https://platform.openai.com/api-keys) · [Anthropic](https://console.anthropic.com/) · [Google](https://aistudio.google.com/) · [Groq](https://console.groq.com/)（免费层）

> **想要免费的本地 AI？** 查看 [examples/docker-compose-ollama.yml](examples/) 了解 Ollama  setup

---

### 📚 更多安装选项

- **[使用 Ollama（免费本地 AI）](examples/docker-compose-ollama.yml)** - 无需 API 费用本地运行模型
- **[从源码安装（开发者）](docs/1-INSTALLATION/from-source.zh.md)** - 用于开发和贡献
- **[完整安装指南](docs/1-INSTALLATION/index.zh.md)** - 所有部署场景

---

### 📖 需要帮助？

- **🤖 AI 安装助手**：[专门帮你安装的 CustomGPT](https://chatgpt.com/g/g-68776e2765b48191bd1bae3f30212631-sunrise-note-installation-assistant)
- **🆘 故障排除**：[5 分钟故障排除指南](docs/6-TROUBLESHOOTING/quick-fixes.zh.md)
- **💬 社区支持**：[Discord 服务器](https://discord.gg/37XJPXfz2w)
- **🐛 报告问题**：[GitHub Issues](https://github.com/sunrise-cn/sunriseNote/issues)

---

## Star 历史

[![Star History Chart](https://api.star-history.com/svg?repos=sunrise-cn/sunriseNote&type=date&legend=top-left)](https://www.star-history.com/#sunrise-cn/sunriseNote&type=date&legend=top-left)

## 提供商支持矩阵

得益于 [Esperanto](https://github.com/lfnovo/esperanto) 库，我们开箱即用地支持以下提供商！

| Provider     | LLM 支持 | Embedding 支持 | 语音转文字 | 文字转语音 |
|--------------|-------------|------------------|----------------|----------------|
| OpenAI       | ✅          | ✅               | ✅             | ✅             |
| Anthropic    | ✅          | ❌               | ❌             | ❌             |
| Groq         | ✅          | ❌               | ✅             | ❌             |
| Google (GenAI) | ✅          | ✅               | ✅             | ✅             |
| Vertex AI    | ✅          | ✅               | ❌             | ✅             |
| Ollama       | ✅          | ✅               | ❌             | ❌             |
| Perplexity   | ✅          | ❌               | ❌             | ❌             |
| ElevenLabs   | ❌          | ❌               | ✅             | ✅             |
| Deepgram     | ❌          | ❌               | ❌             | ✅             |
| Azure OpenAI | ✅          | ✅               | ✅             | ✅             |
| Mistral      | ✅          | ✅               | ✅             | ✅             |
| DeepSeek     | ✅          | ❌               | ❌             | ❌             |
| Voyage       | ❌          | ✅               | ❌             | ❌             |
| xAI          | ✅          | ❌               | ❌             | ✅             |
| OpenRouter   | ✅          | ✅               | ❌             | ❌             |
| DashScope (Qwen) | ✅          | ❌               | ❌             | ❌             |
| MiniMax      | ✅          | ❌               | ❌             | ❌             |
| OpenAI Compatible* | ✅          | ✅               | ✅             | ✅             |

*支持 LM Studio 及任何 OpenAI 兼容端点

## ✨ 主要功能

### 核心能力
- **🔒 隐私优先**：你的数据由你掌控 - 无需依赖云端
- **🎯 多笔记本组织**：无缝管理多个研究项目
- **📚 通用内容支持**：PDF、视频、音频、网页、Office 文档等
- **🤖 多模型 AI 支持**：18+ 提供商，包括 OpenAI、Anthropic、Ollama、Google、LM Studio 等
- **🎙️ 专业播客生成**：支持 Episode Profiles 的高级多说话人播客
- **🔍 智能搜索**：跨所有内容的全文和向量搜索
- **💬 上下文感知聊天**：由你的研究材料驱动的 AI 对话
- **📝 AI 辅助笔记**：生成洞察或手动撰写笔记

### 高级功能
- **⚡ 推理模型支持**：完整支持 DeepSeek-R1、Qwen3 等思考模型
- **🔧 内容转换**：强大的可定制操作，用于总结和提取洞察
- **🌐 全面 REST API**：完整程序化访问，支持自定义集成 [![API Docs](https://img.shields.io/badge/API-Documentation-blue?style=flat-square)](http://localhost:5055/docs)
- **🔐 可选密码保护**：为公开部署提供认证
- **📊 精细上下文控制**：精确选择要与 AI 模型共享的内容
- **📎 引用**：获取带正确来源引用的答案

## 播客功能

[![查看我们的播客示例](https://img.youtube.com/vi/D-760MlGwaI/0.jpg)](https://www.youtube.com/watch?v=D-760MlGwaI)

## 📚 文档

### 入门
- **[📖 介绍](docs/0-START-HERE/index.zh.md)** - 了解 Sunrise Note 提供什么
- **[⚡ 快速开始](docs/0-START-HERE/quick-start-local.zh.md)** - 5 分钟内上手
- **[🔧 安装](docs/1-INSTALLATION/index.zh.md)** - 完整安装指南
- **[🎯 你的第一个笔记本](docs/3-USER-GUIDE/creating-notebooks.zh.md)** - 分步教程

### 用户指南
- **[📱 界面概览](docs/3-USER-GUIDE/interface-overview.zh.md)** - 了解界面布局
- **[📚 笔记本](docs/2-CORE-CONCEPTS/notebooks-sources-notes.zh.md)** - 组织你的研究
- **[📄 来源](docs/3-USER-GUIDE/adding-sources.zh.md)** - 管理内容类型
- **[📝 笔记](docs/3-USER-GUIDE/working-with-notes.zh.md)** - 创建和管理笔记
- **[💬 聊天](docs/3-USER-GUIDE/chat-effectively.zh.md)** - AI 对话
- **[🔍 搜索](docs/3-USER-GUIDE/search.zh.md)** - 查找信息

### 高级主题
- **[🎙️ 播客生成](docs/2-CORE-CONCEPTS/podcasts-explained.zh.md)** - 创建专业播客
- **[🔧 内容转换](docs/3-USER-GUIDE/transformations.zh.md)** - 自定义内容处理
- **[🤖 AI 模型](docs/4-AI-PROVIDERS/index.zh.md)** - AI 模型配置
- **[🔌 MCP 集成](docs/5-CONFIGURATION/mcp-integration.zh.md)** - 连接 Claude Desktop、VS Code 等 MCP 客户端
- **[🔧 REST API 参考](docs/7-DEVELOPMENT/api-reference.zh.md)** - 完整 API 文档
- **[🔐 安全](docs/5-CONFIGURATION/security.zh.md)** - 密码保护和隐私
- **[🚀 部署](docs/1-INSTALLATION/index.zh.md)** - 所有场景的完整部署指南

<p align="right">(<a href="#readme-top">返回顶部</a>)</p>

## 🗺️ 路线图

### 即将推出的功能
- **实时前端更新**：更流畅的实时 UI 更新体验
- **异步处理**：通过异步内容处理提升 UI 响应速度
- **跨笔记本来源**：跨项目复用研究材料
- **书签集成**：连接你喜欢的书签应用

### 最近完成 ✅
- **Next.js 前端**：基于现代 React 的前端，性能更佳
- **全面 REST API**：所有功能的完整程序化访问
- **多模型支持**：18+ AI 提供商，包括 OpenAI、Anthropic、Ollama、LM Studio
- **高级播客生成器**：支持 Episode Profiles 的专业多说话人播客
- **内容转换**：强大的可定制内容处理操作
- **增强引用**：改进了来源引用的布局和控制
- **多聊天会话**：在笔记本内管理不同对话

查看 [open issues](https://github.com/sunrise-cn/sunriseNote/issues) 获取完整的功能建议和已知问题列表。

<p align="right">(<a href="#readme-top">返回顶部</a>)</p>

## 📖 需要帮助？
- **🤖 AI 安装助手**：我们有一个[专门帮你安装 Sunrise Note 的 CustomGPT](https://chatgpt.com/g/g-68776e2765b48191bd1bae3f30212631-sunrise-note-installation-assistant) - 它会一步步指导你！
- **刚接触 Sunrise Note？** 从我们的[入门指南](docs/0-START-HERE/index.zh.md)开始
- **需要安装帮助？** 查看我们的[安装指南](docs/1-INSTALLATION/index.zh.md)
- **想看实际效果？** 尝试我们的[快速开始教程](docs/0-START-HERE/quick-start-local.zh.md)

## 🤝 社区与贡献

### 加入社区
- 💬 **[Discord 服务器](https://discord.gg/37XJPXfz2w)** - 获取帮助、分享想法、与其他用户交流
- 🐛 **[GitHub Issues](https://github.com/sunrise-cn/sunriseNote/issues)** - 报告 bug 和请求功能
- ⭐ **给本仓库点 Star** - 表达支持，帮助更多人发现 Sunrise Note

### 贡献
我们欢迎贡献！尤其需要以下方面的帮助：
- **前端开发**：改进我们现代的 Next.js/React UI
- **测试与 Bug 修复**：让 Sunrise Note 更健壮
- **功能开发**：一起构建最酷的研究工具
- **文档**：改进指南和教程

**当前技术栈**：Python、FastAPI、Next.js、React、SurrealDB
**未来路线图**：实时更新、增强异步处理

查看我们的 [Contributing Guide](CONTRIBUTING.md) 了解如何开始贡献的详细信息。

<p align="right">(<a href="#readme-top">返回顶部</a>)</p>

## 📄 许可证

Sunrise Note 使用 MIT 许可证。详情请见 [LICENSE](LICENSE) 文件。

**社区支持**：
- 💬 [Discord 服务器](https://discord.gg/37XJPXfz2w) - 获取帮助、分享想法、与其他用户交流
- 🐛 [GitHub Issues](https://github.com/sunrise-cn/sunriseNote/issues) - 报告 bug 和请求功能
- 🌐 [官网](https://www.sunrise-note.ai) - 了解更多项目信息

<p align="right">(<a href="#readme-top">返回顶部</a>)</p>

<!-- MARKDOWN LINKS & IMAGES -->
<!-- https://www.markdownguide.org/basic-syntax/#reference-style-links -->
[contributors-shield]: https://img.shields.io/github/contributors/sunrise-cn/sunriseNote.svg?style=for-the-badge
[contributors-url]: https://github.com/sunrise-cn/sunriseNote/graphs/contributors
[forks-shield]: https://img.shields.io/github/forks/sunrise-cn/sunriseNote.svg?style=for-the-badge
[forks-url]: https://github.com/sunrise-cn/sunriseNote/network/members
[stars-shield]: https://img.shields.io/github/stars/sunrise-cn/sunriseNote.svg?style=for-the-badge
[stars-url]: https://github.com/sunrise-cn/sunriseNote/stargazers
[issues-shield]: https://img.shields.io/github/issues/sunrise-cn/sunriseNote.svg?style=for-the-badge
[issues-url]: https://github.com/sunrise-cn/sunriseNote/issues
[license-shield]: https://img.shields.io/github/license/sunrise-cn/sunriseNote.svg?style=for-the-badge
[license-url]: https://github.com/sunrise-cn/sunriseNote/blob/master/LICENSE.txt
[linkedin-shield]: https://img.shields.io/badge/-LinkedIn-black.svg?style=for-the-badge&logo=linkedin&colorB=555
[linkedin-url]: https://linkedin.com/in/lfnovo
[product-screenshot]: images/screenshot.png
[Next.js]: https://img.shields.io/badge/Next.js-000000?style=for-the-badge&logo=next.js&logoColor=white
[Next-url]: https://nextjs.org/
[React]: https://img.shields.io/badge/React-61DAFB?style=for-the-badge&logo=react&logoColor=black
[React-url]: https://reactjs.org/
[Python]: https://img.shields.io/badge/Python-3776AB?style=for-the-badge&logo=python&logoColor=white
[Python-url]: https://www.python.org/
[LangChain]: https://img.shields.io/badge/LangChain-3A3A3A?style=for-the-badge&logo=chainlink&logoColor=white
[LangChain-url]: https://www.langchain.com/
[SurrealDB]: https://img.shields.io/badge/SurrealDB-FF5E00?style=for-the-badge&logo=databricks&logoColor=white
[SurrealDB-url]: https://surrealdb.com/
