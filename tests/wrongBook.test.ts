/**
 * 第 12 轮：wrongBook 错题本引擎测试
 * 共 5 条，目标把总测试从 57 提升到 62
 */
import { describe, it, expect, beforeEach } from 'vitest'
import * as store from '@/storage/localStore'
import {
  addWrongItem,
  getWrongItems,
  getWrongStats,
  markMastered,
  markUnmastered,
  removeWrongItem,
  recordReviewAttempt,
  recordChoiceWrongFromExam,
  migrateFromFsrsIfNeeded,
  type WrongItem,
} from '@/engine/wrongBook'
import { getRealExam } from '@/engine/realExam'
import type { ChoiceQuestion } from '@/engine/choiceEngine'

beforeEach(() => {
  store.clearAll()
})

// ---------- addWrongItem 去重累加 ----------
describe('wrongBook · addWrongItem 去重与累加', () => {
  const baseInput = () => ({
    module: 'choice' as const,
    question_id: 'ch08-001',
    chapter_id: 'ch08',
    source_type: 'chapter_practice' as const,
    source_id: 'ch08',
    stem_snapshot: '项目章程应由谁签署？…',
    question_snapshot: { question_id: 'ch08-001', stem: '项目章程应由谁签署' } as any,
    user_answer: 'A',
    correct_answer: 'B',
    explanation: '项目章程应由 PM 签署',
  })

  it('同 id 重复调用 → wrong_count 累加，不产生重复记录', () => {
    addWrongItem(baseInput())
    addWrongItem({ ...baseInput(), user_answer: 'C' })
    addWrongItem({ ...baseInput(), user_answer: 'D' })

    const all = getWrongItems({ status: 'all' })
    expect(all.length).toBe(1)                 // 不重复
    expect(all[0]!.wrong_count).toBe(3)        // 累加
    expect(all[0]!.user_answer).toBe('D')      // 最后一次覆盖
    expect(all[0]!.status).toBe('unmastered')  // 再次答错必回退
  })

  it('不同 id 独立记录', () => {
    addWrongItem(baseInput())
    addWrongItem({ ...baseInput(), question_id: 'ch08-002', stem_snapshot: 'WBS 是什么' })

    const all = getWrongItems({ status: 'all' })
    expect(all.length).toBe(2)
  })

  it('新增时 first_wrong_at = last_wrong_at', () => {
    const item = addWrongItem(baseInput())
    expect(item.first_wrong_at).toBe(item.last_wrong_at)
    expect(item.review_count).toBe(0)
  })
})

// ---------- 状态流转 ----------
describe('wrongBook · 状态流转', () => {
  const makeItem = (): WrongItem => {
    return addWrongItem({
      module: 'choice',
      question_id: 'ch01-001',
      chapter_id: 'ch01',
      source_type: 'chapter_practice',
      source_id: 'ch01',
      stem_snapshot: '信息化发展阶段…',
      question_snapshot: {} as any,
      user_answer: 'A',
      correct_answer: 'B',
      explanation: '解析',
    })
  }

  it('markMastered → mastered；markUnmastered → 回退 unmastered', () => {
    const item = makeItem()
    expect(item.status).toBe('unmastered')

    markMastered(item.id)
    let now = getWrongItems({ status: 'all' })[0]!
    expect(now.status).toBe('mastered')
    expect(now.review_count).toBeGreaterThanOrEqual(1)

    markUnmastered(item.id)
    now = getWrongItems({ status: 'all' })[0]!
    expect(now.status).toBe('unmastered')
  })

  it('removeWrongItem → 从列表消失', () => {
    const item = makeItem()
    removeWrongItem(item.id)
    const all = getWrongItems({ status: 'all' })
    expect(all.length).toBe(0)
  })

  it('recordReviewAttempt 正确 → 只增 review_count；错误 → wrong_count+1 + 回退 unmastered', () => {
    const item = makeItem()

    recordReviewAttempt(item.id, true)
    let now = getWrongItems({ status: 'all' })[0]!
    expect(now.review_count).toBe(1)

    recordReviewAttempt(item.id, false)
    now = getWrongItems({ status: 'all' })[0]!
    expect(now.wrong_count).toBe(2)
    expect(now.status).toBe('unmastered')
    expect(now.review_count).toBe(2)
  })
})

