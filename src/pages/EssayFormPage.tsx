import { useState, useMemo } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { getMockExam, type EssayQuestion as MockEssay } from '@/engine/mockExam'
import { checkEssay, countWords, type EssayCheckResult, type ProjectCard } from '@/engine/essayEngine'
import * as store from '@/storage/localStore'

const STRUCTURE_ITEMS = ['摘要', '背景', '规划', '执行/实施', '监控/控制', '总结', '展望']

type EssaySource = {
  mockExamId?: string
  essayId: string
  draftId?: string       // local 草稿路径下存在
  title: string
  requirement: string
  reference: { framework: string; key_points: string[] }
  fromLocal: boolean
}

// 与 EssayHomePage 共用草稿类型（字段保持一致）
interface Draft {
  draftId: string
  mockExamId?: string
  essayId: string
  title: string
  reference?: { framework: string; key_points: string[] }
  content: string
  createdAt: string
  updatedAt: string
  lastCheck?: EssayCheckResult
}

function getDrafts(): Draft[] { return store.get<Draft[]>('essay_drafts', []) }
function saveDrafts(ds: Draft[]): void { store.set('essay_drafts', ds) }

const DEFAULT_REFERENCE = {
  framework: '摘要→背景→规划→执行→监控→总结→展望',
  key_points: ['范围基准', '变更控制流程', 'WBS 分解原则', '干系人参与'],
}

/** 解析路由参数：
 *   /essay/write/{mockExamId}/{essayId}
 *     当 mockExamId === 'local' → essayId 视为 draftId，从 essay_drafts 读取
 *     否则 essayId 是 essay_id，从 mockExam 读取
 */
function resolveSource(mockExamId: string, essayIdOrDraftId: string): EssaySource | null {
  const all = getDrafts()
  if (mockExamId === 'local') {
    // local 路径：essayId 实是 draftId
    const d = all.find((x) => x.draftId === essayIdOrDraftId)
    if (!d) return null
    return {
      essayId: d.essayId,
      draftId: d.draftId,
      title: d.title,
      requirement: '请结合你参与过的项目，以 2000 字左右撰写论文。',
      reference: d.reference ?? DEFAULT_REFERENCE,
      fromLocal: true,
    }
  }
  // 普通 mock 路径
  const exam = getMockExam(mockExamId)
  if (!exam) return null
  const essaySec = exam.sections.find((s) => s.type === 'essay')
  const essays = (essaySec?.questions ?? []) as MockEssay[]
  const e = essays.find((x) => x.essay_id === essayIdOrDraftId)
  if (!e) return null
  return {
    mockExamId,
    essayId: e.essay_id,
    title: e.title,
    requirement: e.requirement,
    reference: e.reference,
    fromLocal: false,
  }
}

