# 转换 - 批量处理你的来源

转换将相同的分析一次性应用到多个来源。无需反复问同样的问题，定义一个模板并在所有内容上运行。

---

## 何时使用转换

| 使用转换时 | 改用 Chat 时 |
|-------------------------|----------------------|
| 对多个来源进行相同分析 | 一次性问题 |
| 需要一致的输出格式 | 探索性对话 |
| 批量处理 | 需要追问 |
| 创建结构化笔记 | 问题之间上下文变化 |

**示例**：你有 10 篇论文，想要每篇的摘要。转换可一次完成。

---

## 快速开始：你的第一次转换

```
1. 进入你的笔记本
2. 在导航中点击 "Transformations"
3. 选择内置模板（例如 "Summary"）
4. 选择要转换的来源
5. 点击 "Apply"
6. 等待处理
7. 新笔记自动出现
```

---

## 内置转换

Open Notebook 包含即用模板：

### Summary（摘要）

```
作用：创建 200-300 词概览
输出：要点、主要论点、结论
最适合：快速参考、抓住主旨
```

### Key Concepts（关键概念）

```
作用：提取主要思想和术语
输出：带解释的概念列表
最适合：学习新主题、构建词汇
```

### Methodology（方法论）

```
作用：提取研究方法
输出：研究如何进行
最适合：学术论文、研究审查
```

### Takeaways（要点）

```
作用：提取可行洞察
输出：你应如何处理这些信息
最适合：商业文档、实用指南
```

### Questions（问题）

```
作用：生成来源提出的问题
输出：开放问题、差距、后续研究
最适合：文献综述、研究规划
```

---

## 创建自定义转换

### 分步指南

```
1. 进入 "Transformations" 页面
2. 点击 "Create New"
3. 输入名称："Academic Paper Analysis"
4. 编写提示模板：

   "Analyze this academic paper and extract:

   1. **Research Question**: What problem does this address?
   2. **Hypothesis**: What did they predict?
   3. **Methodology**: How did they test it?
   4. **Key Findings**: What did they discover? (numbered list)
   5. **Limitations**: What caveats do the authors mention?
   6. **Future Work**: What do they suggest next?

   Be specific and cite page numbers where possible."

5. 点击 "Save"
6. 你的转换出现在列表中
```

### 提示模板技巧

**明确格式：**
```
好："List 5 key points as bullet points"
差："What are the key points?"
```

**要求结构：**
```
好："Create sections for: Summary, Methods, Results"
差："Tell me about this paper"
```

**要求引用：**
```
好："Cite page numbers for each claim"
差：（无引用请求）
```

**设置长度期望：**
```
好："In 200-300 words, summarize..."
差："Summarize this"
```

---

## 应用转换

### 对单个来源

```
1. 在 Sources 面板中，点击来源菜单（⋮）
2. 选择 "Transform"
3. 选择转换模板
4. 点击 "Apply"
5. 完成后笔记出现
```

### 对多个来源（批量）

```
1. 进入 Transformations 页面
2. 选择你的模板
3. 勾选多个来源
4. 点击 "Apply to Selected"
5. 并行处理
6. 每个来源创建一个笔记
```

### 处理时间

| 来源数 | 典型时间 |
|---------|--------------|
| 1 个来源 | 30 秒 - 1 分钟 |
| 5 个来源 | 2-3 分钟 |
| 10 个来源 | 4-5 分钟 |
| 20+ 来源 | 8-10 分钟 |

处理在后台运行。你可以继续工作。

---

## 转换示例

### 文献综述模板

```
名称：Literature Review Entry

提示：
"For this research paper, create a literature review entry:

**Citation**: [Author(s), Year, Title, Journal]
**Research Question**: What problem is addressed?
**Methodology**: What approach was used?
**Sample**: What population/data was studied?
**Key Findings**:
1. [Finding with page citation]
2. [Finding with page citation]
3. [Finding with page citation]
**Strengths**: What did this study do well?
**Limitations**: What are the gaps?
**Relevance**: How does this connect to my research?

Keep each section to 2-3 sentences."
```

### 会议记录模板

```
名称：Meeting Summary

提示：
"From this meeting transcript, extract:

**Attendees**: Who was present
**Date/Time**: When it occurred
**Key Decisions**: What was decided (numbered)
**Action Items**:
- [ ] Task (Owner, Due Date)
**Open Questions**: Unresolved issues
**Next Steps**: What happens next

Format as clear, scannable notes."
```

### 竞争对手分析模板

```
名称：Competitor Analysis

提示：
"Analyze this company/product document:

**Company**: Name and overview
**Products/Services**: What they offer
**Target Market**: Who they serve
**Pricing**: If available
**Strengths**: Competitive advantages
**Weaknesses**: Gaps or limitations
**Opportunities**: How we compare
**Threats**: What they do better

Be objective and cite specific details."
```

### 技术文档模板

```
名称：API Documentation Summary

提示：
"Extract from this technical document:

**Overview**: What does this do? (1-2 sentences)
**Authentication**: How to authenticate
**Key Endpoints**:
- Endpoint 1: [method] [path] - [purpose]
- Endpoint 2: ...
**Common Parameters**: Frequently used params
**Rate Limits**: If mentioned
**Error Codes**: Key error responses
**Example Usage**: Simple code example if possible

Keep technical but concise."
```

---

## 管理转换

### 编辑转换

```
1. 进入 Transformations 页面
2. 找到你的模板
3. 点击 "Edit"
4. 修改提示
5. 点击 "Save"
```

### 删除转换

```
1. 进入 Transformations 页面
2. 找到模板
3. 点击 "Delete"
4. 确认
```

---

## 转换输出

### 结果去向

- 每个来源产生一个笔记
- 笔记出现在笔记本的 Notes 面板
- 笔记标记有转换名称
- 原始来源已链接

### 笔记命名

```
默认："[转换名称] - [来源标题]"
示例："Summary - Research Paper 2025.pdf"
```

### 编辑输出

转换输出只是起点。你应该：
- 审阅每个笔记
- 添加你自己的洞察
- 修正任何不准确之处
- 用标签组织

---

## 转换 vs Chat：何时用哪个

| 场景 | 使用 |
|------|------|
| 相同问题对多个来源 | Transformations |
| 需要一致结构 | Transformations |
| 批量创建笔记 | Transformations |
| 探索性对话 | Chat |
| 追问和迭代 | Chat |
| 比较不同来源 | Chat 或 Ask |

---

## 下一步

- [使用笔记](working-with-notes.zh.md)
- [有效聊天](chat-effectively.zh.md)
- [核心概念：Chat vs 转换](../2-CORE-CONCEPTS/chat-vs-transformations.md)
