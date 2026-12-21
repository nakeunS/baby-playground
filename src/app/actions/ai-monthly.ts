'use server'

import { createSupabaseServerClient } from '@/lib/supabase/server'

type CareLogRow = {
  type: string
  amount: number | null
  logged_at: string
  ended_at: string | null
}

type GeminiPart = { text?: string }
type GeminiResponse = {
  candidates?: { content?: { parts?: GeminiPart[] } }[]
}

type SupabaseServerClient = NonNullable<
  Awaited<ReturnType<typeof createSupabaseServerClient>>
>

export type MonthlySummaryStatus = 'past' | 'current' | 'future'

export type MonthlySummaryState = {
  month: string
  status: MonthlySummaryStatus
  summary: string | null
  stats: string[]
  isStale: boolean
  canCreate: boolean
  hasRecords: boolean
  generatedAt: string | null
}

export type MonthlySummaryResult =
  | { success: true; state: MonthlySummaryState }
  | { success: false; error: string }

const TYPE_LABELS: Record<string, string> = {
  formula: '분유',
  baby_food: '이유식',
  breast: '모유',
  pee: '소변',
  poop: '대변',
  bath: '목욕',
  sleep: '수면',
  temperature: '체온',
  medicine: '약',
  weight: '몸무게',
  height: '키',
}

function addMonths(month: string, amount: number) {
  const [year, monthNumber] = month.split('-').map(Number)
  const date = new Date(Date.UTC(year, monthNumber - 1 + amount, 1))
  return `${date.getUTCFullYear()}-${String(date.getUTCMonth() + 1).padStart(2, '0')}`
}

function seoulDate(iso: string) {
  return new Date(iso).toLocaleDateString('en-CA', { timeZone: 'Asia/Seoul' })
}

function currentSeoulMonth() {
  return seoulDate(new Date().toISOString()).slice(0, 7)
}

function monthStatus(month: string): MonthlySummaryStatus {
  const currentMonth = currentSeoulMonth()
  if (month < currentMonth) return 'past'
  if (month > currentMonth) return 'future'
  return 'current'
}

function round(value: number, digits = 0) {
  const factor = 10 ** digits
  return Math.round(value * factor) / factor
}

function buildStats(logs: CareLogRow[], diaryCount: number) {
  const stats: string[] = []
  const recordedDays = new Set(logs.map((log) => seoulDate(log.logged_at))).size
  stats.push(`기록한 날 ${recordedDays}일, 육아 기록 ${logs.length}건, 일기 ${diaryCount}개`)

  for (const type of ['formula', 'baby_food', 'breast']) {
    const rows = logs.filter((log) => log.type === type)
    if (rows.length === 0) continue
    const total = rows.reduce((acc, log) => acc + (log.amount ?? 0), 0)
    const days = new Set(rows.map((log) => seoulDate(log.logged_at))).size
    stats.push(`${TYPE_LABELS[type]} 총 ${round(total)}ml, ${rows.length}회, 기록한 날 하루 평균 ${round(total / days)}ml`)
  }

  for (const type of ['pee', 'poop', 'bath', 'medicine']) {
    const rows = logs.filter((log) => log.type === type)
    if (rows.length === 0) continue
    const days = new Set(rows.map((log) => seoulDate(log.logged_at))).size
    stats.push(`${TYPE_LABELS[type]} ${rows.length}회, 기록한 날 하루 평균 ${round(rows.length / days, 1)}회`)
  }

  const sleepRows = logs.filter((log) => log.type === 'sleep' && log.ended_at)
  if (sleepRows.length > 0) {
    const minutes = sleepRows.reduce(
      (acc, log) => acc + (new Date(log.ended_at as string).getTime() - new Date(log.logged_at).getTime()) / 60000,
      0,
    )
    const days = new Set(sleepRows.map((log) => seoulDate(log.logged_at))).size
    stats.push(`수면 총 ${round(minutes / 60, 1)}시간, 기록한 날 하루 평균 ${round(minutes / days / 60, 1)}시간`)
  }

  const temperatures = logs.filter((log) => log.type === 'temperature' && log.amount !== null)
  if (temperatures.length > 0) {
    const values = temperatures.map((log) => log.amount as number)
    stats.push(`체온 ${temperatures.length}회 측정, 최고 ${Math.max(...values)}도`)
  }

  for (const type of ['weight', 'height']) {
    const rows = logs.filter((log) => log.type === type && log.amount !== null)
    if (rows.length === 0) continue
    const first = rows[0].amount as number
    const last = rows[rows.length - 1].amount as number
    const unit = type === 'weight' ? 'kg' : 'cm'
    stats.push(
      rows.length > 1
        ? `${TYPE_LABELS[type]} ${first}${unit}에서 ${last}${unit}로 변화`
        : `${TYPE_LABELS[type]} ${last}${unit}`,
    )
  }

  return stats
}

