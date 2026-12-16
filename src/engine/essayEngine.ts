/**
 * essayEngine —— 论文规则自检 + 字数快检 + 判分升级
 *
 * 论文评分维度：
 *   1. 字数达标（≥ 2000 字得满分）
 *   2. 结构完整性（7 段式：摘要/背景/规划/执行/控制/总结/展望）
 *   3. 参考框架命中率（reference.framework 关键点覆盖）
 *   4. 评分要点覆盖（reference.key_points 关键词出现率）
 *   5. 背景自洽性红线：正文是否提及 projectCard.systemName（可选，未填则跳过）
 */

export interface ProjectCard {
  industry: string
  systemName: string
  budget: string
  duration: string
  teamSize: string
  role: string
  problems: string[]
  completed: boolean[]
}

export interface EssayCheckResult {
  wordCount: number
  wordTarget: number            // 推荐 2000 字
  wordScore: number             // 0 - 100
  wordAdvice: string

  structureHits: string[]       // 命中的结构标题
  structureMissing: string[]    // 缺失的结构标题
  structureScore: number       // 0 - 100
  structureAdvice: string

  keyPointCoverage: {
    total: number
    hit: string[]               // 关键词出现在用户论文中的 key_points
    miss: string[]              // 未出现
    score: number               // 0 - 100
  }

  // 背景自洽性红线（可选检测）
  backgroundCheck: {
    skipped: boolean            // projectCard 未填或 systemName 为空时为 true
    systemName?: string
    passed?: boolean            // systemName 提及则 true
    warning?: string            // 未提及则"正文未提及项目名称 xxx"
  }

  totalScore: number            // 0 - 100
  grade: 'excellent' | 'good' | 'pass' | 'fail'
  summary: string
}

/**
 * 中英混排字数统计：
 *   中文每个字符算 1；英文单词/数字串算 1 个"词"；标点和空白不算。
 *   最终 count 约等于人类阅读感知的"字数"。
 */
export function countWords(text: string): number {
  if (!text) return 0
  let count = 0
  // 1. 连续英文/数字串 → 按空格 split 计数
  const asciiWords = text.match(/[A-Za-z0-9]+/g) ?? []
  count += asciiWords.length
  // 2. 中文字符（CJK 扩展 A + 基本区）
  const chineseChars = text.match(/[\u3400-\u9FFF\uF900-\uFAFF]/g) ?? []
  count += chineseChars.length
  return count
}

/** 7 段式结构关键词（中英文均可命中） */
const STRUCTURE_TITLES = [
  { key: '摘要', patterns: ['摘要', 'abstract', 'abstract'] },
  { key: '背景', patterns: ['背景', '项目背景', '引言', 'introduction'] },
  { key: '规划', patterns: ['规划', '计划', '规划过程', '规划范围管理', '规划进度管理', '规划质量管理'] },
  { key: '执行/实施', patterns: ['执行', '实施', '管理', '组织', '实施过程'] },
  { key: '监控/控制', patterns: ['监控', '控制', '监督', '监测', '控制过程'] },
  { key: '总结', patterns: ['总结', '结论', '结语', '总结与展望', 'conclusion'] },
  { key: '展望', patterns: ['展望', '改进', '不足', '未来'] },
]

/** 简化版关键词匹配：在论文中搜索 key_point 的关键术语（最长 6 字子串） */
function findKeyPointHit(userText: string, keyPoint: string): boolean {
  const clean = keyPoint.replace(/[（）()、，。,./\\]/g, '')
  for (let len = Math.min(6, clean.length); len >= 2; len--) {
    for (let i = 0; i + len <= clean.length; i++) {
      const seg = clean.slice(i, i + len)
      if (seg.length >= 2 && userText.includes(seg)) return true
    }
  }
  return false
}

