# 有效搜索 - 找到你需要的内容

搜索是你进入研究的入口。本指南介绍两种搜索模式及何时使用每种。

---

## 快速开始：查找内容

### 简单搜索

```
1. 进入你的笔记本
2. 在搜索框中输入
3. 查看结果（来源和笔记）
4. 点击结果查看来源/笔记
5. 完成！

这对基本搜索有效。
但你可以做得更好...
```

---

## 两种搜索模式解释

Open Notebook 有两种根本不同的搜索方法。

### 搜索类型 1：文本搜索（关键词匹配）

**工作原理：**
- 你搜索词："transformer"
- 系统找到包含 "transformer" 的片段
- 按相关性排序：频率、位置、上下文

**速度：** 非常快（即时）

**何时使用：**
- 你记得确切词语或短语
- 你在查找特定术语
- 你想要精确关键词匹配
- 你需要精确引述

**示例：**
```
搜索："attention mechanism"
结果：
  1. "The attention mechanism allows..."（完美匹配）
  2. "Attention and other mechanisms..."（部分匹配）
  3. "How mechanisms work in attention..."（单独包含词）

都包含 "attention" AND "mechanism"
按它们在一起的接近程度排序
```

**找到什么：**
- 精确短语："transformer model"
- 单个词：transformer OR model（太广）
- 名称："Vaswani et al."
- 数字："1994"、"GPT-4"
- 技术术语："LSTM"、"convolution"

**找不到什么：**
- 相似词：搜索 "attention" 不会找到 "focus"
- 同义词：搜索 "large" 不会找到 "big"
- 概念：搜索 "similarity" 不会找到 "likeness"

---

### 搜索类型 2：向量搜索（语义/概念匹配）

**工作原理：**
- 你的查询转换为嵌入（向量）
- 所有片段转换为嵌入
- 系统找到最相似的嵌入
- 按语义相似度排序

**速度：** 稍慢（1-2 秒）

**何时使用：**
- 你在探索一个概念
- 你不知道确切词语
- 你想要语义相似内容
- 你在发现，而非搜索

**示例：**
```
搜索："What's the mechanism for understanding in models?"
（注意：可能没有片段正好这么说）

结果：
  1. "Mechanistic interpretability allows understanding..."（语义匹配）
  2. "Feature attribution reveals how models work..."（概念相似）
  3. "Attention visualization shows model decisions..."（同一主题）

没有包含你的确切词
但都语义相关
```

**找到什么：**
- 相似概念："understanding" + "interpretation" + "explainability"（都相关）
- 改写："big" 和 "large"（同义）
- 相关想法："safety" 与 "alignment"（相关概念）
- 类比：搜索 "learning" 时关于生物学习的内容

**找不到什么：**
- 精确关键词：如果你搜索罕见词，向量搜索可能错过
- 特定数字："1994" vs "1993" 语义不同
- 技术术语："LSTM" 和 "RNN" 即使相关也是不同的

---

## 决策：文本搜索 vs 向量搜索？

```
问题："我记得确切词语吗？"

→ 是：使用 TEXT SEARCH
   示例："我记得论文说 'attention is all you need'"

→ 否：使用 VECTOR SEARCH
   示例："我在找关于模型如何处理信息的内容"

→ 不确定：先尝试 TEXT SEARCH（更快）
         如果没有结果，尝试 VECTOR SEARCH

文本搜索："我知道我在找什么"
向量搜索："我在探索一个想法"
```

---

## 分步：使用每种搜索

### 文本搜索

```
1. 进入搜索框
2. 输入关键词："transformer"、"attention"、"2017"
3. 按 Enter
4. 结果出现（通常即时）
5. 点击结果查看上下文

结果显示：
  - 哪个来源包含它
  - 出现多少次
  - 相关性分数
  - 周围文本预览
```

### 向量搜索

```
1. 进入搜索框
2. 输入概念："How do models understand language?"
3. 从下拉菜单选择 "Vector Search"
4. 按 Enter
5. 结果出现（1-2 秒）
6. 点击结果查看上下文

结果显示：
  - 语义相关片段
  - 相似度分数（越高 = 越相关）
  - 周围文本预览
  - 混合不同来源
```

---

## Ask 功能（自动搜索）

Ask 不同于简单搜索。它自动搜索、综合并回答。

### Ask 如何工作

```
阶段 1：问题理解
  "Compare the approaches in my papers"
  → 系统："这要求比较"

阶段 2：搜索策略
  → 系统："我应该分别搜索每种方法"

阶段 3：并行搜索
  → 搜索 1："Paper A 中的方法"
  → 搜索 2："Paper B 中的方法"
  （多个搜索同时发生）

阶段 4：分析与综合
  → 每个结果分析："基于 Paper A，方法是..."
  → 每个结果分析："基于 Paper B，方法是..."
  → 最终综合："比较 A 和 B：A 与 B 的不同在于..."

结果：综合答案，而非仅搜索结果
```

### 何时使用 Ask vs 简单搜索

