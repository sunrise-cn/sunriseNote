# Use Case 01：Notebook CRUD

> **说明**：本文档基于项目早期采用 SurrealDB 时编写，当前项目已迁移至 PostgreSQL + pgvector。文中涉及的 SurrealDB 具体命令与端口等内容仅作历史参考。


> 本文是 [Sunrise Note 核心功能串讲](index.md) 的第一篇。如果你还不熟悉项目整体架构，建议先读 [index.md](index.md)。

**用户故事**：用户在网页上点击「新建笔记本」→ 填写名字 → 提交 → 页面刷新出现新笔记本。

这个用例是 Sunrise Note 最基础、最完整的 CRUD 流程。它覆盖了**前端、后端、数据库**三层，但不涉及 AI 和异步任务，是理解整个项目的最佳入口。

本文会把沿途用到的技术逐个拆开，用「人话」告诉你：**它是什么？它解决什么问题？在这个项目里它负责哪一环？** 同时在「完整串讲」部分给出每个步骤的具体文件路径和行号。

---

## 0. 前置概念：几个你必须先知道的大词

在讲具体技术之前，我们先统一几个最基础的概念。如果你已经知道，可以直接跳过。

### 0.1 浏览器、服务器、数据库，三者是什么关系？

想象你在餐厅点餐：

- **浏览器** = 你面前的菜单和餐桌（顾客看到的东西）
- **服务器** = 后厨（真正处理你的订单、做菜的地方）
- **数据库** = 仓库（所有食材、菜单、订单记录都存放在这里）

你（浏览器）点了一份牛排（发送请求），服务员把订单传给后厨（服务器），后厨从仓库拿食材（数据库），做完再端回来（返回响应）。

一个现代网站基本都是这样运转的。

### 0.2 什么是 HTTP 请求？

浏览器和服务器之间说话，需要一种**共同语言**，这个语言就是 **HTTP**。一次完整的对话包括：

- **请求**：浏览器说「我要创建一个叫『学习资料』的笔记本」
- **响应**：服务器说「好的，创建成功，这是它的 ID」

请求有不同的「动作类型」，最常见的：

| 动作 | 含义 | 例子 |
|------|------|------|
| GET | 获取数据 | 获取笔记本列表 |
| POST | 创建数据 | 新建笔记本 |
| PUT/PATCH | 更新数据 | 修改笔记本名字 |
| DELETE | 删除数据 | 删除笔记本 |

### 0.3 什么是 API？

**API** 就是服务器暴露出来的「接口清单」，告诉前端：你可以调用我哪些功能、传什么参数、我会返回什么。

比如 Sunrise Note 的后端 API 里有这样一个接口：

```
POST /api/notebooks
请求体：{ "name": "学习资料", "description": "收集 AI 论文" }
返回值：{ "id": "notebook:abc123", "name": "学习资料", ... }
```

前端只需要按这个格式发请求，不用关心后端内部怎么实现的。

### 0.4 什么是前后端分离？

Sunrise Note 是两个独立项目：

- **前端**：`frontend/` 目录，跑在浏览器里，负责界面
- **后端**：`api/` + `sunrise_note/` 目录，跑在服务器上，负责业务逻辑和数据

它们通过 HTTP API 通信。这种分工叫**前后端分离**。

---

## 1. 这个故事讲了什么？一次点击背后的完整旅程

我们先不急着看代码，先用「人话」描述一遍你点击「新建笔记本」后发生了什么：

1. 你在网页上看到一个弹窗，填了名字和描述，点击「创建」。
2. 网页里的 JavaScript 代码把表单数据打包，通过网络发送给后端服务器。
3. 后端收到后，先检查数据格式对不对（名字不能为空等）。
4. 检查通过后，后端把数据存入数据库。
5. 数据库返回「已保存」的结果。
6. 后端把新笔记本的信息整理好，返回给前端。
7. 前端收到新数据，刷新页面上的笔记本列表，并弹出一个「创建成功」的提示。

这就是一次完整的 **CRUD** 操作。

> **CRUD** 是四个单词的首字母：
> - **C**reate（创建）
> - **R**ead（读取）
> - **U**pdate（更新）
> - **D**elete（删除）
>
> 几乎所有面向数据的系统，本质都是在做这四件事。

接下来，我们按「前端 → 后端 → 数据库」的顺序，逐个认识这条链路上的技术。


---

## 2. 前端技术栈：用户看到的一切

前端就是**运行在浏览器里的代码**，负责把界面画出来、响应用户操作、向后端要数据。

Sunrise Note 前端用到很多技术。别怕，我们一个一个来。

---

### 2.1 HTML / CSS / JavaScript：网页的三大基石

在讲框架之前，先回顾最基础的三件套：

- **HTML**：网页的「骨架」。比如标题、按钮、输入框，都是 HTML 元素。
- **CSS**：网页的「皮肤和妆容」。控制颜色、大小、间距、布局。
- **JavaScript**：网页的「大脑」。处理点击、发请求、改内容。

没有框架的时候，开发者要直接写这三样东西。项目小的时候没问题，但 Sunrise Note 这种复杂应用如果直接写原生代码，会非常难维护。所以才有了各种框架和库。

---

### 2.2 React：把页面拆成一个个可复用的「组件」

#### 它是什么？

**React** 是 Facebook（Meta）开发的 JavaScript 库，核心思想是 **「组件化」**：把一个复杂页面拆成很多小块，每个块独立开发、独立维护。

#### 解决什么问题？

传统方式写网页，HTML、CSS、JavaScript 是分开的。比如一个按钮的样式和行为可能分散在三个文件里。项目大了以后，改一处要翻很多地方。

React 的做法是：**一个组件 = 一个独立的小模块**，里面包含它自己的结构（JSX）、样式、逻辑。

#### 生活化类比

想象你要搭一个乐高城堡。传统方式是按「颜色」分类管理积木（所有红色放一起，所有蓝色放一起）；React 的方式是按「部件」分类（城门、塔楼、城墙各成一包）。你想修塔楼，只需要打开塔楼那包积木。

#### 在 Sunrise Note 中的作用

Sunrise Note 的前端页面就是无数 React 组件拼起来的：

- `Button`（按钮组件）
- `Dialog`（弹窗组件）
- `NotebookCard`（笔记本卡片组件）
- `NotebookList`（笔记本列表组件）
- `CreateNotebookDialog`（新建笔记本弹窗组件）

每个组件负责自己的一块界面和逻辑。

#### 代码示例

`frontend/src/app/(dashboard)/notebooks/page.tsx` 是笔记本列表页面：

```tsx
'use client'

export default function NotebooksPage() {
  const [createDialogOpen, setCreateDialogOpen] = useState(false)
  const { data: notebooks, isLoading, refetch } = useNotebooks(false)

  return (
    <AppShell>
      <Button onClick={() => setCreateDialogOpen(true)}>
        <Plus className="h-4 w-4 mr-2" />
        {t('notebooks.newNotebook')}
      </Button>

      <NotebookList notebooks={filteredActive} isLoading={isLoading} />

      <CreateNotebookDialog
        open={createDialogOpen}
        onOpenChange={setCreateDialogOpen}
      />
    </AppShell>
  )
}
```

#### 这段代码在干什么？

- `useState(false)`：React 的一个 Hook，用来记录「弹窗是否打开」。
- `useNotebooks(false)`：自定义 Hook，负责去后端拿笔记本列表。
- `return (...)`：返回 JSX，也就是最终渲染到页面上的 HTML 结构。
- `{t('notebooks.newNotebook')}`：从多语言文件里取文字。

#### 小知识：什么是 JSX？

JSX 是一种「在 JavaScript 里写 HTML」的语法。它让代码看起来几乎和 HTML 一样，但本质上是 JavaScript。React 会把 JSX 转换成真正的 DOM 节点。

---

### 2.3 Next.js：让 React 更好用的全栈框架

#### 它是什么？

**Next.js** 是基于 React 的**框架**。你可以理解为：React 是「发动机」，Next.js 是「整车」，帮你解决了路由、构建、部署等很多麻烦事。

#### 解决什么问题？

只用 React 的话，你需要自己配置：

- 页面路由（访问 `/notebooks` 显示哪个组件）
- 代码打包和构建
- 首屏加载优化
- SEO（搜索引擎优化）

Next.js 把这些都集成好了，让开发者专注于写业务代码。

#### 生活化类比

React 像一块生肉，Next.js 像一家已经配好厨房、餐具、服务员的餐厅。你只需要把菜（业务代码）做好，其他事它帮你搞定。

#### 在 Sunrise Note 中的作用

Sunrise Note 使用 Next.js 的 **App Router**（应用路由），页面都放在 `frontend/src/app/` 目录下：

| 文件路径 | 对应浏览器 URL |
|----------|----------------|
| `app/page.tsx` | `/` |
| `app/(dashboard)/notebooks/page.tsx` | `/notebooks` |
| `app/(dashboard)/notebooks/[id]/page.tsx` | `/notebooks/abc123` |

