# 安全配置

用密码认证和生产加固保护你的 Open Notebook 部署。

---

## API 密钥加密

Open Notebook 使用 Fernet 对称加密（AES-128-CBC with HMAC-SHA256）加密存储在数据库中的 API 密钥。

### 配置方法

| 方法 | 文档 |
|--------|---------------|
| **Settings UI** | [API 配置指南](../3-USER-GUIDE/api-configuration.md) |
| **环境变量** | 本页（下方） |

### 设置

将加密密钥设置为任意密钥字符串：

```bash
# .env 或 docker.env
OPEN_NOTEBOOK_ENCRYPTION_KEY=my-secret-passphrase
```

任何字符串都可以 — 它会在内部通过 SHA-256 安全派生。生产部署使用强密码。

### 默认凭证

| Setting | Default | Security Level |
|---------|---------|----------------|
| Password | `open-notebook-change-me` | Development only |
| Encryption Key | **None**（必须配置） | API 密钥存储必需 |

**加密密钥没有默认值。** 你必须在使用 API 密钥配置功能前设置 `OPEN_NOTEBOOK_ENCRYPTION_KEY`。没有它，加密/解密 API 密钥会失败。

### Docker Secrets 支持

两个设置都通过 `_FILE` 后缀支持 Docker secrets：

```yaml
environment:
  - OPEN_NOTEBOOK_PASSWORD_FILE=/run/secrets/app_password
  - OPEN_NOTEBOOK_ENCRYPTION_KEY_FILE=/run/secrets/encryption_key
```

### 安全说明

| 场景 | 行为 |
|----------|--------|
| 密钥已配置 | API 密钥用你的密钥加密 |
| 未配置密钥 | 加密/解密失败（密钥是必需的） |
| 密钥更改 | 旧的加密密钥无法读取 |
| 旧数据 | 未加密密钥仍可用（优雅回退） |

### 密钥管理

- **保密**：永远不要将加密密钥提交到版本控制
- **安全备份**：将密钥与数据库备份分开存储
- **尚无轮换**：更改密钥需要重新保存所有 API 密钥
- **每部署一个**：每个实例应有自己的加密密钥

---

## 何时使用密码保护

### 用于：
- 公共云部署（PikaPods、Railway、DigitalOcean）
- 共享网络环境
- 任何可从 localhost 之外访问的部署

### 可以跳过：
- 你机器上的本地开发
- 私有、隔离网络
- 单用户本地设置

---

## 快速设置

### Docker 部署

```yaml
# 添加到你的 docker-compose.yml（需要 surrealdb 服务，参见安装指南）
services:
  open_notebook:
    image: lfnovo/open_notebook:v1-latest
    pull_policy: always
    environment:
      - OPEN_NOTEBOOK_ENCRYPTION_KEY=your-secret-encryption-key
      - OPEN_NOTEBOOK_PASSWORD=your_secure_password
    # ... 其余配置
```

或使用环境文件：

```bash
# docker.env
OPEN_NOTEBOOK_ENCRYPTION_KEY=your-secret-encryption-key
OPEN_NOTEBOOK_PASSWORD=your_secure_password
```

> **重要**：加密密钥是凭证存储**必需的**。没有它，你无法通过 Settings UI 保存 AI 提供商凭证。如果更改或丢失加密密钥，所有存储的凭证都无法读取。

### 开发设置

```bash
# .env
OPEN_NOTEBOOK_PASSWORD=your_secure_password
```

---

## 密码要求

### 好密码

```bash
# 强：20+ 字符，大小写混合、数字、符号
OPEN_NOTEBOOK_PASSWORD=MySecure2024!Research#Tool
OPEN_NOTEBOOK_PASSWORD=Notebook$Dev$2024$Strong!

# 生成（推荐）
OPEN_NOTEBOOK_PASSWORD=$(openssl rand -base64 24)
```

### 差密码

```bash
# 不要使用这些
OPEN_NOTEBOOK_PASSWORD=password123
OPEN_NOTEBOOK_PASSWORD=opennotebook
OPEN_NOTEBOOK_PASSWORD=admin
```

