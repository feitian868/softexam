#!/usr/bin/env node
/**
 * audit-choice-quality.mjs — 章节题库质量审计
 * 纯原生 Node.js（无外部依赖），扫描 data/choice/ch01.yaml ~ ch24.yaml
 * 输出：跨章重复 stem、章节内重复、章节错配、real_exam 年份分布
 */
import { readFileSync } from 'node:fs'
import { readdirSync, statSync } from 'node:fs'
import { join, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'

const __dirname = dirname(fileURLToPath(import.meta.url))
const CHOICE_DIR = join(__dirname, '..', 'data', 'choice')
const CHAPTERS_JSON = join(__dirname, '..', 'data', 'chapters.json')

// ---------- 纯原生 YAML 解析（支持我们的固定格式） ----------

function parseYamlQuestions(text) {
  const lines = text.split(/\r?\n/)
  const items = []
  let cur = null
  let inOptions = false
  let inPoint = null  // 处理嵌套的 points 数组（case 题库用，choice 不用但安全跳过）

  for (const raw of lines) {
    const line = raw.replace(/\t/g, '  ')
    const trimmed = line.trim()
    if (!trimmed || trimmed.startsWith('#')) { inOptions = false; continue }

    // 新题开始：0 空格 + "- question_id:"
    if (/^- question_id:\s*"?[^"\n]+"?/.test(line)) {
      if (cur) items.push(cur)
      const m = line.match(/"?([^"\n]+)"?\s*$/)
      cur = { question_id: m?.[1] ?? '' }
      inOptions = false
      continue
    }

    if (!cur) continue

    // 缩进 2 空格：顶层字段
    if (/^  \w+:/ .test(line)) {
      inOptions = false
      // 简单 KV
      const m = line.match(/^  (\w+):\s*(.*)$/)
      if (!m) continue
      const key = m[1]
      let val = m[2].trim()
      if (val === '') {
        cur[key] = ''
        continue
      }
      // 去掉引号
      if ((val.startsWith('"') && val.endsWith('"')) ||
          (val.startsWith("'") && val.endsWith("'"))) {
        val = val.slice(1, -1)
      }
      if (key === 'type' || key === 'source') {
        cur[key] = val
      } else if (key === 'difficulty') {
        cur[key] = parseInt(val, 10) || 2
      } else {
        cur[key] = val
      }
      // options 数组开始：值为空且下一行是列表
      if (key === 'options') {
        cur.options = []
        inOptions = true
      }
      continue
    }

    // 缩进 6+ 空格：数组项（options 或 points）
    if (/^    - / .test(line)) {
      if (inOptions) {
        const opt = line.replace(/^    - /, '').trim()
        cur.options.push(opt)
      }
      continue
    }
  }
  if (cur) items.push(cur)
  return items
}

// ---------- 归一化 stem（用于比较重复） ----------
function norm(s) {
  return (s ?? '')
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .replace(/[，。？！、；：""''（）【】《》]/g, '')
    .replace(/[,.;:!?()[\]{}]/g, '')
    .trim()
}

