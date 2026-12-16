import { useState } from 'react'
import { Link } from 'react-router-dom'
import { getChapterMeta } from '@/dataLoader'
import {
  getChapterProgressBar,
  getChapterStage,
  type ChapterStage,
} from '@/engine/chapterPractice'

const STAGE_LABEL: Record<ChapterStage, { label: string; color: string }> = {
  basic:         { label: '基础练习',     color: 'bg-blue-100 text-blue-700' },
  real:          { label: '基础完成',     color: 'bg-green-100 text-green-700' },
  comprehensive:  { label: '综合题可做',   color: 'bg-purple-100 text-purple-700' },
  done:          { label: '已完成',       color: 'bg-gray-200 text-gray-600' },
}

const TYPE_LABEL: Record<string, { label: string; color: string }> = {
  tech:  { label: '技术', color: 'bg-sky-100 text-sky-700' },
  mgmt:  { label: '管理', color: 'bg-emerald-100 text-emerald-700' },
  other: { label: '其他', color: 'bg-amber-100 text-amber-700' },
}

export default function ChapterListPage() {
  const chapters = getChapterMeta()

  return (
    <div>
      <div className="mb-5 flex items-center justify-between">
        <h2 className="text-xl font-bold text-gray-900">教材章节（24 章）</h2>
        <span className="text-xs text-gray-500">每章三阶段练习 · 先基础 → 再真题 → 最后综合</span>
      </div>

      <div className="grid gap-3 md:grid-cols-2">
        {chapters.map((ch, idx) => {
          const stage = getChapterStage(ch.id)
          const progress = getChapterProgressBar(ch.id)
          const stageInfo = STAGE_LABEL[stage]
          const typeInfo = TYPE_LABEL[ch.type]

          return (
            <Link
              key={ch.id}
              to={`/chapters/${ch.id}`}
              className="block bg-white rounded-xl shadow-sm border border-gray-200 hover:shadow-md hover:border-indigo-300 transition-all p-4"
            >
              <div className="flex items-start gap-3">
                <div className="flex-shrink-0 w-8 h-8 rounded-full bg-indigo-600 text-white flex items-center justify-center text-sm font-bold">
                  {idx + 1}
                </div>
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-2 mb-1">
                    <h3 className="font-semibold text-gray-900 truncate">{ch.title}</h3>
                    <span className={`text-xs px-1.5 py-0.5 rounded ${typeInfo.color}`}>
                      {typeInfo.label}
                    </span>
                    <span className="text-xs text-gray-400 font-mono">权重 {ch.weight}</span>
                  </div>
                  <div className="flex items-center gap-2 mb-2">
                    <span className={`text-xs px-2 py-0.5 rounded ${stageInfo.color}`}>
                      {stageInfo.label}
                    </span>
                    <span className="text-xs text-gray-500">
                      基础进度 {progress.done}/{progress.target}
                    </span>
                  </div>
                  {/* 进度条 */}
                  <div className="h-2 w-full bg-gray-100 rounded-full overflow-hidden">
                    <div
                      className="h-full bg-indigo-500 transition-all"
                      style={{
                        width: `${Math.min(100, (progress.done / progress.target) * 100)}%`,
                      }}
                    />
                  </div>
                </div>
              </div>
            </Link>
          )
        })}
      </div>
    </div>
  )
}
