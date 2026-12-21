'use server'

import { revalidatePath } from 'next/cache'
import { createSupabaseServerClient } from '@/lib/supabase/server'

export type GeneratedStory = {
  title: string
  theme: string
  pages: string[]
}

export type CreateStoryResult =
  | { success: true; story: GeneratedStory }
  | { success: false; error: string }

type GeminiPart = {
  text?: string
}

type GeminiCandidate = {
  content?: {
    parts?: GeminiPart[]
  }
}

type GeminiResponse = {
  candidates?: GeminiCandidate[]
  error?: {
    message?: string
    status?: string
  }
}

class GeminiRequestError extends Error {
  status: number

  constructor(status: number, message: string) {
    super(message)
    this.status = status
  }
}

function sleep(milliseconds: number) {
  return new Promise((resolve) => setTimeout(resolve, milliseconds))
}

async function requireFamilyOwner() {
  const supabase = await createSupabaseServerClient()
  if (!supabase) {
    throw new Error('서버 연결 오류가 발생했습니다.')
  }

  const {
    data: { user },
  } = await supabase.auth.getUser()

  if (!user) {
    throw new Error('로그인이 필요합니다.')
  }

  const { data: profile } = await supabase
    .from('profiles')
    .select('family_id, role')
    .eq('id', user.id)
    .single()

  if (!profile?.family_id) {
    throw new Error('소속된 가족이 없습니다.')
  }

  if (profile.role !== 'owner') {
    throw new Error('동화를 만들 권한이 없습니다.')
  }

  return { supabase, user, profile }
}

function parseStoryJson(text: string): { title: string; pages: string[] } | null {
  const cleaned = text
    .trim()
    .replace(/^```(?:json)?\s*/i, '')
    .replace(/\s*```$/, '')

  try {
    const parsed = JSON.parse(cleaned) as unknown
    if (!parsed || typeof parsed !== 'object') return null

    const record = parsed as Record<string, unknown>
    const title = typeof record.title === 'string' ? record.title.trim() : ''
    const pages = Array.isArray(record.pages)
      ? record.pages
          .filter((page): page is string => typeof page === 'string')
          .map((page) => page.trim())
          .filter(Boolean)
      : []

    if (!title || pages.length !== 5) return null
    if (title.length > 60 || pages.some((page) => page.length > 500)) return null

    return { title, pages }
  } catch {
    return null
  }
}

async function requestStory(apiKey: string, theme: string) {
  const response = await fetch(
    'https://generativelanguage.googleapis.com/v1beta/models/gemini-3.5-flash-lite:generateContent',
    {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-goog-api-key': apiKey,
      },
      body: JSON.stringify({
        systemInstruction: {
          parts: [
            {
              text: [
                '너는 부모가 아이에게 읽어주는 짧은 한국어 동화를 쓰는 작가다.',
                '사용자가 적은 주인공, 장소, 사건, 분위기를 반영해 기승전결이 있는 이야기를 만든다.',
                '제목 1개와 정확히 5페이지 분량의 본문을 만든다.',
                '각 페이지는 2~3문장, 전체는 아이가 한 번에 듣기 좋은 길이로 쓴다.',
                '어려운 단어와 무서운 장면, 폭력, 죽음, 이별, 훈계는 피한다.',
                '실제 아이 이름이나 개인정보를 만들지 않는다.',
                '기존 동화나 저작권 있는 작품의 문장을 그대로 가져오지 않는다.',
                '마지막 페이지는 안심되고 따뜻하게 마무리한다.',
                '설명이나 마크다운 없이 JSON 객체만 출력한다.',
                'JSON 형식은 {"title":"제목","pages":["1페이지","2페이지","3페이지","4페이지","5페이지"]} 이다.',
              ].join('\n'),
            },
          ],
        },
        contents: [
          {
            role: 'user',
            parts: [
              {
                text: `사용자가 원하는 동화:\n${theme}`,
              },
            ],
          },
        ],
        generationConfig: {
          maxOutputTokens: 1400,
          temperature: 0.8,
          responseMimeType: 'application/json',
        },
      }),
      cache: 'no-store',
    },
  )

  const data = (await response.json().catch(() => null)) as GeminiResponse | null

  if (!response.ok) {
    if (response.status === 400 || response.status === 401 || response.status === 403) {
      throw new Error('Gemini API 키를 확인해 주세요. 키를 바꾼 뒤에는 개발 서버를 재시작해야 합니다.')
    }
    if (response.status === 429) {
      throw new Error('Gemini 무료 사용 한도에 걸렸습니다. 잠시 뒤 다시 시도해 주세요.')
    }
    if (response.status === 500 || response.status === 503) {
      throw new GeminiRequestError(
        response.status,
        'Gemini 서버가 잠시 혼잡합니다. 조금 뒤 다시 시도해 주세요.',
      )
    }
    throw new Error(`동화 생성에 실패했습니다. (${response.status})`)
  }

  return data?.candidates?.[0]?.content?.parts
    ?.map((part) => part.text ?? '')
    .join('')
    .trim()
}