#### 几个你看到但可能不懂的地方

**`(dashboard)` 是什么？**

这是 Next.js 的**路由分组**。它只用来组织代码，不影响 URL。也就是说，`/notebooks` 这个 URL 里没有 `dashboard` 这个词。括号里的名字只是给开发者自己看的。

**`'use client'` 是什么？**

Next.js 默认可以在服务器端渲染页面（叫 Server Component），但有些代码必须在浏览器里运行，比如 `useState`、`useEffect`、点击事件等。`use client` 就是告诉 Next.js：**这个文件在浏览器端执行**。

在 Sunrise Note 里，大部分交互页面都会写 `'use client'`。

#### 代码示例

```tsx
// 文件路径：frontend/src/app/(dashboard)/notebooks/page.tsx
'use client'

export default function NotebooksPage() {
  // ...
}
```

#### 一句话总结

> **React 负责画组件，Next.js 负责把这些组件组织成页面、并处理路由和构建。**

---

### 2.4 TypeScript：给 JavaScript 加上「类型说明书」

#### 它是什么？

**TypeScript** 是 JavaScript 的「超集」，简单理解就是：**给 JavaScript 增加了类型检查**。

普通 JavaScript：

```js
let name = "Sunrise"
name = 123  // 运行时才会发现类型错了
```

TypeScript：

```ts
let name: string = "Sunrise"
name = 123  // 写代码的时候就会报错
```

#### 解决什么问题？

JavaScript 很灵活，但灵活也意味着容易出错。比如你以为某个函数返回的是字符串，结果它返回了 `undefined`，程序就崩了。

TypeScript 在**写代码阶段**就帮你检查类型错误，减少运行时 bug。

#### 生活化类比

JavaScript 像一封没有格式要求的邮件，你爱怎么写就怎么写；TypeScript 像一份带模板的表格，每个字段该填什么类型都标清楚了，填错当场提示。

#### 在 Sunrise Note 中的作用

项目里几乎所有前端文件都是 `.ts` 或 `.tsx`。比如后端返回的笔记本数据结构：

```ts
// frontend/src/lib/types/api.ts
export interface NotebookResponse {
  id: string
  name: string
  description: string
  archived: boolean
  created: string
  updated: string
  source_count: number
  note_count: number
}

export interface CreateNotebookRequest {
  name: string
  description?: string
}
```

#### 这段代码什么意思？

- `interface`：定义一个「形状」，描述一个对象应该长什么样。
- `id: string`：id 必须是字符串。
- `description?: string`：`?` 表示这个字段可选，可以传也可以不传。
- `source_count: number`：source_count 必须是数字。

#### 一句话总结

> **TypeScript 让代码在写的时候就知道对错，避免把错误数据传到后端。**

---

### 2.5 Tailwind CSS：不用写传统 CSS 也能 beautify

#### 它是什么？

**Tailwind CSS** 是一种「工具类优先」的 CSS 框架。它把常见样式都拆成了小 class，比如 `flex`、`grid`、`p-4`、`text-red-500`，你直接在 HTML/JSX 里拼这些 class 就能做出好看的界面。

#### 解决什么问题？

传统 CSS 需要你自己写：

```css
.my-button {
  background-color: blue;
  padding: 10px 20px;
  border-radius: 5px;
}
```

Tailwind 把它变成 class：

```html
<button class="bg-blue-500 px-5 py-2 rounded">点击</button>
```

不需要单独写 CSS 文件，开发效率更高。

#### 生活化类比

传统 CSS 像自己裁缝衣服，要量尺寸、裁剪、缝纫；Tailwind 像乐高积木，直接拿现成的块拼就行。

#### 在 Sunrise Note 中的作用

几乎所有样式都用 Tailwind 写。比如笔记本列表：

```tsx
<div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
  {notebooks.map((notebook) => (
    <NotebookCard key={notebook.id} notebook={notebook} />
  ))}
</div>
```

#### 这段代码什么意思？

- `grid`：使用 CSS Grid 布局。
- `grid-cols-1`：手机上一列。
- `md:grid-cols-2`：中等屏幕（比如平板）上两列。
- `lg:grid-cols-3`：大屏幕（比如电脑）上三列。
- `gap-4`：每个卡片之间留间距。

#### 小知识：响应式是什么？

响应式就是**界面会根据屏幕大小自动调整布局**。手机上一列、平板两列、电脑三列，这就是响应式。

#### 一句话总结

> **Tailwind CSS 让你用现成的 class 拼出漂亮、响应式的界面，不用手写大量 CSS。**

---

### 2.6 Shadcn/ui + Radix UI：现成的 UI 积木

#### 它们是什么？

- **Radix UI**：提供「无头组件」。只负责组件的行为（比如弹窗的打开关闭、焦点管理、键盘交互），不自带样式。
- **Shadcn/ui**：在 Radix UI 基础上加上 Tailwind 样式，形成一套好看、可用的组件库。

#### 解决什么问题？

自己写一个弹窗组件要考虑很多细节：

- 点击遮罩层关闭
- 按 ESC 键关闭
- 焦点自动跳到弹窗内
- 支持屏幕阅读器

这些交给 Radix UI 处理，Shadcn/ui 再帮你包好样式，你直接拿来用就行。

#### 生活化类比

Radix UI 像汽车的发动机和底盘；Shadcn/ui 像车身和内饰。你不需要自己造车，直接开走。

#### 在 Sunrise Note 中的作用

项目里大量组件来自 Shadcn/ui，比如 `Button`、`Dialog`、`Input`、`Card` 等：

```tsx
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'

<Dialog open={open} onOpenChange={onOpenChange}>
  <DialogContent className="sm:max-w-[480px]">
    <DialogHeader>
      <DialogTitle>{t('notebooks.createNew')}</DialogTitle>
    </DialogHeader>
    <form>...</form>
  </DialogContent>
</Dialog>
```

#### 一句话总结

> **Shadcn/ui 提供了一套现成的好看组件，让开发者不用从零写弹窗、按钮、表单。**

---

### 2.7 react-hook-form + zod：表单校验两件套

#### 它们是什么？

- **react-hook-form**：管理表单状态（输入了什么、是否提交、是否出错）。
- **zod**：定义表单数据规则（名字必须填、邮箱必须是邮箱格式等），并自动校验。

#### 解决什么问题？

表单看起来简单，实际有很多状态要管理：

- 用户输入了什么
- 输入是否合法
- 出错时显示什么提示
- 提交时禁用按钮

自己写很繁琐，react-hook-form + zod 把这套流程标准化了。

#### 生活化类比

react-hook-form 像登记台的工作人员，负责记录你填的表；zod 像审核规则，负责检查你填的对不对。

#### 在 Sunrise Note 中的作用

新建笔记本的弹窗表单就用它们：

```tsx
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { z } from 'zod'

const createNotebookSchema = z.object({
  name: z.string().min(1, 'Name is required'),
  description: z.string().optional(),
})

type CreateNotebookFormData = z.infer<typeof createNotebookSchema>

const { register, handleSubmit, formState: { errors, isValid } } = useForm<CreateNotebookFormData>({
  resolver: zodResolver(createNotebookSchema),
  mode: 'onChange',
})

<form onSubmit={handleSubmit(onSubmit)}>
  <Input {...register('name')} />
  {errors.name && <p className="text-sm text-destructive">{errors.name.message}</p>}
</form>
```

#### 这段代码什么意思？

- `z.object({...})`：用 zod 定义表单数据结构。
- `name: z.string().min(1, ...)`：name 必须是字符串，且至少 1 个字符。
- `z.infer<...>`：从 zod schema 自动推导出 TypeScript 类型。
- `useForm({ resolver: zodResolver(...) })`：把 zod 规则接入 react-hook-form。
- `mode: 'onChange'`：用户输入时实时校验。
- `{...register('name')}`：把输入框注册给 react-hook-form 管理。
- `errors.name`：如果校验失败，显示错误信息。

#### 一句话总结

> **react-hook-form 管表单状态，zod 管数据校验，两者配合让表单开发又快又稳。**

---

### 2.8 TanStack Query（React Query）：自动帮你管理服务器数据

#### 它是什么？

**TanStack Query**（以前叫 React Query）是一个专门管理「服务器数据」的库。

所谓服务器数据，就是从后端 API 获取的数据，比如笔记本列表、用户信息等。

#### 解决什么问题？

如果你不用 TanStack Query，每次发请求都要自己写：

- loading 状态
- 错误处理
- 缓存（避免重复请求）
- 数据刷新

TanStack Query 帮你把这些都包了。

#### 生活化类比

想象你有一个秘书：

- 你要数据时，她先帮你查缓存，缓存有就直接给你；
- 缓存没有，她才去后端拿；
- 拿到后她会记下，下次有人问直接给；
- 数据过期了，她会自动再去拿一份新的。

TanStack Query 就是这个秘书。

#### 在 Sunrise Note 中的作用

