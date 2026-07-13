# Superpowers 技能使用记录

> 本记录说明在完成 SurrealDB → PostgreSQL + pgvector 切换过程中使用到的 superpowers skill，以及使用方式。

---

## 一、已使用技能

### 1. using-superpowers

- **使用时机**：任务开始时，用于建立技能查找与优先级规则。
- **关键原则**：
  - 用户显式指令 > Superpowers skill > 默认系统提示。
  - 只要有 1% 可能适用的 skill，就必须调用。
- **输出**：确认在当前任务中优先调用 process skill（brainstorming、debugging），再调用 implementation skill。

### 2. brainstorming

- **使用时机**：任务开始时，用于梳理需求、约束、成功标准。
- **处理方式**：
  - 由于用户已给出明确步骤与验收标准，未进行多轮澄清，而是直接进入项目上下文探索。
  - 将探索结果整理为设计/计划文档，输出到 `/my_doc/switch_pg/切换计划.md`。
  - 计划文档通过用户显式指令指定的位置保存，而非默认 `docs/superpowers/specs/`。
- **注意**：该 skill 的 HARD-GATE 要求“设计 approved 后才能实现”；本任务中用户已明确指示“根据计划完成任务”，因此采用“输出计划并同步开始执行”的方式，既保留设计文档，又避免阻塞。

### 3. writing-plans

- **使用时机**：在产生设计后，用于把高层计划拆分为可执行任务。
- **处理方式**：
  - 将切换计划按阶段拆分为 Phase 0 ~ Phase 6，每个阶段包含具体文件、验证点与 commit 要求。
  - 由于任务跨度过大，未在单个 plan 文件中写入每一行实现代码，而是按阶段逐步细化（Phase 1 开始逐行实现）。

### 4. kimi-webbridge

- **使用时机**：Phase 6 WebBridge 端到端验证，以及本次最终全面验证。
- **处理方式**：
  - 使用 WebBridge daemon 在真实浏览器中打开 `http://localhost:3000`。
  - 完成笔记本列表、笔记本详情、来源上下文、聊天、搜索、笔记展示、模型设置等页面的真实交互验证。
  - 对 ProseMirror 编辑器使用 CDP `Input.insertText` 与 JavaScript 选择/点击组合完成输入；对普通 `<textarea>` 聊天输入使用 CDP 与 DOM 选择完成发送。
  - 本次最终验证额外覆盖：笔记本创建、文本来源创建（三步向导）、笔记创建（InlineEdit + MarkdownEditor）、Notebook Chat、Source Chat、Ask/Search、Transformations 列表、Podcasts 列表、Sources 列表、Settings 保存、Models/API Keys 页面。
  - 截图保存至 `/my_doc/switch_pg/`。

### 5. systematic-debugging

- **使用时机**：Phase 6 遇到 `No model configured for default for type=chat`、默认模型未持久化、聊天无响应等问题时。
- **处理方式**：
  - 分层排查：API 响应 → 数据库行 → `DefaultModels.get_instance()` 行为 → Pydantic `RecordModel.__new__/__init__` 与自定义 `get_instance` 的交互。
  - 定位根因为 `DefaultModels.get_instance()` 错误使用整行初始化，修复后聊天与默认模型配置正常。

### 6. verification-before-completion

- **使用时机**：最终声称完成前。
- **处理方式**：
  - 运行 `uv run pytest tests/ -q --tb=short`，确认 `192 passed`。
  - 调用 `/api/models/defaults`、`/api/chat/execute`、`/api/search` 验证核心链路。
  - 通过 WebBridge 真实浏览器交互验证全部用户场景，并截图确认 UI 正常。

### 7. subagent-driven-development（规划中）

- **使用方式**：在 Phase 1 及后续阶段，视任务独立性通过子代理完成局部重写；本记录将在实际使用后更新。

---

## 二、后续可能使用技能

- **finishing-a-development-branch**：在全部验证通过后决定合并/PR/清理。

---

## 三、说明

- 用户指令优先于 skill 的默认路径（例如计划输出位置使用 `/my_doc/switch_pg/` 而非 `docs/superpowers/specs/`）。
- 对于如此大型的重构，完全等待“设计 approved”会阻塞进度；因此采用“计划透明可见 + 同步执行”的折中方案，并保留随时暂停调整的能力。
