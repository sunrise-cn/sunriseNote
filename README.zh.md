<a id="readme-top"></a>

<div align="center">
  <a href="https://github.com/sunrise-cn/sunriseNote">
    <img src="docs/assets/hero.svg" alt="Sunrise Note" width="160">
  </a>

  <h1 align="center">Sunrise Note</h1>

  <p align="center">
    一个开源、隐私优先、支持多模型 AI 的研究笔记平台。
    <br />
    你的数据，你的模型，你的知识库。
  </p>

  <p align="center">
    <a href="https://github.com/sunrise-cn/sunriseNote/actions"><img src="https://img.shields.io/github/actions/workflow/status/sunrise-cn/sunriseNote/ci.yml?style=for-the-badge&logo=githubactions&logoColor=white&label=Build&labelColor=1a1a1a" alt="Build"></a>
    <a href="LICENSE"><img src="https://img.shields.io/badge/License-MIT-9cf?style=for-the-badge&logo=opensourceinitiative&logoColor=white&labelColor=1a1a1a" alt="License"></a>
    <a href="https://www.python.org/"><img src="https://img.shields.io/badge/Python-3.11+-3776AB?style=for-the-badge&logo=python&logoColor=white&labelColor=1a1a1a" alt="Python"></a>
    <a href="https://nextjs.org/"><img src="https://img.shields.io/badge/Next.js-16-000000?style=for-the-badge&logo=next.js&logoColor=white&labelColor=1a1a1a" alt="Next.js"></a>
    <a href="https://www.docker.com/"><img src="https://img.shields.io/badge/Docker-Ready-2496ED?style=for-the-badge&logo=docker&logoColor=white&labelColor=1a1a1a" alt="Docker"></a>
  </p>

  <p align="center">
    <a href="docs/0-START-HERE/index.zh.md"><strong>快速开始</strong></a> ·
    <a href="docs/1-INSTALLATION/index.zh.md">部署指南</a> ·
    <a href="docs/3-USER-GUIDE/index.zh.md">用户指南</a> ·
    <a href="README.dev.md">开发者文档</a>
  </p>
</div>

---

## 为什么选择 Sunrise Note

| 🔒 隐私优先 | 🤖 模型自由 | 🏠 完全可控 |
|---|---|---|
| 数据自托管，敏感研究不离开你的服务器。本地或私有云部署，无需信任第三方。 | 支持 OpenAI、Anthropic、Google、Ollama、LM Studio 等 18+ 提供商，随时切换。 | 开源 MIT 协议，可修改、可扩展、可集成，无供应商锁定。 |

---

## 🚀 快速开始

### 前置条件

- [Docker Desktop](https://www.docker.com/products/docker-desktop/) 已安装
- 一个 AI 提供商 API 密钥（OpenAI / Anthropic / Google / Groq 等）

### 1. 创建 docker-compose.yml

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

### 2. 启动服务

```bash
# 修改加密密钥后启动
docker compose up -d
```

等待 15-20 秒，访问 **http://localhost:8502**。

### 3. 配置 AI 模型

1. 进入 **Models** → 选择提供商
2. 点击 **+ Add Configuration**，填入 API 密钥
3. 点击 **Test** 测试连接
4. 点击 **Sync Models** 同步模型列表
5. 在 **Default Model Assignments** 中分配默认模型

> **本地免费模型？** 查看 [examples/docker-compose-ollama.yml](examples/docker-compose-ollama.yml)。

---

## ✨ 核心能力

| 能力 | 说明 |
|---|---|
| 📚 多模态来源 | 支持 PDF、音频、视频、网页、Office 文档等多种内容上传。 |
| 🔍 智能搜索 | 全文检索 + 向量语义搜索，跨所有来源定位信息。 |
| 💬 上下文聊天 | 基于研究材料与 AI 对话，答案可追溯至原文。 |
| 📝 AI 辅助笔记 | 自动生成洞察笔记，或手动整理知识。 |
| 🎙️ 专业播客 | 多说话人、可定制 profile 的播客生成。 |
| 🔧 内容转换 | 可自定义的内容处理动作，用于总结、提取、改写。 |
| 🌐 REST API | 完整程序化接口，支持自动化与第三方集成。 |
| 🛡️ 可选密码保护 | 公开部署时可启用简单密码认证。 |

---

## 🏗️ 技术架构

```
┌─────────────────────────────────────────┐
│           Frontend (Next.js 16)         │
│              Port 3000                  │
│  Zustand · TanStack Query · Shadcn/ui   │
└───────────────────┬─────────────────────┘
                    │ HTTP REST
┌───────────────────▼─────────────────────┐
│              API (FastAPI)              │
│              Port 5055                  │
│  LangGraph · Surreal-Commands · Esperanto│
└───────────────────┬─────────────────────┘
                    │ SurrealQL
┌───────────────────▼─────────────────────┐
│           Database (SurrealDB)          │
│              Port 8000                  │
│  Graph · Vector Search · Embeddings     │
└─────────────────────────────────────────┘
```

---

## 📚 文档导航

- **[快速开始](docs/0-START-HERE/quick-start-local.zh.md)** — 5 分钟上手
- **[安装部署](docs/1-INSTALLATION/index.zh.md)** — Docker、源码、Ollama 等完整方案
- **[核心概念](docs/2-CORE-CONCEPTS/index.zh.md)** — 笔记本、来源、笔记、播客
- **[用户指南](docs/3-USER-GUIDE/index.zh.md)** — 界面、聊天、搜索、转换
- **[AI 提供商](docs/4-AI-PROVIDERS/index.zh.md)** — 模型配置与凭证管理
- **[安全配置](docs/5-CONFIGURATION/security.zh.md)** — 密码保护与隐私
- **[开发者文档](README.dev.md)** — 本地开发、贡献指南

---

## 🤝 社区与许可证

- 💬 [Discord](https://discord.gg/37XJPXfz2w) — 获取帮助与交流
- 🐛 [GitHub Issues](https://github.com/sunrise-cn/sunriseNote/issues) — 报告问题与建议
- 🌐 [官网](https://www.sunrise-note.ai) — 了解更多

Sunrise Note 使用 [MIT License](LICENSE) 开源。

<p align="right">(<a href="#readme-top">返回顶部</a>)</p>
