# 有效聊天 - 与你的研究对话

Chat 是你进行探索性问题和来回对话的主要工具。本指南介绍如何有效使用它。

---

## 快速开始：你的第一次聊天

```
1. 进入你的笔记本
2. 点击 "Chat"
3. 选择要包含的来源（上下文）
4. 输入你的问题
5. 点击 "Send"
6. 阅读回答
7. 提出追问（上下文保持不变）
8. 重复直到满意
```

就是这样！但做好它需要理解上下文如何工作。

---

## 上下文管理：好聊天的关键

上下文控制 **AI 被允许看到什么**。这是你最重要的控制。

### 三个级别解释

**完整内容（FULL CONTENT）**
- AI 看到：完整来源文本
- 成本：每 1K tokens 来源需 100 tokens
- 最适合：详细分析、精确引用
- 示例："仔细分析这篇研究论文"

```
你设置：Paper A → Full Content
AI 看到：Paper A 的每个词
AI 可以：引用特定句子，注意细微差别
结果：精确、详细的答案（成本较高）
```

**仅摘要（SUMMARY ONLY）**
- AI 看到：AI 生成的 200 词摘要（非完整文本）
- 成本：~完整内容成本的 10-20%
- 最适合：背景材料、参考上下文
- 示例："用作背景，聚焦主要论文"

```
你设置：Paper B → Summary Only
AI 看到：浓缩摘要、关键点
AI 可以：引用主要思想但非细节
结果：更快、更便宜的答案（失去精确性）
```

**不在上下文中（NOT IN CONTEXT）**
- AI 看到：无
- 成本：0 tokens
- 最适合：机密、不相关、归档内容
- 示例："保留在笔记本中但现在不用"

```
你设置：Paper C → Not in Context
AI 看到：无（完全排除）
AI 可以：永远不会引用它
结果：无成本，该来源无隐私风险
```

### 设置上下文（分步）

```
1. 点击 "Select Sources"
   （显示笔记本中所有来源列表）

2. 对每个来源：
   □ 复选框：包含或排除

   级别下拉：
   ├─ Full Content
   ├─ Summary Only
   └─ Excluded

3. 检查你的选择
   示例：
   ✓ Paper A (Full Content) - "Main focus"
   ✓ Paper B (Summary Only) - "Background"
   ✓ Paper C (Excluded) - "Keep private"
   □ Paper D (Not included) - "Not relevant"

4. 点击 "Save Context"

5. 现在聊天使用这些设置
```

### 上下文策略

**策略 1：极简主义**
- 主要来源：Full Content
- 其他所有：Excluded
- 结果：聚焦、便宜、精确

```
用于：
  - 深入分析一个来源
  - 预算意识
  - 想要聚焦答案
```

**策略 2：全面**
- 所有来源：Full Content
- 结果：考虑所有上下文，昂贵

```
用于：
  - 综合分析
  - 无限预算
  - 想让 AI 看到一切
```

**策略 3：分层**
- 主要来源：Full Content
- 次要来源：Summary Only
- 背景/参考：Excluded
- 结果：成本/质量平衡

```
用于：
  - 重要和参考材料混合
  - 想要彻底但不想太贵
  - 最常见策略
```

**策略 4：隐私优先**
- 敏感文档：Excluded
- 公开研究：Full Content
- 结果：从不发送机密数据

```
用于：
  - 公司机密材料
  - 个人敏感数据
  - 遵守数据保护
```

---

## 提出有效问题

### 好问题 vs 差问题

**差问题**
```
"What do you think?"

问题：
- 太模糊（关于什么？）
- 没有上下文（我在分析什么？）
- 无法验证答案（引用什么？）

结果：泛泛、肤浅的答案
```

**好问题**
```
"Based on the paper's methodology section,
what are the three main limitations the authors acknowledge?
Please cite which pages mention each one."

优点：
- 明确你想要什么
- 范围清晰（方法论部分）
- 要求引用
- 需要深度阅读

结果：精确、可验证、有用的答案
```

### 有效的问题模式

**事实性问题**
```
"论文关于 X 说了什么？"
"作者是谁？"
"这什么时候发表的？"

结果：简单、事实性答案带引用
```

**分析问题**
```
"这种方法与传统方法有何不同？"
"这个论点的主要假设是什么？"
"你认为作者为什么选择这种方法论？"

结果：更深入的思考、比较、批判
```

**综合问题**
```
"这两个来源如何不同地处理这个问题？"
"这三篇论文的共同主题是什么？"
"如果我们结合这些方法，会得到什么？"

结果：跨来源洞察、联系
```

**行动导向问题**
```
"这项研究的实际影响是什么？"
"我们如何将这些发现应用到我们情况？"
"下一步逻辑研究方向是什么？"

结果：实用、面向未来的答案
```

### SPECIFIC 公式

好问题具备：

