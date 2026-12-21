'use client'

import { useState } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { deleteAiStory } from '@/app/actions/ai-storybook'

type StorybookReaderProps = {
  id: string
  title: string
  theme: string
  pages: string[]
  canDelete: boolean
}

export default function StorybookReader({
  id,
  title,
  theme,
  pages,
  canDelete,
}: StorybookReaderProps) {
  const [pageIndex, setPageIndex] = useState(0)
  const [error, setError] = useState('')
  const [isDeleting, setIsDeleting] = useState(false)
  const router = useRouter()

  async function handleDelete() {
    if (isDeleting) return
    if (!window.confirm('이 동화를 책장에서 삭제할까요?')) return

    setIsDeleting(true)
    setError('')

    try {
      const result = await deleteAiStory(id)
      if (!result.success) {
        setError(result.error)
        return
      }

      router.push('/storybook')
      router.refresh()
    } catch {
      setError('동화를 삭제하는 중 오류가 발생했습니다. 잠시 뒤 다시 시도해 주세요.')
    } finally {
      setIsDeleting(false)
    }
  }

  return (
    <section className="overflow-hidden rounded-[2rem] bg-white shadow-sm ring-1 ring-amber-100">
      <div className="bg-gradient-to-br from-amber-100 via-[#FFF3D6] to-rose-100 px-6 py-8 text-center">
        <p className="text-xs font-extrabold tracking-[0.2em] text-amber-700">가족 책장</p>
        <h1 className="mt-3 text-2xl font-black leading-snug text-gray-900">{title}</h1>
        <p className="mt-2 text-xs font-semibold leading-relaxed text-gray-500">{theme}</p>
      </div>

      <div className="flex min-h-72 flex-col px-6 py-7">
        <p className="flex-1 whitespace-pre-line text-lg font-semibold leading-9 text-gray-800">
          {pages[pageIndex]}
        </p>

        <div className="mt-8 flex items-center justify-between">
          <button
            type="button"
            onClick={() => setPageIndex((current) => Math.max(0, current - 1))}
            disabled={pageIndex === 0}
            className="rounded-full bg-gray-100 px-4 py-2 text-sm font-bold text-gray-700 disabled:opacity-30"
          >
            이전
          </button>

          <div className="flex items-center gap-1.5" aria-label={`${pageIndex + 1} / ${pages.length} 페이지`}>
            {pages.map((_, index) => (
              <span
                key={index}
                className={
                  index === pageIndex
                    ? 'h-2 w-6 rounded-full bg-amber-500'
                    : 'h-2 w-2 rounded-full bg-gray-200'
                }
              />
            ))}
          </div>

          <button
            type="button"
            onClick={() => setPageIndex((current) => Math.min(pages.length - 1, current + 1))}
            disabled={pageIndex === pages.length - 1}
            className="rounded-full bg-amber-500 px-4 py-2 text-sm font-bold text-white disabled:opacity-30"
          >
            다음
          </button>
        </div>

        {error && (
          <p className="mt-5 rounded-2xl bg-red-50 px-4 py-3 text-sm font-semibold text-red-600">
            {error}
          </p>
        )}

        <div className="mt-6 flex gap-2 border-t border-amber-100 pt-5">
          <Link
            href="/storybook"
            className="flex-1 rounded-2xl bg-gray-100 px-4 py-3 text-center text-sm font-extrabold text-gray-700"
          >
            책장으로 돌아가기
          </Link>
          {canDelete && (
            <button
              type="button"
              onClick={handleDelete}
              disabled={isDeleting}
              className="rounded-2xl bg-red-50 px-4 py-3 text-sm font-extrabold text-red-600 disabled:opacity-40"
            >
              {isDeleting ? '삭제 중…' : '삭제'}
            </button>
          )}
        </div>
      </div>
    </section>
  )
}