`frontend/src/lib/hooks/use-notebooks.ts`：

```ts
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'

export function useNotebooks(archived?: boolean) {
  return useQuery({
    queryKey: [...QUERY_KEYS.notebooks, { archived }],
    queryFn: () => notebooksApi.list({ archived, order_by: 'updated desc' }),
  })
}

export function useCreateNotebook() {
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: (data: CreateNotebookRequest) => notebooksApi.create(data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: QUERY_KEYS.notebooks })
    },
  })
}
```

#### 这段代码什么意思？

- `useQuery`：用于**读数据**。
  - `queryKey`：缓存的钥匙。每个不同的查询条件对应不同的 key。
  - `queryFn`：真正去后端拿数据的函数。
- `useMutation`：用于**写数据**（创建、更新、删除）。
  - `mutationFn`：发请求的函数。
  - `onSuccess`：请求成功后做的事。这里让 `queryKey` 为 `notebooks` 的缓存失效，TanStack Query 会自动重新拉取列表，UI 就会刷新。

#### 一句话总结

> **TanStack Query 让前端请求、缓存、刷新数据变得自动化，不用手动管理 loading 和缓存。**

---

### 2.9 Zustand：轻量级全局状态管理

#### 它是什么？

**Zustand** 是一个轻量级的状态管理库，用来管理「全局状态」。

所谓全局状态，就是多个组件都需要访问的数据，比如当前用户是否登录、登录 token 等。

#### 解决什么问题？

React 本身的 `useState` 只能在一个组件里用。如果很多组件都要用同一个状态，一层层传 props 很麻烦。

Zustand 提供了一个全局的「状态仓库」，任何组件都可以直接读写。

#### 生活化类比

`useState` 像你自己的钱包，只有你能用；Zustand 像家里的公共记账本，谁都能看、谁都能记。

#### 在 Sunrise Note 中的作用

登录状态就用 Zustand 管理：

```ts
// frontend/src/lib/stores/auth-store.ts
import { create } from 'zustand'
import { persist } from 'zustand/middleware'

interface AuthState {
  isAuthenticated: boolean
  token: string | null
  login: (password: string) => Promise<boolean>
  logout: () => void
}

export const useAuthStore = create<AuthState>()(
  persist(
    (set, get) => ({
      isAuthenticated: false,
      token: null,
      // ...
    }),
    {
      name: 'auth-storage',
      partialize: (state) => ({ token: state.token, isAuthenticated: state.isAuthenticated }),
    }
  )
)
```

#### 这段代码什么意思？

- `create<AuthState>()`：创建一个状态仓库。
- `persist`：把状态持久化到 `localStorage`，刷新页面后登录状态不会丢失。
- `partialize`：只持久化必要字段（token 和登录状态），不存 loading 等临时状态。

#### 一句话总结

> **Zustand 让多个组件共享同一份状态，比如登录信息，刷新页面后还能记住。**

---

### 2.10 axios：前端与后端通信的快递员

#### 它是什么？

**axios** 是一个基于 Promise 的 HTTP 客户端，专门用来从浏览器发 HTTP 请求到后端。

#### 解决什么问题？

浏览器自带 `fetch` API 也能发请求，但 axios 更强大：

- 自动转换 JSON
- 支持请求/响应拦截器
- 更好的错误处理
- 可以设置超时时间

#### 生活化类比

axios 像一位专业的快递员，不仅帮你送信，还能自动打包、拆包、检查地址、处理退信。

#### 在 Sunrise Note 中的作用

项目封装了一个全局 axios 实例：

```ts
// frontend/src/lib/api/client.ts
import axios from 'axios'
import { getApiUrl } from '@/lib/config'

export const apiClient = axios.create({
  timeout: apiTimeout, // 默认 10 分钟
  headers: { 'Content-Type': 'application/json' },
})

apiClient.interceptors.request.use(async (config) => {
  if (!config.baseURL) {
    const apiUrl = await getApiUrl()
    config.baseURL = `${apiUrl}/api`
  }
  // 从 localStorage 拿 token
  const authStorage = localStorage.getItem('auth-storage')
  // ... 解析并设置 Authorization
  return config
})

apiClient.interceptors.response.use(
  (response) => response,
  (error) => {
    if (error.response?.status === 401) {
      localStorage.removeItem('auth-storage')
      window.location.href = '/login'
    }
    return Promise.reject(error)
  }
)
```

资源层：`frontend/src/lib/api/notebooks.ts`

```ts
export const notebooksApi = {
  list: async (params?: { archived?: boolean; order_by?: string }) => {
    const response = await apiClient.get<NotebookResponse[]>('/notebooks', { params })
    return response.data
  },
  create: async (data: CreateNotebookRequest) => {
    const response = await apiClient.post<NotebookResponse>('/notebooks', data)
    return response.data
  },
}
```

#### 这段代码什么意思？

- `axios.create({...})`：创建一个 axios 实例，统一配置。
- `interceptors.request`：请求拦截器，每次请求前自动加 baseURL 和认证头。
- `interceptors.response`：响应拦截器，遇到 401 自动跳到登录页。
- `apiClient.get<T>(url)`：发 GET 请求，`<T>` 是 TypeScript 泛型，表示返回数据类型。
- `apiClient.post<T>(url, data)`：发 POST 请求，data 是请求体。

#### 为什么超时是 10 分钟？

因为 Sunrise Note 会调用本地大模型（比如 Ollama），推理可能很慢。10 分钟是为了兼容这些慢操作。

#### 一句话总结

> **axios 负责把前端的请求发给后端，并统一处理 baseURL、认证、超时和错误。**

---

### 2.11 i18next：让应用支持多语言

#### 它是什么？

**i18next** 是一个国际化（i18n）库，让同一个界面可以显示不同语言。

> i18n = internationalization，i 和 n 之间有 18 个字母，所以叫 i18n。

#### 解决什么问题？

 Sunrise Note 支持中英文切换。如果没有 i18next，你就要写两套界面，非常麻烦。

#### 在 Sunrise Note 中的作用

```ts
// frontend/src/lib/i18n.ts
import i18n from 'i18next'
import { initReactI18next } from 'react-i18next'
import LanguageDetector from 'i18next-browser-languagedetector'

i18n
  .use(LanguageDetector)
  .use(initReactI18next)
  .init({
    resources,
    fallbackLng: 'en-US',
    detection: { order: ['localStorage', 'navigator'], caches: ['localStorage'] },
  })
```

使用：

```tsx
const { t } = useTranslation()

<h1 className="text-2xl font-bold">{t('notebooks.title')}</h1>
<Button>{t('notebooks.newNotebook')}</Button>
```

#### 这段代码什么意思？

- `resources`：所有语言的翻译文本。
- `fallbackLng`：如果当前语言没有某个键，回退到英文。
- `LanguageDetector`：自动检测用户语言，先读 localStorage，没有再读浏览器语言。
- `t('notebooks.title')`：根据当前语言返回对应文字。

#### 一句话总结

> **i18next 让同一个界面可以切换中英文，代码里只写 key，不用硬编码文字。**

---

### 2.12 sonner：弹出提示消息

#### 它是什么？

**sonner** 是一个轻量的 Toast 通知库。Toast 就是那种从屏幕角落弹出来的小提示，比如「创建成功」「删除失败」。

#### 在 Sunrise Note 中的作用

创建笔记本成功后：

```ts
toast({
  title: t('common.success'),
  description: t('notebooks.createSuccess'),
})
```

失败时显示红色错误提示：

```ts
toast({
  title: t('common.error'),
  description: t('notebooks.createError'),
  variant: 'destructive',
})
```

#### 一句话总结

> **sonner 负责给用户弹出操作成功或失败的小提示。**

---

### 2.13 vitest：前端单元测试

#### 它是什么？

**vitest** 是一个 JavaScript/TypeScript 测试框架，API 和 Jest 很像。

#### 解决什么问题？

写代码时难免出错。测试可以自动验证代码行为是否符合预期，减少手动测试的工作量。

#### 在 Sunrise Note 中的作用

比如测试配置优先级：

```ts
import { describe, it, expect, vi, beforeEach } from 'vitest'
import { getApiUrl, resetConfig } from './config'

describe('Config Priority', () => {
  const fetchMock = vi.fn()

  beforeEach(() => {
    vi.resetModules()
    resetConfig()
    global.fetch = fetchMock
  })

  it('should prioritize runtime config over everything else', async () => {
    fetchMock.mockResolvedValueOnce({
      ok: true,
      json: async () => ({ apiUrl: 'http://runtime-url.com' }),
    } as Response)

    const url = await getApiUrl()
    expect(url).toBe('http://runtime-url.com')
  })
})
```

#### 这段代码什么意思？

- `describe`：一组测试。
- `it`：一个具体测试用例。
- `vi.fn()`：创建一个 mock 函数。
- `expect(url).toBe(...)`：断言 url 等于预期值。

#### 一句话总结

