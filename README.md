# 软考高项备考系统

纯前端（React + TypeScript + Vite + Tailwind）信息系统项目管理师备考平台，数据存储于浏览器 localStorage，无后端依赖。

## 项目状态

**当前基线（2026-12-16）**：

| 指标 | 数值 |
|---|---|
| 测试 | **57/57 通过**（vitest run 全绿） |
| TypeScript | **0 错误**（`tsc -b`） |
| Vite build | 650 kB JS / 32 kB CSS（gzip 164 kB / 6.6 kB），built in 632ms |
| 路由数 | **16 条**（见下方路由全景） |
| 数据源 | 章节 24 套 · 真题 14 套 · 案例 5 道 · 模拟 essay 5 个 topic |

### 已完成里程碑

| 轮次 | 内容 |
|---|---|
| **M1** | 案例找茬引擎（`caseMatcher`：stem_anchors + points + 术语匹配 + 错误类型分类） |
| **M2a / M2b** | 章节练习引擎（basic → real → comprehensive 三阶段）+ 进度存储 |
| **M3a** | 真题考试（realExam：load + 判分 + 存储 + 结果页逐题解析） |
| **M3b** | 模拟考试（mockExam：从 chapter 随机组卷） |
| **M4** | 复习页（reviewLoader + FSRS 到期题队列） |
| **M5** | 论文引擎（essayEngine：字数 / 结构 / 要点 / 评分）+ 项目卡片 |
| **M6** | 章节练习死锁修复（动态阈值 getStageTargets + 兜底抽题 + 旧进度兼容） |
| **第 9 轮** | 论文 home + draft 存储 / 继续 / 删除 |
| **第 10 轮** | 三阶段动态解锁、UI 动态化、旧进度自动解锁 |
| **第 11 轮** | 真题扩容至 2020–2026 共 14 套，内联题结构，年份筛选 + 分组 |

### 路由全景

| 路由 | 页面 | 里程碑 |
|---|---|---|
| `/` | 今日页（TodayPage） | M2b |
| `/chapters` | 章节列表 | M2a |
| `/chapters/:id` | 章节详情（三阶段卡片） | M2a |
| `/chapters/:id/practice/:stage` | 章节练习 | M2a |
| `/case` · `/case/:questionId` | 案例找茬 | M1 |
| `/exam/real` | 真题列表（年份筛选 + 分组） | M3a · 第 11 轮 |
| `/exam/real/:examId` | 真题作答 | M3a |
| `/exam/mock` | 模拟考试 home | M3b |
| `/exam/mock/:mockId` | 模拟作答 | M3b |
| `/exam/result/:examId` | 结果页（real/mock 共用，按 `mock-` 前缀分支） | M3a · M3b |
| `/review` | 复习页（FSRS 到期题） | M4 |
| `/essay` | 论文 home | M5 |
| `/essay/card` | 项目卡片（必填红线校验） | M5 |
| `/essay/write/:mockExamId/:essayId` | 论文编辑器（mock 卷 / 本地草稿双模式） | M5 |

### 数据规模

| 数据源 | 文件 | 数量 | 备注 |
|---|---|---|---|
| 章节题库 | `data/choice/ch01.yaml ~ ch24.yaml` | **24 章 · 104 题** | 多数章节 3 题（兜底走通），ch08/ch09/ch10 已扩种 |
| 真题套题 | `data/exam/real-2020-05.yaml ~ real-2026-11.yaml` | **14 套 · 168 题**（每套 10 选 + 1 案 + 1 论） | 2020–2023 为 v3 纲要，2024–2026 为 v4 纲要 |
| 案例题 | `data/case/*.yaml` | **5 道** | 含 stem + anchors + points |
| 论文参考 | 真题套题内 essay 字段 | **14 篇** | 含 framework + key_points |
| 模拟配置 | 硬编码 5 个 essay topic | 5 | essayEngine 的写作参考 |

### 测试基线

3 个测试文件，57 条用例（vitest run 全绿）：

```
✓ tests/caseMatcher.test.ts     (9 tests)       M1
✓ tests/engine.test.ts          (32 tests)      M2a/M2b/M3a/M3b + 本轮 realExam
✓ tests/extended.test.ts       (16 tests)      M4/M5 + 章节死锁 + 第 11 轮多套真题

Test Files  3 passed (3)
     Tests  57 passed (57)
```

### 已知边界

1. **真题为代表性训练卷**：每套仅 10 选择 + 1 案例 + 1 论文（真实机考为 75 选择 + 3 案例 + 1 论文），用于流程验证与分年训练；标注为 `representative`（第 11 轮）或 `curated`（2026 待补齐），**非官方原卷逐字还原**
2. **部分章节题库待补**：ch11–ch17 管理章的 real_exam 题（第 10 轮体检 realPool=0）和 ch18–ch24 的 compPool=0 缺口，引擎兜底逻辑保证可走通但非真实练习
3. **案例种子少**：`data/case/` 仅 5 道，后续需扩到 15–20 道覆盖更多管理领域
4. **无后端**：所有进度存储于浏览器 localStorage，换浏览器/清除缓存即丢失；无登录 / 云端同步 / 错题本汇总
5. **论文引擎为启发式评分**：字数 + 结构 + 要点匹配，不含 GPT 调用；项目卡片红线为规则校验，非 AI 生成

### Workspace Skill

`exam-bulk-builder` — 批量生成 YAML 结构化数据（gen-*.mjs + audit-*.mjs 配对），位于 `.trae/skills/exam-bulk-builder/`。适用于章节题库补题、真题扩容、案例题扩容、模拟卷批量生成等场景。

### 后续可选扩展

- 按 `exam-bulk-builder` skill 模式：把章节题库 ch01–ch07 / ch11–ch17 从 3 题扩到 5+ / 3+ / 5+；把真题每套从 10 题扩到 75 题；把 `data/case/` 从 5 道扩到 15–20 道
- 部署：`npm run build` + GitHub Pages / Vercel 静态托管
- 后端：Node.js / Go + Postgres，支持云端同步、错题本、在线模拟考试计时
- 论文 AI 评分：接入 LLM API，做真正的要点覆盖评分与风格建议

## 开发命令

```bash
npm run dev      # http://localhost:5173
npm run test     # vitest run
npm run build    # tsc -b && vite build
```