// ---------- getWrongStats ----------
describe('wrongBook · getWrongStats 统计', () => {
  it('混合数据下统计正确', () => {
    // 3 choice 未掌握 + 1 choice mastered + 1 case 未掌握
    addWrongItem({
      module: 'choice', question_id: 'ch08-001', chapter_id: 'ch08',
      source_type: 'chapter_practice', source_id: 'ch08',
      stem_snapshot: 'Q1', question_snapshot: {} as any,
      user_answer: 'A', correct_answer: 'B', explanation: 'E',
    })
    addWrongItem({
      module: 'choice', question_id: 'ch08-002', chapter_id: 'ch08',
      source_type: 'real_exam', source_id: '2024-05',
      stem_snapshot: 'Q2', question_snapshot: {} as any,
      user_answer: 'C', correct_answer: 'D', explanation: 'E',
    })
    addWrongItem({
      module: 'choice', question_id: 'ch01-001', chapter_id: 'ch01',
      source_type: 'review', source_id: 'ch01-001',
      stem_snapshot: 'Q3', question_snapshot: {} as any,
      user_answer: 'A', correct_answer: 'B', explanation: 'E',
    })
    const masteredId = addWrongItem({
      module: 'choice', question_id: 'ch02-001', chapter_id: 'ch02',
      source_type: 'mock_exam', source_id: 'mock-001',
      stem_snapshot: 'Q4', question_snapshot: {} as any,
      user_answer: 'A', correct_answer: 'B', explanation: 'E',
    }).id
    markMastered(masteredId)

    addWrongItem({
      module: 'case', question_id: 'case-001', point_id: 'pt1', chapter_id: 'other',
      source_type: 'case_practice', source_id: 'case-001',
      stem_snapshot: 'Case Q1', question_snapshot: {} as any,
      user_answer: '我的回答', correct_answer: '核心术语', explanation: '判据',
    })

    const stats = getWrongStats()
    expect(stats.total).toBe(5)
    expect(stats.unmastered).toBe(4)
    expect(stats.mastered).toBe(1)
    expect(stats.byModule.choice).toBe(4)
    expect(stats.byModule.case).toBe(1)
    expect(stats.byChapter['ch08']).toBe(2)  // 未掌握
    expect(stats.byChapter['ch01']).toBe(1)
    expect(stats.byChapter['ch02']).toBeUndefined()  // mastered 不计入 byChapter
    expect(stats.bySource['chapter_practice']).toBe(1)
    expect(stats.bySource['real_exam']).toBe(1)
    expect(stats.bySource['review']).toBe(1)
    expect(stats.bySource['mock_exam']).toBe(1)
    expect(stats.bySource['case_practice']).toBe(1)
  })

  it('空库 → 全零', () => {
    const stats = getWrongStats()
    expect(stats.total).toBe(0)
    expect(stats.unmastered).toBe(0)
    expect(stats.mastered).toBe(0)
  })
})

// ---------- recordChoiceWrongFromExam ----------
describe('wrongBook · recordChoiceWrongFromExam 从真题筛错题入库', () => {
  it('对真实真题 2024-05：全答错误 → 批量入库；全答正确 → 不入', () => {
    const exam = getRealExam('2024-05')
    const choices = exam.sections.find((s) => s.type === 'choice')?.questions as ChoiceQuestion[]
    expect(choices.length).toBeGreaterThan(0)

    // 全答正确 → 0 条
    const allCorrect: Record<string, string> = {}
    for (const q of choices) allCorrect[q.question_id] = q.answer
    const zero = recordChoiceWrongFromExam({ examId: '2024-05', mode: 'real', answers: allCorrect })
    expect(zero).toBe(0)

    // 全答 "A" → 入库所有答错的（绝大多数）
    const allA: Record<string, string> = {}
    for (const q of choices) allA[q.question_id] = 'A'
    const n = recordChoiceWrongFromExam({ examId: '2024-05', mode: 'real', answers: allA })
    expect(n).toBeGreaterThan(5)  // 至少有 6 道题答案不是 A
    const items = getWrongItems({ source_type: 'real_exam' })
    expect(items.length).toBe(n)
    expect(items[0]!.source_id).toBe('2024-05')
  })

  it('对不存在的 examId → 安全返回 0 条（不抛错）', () => {
    const n = recordChoiceWrongFromExam({ examId: 'nonexistent-9999', mode: 'real', answers: {} })
    expect(n).toBe(0)
  })
})

