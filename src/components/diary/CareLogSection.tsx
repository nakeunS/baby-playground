'use client'

import { useState, useTransition } from 'react'
import { useRouter } from 'next/navigation'
import { createCareLog, deleteCareLog, type CareLogType } from '@/app/actions/care-log'

export type CareLog = {
  id: string
  author_id: string
  type: CareLogType
  amount: number | null
  unit: string | null
  note: string | null
  logged_at: string
  ended_at: string | null
}

const TYPE_META: Record<CareLogType, { label: string; icon: string; unit: string | null; amountLabel?: string; noteLabel?: string }> = {
  formula: { label: '분유', icon: '🍼', unit: 'ml', amountLabel: '양 (ml)' },
  baby_food: { label: '이유식', icon: '🥣', unit: 'g', amountLabel: '양 (g)', noteLabel: '메뉴' },
  breast: { label: '모유', icon: '🤱', unit: 'min', amountLabel: '시간 (분)' },
  pee: { label: '소변', icon: '💧', unit: null },
  poop: { label: '대변', icon: '💩', unit: null, noteLabel: '상태 메모' },
  bath: { label: '목욕', icon: '🛁', unit: null },
  sleep: { label: '수면', icon: '😴', unit: null },
  temperature: { label: '체온', icon: '🌡️', unit: '°C', amountLabel: '체온 (°C)' },
  medicine: { label: '약', icon: '💊', unit: null, noteLabel: '약 이름' },
  weight: { label: '몸무게', icon: '⚖️', unit: 'kg', amountLabel: '몸무게 (kg)' },
  height: { label: '키', icon: '📏', unit: 'cm', amountLabel: '키 (cm)' },
}

const TYPE_ORDER = Object.keys(TYPE_META) as CareLogType[]

function seoulDateOf(iso: string) {
  return new Date(iso).toLocaleDateString('en-CA', { timeZone: 'Asia/Seoul' })
}

function seoulTimeOf(iso: string) {
  return new Date(iso).toLocaleTimeString('ko-KR', {
    timeZone: 'Asia/Seoul', hour: '2-digit', minute: '2-digit', hour12: false,
  })
}

function addDays(date: string, amount: number) {
  const [y, m, d] = date.split('-').map(Number)
  return new Date(Date.UTC(y, m - 1, d + amount)).toISOString().slice(0, 10)
}

