# Frontend 模块

> **说明**：本文档基于项目早期采用 SurrealDB 时编写，当前项目已迁移至 PostgreSQL + pgvector。文中涉及的 SurrealDB 具体命令与端口等内容仅作历史参考。


## 1. 模块定位

Frontend 是 Sunrise Note 的用户界面层，基于 **Next.js 16 + React 19 + TypeScript** 构建，负责：

- 渲染 notebooks、sources、notes、chat、search、podcasts、settings 等页面。
- 通过 TanStack Query 管理服务端状态。
- 通过 Zustand 管理全局客户端状态（认证、模态框等）。
- 通过 axios 与后端 API 通信。
- 支持多语言（i18next）。

---

## 2. 目录结构

```
frontend/
├── src/app/                    # Next.js App Router 页面
│   ├── (auth)/                 # 认证路由组
│   │   └── login/
│   ├── (dashboard)/            # 受保护路由组
│   │   ├── notebooks/
│   │   ├── sources/
│   │   ├── search/
│   │   ├── models/
│   │   └── settings/
│   ├── config/                 # 运行时配置
│   ├── layout.tsx              # 根布局
│   └── page.tsx                # 首页（重定向到 /notebooks）
├── src/components/             # 组件
│   ├── auth/                   # 登录表单
│   ├── common/                 # 通用组件（搜索、上下文切换、模型选择器）
│   ├── layout/                 # 布局（AppShell、AppSidebar）
│   ├── notebooks/              # 笔记本相关
│   ├── source/                 # 来源相关
│   ├── sources/                # 来源列表
│   ├── search/                 # 搜索页面
│   ├── podcasts/               # 播客相关
│   ├── settings/               # 设置页面
│   ├── providers/              # 全局 Provider
│   └── ui/                     # Shadcn/ui 基础组件
├── src/lib/                    # 数据与状态层
│   ├── api/                    # API 客户端与资源函数
│   ├── hooks/                  # TanStack Query 钩子
│   ├── stores/                 # Zustand 状态
│   ├── types/                  # TypeScript 类型
│   ├── locales/                # 翻译文件
│   ├── utils.ts                # 通用工具
│   └── utils/                  # 错误处理等工具
├── public/                     # 静态资源
├── package.json                # 依赖
├── next.config.ts              # Next.js 配置
├── tailwind.config.ts          # Tailwind 配置
└── tsconfig.json               # TypeScript 配置
```

---

## 3. 三层架构

```
Pages (Next.js App Router)
    │
    ▼
Components（功能组件 / UI 组件）
    │
    ▼
Hooks（TanStack Query / 自定义 Hook）
    │
    ▼
API Module（axios 客户端 + 资源函数）
    │
    ▼
Backend FastAPI
```

---

## 4. 关键子模块

### 4.1 Pages（`src/app/`）

- 使用 Next.js App Router。
- `(auth)` 和 `(dashboard)` 是路由组，不影响 URL。
- 每个 `page.tsx` 是一个路由端点，负责组合组件与获取初始数据。

| 页面 | 路径 | 说明 |
|------|------|------|
| 登录 | `(auth)/login/page.tsx` | 密码认证入口 |
| 笔记本列表 | `(dashboard)/notebooks/page.tsx` | 展示所有笔记本 |
| 笔记本详情 | `(dashboard)/notebooks/[id]/page.tsx` | 来源、笔记、聊天三栏布局 |
| 来源页 | `(dashboard)/sources/page.tsx` | 全局来源管理 |
| 搜索页 | `(dashboard)/search/page.tsx` | 语义搜索 |
| 设置页 | `(dashboard)/settings/page.tsx` | 模型、凭证、系统设置 |
| 播客页 | `(dashboard)/podcasts/page.tsx` | 播客生成与管理 |

### 4.2 Components（`src/components/`）