> **vitest 用来自动测试前端代码，确保功能不被改坏。**


---

## 3. 后端技术栈：服务器在做什么

后端就是**跑在服务器上的 Python 代码**，负责：

- 接收前端请求
- 校验数据
- 操作数据库
- 调用 AI 模型
- 返回结果

Sunrise Note 的后端主要用 **FastAPI** 框架，搭配 **Pydantic** 做数据校验，**PostgreSQL + pgvector** 做数据库。

---

### 3.1 FastAPI：后端的接待员和调度员

#### 它是什么？

**FastAPI** 是一个现代、高性能的 Python Web 框架，用来写后端 API。

#### 解决什么问题？

写后端 API 需要处理很多事：

- 路由（哪个 URL 对应哪个函数）
- 参数解析（从 URL、查询参数、请求体里拿数据）
- 自动数据校验
- 自动生成接口文档
- 异步支持

FastAPI 把这些都集成好了，而且速度非常快。

#### 生活化类比

FastAPI 像餐厅的前台接待员：顾客（前端）来了，他负责接待、记录需求、把订单传给后厨（业务逻辑），最后把菜端回去。

#### 在 Sunrise Note 中的作用

`api/routers/notebooks.py`：

```python
from fastapi import APIRouter, HTTPException, Query
from typing import List, Optional

router = APIRouter()

@router.get("/notebooks", response_model=List[NotebookResponse])
async def get_notebooks(
    archived: Optional[bool] = Query(None, description="Filter by archived status"),
    order_by: str = Query("updated desc", description="Order by field and direction"),
):
    ...

@router.post("/notebooks", response_model=NotebookResponse)
async def create_notebook(notebook: NotebookCreate):
    new_notebook = Notebook(name=notebook.name, description=notebook.description)
    await new_notebook.save()
    return NotebookResponse(...)
```

#### 这段代码什么意思？

- `APIRouter()`：创建一个路由分组。
- `@router.get("/notebooks")`：当浏览器访问 `GET /api/notebooks` 时，执行这个函数。
- `@router.post("/notebooks")`：当浏览器发 `POST /api/notebooks` 时，执行这个函数。
- `response_model=List[NotebookResponse]`：声明这个接口返回的数据结构。
- `Query(...)`：声明查询参数。
- `async def`：异步函数。因为数据库操作是 IO 密集型的，用异步可以提高并发能力。

#### 自动生成的接口文档

FastAPI 的一大好处是自动生成交互式 API 文档。启动后端后，访问：

```
http://localhost:5055/docs
```

就能看到所有接口，还能直接在线测试。

#### 一句话总结

> **FastAPI 是后端的入口，负责接收前端请求、分发到对应处理函数、并返回规范的数据。**

---

### 3.2 Pydantic v2：数据的守门员

#### 它是什么？

**Pydantic** 是 Python 的数据验证库。你可以定义一个「数据模型」，Pydantic 会自动校验传入的数据是否符合这个模型。

#### 解决什么问题？

后端不能信任前端传来的任何数据。比如前端可能传一个空名字，或者把数字当字符串传。Pydantic 在数据进入业务逻辑前就把这些问题拦住。

#### 生活化类比

Pydantic 像机场安检：每个人（数据）进站前都要检查身份证、行李、健康码，不合格的直接拒绝。

#### 在 Sunrise Note 中的作用

`api/models.py` 定义了请求和响应的数据模型：

```python
from pydantic import BaseModel, Field

class NotebookCreate(BaseModel):
    name: str = Field(..., description="Name of the notebook")
    description: str = Field(default="", description="Description of the notebook")

class NotebookUpdate(BaseModel):
    name: Optional[str] = Field(None, description="Name of the notebook")
    description: Optional[str] = Field(None, description="Description of the notebook")
    archived: Optional[bool] = Field(None, description="Whether the notebook is archived")

class NotebookResponse(BaseModel):
    id: str
    name: str
    description: str
    archived: bool
    created: str
    updated: str
    source_count: int
    note_count: int
```

领域模型里也有校验：

```python
# sunrise_note/domain/notebook.py
class Notebook(ObjectModel):
    table_name: ClassVar[str] = "notebook"
    name: str
    description: str
    archived: Optional[bool] = False

    @field_validator("name")
    @classmethod
    def name_must_not_be_empty(cls, v):
        if not v.strip():
            raise InvalidInputError("Notebook name cannot be empty")
        return v
```

#### 这段代码什么意思？

- `BaseModel`：Pydantic 模型的基类。
- `Field(...)`：`...` 表示必填字段；`default=""` 给默认值。
- `Optional[str]`：可选的字符串。
- `@field_validator("name")`：自定义校验规则，检查 name 不能为空字符串。
- 如果校验失败，FastAPI 会自动返回 422 错误给前端。

#### 一句话总结

> **Pydantic 是后端的数据守门员，确保进入系统的数据格式正确、内容合法。**

---

### 3.3 PostgreSQL + pgvector：既是文档库，又是图数据库

#### 它是什么？

**PostgreSQL + pgvector** 是一个新型的数据库，兼具两种能力：

- **文档数据库**：像 MongoDB 一样存 JSON 风格的记录。
- **图数据库**：像 Neo4j 一样存实体之间的关系。

#### 解决什么问题？

传统关系型数据库（如 MySQL、PostgreSQL）用表和外键表达关系。图数据库则用「节点」和「边」表达关系，查询多层关联时更高效、更直观。

Sunrise Note 里有很多关系：

- 一个 Notebook 下有多个 Source
- 一个 Source 属于一个 Notebook
- 一个 Notebook 下有多个 Note
- Source 和 Note 之间也可以有关联

用 PostgreSQL + pgvector 的图能力查询这些关系非常方便。

#### 生活化类比

传统数据库像 Excel 表格，关系靠字段关联；PostgreSQL + pgvector 像一张思维导图，实体是节点，关系是连线，一眼就能看明白谁和谁相连。

#### 在 Sunrise Note 中的作用

创建笔记本时，数据最终写入 PostgreSQL + pgvector。查询笔记本列表时，会同时统计关联的 source 和 note 数量：

```python
query = f"""
    SELECT *,
    count(<-reference.in) as source_count,
    count(<-artifact.in) as note_count
    FROM notebook
    ORDER BY {validated_order_by}
"""
result = await repo_query(query)
```

获取某个 Notebook 下的所有 Source：

```python
async def get_sources(self, include_full_text: bool = False) -> List["Source"]:
    source_projection = "" if include_full_text else " omit source.full_text"
    srcs = await repo_query(
        f"""
        select *{source_projection} from (
            select in as source from reference where out=$id
            fetch source
        ) order by source.updated desc
        """,
        {"id": ensure_record_id(self.id)},
    )
    return [Source(**src["source"]) for src in srcs] if srcs else []
```

#### 这段代码什么意思？

- `reference` 是 Source → Notebook 的关系边。
- `artifact` 是 Note → Notebook 的关系边。
- `<-reference.in` 表示「指向当前 notebook 的 reference 边的入点」，也就是关联的 source。
- `repo_query` 是项目封装的数据库查询函数，位于 `sunrise_note/database/repository.py`。
- `ensure_record_id` 把字符串 ID 转成 PostgreSQL + pgvector 的 `UUID primary key` 类型。

#### 一句话总结

> **PostgreSQL + pgvector 是 Sunrise Note 的数据仓库，既存笔记本/来源/笔记这些记录，也存它们之间的图关系。**

---

### 3.4 loguru：后端的「黑匣子」

#### 它是什么？

**loguru** 是一个 Python 日志库，比 Python 标准库的 `logging` 更易用。

#### 解决什么问题？

程序运行时会发生什么？用户报错时怎么排查？日志就是答案。loguru 让记录日志变得简单：

```python
from loguru import logger

logger.info("Using API for notebook operations")
logger.error(f"Error fetching notebooks: {str(e)}")
logger.exception(e)  # 自动打印完整错误堆栈
```

#### 一句话总结

> **loguru 记录后端运行时的关键信息和错误，方便排查问题。**

---

## 4. AI 技术栈：为什么 Sunrise Note 不只是个笔记应用

新建笔记本这个简单例子没直接调用 AI，但 Sunrise Note 的核心价值是 AI。所以这里也简单介绍一下相关技术。

---

### 4.1 LangChain / LangGraph：AI 的工作流程引擎

#### 它们是什么？

- **LangChain**：一个帮助开发者调用大语言模型（LLM）的框架，提供消息历史、向量存储、提示词模板等抽象。
- **LangGraph**：基于 LangChain 的工作流编排工具，把 AI 任务拆成多个步骤（节点），按状态机流转。

#### 解决什么问题？

直接调用 OpenAI API 只能完成简单对话。但 Sunrise Note 需要更复杂的流程：

- 上传 PDF → 提取文本 → 切分 → 生成向量 → 存入数据库
- 用户提问 → 检索相关片段 → 交给 LLM 综合回答
- 生成播客 → 写脚本 → 语音合成 → 保存音频

