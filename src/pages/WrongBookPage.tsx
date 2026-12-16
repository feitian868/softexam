/**
 * WrongBookPage —— 错题本专区
 * 路由: /wrong
 *
 * 功能：
 *  1. 统计卡 + 筛选栏
 *  2. 错题列表：题干摘要 / 答案对比 / 错误次数 / 就地重做
 *  3. 标记已掌握 / 移出错题本（二次确认）
 *  4. 批量重做（简化版）
 *  5. 首次加载调用 migrateFromFsrsIfNeeded
 */
import { useState, useEffect, useMemo } from 'react'
import { Link } from 'react-router-dom'
import {
  getWrongItems,
  getWrongStats,
  addWrongItem,
  markMastered,
  markUnmastered,
  removeWrongItem,
  recordReviewAttempt,
  migrateFromFsrsIfNeeded,
  type WrongItem,
  type WrongModule,
  type WrongSourceType,
  type WrongStatus,
} from '@/engine/wrongBook'
import { gradeChoice, type ChoiceQuestion } from '@/engine/choiceEngine'
import { scorePoint, type CasePoint } from '@/matcher/caseMatcher'

const MODULE_LABEL: Record<string, string> = {
  all: '全部',
  choice: '选择题',
  case: '案例题',
}

const SOURCE_LABEL: Record<string, string> = {
  all: '全部',
  chapter_practice: '章节练习',
  real_exam: '真题',
  mock_exam: '模拟考',
  case_practice: '找茬练习',
  review: '复习队列',
}

const STATUS_LABEL: Record<string, string> = {
  all: '全部',
  unmastered: '未掌握',
  mastered: '已掌握',
}

const SOURCE_COLOR: Record<string, string> = {
  chapter_practice: 'bg-blue-100 text-blue-700',
  real_exam: 'bg-green-100 text-green-700',
  mock_exam: 'bg-purple-100 text-purple-700',
  case_practice: 'bg-orange-100 text-orange-700',
  review: 'bg-gray-100 text-gray-700',
}

