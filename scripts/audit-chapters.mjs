import fs from 'node:fs'
import path from 'node:path'

function parseChapter(text) {
  const lines = text.split('\n')
  const qs = []
  let cur = null
  for (const line of lines) {
    // question_id 可以是 0 空格或 2 空格开头
    const isNewQ = /^\s*- question_id:/.test(line)
    if (isNewQ) {
      if (cur) qs.push(cur)
      cur = { source: '', difficulty: 0, exam_year: '' }
    } else if (cur) {
      const srcM = line.match(/source:\s*"?([^"\n]+)"?/)
      if (srcM) cur.source = srcM[1].trim()
      const diffM = line.match(/difficulty:\s*(\d+)/)
      if (diffM) cur.difficulty = parseInt(diffM[1], 10)
      const eyM = line.match(/exam_year:\s*"?([^"\n]*)"?/)
      if (eyM) cur.exam_year = eyM[1].trim()
    }
  }
  if (cur) qs.push(cur)
  return qs
}

const CHOICE_DIR = path.resolve(import.meta.dirname, '..', 'data', 'choice')
const files = fs.readdirSync(CHOICE_DIR).filter((f) => f.endsWith('.yaml')).sort()

const header = '章号  总数  basicPool  realPool  compPool  状态'
console.log(header)
console.log('-'.repeat(header.length + 12))

const MANAGEMENT = new Set(['ch08','ch09','ch10','ch11','ch12','ch13','ch14','ch15','ch16','ch17'])
let passed = 0, total = 0

for (const f of files) {
  const chapterId = f.replace('.yaml', '')
  const text = fs.readFileSync(path.join(CHOICE_DIR, f), 'utf-8')
  const qs = parseChapter(text)

  let basic = 0, real = 0, comp = 0
  for (const q of qs) {
    if ((q.source === 'chapter' || q.source === 'real_exam') && (q.difficulty === 1 || q.difficulty === 2)) basic++
    if (q.source === 'real_exam') real++
    if (q.source === 'chapter' && q.difficulty === 3) comp++
  }

  total++
  const isMgmt = MANAGEMENT.has(chapterId)
  const targets = isMgmt ? { basic: 5, real: 3, comp: 5 } : { basic: 5, real: 1, comp: 1 }
  const ok = basic >= targets.basic && real >= targets.real && comp >= targets.comp
  if (ok) passed++

  const shortStatus = ok
    ? '✓ OK'
    : `✗ b${Math.max(0,targets.basic-basic)}+r${Math.max(0,targets.real-real)}+c${Math.max(0,targets.comp-comp)}`
  const mgmtTag = isMgmt ? '管' : ' '
  console.log(`${chapterId}  ${mgmtTag}   ${String(qs.length).padStart(3)}   ${String(basic).padStart(3)}/${targets.basic}   ${String(real).padStart(3)}/${targets.real}   ${String(comp).padStart(3)}/${targets.comp}   ${shortStatus}`)
}

console.log('-'.repeat(header.length + 12))
console.log(`达标率: ${passed}/${total}（${Math.round(passed/total*100)}%）`)