// ---------- 章节关键词映射 ----------
const CHAPTER_KEYWORDS = {
  ch01: ['信息化', '信息系统', '发展阶段', '诺兰', '战略规划', '数字经济', '信息技术', '信息资源'],
  ch02: ['项目立项', '项目章程', '可行性', '立项管理', '需求分析', '商业论证', '招投标', '立项申请'],
  ch03: ['整体管理', '范围管理', '进度管理', '成本管理', '质量管理', '项目管理计划', 'WBS', '关键路径', '挣值', 'PV', 'EV', 'AC', 'SPI', 'CPI'],
  ch04: ['人力资源', '沟通管理', '风险管理', '采购管理', '干系人', '团队', '沟通计划', '风险登记册', '供应商', '合同', '干系人参与'],
  ch05: ['信息系统', '软件架构', '设计模式', '系统设计', '结构化', '面向对象', '需求建模', 'UML', '数据建模'],
  ch06: ['法律法规', '知识产权', '标准化', '个人信息保护法', '招投标法', '著作权', '保密法', '标准体系', '信息安全法'],
  ch07: ['信息安全', '等级保护', '加密', '认证', '安全管理', '风险评估', '安全审计', 'ISO27001', '隐私保护', '数据安全', '网络安全'],
  ch08: ['整合管理', '制定章程', '制定管理计划', '指导与管理', '管理知识', '制定项目章程', '整体变更控制'],
  ch09: ['范围管理', 'WBS', '需求收集', '范围定义', '确认范围', '控制范围', '工作分解', '需求跟踪', '范围基准'],
  ch10: ['进度管理', '甘特图', '关键路径', '活动定义', '活动排序', '进度压缩', '资源平衡', '里程碑', '进度基准'],
  ch11: ['成本管理', '挣值', 'PV', 'EV', 'AC', 'SPI', 'CPI', '估算', '成本基准', '成本偏差', '预算', 'EVM'],
  ch12: ['质量管理', '质量保证', '质量控制', '检查', '审计', '改进', '帕累托', '控制图', '质量度量', 'PDCA'],
  ch13: ['人力资源', '团队组建', '团队建设', '团队管理', 'RAM', '责任矩阵', '塔克曼', '冲突管理', '团队发展', '人员管理计划'],
  ch14: ['沟通管理', '沟通计划', '沟通管理', '干系人沟通', '沟通方法', '沟通技术', '信息管理系统', '沟通渠道'],
  ch15: ['风险管理', '风险登记册', '风险识别', '风险分析', '风险应对', '蒙特卡洛', '定性风险', '定量风险', '风险容忍度'],
  ch16: ['采购管理', '供应商', '合同', '招投标', '采购计划', '采购合同', '采购文件', '合格卖方', '合同管理'],
  ch17: ['干系人', '干系人管理', '干系人参与', '利益相关者', '干系人登记册', '干系人参与评估', '干系人管理计划'],
  ch18: ['敏捷', 'Scrum', 'Sprint', '迭代', '用户故事', '极限编程', '看板', '产品待办', '速率', '燃尽图', '迭代回顾'],
  ch19: ['DevOps', '持续集成', '持续交付', '自动化', '云原生', 'Docker', 'Kubernetes', '微服务', '容器', '基础设施即代码'],
  ch20: ['大数据', '云计算', '物联网', '区块链', '人工智能', '新兴技术', '机器学习', '数据挖掘', '分布式计算', '边缘计算', 'AI'],
  ch21: ['系统架构', '微服务', 'SOA', '分布式', '高可用', '架构设计', '服务注册', '负载均衡', 'API网关', '技术架构'],
  ch22: ['测试', '单元测试', '集成测试', '系统测试', '性能测试', '验收测试', '测试计划', '测试用例', '回归测试', '缺陷管理', 'QA'],
  ch23: ['运维', 'ITIL', '服务管理', '变更管理', '配置管理', '监控', '发布管理', '问题管理', '事件管理', '服务级别协议', 'SLA'],
  ch24: ['信息安全', '等级保护', '隐私保护', '数据安全', '合规', 'ISO27001', '安全体系', '信息安全管理体系', '风险评估', '安全策略', '密码学', '认证', '加密', '漏洞扫描', '入侵检测', '防火墙', '个人信息保护法', '网络安全法', '数据加密', '安全审计', '访问控制'],
}

function chapterMatch(chapterId, stem) {
  const kws = CHAPTER_KEYWORDS[chapterId] || []
  const normStem = norm(stem)
  return kws.some((kw) => normStem.includes(norm(kw)))
}

// ---------- 主流程 ----------

const files = readdirSync(CHOICE_DIR)
  .filter((f) => /^ch\d{2}\.yaml$/.test(f))
  .sort()

const chapters = {}
for (const f of files) {
  const chId = f.replace('.yaml', '')
  const path = join(CHOICE_DIR, f)
  const items = parseYamlQuestions(readFileSync(path, 'utf-8'))
  chapters[chId] = items
}

// 1. 跨章重复 stem
const globalStems = new Map()
for (const [chId, items] of Object.entries(chapters)) {
  for (const q of items) {
    const key = norm(q.stem)
    if (!key) continue
    if (!globalStems.has(key)) globalStems.set(key, [])
    globalStems.get(key).push({ chapter: chId, question_id: q.question_id })
  }
}
const crossDup = [...globalStems.entries()].filter(([, v]) => v.length > 1)

// 2. 章节内重复 stem
const intraDup = {}
for (const [chId, items] of Object.entries(chapters)) {
  const seen = new Map()
  const dups = []
  for (const q of items) {
    const key = norm(q.stem)
    if (!key) continue
    if (seen.has(key)) dups.push([seen.get(key), q.question_id])
    else seen.set(key, q.question_id)
  }
  if (dups.length) intraDup[chId] = dups
}

