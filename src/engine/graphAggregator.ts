/**
 * graphAggregator —— 图谱错题聚合
 * 给定 fsrs_cards 列表，按章节统计错题数
 */
import * as store from '@/storage/localStore'

export interface ChapterErrorCount {
  chapterId: string
  count: number
  cardIds: string[]
}

/** 从 localStorage 读取 fsrs_cards，按章节聚合错题数 */
export function aggregateByChapter(cards: Array<{ id: string; module: string }>): ChapterErrorCount[] {
  const map = new Map<string, { count: number; ids: string[] }>()
  for (const c of cards) {
    // choice 题 id 为 ch08-001 格式，取前 4 位
    let ch: string | null = null
    if (c.module === 'choice') {
      const m = c.id.match(/^(ch\d{2})-/)
      if (m) ch = m[1]
    }
    if (!ch) continue
    const cur = map.get(ch) ?? { count: 0, ids: [] }
    cur.count += 1
    cur.ids.push(c.id)
    map.set(ch, cur)
  }
  return Array.from(map.entries())
    .map(([chapterId, v]) => ({ chapterId, count: v.count, cardIds: v.ids }))
    .sort((a, b) => b.count - a.count)
}

/** 直接读取 localStore fsrs_cards 并聚合 */
export function getChapterErrorCounts(): ChapterErrorCount[] {
  const cards = store.get<Array<{ id: string; module: string }>>('fsrs_cards', [])
  return aggregateByChapter(cards)
}
