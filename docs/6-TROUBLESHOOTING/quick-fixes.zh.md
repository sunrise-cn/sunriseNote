# 快速修复 - 11 个常见问题及解决方案

常见问题，1 分钟解决。

---

## #1："Cannot connect to server"

**症状：** 浏览器显示 "Cannot connect to server" 或 "Unable to reach API"

**原因：** 前端无法访问 API

**解决方案（1 分钟）：**

```bash
# 步骤 1：检查 API 是否运行
docker ps | grep api

# 步骤 2：验证端口 5055 可访问
curl http://localhost:5055/health

# 预期输出：{"status":"ok"}

# 如果不行：
# 步骤 3：重启服务
docker compose restart

# 步骤 4：重试
# 在浏览器中打开 http://localhost:8502
```

**如果仍有问题：**
- 检查 .env 中的 `API_URL`（应与前端的 URL 匹配）
- 参见 [连接问题](connection-issues.md)

---

## #2："Invalid API key" 或 "Models not showing"

**症状：** Settings → Models 显示 "No models available"

**原因：** 未配置 credential，或 credential 的 API 密钥无效

**解决方案（1 分钟）：**

```
1. 进入 Settings → API Keys
2. 如果没有 credential，点击 "Add Credential" 添加一个
3. 如果已有 credential，点击 "Test Connection"
4. 如果测试失败，删除并用正确的密钥重新创建
5. 测试通过后，点击 "Discover Models" → "Register Models"
6. 进入 Settings → Models 验证模型出现
```

**如果仍有问题：**
- 确保密钥没有额外空格
- 从提供商后台生成新密钥
- 检查 docker-compose.yml 中是否设置了 `SUNRISE_NOTE_ENCRYPTION_KEY`
- 参见 [AI 与聊天问题](ai-chat-issues.md)

---

## #3："Port X already in use"

**症状：** Docker 错误 "Port 8502 is already allocated"

**原因：** 其他服务占用了该端口

**解决方案（1 分钟）：**

```bash
# 选项 1：停止其他服务
# 查找占用端口 8502 的进程
lsof -i :8502
# 结束它或关闭应用

# 选项 2：使用不同端口
# 编辑 docker-compose.yml
# 将：- "8502:8502"
# 改为：- "8503:8502"

# 然后重启
docker compose restart
# 访问：http://localhost:8503
```

---

## #4："Cannot process file" 或 "Unsupported format"

**症状：** 上传失败或提示 "File format not supported"

**原因：** 文件类型不支持或太大

**解决方案（1 分钟）：**

```bash
# 检查文件格式是否支持：
# ✓ PDF、DOCX、PPTX、XLSX（文档）
# ✓ MP3、WAV、M4A（音频）
# ✓ MP4、AVI、MOV（视频）
# ✓ URL/网页链接

# ✗ 纯图片（.jpg 无 OCR）
# ✗ 大于 100MB 的文件

# 尝试：
# - 尽可能转换为 PDF
# - 拆分大文件
# - 重新上传
```

---

## #5："Chat is very slow"

**症状：** 聊天响应需要数分钟或超时

**原因：** AI 提供商慢、上下文大、系统过载

**解决方案（1 分钟）：**

```bash
# 步骤 1：检查你使用的模型
# Settings → Models
# 记下模型名称

# 步骤 2：尝试更便宜/更快的模型
# OpenAI：切换到 gpt-4o-mini（便宜 10 倍，略快）
# Anthropic：切换到 claude-3-5-haiku（最快）
# Groq：任意模型（超快）

# 步骤 3：减少上下文
# Chat：选择更少的来源
# 使用 "Summary Only" 代替 "Full Content"

# 步骤 4：检查 API 是否过载
docker stats
# 查看 CPU/内存使用
```

深入了解：参见 [AI 与聊天问题](ai-chat-issues.md)

---

## #6："Chat gives bad responses"

**症状：** AI 回答泛泛、错误或无关

