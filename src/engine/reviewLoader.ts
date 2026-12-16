/**
 * reviewLoader —— 从 FSRS 到期卡反查题目内容
 *
 * StoredCard.id 的三种格式：
 *   choice:  "ch08-001"        → question_id → data/choice/
 *   case:    "point_xxx" 或 case question_id  → 在 data/case/ 中找到父题和对应 point
 *   chapter: "ch08"            → 章节整体（无单题内容，返回 kind='chapter'）
 */
import { getChoiceById, getQuestion } from '@/dataLoader'
import type { ChoiceQuestion } from '@/engine/choiceEngine'
import type { CaseQuestion, CasePoint } from '@/matcher/caseMatcher'

const ALL_CASE_IDS = ['2024-05-case1-q1', '2024-05-case2-q2', '2023-11-case3-q3', '2023-11-case4-q4', '2024-03-case5-q1']
const ALL_CASES: CaseQuestion[] = ALL_CASE_IDS.map((id) => getQuestion(id)).filter(Boolean) as CaseQuestion[]

export type LoadedReview =
  | { kind: 'choice'; question: ChoiceQuestion }
  | { kind: 'case'; caseQuestion: CaseQuestion; point: CasePoint }
  | { kind: 'chapter'; chapterId: string }

export function loadReviewCard(cardId: string, module: string): LoadedReview | null {
  // 1. choice
  const choice = getChoiceById(cardId)
  if (choice) return { kind: 'choice', question: choice }

  // 2a. point_xxx → 在所有 case 的 points 里找 exact 匹配
  if (cardId.startsWith('point_')) {
    for (const cq of ALL_CASES) {
      const pt = cq.points.find((p) => p.point_id === cardId)
      if (pt) return { kind: 'case', caseQuestion: cq, point: pt }
    }
  }

  // 2b. 直接是 case question_id → 取第一个 point 返回
  const directCase = ALL_CASES.find((cq) => cq.question_id === cardId)
  if (directCase && directCase.points.length > 0) {
    return { kind: 'case', caseQuestion: directCase, point: directCase.points[0] }
  }

  // 2c. caseId-pointId 格式
  for (const cq of ALL_CASES) {
    const prefix = cq.question_id + '-'
    if (cardId.startsWith(prefix)) {
      const suffix = cardId.slice(prefix.length)
      const pt = cq.points.find((p) => p.point_id === suffix || p.point_id === cardId)
      if (pt) return { kind: 'case', caseQuestion: cq, point: pt }
    }
  }

  // 3. chapter: chXX 格式
  if (/^ch\d{2}$/.test(cardId)) {
    return { kind: 'chapter', chapterId: cardId }
  }

  return null
}
