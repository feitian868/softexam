#!/usr/bin/env node
/** add-authenticity.mjs — 给所有 real-*.yaml 内联题加 authenticity 字段 */
import { readFileSync, writeFileSync } from 'node:fs'
import { readdirSync } from 'node:fs'
import { join, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'

const __d = dirname(fileURLToPath(import.meta.url))
const DIR = join(__d, '..', 'data', 'exam')

const files = readdirSync(DIR).filter((f) => /^real-\d{4}-\d{2}\.yaml$/.test(f)).sort()
let updated = 0

for (const f of files) {
  const path = join(DIR, f)
  let t = readFileSync(path, 'utf-8')

  // 找到每套的 exam_id（顶层 exam_id 字段）
  const examM = t.match(/exam_id:\s*"?(\d{4}-\d{2})"?/)
  const examId = examM?.[1] ?? 'unknown'

  // 在每道内联 choice 题的 "source:" 后面加 authenticity
  // 内联 choice 题结构：缩进 6 空格 的 source: real_exam
  // 在后面追加：authenticity: "ai_generated" （缩进同样 6 空格）
  // 只给 choice 的内联题加，section 层级的不加

  // 方法：找到所有 "source: real_exam" 且在缩进 6 空格层级（内联题），在其后插入 authenticity
  t = t.replace(/(  source:\s*"?real_exam"?)(\n)(?!\s+authenticity)/g,
    (m, src, nl) => `${src}${nl}    authenticity: "ai_generated"`)

  // 同样处理 section 顶层的 sections: 下的 type: choice（标记套题完整性）
  // 我们在套题顶部的 note 里已经有说明了

  writeFileSync(path, t, 'utf-8')
  console.log(`${f}: updated (exam_id=${examId})`)
  updated++
}

console.log(`\nTotal files: ${updated}`)
