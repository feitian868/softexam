#!/usr/bin/env node
import { readFileSync, writeFileSync } from 'node:fs'
import { join, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'
const __d = dirname(fileURLToPath(import.meta.url))
const path = join(__d, '..', 'data', 'choice', 'ch07.yaml')
let t = readFileSync(path, 'utf-8')
// 找到 ch07-011 的块（从 "- question_id: "ch07-011"" 到下一个 "- question_id:" 之前）
const marker = '- question_id: "ch07-011"'
const idx = t.indexOf(marker)
if (idx === -1) { console.log('ch07-011 not found'); process.exit(0) }
// 找下一个同级 question_id
const nextMarker = t.indexOf('\n- question_id: "ch07-012"', idx)
const endIdx = nextMarker === -1 ? t.length : nextMarker + 1  // +1 保留换行
const removed = t.slice(idx, endIdx)
t = t.slice(0, idx) + t.slice(endIdx)
writeFileSync(path, t, 'utf-8')
console.log('Removed ch07-011,', removed.length, 'chars')
