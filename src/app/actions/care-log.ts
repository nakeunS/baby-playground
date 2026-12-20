'use server'

import { createSupabaseServerClient } from '@/lib/supabase/server'
import { revalidatePath } from 'next/cache'
import { redirect } from 'next/navigation'

export type CareLogType =
  | 'formula' | 'baby_food' | 'breast' | 'pee' | 'poop' | 'bath'
  | 'sleep' | 'temperature' | 'medicine' | 'weight' | 'height'

const CARE_TYPES: CareLogType[] = [
  'formula', 'baby_food', 'breast', 'pee', 'poop', 'bath',
  'sleep', 'temperature', 'medicine', 'weight', 'height',
]

async function requireFamilyMember() {
  const supabase = await createSupabaseServerClient()
  if (!supabase) {
    redirect(`/auth/login?error=${encodeURIComponent('서버 연결 오류가 발생했습니다.')}`)
  }
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) throw new Error('로그인이 필요합니다.')

  const { data: profile } = await supabase
    .from('profiles')
    .select('family_id, id')
    .eq('id', user.id)
    .single()

  if (!profile?.family_id) throw new Error('소속된 가족이 없습니다.')
  return { supabase, profile }
}

export async function createCareLog(input: {
  type: CareLogType
  amount: number | null
  unit: string | null
  note: string | null
  loggedAt: string
  endedAt: string | null
}) {
  if (!CARE_TYPES.includes(input.type)) return { error: '기록 종류가 올바르지 않습니다.' }
  const { supabase, profile } = await requireFamilyMember()

  const { error } = await supabase.from('care_logs').insert({
    family_id: profile.family_id,
    author_id: profile.id,
    type: input.type,
    amount: input.amount,
    unit: input.unit,
    note: input.note,
    logged_at: input.loggedAt,
    ended_at: input.endedAt,
  })

  if (error) return { error: error.message }
  revalidatePath('/growth')
  return { success: true }
}

export async function deleteCareLog(id: string) {
  const { supabase } = await requireFamilyMember()
  const { error } = await supabase.from('care_logs').delete().eq('id', id)
  if (error) return { error: error.message }
  revalidatePath('/growth')
  return { success: true }
}