1. **SCOPE** - 你在分析什么？
   "在这篇研究论文中..."
   "看这三篇文章..."
   "基于你的经验..."

2. **SPECIFICITY** - 你到底想要什么？
   "...方法论..."
   "...主要发现..."
   "...推荐的下一步..."

3. **CONSTRAINT** - 有什么限制？
   "...用 3 个要点..."
   "...引用页码..."
   "...比较这两种方法..."

4. **VERIFICATION** - 如何检查？
   "...用具体引述..."
   "...引用你的来源..."
   "...链接到相关部分..."

**示例：**
```
差："What about transformers?"
好："In this research paper on machine learning,
      explain the transformer architecture in 2-3 sentences,
      then cite which page describes the attention mechanism."
```

---

## 追问（Chat 的真正威力）

Chat 的优势是对话。你问，得到答案，再问更多。

### 基于回答构建

```
第一个问题：
"What's the main finding?"

AI："The study shows X [citation]"

追问：
"How does that compare to Y research?"

AI："The key difference is Z [citation]"

下一个问题：
"Why do you think that difference matters?"

AI："Because it affects A, B, C [explained]"
```

### 迭代理解

```
第 1 轮：获取概览
"What's this source about?"

第 2 轮：获取细节
"What's the most important part?"

第 3 轮：比较
"How does it relate to my notes on X?"

第 4 轮：应用
"What should I do with this information?"
```

### 调整上下文

```
第 3 个问题后，你意识到：
"I need more context from another source"

1. 点击 "Adjust Context"
2. 添加新来源或更改上下文级别
3. 你的对话历史保留
4. 用新上下文继续提问
```

---

## 引用和验证

引用是你验证 AI 答案是否准确的方式。

### 理解引用

```
带引用的 AI 回答：
"论文报告了 95% 的准确率 [see page 12]"

这意味着：
✓ "95% 准确率" 这个声明来自第 12 页
✓ 你可以阅读第 12 页验证
✓ 如果第 12 页没这么说，AI 就是幻觉
```

### 请求更好的引用

```
如果回答没有引用：

问："Please cite the page number for that claim"
或："Show me where you found that information"

AI 会：
- 找到引用
- 提供页码
- 显示来源
```

### 验证工作流

```
1. 从 Chat 获得答案
2. 检查引用（哪个来源？哪一页？）
3. 点击引用链接（如果可用）
4. 查看来源中的实际文本
5. 它真的像 AI 说的那样吗？

如果是：很好，你可以使用这个答案
如果否：AI 幻觉了，要求更正
```

---

## 常见聊天模式

### 模式 1：深入一个来源

```
1. 设置上下文：一个来源（Full Content）
2. 问题 1：概览
3. 问题 2：主要论点
4. 问题 3：论点证据
5. 问题 4：局限
6. 问题 5：下一步

结果：完整理解一个来源
```

### 模式 2：比较分析

```
1. 设置上下文：2-3 个来源（全部 Full Content）
2. 问题 1：每个来源关于 X 说了什么？
3. 问题 2：它们在哪些方面一致？
4. 问题 3：它们在哪些方面不一致？
5. 问题 4：哪种方法更强？

结果：理解差异和权衡
```

### 模式 3：研究探索

```
1. 设置上下文：多个来源（Full/Summary 混合）
2. 问题 1：主要观点是什么？
3. 问题 2：这些观点缺少什么？
4. 问题 3：这提出了什么问题？
5. 问题 4：我下一步应该研究什么？

结果：理解全景和差距
```

### 模式 4：问题解决

```
1. 设置上下文：相关来源（Full Content）
2. 问题 1：问题是什么？
3. 问题 2：存在哪些方法？
4. 问题 3：每种方法的优缺点？
5. 问题 4：哪种最适合 [我的情况]？

结果：基于研究的决策
```

---

## 成本优化

Chat 每次响应都使用 tokens。以下是高效使用方法：

### 减少 Token 使用

**最小化上下文**
```
选项 A：所有来源，Full Content
  每次响应成本：5,000 tokens

选项 B：仅相关来源，Summary Only
  每次响应成本：1,000 tokens

节省：80% 更便宜，相同对话
```

**更短的问题**
```
冗长："Could you please analyze the methodology
         section of this paper and explain in detail
         what the authors did?"

简洁："Summarize the methodology in 2-3 points."

节省：每次响应 20-30%
```

**使用更便宜的模型**
```
GPT-4o: $0.15 per 1M input tokens
GPT-4o-mini: $0.03 per 1M input tokens
Claude Sonnet: $0.90 per 1M input tokens

聊天：Mini/Haiku 模型通常足够
深度分析：Sonnet/Opus 值得成本
```

---

## 下一步

- [有效搜索](search.zh.md)
- [使用笔记](working-with-notes.zh.md)
- [核心概念：Chat vs 转换](../2-CORE-CONCEPTS/chat-vs-transformations.md)
