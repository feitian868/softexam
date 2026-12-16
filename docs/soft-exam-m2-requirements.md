# 增量需求提示词：章节练习 / 真题考试 / 模拟考试三大专区

## 0. 上下文（必读，不要重复实现）

M1 已完成并验收通过。已存在且可复用的基础：
- 技术栈：React 18 + Vite + TypeScript + Tailwind + Zustand + ts-fsrs + react-router-dom v6（HashRouter）
- 已实现：`src/storage/localStore.ts`（localStorage 统一封装）、`src/dataLoader.ts`（YAML 加载器）、`src/matcher/caseMatcher.ts`、`src/pages/CasePracticePage.tsx`、`tests/caseMatcher.test.ts`
- 已有种子：`data/case/` 下 5 道找茬题
- M1 测试全部通过，不要改动已有文件的行为

本次任务：在现有项目上**增量新增**三大练习专区和每日学习动线扩展。**禁止重写或破坏 M1 已有文件与测试**。如确需改动已有文件（如 TodayPage 扩展、路由新增），只做追加，不做重构。

---

## 1. 本次新增功能总览

1. **章节练习专区**：按教材 24 章组织，每章包含「基础练习 → 章节真题 → 章节综合题」三段式学习
2. **真题考试专区**：近 5 年完整套题，格式对齐真实机考结构（综合知识 75 题 + 案例分析 3 题 + 论文 2 选 1），交卷评分
3. **模拟考试专区**：系统按章节权重和真题样式组卷，交卷评分
4. **每日学习动线**：TodayPage 新增每日章节练习 + 每日章节真题入口
5. **答案与解析**：每套试题交卷后展示逐题答案与解析

---

## 2. 数据模型（新增文件，不要修改已有 YAML 结构）

### 2.1 `data/chapters.json`（教材章节树，第 4 版 24 章）

```json
{
  "chapters": [
    {
      "id": "ch01",
      "title": "信息化发展",
      "type": "tech",
      "weight": 3,
      "sections": [
        { "id": "ch01-s1", "title": "信息与信息化", "keyPoints": ["信息的特征", "信息化内涵"] }
      ]
    }
  ]
}
```

字段约束：
- `type` 枚举：`tech`（第 1-5、21-24 章）/ `mgmt`（第 8-17 章）/ `other`（第 6-7、18-20 章）
- `weight`：1-10 整数，用于模拟题分配题量；管理章节权重高（8-17 章为 8-10）
- 管理章节（8-17）的 `sections` 粒度到"过程"一级（如"规划范围管理"），技术章节到"节"一级

### 2.2 选择题题库 `data/choice/{chapter_id}.yaml`

```yaml
- question_id: "ch08-001"
  chapter_id: "ch08"
  section_id: "ch08-s2"
  type: "single"              # single | multiple
  source: "chapter"           # chapter | real_exam | mock
  difficulty: 1               # 1=基础 2=中等 3=综合
  stem: "题干文本"
  options:
    - "A. 选项A"
    - "B. 选项B"
    - "C. 选项C"
    - "D. 选项D"
  answer: "B"                 # 多选如 "ABD"
  explanation: "解析文本"
  knowledge_point: "项目章程"
  exam_year: "2024-05"        # source=real_exam 时必填
```

### 2.3 真题套题 `data/exam/real-{exam_id}.yaml`

```yaml
exam_id: "2024-05"
title: "2024年上半年 信息系统项目管理师"
note: "格式对齐真实机考结构；题目 ID 引用题库"
sections:
  - type: "choice"
    duration_min: 150
    question_ids: ["ch01-001", "ch01-002", "..."]   # 真实 75 题；示例可精简
  - type: "case"
    duration_min: 90
    question_ids: ["2024-05-case1-q1", "2024-05-case2-q1", "2024-05-case3-q1"]
  - type: "essay"
    duration_min: 120
    question_ids: ["2024-05-essay1", "2024-05-essay2"]
```

**重要**：AI 无法凭空生成 5 年真实真题。本次只交付 **1 套完整结构示例**（如 2024-05），题目量可精简（10 选择题 + 1 案例 + 1 论文），其余套题由用户按 `data/exam/CONTRIBUTING.md` 逐步填充。提示词中需注明这一约束。

### 2.4 模拟题生成配置 `data/mock/config.yaml`