export function checkEssay(
  userEssay: string,
  reference: { framework: string; key_points: string[] },
  projectCard: ProjectCard | null = null
): EssayCheckResult {
  const text = userEssay.trim()
  const wordCount = countWords(text)
  const wordTarget = 2000

  // 字数得分
  let wordScore: number
  let wordAdvice: string
  if (wordCount < 300) {
    wordScore = 0
    wordAdvice = '字数严重不足（300 字以下），建议至少写到 1500 字'
  } else if (wordCount < 1500) {
    wordScore = Math.round((wordCount / 1500) * 40)
    wordAdvice = `字数 ${wordCount}，建议目标 2000 字以上`
  } else if (wordCount < 2500) {
    wordScore = 60 + Math.round(((wordCount - 1500) / 1000) * 30)
    wordAdvice = `字数达标（${wordCount}），继续扩充细节和案例`
  } else {
    wordScore = Math.min(100, 90 + Math.round((wordCount - 2500) / 500) * 2)
    wordAdvice = `字数充足（${wordCount}），检查是否有冗余`
  }

  // 结构完整性
  const hits: string[] = []
  const misses: string[] = []
  for (const s of STRUCTURE_TITLES) {
    const found = s.patterns.some((p) => text.includes(p))
    if (found) hits.push(s.key)
    else misses.push(s.key)
  }
  const structureScore = Math.round((hits.length / STRUCTURE_TITLES.length) * 100)
  const structureAdvice = misses.length === 0
    ? '结构完整（摘要→背景→规划→执行→监控→总结→展望）'
    : `建议补充：${misses.join(' / ')}`

  // 关键要点覆盖
  const hitKps: string[] = []
  const missKps: string[] = []
  for (const kp of reference.key_points) {
    if (findKeyPointHit(text, kp)) hitKps.push(kp)
    else missKps.push(kp)
  }
  const coverageScore = reference.key_points.length === 0
    ? 100
    : Math.round((hitKps.length / reference.key_points.length) * 100)

  // 背景自洽性红线
  let backgroundCheck: EssayCheckResult['backgroundCheck'] = { skipped: true }
  if (projectCard && projectCard.systemName && projectCard.systemName.trim()) {
    const sys = projectCard.systemName.trim()
    const passed = text.includes(sys)
    backgroundCheck = {
      skipped: false,
      systemName: sys,
      passed,
      warning: passed ? undefined : `正文未提及项目名称「${sys}」，背景真实感受疑`,
    }
  }

  // 总分：30% 字数 + 35% 结构 + 35% 要点
  let totalScore = Math.round(wordScore * 0.3 + structureScore * 0.35 + coverageScore * 0.35)
  // 红线扣分：提及 projectCard 但没提到 systemName → 扣 10 分
  if (!backgroundCheck.skipped && !backgroundCheck.passed) {
    totalScore = Math.max(0, totalScore - 10)
  }

  const grade: EssayCheckResult['grade'] =
    totalScore >= 85 ? 'excellent' : totalScore >= 70 ? 'good' : totalScore >= 60 ? 'pass' : 'fail'

  const gradeLabel = grade === 'excellent' ? '优秀'
    : grade === 'good' ? '良好'
    : grade === 'pass' ? '及格'
    : '不及格'

  let summary = `规则自检评分 ${totalScore}/100（${gradeLabel}）· 字数 ${wordCount} · 结构命中 ${hits.length}/${STRUCTURE_TITLES.length} · 要点覆盖 ${hitKps.length}/${reference.key_points.length}`
  if (!backgroundCheck.skipped && !backgroundCheck.passed) {
    summary += ` · ⚠️ ${backgroundCheck.warning}`
  }

  return {
    wordCount,
    wordTarget,
    wordScore,
    wordAdvice,
    structureHits: hits,
    structureMissing: misses,
    structureScore,
    structureAdvice,
    keyPointCoverage: {
      total: reference.key_points.length,
      hit: hitKps,
      miss: missKps,
      score: coverageScore,
    },
    backgroundCheck,
    totalScore,
    grade,
    summary,
  }
}