LangGraph 把这些步骤变成可管理的图结构。

#### 在 Sunrise Note 中的作用

源码在 `sunrise_note/graphs/`：

- `source.py`：内容提取 → 嵌入 → 保存
- `chat.py`：对话流程
- `ask.py`：检索 + 综合回答
- `transformation.py`：自定义内容转换

#### 一句话总结

> **LangChain 让调用 AI 模型更方便，LangGraph 把复杂 AI 任务拆成可编排的工作流。**

---

### 4.2 Esperanto：统一接入多家 AI 提供商

#### 它是什么？

**Esperanto** 是 Sunrise Note 使用的 AI 提供商统一封装库。它把 OpenAI、Anthropic、Google、Groq、Ollama、Mistral、DeepSeek、xAI 等 8+ 提供商的接口统一成一套 API。

#### 解决什么问题？

不同 AI 提供商的接口不一样。如果每个都单独接入，代码会非常乱。Esperanto 让开发者可以用同一套代码切换不同模型。

#### 在 Sunrise Note 中的作用

用户在设置里配置不同提供商的 API Key，然后在聊天、生成笔记、生成播客时选择模型。Esperanto 负责底层对接。

#### 一句话总结

> **Esperanto 让 Sunrise Note 能同时支持多家 AI 提供商，用户可以自由选择模型。**

---

### 4.3 其他关键库

| 库 | 作用 |
|----|------|
| **content-core** | 提取 PDF、URL、音频、视频等内容的文本 |
| **ai-prompter** | 用 Jinja2 模板渲染提示词 |
| **podcast-creator** | 生成播客音频 |
| **pg_commands (PostgreSQL-backed command queue)** | 异步任务队列，处理 Source 向量化、生成洞察、生成播客等耗时操作 |

#### 一句话总结

> **这些库各司其职：content-core 读内容、ai-prompter 写提示词、podcast-creator 做音频、pg_commands (PostgreSQL-backed command queue) 管异步任务。**


---

## 5. 完整串讲：一次点击，代码如何接力

现在我们把所有技术串起来，重新走一遍「新建笔记本」的完整流程。这一次，每个步骤都会给出**具体的文件路径、函数/组件名、关键代码行号**，方便你直接跳到源码里对照看。

### 故事开始：用户打开笔记本页面

你访问 `http://localhost:8502/notebooks`，浏览器加载页面。

---

### 第 0 棒：Next.js 渲染页面

**文件位置**：`frontend/src/app/(dashboard)/notebooks/page.tsx`（第 1 ~ 110 行）

**关键代码**（第 14 ~ 18 行）：

```tsx
export default function NotebooksPage() {
  const { t } = useTranslation()
  const [createDialogOpen, setCreateDialogOpen] = useState(false)
  const [searchTerm, setSearchTerm] = useState('')
  const { data: notebooks, isLoading, refetch } = useNotebooks(false)
  // ...
}
```

**这里发生了什么？**

- 这个文件是 Next.js 的 App Router 页面，对应 URL `/notebooks`。
  - app/ 目录下的文件夹结构直接映射到 URL 路径  
- `'use client'` 表示它在浏览器端运行。
- `useState(false)` 控制「新建笔记本弹窗」的打开/关闭。
- `useNotebooks(false)` 调用 TanStack Query，去后端拉取笔记本列表。

**如果你想看弹窗怎么被打开**，看第 72 ~ 75 行：

```tsx
<Button onClick={() => setCreateDialogOpen(true)}>
  <Plus className="h-4 w-4 mr-2" />
  {t('notebooks.newNotebook')}
</Button>
```

点击按钮后，`createDialogOpen` 变成 `true`，页面下方的 `CreateNotebookDialog` 组件就会显示。

---

### 第 1 棒：react-hook-form + zod 做前端表单校验

**文件位置**：`frontend/src/components/notebooks/CreateNotebookDialog.tsx`（第 1 ~ 112 行）

**关键代码 1：定义校验规则**（第 23 ~ 26 行）：

```tsx
const createNotebookSchema = z.object({
  name: z.string().min(1, 'Name is required'),
  description: z.string().optional(),
})
```

**关键代码 2：把规则交给 react-hook-form**（第 43 ~ 50 行）：

```tsx
const {
  register,
  handleSubmit,
  formState: { errors, isValid },
  reset,
} = useForm<CreateNotebookFormData>({
  resolver: zodResolver(createNotebookSchema),
  mode: 'onChange',
  defaultValues: {
    name: '',
    description: '',
  },
})
```

**关键代码 3：提交时调用 mutation**（第 54 ~ 58 行）：

```tsx
const onSubmit = async (data: CreateNotebookFormData) => {
  await createNotebook.mutateAsync(data)
  closeDialog()
  reset()
}
```

**关键代码 4：表单绑定**（第 76 ~ 107 行）：

```tsx
<form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
  <Input
    id="notebook-name"
    {...register('name')}
    placeholder={t('notebooks.namePlaceholder')}
  />
  {errors.name && (
    <p className="text-sm text-destructive">{errors.name.message}</p>
  )}
  // ...
  <Button type="submit" disabled={!isValid || createNotebook.isPending}>
    {createNotebook.isPending ? t('common.creating') : t('notebooks.createNew')}
  </Button>
</form>
```

**这里发生了什么？**

1. zod 定义规则：name 至少 1 个字符，description 可选。
2. `useForm` 用 `zodResolver` 把 zod 规则接入表单。
3. `mode: 'onChange'` 表示用户输入时实时校验。
4. `{...register('name')}` 把输入框注册给 react-hook-form 管理。
5. 如果 `name` 为空，`isValid` 为 false，提交按钮被禁用。
6. 用户点击提交后，`handleSubmit(onSubmit)` 触发，先校验，校验通过才执行 `onSubmit`。
7. `onSubmit` 调用 `createNotebook.mutateAsync(data)`。

> **小提示**：`createNotebook` 来自 `useCreateNotebook()`（第 37 行），这就是我们下一棒要看的东西。

---

### 第 2 棒：TanStack Query useMutation 触发写请求

**文件位置**：`frontend/src/lib/hooks/use-notebooks.ts`（第 1 ~ 112 行）

**关键代码：创建笔记本的 mutation**（第 24 ~ 46 行）：

```ts
export function useCreateNotebook() {
  const queryClient = useQueryClient()
  const { toast } = useToast()
  const { t } = useTranslation()

  return useMutation({
    mutationFn: (data: CreateNotebookRequest) => notebooksApi.create(data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: QUERY_KEYS.notebooks })
      toast({
        title: t('common.success'),
        description: t('notebooks.createSuccess'),
      })
    },
    onError: (error: unknown) => {
      toast({
        title: t('common.error'),
        description: t(getApiErrorKey(error, t('common.error'))),
        variant: 'destructive',
      })
    },
  })
}
```

**这里发生了什么？**

1. `useCreateNotebook` 是一个自定义 Hook，返回一个 mutation 对象。
2. `mutationFn` 是真正发请求的函数：`notebooksApi.create(data)`。
3. `onSuccess`：请求成功后做两件事：
   - `queryClient.invalidateQueries({ queryKey: QUERY_KEYS.notebooks })`：让笔记本列表缓存失效，自动重新拉取。
   - `toast(...)`：弹出成功提示。
4. `onError`：请求失败时弹出错误提示。

> **注意**：缓存 key 定义在 `frontend/src/lib/api/query-client.ts` 第 17 ~ 20 行：
> ```ts
> export const QUERY_KEYS = {
>   notebooks: ['notebooks'] as const,
>   notebook: (id: string) => ['notebooks', id] as const,
>   // ...
> }
> ```

---

### 第 3 棒：axios 发 HTTP 请求

**文件位置 1**：`frontend/src/lib/api/notebooks.ts`（第 1 ~ 54 行）

**关键代码：create 方法**（第 21 ~ 24 行）：

```ts
export const notebooksApi = {
  create: async (data: CreateNotebookRequest) => {
    const response = await apiClient.post<NotebookResponse>('/notebooks', data)
    return response.data
  },
  // ...
}
```

**文件位置 2**：`frontend/src/lib/api/client.ts`（第 1 ~ 77 行）

**关键代码 1：创建 axios 实例**（第 21 ~ 27 行）：

```ts
export const apiClient = axios.create({
  timeout: apiTimeout,  // 默认 600000ms = 10 分钟
  headers: {
    'Content-Type': 'application/json',
  },
  withCredentials: false,
})
```

**关键代码 2：请求拦截器**（第 30 ~ 60 行）：

```ts
apiClient.interceptors.request.use(async (config) => {
  if (!config.baseURL) {
    const apiUrl = await getApiUrl()
    config.baseURL = `${apiUrl}/api`
  }

  if (typeof window !== 'undefined') {
    const authStorage = localStorage.getItem('auth-storage')
    if (authStorage) {
      const { state } = JSON.parse(authStorage)
      if (state?.token) {
        config.headers.Authorization = `Bearer ${state.token}`
      }
    }
  }
  // ...
  return config
})
```

