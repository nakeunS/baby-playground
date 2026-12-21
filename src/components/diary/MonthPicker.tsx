'use client'

import { useState } from 'react'
import Link from 'next/link'
import { ChevronDown, ChevronLeft, ChevronRight } from 'lucide-react'

type MonthPickerProps = {
  year: number
  monthNumber: number
  selectedDate: string
}

function getMonthHref(year: number, monthNumber: number, selectedDate: string) {
  const month = `${year}-${String(monthNumber).padStart(2, '0')}`
  const selectedDay = Number(selectedDate.slice(8, 10)) || 1
  const lastDay = new Date(Date.UTC(year, monthNumber, 0)).getUTCDate()
  const day = Math.min(selectedDay, lastDay)
  const date = `${month}-${String(day).padStart(2, '0')}`

  return `/growth?month=${month}&date=${date}`
}

export default function MonthPicker({
  year,
  monthNumber,
  selectedDate,
}: MonthPickerProps) {
  const [isOpen, setIsOpen] = useState(false)
  const [pickerYear, setPickerYear] = useState(year)

  return (
    <div className="relative">
      <button
        type="button"
        onClick={() => {
          setPickerYear(year)
          setIsOpen((current) => !current)
        }}
        aria-expanded={isOpen}
        className="flex items-center gap-1 rounded-full px-2 py-1 font-extrabold text-gray-800 hover:bg-amber-50"
      >
        {year}년 {monthNumber}월
        <ChevronDown className={`h-4 w-4 text-gray-400 transition-transform ${isOpen ? 'rotate-180' : ''}`} />
      </button>

      {isOpen && (
        <>
          <button
            type="button"
            aria-label="연월 선택 닫기"
            onClick={() => setIsOpen(false)}
            className="fixed inset-0 z-40 cursor-default bg-transparent"
          />
          <div className="absolute left-1/2 top-full z-50 mt-2 w-72 -translate-x-1/2 rounded-3xl bg-white p-4 shadow-xl ring-1 ring-amber-100">
            <div className="flex items-center justify-between">
              <button
                type="button"
                onClick={() => setPickerYear((current) => current - 1)}
                aria-label="이전 해"
                className="flex h-9 w-9 items-center justify-center rounded-full text-gray-600 hover:bg-amber-50"
              >
                <ChevronLeft className="h-5 w-5" />
              </button>
              <p className="font-extrabold text-gray-900">{pickerYear}년</p>
              <button
                type="button"
                onClick={() => setPickerYear((current) => current + 1)}
                aria-label="다음 해"
                className="flex h-9 w-9 items-center justify-center rounded-full text-gray-600 hover:bg-amber-50"
              >
                <ChevronRight className="h-5 w-5" />
              </button>
            </div>

            <div className="mt-3 grid grid-cols-4 gap-2">
              {Array.from({ length: 12 }, (_, index) => index + 1).map((month) => {
                const isSelected = pickerYear === year && month === monthNumber

                return (
                  <Link
                    key={month}
                    href={getMonthHref(pickerYear, month, selectedDate)}
                    onClick={() => setIsOpen(false)}
                    className={
                      isSelected
                        ? 'rounded-2xl bg-amber-500 px-2 py-2.5 text-center text-sm font-extrabold text-white'
                        : 'rounded-2xl bg-gray-50 px-2 py-2.5 text-center text-sm font-bold text-gray-700 hover:bg-amber-50'
                    }
                  >
                    {month}월
                  </Link>
                )
              })}
            </div>
          </div>
        </>
      )}
    </div>
  )
}