export default function CareLogSection({
  logs,
  selectedDate,
  currentUserId,
}: {
  logs: CareLog[]
  selectedDate: string
  currentUserId: string | null
}) {
  const router = useRouter()
  const [openType, setOpenType] = useState<CareLogType | null>(null)
  const [graphType, setGraphType] = useState<CareLogType>('formula')
  const [amount, setAmount] = useState('')
  const [note, setNote] = useState('')
  const [time, setTime] = useState('')
  const [endTime, setEndTime] = useState('')
  const [error, setError] = useState('')
  const [isPending, startTransition] = useTransition()

  const dayLogs = logs
    .filter((log) => seoulDateOf(log.logged_at) === selectedDate)
    .sort((a, b) => a.logged_at.localeCompare(b.logged_at))

  const count = (type: CareLogType) => dayLogs.filter((l) => l.type === type).length
  const sum = (type: CareLogType) =>
    dayLogs.filter((l) => l.type === type).reduce((acc, l) => acc + (l.amount ?? 0), 0)

  const weekDays = Array.from({ length: 7 }, (_, i) => addDays(selectedDate, i - 6))
  const graphValues = weekDays.map((day) => {
    const dayTypeLogs = logs.filter((l) => l.type === graphType && seoulDateOf(l.logged_at) === day)
    if (graphType === 'sleep') {
      return dayTypeLogs.reduce((acc, l) => {
        if (!l.ended_at) return acc
        return acc + Math.round((new Date(l.ended_at).getTime() - new Date(l.logged_at).getTime()) / 60000)
      }, 0)
    }
    if (graphType === 'temperature' || graphType === 'weight' || graphType === 'height') {
      return dayTypeLogs.at(-1)?.amount ?? 0
    }
    if (TYPE_META[graphType].unit) {
      return dayTypeLogs.reduce((acc, l) => acc + (l.amount ?? 0), 0)
    }
    return dayTypeLogs.length
  })
  const graphUnit = graphType === 'sleep' ? '분' : (TYPE_META[graphType].unit ?? '회')
  const maxGraph = Math.max(...graphValues, 1)

  const openForm = (type: CareLogType) => {
    setOpenType(openType === type ? null : type)
    setGraphType(type)
    setAmount('')
    setNote('')
    setError('')
    setTime(new Date().toLocaleTimeString('en-GB', { timeZone: 'Asia/Seoul', hour: '2-digit', minute: '2-digit' }))
    setEndTime('')
  }

  const handleSave = () => {
    if (!openType) return
    const meta = TYPE_META[openType]
    startTransition(async () => {
      const res = await createCareLog({
        type: openType,
        amount: amount ? Number(amount) : null,
        unit: meta.unit,
        note: note.trim() || null,
        loggedAt: new Date(`${selectedDate}T${time || '12:00'}:00+09:00`).toISOString(),
        endedAt: openType === 'sleep' && endTime
          ? new Date(`${selectedDate}T${endTime}:00+09:00`).toISOString()
          : null,
      })
      if ('error' in res && res.error) {
        setError(res.error)
        return
      }
      setOpenType(null)
      router.refresh()
    })
  }

  const handleDelete = (id: string) => {
    startTransition(async () => {
      await deleteCareLog(id)
      router.refresh()
    })
  }

  return (
    <section className="px-4 pb-5">
      <div className="rounded-2xl bg-sky-50 border border-sky-100 p-4">
        <h2 className="font-extrabold text-gray-800">육아 기록</h2>

        <div className="mt-3 flex flex-wrap gap-1.5">
          {TYPE_ORDER.map((type) => (
            <button
              key={type}
              type="button"
              onClick={() => openForm(type)}
              className={`px-2.5 py-1.5 rounded-full text-xs font-bold transition-colors ${
                openType === type ? 'bg-sky-500 text-white' : 'bg-white text-gray-700 hover:bg-sky-100'
              }`}
            >
              {TYPE_META[type].icon} {TYPE_META[type].label}
            </button>
          ))}
        </div>

        {openType && (
          <div className="mt-3 rounded-xl bg-white p-3 flex flex-col gap-2">
            <div className="flex gap-2">
              <label className="flex-1 text-xs font-bold text-gray-500">
                시간
                <input type="time" value={time} onChange={(e) => setTime(e.target.value)}
                  className="mt-1 w-full p-2 rounded-lg border border-gray-200 text-sm text-gray-800" />
              </label>
              {openType === 'sleep' && (
                <label className="flex-1 text-xs font-bold text-gray-500">
                  깬 시간
                  <input type="time" value={endTime} onChange={(e) => setEndTime(e.target.value)}
                    className="mt-1 w-full p-2 rounded-lg border border-gray-200 text-sm text-gray-800" />
                </label>
              )}
              {TYPE_META[openType].amountLabel && (
                <label className="flex-1 text-xs font-bold text-gray-500">
                  {TYPE_META[openType].amountLabel}
                  <input type="number" inputMode="decimal" value={amount} onChange={(e) => setAmount(e.target.value)}
                    className="mt-1 w-full p-2 rounded-lg border border-gray-200 text-sm text-gray-800" />
                </label>
              )}
            </div>
            {TYPE_META[openType].noteLabel && (
              <input type="text" value={note} onChange={(e) => setNote(e.target.value)}
                placeholder={TYPE_META[openType].noteLabel}
                className="w-full p-2 rounded-lg border border-gray-200 text-sm text-gray-800" />
            )}
            {error && <p className="text-xs text-red-500">{error}</p>}
            <button type="button" onClick={handleSave} disabled={isPending}
              className="py-2 rounded-lg bg-sky-500 text-white text-sm font-bold disabled:opacity-50">
              {isPending ? '저장 중...' : `${TYPE_META[openType].label} 기록하기`}
            </button>
          </div>
        )}

        <p className="mt-3 text-xs text-gray-600 leading-relaxed">
          분유 {sum('formula')}ml · {count('formula')}회 / 이유식 {count('baby_food')}회 /
          소변 {count('pee')}회 / 대변 {count('poop')}회 / 목욕 {count('bath') > 0 ? '했음' : '아직'}
          {count('temperature') > 0 && ` / 체온 ${dayLogs.filter((l) => l.type === 'temperature').at(-1)?.amount}°C`}
        </p>

        {dayLogs.length > 0 && (
          <ul className="mt-2 flex flex-col gap-1">
            {dayLogs.map((log) => (
              <li key={log.id} className="flex items-center gap-2 text-sm text-gray-700 bg-white rounded-lg px-2.5 py-1.5">
                <span className="text-xs text-gray-400 w-11 shrink-0">{seoulTimeOf(log.logged_at)}</span>
                <span>{TYPE_META[log.type].icon} {TYPE_META[log.type].label}</span>
                {log.amount !== null && <span className="font-bold">{log.amount}{log.unit ?? ''}</span>}
                {log.ended_at && <span className="text-xs text-gray-400">~ {seoulTimeOf(log.ended_at)}</span>}
                {log.note && <span className="text-xs text-gray-500 truncate">{log.note}</span>}
                {currentUserId === log.author_id && (
                  <button type="button" onClick={() => handleDelete(log.id)} disabled={isPending}
                    className="ml-auto text-gray-300 hover:text-red-400 text-xs shrink-0" aria-label="기록 삭제">
                    ✕
                  </button>
                )}
              </li>
            ))}
          </ul>
        )}

        <div className="mt-4">
          <div className="flex items-center justify-between mb-2">
            <p className="text-xs font-bold text-gray-500">
              최근 7일 {TYPE_META[graphType].label} ({graphUnit})
            </p>
          </div>
          <div className="flex items-end gap-1.5 h-20">
            {weekDays.map((day, i) => (
              <div key={day} className="flex-1 flex flex-col items-center gap-1">
                <span className="text-[10px] text-gray-500">{graphValues[i] || ''}</span>
                <div className="w-full rounded-t bg-sky-400" style={{ height: `${Math.max((graphValues[i] / maxGraph) * 48, 2)}px` }} />
                <span className="text-[10px] text-gray-400">{Number(day.slice(8, 10))}일</span>
              </div>
            ))}
          </div>
        </div>
      </div>
    </section>
  )
}