```yaml
choice_count: 75
case_count: 3
essay_count: 2
# 案例题模板池，按知识领域
case_templates:
  - template_id: "scope_001"
    chapter_id: "ch09"
    stem_template: "..."
    answer_template: "..."
# 论文题目池
essay_topics:
  - topic_id: "essay_scope"
    chapter_id: "ch09"
    title: "论信息系统项目范围管理"
    requirement_template: "..."
```

### 2.5 章节学习进度 `localStorage` key: `chapter_progress`

```ts
type ChapterProgress = {
  chapterId: string;
  basicDoneIds: string[];         // 基础练习已答题 ID
  realDoneIds: string[];          // 章节真题已答题 ID
  comprehensiveDone: boolean;     // 章节综合题是否完成
  lastPracticedAt: string;        // ISO
};
```

### 2.6 考试作答记录 `localStorage` key: `exam_records`

```ts
type ExamRecord = {
  examId: string;
  mode: 'real' | 'mock';
  startedAt: string;
  submittedAt: string;
  answers: Record<string, string>;   // question_id -> 用户答案
  score: {
    choice: { correct: number; total: number };
    case: { totalScore: number };
    essay: { submitted: boolean };
  };
};
```

---

## 3. 模块规格

### 3.1 `src/engine/choiceEngine.ts`

```ts
function gradeChoice(questionId: string, userAnswer: string): {
  correct: boolean;
  expected: string;
  explanation: string;
};
```
判分规则：单选精确比对，多选按字母集合比对（顺序无关），全对才判对。

### 3.2 `src/engine/chapterPractice.ts`

```ts
function getDailyChapterPractice(chapterId: string): {
  basic: ChoiceQuestion[];      // difficulty 1-2，最多 5 题
  real: ChoiceQuestion[];       // source=real_exam，最多 3 题
};
function getChapterComprehensive(chapterId: string): ChoiceQuestion[];   // difficulty=3，最多 5 题
function getChapterStage(chapterId: string): 'locked' | 'basic' | 'real' | 'comprehensive' | 'done';
```

阶段解锁规则：
- `basic` 初始解锁
- `real` 在 basic 完成（已答 ≥ 5 题）后解锁
- `comprehensive` 在 basic + real 完成（已答 ≥ 8 题且最后 3 题全对）后解锁
- `done` 在 comprehensive 完成后

### 3.3 `src/engine/realExam.ts`

```ts
function loadRealExams(): RealExamMeta[];            // 扫描 data/exam/real-*.yaml
function getRealExam(examId: string): RealExam;
function gradeRealExam(examId: string, answers: Record<string, string>): ExamRecord['score'];
```
判分规则：
- 选择：逐题 `gradeChoice`，统计正确数
- 案例：复用 M1 `caseMatcher`（若该案例为找茬题）或标记为"人工阅卷"（论文类）
- 论文：只检查是否提交 + 字数，不自动判分

### 3.4 `src/engine/mockExam.ts`

```ts
function generateMockExam(seed: number): MockExam;
```
生成规则：
1. **选择题 75 道**：按 `chapters.json` 的 `weight` 分配题量。每章最少 1 题，权重最高的 10 章按比例分剩余题量。从每章 `data/choice/` 中 `source=chapter` 或 `source=mock` 的题目随机抽取。
2. **案例题 3 道**：从 `data/mock/config.yaml` 的 `case_templates` 随机取 3 个不同知识领域
3. **论文题 2 道**：从 `essay_topics` 随机取 2 个不同章
4. **seed**：允许传入固定种子（测试可复现）

### 3.5 每日学习动线扩展（TodayPage 新增区块）

TodayPage 保留 M1 的区块一（到期复习队列）和区块三（论文进度），**新增区块二**替代原"当日建议新学"：

**区块二：今日章节学习**
- 若当前阶段 = 基础/强化：显示"今日章节练习：第 X 章 · 5 题"+ 开始按钮
- 若章节 basic 已完成：追加"今日章节真题：第 X 章 · 3 题"+ 开始按钮
- 若章节 comprehensive 已解锁：追加"章节综合题：第 X 章 · 5 题"+ 开始按钮
- 章节选择策略：按教材章节顺序找第一个 `stage !== 'done'` 的章；若全部 done 则推"任选章节复习"

---

## 4. 页面规格（新增路由）