function formatDate(iso: string): string {
  if (!iso) return '-'
  try {
    const d = new Date(iso)
    const pad = (n: number) => n.toString().padStart(2, '0')
    return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}`
  } catch {
    return iso
  }
}

export default function WrongBookPage() {
  // 首屏迁移
  useEffect(() => {
    try { migrateFromFsrsIfNeeded() } catch { /* ignore */ }
  }, [])

  // 状态
  const [module, setModule] = useState<'all' | WrongModule>('all')
  const [chapterId, setChapterId] = useState<string>('all')
  const [sourceType, setSourceType] = useState<'all' | WrongSourceType>('all')
  const [status, setStatus] = useState<'all' | WrongStatus>('unmastered')  // 默认：未掌握
  const [sortBy, setSortBy] = useState<'recent' | 'freq'>('recent')
  const [expandedId, setExpandedId] = useState<string | null>(null)

  // 列表 + 刷新（每次 key 变化时重新取）
  const [refreshKey, setRefreshKey] = useState(0)

  const stats = useMemo(() => getWrongStats(), [refreshKey])

  const allItems = useMemo(
    () => getWrongItems({ module, chapter_id: chapterId, source_type: sourceType, status }),
    [module, chapterId, sourceType, status, refreshKey],
  )

  const items = useMemo(() => {
    const arr = [...allItems]
    if (sortBy === 'freq') {
      arr.sort((a, b) => b.wrong_count - a.wrong_count)
    }
    return arr
  }, [allItems, sortBy])

  const chapterIds = Object.keys(stats.byChapter).sort()
  const canBulk = items.length > 0

  function handleRefresh() {
    setRefreshKey((k) => k + 1)
    setExpandedId(null)
  }

  return (
    <div className="space-y-5">
      <div className="flex items-center gap-2 text-sm">
        <Link to="/" className="text-indigo-600 hover:underline">← 返回今日页</Link>
      </div>

      {/* ===== 统计区 ===== */}
      <section className="bg-white rounded-xl shadow-sm border border-gray-200 p-4">
        <div className="flex items-center justify-between mb-3">
          <h2 className="font-bold text-gray-900">📒 错题本</h2>
          <button
            onClick={handleRefresh}
            className="text-xs text-gray-500 hover:text-indigo-600"
          >
            ↻ 刷新
          </button>
        </div>
        <div className="grid grid-cols-4 gap-3 text-center">
          <StatCard label="总错题" value={stats.total} color="bg-gray-50 text-gray-800" />
          <StatCard label="未掌握" value={stats.unmastered} color="bg-red-50 text-red-700" />
          <StatCard label="已掌握" value={stats.mastered} color="bg-green-50 text-green-700" />
          <StatCard label="选择/案例" value={`${stats.byModule.choice}/${stats.byModule.case}`} color="bg-indigo-50 text-indigo-700" />
        </div>

        {/* 章节标签 */}
        {chapterIds.length > 0 && (
          <div className="mt-3 pt-3 border-t border-gray-100">
            <div className="text-xs text-gray-500 mb-1">错题集中的章节（未掌握）：</div>
            <div className="flex flex-wrap gap-1">
              {chapterIds.slice(0, 8).map((cid) => (
                <button
                  key={cid}
                  onClick={() => setChapterId(chapterId === cid ? 'all' : cid)}
                  className={`text-xs px-2 py-0.5 rounded border transition-colors ${
                    chapterId === cid
                      ? 'bg-indigo-600 text-white border-indigo-600'
                      : 'bg-white text-gray-600 border-gray-200 hover:bg-gray-50'
                  }`}
                >
                  {cid} ({stats.byChapter[cid]})
                </button>
              ))}
              {chapterIds.length > 8 && <span className="text-xs text-gray-400 self-center">+{chapterIds.length - 8}…</span>}
              {chapterId !== 'all' && (
                <button
                  onClick={() => setChapterId('all')}
                  className="text-xs text-gray-400 hover:text-red-500 ml-1"
                >
                  × 清除
                </button>
              )}
            </div>
          </div>
        )}
      </section>

      {/* ===== 筛选栏 ===== */}
      <section className="bg-white rounded-xl shadow-sm border border-gray-200 p-3">
        <div className="flex flex-wrap items-center gap-2 text-sm">
          <span className="text-gray-500 text-xs">模块</span>
          <FilterChips options={['all', 'choice', 'case']} labels={MODULE_LABEL} value={module} onChange={(v) => setModule(v as any)} />
          <span className="text-gray-500 text-xs ml-2">来源</span>
          <FilterChips
            options={['all', 'chapter_practice', 'real_exam', 'mock_exam', 'case_practice', 'review']}
            labels={SOURCE_LABEL}
            value={sourceType}
            onChange={(v) => setSourceType(v as any)}
          />
          <span className="text-gray-500 text-xs ml-2">状态</span>
          <FilterChips options={['all', 'unmastered', 'mastered']} labels={STATUS_LABEL} value={status} onChange={(v) => setStatus(v as any)} />
          <span className="text-gray-500 text-xs ml-2">排序</span>
          <FilterChips
            options={['recent', 'freq']}
            labels={{ recent: '最近错误', freq: '错误次数' } as any}
            value={sortBy}
            onChange={(v) => setSortBy(v as any)}
          />
          {canBulk && (
            <button
              onClick={() => { /* 简化：先只支持就地重做，批量按钮留空 */ }}
              className="ml-auto px-3 py-1.5 bg-indigo-600 text-white rounded-lg hover:bg-indigo-700 text-xs font-medium disabled:opacity-50"
              disabled
              title="批量重做（后续扩展）"
            >
              开始重做当前错题
            </button>
          )}
        </div>
      </section>

      {/* ===== 空状态 ===== */}
      {items.length === 0 && (
        <section className="bg-white rounded-xl shadow-sm border border-gray-200 p-12 text-center">
          <div className="text-4xl mb-3">✨</div>
          <p className="text-gray-600 font-medium mb-1">暂无错题记录</p>
          <p className="text-xs text-gray-400">
            {status === 'unmastered'
              ? '继续保持！做错的题会自动收集到这里'
              : '去章节练习或真题专区答题吧'}
          </p>
          {status !== 'unmastered' && (
            <button
              onClick={() => setStatus('unmastered')}
              className="mt-3 px-4 py-2 bg-indigo-600 text-white rounded-lg hover:bg-indigo-700 text-sm"
            >
              查看未掌握
            </button>
          )}
        </section>
      )}

      {/* ===== 错题列表 ===== */}
      {items.length > 0 && (
        <section className="space-y-3">
          <div className="text-xs text-gray-500 mb-1">
            共 {items.length} 道题（筛选后）
          </div>
          {items.map((it) => (
            <WrongCard
              key={it.id}
              item={it}
              expanded={expandedId === it.id}
              onToggleExpand={() => setExpandedId(expandedId === it.id ? null : it.id)}
              onRefresh={handleRefresh}
              sourceColor={SOURCE_COLOR[it.source_type] ?? 'bg-gray-100 text-gray-700'}
            />
          ))}
        </section>
      )}
    </div>
  )
}

// ---------- 子组件 ----------

function StatCard({ label, value, color }: { label: string; value: number | string; color: string }) {
  return (
    <div className={`rounded-lg p-3 ${color}`}>
      <div className="text-xl font-bold">{value}</div>
      <div className="text-xs opacity-75 mt-0.5">{label}</div>
    </div>
  )
}

function FilterChips({
  options,
  labels,
  value,
  onChange,
}: {
  options: string[]
  labels: Record<string, string>
  value: string
  onChange: (v: string) => void
}) {
  return (
    <div className="flex gap-1">
      {options.map((opt) => (
        <button
          key={opt}
          onClick={() => onChange(opt)}
          className={`text-xs px-2 py-0.5 rounded border transition-colors ${
            value === opt
              ? 'bg-indigo-600 text-white border-indigo-600'
              : 'bg-white text-gray-600 border-gray-200 hover:bg-gray-50'
          }`}
        >
          {labels[opt]}
        </button>
      ))}
    </div>
  )
}

function WrongCard({
  item,
  expanded,
  onToggleExpand,
  onRefresh,
  sourceColor,
}: {
  item: WrongItem
  expanded: boolean
  onToggleExpand: () => void
  onRefresh: () => void
  sourceColor: string
}) {
  const [confirmRemove, setConfirmRemove] = useState(false)
  const [practiceResult, setPracticeResult] = useState<null | { correct: boolean; answer: string; expected: string; explanation: string; verdict?: string }>(null)
  const [practiceAnswer, setPracticeAnswer] = useState('')

  function handleToggleMastered() {
    if (item.status === 'mastered') markUnmastered(item.id)
    else markMastered(item.id)
    onRefresh()
  }

  function handleRemove() {
    removeWrongItem(item.id)
    setConfirmRemove(false)
    onRefresh()
  }

  // 就地重做 —— 选择题
  function submitChoicePractice() {
    const snap = item.question_snapshot as ChoiceQuestion | undefined
    if (!snap) return
    const res = gradeChoice(snap, practiceAnswer)
    setPracticeResult({
      correct: res.correct,
      answer: practiceAnswer,
      expected: res.expected,
      explanation: res.explanation,
    })
    recordReviewAttempt(item.id, res.correct)
  }

  // 就地重做 —— 案例题
  function submitCasePractice() {
    const snap = item.question_snapshot as { point?: CasePoint; question?: any } | undefined
    const point = snap?.point as CasePoint | undefined
    const stemAnchors = snap?.question?.stem_anchors ?? []
    if (!point) return
    const res = scorePoint(practiceAnswer, point, stemAnchors)
    setPracticeResult({
      correct: res.verdict === 'full',
      answer: practiceAnswer,
      expected: point.core_terms.join('/'),
      explanation: `${point.error_type ?? ''} · 判据：${res.score}/${point.score}`,
      verdict: res.verdict,
    })
    recordReviewAttempt(item.id, res.verdict === 'full')
  }

  return (
    <div className={`bg-white rounded-xl shadow-sm border-2 p-4 ${
      item.status === 'mastered' ? 'border-green-200 opacity-80' : 'border-gray-200'
    }`}>
      {/* 头部：标签 + 来源 + 章节 */}
      <div className="flex items-center gap-1.5 mb-2 flex-wrap">
        <span className={`text-xs px-2 py-0.5 rounded ${item.module === 'case' ? 'bg-orange-100 text-orange-700' : 'bg-blue-100 text-blue-700'}`}>
          {item.module === 'case' ? '案例' : '选择'}
        </span>
        <span className={`text-xs px-2 py-0.5 rounded ${sourceColor}`}>
          {SOURCE_LABEL[item.source_type] ?? item.source_type}
        </span>
        <span className="text-xs px-2 py-0.5 rounded bg-gray-100 text-gray-600">{item.chapter_id}</span>
        {item.status === 'mastered' && (
          <span className="text-xs px-2 py-0.5 rounded bg-green-100 text-green-700 ml-auto">✓ 已掌握</span>
        )}
      </div>

      {/* 题干摘要 */}
      <p className="text-gray-900 text-sm font-medium leading-relaxed mb-2">
        {item.stem_snapshot}
      </p>

      {/* 对比区：你的 / 正确 */}
      <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs mb-2">
        <span className="text-gray-500">
          你的答案：<span className="text-red-600 font-mono">{item.user_answer || '（未作答）'}</span>
        </span>
        <span className="text-gray-500">
          正确答案：<span className="text-green-600 font-mono">{item.correct_answer}</span>
        </span>
      </div>
      <div className="text-xs text-gray-500 mb-3">
        解析：{item.explanation}
      </div>

      {/* 元信息 + 操作按钮 */}
      <div className="flex items-center justify-between text-xs text-gray-400">
        <div className="flex gap-3">
          <span>错 {item.wrong_count} 次</span>
          <span>{formatDate(item.last_wrong_at)}</span>
          {item.review_count > 0 && <span>已重做 {item.review_count} 次</span>}
        </div>
        <div className="flex gap-2">
          <button
            onClick={onToggleExpand}
            className="px-3 py-1 bg-indigo-600 text-white rounded hover:bg-indigo-700 text-xs"
          >
            {expanded ? '收起' : '🔄 重做'}
          </button>
          <button
            onClick={handleToggleMastered}
            className={`px-3 py-1 rounded text-xs ${
              item.status === 'mastered'
                ? 'bg-gray-200 text-gray-700 hover:bg-gray-300'
                : 'bg-green-500 text-white hover:bg-green-600'
            }`}
          >
            {item.status === 'mastered' ? '取消掌握' : '✓ 已掌握'}
          </button>
          <button
            onClick={() => setConfirmRemove(true)}
            className="px-3 py-1 bg-red-100 text-red-600 rounded hover:bg-red-200 text-xs"
          >
            移出
          </button>
        </div>
      </div>

      {/* ===== 就地重做展开区 ===== */}
      {expanded && (
        <div className="mt-4 pt-4 border-t border-gray-100 space-y-3">
          {item.module === 'choice' ? (
            <ChoicePracticeArea
              item={item}
              answer={practiceAnswer}
              setAnswer={setPracticeAnswer}
              result={practiceResult}
              onSubmit={submitChoicePractice}
            />
          ) : (
            <CasePracticeArea
              item={item}
              answer={practiceAnswer}
              setAnswer={setPracticeAnswer}
              result={practiceResult}
              onSubmit={submitCasePractice}
            />
          )}
          {practiceResult && (
            <button
              onClick={() => {
                setPracticeResult(null)
                setPracticeAnswer('')
              }}
              className="text-xs text-gray-400 hover:text-gray-600"
            >
              再做一次 →
            </button>
          )}
        </div>
      )}

      {/* ===== 移出二次确认 ===== */}
      {confirmRemove && (
        <div className="fixed inset-0 bg-black/40 flex items-center justify-center z-50" onClick={() => setConfirmRemove(false)}>
          <div className="bg-white rounded-xl shadow-xl p-5 w-80" onClick={(e) => e.stopPropagation()}>
            <h3 className="font-bold text-gray-900 mb-2">移出错题本</h3>
            <p className="text-sm text-gray-600 mb-4">确定要把这道题从错题本移除吗？</p>
            <div className="flex gap-3 justify-end">
              <button onClick={() => setConfirmRemove(false)} className="px-3 py-1.5 bg-gray-100 rounded text-sm">取消</button>
              <button onClick={handleRemove} className="px-3 py-1.5 bg-red-600 text-white rounded text-sm hover:bg-red-700">确认移除</button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}

// ---------- 就地重做区域 ----------

function ChoicePracticeArea({
  item, answer, setAnswer, result, onSubmit,
}: {
  item: WrongItem
  answer: string; setAnswer: (v: string) => void
  result: null | { correct: boolean; answer: string; expected: string; explanation: string }
  onSubmit: () => void
}) {
  const snap = item.question_snapshot as ChoiceQuestion | undefined
  if (!snap) {
    return <div className="text-xs text-gray-500">题目快照丢失，无法重做</div>
  }
  const isSingle = snap.type === 'single'
  return (
    <div className="space-y-2">
      <div className="text-xs text-gray-500">🔄 重做这道选择题</div>
      <div className="p-3 bg-indigo-50 rounded text-sm">{snap.stem}</div>
      <div className="space-y-1.5">
        {snap.options.map((opt) => {
          const letter = opt.charAt(0)
          const checked = isSingle ? answer === letter : answer.includes(letter)
          return (
            <label
              key={opt}
              className={`flex items-center gap-2 p-2 border rounded cursor-pointer text-sm transition ${
                checked ? 'border-indigo-500 bg-indigo-50' : 'border-gray-200 hover:bg-gray-50'
              }`}
            >
              <input
                type={isSingle ? 'radio' : 'checkbox'}
                name={`retry-${item.id}`}
                checked={checked}
                onChange={() => {
                  if (isSingle) setAnswer(letter)
                  else {
                    const cur = answer.split('')
                    const i = cur.indexOf(letter)
                    if (i >= 0) cur.splice(i, 1)
                    else cur.push(letter)
                    cur.sort()
                    setAnswer(cur.join(''))
                  }
                }}
                className="accent-indigo-600"
              />
              <span>{opt}</span>
            </label>
          )
        })}
      </div>
      {!result && (
        <button
          onClick={onSubmit}
          disabled={!answer}
          className="px-3 py-1.5 bg-indigo-600 text-white rounded hover:bg-indigo-700 text-xs disabled:opacity-40"
        >
          提交重做
        </button>
      )}
      {result && (
        <div className={`p-3 rounded text-sm ${
          result.correct ? 'bg-green-50 border border-green-200 text-green-800' : 'bg-red-50 border border-red-200 text-red-800'
        }`}>
          <div className="font-bold mb-1">{result.correct ? '🎉 答对了！' : '❌ 还是不对'}</div>
          <div className="text-xs space-y-0.5">
            <div>你的答案：{result.answer || '（未作答）'}</div>
            <div>正确答案：{result.expected}</div>
            <div>解析：{result.explanation}</div>
          </div>
          {result.correct && (
            <div className="mt-2 text-xs text-green-700">💡 答对了，点上方「已掌握」标记为已掌握</div>
          )}
        </div>
      )}
    </div>
  )
}

function CasePracticeArea({
  item, answer, setAnswer, result, onSubmit,
}: {
  item: WrongItem
  answer: string; setAnswer: (v: string) => void
  result: null | { correct: boolean; answer: string; expected: string; explanation: string; verdict?: string }
  onSubmit: () => void
}) {
  const snap = item.question_snapshot as { point?: CasePoint; question?: any } | undefined
  if (!snap?.point) {
    return <div className="text-xs text-gray-500">得分点快照丢失，无法重做</div>
  }
  return (
    <div className="space-y-2">
      <div className="text-xs text-gray-500">🔄 重做这个得分点：<span className="font-mono">{item.point_id}</span></div>
      <div className="p-3 bg-orange-50 rounded text-xs">
        <div className="font-medium mb-1">错误类型：{snap.point.error_type}</div>
        <div className="text-gray-600">核心术语：{snap.point.core_terms.join(' / ')}</div>
      </div>
      <textarea
        value={answer}
        onChange={(e) => setAnswer(e.target.value)}
        rows={3}
        placeholder="请输入你的回答……"
        className="w-full p-2 border rounded text-sm focus:ring-2 focus:ring-indigo-300"
      />
      {!result && (
        <button
          onClick={onSubmit}
          disabled={!answer.trim()}
          className="px-3 py-1.5 bg-indigo-600 text-white rounded hover:bg-indigo-700 text-xs disabled:opacity-40"
        >
          提交重做
        </button>
      )}
      {result && (
        <div className={`p-3 rounded text-sm ${
          result.correct ? 'bg-green-50 border border-green-200 text-green-800' : 'bg-red-50 border border-red-200 text-red-800'
        }`}>
          <div className="font-bold mb-1">
            {result.correct ? '🎉 完全命中！' : `❌ verdict=${result.verdict}`}
          </div>
          <div className="text-xs space-y-0.5">
            <div>核心术语：{result.expected}</div>
            <div>{result.explanation}</div>
          </div>
        </div>
      )}
    </div>
  )
}