export default function EssayFormPage() {
  const navigate = useNavigate()
  const { mockExamId = '', essayId = '' } = useParams()

  const source = resolveSource(mockExamId, essayId)

  // 草稿读取
  const allDrafts = getDrafts()
  const existingDraft = source
    ? source.fromLocal
      ? allDrafts.find((d) => d.draftId === source.draftId)
      : allDrafts.find((d) => `${d.mockExamId ?? ''}:${d.essayId}` === `${source.mockExamId ?? ''}:${source.essayId}`)
    : null

  const [content, setContent] = useState<string>(existingDraft?.content ?? '')
  const [showRef, setShowRef] = useState(true)
  const [autoCheck, setAutoCheck] = useState(true)
  const [lastResult, setLastResult] = useState<EssayCheckResult | null>(existingDraft?.lastCheck ?? null)

  // 实时规则自检（防抖用 useMemo）
  const liveResult: EssayCheckResult | null = useMemo(() => {
    if (!source || content.length < 200) return null
    const pc: ProjectCard | null = store.get<ProjectCard | null>('project_card', null)
    return checkEssay(content, source.reference, pc)
  }, [content, source])

  function handleSaveDraft() {
    if (!source) return
    const now = new Date().toISOString()
    const all = getDrafts()

    let idx: number
    let base: Draft
    if (source.fromLocal) {
      idx = all.findIndex((d) => d.draftId === source.draftId)
      base = existingDraft ?? {
        draftId: source.draftId!,
        essayId: source.essayId,
        title: source.title,
        reference: source.reference,
        content: '',
        createdAt: now,
        updatedAt: now,
      }
    } else {
      idx = all.findIndex((d) => `${d.mockExamId ?? ''}:${d.essayId}` === `${source.mockExamId ?? ''}:${source.essayId}`)
      base = existingDraft ?? {
        draftId: `d-${source.mockExamId}-${Date.now().toString(36)}`,
        mockExamId: source.mockExamId,
        essayId: source.essayId,
        title: source.title,
        reference: source.reference,
        content: '',
        createdAt: now,
        updatedAt: now,
      }
    }
    const newDraft: Draft = {
      ...base,
      content,
      updatedAt: now,
      lastCheck: liveResult ?? undefined,
    }
    if (idx >= 0) all[idx] = newDraft
    else all.unshift(newDraft)
    saveDrafts(all)
    setLastResult(liveResult)

    // 同步到 MockExamPage 共用的 answers key（仅非 local 路径）
    if (!source.fromLocal && source.mockExamId) {
      try {
        const key = `mock_answers_${source.mockExamId}`
        const cur: Record<string, string> = JSON.parse(localStorage.getItem(key) || '{}')
        cur[`essay:${source.essayId}`] = content
        localStorage.setItem(key, JSON.stringify(cur))
      } catch { /* empty */ }
    }
  }

  function handleFinalCheck() {
    if (!source) return
    const pc: ProjectCard | null = store.get<ProjectCard | null>('project_card', null)
    const r = checkEssay(content, source.reference, pc)
    setLastResult(r)
    handleSaveDraft()
  }

  function handleBack() {
    if (!source) { navigate('/essay'); return }
    if (source.fromLocal) navigate('/essay')
    else navigate(`/exam/mock/${source.mockExamId}`)
  }

  if (!source) {
    return (
      <div className="p-8 text-center bg-white rounded-xl shadow-sm border border-gray-200">
        <p className="text-gray-500 mb-4">论文主题加载失败（草稿已被删除？）</p>
        <Link to="/essay" className="text-indigo-600 hover:underline">← 返回论文首页</Link>
      </div>
    )
  }

  const wordCount = countWords(content)
  const projectCard: ProjectCard | null = store.get<ProjectCard | null>('project_card', null)
  const wordDisplay = content.length   // 显示字符数而非词数（用户直观）

  return (
    <div className="space-y-4">
      {/* 标题栏 */}
      <div className="flex items-center gap-2 text-sm">
        <Link to="/essay" className="text-indigo-600 hover:underline">← 论文首页</Link>
        {!source.fromLocal && source.mockExamId && (
          <Link to={`/exam/mock/${source.mockExamId}`} className="text-xs text-gray-400 hover:text-indigo-600 ml-auto">→ 返回模拟卷</Link>
        )}
      </div>

      {/* 顶部 */}
      <div className="bg-white rounded-xl shadow-sm border border-gray-200 p-5">
        <div className="flex items-start justify-between gap-4">
          <div className="flex-1 min-w-0">
            <h2 className="font-bold text-gray-900 text-lg mb-1">📗 {source.title}</h2>
            <p className="text-sm text-gray-600">{source.requirement}</p>
          </div>
          <div className="text-right flex-shrink-0">
            <div className={`text-2xl font-bold ${wordCount >= 2000 ? 'text-green-600' : wordCount >= 1500 ? 'text-amber-600' : 'text-red-500'}`}>
              {wordCount}
            </div>
            <div className="text-xs text-gray-400">字数（词数 ≈ {wordCount} / 2000 目标）</div>
          </div>
        </div>

        {/* 背景自洽性提示 */}
        {liveResult && liveResult.backgroundCheck.skipped && (
          <div className="mt-3 p-2 bg-amber-50 border border-amber-200 rounded text-xs text-amber-800">
            💡 未填写项目卡片 → 背景自洽性红线检查已跳过。<Link to="/essay/card" className="underline ml-1">去填写</Link>
          </div>
        )}
        {liveResult && !liveResult.backgroundCheck.skipped && liveResult.backgroundCheck.warning && (
          <div className="mt-3 p-2 bg-red-50 border border-red-200 rounded text-xs text-red-700">
            ⚠️ {liveResult.backgroundCheck.warning}
          </div>
        )}
        {liveResult && !liveResult.backgroundCheck.skipped && liveResult.backgroundCheck.passed && (
          <div className="mt-3 p-2 bg-green-50 border border-green-200 rounded text-xs text-green-700">
            ✅ 已提及项目名称「{liveResult.backgroundCheck.systemName}」，背景自洽
          </div>
        )}
      </div>

      {/* 主区：左正文 + 右参考 */}
      <div className="grid gap-4 md:grid-cols-4">
        <div className="md:col-span-3">
          <textarea
            className="w-full min-h-[420px] p-4 border border-gray-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-indigo-300 text-sm leading-relaxed resize-y font-sans"
            placeholder="在此处撰写论文……\n\n建议结构：\n一、摘要（200-300 字）\n二、项目背景\n三、规划\n四、执行\n五、监控\n六、总结\n七、展望"
            value={content}
            onChange={(e) => setContent(e.target.value)}
          />
          <div className="flex items-center justify-between mt-2">
            <label className="flex items-center gap-2 text-xs text-gray-500 cursor-pointer">
              <input type="checkbox" checked={autoCheck} onChange={(e) => setAutoCheck(e.target.checked)} className="accent-indigo-600" />
              实时规则自检
            </label>
            <div className="flex gap-2">
              <button onClick={handleSaveDraft} className="px-3 py-1.5 bg-gray-100 text-gray-700 rounded text-xs hover:bg-gray-200">保存草稿</button>
              <button onClick={handleFinalCheck} className="px-3 py-1.5 bg-indigo-600 text-white rounded text-xs hover:bg-indigo-700">提交自检</button>
              {source.fromLocal ? (
                <button onClick={handleBack} className="px-3 py-1.5 border border-gray-300 rounded text-xs hover:bg-gray-50">返回草稿列表</button>
              ) : (
                <Link to={`/exam/mock/${source.mockExamId}`} className="px-3 py-1.5 border border-gray-300 rounded text-xs hover:bg-gray-50 inline-block">返回模拟卷</Link>
              )}
            </div>
          </div>
        </div>

        {/* 参考侧栏 */}
        {showRef && (
          <aside className="md:col-span-1 bg-white rounded-xl shadow-sm border border-gray-200 p-4 h-fit sticky top-4">
            <div className="flex items-center justify-between mb-2">
              <h4 className="text-sm font-bold text-gray-900">📌 参考</h4>
              <button onClick={() => setShowRef(false)} className="text-xs text-gray-400 hover:text-gray-600">收起</button>
            </div>
            <div className="text-xs space-y-3">
              <div>
                <div className="font-medium text-indigo-700 mb-1">参考框架</div>
                <div className="text-gray-600 leading-relaxed">{source.reference.framework}</div>
              </div>
              <div>
                <div className="font-medium text-purple-700 mb-1">评分要点</div>
                <ul className="space-y-1 text-gray-600">
                  {source.reference.key_points.map((kp) => {
                    const hit = liveResult?.keyPointCoverage.hit.includes(kp)
                    return (
                      <li key={kp} className={`${hit ? 'text-green-600' : ''}`}>
                        · {kp} {hit && '✓'}
                      </li>
                    )
                  })}
                </ul>
              </div>
              {projectCard && projectCard.systemName && (
                <div className="border-t pt-2">
                  <div className="font-medium text-amber-700 mb-1">项目卡片</div>
                  <div className="text-gray-600">
                    {projectCard.industry} · <b>{projectCard.systemName}</b>
                  </div>
                </div>
              )}
            </div>
          </aside>
        )}
      </div>

      {/* 自检结果面板 */}
      {(liveResult || lastResult) && <EssayResultPanel result={lastResult ?? liveResult!} />}
    </div>
  )
}

