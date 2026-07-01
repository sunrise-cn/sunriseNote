# 快速开始 - 本地且私密（5 分钟）

使用 **Ollama** 让 Open Notebook 运行 100% 本地 AI。无需云端 API 密钥，完全私密。

**已经安装了 Ollama？** 请参阅 [外部 Ollama 指南](quick-start-external-ollama.md)。

## 前置要求

1. 已安装 **Docker Desktop**
   - [在此下载](https://www.docker.com/products/docker-desktop/)

2. **本地 LLM** - 选择其一：
   - **Ollama**（推荐）：[在此下载](https://ollama.ai/)
   - **LM Studio**（GUI 替代品）：[在此下载](https://lmstudio.ai)

## 第一步：选择设置方式（1 分钟）

### 本地机器（同一台电脑）
一切都在你的机器上运行。推荐用于测试/学习。

### 远程服务器（树莓派、NAS、云服务器）
在另一台计算机上运行，从其他设备访问。需要网络配置。

---

## 第二步：创建配置（1 分钟）

创建新文件夹 `open-notebook-local` 并添加以下文件：

**docker-compose.yml**：
```yaml
services:
  surrealdb:
    image: surrealdb/surrealdb:v2
    command: start --user root --pass password --bind 0.0.0.0:8000 rocksdb:/mydata/mydatabase.db
    user: root
    ports:
      - "8000:8000"
    volumes:
      - ./surreal_data:/mydata

  open_notebook:
    image: lfnovo/open_notebook:v1-latest
    pull_policy: always
    ports:
      - "8502:8502"
      - "5055:5055"
    environment:
      - OPEN_NOTEBOOK_ENCRYPTION_KEY=change-me-to-a-secret-string
      - SURREAL_URL=ws://surrealdb:8000/rpc
      - SURREAL_USER=root
      - SURREAL_PASSWORD=password
      - SURREAL_NAMESPACE=open_notebook
      - SURREAL_DATABASE=open_notebook
      - OLLAMA_BASE_URL=http://ollama:11434
    volumes:
      - ./notebook_data:/app/data
    depends_on:
      - surrealdb
    restart: always

  ollama:
    image: ollama/ollama:latest
    ports:
      - "11434:11434"
    volumes:
      - ./ollama_models:/root/.ollama
    restart: always
```

**编辑文件：**
- 将 `change-me-to-a-secret-string` 替换为你自己的密钥

---

## 第三步：启动服务（1 分钟）

在 `open-notebook-local` 文件夹中打开终端：

```bash
docker compose up -d
```

等待 10-15 秒让所有服务启动。

---

## 第四步：下载模型（2-3 分钟）

Ollama 至少需要一个语言模型。选择其一：

```bash
# 最快且最小（测试推荐）
docker exec open-notebook-local-ollama-1 ollama pull mistral

# 或：质量更好但较慢
docker exec open-notebook-local-ollama-1 ollama pull neural-chat

# 或：质量更好，需要更多显存
docker exec open-notebook-local-ollama-1 ollama pull llama2
```

下载模型需要 1-5 分钟，取决于网络速度。

---

## 第五步：访问 Open Notebook

打开浏览器：
```
http://localhost:8502
```

你应该能看到 Open Notebook 界面。

---

## 第六步：配置 Ollama 提供商（1 分钟）

1. 进入 **Manage** → **Models**
2. 点击 **Add Credential**
3. 选择提供商：**Ollama**
4. 命名（例如 "Local Ollama"）
5. 输入 base URL：`http://ollama:11434`
6. 点击 **Save**
7. 点击 **Test Connection** — 应显示成功
8. 点击 **Discover Models** → **Register Models**

---

## 第七步：配置本地模型（1 分钟）

1. 进入 **Manage** → **Models**
2. 设置：
   - **Language Model**：`ollama/mistral`（或你下载的模型）
   - **Embedding Model**：`ollama/nomic-embed-text`（缺失时自动下载）
3. 点击 **Save**

---

## 第八步：创建你的第一个笔记本（1 分钟）

1. 点击 **New Notebook**
2. 名称："My Private Research"
3. 点击 **Create**

---

## 第九步：添加本地内容（1 分钟）

1. 点击 **Add Source**
2. 选择 **Text**
3. 粘贴一些文本或本地文档内容
4. 点击 **Add**

---

## 第十步：与内容聊天（1 分钟）

1. 进入 **Chat**
2. 输入："What did you learn from this?"
3. 点击 **Send**
4. 观看本地 Ollama 模型响应！

---

## 验证清单

- [ ] Docker 正在运行
- [ ] 能访问 `http://localhost:8502`
- [ ] Ollama credential 已配置并测试通过
- [ ] 模型已注册
- [ ] 创建了笔记本
- [ ] 本地模型聊天正常工作

**全部勾选？** 你拥有了一个完全**私密、离线**的研究助手！

---

## 本地设置的优势

- **无 API 费用** - 永久免费
- **无需互联网** - 真正离线能力
- **隐私优先** - 数据永不离开你的机器
- **无订阅** - 无月费

**权衡：** 比云端模型慢（取决于你的 CPU/GPU）

---

## 故障排除

### "ollama: command not found"

Docker 镜像名称可能不同：
```bash
docker ps  # 查找 Ollama 容器名称
docker exec <container_name> ollama pull mistral
```

### 模型下载卡住

检查网络连接并重启：
```bash
docker compose restart ollama
```

### "Address already in use" 错误

```bash
docker compose down
docker compose up -d
```

### 性能低下

检查 GPU 是否可用：
```bash
docker exec open-notebook-local-ollama-1 ollama ps
```

然后在 docker-compose.yml 中启用 GPU 并重启：`docker compose restart ollama`

---

## 替代方案：使用 LM Studio 替代 Ollama

**喜欢 GUI？** LM Studio 对非技术用户更友好：

1. 下载 LM Studio：https://lmstudio.ai
2. 打开应用，从库中下载模型
3. 进入 "Local Server" 标签页，启动服务器（端口 1234）
4. 在 Open Notebook 中，进入 **Settings** → **API Keys**
5. 点击 **Add Credential** → 选择 **OpenAI-Compatible**
6. 输入 base URL：`http://host.docker.internal:1234/v1`
7. 输入 API key：`lm-studio`（占位符）
8. 点击 **Save**，然后 **Test Connection**
9. 在 Settings → Models 中选择你的 LM Studio 模型

---

## 下一步

1. **添加你自己的内容**：PDF、文档、文章
2. **探索功能**：播客、转换、搜索
3. **完整文档**：[查看所有功能](../3-USER-GUIDE/index.zh.md)
4. **升级硬件**：部署到性能更好的服务器以获得更快响应
