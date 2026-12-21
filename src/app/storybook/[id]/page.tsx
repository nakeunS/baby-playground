import { notFound, redirect } from 'next/navigation'
import StorybookReader from '@/components/storybook/StorybookReader'
import { createSupabaseServerClient } from '@/lib/supabase/server'

type StorybookDetailPageProps = {
  params: Promise<{ id: string }>
}

function parsePages(value: unknown): string[] {
  if (!Array.isArray(value)) return []
  return value.filter((page): page is string => typeof page === 'string' && page.trim() !== '')
}

export default async function StorybookDetailPage({ params }: StorybookDetailPageProps) {
  const { id } = await params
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

  const { data: story } = await supabase
    .from('storybooks')
    .select('id, author_id, title, theme, pages')
    .eq('id', id)
    .eq('family_id', profile.family_id)
    .single()

  if (!story) {
    notFound()
  }

  const pages = parsePages(story.pages)
  if (pages.length !== 5) {
    notFound()
  }

  return (
    <main className="min-h-screen bg-[#FFF9F2] px-4 pb-28 pt-20">
      <div className="mx-auto w-full max-w-md">
        <StorybookReader
          id={story.id}
          title={story.title}
          theme={story.theme}
          pages={pages}
          canDelete={profile.role === 'owner' && story.author_id === user.id}
        />
      </div>
    </main>
  )
}
