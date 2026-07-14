# UI 端到端验证报告

验证时间：2026-07-02
验证环境：Docker Compose（PostgreSQL + pgvector + Sunrise Note v1.10.0）
AI Provider：SiliconFlow（`openai_compatible`）
模型：
- 默认对话模型：`deepseek-ai/DeepSeek-V3`
- 默认嵌入模型：`BAAI/bge-m3`（1024 维）

---

## 验证项

| 功能 | 结果 | 说明 |
|------|------|------|
| UI 首页加载 | ✅ 通过 | `http://localhost:8502` 正常打开，中文界面渲染正常 |
| 创建笔记本 | ✅ 通过 | 成功创建“SiliconFlow 测试笔记本” |
| 添加文本来源 | ✅ 通过 | 通过“输入文本”方式添加了 SiliconFlow 简介 |
| 来源处理/嵌入 | ✅ 通过 | 来源从“正在处理”变为 Ready，生成 1 条见解 |
| 笔记本内 Chat | ✅ 通过 | 基于来源上下文回答问题，并给出引用标注 |
| 全局提问（Ask） | ✅ 通过 | `/search` 页面“提问 (beta)”可基于知识库回答 |
| 文本搜索 | ✅ 通过 | 搜索“DeepSeek”返回 1 个结果 |

---

## 关键截图记录

1. **笔记本页面**：已创建“SiliconFlow 测试笔记本”，来源处理完成，显示 1 条见解。
2. **笔记本 Chat**：提问“SiliconFlow 支持哪些类型的模型？”，模型正确回答并引用来源。
3. **全局提问**：提问“SiliconFlow 是什么？”，模型给出结构化最终回答并带引用。
4. **文本搜索**：搜索“DeepSeek”命中来源摘要结果。

---

## 遇到的问题

### 1. 自动化输入时的中文编码显示异常
- **现象**：通过 `kimi-webbridge` 的 `evaluate` 自动填充中文标题/问题时，页面显示为乱码（如 `SiliconFlow ç®€ä»‹`）。
- **原因**：这是自动化脚本在浏览器端设置表单值时的编码问题，**并非 Sunrise Note 应用本身的 bug**。
- **佐证**：应用自身的所有中文 UI 标签、模型返回的中文回答均正常显示；API 日志返回 200 OK，回答内容正确。

### 2. 播客默认模型迁移警告（已知）
- **现象**：启动日志仍提示缺少 OpenAI 凭据，无法创建 `gpt-5-mini` / `gpt-4o-mini-tts` 默认模型。
- **影响**：不影响本次验证的 Chat、Search、来源处理功能。
- **解决**：如需使用播客功能，需额外配置 OpenAI 或对应模型。

---

## 结论

SiliconFlow 通过 `openai_compatible` 方式接入 Sunrise Note 后，**核心功能（Chat、Ask、Search、来源嵌入）均已正常工作**。当前模型配置（`deepseek-ai/DeepSeek-V3` + `BAAI/bge-m3`）适合中文场景，无需更换。