**原因：** 上下文差、问题模糊、模型不对

**解决方案（1 分钟）：**

```bash
# 步骤 1：确保来源在上下文中
# 点击 Chat 中的 "Select Sources"
# 确认相关来源已勾选并设为 "Full Content"

# 步骤 2：提出具体问题
# 差："What do you think?"
# 好："Based on the paper's methodology section, what are the 3 main limitations?"

# 步骤 3：尝试更强大的模型
# OpenAI：使用 gpt-4o（更好推理）
# Anthropic：使用 claude-3-5-sonnet（最佳推理）

# 步骤 4：检查引用
# 点击引用以验证 AI 确实看过这些来源
```

详细帮助：参见 [有效聊天](../3-USER-GUIDE/chat-effectively.zh.md)

---

## #7："Search returns nothing"

**症状：** 搜索显示 0 结果，尽管内容存在

**原因：** 搜索类型错误或查询不佳

**解决方案（1 分钟）：**

```bash
# 尝试不同搜索类型：

# 如果你用 KEYWORDS 搜索：
# 改用 VECTOR SEARCH
# （基于概念，非关键词）

# 如果你用 CONCEPTS 搜索：
# 改用 TEXT SEARCH
# （查找查询中的特定词）

# 尝试更简单的搜索：
# 不用："How do transformers work in neural networks?"
# 用："transformers" 或 "neural networks"

# 检查来源是否已处理：
# 进入 notebook
# 所有来源应显示绿色 "Ready" 状态
```

详细帮助：参见 [有效搜索](../3-USER-GUIDE/search.zh.md)

---

## #8："Podcast generation failed"

**症状：** "Podcast generation failed" 错误

**原因：** 内容不足、API 配额或网络问题

**解决方案（1 分钟）：**

```bash
# 步骤 1：确保你有内容
# 至少选择 1-2 个来源
# 避免单个句子的来源

# 步骤 2：重试
# 有时是临时 API 问题
# 等待 30 秒后重试

# 步骤 3：检查 TTS 提供商是否有配额
# OpenAI：检查账户余额
# ElevenLabs：检查月度配额
# Google：检查 API 配额

# 步骤 4：尝试不同 TTS 提供商
# 在播客生成中，选择 "Google" 或 "Local"
# 替代 "ElevenLabs"
```

详细帮助：参见 [FAQ](faq.md)

---

## #9："Services won't start" 或 Docker 错误

**症状：** 运行 `docker compose up` 时出现 Docker 错误

**原因：** 配置损坏、权限问题或资源问题

**解决方案（1 分钟）：**

```bash
# 步骤 1：检查日志
docker compose logs

# 步骤 2：尝试重启
docker compose restart

# 步骤 3：如果失败，重建
docker compose down
docker compose up --build

# 步骤 4：检查磁盘空间
df -h
# 至少需要 5GB 空闲

# 步骤 5：检查 Docker 内存
# Docker settings → Resources → Memory: 4GB+
```

---

## #10："Database says 'too many connections'"

**症状：** 数据库连接错误

**原因：** 并发操作太多

**解决方案（1 分钟）：**

```bash
# 在 .env 中增加连接超时或减少并发操作：
API_CLIENT_TIMEOUT=300

# 然后重启：
docker compose restart

# 这样更慢但更稳定
```

---

## #11：启动慢或下载超时（中国/慢网络）

**症状：** 容器启动时崩溃、API 无法连接 PostgreSQL、pip/uv 下载失败

**原因：** 网络慢或受限，无法访问 Python 包仓库

**解决方案：**

### 增加下载超时
```yaml
# 在 docker-compose.yml 的 environment 中：
environment:
  - UV_HTTP_TIMEOUT=600  # 10 分钟（默认 30 秒）
```

---

**还解决不了？** 加入 [Discord](https://discord.gg/37XJPXfz2w) 或提交 [GitHub Issue](https://github.com/sunrise-cn/sunriseNote/issues)。