**关键代码 3：响应拦截器**（第 63 ~ 75 行）：

```ts
apiClient.interceptors.response.use(
  (response: AxiosResponse) => response,
  (error) => {
    if (error.response?.status === 401) {
      if (typeof window !== 'undefined') {
        localStorage.removeItem('auth-storage')
        window.location.href = '/login'
      }
    }
    return Promise.reject(error)
  }
)
```

**这里发生了什么？**

1. `notebooksApi.create` 调用 `apiClient.post('/notebooks', data)`。
2. axios 请求拦截器在请求发出前自动：
   - 设置 baseURL（如 `http://localhost:5055/api`）。
   - 从 `localStorage` 读取 token，设置 `Authorization: Bearer {token}`。
3. 请求通过网络到达后端 `POST http://localhost:5055/api/notebooks`。
4. 如果后端返回 401，响应拦截器会清除登录状态，跳转到登录页。

---

### 第 4 棒：FastAPI 路由接收请求

**文件位置**：`api/routers/notebooks.py`（第 1 ~ 354 行）

**关键代码：创建笔记本路由**（第 89 ~ 115 行）：

```python
@router.post("/notebooks", response_model=NotebookResponse)
async def create_notebook(notebook: NotebookCreate):
    """Create a new notebook."""
    try:
        new_notebook = Notebook(
            name=notebook.name,
            description=notebook.description,
        )
        await new_notebook.save()

        return NotebookResponse(
            id=new_notebook.id or "",
            name=new_notebook.name,
            description=new_notebook.description,
            archived=new_notebook.archived or False,
            created=str(new_notebook.created),
            updated=str(new_notebook.updated),
            source_count=0,
            note_count=0,
        )
    except InvalidInputError as e:
        raise HTTPException(status_code=400, detail=str(e))
    except Exception as e:
        logger.error(f"Error creating notebook: {str(e)}")
        raise HTTPException(
            status_code=500, detail=f"Error creating notebook: {str(e)}"
        )
```

**这里发生了什么？**

1. FastAPI 根据 URL `/notebooks` 和 HTTP 方法 `POST`，找到这个函数。
2. `notebook: NotebookCreate` 表示请求体要符合 `NotebookCreate` 模型。
3. FastAPI 自动解析 JSON 请求体，并调用 Pydantic 校验。
4. 校验通过后，创建 `Notebook` 领域对象并保存。
5. 构造 `NotebookResponse` 返回。

**路由在哪里注册？**

在 `api/main.py` 里，你会看到类似这样的代码：

```python
from api.routers import notebooks

app.include_router(notebooks.router, prefix="/api")
```

这把 `notebooks.py` 里的所有路由挂到 `/api` 前缀下。

---

### 第 5 棒：Pydantic 校验请求数据

**文件位置**：`api/models.py`（第 1 ~ 693 行）

**关键代码：Notebook 相关模型**（第 7 ~ 28 行）：

```python
class NotebookCreate(BaseModel):
    name: str = Field(..., description="Name of the notebook")
    description: str = Field(default="", description="Description of the notebook")


class NotebookUpdate(BaseModel):
    name: Optional[str] = Field(None, description="Name of the notebook")
    description: Optional[str] = Field(None, description="Description of the notebook")
    archived: Optional[bool] = Field(
        None, description="Whether the notebook is archived"
    )


class NotebookResponse(BaseModel):
    id: str
    name: str
    description: str
    archived: bool
    created: str
    updated: str
    source_count: int
    note_count: int
```

**这里发生了什么？**

1. FastAPI 看到 `create_notebook(notebook: NotebookCreate)`，会自动用 `NotebookCreate` 校验请求体。
2. 如果 `name` 缺失或不是字符串，FastAPI 返回 422 Unprocessable Entity。
3. 如果校验通过，`notebook` 就是一个合法的 Python 对象。

**还有一层校验在领域模型里**：

**文件位置**：`sunrise_note/domain/notebook.py`（第 1 ~ 768 行）

**关键代码**（第 16 ~ 27 行）：

```python
class Notebook(ObjectModel):
    table_name: ClassVar[str] = "notebook"
    name: str
    description: str
    archived: Optional[bool] = False

    @field_validator("name")
    @classmethod
    def name_must_not_be_empty(cls, v):
        if not v.strip():
            raise InvalidInputError("Notebook name cannot be empty")
        return v
```

这里检查 name 去掉空格后是否为空。如果为空，会抛出 `InvalidInputError`，被路由层捕获后返回 400 错误。

---

### 第 6 棒：领域模型 Notebook 执行业务逻辑

**文件位置**：`sunrise_note/domain/notebook.py`（第 1 ~ 768 行）

**关键代码**：见上面第 16 ~ 27 行的 `Notebook` 类定义。

**这里发生了什么？**

1. `Notebook` 继承自 `ObjectModel`（在 `sunrise_note/domain/base.py` 中定义）。
2. `Notebook` 定义了业务实体的字段：`name`、`description`、`archived`。
3. 它还定义了业务规则，比如 `name` 不能为空。
4. 调用 `await new_notebook.save()` 时，实际执行的是父类 `ObjectModel.save()`。

---

### 第 7 棒：ObjectModel.save() 处理保存逻辑

**文件位置**：`sunrise_note/domain/base.py`（第 1 ~ 361 行）

**关键代码：save() 方法**（第 146 ~ 193 行）：

```python
async def save(self) -> None:
    try:
        self.model_validate(self.model_dump(), strict=True)
        data = self._prepare_save_data()
        data["updated"] = datetime.now().strftime("%Y-%m-%d %H:%M:%S")

        repo_result: Union[List[Dict[str, Any]], Dict[str, Any]]
        if self.id is None:
            data["created"] = datetime.now().strftime("%Y-%m-%d %H:%M:%S")
            repo_result = await repo_create(self.__class__.table_name, data)
        else:
            # 更新逻辑...
            repo_result = await repo_update(
                self.__class__.table_name, self.id, data
            )
        # 用数据库返回结果更新当前对象
        result_list = repo_result if isinstance(repo_result, list) else [repo_result]
        for key, value in result_list[0].items():
            if hasattr(self, key):
                setattr(self, key, value)
    except ValidationError as e:
        logger.error(f"Validation failed: {e}")
        raise
    except Exception as e:
        logger.error(f"Error saving record: {e}")
        raise DatabaseOperationError(e)
```

**这里发生了什么？**

1. `self.model_validate(...)` 再次用 Pydantic 校验自身数据。
2. `_prepare_save_data()` 把模型对象转成字典，过滤掉 None 值。
3. 因为是新对象（`self.id is None`），调用 `repo_create("notebook", data)`。
4. `repo_create` 是 `sunrise_note/database/repository.py` 里的函数。
5. 数据库返回的结果（包括新生成的 id）会被写回到当前对象上。

---

### 第 8 棒：PostgreSQL + pgvector 持久化数据

**文件位置**：`sunrise_note/database/repository.py`（第 1 ~ 194 行）

**关键代码 1：数据库连接**（第 47 ~ 62 行）：

```python
@asynccontextmanager
async def db_connection():
    db = asyncpg / SQLAlchemy(get_database_url())
    await db.signin({
        "username": os.environ.get("POSTGRES_USER"),
        "password": get_database_password(),
    })
    await db.use(
        os.environ.get("POSTGRES_DB"),
        os.environ.get("POSTGRES_DB")
    )
    try:
        yield db
    finally:
        await db.close()
```

**关键代码 2：创建记录**（第 85 ~ 103 行）：

```python
async def repo_create(table: str, data: Dict[str, Any]) -> Dict[str, Any]:
    """Create a new record in the specified table"""
    data.pop("id", None)
    data["created"] = datetime.now(timezone.utc)
    data["updated"] = datetime.now(timezone.utc)
    try:
        async with db_connection() as connection:
            result = parse_record_ids(await connection.insert(table, data))
            if isinstance(result, str):
                raise RuntimeError(result)
            return result
    except RuntimeError as e:
        logger.error(str(e))
        raise
    except Exception as e:
        logger.exception(e)
        raise RuntimeError("Failed to create record")
```

**关键代码 3：执行查询**（第 65 ~ 82 行）：

```python
async def repo_query(
    query_str: str, vars: Optional[Dict[str, Any]] = None
) -> List[Dict[str, Any]]:
    async with db_connection() as connection:
        try:
            result = parse_record_ids(await connection.query(query_str, vars))
            if isinstance(result, str):
                raise RuntimeError(result)
            return result
        except Exception as e:
            logger.exception(e)
            raise
```

**这里发生了什么？**

1. `ObjectModel.save()` 调用 `repo_create("notebook", data)`。
2. `repo_create` 去掉 `id` 字段（新记录不需要），加上 `created` 和 `updated` 时间戳。
3. `db_connection()` 建立到 PostgreSQL + pgvector 的连接。
4. `connection.insert("notebook", data)` 执行 PostgreSQL + pgvector 的 `INSERT` 操作，等价于：