- **layout/**：`AppShell.tsx`、`AppSidebar.tsx` 提供整体布局框架。
- **providers/**：`ThemeProvider`、`QueryProvider`、`I18nProvider`、`ConnectionGuard` 等。
- **common/**：`CommandPalette`、`ContextToggle`、`ModelSelector`、`ErrorBoundary` 等跨页面组件。
- **ui/**：基于 Radix UI + Tailwind 的可复用基础组件（Button、Dialog、Select 等）。
- **feature/**：按功能分组的组件（notebooks/、source/、search/、podcasts/、settings/）。

### 4.3 API 层（`src/lib/api/`）

| 文件 | 作用 |
|------|------|
| `client.ts` | 中央 axios 实例，含认证拦截器、FormData 处理、超时配置 |
| `query-client.ts` | TanStack Query 客户端配置 |
| `notebooks.ts` | 笔记本资源 API |
| `sources.ts` | 来源资源 API |
| `notes.ts` | 笔记资源 API |
| `chat.ts` | 聊天 API |
| `search.ts` | 搜索 API |
| `podcasts.ts` | 播客 API |
| `credentials.ts` | 凭证 API |
| `models.ts` | 模型 API |

**关键模式**：

- 所有请求通过 `apiClient` 发送。
- 拦截器自动从 localStorage 读取 token 并添加 `Authorization: Bearer {token}`。
- FormData 请求会移除 `Content-Type` 头，让浏览器自动设置 multipart boundary。
- 超时时间可通过 `NEXT_PUBLIC_API_TIMEOUT_MS` 配置，默认 10 分钟。

### 4.4 Hooks（`src/lib/hooks/`）

| 文件 | 作用 |
|------|------|
| `useNotebooks.ts` | 查询笔记本列表 |
| `useSources.ts` | 查询来源 |
| `useNotebookChat.ts` | 笔记本聊天会话与消息流 |
| `useSourceChat.ts` | 来源聚焦聊天 |
| `useAsk.ts` | Ask 搜索 SSE 流式处理 |
| `useFileUpload.ts` | 文件上传进度与 FormData 构造 |

**关键模式**：

- 查询钩子返回 `{ data, isLoading, error, refetch }`。
- 变更钩子自动进行缓存失效（`invalidateQueries`）。
- SSE 流式响应解析换行分隔的 JSON。

### 4.5 Stores（`src/lib/stores/`）

| 文件 | 作用 |
|------|------|
| `auth-store.ts` | 认证状态（token、isAuthenticated）持久化到 localStorage |
| 其他 modal stores | 模态框状态 |

**关键模式**：

- 使用 Zustand + `persist` 中间件。
- token 存储在 `auth-storage` localStorage key 中。
- `checkAuth()` 有 30 秒缓存，避免频繁验证。

### 4.6 国际化（`src/lib/locales/`）

- 支持：en-US、pt-BR、zh-CN、zh-TW、ja-JP、ru-RU、bn-BD 等。
- `i18n.ts` 配置 i18next + 浏览器语言检测。
- `use-translation.ts` 是对 `react-i18next` 的薄封装。
- 所有 UI 文案通过 `t('feature.key')` 访问。

---

## 5. 数据流示例

### 5.1 文件上传

```
SourceDialog.tsx
    │
    ▼
useFileUpload()
    │
    ▼
sourcesApi.create(formData)
    │
    ▼
apiClient (axios)  →  POST /api/sources
    │
    ▼
TanStack Query 缓存失效 → 自动刷新 sources 列表
    │
    ▼
Toast 通知成功/失败
```

### 5.2 聊天消息

```
ChatColumn.tsx
    │
    ▼
useNotebookChat(notebookId)
    │
    ▼
buildContext() 选择来源/笔记
    │
    ▼
chatApi.sendMessage({ messages, context, modelOverride })
    │
    ▼
POST /api/chat
    │
    ▼
乐观更新本地消息状态 → 流式接收响应 → 更新 UI
```

---

## 6. Provider 挂载顺序

根布局 `app/layout.tsx` 从外到内：

1. `ErrorBoundary` — 捕获渲染错误。
2. `ThemeProvider` — 主题（light/dark）。
3. `QueryProvider` — TanStack Query。
4. `I18nProvider` — 国际化。
5. `ConnectionGuard` — 检测后端连接。
6. `Toaster` — Toast 通知。

---

## 7. 认证与受保护路由

- `src/proxy.ts` 将根路径 `/` 重定向到 `/notebooks`。
- 认证状态通过 `auth-store.ts` 管理。
- axios 拦截器在 401 时清除认证并跳转登录。
- 中间件（Next.js middleware）自动重定向未认证用户。

---

## 8. 关键设计决策

| 决策 | 说明 |
|------|------|
| App Router | 使用 Next.js 最新路由模式 |
| 服务端状态分离 | TanStack Query 负责服务端数据，Zustand 负责客户端 UI 状态 |
| 乐观更新 | 聊天消息先更新本地状态，再等待服务器确认 |
| 缓存失效策略 | 使用层级查询键，变更后做较宽泛的 `invalidateQueries` |
| API 基地址动态获取 | 首次请求从 `/api/config` 获取运行时 API URL |
| FormData 自动处理 | JSON 字段先 `JSON.stringify()`，再追加到 FormData |

---

## 9. 开发与测试

| 命令 | 作用 |
|------|------|
| `npm run dev` | 开发服务器（端口 3000） |
| `npm run build` | 生产构建 |
| `npm start` | 启动生产服务器（使用 start-server.js） |
| `npm run lint` | ESLint 检查 |
| `npm test` | Vitest 运行测试 |

---

## 10. 与其他模块的关系

- **API 模块**：Frontend 的唯一数据源，所有业务数据通过 REST API 获取。
- **Domain 模块**：Frontend 的 TypeScript 类型（`lib/types/`）对应后端 Domain 模型。
- **Prompts 模块**：Frontend 不直接处理提示词，但聊天/搜索的体验由后端提示词质量决定。
- **Commands 模块**：Frontend 通过 `/api/commands/{id}` 轮询异步任务状态。