// 结果面板
function EssayResultPanel({ result }: { result: EssayCheckResult }) {
  const gradeColor = result.grade === 'excellent' ? 'bg-green-50 border-green-200 text-green-800'
    : result.grade === 'good' ? 'bg-blue-50 border-blue-200 text-blue-800'
    : result.grade === 'pass' ? 'bg-amber-50 border-amber-200 text-amber-800'
    : 'bg-red-50 border-red-200 text-red-800'

  return (
    <section className={`rounded-xl border p-5 ${gradeColor}`}>
      <h3 className="font-bold text-base mb-1">
        规则自检结果 · {result.totalScore}/100 · {result.grade === 'excellent' ? '优秀' : result.grade === 'good' ? '良好' : result.grade === 'pass' ? '及格' : '不及格'}
      </h3>
      <p className="text-xs mb-3 opacity-80">{result.summary}</p>

      <div className="grid gap-3 md:grid-cols-3 text-xs">
        <div className="p-3 rounded bg-white/60">
          <div className="font-bold text-gray-700 mb-1">📝 字数 {result.wordCount}</div>
          <div className="text-gray-600 mb-2">{result.wordAdvice}</div>
        </div>
        <div className="p-3 rounded bg-white/60">
          <div className="font-bold text-gray-700 mb-1">📐 结构 {result.structureScore}/100</div>
          <div className="text-gray-600">{result.structureAdvice}</div>
        </div>
        <div className="p-3 rounded bg-white/60">
          <div className="font-bold text-gray-700 mb-1">🎯 要点 {result.keyPointCoverage.hit.length}/{result.keyPointCoverage.total}</div>
          {result.keyPointCoverage.miss.length > 0 && (
            <details className="text-gray-500">
              <summary>未覆盖（点击展开）</summary>
              <ul className="list-disc pl-4 mt-1">
                {result.keyPointCoverage.miss.map((k) => <li key={k}>{k}</li>)}
              </ul>
            </details>
          )}
        </div>
      </div>
    </section>
  )
}
