import { Link, useParams } from 'react-router-dom'
import { getChapterById } from '@/dataLoader'
import {
  getChapterProgress,
  getChapterStage,
  getStageTargets,
  getChapterStages,
  type ChapterStage,
} from '@/engine/chapterPractice'

export default function ChapterDetailPage() {
  const { id = '' } = useParams()
  const chapter = getChapterById(id)
  const stage = getChapterStage(id)
  const progress = getChapterProgress(id)

  if (!chapter) {
    return (
      <div className="p-8 text-center">
        <p className="text-gray-500">找不到章节：{id}</p>
        <Link to="/chapters" className="mt-4 inline-block text-indigo-600 hover:underline">← 返回章节列表</Link>
      </div>
    )
  }

  const stages = getChapterStages(id)
  const targets = getStageTargets(id)

  // 有效 id 过滤（兼容旧进度 + 题库变动）
  const basicIdsSet = new Set(stages.basic.map((q) => q.question_id))
  const realIdsSet = new Set(stages.real.map((q) => q.question_id))
  const basicValidDone = progress.basicDoneIds.filter((id) => basicIdsSet.has(id)).length
  const realDone = progress.realDoneIds.filter((id) => realIdsSet.has(id)).length
  const realCorrectIds = new Set(progress.realCorrectIds ?? [])
  const realCorrect = progress.realDoneIds.filter((id) => realIdsSet.has(id) && realCorrectIds.has(id)).length

  const basicTarget = targets.basic
  const realTarget = targets.real
  const compTarget = targets.comprehensive

  const stages_cards = [
    {
      key: 'basic' as const,
      title: '阶段一：基础练习',
      icon: '📘',
      desc: `难度 1-2 · 每次 ${basicTarget} 题`,
      btnText: stage === 'basic' ? '开始练习' : '重做基础',
      target: `/chapters/${chapter.id}/practice/basic`,
      enabled: true,
      badge: stage === 'basic' ? '可开始' : stage === 'done' ? '已完成' : '基础完成',
      badgeColor: stage === 'basic' ? 'bg-blue-100 text-blue-700' : stage === 'done' ? 'bg-green-100 text-green-700' : 'bg-green-50 text-green-600',
      subInfo: `已答 ${basicValidDone}/${basicTarget}`,
    },
    {
      key: 'real' as const,
      title: '阶段二：章节真题',
      icon: '📕',
      desc: `来源 real_exam · 每次 ${realTarget} 题`,
      btnText: '开始真题',
      target: `/chapters/${chapter.id}/practice/real`,
      enabled: stage !== 'basic' && realTarget > 0,
      badge: stage === 'basic' ? '未解锁' : realDone > 0 && realDone !== realCorrect ? '未全对' : stage === 'real' || stage === 'comprehensive' ? '可开始' : '已完成',
      badgeColor: stage === 'basic' ? 'bg-gray-100 text-gray-500' : realDone > 0 && realDone !== realCorrect ? 'bg-orange-100 text-orange-700' : stage === 'done' ? 'bg-green-100 text-green-700' : 'bg-green-100 text-green-700',
      subInfo: stage === 'basic' ? `基础完成（${basicTarget}/${basicTarget}）后解锁` : `已答 ${realDone}/${realTarget} · 全对解锁综合`,
      lockReason: stage === 'basic' ? `完成基础练习 ${basicTarget} 题后解锁` : undefined,
    },
    {
      key: 'comprehensive' as const,
      title: '阶段三：章节综合',
      icon: '📗',
      desc: `难度 3 · 每次 ${compTarget} 题`,
      btnText: '开始综合',
      target: `/chapters/${chapter.id}/practice/comprehensive`,
      enabled: (stage === 'comprehensive' || stage === 'done') && compTarget > 0,
      badge: stage === 'comprehensive' ? '可开始' : stage === 'done' ? '已完成' : '未解锁',
      badgeColor: stage === 'comprehensive' ? 'bg-purple-100 text-purple-700' : stage === 'done' ? 'bg-green-100 text-green-700' : 'bg-gray-100 text-gray-500',
      subInfo: stage === 'comprehensive' ? '综合完成后本章标记为 done' : stage === 'done' ? '已完成' : '真题全对后解锁',
      lockReason: stage === 'basic' ? '完成基础 + 真题全对后解锁' : stage === 'real' ? '真题需全部答对才能解锁综合' : undefined,
    },
  ]

  return (
    <div className="space-y-5">
      <div className="flex items-center gap-2 text-sm">
        <Link to="/chapters" className="text-indigo-600 hover:underline">← 章节列表</Link>
      </div>

      <section className="bg-white rounded-xl shadow-sm border border-gray-200 p-5">
        <h2 className="text-2xl font-bold text-gray-900 mb-2">
          {chapter.id.toUpperCase()} · {chapter.title}
        </h2>
        <div className="flex flex-wrap gap-2 text-xs mb-4">
          <span className="px-2 py-0.5 rounded bg-gray-100 text-gray-600">
            {chapter.type === 'mgmt' ? '管理章节' : chapter.type === 'tech' ? '技术章节' : '其他'}
          </span>
          <span className="px-2 py-0.5 rounded bg-gray-100 text-gray-600">权重 {chapter.weight}</span>
          <span className="px-2 py-0.5 rounded bg-gray-100 text-gray-600">{chapter.sections.length} 个小节</span>
        </div>

        <div className="grid grid-cols-3 gap-3">
          <MiniProgress label="基础" done={basicValidDone} target={basicTarget} />
          <MiniProgress label="真题" done={realDone} target={realTarget} />
          <MiniProgress label="综合" done={progress.comprehensiveDone && compTarget > 0 ? compTarget : 0} target={compTarget} />
        </div>
      </section>

      <section className="grid gap-3 md:grid-cols-3">
        {stages_cards.map((s) => {
          const card = (
            <div className={`rounded-xl border-2 p-4 block transition-all ${
              s.enabled
                ? 'border-indigo-200 hover:border-indigo-400 hover:shadow-md cursor-pointer'
                : 'border-gray-200 cursor-not-allowed opacity-80'
            } bg-white`}>
              <div className="flex items-center justify-between mb-1">
                <div className="text-2xl">{s.icon}</div>
                <span className={`text-xs px-2 py-0.5 rounded ${s.badgeColor}`}>{s.badge}</span>
              </div>
              <div className="font-bold text-gray-900">{s.title}</div>
              <div className="text-xs text-gray-500 mt-1">{s.desc}</div>
              <div className="text-xs text-gray-400 mt-2">{s.subInfo}</div>
              {s.lockReason && (
                <div className="text-xs text-orange-600 mt-1 font-medium">🔒 {s.lockReason}</div>
              )}
              {s.enabled && (
                <div className="mt-3 text-sm font-medium text-indigo-600">
                  {s.btnText} →
                </div>
              )}
            </div>
          )
          return s.enabled ? (
            <Link key={s.key} to={s.target!}>{card}</Link>
          ) : (
            <div key={s.key}>{card}</div>
          )
        })}
      </section>

      <section className="bg-white rounded-xl shadow-sm border border-gray-200 p-5">
        <h3 className="font-bold text-gray-900 mb-3">📋 本章知识点</h3>
        <div className="space-y-3">
          {chapter.sections.map((sec) => (
            <div key={sec.id} className="border-l-4 border-indigo-200 pl-3">
              <div className="font-medium text-gray-800 text-sm">{sec.title}</div>
              <div className="mt-1 flex flex-wrap gap-1">
                {sec.keyPoints.map((kp) => (
                  <span key={kp} className="text-xs bg-gray-100 text-gray-600 px-2 py-0.5 rounded">{kp}</span>
                ))}
              </div>
            </div>
          ))}
        </div>
      </section>
    </div>
  )
}

function MiniProgress({ label, done, target }: { label: string; done: number; target: number }) {
  const pct = target > 0 ? Math.min(100, (done / target) * 100) : 0
  return (
    <div>
      <div className="flex justify-between text-xs text-gray-600 mb-1">
        <span>{label}</span>
        <span>{done}/{target}</span>
      </div>
      <div className="h-2 bg-gray-100 rounded-full overflow-hidden">
        <div className="h-full bg-indigo-500" style={{ width: `${pct}%` }} />
      </div>
    </div>
  )
}
