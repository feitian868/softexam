# 原生 YAML 处理模式

用于 scripts/ 子目录，不依赖 js-yaml、yaml、js-yaml-esm 等任何包。

## 序列化模板（gen-*.mjs）

```js
function yamlEscape(s) {
  // YAML 双引号字符串：反斜杠和双引号转义
  return `"${String(s).replace(/\\/g,'\\\\').replace(/"/g,'\\"').replace(/`n/g,'\\n')}"`
}

// section 内部的 choice question
// 缩进层级：question_id 属性 8 空格，options 元素 10 空格
function toYamlChoice(q) {
  const fields = [
    `question_id: ${yamlEscape(q.question_id)}`,
    `type: ${yamlEscape(q.type)}`,     // 'single' | 'multiple'
    `difficulty: ${q.difficulty}`,     // 1 | 2 | 3
    `source: ${yamlEscape(q.source)}`, // 'chapter' | 'real_exam'
    q.exam_year ? `exam_year: ${yamlEscape(q.exam_year)}` : null,
    `chapter_id: ${yamlEscape(q.chapter_id)}`,
    `section_id: ${yamlEscape(q.section_id)}`,
    `stem: ${yamlEscape(q.stem)}`,
    `options:`,
    ...q.options.map((o) => `  - ${yamlEscape(o)}`),
    `answer: ${yamlEscape(q.answer)}`,
    `explanation: ${yamlEscape(q.explanation)}`,
    q.knowledge_point ? `knowledge_point: ${yamlEscape(q.knowledge_point)}` : null,
  ].filter(Boolean).join('\n')
  // 整个 choice item 放在 sections[].questions: 下 —— 6 空格首项，10 空格续行
  return `      - ${fields.replace(/\n/g, '\n        ')}`
}

// essay question 放在 sections[].essay: 下 —— 同样 6 空格首项
function toYamlEssay(e) {
  const lines = [
    `- essay_id: ${yamlEscape(e.essay_id)}`,
    `  title: ${yamlEscape(e.title)}`,
    `  requirement: ${yamlEscape(e.requirement)}`,
    `  reference:`,
    `    framework: ${yamlEscape(e.reference.framework)}`,
    `    key_points:`,
    ...e.reference.key_points.map((kp) => `      - ${yamlEscape(kp)}`),
  ].join('\n')
  // 全部缩进 6 空格
  return lines.replace(/^/gm, '      ')
}
```

## 反序列化（audit-*.mjs）

```js
// 提取顶层标量字段
function extract(text, key) {
  const re = new RegExp(`^${key}:\\s*"?([^"\n]+)"?`, 'm')
  const m = text.match(re)
  return m ? m[1].trim() : ''
}

// 按 type 切 section block
function extractSection(text, type) {
  const typeRe = new RegExp(`^  - type: ${type}\\s*$`, 'm')
  const m = text.match(typeRe)
  if (!m) return null
  const start = m.index !== undefined ? m.index : -1
  if (start < 0) return null
  const rest = text.slice(start + m[0].length)
  const nextIdx = rest.search(/^  - type: /m)
  return nextIdx >= 0 ? rest.slice(0, nextIdx) : rest
}

// 计数内联题
function countInlineChoice(block) {
  return (block.match(/^\s+- question_id:/gm) || []).length
}

// 计数 essay
function countEssay(block) {
  return (block.match(/^\s+- essay_id:/gm) || []).length
}

// 计数引用题 question_ids
function countRefChoice(block) {
  const qidsStart = block.indexOf('question_ids:')
  if (qidsStart < 0) return 0
  const qidsBlock = block.slice(qidsStart)
  return (qidsBlock.match(/^\s+- "/gm) || []).length
}
```

## 缩进层级对照表

```
 exam_id: "2024-11"                ← 0 空格 顶层字段
 title: "..."
 sections:                          ← 0 空格
   - type: choice                   ← 2 空格 section 项数组
     duration_min: 150              ← 4 空格 section 属性
     questions:                      ← 4 空格
       - question_id: "2024-11-q001" ← 6 空格 choice 数组元素
         type: "single"             ← 8 空格 choice 属性
         stem: "..."                ← 8 空格
         options:                    ← 8 空格
           - "A. ..."               ← 10 空格 options 元素
         answer: "B"                ← 8 空格
         explanation: "..."         ← 8 空格
```

## 类型契约（引擎侧类型定义）

生成脚本必须严格对齐：

```ts
// engine/choiceEngine.ts
type ChoiceType = 'single' | 'multiple'   // ⚠️ 不是 'multi'
type ChoiceSource = 'chapter' | 'real_exam' | 'mock'

interface ChoiceQuestion {
  question_id: string; chapter_id: string; section_id: string
  type: ChoiceType; source: ChoiceSource
  difficulty: 1 | 2 | 3
  stem: string; options: string[]; answer: string; explanation: string
  knowledge_point: string
  exam_year?: string
}

// engine/realExam.ts 额外元数据
interface RealExamMeta {
  year?: number
  session?: string                      // "上半年" | "下半年"
  syllabus_version?: 'v3' | 'v4'
  completeness?: 'full_recall' | 'representative' | 'curated'
  note?: string
}
```
