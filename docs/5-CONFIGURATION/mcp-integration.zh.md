# Model Context Protocol (MCP) 集成

Open Notebook 可以使用 **Model Context Protocol (MCP)** 无缝集成到你的 AI 工作流中，让你能够从 Claude Desktop、VS Code 扩展等 AI 助手直接访问你的笔记本、来源和聊天功能。

## 什么是 MCP？

[Model Context Protocol](https://modelcontextprotocol.io) 是一个开放标准，允许 AI 应用安全地连接到外部数据源和工具。通过 Open Notebook MCP 服务器，你可以：

- 📚 **直接从 Claude Desktop 或 VS Code 访问你的笔记本**
- 🔍 **无需离开 AI 助手即可搜索你的研究内容**
- 💬 **用你的研究作为上下文创建和管理聊天会话**
- 📝 **即时生成笔记和洞察**
- 🤖 **使用完整的 Open Notebook API 自动化工作流**

## 快速设置

### 用于 Claude Desktop

1. **安装 MCP 服务器**（自动从 PyPI）：

   ```bash
   # 无需手动安装！Claude Desktop 会自动使用 uvx 运行
   ```

2. **配置 Claude Desktop**：

   **macOS/Linux**：编辑 `~/Library/Application Support/Claude/claude_desktop_config.json`

   ```json
   {
     "mcpServers": {
       "open-notebook": {
         "command": "uvx",
         "args": ["open-notebook-mcp"],
         "env": {
           "OPEN_NOTEBOOK_URL": "http://localhost:5055",
           "OPEN_NOTEBOOK_PASSWORD": "your_password_here"
         }
       }
     }
   }
   ```

   **Windows**：编辑 `%APPDATA%\Claude\claude_desktop_config.json`

   ```json
   {
     "mcpServers": {
       "open-notebook": {
         "command": "uvx",
         "args": ["open-notebook-mcp"],
         "env": {
           "OPEN_NOTEBOOK_URL": "http://localhost:5055",
           "OPEN_NOTEBOOK_PASSWORD": "your_password_here"
         }
       }
     }
   }
   ```

3. **重启 Claude Desktop** 并在对话中开始使用你的笔记本！

### 用于 VS Code（Cline 和其他 MCP 兼容扩展）

添加到你的 VS Code 设置或 `.vscode/mcp.json`：

```json
{
  "servers": {
    "open-notebook": {
      "command": "uvx",
      "args": ["open-notebook-mcp"],
      "env": {
        "OPEN_NOTEBOOK_URL": "http://localhost:5055",
        "OPEN_NOTEBOOK_PASSWORD": "your_password_here"
      }
    }
  }
}
```

## 配置

- **OPEN_NOTEBOOK_URL**：你的 Open Notebook API URL（默认：`http://localhost:5055`）
- **OPEN_NOTEBOOK_PASSWORD**：可选 - 仅在启用了密码保护时需要

### 远程服务器

如果你的 Open Notebook 实例运行在远程服务器上，相应更新 URL：

```json
"OPEN_NOTEBOOK_URL": "http://192.168.1.100:5055"
```

或使用域名：

```json
"OPEN_NOTEBOOK_URL": "https://notebook.yourdomain.com/api"
```

## 你可以做什么

连接后，你可以让 Claude 或你的 AI 助手：

- _"Search my research notebooks for information about [topic]"_
- _"Create a new note summarizing the key points from our conversation"_
- _"List all my notebooks"_
- _"Start a chat session about [specific source or topic]"_
- _"What sources do I have in my [notebook name] notebook?"_
- _"Add this PDF to my research notebook"_
- _"Show me all notes in [notebook name]"_

MCP 服务器提供对 Open Notebook 功能的完整访问，让你能在 AI 助手内无缝管理研究。

## 可用工具

Open Notebook MCP 服务器暴露以下能力：

### Notebooks

- 列出笔记本
- 获取笔记本详情
- 创建新笔记本
- 更新笔记本信息
- 删除笔记本

### Sources

- 列出笔记本中的来源
- 获取来源详情
- 添加新来源（链接、文件、文本）
- 更新来源元数据
- 删除来源

### Notes

- 列出笔记本中的笔记
- 获取笔记详情
- 创建新笔记
- 更新笔记
- 删除笔记

### Chat

- 创建聊天会话
- 向聊天会话发送消息
- 获取聊天历史
- 列出聊天会话

### Search

- 跨内容向量搜索
- 跨内容文本搜索
- 按笔记本过滤

### Models

- 列出已配置 AI 模型
- 获取模型详情
- 创建模型配置
- 更新模型设置

### Settings

- 获取应用设置
- 更新设置

## MCP 服务器仓库

Open Notebook MCP 服务器由 Epochal 团队开发和维护：

**🔗 GitHub**：[Epochal-dev/open-notebook-mcp](https://github.com/Epochal-dev/open-notebook-mcp)

欢迎贡献、issues 和功能请求！

## 查找服务器

Open Notebook MCP 服务器发布到官方 MCP Registry：

- **Registry**：在 [registry.modelcontextprotocol.io](https://registry.modelcontextprotocol.io) 搜索 "open-notebook"
- **PyPI**：[pypi.org/project/open-notebook-mcp](https://pypi.org/project/open-notebook-mcp)
- **GitHub**：[Epochal-dev/open-notebook-mcp](https://github.com/Epochal-dev/open-notebook-mcp)

## 故障排除

### 连接错误

1. 验证 `OPEN_NOTEBOOK_URL` 正确且可访问
2. 如果使用密码保护，确保 `OPEN_NOTEBOOK_PASSWORD` 设置正确
3. 对于远程服务器，确保端口 5055 可从你的机器访问
4. 连接远程服务器时检查防火墙设置

## 与其他 MCP 客户端一起使用

Open Notebook MCP 服务器遵循标准 MCP 协议，可与任何 MCP 兼容客户端一起使用。查看你的客户端文档了解配置详情。

## 了解更多

- [Model Context Protocol 文档](https://modelcontextprotocol.io)