```sql
INSERT INTO notebook {
    name: 'AI 学习笔记',
    description: '收集大模型相关论文和文章',
    archived: false,
    created: <UTC 时间>,
    updated: <UTC 时间>
}
```

5. 数据库返回新记录，包括自动生成的 ID，如 `notebook:abc123`。
6. `parse_record_ids()` 把 PostgreSQL + pgvector 的 `UUID primary key` 对象转成字符串。

---

### 第 9 棒：FastAPI 构造响应并返回

**文件位置**：`api/routers/notebooks.py`（第 89 ~ 115 行）

回到 `create_notebook` 函数：

```python
await new_notebook.save()

return NotebookResponse(
    id=new_notebook.id or "",
    name=new_notebook.name,
    description=new_notebook.description,
    archived=new_notebook.archived or False,
    created=str(new_notebook.created),
    updated=str(new_notebook.updated),
    source_count=0,
    note_count=0,
)
```

**这里发生了什么？**

1. `save()` 执行完后，`new_notebook.id` 已经被数据库赋值，比如 `notebook:abc123`。
2. 用这些数据构造 `NotebookResponse` 对象。
3. FastAPI 根据 `response_model=NotebookResponse` 自动把对象序列化成 JSON。
4. JSON 通过网络返回给前端。

返回的 JSON 类似：

```json
{
  "id": "notebook:abc123",
  "name": "AI 学习笔记",
  "description": "收集大模型相关论文和文章",
  "archived": false,
  "created": "2026-07-02 23:14:23",
  "updated": "2026-07-02 23:14:23",
  "source_count": 0,
  "note_count": 0
}
```

---

### 第 10 棒：axios 接收响应，返回给 TanStack Query

**文件位置**：`frontend/src/lib/api/notebooks.ts`（第 21 ~ 24 行）

```ts
create: async (data: CreateNotebookRequest) => {
  const response = await apiClient.post<NotebookResponse>('/notebooks', data)
  return response.data
},
```

**这里发生了什么？**

1. axios 收到后端返回的 JSON。
2. 因为 `apiClient.post<NotebookResponse>` 指定了泛型，`response.data` 被 TypeScript 认为是 `NotebookResponse` 类型。
3. `notebooksApi.create` 返回这个对象给 `useMutation`。

---

### 第 11 棒：TanStack Query 的 onSuccess 更新缓存并弹出提示

**文件位置**：`frontend/src/lib/hooks/use-notebooks.ts`（第 24 ~ 46 行）

```ts
return useMutation({
  mutationFn: (data: CreateNotebookRequest) => notebooksApi.create(data),
  onSuccess: () => {
    queryClient.invalidateQueries({ queryKey: QUERY_KEYS.notebooks })
    toast({
      title: t('common.success'),
      description: t('notebooks.createSuccess'),
    })
  },
  // ...
})
```

**这里发生了什么？**

1. mutation 成功，`onSuccess` 回调执行。
2. `queryClient.invalidateQueries({ queryKey: ['notebooks'] })`：
   - 让所有 `queryKey` 以 `['notebooks']` 开头的缓存失效。
   - `useNotebooks(false)` 的缓存就是 `['notebooks', { archived: false }]`，会被失效。
   - TanStack Query 自动重新发起 `notebooksApi.list(...)` 请求，获取最新列表。
3. `toast(...)` 弹出成功提示。

---

### 第 12 棒：React 重新渲染笔记本列表

**文件位置**：`frontend/src/app/(dashboard)/notebooks/page.tsx`（第 18 行）

```tsx
const { data: notebooks, isLoading, refetch } = useNotebooks(false)
```

**文件位置**：`frontend/src/lib/hooks/use-notebooks.ts`（第 9 ~ 14 行）

```ts
export function useNotebooks(archived?: boolean) {
  return useQuery({
    queryKey: [...QUERY_KEYS.notebooks, { archived }],
    queryFn: () => notebooksApi.list({ archived, order_by: 'updated desc' }),
  })
}
```

**这里发生了什么？**

1. `useQuery` 检测到缓存失效，自动重新执行 `queryFn`。
2. `queryFn` 调用 `notebooksApi.list(...)`，发 `GET /notebooks` 请求。
3. 新列表数据返回后，`useQuery` 的 `data` 更新。
4. React 检测到 `notebooks` 变化，重新渲染 `NotebooksPage`。
5. `NotebookList` 组件拿到新的 `notebooks`，页面上出现新的笔记本卡片。

> **注意**：这里的列表获取走的是 `api/routers/notebooks.py` 第 20 ~ 86 行的 `get_notebooks` 函数，它会用 SQL 统计每个笔记本的 source_count 和 note_count。

---

### 第 13 棒：sonner 弹出提示

**文件位置 1**：`frontend/src/lib/hooks/use-toast.ts`（第 1 ~ 26 行）

```ts
import { toast as sonnerToast } from 'sonner'

export function useToast() {
  const { t } = useTranslation()

  return {
    toast: ({ title, description, variant = 'default' }: ToastProps) => {
      if (variant === 'destructive') {
        sonnerToast.error(title || t('common.error'), { description })
      } else {
        sonnerToast.success(title || t('common.success'), { description })
      }
    }
  }
}
```

**文件位置 2**：`frontend/src/components/ui/sonner.tsx`（项目里封装的 Toaster 组件）

**这里发生了什么？**

1. `useCreateNotebook` 里调用 `toast({ title: ..., description: ... })`。
2. `useToast` 调用 `sonnerToast.success(...)`。
3. 屏幕右上角弹出「Success / Notebook created successfully」的提示。

---

### 第 14 棒：弹窗关闭、表单重置

**文件位置**：`frontend/src/components/notebooks/CreateNotebookDialog.tsx`（第 54 ~ 64 行）

```tsx
const onSubmit = async (data: CreateNotebookFormData) => {
  await createNotebook.mutateAsync(data)
  closeDialog()
  reset()
}

useEffect(() => {
  if (!open) {
    reset()
  }
}, [open, reset])
```

**这里发生了什么？**

1. mutation 成功后，`closeDialog()` 关闭弹窗。
2. `reset()` 清空表单，下次打开时又是空表单。
3. 如果用户只是关闭弹窗没提交，`useEffect` 也会重置表单。

---

### 整个流程的代码地图

为了让你一目了然，下面是所有关键文件的清单：

| 步骤 | 技术 | 文件路径 | 关键函数/组件 | 行号 |
|------|------|----------|--------------|------|
| 页面渲染 | Next.js + React | `frontend/src/app/(dashboard)/notebooks/page.tsx` | `NotebooksPage` | 14 ~ 109 |
| 弹窗组件 | React + Shadcn/ui | `frontend/src/components/notebooks/CreateNotebookDialog.tsx` | `CreateNotebookDialog` | 35 ~ 111 |
| 表单校验 | react-hook-form + zod | `frontend/src/components/notebooks/CreateNotebookDialog.tsx` | `createNotebookSchema`, `useForm` | 23 ~ 50 |
| 触发创建 | TanStack Query | `frontend/src/components/notebooks/CreateNotebookDialog.tsx` | `onSubmit` | 54 ~ 58 |
| 创建 mutation | TanStack Query | `frontend/src/lib/hooks/use-notebooks.ts` | `useCreateNotebook` | 24 ~ 46 |
| 缓存 key 定义 | TanStack Query | `frontend/src/lib/api/query-client.ts` | `QUERY_KEYS` | 17 ~ 20 |
| API 封装 | axios | `frontend/src/lib/api/notebooks.ts` | `notebooksApi.create` | 21 ~ 24 |
| axios 实例 | axios | `frontend/src/lib/api/client.ts` | `apiClient`, 拦截器 | 21 ~ 75 |
| 后端路由 | FastAPI | `api/routers/notebooks.py` | `create_notebook` | 89 ~ 115 |
| 请求/响应模型 | Pydantic | `api/models.py` | `NotebookCreate`, `NotebookResponse` | 7 ~ 28 |
| 领域模型 | Pydantic | `sunrise_note/domain/notebook.py` | `Notebook` | 16 ~ 27 |
| 保存逻辑 | Pydantic | `sunrise_note/domain/base.py` | `ObjectModel.save()` | 146 ~ 193 |
| 数据库操作 | PostgreSQL + pgvector | `sunrise_note/database/repository.py` | `repo_create`, `db_connection` | 47 ~ 103 |
| 列表查询 | FastAPI + PostgreSQL + pgvector | `api/routers/notebooks.py` | `get_notebooks` | 20 ~ 86 |
| 读取列表 | TanStack Query | `frontend/src/lib/hooks/use-notebooks.ts` | `useNotebooks` | 9 ~ 14 |
| Toast 提示 | sonner | `frontend/src/lib/hooks/use-toast.ts` | `useToast` | 10 ~ 25 |

---

