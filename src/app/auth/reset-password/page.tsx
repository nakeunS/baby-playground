'use client'

import { useState } from 'react'
import Link from 'next/link'
import { updatePassword } from '@/app/actions/auth'

export default function ResetPasswordPage() {
  const [error, setError] = useState('')
  const [isPending, setIsPending] = useState(false)

  const handleSubmit = async (formData: FormData) => {
    setIsPending(true)
    setError('')

    const result = await updatePassword(formData)
    if (result?.error) {
      setError(result.error)
      setIsPending(false)
    }
  }

  return (
    <main className="min-h-screen flex items-center justify-center bg-[#FFF9F2] p-4">
      <div className="w-full max-w-sm bg-white p-8 rounded-lg border border-gray-200 shadow-sm">
        <div className="text-center mb-8">
          <h1 className="text-2xl font-extrabold text-gray-800">새 비밀번호 설정</h1>
          <p className="text-sm text-gray-500 mt-2">앞으로 사용할 비밀번호를 입력해 주세요.</p>
        </div>

        {error && (
          <div className="mb-6 p-3 bg-red-50 text-red-500 text-sm rounded-md text-center font-medium">
            {error}
          </div>
        )}

        <form action={handleSubmit} className="flex flex-col gap-4">
          <input
            name="password"
            type="password"
            placeholder="새 비밀번호 (6자 이상)"
            required
            minLength={6}
            className="w-full px-5 py-4 bg-gray-50 border border-gray-200 rounded-md focus:outline-none focus:ring-2 focus:ring-amber-300 focus:bg-white transition-all text-sm text-gray-800 placeholder:text-gray-400"
          />
          <input
            name="passwordConfirm"
            type="password"
            placeholder="새 비밀번호 확인"
            required
            minLength={6}
            className="w-full px-5 py-4 bg-gray-50 border border-gray-200 rounded-md focus:outline-none focus:ring-2 focus:ring-amber-300 focus:bg-white transition-all text-sm text-gray-800 placeholder:text-gray-400"
          />
          <button
            type="submit"
            disabled={isPending}
            className="w-full py-4 bg-amber-400 hover:bg-amber-500 disabled:bg-amber-200 text-white font-bold rounded-md shadow-sm transition-colors"
          >
            {isPending ? '변경 중...' : '비밀번호 변경하기'}
          </button>
        </form>

        <div className="mt-8 text-center">
          <Link href="/auth/forgot-password" className="text-sm text-amber-500 font-bold hover:underline">
            재설정 링크 다시 받기
          </Link>
        </div>
      </div>
    </main>
  )
}
