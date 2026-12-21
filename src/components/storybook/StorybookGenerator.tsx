'use client'

import { useState } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import {
  createAiStory,
  saveAiStory,
  type GeneratedStory,
} from '@/app/actions/ai-storybook'

export default function StorybookGenerator({
  canGenerate,
}: {
  canGenerate: boolean
}) {
  const [theme, setTheme] = useState('')
  const [story, setStory] = useState<GeneratedStory | null>(null)
  const [pageIndex, setPageIndex] = useState(0)
  const [error, setError] = useState('')
  const [isCreating, setIsCreating] = useState(false)
  const [isSaving, setIsSaving] = useState(false)
  const [savedId, setSavedId] = useState('')
  const router = useRouter()

  async function handleCreate() {
    if (!canGenerate || isCreating) return

    setIsCreating(true)
    setError('')
    setSavedId('')

    try {
      const result = await createAiStory(theme)
      if (!result.success) {
        setError(result.error)
        return
      }

      setStory(result.story)
      setPageIndex(0)
    } catch {
      setError('동화를 만드는 중 오류가 발생했습니다. 잠시 뒤 다시 시도해 주세요.')
    } finally {
      setIsCreating(false)
    }
  }

  async function handleSave() {
    if (!story || isSaving || savedId) return

    setIsSaving(true)
    setError('')

    try {
      const result = await saveAiStory(story)
      if (!result.success) {
        setError(result.error)
        return
      }

      setSavedId(result.id)
      router.refresh()
    } catch {
      setError('동화를 저장하는 중 오류가 발생했습니다. 잠시 뒤 다시 시도해 주세요.')
    } finally {
      setIsSaving(false)
    }
  }

  return (
    <div className="flex flex-col gap-5">
      <section className="rounded-3xl bg-white p-5 shadow-sm ring-1 ring-amber-100">
        <label htmlFor="story-theme" className="text-sm font-extrabold text-gray-900">
          어떤 이야기를 만들까요?
        </label>
        <textarea
          id="story-theme"
          value={theme}
          onChange={(event) => setTheme(event.target.value)}
          maxLength={200}
          rows={3}
          placeholder="예: 비 오는 날 작은 토끼가 친구와 우산을 나눠 쓰는 포근한 이야기"
          className="mt-3 w-full resize-none rounded-2xl border border-amber-100 bg-[#FFF9F2] px-4 py-3 text-sm leading-relaxed text-gray-800 outline-none placeholder:text-gray-400 focus:border-amber-300"
        />
        <p className="mt-2 text-xs leading-relaxed text-gray-400">
          주인공, 장소, 분위기까지 자유롭게 적어주세요. <br/>예: 잠자기 전에 읽을 차분한 이야기
        </p>

        {error && (
          <p className="mt-4 rounded-2xl bg-red-50 px-4 py-3 text-sm font-semibold text-red-600">
            {error}
          </p>
        )}

        {!canGenerate && (
          <p className="mt-4 rounded-2xl bg-gray-50 px-4 py-3 text-sm font-semibold text-gray-500">
            동화 만들기는 가족 owner 계정에서만 사용할 수 있습니다.
          </p>
        )}

        <button
          type="button"
          onClick={handleCreate}
          disabled={!canGenerate || isCreating || !theme.trim()}
          className="mt-5 w-full rounded-2xl bg-amber-500 px-4 py-3.5 text-sm font-extrabold text-white shadow-sm disabled:cursor-not-allowed disabled:bg-gray-200 disabled:text-gray-400"
        >
          {isCreating ? '동화를 만들고 있어요…' : story ? '새 동화 만들기' : 'AI 동화 만들기'}
        </button>
      </section>

      {story && (
        <section className="overflow-hidden rounded-[2rem] bg-white shadow-sm ring-1 ring-amber-100">
          <div className="bg-gradient-to-br from-amber-100 via-[#FFF3D6] to-rose-100 px-6 py-8 text-center">
            <p className="text-xs font-extrabold tracking-[0.2em] text-amber-700">오늘의 동화</p>
            <h2 className="mt-3 text-2xl font-black leading-snug text-gray-900">{story.title}</h2>
            <p className="mt-2 text-xs font-semibold text-gray-500">{story.theme}</p>
          </div>

          <div className="flex min-h-64 flex-col px-6 py-7">
            <p className="flex-1 whitespace-pre-line text-lg font-semibold leading-9 text-gray-800">
              {story.pages[pageIndex]}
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

              <div className="flex items-center gap-1.5" aria-label={`${pageIndex + 1} / ${story.pages.length} 페이지`}>
                {story.pages.map((_, index) => (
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
                onClick={() => setPageIndex((current) => Math.min(story.pages.length - 1, current + 1))}
                disabled={pageIndex === story.pages.length - 1}
                className="rounded-full bg-amber-500 px-4 py-2 text-sm font-bold text-white disabled:opacity-30"
              >
                다음
              </button>
            </div>

            <div className="mt-6 border-t border-amber-100 pt-5">
              {savedId ? (
                <Link
                  href={`/storybook/${savedId}`}
                  className="block w-full rounded-2xl bg-emerald-500 px-4 py-3.5 text-center text-sm font-extrabold text-white"
                >
                  저장됐어요 · 책장에서 열기
                </Link>
              ) : (
                <button
                  type="button"
                  onClick={handleSave}
                  disabled={isSaving}
                  className="w-full rounded-2xl bg-gray-900 px-4 py-3.5 text-sm font-extrabold text-white disabled:bg-gray-200 disabled:text-gray-400"
                >
                  {isSaving ? '책장에 저장하고 있어요…' : '가족 책장에 저장하기'}
                </button>
              )}
            </div>
          </div>
        </section>
      )}
    </div>
  )
}