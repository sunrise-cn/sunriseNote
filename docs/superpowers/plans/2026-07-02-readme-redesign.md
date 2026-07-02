# README 重构实现计划

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 用科技极简风格重写 README.zh.md 和 README.dev.md，删除旧版式与外部追踪元素，保留项目介绍与真实使用说明。

**Architecture：** 直接替换两个 Markdown 文件内容，按 spec 中定义的新结构组织，使用深色徽章、ASCII 架构图、功能网格卡片和命令速查表。

**Tech Stack：** Markdown、Git

---

### Task 1: 重写 README.zh.md

**Files:**
- Modify: `README.zh.md`

- [ ] **Step 1: 清空旧内容**
  使用 WriteFile 覆盖 README.zh.md，移除所有旧 Shield、Trendshift、Star History、YouTube、多语言外部链接。

- [ ] **Step 2: 写入新内容**
  内容包含：
  - Hero 区（Logo 引用、标题、定位语、深色徽章矩阵：Build / License / Python / Next.js / Docker）
  - 价值卡片（隐私 / 多模型 / 自托管）
  - 快速开始（Docker Compose 配置、启动命令、AI 配置步骤）
  - 核心能力网格表格
  - ASCII 三层架构图
  - 精简文档导航
  - 社区 & 许可证

- [ ] **Step 3: 验证文件写入成功**
  运行：`wc -l README.zh.md`
  预期：文件行数 > 100

---

### Task 2: 重写 README.dev.md

**Files:**
- Modify: `README.dev.md`

- [ ] **Step 1: 清空旧内容**
  使用 WriteFile 覆盖 README.dev.md，移除 TODO 占位区、重复社区区块、过时营销措辞。

- [ ] **Step 2: 写入新内容**
  内容包含：
  - 开发快速开始（前置条件、一键启动）
  - 技术栈徽章
  - 本地开发工作流速查表
  - 常用开发任务（添加端点 / LangGraph / 迁移）
  - 精简项目结构
  - 环境变量与测试命令
  - 故障排除速查

- [ ] **Step 3: 验证文件写入成功**
  运行：`wc -l README.dev.md`
  预期：文件行数 > 80

---

### Task 3: 内部链接与格式检查

**Files:**
- Read: `README.zh.md`, `README.dev.md`

- [ ] **Step 1: 检查关键链接是否保留**
  运行：`grep -E "docs/.*\.zh\.md|docs/.*\.md" README.zh.md README.dev.md`
  预期：输出包含有效的 docs/ 链接

- [ ] **Step 2: 检查无残留旧元素**
  运行：`grep -E "trendshift|star-history|youtube|zdoc" README.zh.md README.dev.md || echo "clean"`
  预期：输出 "clean"

---

### Task 4: 提交与推送

**Files:**
- Git repository root

- [ ] **Step 1: 添加变更文件**
  运行：
  ```bash
  git add README.zh.md README.dev.md docs/superpowers/specs/2026-07-02-readme-redesign-design.md docs/superpowers/plans/2026-07-02-readme-redesign.md
  ```

- [ ] **Step 2: 提交**
  运行：
  ```bash
  git commit -m "docs: redesign README.zh.md and README.dev.md with tech-minimal style"
  ```

- [ ] **Step 3: 推送**
  运行：
  ```bash
  git push origin feature/rename-and-postgres
  ```
  预期：推送成功，无冲突
