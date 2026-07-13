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

### 4. subagent-driven-development（规划中）

- **使用方式**：在 Phase 1 及后续阶段，视任务独立性通过子代理完成局部重写；本记录将在实际使用后更新。

---

## 二、后续可能使用技能

- **systematic-debugging**：在测试失败或行为异常时使用。
- **verification-before-completion**：在最终声称完成前运行验证命令并确认输出。
- **kimi-webbridge**：在 WebBridge 端到端验证阶段使用。
- **finishing-a-development-branch**：在全部验证通过后决定合并/PR/清理。

---

## 三、说明

- 用户指令优先于 skill 的默认路径（例如计划输出位置使用 `/my_doc/switch_pg/` 而非 `docs/superpowers/specs/`）。
- 对于如此大型的重构，完全等待“设计 approved”会阻塞进度；因此采用“计划透明可见 + 同步执行”的折中方案，并保留随时暂停调整的能力。