| 路由 | 页面 | 说明 |
|---|---|---|
| `/chapters` | ChapterListPage | 24 章列表 + 每章进度条 |
| `/chapters/:id` | ChapterDetailPage | 该章三阶段入口 + 知识点列表 |
| `/chapters/:id/practice/:stage` | ChapterPracticePage | 章节练习答题页（basic/real/comprehensive） |
| `/exam/real` | RealExamListPage | 近 5 年真题列表 |
| `/exam/real/:examId` | RealExamPage | 真题作答页（分节展示，含计时器） |
| `/exam/mock` | MockExamHomePage | 模拟考试入口 + 生成按钮 |
| `/exam/mock/:mockId` | MockExamPage | 模拟考试作答页 |
| `/exam/result/:examId` | ExamResultPage | 交卷评分 + 逐题答案与解析 |

页面通用要求：
- **答题页**：单题模式（一题一屏），顶部显示进度 `3/75`，底部"上一题/下一题/交卷"
- **交卷确认**：弹窗显示"已答 X/Y，确认交卷？"
- **结果页**：分类统计（选择正确率 / 案例得分 / 论文提交状态）+ 逐题答案卡片（题干 + 你的答案 + 正确答案 + 解析）
- **答案展示**：每一题下方固定展示参考答案与解析，不做"隐藏/显示"折叠（用户需求明确"每套试题下都要有参考答案"）

---

## 5. 验收用例（全部通过才算本次交付完成）

| 编号 | 用例 | 期望结果 |
|---|---|---|
| U1 | 打开 `/chapters`，第 8 章显示"基础练习进行中" | 阶段判定正确 |
| U2 | 完成第 8 章基础练习 5 题，答对 3 题错 2 题 | 2 道错题进入 FSRS 队列；`chapter_progress.basicDoneIds` 追加 5 个 ID |
| U3 | 第 8 章基础完成后，`/chapters/ch08` 显示"章节真题"入口解锁 | `getChapterStage('ch08') === 'real'` |
| U4 | 完成第 8 章真题 3 题全对，再完成综合题 5 题 | `getChapterStage('ch08') === 'done'` |
| U5 | TodayPage 区块二显示"今日章节练习" | 按章节顺序取第一个未 done 的章 |
| U6 | 打开 `/exam/real`，能看到 2024-05 套题 | 加载 `data/exam/real-2024-05.yaml` 成功 |
| U7 | 进入 2024-05 真题页，能看到 10 选择 + 1 案例 + 1 论文（示例精简版） | 结构对齐真实机考 |
| U8 | 作答后交卷，`/exam/result/2024-05` 显示正确率 + 逐题答案与解析 | 每题都能看到参考答案 |
| U9 | 在 `/exam/mock` 点"生成模拟考试" | 生成 75 选择题 + 3 案例 + 2 论文，章节权重分布符合 `chapters.json` |
| U10 | 完成模拟考试交卷 | 结果页显示答案与解析 |
| U11 | 运行 `npm run test` | M1 全部测试 + 新增测试全部通过 |
| U12 | 运行 `npm run build` | 构建成功，无 TypeScript 错误 |

---

## 6. 种子数据要求（最小可运行量）

AI 需创建以下种子数据，**不要求完整，但结构必须正确、能被加载**：

1. `data/chapters.json`：24 章完整结构（标题、type、weight、sections 至少 2 个/章）
2. `data/choice/`：每章至少 3 道选择题（共 72 题起），其中：
   - 第 8-17 章（管理章节）每章至少 1 道 `source=real_exam`
   - 第 8 章额外提供 2 道 `difficulty=3` 的综合题
3. `data/exam/real-2024-05.yaml`：1 套完整结构示例，**题目精简为 10 选择题 + 1 案例 + 1 论文**
4. `data/mock/config.yaml`：≥ 5 个 case 模板 + ≥ 5 个 essay 题目
5. `data/exam/CONTRIBUTING.md`：说明用户如何按格式补充更多真题
6. `data/choice/CONTRIBUTING.md`：说明题库标注规范

**不要尝试生成 5 年完整 75 题真题**——题库数据量超出 AI 单次生成能力，会牺牲质量。只做结构 + 示例 + 填充指引。

---

## 7. 开发约束（硬性）