async function getSupabaseAndProfile() {
  const supabase = await createSupabaseServerClient()
  if (!supabase) throw new Error('서버 연결 오류가 발생했습니다.')

  const {
    data: { user },
  } = await supabase.auth.getUser()
  if (!user) throw new Error('로그인이 필요합니다.')

  const { data: profile } = await supabase
    .from('profiles')
    .select('family_id, role')
    .eq('id', user.id)
    .single()

  if (!profile?.family_id) throw new Error('소속된 가족이 없습니다.')

  return {
    supabase,
    familyId: profile.family_id as string,
    role: profile.role as string | null,
  }
}

async function loadMonthlyStats(
  supabase: SupabaseServerClient,
  familyId: string,
  month: string,
) {
  const previousMonth = addMonths(month, -1)
  const nextMonth = addMonths(month, 1)

  const { data: logData, error: logError } = await supabase
    .from('care_logs')
    .select('type, amount, logged_at, ended_at')
    .eq('family_id', familyId)
    .gte('logged_at', `${previousMonth}-01T00:00:00+09:00`)
    .lt('logged_at', `${nextMonth}-01T00:00:00+09:00`)
    .order('logged_at', { ascending: true })

  if (logError) throw new Error('육아 기록을 불러오지 못했습니다.')

  const logs = (logData ?? []) as CareLogRow[]
  const currentLogs = logs.filter((log) => seoulDate(log.logged_at).startsWith(month))
  const previousLogs = logs.filter((log) => seoulDate(log.logged_at).startsWith(previousMonth))

  const { count: diaryCount } = await supabase
    .from('posts')
    .select('id', { count: 'exact', head: true })
    .eq('family_id', familyId)
    .gte('event_date', `${month}-01`)
    .lt('event_date', `${nextMonth}-01`)

  const { count: previousDiaryCount } = await supabase
    .from('posts')
    .select('id', { count: 'exact', head: true })
    .eq('family_id', familyId)
    .gte('event_date', `${previousMonth}-01`)
    .lt('event_date', `${month}-01`)

  const stats = buildStats(currentLogs, diaryCount ?? 0)
  const previousStats =
    previousLogs.length > 0 ? buildStats(previousLogs, previousDiaryCount ?? 0) : []

  return {
    previousMonth,
    currentLogCount: currentLogs.length,
    stats,
    previousStats,
    // 요약 문장을 만든 집계와 지금 집계가 같은지 비교하는 값이다.
    // 지난달 집계가 바뀌어도 비교 문장이 달라지므로 함께 넣는다.
    statsFingerprint: JSON.stringify({ stats, previousStats }),
  }
}

async function loadSavedSummary(
  supabase: SupabaseServerClient,
  familyId: string,
  month: string,
) {
  const { data, error } = await supabase
    .from('monthly_summaries')
    .select('summary, stats, stats_fingerprint, generated_at')
    .eq('family_id', familyId)
    .eq('month', month)
    .maybeSingle()

  if (error) {
    throw new Error('저장된 월별 요약을 불러오지 못했습니다. 테이블이 만들어졌는지 확인해 주세요.')
  }

  return data
}

function savedStats(value: unknown): string[] {
  if (!Array.isArray(value)) return []
  return value.filter((line): line is string => typeof line === 'string')
}

export async function getMonthlySummary(month: string): Promise<MonthlySummaryResult> {
  if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(month)) {
    return { success: false, error: '월 형식이 올바르지 않습니다.' }
  }

  try {
    const { supabase, familyId, role } = await getSupabaseAndProfile()
    const status = monthStatus(month)

    if (status === 'future') {
      return {
        success: true,
        state: {
          month,
          status,
          summary: null,
          stats: [],
          isStale: false,
          canCreate: false,
          hasRecords: false,
          generatedAt: null,
        },
      }
    }

    if (status === 'current') {
      const monthlyStats = await loadMonthlyStats(supabase, familyId, month)
      return {
        success: true,
        state: {
          month,
          status,
          summary: null,
          stats: monthlyStats.stats,
          isStale: false,
          canCreate: false,
          hasRecords: monthlyStats.currentLogCount > 0,
          generatedAt: null,
        },
      }
    }

    const [monthlyStats, saved] = await Promise.all([
      loadMonthlyStats(supabase, familyId, month),
      loadSavedSummary(supabase, familyId, month),
    ])

    const isStale = saved
      ? saved.stats_fingerprint !== monthlyStats.statsFingerprint
      : false

    return {
      success: true,
      state: {
        month,
        status,
        summary: saved?.summary ?? null,
        // 오래된 요약이면 그 요약을 만든 당시 집계를 보여준다.
        // 최신 요약이면 지금 계산한 집계와 저장된 집계가 같다.
        stats: saved ? savedStats(saved.stats) : monthlyStats.stats,
        isStale,
        canCreate: role === 'owner' && monthlyStats.currentLogCount > 0,
        hasRecords: monthlyStats.currentLogCount > 0,
        generatedAt: saved?.generated_at ?? null,
      },
    }
  } catch (error) {
    if (error instanceof Error) return { success: false, error: error.message }
    return { success: false, error: '월별 요약을 불러오는 중 알 수 없는 오류가 발생했습니다.' }
  }
}

