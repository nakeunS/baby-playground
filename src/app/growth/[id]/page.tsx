import { createSupabaseServerClient } from '@/lib/supabase/server'
import { getPost } from '@/data/post'
import { notFound, redirect } from 'next/navigation'
import MediaCarousel from '@/components/post/MediaCarousel'
import Link from 'next/link'
import Image from 'next/image'
import LikeButton from '@/components/post/LikeButton'
import CommentSection from '@/components/post/CommentSection'
import { deletePost } from '@/app/actions/post'
import DeleteButton from '@/components/common/DeleteButton'
import { ChevronLeft, Edit3 } from 'lucide-react'

type CommentType = {
  id: string
  content: string
  created_at: string
  parent_id: string | null
  user_id: string
  profiles: {
    display_name: string | null
    avatar_url: string | null
  } | null
}

type PostDetailType = {
  id: string
  image_url: string
  content: string | null
  created_at: string
  event_date: string | null
  author_id: string
  profiles: {
    display_name: string | null
    avatar_url: string | null
  } | null
  likes: { 
    user_id: string 
    profiles: {
      display_name: string | null
      avatar_url: string | null
    } | null
  }[]
  comments: CommentType[]
}

export default async function GrowthDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params

  const supabase = await createSupabaseServerClient()
  if (!supabase) redirect('/auth/login')

  const { data: { user } } = await supabase.auth.getUser()
  if (!user) redirect('/auth/login')

  const data = await getPost(id)

  if( !data ){
    notFound()
  }

  const post = data as unknown as PostDetailType
  const author = post.profiles

  const diaryDate = post.event_date ?? new Date(post.created_at).toLocaleDateString('en-CA', { timeZone: 'Asia/Seoul' })
  const [diaryYear, diaryMonth, diaryDay] = diaryDate.split('-').map(Number)
  const dateString = `${diaryYear}년 ${diaryMonth}월 ${diaryDay}일 일기`

  const mediaList = (post.image_url || '')
    .split(',')
    .map(url => url.trim())
    .filter(url => url !== '')
    .map((url) => {
      const isVideo = url.toLowerCase().match(/\.(mp4|mov|webm)$/i)
      return {
        type: isVideo ? 'video' : 'image',
        url: url
      }
    })

  const totalLikes = post.likes?.length || 0
  const hasLiked = user ? post.likes?.some(like => like.user_id === user.id) : false
  const isOwner = user?.id === post.author_id

  const handleDelete = async () => {
    'use server'
    await deletePost(post.id, post.image_url)
  }

  return (
    <>
      {/* pc화면 */}
      <main className="hidden md:flex fixed inset-0 items-center justify-center bg-[#FFF9F2]/50 p-4 sm:p-8 backdrop-blur-sm z-50">
        <Link href={`/growth?month=${diaryDate.slice(0, 7)}&date=${diaryDate}`} className="fixed inset-0 -z-10" />
        <div className="bg-white w-full max-w-5xl max-h-[90vh] rounded-xl overflow-hidden flex flex-col md:flex-row shadow-2xl relative">
          
          <div className="w-full md:w-[60%] bg-black flex items-center justify-center relative min-h-[40vh] md:min-h-0">
            <MediaCarousel media={mediaList} />
          </div>

          <div className="w-full md:w-[40%] flex flex-col h-full max-h-[50vh] md:max-h-[90vh] bg-white">
            
            <div className="flex items-center gap-3 p-4 border-b border-gray-100">
              <div className="w-9 h-9 bg-amber-100 rounded-full flex items-center justify-center text-lg shadow-inner overflow-hidden">
                {author?.avatar_url ? (
                  <Image src={author.avatar_url} alt="프로필" width={36} height={36} className="object-cover w-full h-full" />
                ) : (
                  "😀"
                )}
              </div>
              <p className="font-bold text-sm text-gray-900">{author?.display_name || '알 수 없음'}</p>
              
              {isOwner && (
                <div className="flex items-center gap-2 ml-auto">
                  <Link 
                    href={`/growth/${post.id}/edit`} 
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-gray-100 hover:bg-gray-200 text-gray-700 text-xs font-bold rounded-lg transition-colors">
                    <Edit3 className="w-3.5 h-3.5" /> 수정
                  </Link>
                  <DeleteButton onDeleteAction={handleDelete} />
                </div>
              )}
            </div>

            <div className="p-4 flex-1 overflow-y-auto scrollbar-hide flex flex-col gap-4">
              {post.content && (
                <div className="text-sm text-gray-800 leading-relaxed whitespace-pre-wrap">
                  <span className="font-bold mr-2">{author?.display_name}</span>
                  {post.content}
                </div>
              )}
              <p className="text-[11px] text-gray-400">{dateString}</p>

              {post.likes && post.likes.length > 0 && (
                <div className="flex flex-col gap-1.5 pt-2 border-t border-gray-100">
                  <div className="flex flex-col gap-1 max-h-24 overflow-y-auto scrollbar-hide">
                    {post.likes.map((like) => (
                      <div key={like.user_id} className="flex items-center gap-2 text-xs text-gray-800">
                        <div className="w-4 h-4 bg-amber-100 rounded-full overflow-hidden flex items-center justify-center shrink-0">
                          {like.profiles?.avatar_url ? (
                            <Image src={like.profiles.avatar_url} alt="프로필" width={16} height={16} className="object-cover w-full h-full" />
                          ) : (
                            "😀"
                          )}
                        </div>
                        <span className="font-semibold">{like.profiles?.display_name || '알 수 없음'}님이 좋아합니다.</span>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              <CommentSection postId={post.id} comments={post.comments || []} currentUserId={user?.id} />
            </div>
            
            <div className="p-4 border-t border-gray-100 bg-white">
              <div className="flex items-center gap-4 mb-2">
                <LikeButton postId={post.id} initialHasLiked={hasLiked} totalLikes={totalLikes} likes={post.likes || []} />
              </div>
            </div>

          </div>
        </div>
      </main>


      {/* 모바일 화면 */}
      <main className="flex md:hidden flex-col min-h-screen bg-white pt-15 pb-24">
        <div className="flex items-center justify-between px-4 h-14 border-b border-gray-100 bg-white sticky top-0 z-30">
          <div className="flex items-center gap-3">
            <Link href={`/growth?month=${diaryDate.slice(0, 7)}&date=${diaryDate}`} className="text-sm text-gray-800 font-bold"><ChevronLeft className="w-5 h-5" /></Link>
            <span className="font-extrabold text-sm text-gray-900">육아일기</span>
          </div>
          {isOwner && (
            <div className="flex items-center gap-2 text-xs font-semibold">
              <Link 
                href={`/growth/${post.id}/edit`} 
                className="inline-flex items-center gap-1 px-2.5 py-1.5 bg-gray-100 hover:bg-gray-200 text-gray-700 text-xs font-bold rounded-lg transition-colors">
                <Edit3 className="w-3.5 h-3.5" /> 수정
              </Link>
              <DeleteButton onDeleteAction={handleDelete} />
            </div>
          )}
        </div>

        <div className="flex items-center gap-3 p-3 border-b border-gray-50">
          <div className="w-8 h-8 bg-amber-100 rounded-full flex items-center justify-center text-sm shadow-inner overflow-hidden">
            {author?.avatar_url ? (
              <Image src={author.avatar_url} alt="프로필" width={32} height={32} className="object-cover w-full h-full" />
            ) : (
              "😀"
            )}
          </div>
          <p className="font-bold text-xs text-gray-900">{author?.display_name || '알 수 없음'}</p>
        </div>

        <div className="w-full aspect-square bg-black flex items-center justify-center relative">
          <MediaCarousel media={mediaList} />
        </div>

        <div className="px-4 pt-3 pb-1 border-b border-gray-100">
          <div className="flex items-center gap-4 mb-2">
            <LikeButton postId={post.id} initialHasLiked={hasLiked} totalLikes={totalLikes} likes={post.likes || []} />
          </div>
        </div>

        <div className="px-4 py-3 border-b border-gray-100 text-sm">
          {post.content && (
            <div className="text-gray-800 leading-relaxed whitespace-pre-wrap mb-1">
              {post.content}
            </div>
          )}
          <p className="text-[10px] text-gray-400">{dateString}</p>
        </div>

        <div className="px-4 py-2">
          <CommentSection postId={post.id} comments={post.comments || []} currentUserId={user?.id} />
        </div>

      </main>
    </>
  )
}