---

## 如何工作

### 前端保护

1. 首次访问出现登录表单
2. 密码存储在浏览器会话中
3. 会话持续到浏览器关闭
4. 清除浏览器数据即可登出

### API 保护

所有 API 端点都需要认证：

```bash
# 认证请求
curl -H "Authorization: Bearer your_password" \
  http://localhost:5055/api/notebooks

# 未认证（将失败）
curl http://localhost:5055/api/notebooks
# 返回：{"detail": "Missing authorization header"}
```

### 无需保护的端点

这些无需认证即可工作：

- `/health` - 系统健康检查
- `/docs` - API 文档
- `/openapi.json` - OpenAPI 规范

---

## API 认证示例

### curl

```bash
# 列出笔记本
curl -H "Authorization: Bearer your_password" \
  http://localhost:5055/api/notebooks

# 创建笔记本
curl -X POST \
  -H "Authorization: Bearer your_password" \
  -H "Content-Type: application/json" \
  -d '{"name": "My Notebook", "description": "Research notes"}' \
  http://localhost:5055/api/notebooks

# 上传文件
curl -X POST \
  -H "Authorization: Bearer your_password" \
  -F "file=@document.pdf" \
  http://localhost:5055/api/sources/upload
```

### Python

```python
import requests

class OpenNotebookClient:
    def __init__(self, base_url: str, password: str):
        self.base_url = base_url
        self.headers = {"Authorization": f"Bearer {password}"}

    def get_notebooks(self):
        response = requests.get(
            f"{self.base_url}/api/notebooks",
            headers=self.headers
        )
        return response.json()

    def create_notebook(self, name: str, description: str = None):
        response = requests.post(
            f"{self.base_url}/api/notebooks",
            headers=self.headers,
            json={"name": name, "description": description}
        )
        return response.json()

# 使用
client = OpenNotebookClient("http://localhost:5055", "your_password")
notebooks = client.get_notebooks()
```

### JavaScript/TypeScript

```javascript
const API_URL = 'http://localhost:5055';
const PASSWORD = 'your_password';

async function getNotebooks() {
  const response = await fetch(`${API_URL}/api/notebooks`, {
    headers: {
      'Authorization': `Bearer ${PASSWORD}`
    }
  });
  return response.json();
}
```

---

## 生产加固

### Docker 安全

```yaml
# 添加到你的 docker-compose.yml（需要 surrealdb 服务，参见安装指南）
services:
  open_notebook:
    image: lfnovo/open_notebook:v1-latest
    environment:
      - OPEN_NOTEBOOK_ENCRYPTION_KEY_FILE=/run/secrets/encryption_key
      - OPEN_NOTEBOOK_PASSWORD_FILE=/run/secrets/app_password
    secrets:
      - app_password
      - encryption_key
    # ... 其余配置

secrets:
  app_password:
    file: ./secrets/app_password.txt
  encryption_key:
    file: ./secrets/encryption_key.txt
```

### 网络安全

1. **始终使用 HTTPS**（通过反向代理）
2. **限制 CORS** 到已知来源
3. **添加请求限流**
4. **将 API 放在防火墙/VPC 后**
5. **启用日志监控**

### 认证升级

当前密码认证仅适合开发。生产环境替换为：

- **OAuth 2.0**（Auth0、Clerk、Keycloak）
- **JWT tokens**
- **API keys** 用于程序化访问

---

## 安全清单

部署前检查：

- [ ] `OPEN_NOTEBOOK_ENCRYPTION_KEY` 已设置且强
- [ ] `OPEN_NOTEBOOK_PASSWORD` 已设置且强（或已替换为 OAuth/JWT）
- [ ] 密钥未提交到版本控制
- [ ] 使用 HTTPS
- [ ] 配置了反向代理
- [ ] 启用了限流
- [ ] 数据库不公开暴露
- [ ] 定期备份（单独存储密钥）

---

## 下一步

- [反向代理设置](reverse-proxy.md)
- [高级配置](advanced.md)
- [REST API 参考](../7-DEVELOPMENT/api-reference.zh.md)
