import { useState, useMemo } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { getDueCards, reviewCard, type StoredCard } from '@/srs/scheduler'
import { getChoiceById } from '@/dataLoader'
import type { ChoiceQuestion } from '@/engine/choiceEngine'
import { gradeChoice } from '@/engine/choiceEngine'
import { addWrongItem } from '@/engine/wrongBook'

type Rating = 0 | 1 | 2 | 3 // Again | Hard | Good | Easy

const RATING_LABEL: Record<Rating, { label: string; color: string }> = {
  0: { label: '重学 Again', color: 'bg-red-600 text-white hover:bg-red-700' },
  1: { label: '困难 Hard', color: 'bg-orange-500 text-white hover:bg-orange-600' },
  2: { label: '良好 Good', color: 'bg-indigo-600 text-white hover:bg-indigo-700' },
  3: { label: '简单 Easy', color: 'bg-green-600 text-white hover:bg-green-700' },
}

export default function ReviewPage() {
  const navigate = useNavigate()
  const initialDue = useMemo(() => getDueCards(), [])
  const [queue, setQueue] = useState<StoredCard[]>(initialDue)
  const [idx, setIdx] = useState(0)
  const [answers, setAnswers] = useState<Record<string, string>>({})
  const [revealed, setRevealed] = useState<Record<string, boolean>>({})
  const [doneIds, setDoneIds] = useState<Record<string, Rating>>({})
  const [finished, setFinished] = useState(initialDue.length === 0)

  const current = queue[idx]

  // 队列空了
  if (queue.length === 0) {
    return (
      <div className="p-8 text-center bg-white rounded-xl shadow-sm border border-gray-200">
        <div className="text-3xl mb-2">✨</div>
        <p className="text-gray-600 font-medium mb-1">今日无到期复习</p>
        <p className="text-xs text-gray-400 mb-4">去做章节练习或真题吧</p>
        <Link to="/" className="text-indigo-600 hover:underline text-sm">← 返回今日页</Link>
      </div>
    )
  }

  // 完成总结
  if (finished) {
    const ratings = Object.values(doneIds)
    const again = ratings.filter((r) => r === 0).length
    const hard = ratings.filter((r) => r === 1).length
    const good = ratings.filter((r) => r === 2).length
    const easy = ratings.filter((r) => r === 3).length
    return (
      <div className="p-6 bg-white rounded-xl shadow-sm border border-gray-200 max-w-md mx-auto">
        <div className="text-center mb-5">
          <div className="text-4xl mb-2">🎉</div>
          <h3 className="font-bold text-gray-900">今日复习完成！</h3>
          <p className="text-xs text-gray-500 mt-1">共 {ratings.length} 张卡片</p>
        </div>
        <div className="grid grid-cols-4 gap-2 mb-5 text-center text-xs">
          <div className="p-2 rounded bg-red-50 text-red-700">
            <div className="font-bold text-lg">{again}</div>重学
          </div>
          <div className="p-2 rounded bg-orange-50 text-orange-700">
            <div className="font-bold text-lg">{hard}</div>困难
          </div>
          <div className="p-2 rounded bg-indigo-50 text-indigo-700">
            <div className="font-bold text-lg">{good}</div>良好
          </div>
          <div className="p-2 rounded bg-green-50 text-green-700">
            <div className="font-bold text-lg">{easy}</div>简单
          </div>
        </div>
        <Link
          to="/"
          className="block text-center px-4 py-2 bg-indigo-600 text-white rounded-lg hover:bg-indigo-700 text-sm font-medium"
        >
          返回今日页 →
        </Link>
      </div>
    )
  }

  const cardId = current!.id
  const isRevealed = revealed[cardId] ?? false
  const userAnswer = answers[cardId] ?? ''
  const question: ChoiceQuestion | undefined = getChoiceById(cardId)

  function handleReveal() {
    setRevealed((p) => ({ ...p, [cardId]: true }))
  }

  function handleRate(rating: Rating) {
    // 判分：选择题的话，根据 gradeChoice 结果自动覆盖 rating（Again/Good）
    let finalRating = rating
    if (question) {
      const g = gradeChoice(question, userAnswer)
      // 如果用户选了"手动"评分，但答案明显对/错，以判分为准
      if (g.correct && rating === 0) finalRating = 2
      if (!g.correct && rating >= 2) finalRating = 1

      // 错题本埋点：复习中答错的题记录
      if (!g.correct) {
        addWrongItem({
          module: 'choice',
          question_id: question.question_id,
          chapter_id: question.chapter_id,
          source_type: 'review',
          source_id: question.question_id,
          stem_snapshot: question.stem,
          question_snapshot: question,
          user_answer: userAnswer,
          correct_answer: question.answer,
          explanation: question.explanation,
        })
      }
    }
    reviewCard(current!.id, current!.module, finalRating)
    setDoneIds((p) => ({ ...p, [cardId]: finalRating }))
    // 下一题
    if (idx + 1 >= queue.length) {
      setFinished(true)
    } else {
      setIdx(idx + 1)
      setRevealed({})
      setAnswers({})
    }
  }

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between text-sm">
        <Link to="/" className="text-indigo-600 hover:underline">← 返回今日页</Link>
        <span className="text-gray-500">
          复习进度 {idx + 1} / {queue.length}
        </span>
      </div>

      {/* 进度条 */}
      <div className="h-1.5 w-full bg-gray-100 rounded-full overflow-hidden">
        <div
          className="h-full bg-indigo-500 transition-all"
          style={{ width: `${(idx / queue.length) * 100}%` }}
        />
      </div>

      {/* 选择题视图 */}
      {question ? (
        <section className="bg-white rounded-xl shadow-sm border border-gray-200 p-5">
          <div className="flex gap-2 mb-3">
            <span className={`text-xs px-2 py-0.5 rounded ${question.type === 'single' ? 'bg-blue-100 text-blue-700' : 'bg-orange-100 text-orange-700'}`}>
              {question.type === 'single' ? '单选' : '多选'}
            </span>
            <span className="text-xs text-gray-400 self-center">知识点：{question.knowledge_point}</span>
            <span className="ml-auto text-xs text-gray-400 font-mono">{cardId}</span>
          </div>
          <p className="text-gray-900 text-base font-medium leading-relaxed mb-5">{question.stem}</p>

          <div className="space-y-2">
            {question.options.map((opt) => {
              const letter = opt.charAt(0)
              const isSingle = question.type === 'single'
              const checked = isSingle ? userAnswer === letter : userAnswer.includes(letter)
              const showCorrect = isRevealed
              const isCorrectLetter = showCorrect && question.answer.toUpperCase().includes(letter)
              const isUserWrong = showCorrect && checked && !isCorrectLetter

              return (
                <label
                  key={opt}
                  className={`flex items-center gap-3 p-3 border rounded-lg cursor-pointer transition-all ${
                    isCorrectLetter ? 'border-green-500 bg-green-50 ring-1 ring-green-300'
                    : isUserWrong ? 'border-red-500 bg-red-50 ring-1 ring-red-300'
                    : checked ? 'border-indigo-500 bg-indigo-50 ring-1 ring-indigo-300'
                    : 'border-gray-200 hover:bg-gray-50'
                  } ${isRevealed ? 'cursor-default' : ''}`}
                >
                  <input
                    type={isSingle ? 'radio' : 'checkbox'}
                    name={`rev-${cardId}`}
                    checked={checked}
                    disabled={isRevealed}
                    onChange={() => {
                      if (isSingle) {
                        setAnswers((p) => ({ ...p, [cardId]: letter }))
                      } else {
                        const cur = userAnswer.split('')
                        const i = cur.indexOf(letter)
                        if (i >= 0) cur.splice(i, 1)
                        else cur.push(letter)
                        cur.sort()
                        setAnswers((p) => ({ ...p, [cardId]: cur.join('') }))
                      }
                    }}
                    className="accent-indigo-600"
                  />
                  <span>{opt}</span>
                  {isCorrectLetter && <span className="ml-auto text-xs text-green-700 font-medium">✓ 正确</span>}
                  {isUserWrong && <span className="ml-auto text-xs text-red-700 font-medium">✗ 你的选择</span>}
                </label>
              )
            })}
          </div>

          {/* 答案与解析 */}
          {isRevealed && (
            <div className="mt-4 p-3 bg-gray-50 rounded border border-gray-100 text-xs space-y-0.5">
              <div><span className="font-medium text-gray-700">你的答案：</span>{userAnswer || '（未作答）'}</div>
              <div><span className="font-medium text-gray-700">正确答案：</span>{question.answer.toUpperCase()}</div>
              <div><span className="font-medium text-gray-700">解析：</span>{question.explanation}</div>
            </div>
          )}

          {/* 按钮区 */}
          <div className="mt-5 flex items-center gap-2">
            {!isRevealed ? (
              <button
                onClick={handleReveal}
                disabled={!userAnswer}
                className="flex-1 px-4 py-2.5 bg-indigo-600 text-white rounded-lg hover:bg-indigo-700 disabled:opacity-40 disabled:cursor-not-allowed text-sm font-medium"
              >
                提交并查看答案
              </button>
            ) : (
              <div className="w-full grid grid-cols-4 gap-2">
                {([0, 1, 2, 3] as Rating[]).map((r) => (
                  <button
                    key={r}
                    onClick={() => handleRate(r)}
                    className={`px-2 py-2.5 rounded-lg text-xs font-medium transition ${RATING_LABEL[r].color}`}
                  >
                    {RATING_LABEL[r].label}
                  </button>
                ))}
              </div>
            )}
          </div>
        </section>
      ) : (
        <section className="bg-white rounded-xl shadow-sm border border-gray-200 p-6 text-center">
          <div className="text-sm text-gray-500">
            卡片 {cardId} 对应的选择题已被清理（题库变动），自动标记为 Good
          </div>
          <button
            onClick={() => handleRate(2)}
            className="mt-4 px-4 py-2 bg-indigo-600 text-white rounded-lg hover:bg-indigo-700 text-sm"
          >
            跳过 →
          </button>
        </section>
      )}
    </div>
  )
}