### 整个流程图解

```
用户访问 /notebooks
        │
        ▼
┌─────────────────────────────────────────┐
│ Next.js 页面                            │  frontend/src/app/(dashboard)/notebooks/page.tsx
│ NotebooksPage                             │
└─────────────────────────────────────────┘
        │
        ▼
用户点击「New Notebook」按钮
        │
        ▼
┌─────────────────────────────────────────┐
│ 弹窗组件                                │  frontend/src/components/notebooks/CreateNotebookDialog.tsx
│ CreateNotebookDialog                      │
└─────────────────────────────────────────┘
        │
        ▼
用户填写表单，点击「Create」
        │
        ▼
┌─────────────────────────────────────────┐
│ react-hook-form + zod                   │  CreateNotebookDialog.tsx 第 23 ~ 50 行
│ 前端表单校验                              │
└─────────────────────────────────────────┘
        │
        ▼
┌─────────────────────────────────────────┐
│ TanStack Query useMutation              │  use-notebooks.ts 第 24 ~ 46 行
│ 调用 notebooksApi.create(data)            │
└─────────────────────────────────────────┘
        │
        ▼
┌─────────────────────────────────────────┐
│ axios 发 POST /notebooks                  │  notebooks.ts 第 21 ~ 24 行
│ 经过 client.ts 拦截器加 baseURL + token   │  client.ts 第 21 ~ 75 行
└─────────────────────────────────────────┘
        │ HTTP 请求
        ▼
┌─────────────────────────────────────────┐
│ FastAPI 路由                              │  api/routers/notebooks.py 第 89 行
│ @router.post("/notebooks")                │
└─────────────────────────────────────────┘
        │
        ▼
┌─────────────────────────────────────────┐
│ Pydantic 校验 NotebookCreate             │  api/models.py 第 7 ~ 9 行
└─────────────────────────────────────────┘
        │
        ▼
┌─────────────────────────────────────────┐
│ Notebook 领域模型                         │  sunrise_note/domain/notebook.py 第 16 ~ 27 行
│ await new_notebook.save()                 │
└─────────────────────────────────────────┘
        │
        ▼
┌─────────────────────────────────────────┐
│ ObjectModel.save()                        │  sunrise_note/domain/base.py 第 146 ~ 193 行
│ 调用 repo_create("notebook", data)        │
└─────────────────────────────────────────┘
        │
        ▼
┌─────────────────────────────────────────┐
│ PostgreSQL + pgvector 执行 INSERT                     │  sunrise_note/database/repository.py 第 85 ~ 103 行
│ 返回 notebook:abc123                     │
└─────────────────────────────────────────┘
        │
        ▼
┌─────────────────────────────────────────┐
│ FastAPI 构造 NotebookResponse             │  notebooks.py 第 99 ~ 108 行
│ 返回 JSON 给前端                          │
└─────────────────────────────────────────┘
        │ HTTP 响应
        ▼
┌─────────────────────────────────────────┐
│ axios 接收响应，返回数据                   │  notebooks.ts 第 21 ~ 24 行
└─────────────────────────────────────────┘
        │
        ▼
┌─────────────────────────────────────────┐
│ TanStack Query onSuccess                  │  use-notebooks.ts 第 31 ~ 36 行
│ invalidateQueries(['notebooks'])          │
│ toast 弹出成功提示                        │
└─────────────────────────────────────────┘
        │
        ▼
┌─────────────────────────────────────────┐
│ useNotebooks 重新获取列表                  │  use-notebooks.ts 第 9 ~ 14 行
│ GET /notebooks                            │
│ notebooks.py 第 20 ~ 86 行执行查询        │
└─────────────────────────────────────────┘
        │
        ▼
┌─────────────────────────────────────────┐
│ React 重新渲染 NotebookList               │  page.tsx 第 80 ~ 88 行
│ 页面上出现新笔记本                         │
└─────────────────────────────────────────┘
        │
        ▼
┌─────────────────────────────────────────┐
│ 弹窗关闭，表单重置                          │  CreateNotebookDialog.tsx 第 54 ~ 64 行
└─────────────────────────────────────────┘
```

---

## 6. 总结：每个技术在本例中的作用

| 层级 | 技术 | 一句话解释 | 在本例中的作用 |
|------|------|-----------|---------------|
| 前端基础 | HTML/CSS/JS | 网页的三大基石 | 构建界面、响应交互、发请求 |
| 前端框架 | React | 把页面拆成组件 | 组件化开发，管理界面状态 |
| 前端框架 | Next.js | React 的全栈框架 | 提供路由、构建、页面组织 |
| 前端语言 | TypeScript | 带类型的 JavaScript | 类型检查，减少错误 |
| 前端样式 | Tailwind CSS | 工具类 CSS 框架 | 快速拼出响应式界面 |
| 前端组件 | Shadcn/ui + Radix UI | 现成 UI 组件 | 提供弹窗、按钮、输入框 |
| 前端表单 | react-hook-form + zod | 表单状态 + 校验 | 管理表单、校验输入 |
| 前端数据 | TanStack Query | 服务器状态管理 | 自动缓存、请求、刷新数据 |
| 前端状态 | Zustand | 全局状态管理 | 管理登录等全局状态 |
| 前端请求 | axios | HTTP 客户端 | 前后端通信 |
| 前端国际化 | i18next | 多语言库 | 中英文切换 |
| 前端提示 | sonner | Toast 通知 | 成功/失败提示 |
| 前端测试 | vitest | 测试框架 | 自动化测试 |
| 后端框架 | FastAPI | Python Web 框架 | 接收请求、路由分发、返回响应 |
| 后端校验 | Pydantic v2 | 数据验证库 | 校验请求/响应数据 |
| 数据库 | PostgreSQL + pgvector | 文档 + 图数据库 | 持久化存储笔记本和关系 |
| 后端日志 | loguru | 日志库 | 记录运行日志 |
| AI 工作流 | LangChain / LangGraph | AI 流程编排 | 在 Source/Chat/Podcast 等复杂流程中启用 |
| AI 接入 | Esperanto | 多提供商统一封装 | 对接 OpenAI、Ollama 等多家模型 |
| 内容处理 | content-core | 内容提取 | 提取 PDF/URL 等文本 |
| 提示词 | ai-prompter | Jinja2 模板 | 渲染提示词 |
| 播客 | podcast-creator | 播客生成 | 生成播客音频 |
| 异步队列 | pg_commands (PostgreSQL-backed command queue) | 任务队列 | 处理耗时异步任务 |

---

## 7. 下一步学习建议

通过「新建笔记本」这个最简单的 CRUD，你已经认识了 Sunrise Note 的全栈骨架。接下来建议按这个顺序深入：

### 第一步：巩固前端

- 打开 `frontend/src/app/(dashboard)/notebooks/page.tsx`，看懂一个页面如何组织组件。
- 打开 `frontend/src/lib/hooks/use-notebooks.ts`，理解 TanStack Query 的 query 和 mutation。
- 打开 `frontend/src/lib/api/notebooks.ts`，理解 axios 如何封装 API。

### 第二步：巩固后端

- 打开 `api/routers/notebooks.py`，看懂 FastAPI 路由。
- 打开 `api/models.py`，理解 Pydantic 模型。
- 打开 `sunrise_note/domain/notebook.py`，理解领域模型如何封装业务逻辑。

### 第三步：挑战更复杂的流程

- **上传 Source**：会涉及文件上传、content-core 文本提取、嵌入向量、异步任务队列。
- **Notebook Chat**：会涉及 LangGraph 工作流、向量检索、LLM 调用。
- **生成 Podcast**：会涉及 AI 脚本生成、TTS、异步任务。

这些流程会把本文没详细展开的高级技术全部串起来。

---

## 8. 给新手的阅读小贴士

1. **不要试图一次看懂所有代码**。先抓主线，再抠细节。
2. **遇到不懂的技术名，先问三个问题**：
   - 它是什么？
   - 它解决什么问题？
   - 在这个项目里它具体干什么？
3. **多在浏览器里做实验**：
   - 打开 `http://localhost:5055/docs` 看后端接口文档。
   - 打开浏览器开发者工具（F12）看 Network 面板里的请求。
4. **善用源码搜索**：不知道某个函数在哪里用？用 `grep` 或编辑器全局搜索。

---

---

## 下一步

通过 Notebook CRUD，你已经建立了「前端 → 后端 → 数据库」的基础认知。下一个用例是 **Source 上传与管理**，你会学到：

- 如何处理文件上传
- 如何用异步任务处理耗时操作
- 如何提取 PDF/URL/文本内容
- 如何生成向量嵌入（Embedding）
- 如何用图数据库存储 source 和 notebook 的关系

请继续阅读 [02-source-upload.md](02-source-upload.md)。

---

> 本文从一次最简单的「新建笔记本」操作出发，把 Sunrise Note 的前端、后端、数据库技术逐个拆开，希望能帮你建立对整个项目技术栈的系统性理解。

