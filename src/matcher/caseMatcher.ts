/**
 * caseMatcher —— 案例分析找茬题判分引擎
 * 严格按需求文档 5.1 节定义的 5 步流水线实现。
 */

// ---------- 类型定义 ----------

export type ErrorType = '错流程' | '错ITTO' | '错工具' | '错情景'
export type Verdict = 'full' | 'half' | 'zero' | 'misused' | 'detached'

export interface CasePoint {
  point_id: string
  error_type: ErrorType
  core_terms: string[]
  logic_terms: string[]
  synonym_accept: string[]
  synonym_reject: string[]
  context_anchors_required: 0 | 1
  score: number
}

export interface MatchResult {
  score: number
  verdict: Verdict
  hint: string
  reachedStep: number
}

// ---------- 工具函数 ----------

/** 归一化：去标点、全角转半角、去空白、转小写 */
function normalize(text: string): string {
  return text
    .replace(/[，。！？、；：""''（）《》…—·\s]/g, '')
    .replace(/,|\.|\!|\?|;|:|"|'|\(|\)|\[|\]|\{|\}/g, '')
    .replace(/[Ａ-Ｚａ-ｚ０-９]/g, (c) => String.fromCharCode(c.charCodeAt(0) - 0xfee0))
    .toLowerCase()
}

/** 全部候选术语 */
function allAcceptedTerms(point: CasePoint): string[] {
  return [...point.core_terms, ...point.synonym_accept]
}

/** 否定词列表（多字优先）—— "没有/未" 表缺失，"不需要/不用" 表否定使用 */
const NEGATIVE_WORDS = [
  '不需要', '不必', '无需', '不用', '没有', '未', '跳过', '省略', '勿', '不得', '不',
]

/** 明确表否定使用的否定词（这类后面紧邻术语才判 misused） */
const NEGATIVE_MISUSED_CLEAR = ['不需要', '不必', '无需', '不用', '勿', '不得']

/** 软考答题里 "应该走X" = "没走X" —— 正面建议词 */
const SHOULD_WORDS = ['应该', '应当', '应', '需', '必须', '务必']

/** 找一个字符串在文本中的所有起始位置（不重叠） */
function findAll(text: string, pattern: string): number[] {
  if (!pattern) return []
  const positions: number[] = []
  let start = 0
  while (true) {
    const idx = text.indexOf(pattern, start)
    if (idx === -1) break
    positions.push(idx)
    start = idx + pattern.length
  }
  return positions
}

// ---------- 主判分函数 ----------

export function scorePoint(
  userAnswer: string,
  point: CasePoint,
  stemAnchors: string[],
): MatchResult {
  const normAnswer = normalize(userAnswer)
  const scoreMax = point.score

  // ========== 步骤 1：术语命中（找出所有，优先选最靠近 logic_term 的） ==========
  const accepted = allAcceptedTerms(point)
  type Hit = { term: string; index: number; len: number }
  const allHits: Hit[] = []
  for (const t of accepted) {
    const nt = normalize(t)
    const positions = findAll(normAnswer, nt)
    for (const p of positions) {
      allHits.push({ term: t, index: p, len: nt.length })
    }
  }

  if (allHits.length === 0) {
    return {
      score: 0,
      verdict: 'zero',
      hint: '未检测到标准术语，请对照参考答案核对是否遗漏关键词。',
      reachedStep: 1,
    }
  }

  // 先找所有 logic_term 的位置
  type LogicHit = { term: string; index: number; len: number }
  const sortedLogic = [...point.logic_terms].sort((a, b) => b.length - a.length)
  const allLogicHits: LogicHit[] = []
  for (const lt of sortedLogic) {
    const nlt = normalize(lt)
    const positions = findAll(normAnswer, nlt)
    for (const p of positions) {
      allLogicHits.push({ term: lt, index: p, len: nlt.length })
    }
  }

  // **关键策略**：选最靠近某个 logic_term 的术语命中（距离 ≤ 20）
  // 如果有多个，选距离最小的；如果没有 logic_term 靠近，选最先出现的术语
  let bestHit: Hit
  let bestDistance = Infinity
  let bestLogic: LogicHit | null = null

  for (const hit of allHits) {
    for (const lh of allLogicHits) {
      // 计算术语和 logic_term 之间的最小距离（可以部分重叠）
      const dist = Math.max(
        hit.index - (lh.index + lh.len),  // logic 在术语前面
        lh.index - (hit.index + hit.len),  // 术语在 logic 前面
        0,
      )
      if (dist <= 20 && dist < bestDistance) {
        bestDistance = dist
        bestHit = hit
        bestLogic = lh
      }
    }
  }
  if (bestDistance === Infinity) {
    // 没有 logic_term 靠近，选最先出现的
    bestHit = allHits.sort((a, b) => a.index - b.index)[0]
  } else {
    // bestHit 已经设置了，但需要赋值（TS 收窄）
    bestHit = allHits.find((h) => h.index === bestHit!.index && h.term === bestHit!.term) ?? allHits[0]
  }

  let hitTerm = bestHit.term
  let hitIndex = bestHit.index
  let hitTermLen = bestHit.len

  // ========== 步骤 2：逻辑词共现 ==========
  const WINDOW_LOGIC = 20
  const windowStart = Math.max(0, hitIndex - WINDOW_LOGIC)
  const windowEnd = Math.min(normAnswer.length, hitIndex + hitTermLen + WINDOW_LOGIC)
  const windowLogic = normAnswer.slice(windowStart, windowEnd)

  let logicFound = false
  let matchedLogic = ''
  // 如果前面已经找到 logic_term 靠近，直接用它
  if (bestLogic && bestLogic.index >= windowStart && bestLogic.index <= windowEnd) {
    logicFound = true
    matchedLogic = bestLogic.term
  } else {
    for (const lt of sortedLogic) {
      const nlt = normalize(lt)
      if (windowLogic.includes(nlt)) {
        logicFound = true
        matchedLogic = lt
        break
      }
    }
  }

  // 补充：正面建议词 + 术语（中间允 ≤ 2 字，如 "应该走变更流程"）
  if (!logicFound) {
    for (const sw of SHOULD_WORDS) {
      const swIdx = normAnswer.indexOf(sw)
      if (swIdx === -1) continue
      // should 在术语前，且中间 gap ≤ 2
      const gap = hitIndex - (swIdx + sw.length)
      if (gap >= 0 && gap <= 2) {
        logicFound = true
        matchedLogic = `${sw}(正面建议)`
        break
      }
      // should 在术语后
      const gap2 = swIdx - (hitIndex + hitTermLen)
      if (gap2 >= 0 && gap2 <= 2) {
        logicFound = true
        matchedLogic = `${sw}(正面建议)`
        break
      }
    }
  }

  if (!logicFound) {
    return {
      score: scoreMax * 0.5,
      verdict: 'half',
      hint: `命中术语「${hitTerm}」，但未检测到表示错误/缺失的动作词，只能判半分。`,
      reachedStep: 2,
    }
  }

  // ========== 步骤 3：否定检测 ==========
  const WINDOW_NEG = 15
  const negStart = Math.max(0, hitIndex - WINDOW_NEG)
  const negEnd = Math.min(normAnswer.length, hitIndex + hitTermLen + WINDOW_NEG)
  const windowNeg = normAnswer.slice(negStart, negEnd)

  let negFound = false
  let negWord = ''
  let negIdxInWindow = -1
  for (const nw of NEGATIVE_WORDS) {
    const idx = windowNeg.indexOf(nw)
    if (idx !== -1) {
      negFound = true
      negWord = nw
      negIdxInWindow = idx
      break
    }
  }

  if (negFound) {
    const negIdx = negIdxInWindow + negStart
    const negEndPos = negIdx + negWord.length

    // gap：否定词结束 → 术语开始 的距离
    const frontGap = hitIndex - negEndPos
    const backGap = negIdx - (hitIndex + hitTermLen)
    const gapBefore = Math.min(Math.abs(frontGap), Math.abs(backGap))

    // 否定词和术语之间有没有 logic_term 隔开
    const betweenStart = Math.min(negIdx, hitIndex)
    const betweenEnd = Math.max(negEndPos, hitIndex + hitTermLen)
    const betweenText = normAnswer.slice(betweenStart, betweenEnd)
    const logicBetween = point.logic_terms.some((lt) => betweenText.includes(normalize(lt)))

    // 区分否定词类型：
    // - "不需要/不用" 等：紧邻术语 + gap ≤ 4 + 中间无 logic → misused
    // - "没有/未" 等：gap 必须 ≤ 1 才可能 misused（"没有X"通常表缺失而非否定使用）
    const isClearMisused = NEGATIVE_MISUSED_CLEAR.includes(negWord)
    const threshold = isClearMisused ? 4 : 1

    if (gapBefore <= threshold && !logicBetween) {
      return {
        score: 0,
        verdict: 'misused',
        hint: '术语用反：你写的是否定表述，但该点要求指出缺失动作。',
        reachedStep: 3,
      }
    }
  }

  // ========== 步骤 4：锚点约束 ==========
  if (point.context_anchors_required === 1 && stemAnchors.length > 0) {
    const normAnchors = stemAnchors.map(normalize)
    let anchorHits = 0
    for (const na of normAnchors) {
      if (na && normAnswer.includes(na)) anchorHits++
    }
    if (anchorHits === 0) {
      return {
        score: scoreMax * 0.5,
        verdict: 'detached',
        hint: `命中术语「${hitTerm}」和逻辑词，但未引用题干相关场景线索，扣半分。`,
        reachedStep: 4,
      }
    }
  }

  // ========== 步骤 5：全部通过 ==========
  return {
    score: scoreMax,
    verdict: 'full',
    hint: `准确命中术语「${hitTerm}」并指出了错误动作。`,
    reachedStep: 5,
  }
}

// ---------- 汇总判分 ----------

export interface CaseQuestion {
  question_id: string
  source: string
  stem: string
  stem_anchors: string[]
  points: CasePoint[]
}

export interface PointFeedback extends MatchResult {
  point_id: string
  expected_score: number
}

export function scoreCase(
  userAnswer: string,
  question: CaseQuestion,
): {
  total: number
  max: number
  feedbacks: PointFeedback[]
} {
  const feedbacks: PointFeedback[] = question.points.map((p) => ({
    point_id: p.point_id,
    expected_score: p.score,
    ...scorePoint(userAnswer, p, question.stem_anchors),
  }))
  const total = feedbacks.reduce((s, f) => s + f.score, 0)
  const max = feedbacks.reduce((s, f) => s + f.expected_score, 0)
  return { total, max, feedbacks }
}
