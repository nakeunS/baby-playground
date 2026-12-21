'use server'

import { createSupabaseServerClient } from '@/lib/supabase/server'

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

export type AiDiaryDraftResult =
  | { success: true; draft: string }
  | { success: false; error: string }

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
    throw new Error('AI 초안을 만들 권한이 없습니다.')
  }
}

function tokenize(text: string) {
  return text
    .toLowerCase()
    .replace(/[^0-9a-z가-힣\s]/g, ' ')
    .split(/\s+/)
    .filter((word) => word.length > 1)
}

function similarity(memo: string, draft: string) {
  const memoWords = new Set(tokenize(memo))
  const draftWords = tokenize(draft)
  if (draftWords.length === 0) return 0
  const copied = draftWords.filter((word) => memoWords.has(word)).length
  return copied / draftWords.length
}

async function requestDraft(
  apiKey: string,
  memo: string,
  eventDate: string,
  copiedDraft?: string,
) {
  const retryInstruction = copiedDraft
    ? [
        '',
        '이전 초안은 메모를 너무 그대로 복사했다. 아래 이전 초안과 다른 문장 구조로 다시 써라.',
        '첫 문장의 시작 표현을 바꾸고, 문장을 합치거나 나눠서 메모와 같은 순서로 나열하지 마라.',
        `이전 초안: ${copiedDraft}`,
      ].join('\n')
    : ''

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
                '너는 부모가 가족과 공유하는 육아일기 초안을 돕는 도우미다.',
                '메모를 그대로 복사하지 말고, 사실은 유지하되 문장 구조와 표현을 바꿔 일기처럼 다시 써라.',
                '메모의 문장을 그대로 가져오지 마라. 고유명사와 숫자는 유지해도 된다.',
                '메모가 이미 여러 문장이면 순서를 자연스럽게 재배열하고 연결 표현을 넣어 한 편의 글로 다듬어라.',
                '메모가 짧으면 메모에 적힌 감정과 사실 안에서만 회상하는 문장을 보태 한국어 3~5문장으로 써라.',
                '사용자가 준 메모에 없는 사람, 행동, 장소, 시간, 감정, 발달 단계를 지어내지 마라.',
                '예를 들어 메모에 없는 가족 구성원이 웃었다거나 저녁 시간을 보냈다고 만들지 마라.',
                '날짜를 본문 첫머리에 기계적으로 반복하지 마라.',
                '과장하거나 시처럼 꾸미지 말고, 부모가 직접 쓴 것처럼 따뜻하고 담백하게 써라.',
                '제목, 해시태그, 설명, 따옴표는 붙이지 말고 일기 본문만 출력하라.',
              ].join('\n'),
            },
          ],
        },
        contents: [
          {
            role: 'user',
            parts: [
              {
                text: `일기 날짜: ${eventDate}\n짧은 메모:\n${memo}${retryInstruction}`,
              },
            ],
          },
        ],
        generationConfig: {
          maxOutputTokens: 600,
          temperature: 0.7,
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
    throw new Error(`AI 초안 생성에 실패했습니다. (${response.status})`)
  }

  return data?.candidates?.[0]?.content?.parts
    ?.map((part) => part.text ?? '')
    .join('')
    .trim()
}


export async function createAiDiaryDraft(
  memo: string,
  eventDate: string,
): Promise<AiDiaryDraftResult> {
  const trimmedMemo = memo.trim()

  if (!trimmedMemo) {
    return { success: false, error: '먼저 오늘 일을 짧게 메모해 주세요.' }
  }

  if (trimmedMemo.length > 1000) {
    return { success: false, error: '메모는 1,000자 이내로 적어 주세요.' }
  }

  if (!/^\d{4}-\d{2}-\d{2}$/.test(eventDate)) {
    return { success: false, error: '일기 날짜를 먼저 선택해 주세요.' }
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

    let draft = await requestDraft(apiKey, trimmedMemo, eventDate)

    if (!draft) {
      return { success: false, error: 'AI가 빈 초안을 반환했습니다. 메모를 조금 바꿔 다시 시도해 주세요.' }
    }

    if (trimmedMemo.length >= 40 && similarity(trimmedMemo, draft) > 0.72) {
      const retryDraft = await requestDraft(apiKey, trimmedMemo, eventDate, draft)
      if (retryDraft) draft = retryDraft
    }

    return { success: true, draft }
  } catch (error) {
    if (error instanceof Error) {
      return { success: false, error: error.message }
    }

    return { success: false, error: 'AI 초안을 만드는 중 알 수 없는 오류가 발생했습니다.' }
  }
}