async function requestStoryWithRetry(apiKey: string, theme: string) {
  try {
    return await requestStory(apiKey, theme)
  } catch (error) {
    if (
      error instanceof GeminiRequestError
      && (error.status === 500 || error.status === 503)
    ) {
      await sleep(2000)
      return requestStory(apiKey, theme)
    }

    throw error
  }
}

export async function createAiStory(theme: string): Promise<CreateStoryResult> {
  const trimmedTheme = theme.trim()

  if (!trimmedTheme) {
    return { success: false, error: '동화 주제를 먼저 적어 주세요.' }
  }

  if (trimmedTheme.length > 200) {
    return { success: false, error: '주제는 200자 이내로 적어 주세요.' }
  }

  const apiKey = process.env.GEMINI_API_KEY
  if (!apiKey) {
    return {
      success: false,
      error: 'GEMINI_API_KEY가 없습니다. .env.local에 키를 넣고 개발 서버를 재시작해 주세요.',
    }
  }

  try {
    await requireFamilyOwner()

    const firstText = await requestStoryWithRetry(apiKey, trimmedTheme)
    let parsed = firstText ? parseStoryJson(firstText) : null

    if (!parsed) {
      const retryText = await requestStoryWithRetry(apiKey, trimmedTheme)
      parsed = retryText ? parseStoryJson(retryText) : null
    }

    if (!parsed) {
      return {
        success: false,
        error: 'AI가 동화 형식을 맞추지 못했습니다. 주제를 조금 바꿔 다시 시도해 주세요.',
      }
    }

    return {
      success: true,
      story: {
        title: parsed.title,
        theme: trimmedTheme,
        pages: parsed.pages,
      },
    }
  } catch (error) {
    if (error instanceof Error) {
      return { success: false, error: error.message }
    }

    return { success: false, error: '동화를 만드는 중 알 수 없는 오류가 발생했습니다.' }
  }
}


export type SaveStoryResult =
  | { success: true; id: string }
  | { success: false; error: string }

export type DeleteStoryResult =
  | { success: true }
  | { success: false; error: string }

export async function saveAiStory(story: GeneratedStory): Promise<SaveStoryResult> {
  const title = story.title.trim()
  const theme = story.theme.trim()
  const pages = story.pages.map((page) => page.trim()).filter(Boolean)

  if (!title || title.length > 60) {
    return { success: false, error: '동화 제목을 확인해 주세요.' }
  }

  if (!theme || theme.length > 200) {
    return { success: false, error: '동화 주제를 확인해 주세요.' }
  }

  if (pages.length !== 5 || pages.some((page) => page.length > 500)) {
    return { success: false, error: '동화는 다섯 페이지여야 저장할 수 있습니다.' }
  }

  try {
    const { supabase, user, profile } = await requireFamilyOwner()

    const { data, error } = await supabase
      .from('storybooks')
      .insert({
        family_id: profile.family_id,
        author_id: user.id,
        title,
        theme,
        pages,
      })
      .select('id')
      .single()

    if (error || !data) {
      return { success: false, error: '동화를 저장하지 못했습니다. 잠시 뒤 다시 시도해 주세요.' }
    }

    revalidatePath('/storybook')
    return { success: true, id: data.id }
  } catch (error) {
    if (error instanceof Error) {
      return { success: false, error: error.message }
    }

    return { success: false, error: '동화를 저장하는 중 알 수 없는 오류가 발생했습니다.' }
  }
}

export async function deleteAiStory(id: string): Promise<DeleteStoryResult> {
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(id)) {
    return { success: false, error: '동화 정보를 확인해 주세요.' }
  }

  try {
    const { supabase, user, profile } = await requireFamilyOwner()

    const { error } = await supabase
      .from('storybooks')
      .delete()
      .eq('id', id)
      .eq('family_id', profile.family_id)
      .eq('author_id', user.id)

    if (error) {
      return { success: false, error: '동화를 삭제하지 못했습니다. 잠시 뒤 다시 시도해 주세요.' }
    }

    revalidatePath('/storybook')
    return { success: true }
  } catch (error) {
    if (error instanceof Error) {
      return { success: false, error: error.message }
    }

    return { success: false, error: '동화를 삭제하는 중 알 수 없는 오류가 발생했습니다.' }
  }
}