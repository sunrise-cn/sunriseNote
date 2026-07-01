# API 参考

Open Notebook 的完整 REST API。所有端点由 API 后端提供（默认：`http://localhost:5055`）。

**基础 URL**：`http://localhost:5055`（开发）或环境特定的生产 URL

**交互式文档**：使用 FastAPI 内置的 Swagger UI 在 `http://localhost:5055/docs` 进行实时测试和探索。这是所有端点、请求/响应 schema 和实时测试的主要参考。

---

## 快速开始

### 1. 认证

基于简单密码的开发认证：

```bash
curl http://localhost:5055/api/notebooks \
  -H "Authorization: Bearer your_password"
```

**⚠️ 生产环境**：替换为 OAuth/JWT。详情参见 [安全配置](../5-CONFIGURATION/security.zh.md)。

### 2. 基础 API 流程

大多数操作遵循此模式：
1. 创建 **Notebook**（研究容器）
2. 添加 **Sources**（PDF、URL、文本）
3. 通过 **Chat** 或 **Search** 查询
4. 查看结果和 **Notes**

### 3. 测试端点

无需记忆端点，使用交互式 API 文档：
- 导航到 `http://localhost:5055/docs`
- 直接在浏览器中尝试请求
- 实时查看请求/响应 schema
- 用你自己的数据测试

---

## API 端点概览

### 主要资源类型

**Notebooks** - 包含来源和笔记的研究项目
- `GET/POST /notebooks` - 列出和创建
- `GET/PUT/DELETE /notebooks/{id}` - 读取、更新、删除

**Sources** - 内容项（PDF、URL、文本）
- `GET/POST /sources` - 列出和添加内容
- `GET /sources/{id}` - 获取来源详情
- `POST /sources/{id}/retry` - 重试失败处理
- `GET /sources/{id}/download` - 下载原始文件

**Notes** - 用户创建或 AI 生成的研究笔记
- `GET/POST /notes` - 列出和创建
- `GET/PUT/DELETE /notes/{id}` - 读取、更新、删除

**Chat** - 对话式 AI 界面
- `GET/POST /chat/sessions` - 管理聊天会话
- `POST /chat/execute` - 发送消息并获取响应
- `POST /chat/context/build` - 为聊天准备上下文

**Search** - 通过文本或语义相似度查找内容
- `POST /search` - 全文或向量搜索
- `POST /ask` - 提问（搜索 + 综合）

**Transformations** - 提取洞察的自定义提示
- `GET/POST /transformations` - 创建自定义提取规则
- `POST /sources/{id}/insights` - 对来源应用转换

**Models** - 配置 AI 提供商
- `GET /models` - 可用模型
- `GET /models/defaults` - 当前默认值
- `POST /models/config` - 设置默认值

**Credentials** - 管理 AI 提供商凭证
- `GET/POST /credentials` - 列出和创建凭证
- `GET/PUT/DELETE /credentials/{id}` - CRUD 操作
- `POST /credentials/{id}/test` - 测试连接
- `POST /credentials/{id}/discover` - 从提供商发现模型
- `POST /credentials/{id}/register-models` - 注册发现的模型
- `GET /credentials/status` - 提供商状态概览
- `GET /credentials/env-status` - 环境变量状态
- `POST /credentials/migrate-from-env` - 从环境变量迁移到凭证

**Health & Status**
- `GET /health` - 健康检查
- `GET /commands/{id}` - 跟踪异步操作

---

## 认证

### 当前（开发）

所有请求都需要密码头：

```bash
curl -H "Authorization: Bearer your_password" http://localhost:5055/api/notebooks
```

密码通过 `OPEN_NOTEBOOK_PASSWORD` 环境变量配置。

> **📖 参见 [安全配置](../5-CONFIGURATION/security.zh.md)** 获取完整认证设置、API 示例和生产加固。

### 生产环境

**⚠️ 不安全。** 替换为：
- OAuth 2.0（推荐）
- JWT tokens
- API keys

生产设置参见 [安全配置](../5-CONFIGURATION/security.zh.md)。

---

## 常见模式

### 分页

```bash
# 用 limit/offset 列出来源
curl 'http://localhost:5055/sources?limit=20&offset=10'
```

### 过滤和排序

```bash
# 按笔记本过滤，按日期排序
curl 'http://localhost:5055/sources?notebook_id=notebook:abc&sort_by=created&sort_order=asc'
```

### 异步操作

某些操作（来源处理、播客生成）立即返回 command ID：

```bash
# 提交异步操作
curl -X POST http://localhost:5055/sources -F async_processing=true
# 响应：{"id": "source:src001", "command_id": "command:cmd123"}

# 轮询状态
curl http://localhost:5055/commands/command:cmd123
```

### 流式响应

`/ask` 端点以 Server-Sent Events 流式响应：

```bash
curl -N 'http://localhost:5055/ask' \
  -H "Content-Type: application/json" \
  -d '{"question": "What is AI?"}'

# 输出：data: {"type":"strategy",...}
#      data: {"type":"answer",...}
#      data: {"type":"final_answer",...}
```

### 多部分文件上传

```bash
curl -X POST http://localhost:5055/sources \
  -F "type=upload" \
  -F "notebook_id=notebook:abc" \
  -F "file=@document.pdf"
```

---

## 错误处理

所有错误返回带状态码的 JSON：

```json
{"detail": "Notebook not found"}
```

### 常见状态码

| Code | Meaning | Example |
|------|---------|---------|
| 200 | Success | Operation completed |
| 400 | Bad Request | Invalid input |
| 404 | Not Found | Resource doesn't exist |
| 409 | Conflict | Resource already exists |
| 500 | Server Error | Database/processing error |

---

## 开发者技巧

1. **从交互式文档开始** (`http://localhost:5055/docs`) - 这是权威参考
2. **启用日志** 用于调试（检查 API 日志：`docker logs`）
3. **流式端点** 需要特殊处理（Server-Sent Events，不是标准 JSON）
4. **异步操作** 立即返回；在假设完成前始终轮询状态
5. **向量搜索** 需要配置嵌入模型（检查 `/models`）
6. **模型覆盖** 是每次请求独立的；在 body 中设置，不在 config 中
7. **CORS 已启用** 在开发中；为生产环境配置

---

## 学习路径

1. **认证**：为所有请求添加 `Authorization: Bearer` 头
2. **创建笔记本**：`POST /notebooks` 带名称和描述
3. **添加来源**：`POST /sources` 带文件、URL 或文本
4. **查询内容**：`POST /chat/execute` 提问
5. **探索高级功能**：搜索、转换、流式

---

## 生产考虑

- 将密码认证替换为 OAuth/JWT（参见 [安全](../5-CONFIGURATION/security.zh.md)）
- 通过反向代理添加限流（Nginx、CloudFlare、Kong）
- 启用 CORS 限制（当前允许所有来源）
- 通过反向代理使用 HTTPS（参见 [反向代理](../5-CONFIGURATION/reverse-proxy.md)）
- 设置 API 版本策略（当前是隐式的）

完整生产设置参见 [安全配置](../5-CONFIGURATION/security.zh.md) 和 [反向代理设置](../5-CONFIGURATION/reverse-proxy.md)。
