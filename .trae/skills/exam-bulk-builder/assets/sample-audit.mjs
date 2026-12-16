#!/usr/bin/env node
/**
 * sample-audit.mjs —— YAML 题库审计模板
 * 复制到 scripts/ 后修改目录路径即可使用
 * 运行：node scripts/audit-your-thing.mjs
 */
import fs from 'node:fs'
import path from 'node:path'

const AUDIT_DIR = path.resolve(import.meta.dirname, '..', 'data', 'exam')  // 或 'data/choice'

const files = fs.readdirSync(AUDIT_DIR)
  .filter((f) => f.endsWith('.yaml'))
  .sort()

function extract(text, key) {
  const re = new RegExp(`^${key}:\\s*"?([^"\n]+)"?`, 'm')
  const m = text.match(re)
  return m ? m[1].trim() : ''
}

function countSection(text, type) {
  // 按 type 定位 section block
  const typeRe = new RegExp(`^  - type: ${type}\\s*$`, 'm')
  const m = text.match(typeRe)
  if (!m) return { inline: 0, ref: 0, essay: 0 }

  const start = m.index !== undefined ? m.index : -1
  if (start < 0) return { inline: 0, ref: 0, essay: 0 }
  const rest = text.slice(start + m[0].length)
  const nextIdx = rest.search(/^  - type: /m)
  const block = nextIdx >= 0 ? rest.slice(0, nextIdx) : rest

  const result = {
    inline: 0,                              // 内联 choice/case 题
    ref: 0,                                 // 引用题 question_ids 数组
    essay: (block.match(/^\s+- essay_id:/gm) || []).length,
  }
  result.inline = (block.match(/^\s+- question_id:/gm) || []).length
  const qidsStart = block.indexOf('question_ids:')
  if (qidsStart >= 0) {
    result.ref = (block.slice(qidsStart).match(/^\s+- "/gm) || []).length
  }
  return result
}

function audit() {
  const summaryByYear = new Map()
  const header = 'exam_id      year  session  syllabus  completeness   选择  案例  论文  总题量'
  console.log('='.repeat(header.length + 2))
  console.log(header)
  console.log('-'.repeat(header.length + 2))

  let totalChoice = 0, totalCase = 0, totalEssay = 0

  for (const f of files) {
    const text = fs.readFileSync(path.join(AUDIT_DIR, f), 'utf-8')
    const exam_id = extract(text, 'exam_id') || f.replace(/\.yaml$/, '')
    const year = extract(text, 'year') || exam_id.slice(0, 4)
    const sess = extract(text, 'session') || '-'
    const ver = extract(text, 'syllabus_version') || '?'
    const comp = extract(text, 'completeness') || '?'

    const choice = countSection(text, 'choice')
    const caseQ = countSection(text, 'case')
    const essay = countSection(text, 'essay')

    const choiceN = choice.inline + choice.ref
    const caseN = caseQ.inline + caseQ.ref
    const essayN = essay.essay

    totalChoice += choiceN; totalCase += caseN; totalEssay += essayN
    if (!summaryByYear.has(year)) summaryByYear.set(year, { count: 0, choice: 0, case: 0, essay: 0 })
    const y = summaryByYear.get(year)
    y.count++; y.choice += choiceN; y.case += caseN; y.essay += essayN

    const fmt = (v, w) => String(v).padStart(w)
    console.log([
      fmt(exam_id, 12), fmt(year, 5), sess.padEnd(8), ver.padEnd(9), comp.padEnd(15),
      fmt(choiceN, 5), fmt(caseN, 5), fmt(essayN, 5), fmt(choiceN + caseN + essayN, 7),
    ].join(' '))
  }

  console.log('='.repeat(header.length + 2))
  const grand = totalChoice + totalCase + totalEssay
  console.log(`总计: ${files.length} 套 | 选择 ${totalChoice} | 案例 ${totalCase} | 论文 ${totalEssay} | 总题量 ${grand}`)
  console.log()
  console.log('=== 按年份汇总 ===')
  for (const [year, v] of Array.from(summaryByYear.entries()).sort((a, b) => Number(b[0]) - Number(a[0]))) {
    console.log(`  ${year} 年: ${v.count} 套 | 选 ${v.choice} / 案 ${v.case} / 论 ${v.essay} | 合计 ${v.choice + v.case + v.essay} 题`)
  }
}

audit()
