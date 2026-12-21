'use client'

import { useState } from 'react'
import { createMonthlySummary } from '@/app/actions/ai-monthly'

export default function MonthlySummarySection({ month }: { month: string }) {
  const [summary, setSummary] = useState('')
  const [stats, setStats] = useState<string[]>([])
  const [error, setError] = useState('')
  const [isLoading, setIsLoading] = useState(false)
  const [shownMonth, setShownMonth] = useState('')

  const [year, monthNumber] = month.split('-').map(Number)

  async function handleCreate() {
    setIsLoading(true)
    setError('')
    try {
      const result = await createMonthlySummary(month)
      if (!result.success) {
        setError(result.error)
        return
      }
      setSummary(result.summary)
      setStats(result.stats)
      setShownMonth(month)
    } catch {
      setError('AI 요약을 만드는 중 오류가 발생했습니다. 잠시 뒤 다시 시도해 주세요.')
    } finally {
      setIsLoading(false)
    }
  }

  const isCurrent = shownMonth === month && summary

  return (
    <section className="px-4 pb-5">
      <div className="rounded-2xl bg-sky-50 border border-sky-100 p-4">
        <div className="flex items-center justify-between gap-3">
          <div>
            <p className="text-xs font-bold text-sky-600">AI 월별 요약</p>
            <h2 className="mt-1 font-extrabold text-gray-800">
              {year}년 {monthNumber}월 기록 돌아보기
            </h2>
          </div>
          <button
            type="button"
            onClick={handleCreate}
            disabled={isLoading}
            className="shrink-0 px-3.5 py-2 rounded-full bg-sky-500 text-white text-sm font-bold disabled:opacity-50"
          >
            {isLoading ? '요약 만드는 중...' : isCurrent ? '다시 만들기' : '요약 만들기'}
          </button>
        </div>

        {error && <p className="mt-3 text-sm text-red-500">{error}</p>}

        {isCurrent ? (
          <>
            <p className="mt-3 text-sm leading-6 text-gray-700 whitespace-pre-line">{summary}</p>
            <details className="mt-3">
              <summary className="text-xs font-bold text-sky-600 cursor-pointer">
                코드가 계산한 집계 보기
              </summary>
              <ul className="mt-2 flex flex-col gap-1 text-xs text-gray-500">
                {stats.map((line) => (
                  <li key={line}>· {line}</li>
                ))}
              </ul>
            </details>
          </>
        ) : (
          !error && (
            <p className="mt-2 text-sm text-gray-500">
              달력에서 보고 있는 달의 육아 기록을 집계해 AI가 해석해 드려요.
            </p>
          )
        )}
      </div>
    </section>
  )
}
