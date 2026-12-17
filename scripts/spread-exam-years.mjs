#!/usr/bin/env node
/** spread-exam-years.mjs — 把所有章节 real_exam 题的 exam_year 分散到不同年份 */
import { readFileSync, writeFileSync } from 'node:fs'
import { readdirSync, statSync } from 'node:fs'
import { join, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'

const __dirname = dirname(fileURLToPath(import.meta.url))
const DIR = join(__dirname, '..', 'data', 'choice')

// 可用年份池（真实高项考期）
const YEAR_POOL_V3 = ['2020-05', '2020-11', '2021-05', '2021-11', '2022-05', '2022-11', '2023-05', '2023-11']
const YEAR_POOL_V4 = ['2024-05', '2024-11', '2025-05', '2025-11']

// 章节→大纲版本（ch01-ch07/ch18-ch24 技术：v3 历史题多；ch08-ch17 管理：v3/v4 都有）
function yearPoolForCh(chId) {
  const n = parseInt(chId.slice(2))
  if (n >= 8 && n <= 17) return [...YEAR_POOL_V3, ...YEAR_POOL_V4]
  return YEAR_POOL_V3
}

function assignYears(chId, count) {
  const pool = yearPoolForCh(chId)
  // 从 pool 里均匀抽取 count 个
  const step = Math.max(1, Math.floor(pool.length / count))
  const years = []
  for (let i = 0; i < count; i++) {
    years.push(pool[(i * step + i) % pool.length])
  }
  return years
}

const files = readdirSync(DIR).filter((f) => /^ch\d{2}\.yaml$/.test(f)).sort()
let totalUpdated = 0

for (const f of files) {
  const chId = f.replace('.yaml', '')
  const path = join(DIR, f)
  let text = readFileSync(path, 'utf-8')

  // 找出所有 real_exam 题块（0 空格起始的 "- question_id:" 开始，直到下一个同层级或更高）
  // 简单方法：找到 real_exam 的 exam_year 行，统计总数，然后重写
  const realCount = (text.match(/source:\s*["']?real_exam["']?/g) || []).length
  if (realCount === 0) continue

  const years = assignYears(chId, realCount)

  // 逐个替换 exam_year：找到 real_exam 块，替换它的 exam_year
  // 策略：按顺序遍历所有 source: real_exam，给每个分配 years[i]
  const realRegex = /source:\s*["']?real_exam["']?[\s\S]*?exam_year:\s*["']?\d{4}-\d{2}["']?/g
  let idx = 0
  text = text.replace(realRegex, (match) => {
    const newYear = years[idx % years.length]
    idx++
    return match.replace(/exam_year:\s*["']?\d{4}-\d{2}["']?/, `exam_year: "${newYear}"`)
  })

  if (idx > 0) {
    writeFileSync(path, text, 'utf-8')
    console.log(`${chId}: updated ${idx} real_exam years → ${years.join(', ')}`)
    totalUpdated += idx
  }
}

console.log(`\nTotal updated: ${totalUpdated} exam_year assignments`)