// 3. 章节错配（stem 不含任何关键词）
const mismatch = {}
for (const [chId, items] of Object.entries(chapters)) {
  const bad = items.filter((q) => !chapterMatch(chId, q.stem) && !chapterMatch(chId, q.knowledge_point))
  if (bad.length > items.length * 0.5) {
    mismatch[chId] = bad.map((q) => ({ question_id: q.question_id, stem: q.stem.slice(0, 60) }))
  }
}

// 4. real_exam 年份分布
const yearDist = {}
for (const [chId, items] of Object.entries(chapters)) {
  const reals = items.filter((q) => q.source === 'real_exam')
  const years = new Set(reals.map((q) => q.exam_year).filter(Boolean))
  const count = {}
  for (const y of years) count[y] = reals.filter((q) => q.exam_year === y).length
  yearDist[chId] = { total: reals.length, years: [...years].sort(), count }
}

// ---------- 输出 Markdown ----------

let out = '# 章节题库质量审计报告\n\n'

// 总体表
out += '## 总体\n\n'
out += '| 章节 | 总数 | 跨章重复 | 章节内重复 | 章节错配(>50%) | real_exam 年份数 |\n'
out += '|---|---|---|---|---|---|\n'
for (const ch of files.map((f) => f.replace('.yaml', ''))) {
  const items = chapters[ch] || []
  out += `| ${ch} | ${items.length} | `
    + (Object.values(crossDup).flat().some((v) => v.chapter === ch) ? '⚠️' : '✓') + ' | '
    + (intraDup[ch]?.length ?? 0) + ' | '
    + (mismatch[ch]?.length ?? 0) + ' | '
    + (yearDist[ch]?.years.length ?? 0) + ' |\n'
}
out += '\n'

// 跨章重复
out += '## 跨章重复 stem\n\n'
if (crossDup.length === 0) {
  out += '✅ 无跨章重复\n\n'
} else {
  out += `**共 ${crossDup.length} 组**：\n\n`
  for (const [stem, entries] of crossDup.slice(0, 30)) {
    out += `- "${stem.slice(0, 80)}…" → ${entries.map((e) => `${e.chapter}(${e.question_id})`).join(', ')}\n`
  }
  if (crossDup.length > 30) out += `\n… 另有 ${crossDup.length - 30} 组\n`
  out += '\n'
}

// 章节内重复
out += '## 章节内重复\n\n'
const intraCount = Object.values(intraDup).flat().length
if (intraCount === 0) {
  out += '✅ 无章节内重复\n\n'
} else {
  out += `**共 ${intraCount} 条**（去重前）：\n\n`
  for (const [chId, pairs] of Object.entries(intraDup)) {
    out += `- **${chId}**: ${pairs.map((p) => `${p[0]} / ${p[1]}`).join(', ')}\n`
  }
  out += '\n'
}

// 章节错配
out += '## 章节错配（关键词不匹配 >50%）\n\n'
if (Object.keys(mismatch).length === 0) {
  out += '✅ 无严重章节错配\n\n'
} else {
  for (const [chId, bad] of Object.entries(mismatch)) {
    out += `- **${chId}**: ${bad.length} 道可疑\n`
  }
  out += '\n'
}

// real_exam 年份分布
out += '## real_exam 年份分布\n\n'
out += '| 章节 | real_exam 总数 | 年份数 | 年份分布 | 集中度 |\n'
out += '|---|---|---|---|---|\n'
for (const ch of Object.keys(yearDist).sort()) {
  const d = yearDist[ch]
  const dominant = Object.entries(d.count).sort((a, b) => b[1] - a[1])[0]
  const conc = dominant ? Math.round((dominant[1] / d.total) * 100) + '%' : '-'
  out += `| ${ch} | ${d.total} | ${d.years.length} | ${d.years.join(', ')} | ${conc} ${d.years.length === 1 ? '⚠️' : ''} |\n`
}
out += '\n'

// 建议
out += '## 建议\n\n'
out += '1. **跨章重复**：保留知识点最匹配的章节副本，其余章节删除或改题\n'
out += '2. **章节内重复**：按 question_id 去重\n'
out += '3. **章节错配**：重新分配到正确章节或改知识点\n'
out += '4. **年份集中**：把重复年份的题分散到不同 exam_year，或改为 source: chapter（不虚标年份）\n'

process.stdout.write(out)