| 任务 | 使用 | 为什么 |
|------|-----|------|
| "找到关于 X 的引述" | **TEXT SEARCH** | 需要确切词语 |
| "Source A 关于 X 说了什么？" | **TEXT SEARCH** | 直接、快速 |
| "找到关于 X 的内容" | **VECTOR SEARCH** | 语义发现 |
| "比较 A 和 B" | **ASK** | 综合综合 |
| "大局是什么？" | **ASK** | 需要完整分析 |
| "这些来源如何相关？" | **ASK** | 跨来源综合 |
| "我记得关于 X 的某些内容" | **TEXT SEARCH** | 回忆记忆 |
| "我在探索 X 主题" | **VECTOR SEARCH** | 发现模式 |

---

## 高级搜索策略

### 策略 1：简单搜索后跟进

```
1. 文本搜索："attention mechanism"
   结果：50 个匹配

2. 太多。改用向量搜索：
   "Why is attention useful?"（概念搜索）
   结果：最相关的论文/笔记

3. 噪音更少，结果更好
```

### 策略 2：Ask 综合，然后搜索细节

```
1. Ask："What are the main approaches to X?"
   结果：关于 A、B、C 的综合答案

2. 用它识别具体来源

3. 在那些特定来源中文本搜索：
   "Why did they choose method X?"
   结果：详细信息
```

### 策略 3：向量搜索发现，文本验证

```
1. 向量搜索："How do transformers generalize?"
   结果：相关概念论文

2. 浏览了解全貌

3. 在有希望的来源中文本搜索：
   "generalization"、"extrapolation"、"transfer"
   结果：需要仔细阅读的具体段落
```

### 策略 4：搜索与 Chat 结合

```
1. 向量搜索："What's new in AI 2026?"
   结果：最新论文

2. 进入 Chat
3. 将这些论文添加到上下文
4. 问详细的追问
5. 获得结果的深度分析
```

---

## 搜索质量问题与修复

### 无结果

| 问题 | 原因 | 解决方案 |
|---------|-------|----------|
| 文本搜索：无结果 | 词未出现 | 改用向量搜索 |
| 向量搜索：无结果 | 概念不在内容中 | 尝试更广泛的搜索词 |
| 两者都空 | 内容不在笔记本中 | 向笔记本添加来源 |
| | 来源未处理 | 等待处理完成 |

### 结果太多

| 问题 | 原因 | 解决方案 |
|---------|-------|----------|
| 1000+ 结果 | 搜索太广 | 更具体 |
| | 所有来源 | 按来源过滤 |
| | 关键词匹配罕见词 | 改用向量搜索 |

### 错误结果

| 问题 | 原因 | 解决方案 |
|---------|-------|----------|
| 结果不相关 | 搜索词有多重含义 | 提供更多上下文 |
| | 用文本搜索找概念 | 尝试向量搜索 |
| 不同含义 | 同形异义词 | 添加上下文（例如 "attention mechanism"） |

### 低质量结果

| 问题 | 原因 | 解决方案 |
|---------|-------|----------|
| 结果不符合意图 | 搜索词模糊 | 更具体（"Who invented X?" vs "X"） |
| | 概念代表性不足 | 添加更多该主题来源 |
| | 向量嵌入未训练该领域 | 用文本搜索作为后备 |

---

## 更好搜索的技巧

### 文本搜索
1. **具体** — "attention mechanism" 而不是 "attention"
2. **使用精确短语** — 加引号："attention is all you need"
3. **包含上下文** — "LSTM vs attention" 而不是 "attention"
4. **使用技术术语** — 这些通常更精确
5. **尝试同义词** — 如果第一次搜索失败，尝试相关词

### 向量搜索
1. **问问题** — "What's the best way to X?" 比 "best way" 好
2. **使用自然语言** — 解释你在找什么
3. **明确意图** — "Compare X and Y" 而不是 "X and Y"
4. **包含上下文** — "In machine learning, how..." vs just "how..."
5. **概念性思考** — 你在探索什么想法？

### 通用技巧
1. **先宽泛，再缩小** — "AI papers" → "transformers" → "attention mechanism"
2. **两种搜索都试** — 每种找到不同东西
3. **复杂问题用 Ask** — 不要只搜索
4. **将好结果保存为笔记** — 创建知识库
5. **必要时按来源过滤** — "仅在 Paper A 中搜索"

---

## 搜索在工作流中的位置

搜索如何与其他功能配合：

```
SOURCES
  ↓
SEARCH（找到重要内容）
  ├─ Text search（精确）
  ├─ Vector search（探索）
  └─ Ask（综合）
  ↓
CHAT（用追问探索）
  ↓
TRANSFORMATIONS（批量提取）
  ↓
NOTES（保存洞察）
```

### 工作流示例

```
1. 向笔记本添加 10 篇论文

2. 搜索："What's the state of the art?"
   （向量搜索探索全貌）

3. Ask："Compare these 3 approaches"
   （综合综合）

4. Chat：对胜出者深入提问
   （追问探索）

5. 将最佳洞察保存为笔记
   （知识捕获）

6. 转换剩余论文
   （稍后批量提取）

7. 从笔记 + 来源创建播客
   （分享发现）
```

---

## 下一步

- [有效聊天](chat-effectively.zh.md)
- [转换](transformations.zh.md)
- [使用笔记](working-with-notes.zh.md)
