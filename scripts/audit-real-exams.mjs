// 极简审计：用字符串计数，不做 section 匹配
import fs from 'node:fs'
import path from 'node:path'

const examDir = path.resolve('data', 'exam')
const files = fs.readdirSync(examDir).filter((f) => f.startsWith('real-') && f.endsWith('.yaml')).sort()

function extract(text, key) {
  const re = new RegExp(`^${key}:\\s*"?([^"\n]+)"?`, 'm')
  const m = text.match(re)
  return m ? m[1].trim() : ''
}

const header = 'exam_id      year  session  syllabus  completeness   选择  案例  论文  总题量'
console.log('='.repeat(header.length + 2))
console.log(header)
console.log('-'.repeat(header.length + 2))

const summaryByYear = new Map()
let totalChoice = 0, totalCase = 0, totalEssay = 0

for (const f of files) {
  const text = fs.readFileSync(path.join(examDir, f), 'utf-8')
  const exam_id = extract(text, 'exam_id')
  const year = extract(text, 'year') || exam_id.slice(0, 4)
  const sess = extract(text, 'session') || '-'
  const ver = extract(text, 'syllabus_version') || '?'
  const comp = extract(text, 'completeness') || '?'

  // 简单计数：每个内联题都有 question_id:、每个 essay 都有 essay_id:
  const inlineChoice = (text.match(/^\s+- question_id:/gm) || []).length
  const qidRefChoice = (text.match(/^\s+- "[0-9]{2}-[0-9]{2}-[0-9]{3}"\s*$/gm) || []).length
  const essay = (text.match(/^\s+- essay_id:/gm) || []).length
  const caseInline = (text.match(/question_id.*case.*q/gm) || []).length + (text.match(/question_id.*-case/gm) || []).length

  // 实际 section 计数（按 type 分组）
  // 用 indexOf 定位三种 section 的位置，分别统计各自 question_id / essay_id
  let choice = 0, caseQ = 0, essayCount = 0
  const typeOrder = ['choice', 'case', 'essay']
  for (const t of typeOrder) {
    const typeRe = new RegExp(`^  - type: ${t}\\s*$`, 'm')
    const m = text.match(typeRe)
    if (!m) continue
    const start = m.index !== undefined ? m.index : -1
    if (start < 0) continue
    const rest = text.slice(start + m[0].length)
    const nextTypeRe = /^  - type: /m
    const nextIdx = rest.search(nextTypeRe)
    const block = nextIdx >= 0 ? rest.slice(0, nextIdx) : rest

    if (t === 'essay') {
      essayCount = (block.match(/^\s+- essay_id:/gm) || []).length
    } else {
      // 内联题
      const inlineQ = (block.match(/^\s+- question_id:/gm) || []).length
      // 引用题（question_ids 下的数组项）
      let refQ = 0
      const qidsStart = block.indexOf('question_ids:')
      if (qidsStart >= 0) {
        const qidsBlock = block.slice(qidsStart)
        refQ = (qidsBlock.match(/^\s+- "/gm) || []).length
      }
      if (t === 'choice') choice = inlineQ + refQ
      if (t === 'case') caseQ = inlineQ + refQ
    }
  }

  totalChoice += choice; totalCase += caseQ; totalEssay += essayCount
  if (!summaryByYear.has(year)) summaryByYear.set(year, { count: 0, choice: 0, case: 0, essay: 0 })
  const y = summaryByYear.get(year)
  y.count++; y.choice += choice; y.case += caseQ; y.essay += essayCount

  const fmt = (v, w) => String(v).padStart(w)
  const line = [
    fmt(exam_id, 12), fmt(year, 5), sess.padEnd(8), ver.padEnd(9), comp.padEnd(15),
    fmt(choice, 5), fmt(caseQ, 5), fmt(essayCount, 5), fmt(choice + caseQ + essayCount, 7),
  ].join(' ')
  console.log(line)
}

console.log('='.repeat(header.length + 2))
const grand = totalChoice + totalCase + totalEssay
console.log(`总计: ${files.length} 套 | 选择 ${totalChoice} | 案例 ${totalCase} | 论文 ${totalEssay} | 总题量 ${grand}`)
console.log()
console.log('=== 按年份汇总 ===')
for (const [year, v] of Array.from(summaryByYear.entries()).sort((a, b) => Number(b[0]) - Number(a[0]))) {
  console.log(`  ${year} 年: ${v.count} 套 | 选 ${v.choice} / 案 ${v.case} / 论 ${v.essay} | 合计 ${v.choice + v.case + v.essay} 题`)
}