export async function createMonthlySummary(month: string): Promise<MonthlySummaryResult> {
  if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(month)) {
    return { success: false, error: '월 형식이 올바르지 않습니다.' }
  }

  const status = monthStatus(month)
  if (status === 'future') {
    return { success: false, error: '아직 오지 않은 달의 요약은 만들 수 없습니다.' }
  }
  if (status === 'current') {
    return { success: false, error: '이번 달 요약은 달이 끝난 뒤 확정 요약으로 만들 수 있습니다.' }
  }

  const apiKey = process.env.GEMINI_API_KEY
  if (!apiKey) {
    return { success: false, error: 'GEMINI_API_KEY가 없습니다. 환경변수를 확인해 주세요.' }
  }

  try {
    const { supabase, familyId, role } = await getSupabaseAndProfile()
    if (role !== 'owner') throw new Error('AI 요약을 만들 권한이 없습니다.')

    const monthlyStats = await loadMonthlyStats(supabase, familyId, month)
    if (monthlyStats.currentLogCount === 0) {
      return { success: false, error: '이 달에는 아직 육아 기록이 없어요. 기록을 먼저 남겨 주세요.' }
    }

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
                  '너는 가족이 보는 육아 기록 월별 요약을 돕는 도우미다.',
                  '이 달은 이미 끝난 달의 확정 요약으로 써라.',
                  '아래 집계 숫자는 코드가 계산한 정확한 값이다. 숫자를 새로 계산하거나 바꾸지 마라.',
                  '집계에 없는 사실, 발달 단계, 건강 상태를 추측하지 마라.',
                  '의료 진단이나 조언을 하지 마라. 체온과 약은 기록 사실만 언급하라.',
                  '지난달 집계가 있으면 눈에 띄는 변화만 비교하고, 기록한 날 수가 적으면 단정하지 말고 조심스럽게 말하라.',
                  '한국어 4~6문장으로 따뜻하고 담백하게 써라.',
                  '제목, 해시태그, 설명은 붙이지 말고 요약 본문만 출력하라.',
                ].join('\n'),
              },
            ],
          },
          contents: [
            {
              role: 'user',
              parts: [
                {
                  text: [
                    `요약할 달: ${month}`,
                    ...monthlyStats.stats.map((line) => `- ${line}`),
                    '',
                    `그 전 달: ${monthlyStats.previousMonth}`,
                    ...(monthlyStats.previousStats.length > 0
                      ? monthlyStats.previousStats.map((line) => `- ${line}`)
                      : ['- 기록 없음']),
                  ].join('\n'),
                },
              ],
            },
          ],
          generationConfig: {
            maxOutputTokens: 800,
            temperature: 0.5,
          },
        }),
        cache: 'no-store',
      },
    )

    const data = (await response.json().catch(() => null)) as GeminiResponse | null

    if (!response.ok) {
      if (response.status === 429) {
        throw new Error('Gemini 무료 사용 한도에 걸렸습니다. 잠시 뒤 다시 시도해 주세요.')
      }
      throw new Error(`AI 요약 생성에 실패했습니다. (${response.status})`)
    }

    const summary = data?.candidates?.[0]?.content?.parts
      ?.map((part) => part.text ?? '')
      .join('')
      .trim()

    if (!summary) throw new Error('AI가 빈 요약을 반환했습니다. 다시 시도해 주세요.')

    const generatedAt = new Date().toISOString()
    const { error: saveError } = await supabase.from('monthly_summaries').upsert(
      {
        family_id: familyId,
        month,
        summary,
        stats: monthlyStats.stats,
        stats_fingerprint: monthlyStats.statsFingerprint,
        generated_at: generatedAt,
        updated_at: generatedAt,
      },
      { onConflict: 'family_id,month' },
    )

    if (saveError) {
      throw new Error('요약은 만들었지만 DB에 저장하지 못했습니다. monthly_summaries 테이블을 확인해 주세요.')
    }

    return {
      success: true,
      state: {
        month,
        status,
        summary,
        stats: monthlyStats.stats,
        isStale: false,
        canCreate: true,
        hasRecords: true,
        generatedAt,
      },
    }
  } catch (error) {
    if (error instanceof Error) return { success: false, error: error.message }
    return { success: false, error: 'AI 요약을 만드는 중 알 수 없는 오류가 발생했습니다.' }
  }
}
