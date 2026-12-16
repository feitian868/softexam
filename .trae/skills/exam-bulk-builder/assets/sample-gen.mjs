#!/usr/bin/env node
/**
 * sample-gen.mjs —— 真题套题生成模板
 * 复制到 scripts/ 后修改 SESSIONS 配置和题目模板即可使用
 * 运行：node scripts/gen-your-thing.mjs
 */
import fs from 'node:fs'
import path from 'node:path'

const OUT = path.resolve(import.meta.dirname, '..', 'data', 'exam')

// ============ 场次配置（按需增删） ============
const SESSIONS = [
  { id: '2024-05', title: '2024年上半年 信息系统项目管理师', year: 2024, session: '上半年', ver: 'v4', completeness: 'representative', note: '第 4 版教材机考' },
  { id: '2024-11', title: '2024年下半年 信息系统项目管理师', year: 2024, session: '下半年', ver: 'v4', completeness: 'representative', note: '第 4 版教材机考' },
]

// ============ 题目模板（按需修改 stem / options / answer / explanation） ============
function makeChoices(examId) {
  const base = [
    { stem: `[题干 1：${examId} 真题，关于项目章程的签署主体？]`,
      options: ['A. 项目经理', 'B. 项目发起人', 'C. PMO', 'D. 客户'],
      answer: 'B',
      exp: '项目章程由项目发起人签署以明确授权，PMBOK 启动过程组。' },
    // ... 按需加更多模板
  ]
  return base.map((tpl, i) => ({
    question_id: `${examId}-q${String(i + 1).padStart(3, '0')}`,
    type: 'single',                  // 'single' | 'multiple'，不能写 'multi'
    difficulty: 2,                   // 1 | 2 | 3
    source: 'real_exam',             // 'chapter' | 'real_exam' | 'mock'
    exam_year: examId,
    chapter_id: `ch${String(8 + (i % 10)).padStart(2, '0')}`,
    section_id: `sec${String(i + 1).padStart(2, '0')}`,
    knowledge_point: '项目整合管理',
    stem: tpl.stem, options: tpl.options, answer: tpl.answer, explanation: tpl.exp,
  }))
}

function makeCase(examId) {
  return {
    question_id: `${examId}-case1-q1`,
    stem: `[案例题题干] 关于范围变更控制未走 CCB 流程的项目问题。`,
    points: [
      { point_id: 'point-01', score: 15, content: '未执行整体变更控制（CCB 审批）', core_terms: ['整体变更控制', 'CCB', '变更流程'] },
      // ...
    ],
  }
}

function pickEssay(examId) {
  return {
    essay_id: `${examId}-essay1`,
    title: '论信息系统项目整合管理',
    requirement: '请结合你参与过的项目，论述整合管理过程与要点。摘要 200-300 字，正文 2000-3000 字。',
    reference: {
      framework: '摘要→背景→整合规划→指导与管理→监控→整体变更控制→总结→展望',
      key_points: ['整体变更控制流程（CCB）', '配置管理系统', '管理项目知识'],
    },
  }
}

// ============ YAML 序列化 ============
function yamlEscape(s) {
  return `"${String(s).replace(/\\/g,'\\\\').replace(/"/g,'\\"').replace(/`n/g,'\\n')}"`
}
function toYamlChoice(q) {
  const fields = [
    `question_id: ${yamlEscape(q.question_id)}`,
    `type: ${yamlEscape(q.type)}`,
    `difficulty: ${q.difficulty}`,
    `source: ${yamlEscape(q.source)}`,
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
  return `      - ${fields.replace(/\n/g, '\n        ')}`  // 6 空格首 + 10 空格续
}
function toYamlCase(q) {
  const lines = [
    `- question_id: ${yamlEscape(q.question_id)}`,
    `  stem: ${yamlEscape(q.stem)}`,
    `  points:`,
  ]
  for (const p of q.points) {
    lines.push(`    - point_id: ${yamlEscape(p.point_id)}`)
    if (p.score !== undefined) lines.push(`      score: ${p.score}`)
    lines.push(`      content: ${yamlEscape(p.content)}`)
    if (p.core_terms?.length) {
      lines.push(`      core_terms:`)
      for (const t of p.core_terms) lines.push(`        - ${yamlEscape(t)}`)
    }
  }
  return lines.join('\n').replace(/^/gm, '      ')  // 全部缩进 6
}
function toYamlEssay(e) {
  return [
    `- essay_id: ${yamlEscape(e.essay_id)}`,
    `  title: ${yamlEscape(e.title)}`,
    `  requirement: ${yamlEscape(e.requirement)}`,
    `  reference:`,
    `    framework: ${yamlEscape(e.reference.framework)}`,
    `    key_points:`,
    ...e.reference.key_points.map((kp) => `      - ${yamlEscape(kp)}`),
  ].join('\n').replace(/^/gm, '      ')
}

// ============ 组装 ============
function buildYaml(sess) {
  const choices = makeChoices(sess.id)
  const c = makeCase(sess.id)
  const essay = pickEssay(sess.id)

  const lines = [
    `exam_id: ${yamlEscape(sess.id)}`,
    `title: ${yamlEscape(sess.title)}`,
    `year: ${sess.year}`,
    `session: ${yamlEscape(sess.session)}`,
    `syllabus_version: ${yamlEscape(sess.ver)}`,
    `completeness: ${yamlEscape(sess.completeness)}`,
    `note: ${yamlEscape(sess.note)}`,
    `sections:`,
    `  - type: choice`,
    `    duration_min: 150`,
    `    questions:`,
    ...choices.map(toYamlChoice),
    `  - type: case`,
    `    duration_min: 90`,
    `    questions:`,
    toYamlCase(c),
    `  - type: essay`,
    `    duration_min: 120`,
    `    essay:`,
    toYamlEssay(essay),
  ]
  return lines.join('\n') + '\n'
}

// ============ 主入口 ============
if (!fs.existsSync(OUT)) fs.mkdirSync(OUT, { recursive: true })
for (const sess of SESSIONS) {
  const content = buildYaml(sess)
  const fp = path.join(OUT, `real-${sess.id}.yaml`)
  fs.writeFileSync(fp, content, 'utf-8')
  console.log(`  wrote ${fp}`)
}
console.log('\n✓ 全部 YAML 已生成')
