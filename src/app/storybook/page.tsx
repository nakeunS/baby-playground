import Link from 'next/link'
import { redirect } from 'next/navigation'
import StorybookGenerator from '@/components/storybook/StorybookGenerator'
import { createSupabaseServerClient } from '@/lib/supabase/server'

export default async function StorybookPage() {
  const supabase = await createSupabaseServerClient()
  if (!supabase) {
    redirect(`/auth/login?error=${encodeURIComponent('서버 연결 오류가 발생했습니다.')}`)
  }

  const {
    data: { user },
  } = await supabase.auth.getUser()

  if (!user) {
    redirect(`/auth/login?error=${encodeURIComponent('로그인이 필요한 메뉴입니다')}`)
  }

  const { data: profile } = await supabase
    .from('profiles')
    .select('family_id, role')
    .eq('id', user.id)
    .single()

  if (!profile?.family_id) {
    redirect(`/auth/login?error=${encodeURIComponent('소속된 가족이 없습니다.')}`)
  }

  const { data: savedStories } = await supabase
    .from('storybooks')
    .select('id, title, theme, created_at')
    .eq('family_id', profile.family_id)
    .order('created_at', { ascending: false })
    .limit(30)

  return (
    <main className="min-h-screen bg-[#FFF9F2] px-4 pb-28 pt-20">
      <div className="mx-auto flex w-full max-w-md flex-col gap-5">
        <header>
          <p className="text-xs font-extrabold tracking-[0.2em] text-amber-600">STORYBOOK</p>
          <h1 className="mt-2 text-3xl font-black text-gray-900">동화책</h1>
          <p className="mt-2 text-sm leading-relaxed text-gray-500">
            주제를 적으면 AI가 다섯 페이지짜리 짧은 동화를 만들어줍니다.
          </p>
        </header>

        <StorybookGenerator canGenerate={profile.role === 'owner'} />

        <section className="rounded-3xl bg-white p-5 shadow-sm ring-1 ring-amber-100">
          <div className="flex items-end justify-between gap-3">
            <div>
              <h2 className="text-lg font-black text-gray-900">가족 책장</h2>
              <p className="mt-1 text-xs font-semibold text-gray-400">
                저장한 동화를 다시 읽을 수 있어요.
              </p>
            </div>
            <span className="rounded-full bg-amber-50 px-3 py-1 text-xs font-extrabold text-amber-700">
              {savedStories?.length ?? 0}권
            </span>
          </div>

          {savedStories && savedStories.length > 0 ? (
            <div className="mt-4 flex flex-col gap-2">
              {savedStories.map((story) => (
                <Link
                  key={story.id}
                  href={`/storybook/${story.id}`}
                  className="rounded-2xl bg-[#FFF9F2] px-4 py-3 ring-1 ring-amber-100"
                >
                  <span className="block truncate text-sm font-extrabold text-gray-900">
                    {story.title}
                  </span>
                  <span className="mt-1 block truncate text-xs font-semibold text-gray-400">
                    {story.theme}
                  </span>
                  <span className="mt-2 block text-[11px] font-bold text-amber-600">
                    {new Date(story.created_at).toLocaleDateString('ko-KR', {
                      timeZone: 'Asia/Seoul',
                      year: 'numeric',
                      month: 'long',
                      day: 'numeric',
                    })}
                  </span>
                </Link>
              ))}
            </div>
          ) : (
            <p className="mt-4 rounded-2xl bg-gray-50 px-4 py-5 text-center text-sm font-semibold text-gray-400">
              아직 저장한 동화가 없어요.
            </p>
          )}
        </section>
      </div>
    </main>
  )
}