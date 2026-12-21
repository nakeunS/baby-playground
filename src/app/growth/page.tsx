import Link from 'next/link'
import Image from 'next/image'
import { createSupabaseServerClient } from '@/lib/supabase/server'
import { redirect } from 'next/navigation'
import { ChevronLeft, ChevronRight } from 'lucide-react'
import CareLogSection, { type CareLog } from '@/components/diary/CareLogSection'
import MonthlySummarySection from '@/components/diary/MonthlySummarySection'
import MonthPicker from '@/components/diary/MonthPicker'

type PostType = {
  id: string
  image_url: string
  content: string | null
  created_at: string
  event_date: string | null
  profiles: {
    display_name: string | null
    avatar_url: string | null
  } | null
}

type DiaryPageProps = {
  searchParams: Promise<{
    month?: string
    date?: string
  }>
}

function getTodayInSeoul() {
  return new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Seoul' })
}

function isValidDate(value: string | undefined): value is string {
  if (!value || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false
  const [year, month, day] = value.split('-').map(Number)
  const date = new Date(Date.UTC(year, month - 1, day))
  return date.getUTCFullYear() === year
    && date.getUTCMonth() === month - 1
    && date.getUTCDate() === day
}

function isValidMonth(value: string | undefined): value is string {
  if (!value || !/^\d{4}-\d{2}$/.test(value)) return false
  const month = Number(value.slice(5, 7))
  return month >= 1 && month <= 12
}

function addMonths(month: string, amount: number) {
  const [year, monthNumber] = month.split('-').map(Number)
  const date = new Date(Date.UTC(year, monthNumber - 1 + amount, 1))
  return `${date.getUTCFullYear()}-${String(date.getUTCMonth() + 1).padStart(2, '0')}`
}

function addDays(date: string, amount: number) {
  const [year, month, day] = date.split('-').map(Number)
  const result = new Date(Date.UTC(year, month - 1, day + amount))
  return result.toISOString().slice(0, 10)
}

function subtractOneYear(date: string) {
  const [year, month, day] = date.split('-').map(Number)
  const result = new Date(Date.UTC(year - 1, month - 1, day))
  if (result.getUTCMonth() !== month - 1) {
    return `${year - 1}-02-28`
  }
  return result.toISOString().slice(0, 10)
}

function formatDateLabel(date: string) {
  const [, month, day] = date.split('-').map(Number)
  return `${month}월 ${day}일`
}

export default async function DiaryCalendarPage({ searchParams }: DiaryPageProps) {
  const params = await searchParams
  const today = getTodayInSeoul()
  const selectedDate = isValidDate(params.date) ? params.date : today
  const month = isValidMonth(params.month) ? params.month : selectedDate.slice(0, 7)
  const monthStart = `${month}-01`
  const nextMonthStart = `${addMonths(month, 1)}-01`
  const [year, monthNumber] = month.split('-').map(Number)
  const firstDay = new Date(Date.UTC(year, monthNumber - 1, 1)).getUTCDay()
  const daysInMonth = new Date(Date.UTC(year, monthNumber, 0)).getUTCDate()
  const calendarCells = [
    ...Array.from({ length: firstDay }, () => null),
    ...Array.from({ length: daysInMonth }, (_, index) => index + 1),
  ]

  const supabase = await createSupabaseServerClient()
  if (!supabase) {
    redirect(`/auth/login?error=${encodeURIComponent('서버 연결 오류가 발생했습니다.')}`)
  }

  const { data: { user } } = await supabase.auth.getUser()
  let posts: PostType[] = []
  let memoryPosts: PostType[] = []
  let careLogs: CareLog[] = []
  const careLogDates = new Set<string>()
  let isOwner = false
  const oneYearAgo = subtractOneYear(selectedDate)
  const memoryStart = addDays(oneYearAgo, -3)
  const memoryEnd = addDays(oneYearAgo, 4)

  if (user) {
    const { data: profile } = await supabase
      .from('profiles')
      .select('family_id, role')
      .eq('id', user.id)
      .single()

    isOwner = profile?.role === 'owner'

    if (profile?.family_id) {
      const { data } = await supabase
        .from('posts')
        .select(`
          id,
          image_url,
          content,
          created_at,
          event_date,
          profiles ( display_name, avatar_url )
        `)
        .eq('family_id', profile.family_id)
        .gte('event_date', monthStart)
        .lt('event_date', nextMonthStart)
        .order('event_date', { ascending: false })
        .order('created_at', { ascending: false })

      if (data) {
        posts = data as unknown as PostType[]
      }

      const { data: memoryData } = await supabase
        .from('posts')
        .select(`
          id,
          image_url,
          content,
          created_at,
          event_date,
          profiles ( display_name, avatar_url )
        `)
        .eq('family_id', profile.family_id)
        .gte('event_date', memoryStart)
        .lt('event_date', memoryEnd)
        .order('event_date', { ascending: false })
        .order('created_at', { ascending: false })

      if (memoryData) {
        memoryPosts = memoryData as unknown as PostType[]
      }

      const careStart = `${addDays(selectedDate, -6)}T00:00:00+09:00`
      const careEnd = `${addDays(selectedDate, 1)}T00:00:00+09:00`
      const { data: careData } = await supabase
        .from('care_logs')
        .select('id, author_id, type, amount, unit, note, logged_at, ended_at')
        .eq('family_id', profile.family_id)
        .gte('logged_at', careStart)
        .lt('logged_at', careEnd)
        .order('logged_at', { ascending: true })

      if (careData) {
        careLogs = careData as unknown as CareLog[]
      }
      const { data: monthCareData } = await supabase
        .from('care_logs')
        .select('logged_at')
        .eq('family_id', profile.family_id)
        .gte('logged_at', `${monthStart}T00:00:00+09:00`)
        .lt('logged_at', `${nextMonthStart}T00:00:00+09:00`)

      for (const log of monthCareData ?? []) {
        careLogDates.add(
          new Date(log.logged_at).toLocaleDateString('en-CA', { timeZone: 'Asia/Seoul' }),
        )
      }
    }
  }

  const postsByDate = new Map<string, PostType[]>()
  for (const post of posts) {
    if (!post.event_date) continue
    const datePosts = postsByDate.get(post.event_date) ?? []
    datePosts.push(post)
    postsByDate.set(post.event_date, datePosts)
  }

  const selectedPosts = postsByDate.get(selectedDate) ?? []
  const exactMemoryPosts = memoryPosts.filter((post) => post.event_date === oneYearAgo)
  const shownMemoryPosts = exactMemoryPosts.length > 0 ? exactMemoryPosts : memoryPosts
  const previousMonth = addMonths(month, -1)
  const nextMonth = addMonths(month, 1)

  return (
    <main className="min-h-screen bg-[#FFF9F2] pt-16 pb-24">
      <div className="max-w-md mx-auto bg-white rounded-xl border border-gray-100 min-h-[80vh] pb-6">
        <section className="p-4 pt-5">
          <div className="flex items-center justify-between mb-4">
            <Link
              href={`/growth?month=${previousMonth}&date=${previousMonth}-01`}
              className="w-9 h-9 flex items-center justify-center rounded-full hover:bg-amber-50 text-gray-600"
              aria-label="이전 달"
            >
              <ChevronLeft className="w-5 h-5" />
            </Link>
            <div className="flex items-center gap-2">
              <MonthPicker
                year={year}
                monthNumber={monthNumber}
                selectedDate={selectedDate}
              />
              <Link
                href={`/growth?month=${today.slice(0, 7)}&date=${today}`}
                className="px-2.5 py-1 rounded-full bg-amber-100 text-amber-700 text-xs font-bold hover:bg-amber-200 transition-colors"
              >
                오늘
              </Link>
            </div>
            <Link
              href={`/growth?month=${nextMonth}&date=${nextMonth}-01`}
              className="w-9 h-9 flex items-center justify-center rounded-full hover:bg-amber-50 text-gray-600"
              aria-label="다음 달"
            >
              <ChevronRight className="w-5 h-5" />
            </Link>
          </div>

          <div className="grid grid-cols-7 text-center text-xs font-bold text-gray-400 mb-2">
            {['일', '월', '화', '수', '목', '금', '토'].map((day) => (
              <div key={day} className="py-1">{day}</div>
            ))}
          </div>

          <div className="grid grid-cols-7 gap-1">
            {calendarCells.map((day, index) => {
              if (day === null) {
                return <div key={`empty-${index}`} className="aspect-square" />
              }

              const date = `${month}-${String(day).padStart(2, '0')}`
              const datePosts = postsByDate.get(date) ?? []
              const firstPost = datePosts[0]
              const firstMediaUrl = firstPost?.image_url?.split(',')[0] ?? ''
              const isVideo = /\.(mp4|mov|webm)$/i.test(firstMediaUrl)
              const isSelected = date === selectedDate
              const isToday = date === today

              return (
                <Link
                  key={date}
                  href={`/growth?month=${month}&date=${date}`}
                  className={`relative aspect-square rounded-lg overflow-hidden border text-left transition-colors ${
                    isSelected
                      ? 'border-amber-500 ring-2 ring-amber-200 bg-amber-50'
                      : 'border-gray-100 bg-gray-50 hover:border-amber-200'
                  }`}
                >
                  {firstMediaUrl && !isVideo ? (
                    <Image
                      src={firstMediaUrl}
                      alt=""
                      width={80}
                      height={80}
                      unoptimized
                      className="absolute inset-0 w-full h-full object-cover opacity-80"
                    />
                  ) : null}
                  <span
                    className={`absolute top-1 left-1 min-w-5 h-5 px-1 rounded-full text-[11px] font-bold flex items-center justify-center ${
                      isToday ? 'bg-amber-500 text-white' : 'bg-white/85 text-gray-700'
                    }`}
                  >
                    {day}
                  </span>
                  {datePosts.length > 1 && (
                    <span className="absolute bottom-1 right-1 px-1.5 py-0.5 rounded-full bg-black/60 text-white text-[10px] font-bold">
                      {datePosts.length}
                    </span>
                  )}
                  {careLogDates.has(date) && (
                    <span
                      className="absolute bottom-1 left-1/2 -translate-x-1/2 w-1.5 h-1.5 rounded-full bg-sky-500"
                      title="육아 기록 있음"
                    />
                  )}
                  {firstMediaUrl && isVideo && (
                    <span className="absolute bottom-1 left-1 text-white text-xs drop-shadow">▶</span>
                  )}
                </Link>
              )
            })}
          </div>
        </section>

        {user && (
          <CareLogSection logs={careLogs} selectedDate={selectedDate} currentUserId={user.id} />
        )}
        {user && <MonthlySummarySection month={month} />}

        {shownMemoryPosts.length > 0 && (
          <section className="px-4 pb-5">
            <div className="rounded-2xl bg-amber-50 border border-amber-100 p-4">
              <p className="text-xs font-bold text-amber-600">추억</p>
              <h2 className="mt-1 font-extrabold text-gray-800">
                {exactMemoryPosts.length > 0 ? (selectedDate === today ? '1년 전 오늘' : '1년 전 이날') : '작년 이맘때'}
              </h2>
              <div className="mt-3 flex flex-col gap-2">
                {shownMemoryPosts.map((post) => {
                  const firstMediaUrl = post.image_url?.split(',')[0] ?? ''
                  const isVideo = /\.(mp4|mov|webm)$/i.test(firstMediaUrl)
                  const title = post.content?.trim().split('\n').filter(Boolean)[0]
                    ?? (post.event_date ? `${formatDateLabel(post.event_date)} 기록` : '기록')

                  return (
                    <Link
                      key={post.id}
                      href={`/growth/${post.id}`}
                      className="flex items-center gap-3 rounded-xl bg-white p-2.5 shadow-sm hover:shadow transition-shadow"
                    >
                      <div className="relative w-14 h-14 shrink-0 rounded-lg overflow-hidden bg-gray-100">
                        {firstMediaUrl && !isVideo ? (
                          <Image src={firstMediaUrl} alt="추억 사진" width={112} height={112} unoptimized className="w-full h-full object-cover" />
                        ) : (
                          <div className="w-full h-full flex items-center justify-center text-xl">{isVideo ? '▶️' : '🌱'}</div>
                        )}
                      </div>
                      <div className="min-w-0">
                        <p className="font-bold text-gray-800 truncate">{title}</p>
                        <p className="mt-0.5 text-xs text-gray-400">
                          {post.event_date} · {post.profiles?.display_name ?? '가족'}
                        </p>
                      </div>
                    </Link>
                  )
                })}
              </div>
            </div>
          </section>
        )}

        <section className="px-4">
          <div className="flex items-center justify-between mb-3">
            <h2 className="font-extrabold text-gray-800">
              {formatDateLabel(selectedDate)} 일기
            </h2>
            <span className="text-xs text-gray-400">{selectedPosts.length}개</span>
          </div>

          {selectedPosts.length === 0 ? (
            <div className="py-12 text-center text-gray-400">
              <p className="text-4xl mb-3">🌱</p>
              <p className="text-sm">이 날은 아직 일기가 없어요.</p>
            </div>
          ) : (
            <div className="flex flex-col gap-3">
              {selectedPosts.map((post) => {
                const firstMediaUrl = post.image_url?.split(',')[0] ?? ''
                const isVideo = /\.(mp4|mov|webm)$/i.test(firstMediaUrl)
                const lines = post.content?.trim().split('\n').filter(Boolean) ?? []
                const title = lines[0] ?? `${formatDateLabel(selectedDate)} 기록`
                const preview = lines.slice(1).join(' ') || post.content?.trim() || ''

                return (
                  <Link
                    key={post.id}
                    href={`/growth/${post.id}`}
                    className="flex gap-3 p-3 rounded-xl border border-gray-100 bg-white shadow-sm hover:border-amber-200 transition-colors"
                  >
                    <div className="relative w-20 h-20 shrink-0 rounded-lg overflow-hidden bg-gray-100">
                      {firstMediaUrl && !isVideo ? (
                        <Image
                          src={firstMediaUrl}
                          alt="일기 사진"
                          width={160}
                          height={160}
                          unoptimized
                          className="w-full h-full object-cover"
                        />
                      ) : (
                        <div className="w-full h-full flex items-center justify-center text-2xl">
                          {isVideo ? '▶️' : '🌱'}
                        </div>
                      )}
                    </div>
                    <div className="min-w-0 flex-1">
                      <p className="font-bold text-gray-800 truncate">{title}</p>
                      {preview && (
                        <p className="mt-1 text-sm text-gray-500 line-clamp-2">{preview}</p>
                      )}
                      <p className="mt-2 text-xs text-gray-400">
                        {post.profiles?.display_name ?? '가족'}
                      </p>
                    </div>
                  </Link>
                )
              })}
            </div>
          )}
        </section>
      </div>
      {isOwner && (
        <Link
          href="/growth/new"
          className="fixed bottom-24 right-4 z-50 px-5 py-3 rounded-full bg-amber-500 text-white font-bold shadow-lg hover:bg-amber-600 transition-colors"
        >
          + 일기 쓰기
        </Link>
      )}
    </main>
  )
}
