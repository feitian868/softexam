---
name: exam-bulk-builder
description: 批量生成和审计高项（信息系统项目管理师）题库结构文件 包括章节题目扩充 真题套题生成 以及原生 YAML 正则审计 适用于需要一次性产出多份结构一致的 YAML 数据文件且 scripts 子目录无法继承 node_modules 上下文的场景
---

# Exam Bulk Builder

为高项考试项目批量生成 `data/choice/*.yaml`（章节题库）、`data/exam/real-*.yaml`（真题套题），并配套生成独立的审计验证脚本。

## 触发时机

用户要求以下操作时调用：
- "批量补齐章节题库"、"扫描 X 章题库并自动补题"
- "生成 2020-2026 全部真题套题"、"按年份扩真题专区"
- "给 N 场考试生成套题"、"生成模拟卷"
- 提到 `gen-*.mjs` 或 `audit-*.mjs` 这类生成+验证的两段式流水线
- 明确说明 scripts/ 子目录不继承 node_modules 解析上下文，必须用原生 Node

## 硬约束

1. **scripts/ 子目录不继承 node_modules**。`scripts/*.mjs` 不可以 import js-yaml、commander 等包。所有 YAML 解析和序列化必须用原生正则或字符串拼接实现。
2. **编码安全**。PowerShell 5 处理含中文的 .ps1 脚本时会出现 GBK/UTF-8 混乱（鍦?涓?），优先用 Node `.mjs` 写生成脚本。
3. **不伪造官方原卷**。所有生成的真题套题必须标注 `syllabus_version`（v3/v4）和 `completeness`（representative/curated），禁止写 full_recall 除非用户明确提供逐字原文。
4. **ID 契约**。同一套题内 question_id 必须唯一且可预测（如 `2024-11-q001`），引擎通过 question_id 关联答案、判分、展示 —— 不允许用数组索引当 key。

## 核心流水线

### Step 1 — 分析已有文件

先列出目标目录已有文件、读 1 个样本确认字段和缩进规则：

```powershell
Get-ChildItem data/choice/*.yaml
Get-Content data/choice/ch08.yaml -TotalCount 30
Get-Content data/exam/real-2024-05.yaml -TotalCount 30
```

### Step 2 — 写生成脚本 `scripts/gen-<name>.mjs`

参考 `assets/sample-gen.mjs` 模板。关键点：

**原生 YAML 序列化：**
```js
function yamlEscape(s) {
  return `"${String(s).replace(/\\/g,'\\\\').replace(/"/g,'\\"')}"`
}
// 数组元素 + 属性：用 replace(/^/gm, indent) 批量加缩进前缀
function toYamlChoice(q) {
  const fields = [
    `question_id: ${yamlEscape(q.question_id)}`,
    `type: ${yamlEscape(q.type)}`,   // 必须是 'single' 或 'multiple'，不是 'multi'
    ...
  ].join('\n')
  return `      - ${fields.replace(/\n/g, '\n        ')}`  // 首项 6 空格，后续行 10 空格
}
```

**section 嵌套缩进规则：**
```
exam_id: "2024-11"          ← 0 空格（顶层）
sections:                    ← 0 空格
  - type: choice            ← 2 空格（section 项）
    duration_min: 150       ← 4 空格（section 属性）
    questions:               ← 4 空格
      - question_id: "..."   ← 6 空格（数组首元素）
        stem: "..."          ← 8 空格（元素属性）
        options:             ← 8 空格
          - "A. ..."         ← 10 空格（内层数组元素）
