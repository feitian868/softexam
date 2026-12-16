/**
 * scheduler —— ts-fsrs 封装层
 * 使用 ts-fsrs 6.x 的 legacy API（fsrs() 工厂 → .next(card, now, grade)）。
 *
 * 业务评分映射：
 *   0(Again) → Rating.Again(1)
 *   1(Hard)  → Rating.Hard(2)
 *   2(Good)  → Rating.Good(3)
 *   3(Easy)  → Rating.Easy(4)
 */
import { fsrs, Rating, createEmptyCard } from 'ts-fsrs'
import * as store from '@/storage/localStore'

export type FSRSModule = 'choice' | 'case' | 'calc'

export interface StoredCard {
  id: string
  module: FSRSModule
  card: Record<string, unknown>   // legacy Card 形状
  lastVerdict: string
  lastReviewedAt: string
}

const STORAGE_KEY = 'fsrs_cards'

/** 业务评分 → ts-fsrs Rating */
function mapRating(rating: 0 | 1 | 2 | 3): Rating {
  switch (rating) {
    case 0: return Rating.Again
    case 1: return Rating.Hard
    case 2: return Rating.Good
    case 3: return Rating.Easy
  }
}

function loadAll(): StoredCard[] {
  return store.get<StoredCard[]>(STORAGE_KEY, [])
}
function saveAll(cards: StoredCard[]): void {
  store.set(STORAGE_KEY, cards)
}
function findIndex(id: string, module: FSRSModule): number {
  return loadAll().findIndex((c) => c.id === id && c.module === module)
}

/** 新建一张空卡（仅内存，不持久化） */
export function initCard(id: string, module: FSRSModule, now?: Date): StoredCard {
  const nowTime = now ?? new Date()
  const card = createEmptyCard(nowTime) as unknown as Record<string, unknown>
  return {
    id,
    module,
    card,
    lastVerdict: 'new',
    lastReviewedAt: nowTime.toISOString(),
  }
}

/**
 * 业务评复习，持久化更新后的卡片。
 * 答对(rating>=2)但未建过卡 → 不入队列（注释：避免"做对了还得复习"心理负担）。
 */
export function reviewCard(
  id: string,
  module: FSRSModule,
  rating: 0 | 1 | 2 | 3,
  now?: Date,
): StoredCard | null {
  if (rating >= 2 && findIndex(id, module) === -1) return null

  const nowTime = now ?? new Date()
  const allCards = loadAll()
  const idx = allCards.findIndex((c) => c.id === id && c.module === module)

  let stored: StoredCard
  if (idx === -1) {
    stored = initCard(id, module, nowTime)
  } else {
    stored = allCards[idx]
  }

  // 构造 legacy Card
  const cardInput: any = {
    due: new Date(stored.card.due as string | number),
    stability: (stored.card.stability as number) ?? 0,
    difficulty: (stored.card.difficulty as number) ?? 0,
    scheduled_days: (stored.card.scheduled_days as number) ?? 0,
    reps: (stored.card.reps as number) ?? 0,
    lapses: (stored.card.lapses as number) ?? 0,
    learning_steps: (stored.card.learning_steps as number) ?? 0,
    state: (stored.card.state as number) ?? 0,
    last_review: stored.card.last_review
      ? new Date(stored.card.last_review as string | number)
      : undefined,
  }

  const fsrsInstance = fsrs()
  const ratingVal = mapRating(rating) as 1 | 2 | 3 | 4
  const result = fsrsInstance.next(cardInput, nowTime, ratingVal)

  const verdict = rating === 0 ? 'wrong' : rating === 1 ? 'hard' : rating === 2 ? 'good' : 'easy'
  const updated: StoredCard = {
    id,
    module,
    card: {
      ...result.card,
      due: (result.card as any).due instanceof Date ? (result.card as any).due.toISOString() : (result.card as any).due,
      last_review: (result.card as any).last_review
        ? ((result.card as any).last_review instanceof Date ? (result.card as any).last_review.toISOString() : (result.card as any).last_review)
        : undefined,
    },
    lastVerdict: verdict,
    lastReviewedAt: nowTime.toISOString(),
  }

  if (idx === -1) allCards.push(updated)
  else allCards[idx] = updated
  saveAll(allCards)
  return updated
}

/** 获取已到期卡片 */
export function getDueCards(module?: FSRSModule, now?: Date): StoredCard[] {
  const nowTime = now ?? new Date()
  return loadAll()
    .filter((c) => !module || c.module === module)
    .filter((c) => new Date(c.card.due as string) <= nowTime)
    .sort((a, b) => new Date(a.card.due as string).getTime() - new Date(b.card.due as string).getTime())
}

/** 全部卡片（供测试） */
export function getAllCards(): StoredCard[] { return loadAll() }

/** 清空（供测试） */
export function clearAllCards(): void { saveAll([]) }
