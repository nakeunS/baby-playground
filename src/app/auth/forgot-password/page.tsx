'use client'

import { useState } from 'react'
import Link from 'next/link'
import { requestPasswordReset } from '@/app/actions/auth'

export default function ForgotPasswordPage() {
  const [error, setError] = useState('')
  const [sent, setSent] = useState(false)
  const [isPending, setIsPending] = useState(false)

  const handleSubmit = async (formData: FormData) => {
    setIsPending(true)
    setError('')

    const result = await requestPasswordReset(formData)
    if (result?.error) {
      setError(result.error)
      setIsPending(false)
      return
    }

    setSent(true)
    setIsPending(false)
  }

  return (
    <main className="min-h-screen flex items-center justify-center bg-[#FFF9F2] p-4">
      <div className="w-full max-w-sm bg-white p-8 rounded-lg border border-gray-200 shadow-sm">
        <div className="text-center mb-8">
          <h1 className="text-2xl font-extrabold text-gray-800">비밀번호 재설정</h1>
          <p className="text-sm text-gray-500 mt-2">
            가입한 이메일을 입력하면 재설정 링크를 보내드려요.
          </p>
        </div>

        {error && (
          <div className="mb-6 p-3 bg-red-50 text-red-500 text-sm rounded-md text-center font-medium">
            {error}
          </div>
        )}

        {sent ? (
          <div className="p-4 bg-green-50 text-green-700 text-sm rounded-md text-center leading-relaxed">
            가입된 이메일이면 재설정 링크를 보냈습니다.
            <br />
            메일함을 확인해 주세요.
          </div>
        ) : (
          <form action={handleSubmit} className="flex flex-col gap-4">
            <input
              name="email"
              type="email"
              placeholder="이메일"
              required
              className="w-full px-5 py-4 bg-gray-50 border border-gray-200 rounded-md focus:outline-none focus:ring-2 focus:ring-amber-300 focus:bg-white transition-all text-sm text-gray-800 placeholder:text-gray-400"
            />
            <button
              type="submit"
              disabled={isPending}
              className="w-full py-4 bg-amber-400 hover:bg-amber-500 disabled:bg-amber-200 text-white font-bold rounded-md shadow-sm transition-colors"
            >
              {isPending ? '보내는 중...' : '재설정 링크 받기'}
            </button>
          </form>
        )}

        <div className="mt-8 text-center">
          <Link href="/auth/login" className="text-sm text-amber-500 font-bold hover:underline">
            로그인으로 돌아가기
          </Link>
        </div>
      </div>
    </main>
  )
}