```

**注意 ChoiceType 是 'single' | 'multiple'**（choiceEngine.ts 定义），生成脚本里写 `type: 'single'` 不是 `'multi'`。

### Step 3 — 运行生成脚本

```powershell
node scripts/gen-real-exams.mjs
# 或
node scripts/seed-pool.mjs
```

### Step 4 — 写审计脚本 `scripts/audit-<name>.mjs`

纯原生正则（不依赖 js-yaml）。参考 `assets/sample-audit.mjs` 模板。核心策略：

- 用 `new RegExp(\`^${key}:\\s*"?([^"\\n]+)"?\`, 'm')` 提取顶层字段
- 用 `text.match(/^  - type: choice\\s*$/m)` 定位 section 起始
- 用 `text.slice(start, nextTypeIndex)` 截出 section block
- 用 `(block.match(/^\\s+- question_id:/gm) || []).length` 计数内联题
- 用 `(block.match(/^\\s+- essay_id:/gm) || []).length` 计数论文

### Step 5 — 跑 TypeScript 编译确认引擎兼容

```powershell
npx.cmd tsc -b 2>&1
```

常见 tsc 错误：
- `"multi"` vs `"multiple"` — RawInlineChoice 接口 type 字段写成了 `'single' | 'multi'`，应改为 `'single' | 'multiple'`（ChoiceEngine.ChoiceType 定义）
- `Type 'string' is not assignable to type 'ChoiceSource'` — 加 `as 'real_exam' | 'chapter'` 类型断言
- `difficulty number is not assignable to 1|2|3` — 加 `as 1 | 2 | 3` 断言

### Step 6 — 跑测试

```powershell
npm.cmd run test
```

引擎层对新套题的兼容性由 Vitest 覆盖。新增测试放 `tests/extended.test.ts` 的 realExam 组：
- loadRealExams 返回的元数据完整且合法
- getRealExam 对代表性套题能正常返回（sections 非空）
- gradeRealExam 全选正确答案 → correct = total

### Step 7 — 跑构建

```powershell
npm.cmd run build
```

成功标准：`built in <1000ms`，tsc 0 错误。chunk size warning 不视为失败。

## 兼容模式：内联 vs 引用

realExam 引擎同时支持两种取题方式：

**内联式（推荐）：** 把 choice/case/essay 题直接写在 YAML 的 `sections[].questions:` 或 `sections[].essay:` 下。
- 优点：单文件完整，不依赖 data/choice/ 引用，不会因缺失 ID 白屏
- 引擎：`inlineChoiceToChoiceQuestion()` 把内联结构转为标准 ChoiceQuestion
- 结果：ExamResultPage 拿到的就是完整 ChoiceQuestion，answer/explanation 直接可用

**引用式（旧版 2024-05 风格，不推荐）：** 用 `question_ids:` 数组引用 data/choice/ch*.yaml 中的题。
- 问题：引用 ID 不存在时以前会 throw → 白屏；现在引擎已改为跳过 + 记录 warnings，但仍然脆弱
- 不建议继续使用

**引擎对两种方式的容错**（realExam.ts 的 getRealExam）：
- 引用缺失 → `warnings.push('选择题 ID 不存在：xxx')`，不 throw
- examId 不存在 → throw（引擎要求至少存在一个 exam）
- gradeRealExam 对不存在 examId 返回 0 分安全默认，不抛异常

## 易错清单

| 症状 | 根因 | 修复 |
|---|---|---|
| YAML 加载后 questions 数组空 | 缩进层级错。`questions:` 后的数组元素必须 6 空格，不能 4 或 8 | 用 `replace(/^/gm, '      ')` 批量加前缀 |
| 数组元素选项全挂在首元素下 | `options:` 缩进比 `- question_id:` 少 → 归并到首元素 | options 下的 `- "A..."` 必须 10 空格 |
| `Type '"multi"' is not assignable to 'ChoiceType'` | 生成脚本写了 `'multi'` 但 ChoiceType 是 `'multiple'` | 改 RawInlineChoice.type 字段值 |
| PowerShell 5 跑 .ps1 脚本报中文乱码 | 脚本内有中文字面量被 PS5 当 GBK | 改用 Node .mjs，或在 .ps1 开头加 `[Console]::OutputEncoding = [System.Text.Encoding]::UTF8` |
| scripts/*.mjs import js-yaml resolve 失败 | scripts/ 子目录不继承根目录 node_modules | 原生正则 + yamlEscape 拼接 |
| 题目答案展示错绑 | 用循环索引关联两份列表 | 用 question_id 做 Map key 关联 |

## 相关文件

| 路径 | 作用 |
|---|---|
| `src/engine/realExam.ts` | 真题套题加载 / 判分 / 存储，含内联题转换、容错跳过 |
| `src/engine/choiceEngine.ts` | ChoiceQuestion 类型定义、gradeChoice 判分 |
| `src/pages/RealExamListPage.tsx` | 真题列表页（年份筛选 / 分组 / 徽章） |
| `src/pages/ExamResultPage.tsx` | 结果页（直接用 getRealExam 返回的 ChoiceQuestion） |
| `data/exam/real-*.yaml` | 真题套题（内联式，统一元数据字段） |
| `data/choice/ch*.yaml` | 章节题库（被章节练习引擎引用） |

## references/

- `references/yaml-patterns.md` — 原生 YAML 解析/序列化完整模板
- `references/syllabus-map.md` — 2020-2026 纲要版本映射（v3 / v4 分界点）

## assets/

- `assets/sample-gen.mjs` — 生成脚本模板（复制后按需修改）
- `assets/sample-audit.mjs` — 审计脚本模板
