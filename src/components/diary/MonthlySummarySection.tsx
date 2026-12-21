'use client'

import { useEffect, useState } from 'react'
import {
  createMonthlySummary,
  getMonthlySummary,
  type MonthlySummaryState,
} from '@/app/actions/ai-monthly'

function formatGeneratedAt(value: string | null) {
  if (!value) return ''
  return new Date(value).toLocaleDateString('ko-KR', {
    timeZone: 'Asia/Seoul',
    year: 'numeric',
    month: 'long',
    day: 'numeric',
  })
}

export default function MonthlySummarySection({ month }: { month: string }) {
  const [state, setState] = useState<MonthlySummaryState | null>(null)
  const [error, setError] = useState('')
  const [errorMonth, setErrorMonth] = useState('')
  const [isCreating, setIsCreating] = useState(false)

  const [year, monthNumber] = month.split('-').map(Number)
  const isCurrentMonthState = state?.month === month
  const isLoading = !isCurrentMonthState && errorMonth !== month

  useEffect(() => {
    let cancelled = false

    async function load() {
      try {
        const result = await getMonthlySummary(month)
        if (cancelled) return

        if (!result.success) {
          setError(result.error)
          setErrorMonth(month)
          return
        }

        setState(result.state)
        setError('')
        setErrorMonth('')
      } catch {
        if (cancelled) return
        setError('월별 요약을 불러오는 중 오류가 발생했습니다.')
        setErrorMonth(month)
      }
    }

    void load()

    return () => {
      cancelled = true
    }
  }, [month])

  async function handleCreate() {
    setIsCreating(true)
    setError('')
    setErrorMonth('')

    try {
      const result = await createMonthlySummary(month)
      if (!result.success) {
        setError(result.error)
        setErrorMonth(month)
        return
      }
      setState(result.state)
    } catch {
      setError('AI 요약을 만드는 중 오류가 발생했습니다. 잠시 뒤 다시 시도해 주세요.')
      setErrorMonth(month)
    } finally {
      setIsCreating(false)
    }
  }

  const summary = isCurrentMonthState ? state.summary : null
  const status = isCurrentMonthState ? state.status : null
  const isStale = isCurrentMonthState ? state.isStale : false
  const canCreate = isCurrentMonthState ? state.canCreate : false
  const hasRecords = isCurrentMonthState ? state.hasRecords : false
  const showCreateButton =
    canCreate && status === 'past' && (!summary || isStale)

  const badge = !summary && !hasRecords && status !== 'future' && status !== null
    ? '기록 없음'
    : status === 'past'
      ? isStale
        ? '기록 변경됨'
        : summary
          ? '확정 요약'
          : '확정 가능'
      : status === 'current'
        ? '진행 중'
        : status === 'future'
          ? '예정'
          : ''

  const emptyMessage = !summary && !hasRecords && status !== 'future' && status !== null
    ? '이 달에는 육아 기록이 없어서 만들 요약이 없어요.'
    : status === 'past'
      ? '지난달 기록이 확정됐어요. \n처음 한 번만 AI 요약을 만들어 DB에 저장하고, \n이후에는 저장된 요약을 보여드려요.'
      : status === 'current'
        ? '이번 달은 아직 진행 중이에요. \n 달이 끝난 뒤 확정 요약을 한 번 만들어 DB에 저장합니다.'
        : status === 'future'
          ? '아직 오지 않은 달이라 요약이 없어요.'
          : '저장된 월별 요약을 불러오는 중이에요.'

  const createLabel = summary ? '확정 요약 다시 만들기' : '확정 요약 만들기'

  return (
    <section className="px-4 pb-5">
      <div className="rounded-2xl bg-sky-50 border border-sky-100 p-4">
        <div className="flex items-start justify-between gap-3">
          <div>
            <div className="flex items-center gap-2">
              <p className="text-xs font-bold text-sky-600">AI 월별 요약</p>
              {badge && (
                <span className="rounded-full bg-white px-2 py-0.5 text-[11px] font-bold text-sky-600">
                  {badge}
                </span>
              )}
            </div>
            <h2 className="mt-1 font-extrabold text-gray-800">
              {year}년 {monthNumber}월 기록 돌아보기
            </h2>
          </div>

          {showCreateButton && (
            <button
              type="button"
              onClick={handleCreate}
              disabled={isCreating}
              className="shrink-0 px-3.5 py-2 rounded-full bg-sky-500 text-white text-sm font-bold disabled:opacity-50"
            >
              {isCreating ? '요약 만드는 중...' : createLabel}
            </button>
          )}
        </div>

        {error && errorMonth === month && (
          <p className="mt-3 text-sm text-red-500">{error}</p>
        )}

        {isLoading ? (
          <p className="mt-2 text-sm text-gray-500">저장된 요약을 확인하는 중이에요.</p>
        ) : summary ? (
          <>
            {isStale && (
              <p className="mt-3 rounded-xl bg-amber-50 px-3 py-2 text-sm text-amber-700">
                요약을 만든 뒤 기록이 바뀌었어요. 아래는 이전 요약이며, 다시 만들 때만 AI를 호출합니다.
              </p>
            )}
            <p className="mt-3 text-sm leading-6 text-gray-700 whitespace-pre-line">
              {summary}
            </p>
            {state?.generatedAt && (
              <p className="mt-2 text-xs text-gray-400">
                {formatGeneratedAt(state.generatedAt)}에 만들었어요.
              </p>
            )}
            <details className="mt-3">
              <summary className="text-xs font-bold text-sky-600 cursor-pointer">
                코드가 계산한 집계 보기
              </summary>
              <ul className="mt-2 flex flex-col gap-1 text-xs text-gray-500">
                {state?.stats.map((line) => (
                  <li key={line}>· {line}</li>
                ))}
              </ul>
            </details>
          </>
        ) : (
          !error && <p className="mt-2 text-sm text-gray-500 whitespace-pre-line">{emptyMessage}</p>
        )}
      </div>
    </section>
  )
}