1. **不破坏 M1**：`caseMatcher.ts`、`CasePracticePage.tsx`、`localStore.ts`、已有 5 道种子题和测试全部保留，行为不变
2. **路由追加**：在 `App.tsx` 中新增路由，不改已有路由
3. **存储统一**：所有新增 localStorage 读写走 `localStore.ts` 封装，不直接调 `localStorage`
4. **YAML 加载统一**：新增 YAML 通过 `dataLoader.ts` 扩展，不另起加载器
5. **FSRS 复用**：选择题错题、案例错题统一走 `src/srs/scheduler.ts`
6. **不做**：不做用户登录、不做云端同步、不做付费、不做社区、不做完整 5 年真题填充
7. **测试**：每个新增纯函数模块（choiceEngine、chapterPractice、realExam、mockExam）至少 2 条 Vitest 测试

---

## 8. 分里程碑投喂建议（重要）

**不要一次投喂全部需求**。按以下 4 轮投喂，每轮验收通过再进下一轮：

### 第 1 轮 → M2a：章节基础层
投喂内容：本文档第 0 节 + 第 2.1、2.2、2.5 节 + 第 3.1、3.2 节（basic 部分）+ 第 4 节 `/chapters`、`/chapters/:id`、`/chapters/:id/practice/basic` + 验收用例 U1、U2 + 第 6 节种子要求第 1、2 条
验收：能选章节 → 做 5 道基础题 → 错题进 FSRS → 章节进度更新

### 第 2 轮 → M2b：章节真题与综合题
投喂内容：第 3.2 节（real 与 comprehensive 部分）+ 第 3.5 节（TodayPage 扩展）+ 验收用例 U3、U4、U5
验收：完成基础后解锁真题，全部完成后解锁综合题，TodayPage 区块二正确显示

### 第 3 轮 → M3a：真题考试专区
投喂内容：第 2.3、2.6 节 + 第 3.3 节 + 第 4 节 `/exam/real`、`/exam/real/:examId`、`/exam/result/:examId` + 验收用例 U6、U7、U8 + 第 6 节种子要求第 3、5 条
验收：能打开 2024-05 真题，交卷后逐题展示答案与解析

### 第 4 轮 → M3b：模拟考试专区
投喂内容：第 2.4 节 + 第 3.4 节 + 第 4 节 `/exam/mock`、`/exam/mock/:mockId` + 验收用例 U9、U10 + 第 6 节种子要求第 4 条
验收：生成 75+3+2 结构模拟卷，交卷展示答案

每轮投喂时**只贴该轮对应章节**，附上"请只实现本里程碑内容，不触碰后续里程碑"。全部 4 轮完成后运行 U11、U12 做整体验收。

---

## 9. 给 AI 工具的首次投喂 prompt（可直接复制，对应 M2a）

> 项目已完成 M1（caseMatcher + CasePracticePage + 5 道找茬题 + localStorage 封装 + YAML 加载器 + Vitest 测试全部通过），技术栈 React 18 + Vite + TS + Tailwind + Zustand + ts-fsrs + react-router-dom v6（HashRouter）。
>
> 请在此基础上增量实现里程碑 M2a，不要破坏 M1 已有文件与测试。具体需求：
> 1. 创建 `data/chapters.json`（第 4 版教材 24 章完整结构，字段见需求第 2.1 节）
> 2. 创建 `data/choice/` 下每章至少 3 道选择题（共 72 题起，字段见第 2.2 节），第 8 章额外 2 道 difficulty=3 综合题
> 3. 实现 `src/engine/choiceEngine.ts`（第 3.1 节）和 `src/engine/chapterPractice.ts`（第 3.2 节的 basic 部分）
> 4. 扩展 `localStore.ts` 支持 `chapter_progress`（第 2.5 节）
> 5. 新增路由与页面：`/chapters`（章节列表+进度）、`/chapters/:id`（章节详情+阶段入口）、`/chapters/:id/practice/basic`（基础练习答题页，单题模式，含进度条、上一题/下一题、交卷确认、结果页）
> 6. 编写 Vitest 测试覆盖 choiceEngine 判分与 chapterPractice 阶段判定，并通过验收用例 U1、U2
> 7. 运行 `npm run test` 和 `npm run build` 全部通过
>
> 不要实现 M2b 及之后的真实章节真题、综合题、TodayPage 扩展、真题专区、模拟专区。完成后列出创建/修改的文件、测试运行结果、验收用例通过情况。