// ---------- migrateFromFsrsIfNeeded ----------
describe('wrongBook · migrateFromFsrsIfNeeded', () => {
  it('wrong_book 已有数据 → 不迁移（返回 0）', () => {
    addWrongItem({
      module: 'choice', question_id: 'ch08-001', chapter_id: 'ch08',
      source_type: 'chapter_practice', source_id: 'ch08',
      stem_snapshot: 'Q', question_snapshot: {} as any,
      user_answer: 'A', correct_answer: 'B', explanation: 'E',
    })
    const n = migrateFromFsrsIfNeeded()
    expect(n).toBe(0)
  })

  it('wrong_book 空 + fsrs_cards 空 → 安全返回 0（不抛错）', () => {
    const n = migrateFromFsrsIfNeeded()
    expect(n).toBe(0)
  })

  it('wrong_book 空 + fsrs_cards 有但无 question_snapshot → 安全跳过不抛错', () => {
    store.set('fsrs_cards', [
      { id: 'card-1', questionId: 'ch08-001', module: 'choice', rating: 0 },
    ])
    const n = migrateFromFsrsIfNeeded()
    expect(n).toBe(0)  // 跳过（无 snapshot）
    const items = getWrongItems()
    expect(items.length).toBe(0)
  })
})

// ---------- getWrongItems 过滤 ----------
describe('wrongBook · getWrongItems 过滤', () => {
  it('按 module / chapter_id / source_type / status 组合过滤正确', () => {
    addWrongItem({
      module: 'choice', question_id: 'ch08-001', chapter_id: 'ch08',
      source_type: 'chapter_practice', source_id: 'ch08',
      stem_snapshot: 'Q1', question_snapshot: {} as any,
      user_answer: 'A', correct_answer: 'B', explanation: 'E',
    })
    addWrongItem({
      module: 'case', question_id: 'case-001', point_id: 'pt1', chapter_id: 'ch08',
      source_type: 'case_practice', source_id: 'case-001',
      stem_snapshot: 'Case', question_snapshot: {} as any,
      user_answer: 'ans', correct_answer: 'key', explanation: 'hint',
    })
    addWrongItem({
      module: 'choice', question_id: 'ch01-001', chapter_id: 'ch01',
      source_type: 'review', source_id: 'ch01-001',
      stem_snapshot: 'Q2', question_snapshot: {} as any,
      user_answer: 'C', correct_answer: 'D', explanation: 'E',
    })

    expect(getWrongItems({ module: 'choice' }).length).toBe(2)
    expect(getWrongItems({ module: 'case' }).length).toBe(1)
    expect(getWrongItems({ chapter_id: 'ch08' }).length).toBe(2)
    expect(getWrongItems({ source_type: 'review' }).length).toBe(1)
    expect(getWrongItems({ status: 'unmastered' }).length).toBe(3)
    expect(getWrongItems({ status: 'mastered' }).length).toBe(0)

    const masterId = addWrongItem({
      module: 'choice', question_id: 'ch01-002', chapter_id: 'ch01',
      source_type: 'review', source_id: 'ch01-002',
      stem_snapshot: 'Q3', question_snapshot: {} as any,
      user_answer: 'C', correct_answer: 'D', explanation: 'E',
    }).id
    markMastered(masterId)
    expect(getWrongItems({ status: 'mastered' }).length).toBe(1)
    expect(getWrongItems({ status: 'all' }).length).toBe(4)
  })

  it('按 last_wrong_at 倒序（默认）', async () => {
    const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms))

    addWrongItem({
      module: 'choice', question_id: 'ch01-001', chapter_id: 'ch01',
      source_type: 'chapter_practice', source_id: 'ch01',
      stem_snapshot: 'A', question_snapshot: {} as any,
      user_answer: 'A', correct_answer: 'B', explanation: 'E',
    })
    await sleep(10)
    addWrongItem({
      module: 'choice', question_id: 'ch02-001', chapter_id: 'ch02',
      source_type: 'chapter_practice', source_id: 'ch02',
      stem_snapshot: 'B', question_snapshot: {} as any,
      user_answer: 'A', correct_answer: 'B', explanation: 'E',
    })
    await sleep(10)
    // ch01-001 再次答错 → last_wrong_at 更新为最新
    addWrongItem({
      module: 'choice', question_id: 'ch01-001', chapter_id: 'ch01',
      source_type: 'chapter_practice', source_id: 'ch01',
      stem_snapshot: 'A again', question_snapshot: {} as any,
      user_answer: 'X', correct_answer: 'Y', explanation: 'E2',
    })

    const items = getWrongItems()
    // items[0] 应该是 ch01-001（last_wrong_at 最新）
    expect(items.length).toBe(2)
    expect(items[0]!.question_id).toBe('ch01-001')
    expect(items[1]!.question_id).toBe('ch02-001')
    // 且 wrong_count=2（累加）
    expect(items[0]!.wrong_count).toBe(2)
  })
})
