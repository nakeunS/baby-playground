'use client'

import { useState, useRef, useCallback, Suspense } from 'react'
import { useRouter, useSearchParams } from 'next/navigation'
import Link from 'next/link'
import Cropper from 'react-easy-crop'
import { createBrowserClient } from '@supabase/ssr'
import { supabaseUrl, supabaseKey } from '@/lib/supabase/config'
import { createPost } from '@/app/actions/post'
import { createAiDiaryDraft } from '@/app/actions/ai-diary'
import { default as NextImage } from 'next/image'
import { ChevronLeft, X } from 'lucide-react'

type CropArea = {
  x: number;
  y: number;
  width: number;
  height: number;
}

const createImage = (url: string): Promise<HTMLImageElement> =>
  new Promise((resolve, reject) => {
    const image = new Image()
    image.addEventListener('load', () => resolve(image))
    image.addEventListener('error', (error) => reject(error))
    image.src = url
  })

async function getCroppedImg(imageSrc: string, pixelCrop: CropArea) {
  const image = await createImage(imageSrc)
  const canvas = document.createElement('canvas')
  const ctx = canvas.getContext('2d')
  if (!ctx) return null
  canvas.width = pixelCrop.width
  canvas.height = pixelCrop.height
  ctx.drawImage(image, pixelCrop.x, pixelCrop.y, pixelCrop.width, pixelCrop.height, 0, 0, pixelCrop.width, pixelCrop.height)
  return new Promise<string>((resolve) => {
    canvas.toBlob((blob) => {
      if (blob) resolve(URL.createObjectURL(blob))
    }, 'image/jpeg')
  })
}

function GrowthWritePageContent() {
  const router = useRouter()
  const [step, setStep] = useState(1)
  
  const [mediaList, setMediaList] = useState<string[]>([]) 
  const [mediaTypes, setMediaTypes] = useState<string[]>([]) 
  const [currentIndex, setCurrentIndex] = useState(0)
  const [croppedImages, setCroppedImages] = useState<string[]>([]) 
  
  const [crop, setCrop] = useState({ x: 0, y: 0 })
  const [zoom, setZoom] = useState(1)
  const [aspect, setAspect] = useState(1)
  const [croppedAreaPixels, setCroppedAreaPixels] = useState<CropArea | null>(null)
  
  const [showRatioMenu, setShowRatioMenu] = useState(false)
  const [showMultiMenu, setShowMultiMenu] = useState(false)

  const [content, setContent] = useState('')
  const [aiMemo, setAiMemo] = useState('')
  const [aiError, setAiError] = useState('')
  const [isGeneratingDraft, setIsGeneratingDraft] = useState(false)
  const searchParams = useSearchParams()
  const [eventDate, setEventDate] = useState(() => {
    const today = new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Seoul' })
    const dateParam = searchParams.get('date')
    return dateParam && /^\d{4}-\d{2}-\d{2}$/.test(dateParam) && dateParam <= today
      ? dateParam
      : today
  })
  const [isUploading, setIsUploading] = useState(false)
  
  const fileInputRef = useRef<HTMLInputElement>(null)
  const multiFileInputRef = useRef<HTMLInputElement>(null)

  const handleFileSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
      if( file ){
        const isVideo = file.type.startsWith('video/')
        setMediaList([URL.createObjectURL(file)])
        setMediaTypes([isVideo ? 'video' : 'image'])
        setCurrentIndex(0)
        setStep(2)
      }
  }

  const handleAddMoreFiles = (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files || [])
    if (files.length > 0) {
      const newUrls = files.map(file => URL.createObjectURL(file))
      const newTypes = files.map(file => file.type.startsWith('video/') ? 'video' : 'image')
      
      setMediaList(prev => [...prev, ...newUrls])
      setMediaTypes(prev => [...prev, ...newTypes])
      
      if (step >= 3) {
        setCroppedImages(prev => [...prev, ...newUrls])
      }
    }
  }

  const onCropComplete = useCallback((croppedArea: CropArea, croppedAreaPixels: CropArea) => {
    setCroppedAreaPixels(croppedAreaPixels)
  }, [])

  const getHeaderTitle = () => {
    if (step === 1 || step === 3) return '새 육아일기 쓰기'
    if (step === 2) return '자르기'
  }

  const handleBack = () => {
    if (step === 1) router.push('/growth')
    else if (step === 3 && mediaTypes[currentIndex] === 'video') setStep(1) 
    else setStep(step - 1)
  }

  const handleShare = async () => {
    setIsUploading(true)
    try {
      const supabase = createBrowserClient(supabaseUrl!, supabaseKey!)
      const uploadedUrls: string[] = []

      for (let i = 0; i < croppedImages.length; i++) {
        const isVideo = mediaTypes[i] === 'video'
        const targetSource = croppedImages[i]

        const response = await fetch(targetSource)
        const blob = await response.blob()
        const ext = isVideo ? 'mp4' : 'jpg'
        const fileName = `${Date.now()}-${Math.random().toString(36).substring(2)}.${ext}`
        const contentType = isVideo ? (blob.type || 'video/mp4') : 'image/jpeg'

        const { error: uploadError } = await supabase.storage
          .from('family_posts')
          .upload(fileName, blob, { contentType })

        if (uploadError) throw uploadError
        const { data: { publicUrl } } = supabase.storage
          .from('family_posts')
          .getPublicUrl(fileName)

        uploadedUrls.push(publicUrl)
      }

      const finalImageUrl = uploadedUrls.join(',')
      await createPost(finalImageUrl, content, eventDate)

      alert('육아일기가 저장되었습니다!')
      router.push('/growth')
      router.refresh()
    } catch (error) {
      if (error instanceof Error) {
        alert(`업로드 실패: ${error.message}`)
      } else {
        alert('알 수 없는 오류가 발생했습니다.')
      }
    } finally {
      setIsUploading(false)
    }
  }

  const handleCreateAiDraft = async () => {
    if (!aiMemo.trim()) {
      setAiError('먼저 오늘 일을 짧게 메모해 주세요.')
      return
    }

    if (content.trim() && !window.confirm('지금 적어둔 일기 내용을 AI 초안으로 바꿀까요?')) {
      return
    }

    setAiError('')
    setIsGeneratingDraft(true)
    try {
      const result = await createAiDiaryDraft(aiMemo, eventDate)
      if (!result.success) {
        setAiError(result.error)
        return
      }
      setContent(result.draft)
    } catch {
      setAiError('AI 초안을 만드는 중 오류가 발생했습니다. 잠시 뒤 다시 시도해 주세요.')
    } finally {
      setIsGeneratingDraft(false)
    }
  }

  const handleNext = async () => {
    if (step === 2 && mediaList.length > 0) {
      const newCropped = [...mediaList]
      if (mediaTypes[currentIndex] === 'image' && croppedAreaPixels) {
        const cropped = await getCroppedImg(mediaList[currentIndex], croppedAreaPixels)
        if (cropped) newCropped[currentIndex] = cropped
      }
      setCroppedImages(newCropped)
      setCurrentIndex(0)
      setStep(3)
    } else if (step === 3) {
      await handleShare()
    }
  }

  return (
    <main className="fixed inset-0 z-[60] flex items-center justify-center bg-black/80 p-0 backdrop-blur-sm sm:p-4">
      <div className={`bg-white rounded-lg overflow-hidden flex flex-col shadow-2xl transition-all duration-300 ${step === 3 ? 'w-full max-w-5xl h-[100dvh] sm:h-[80vh]' : 'w-full max-w-2xl h-[100dvh] sm:h-[70vh]'}`}>
        
        <div className="relative flex items-center justify-between px-4 h-12 border-b border-gray-200 bg-white z-10 shrink-0">
          {step === 1 ? (
            <div className="w-8" />
          ) : (
            <button
              type="button"
              onClick={handleBack}
              disabled={isUploading}
              aria-label="이전 단계"
              className="flex h-8 w-8 items-center justify-center text-gray-800 hover:text-gray-500 disabled:opacity-30"
            >
              <ChevronLeft className="w-5 h-5" />
            </button>
          )}
          <h1 className="absolute left-1/2 -translate-x-1/2 font-extrabold text-gray-900 text-base">{getHeaderTitle()}</h1>
          {step === 1 ? (
            <Link
              href="/growth"
              aria-label="육아일기 작성 닫기"
              className="flex h-8 w-8 items-center justify-center text-gray-800 hover:text-gray-500"
            >
              <X className="w-5 h-5" />
            </Link>
          ) : (
            <button
              type="button"
              onClick={handleNext}
              disabled={isUploading || isGeneratingDraft}
              className="relative z-10 px-1 py-2 text-amber-500 font-bold text-sm hover:text-amber-600 disabled:opacity-50"
            >
              {isUploading ? '저장 중...' : (step === 3 ? '저장' : '다음')}
            </button>
          )}
        </div>

        <div className="flex flex-1 overflow-hidden bg-gray-50">
          
          {step === 1 && (
            <div className="flex flex-col items-center justify-center w-full h-full gap-4">
              <h2 className="text-xl font-light text-gray-800">사진과 동영상을 여기에 끌어다 놓으세요</h2>
              <input type="file" ref={fileInputRef} className="hidden" accept="image/*,video/*" onChange={handleFileSelect} />
              <button onClick={() => fileInputRef.current?.click()} className="mt-4 bg-amber-500 text-white font-bold py-2 px-6 rounded-lg">갤러리에서 선택</button>
            </div>
          )}

          {step === 2 && mediaList.length > 0 && (
            <div className="w-full h-full relative bg-black flex items-center justify-center">
              {mediaTypes[currentIndex] === 'video' ? (
                <video src={mediaList[currentIndex]} className="max-w-full max-h-full object-contain" controls />
              ) : (
                <Cropper image={mediaList[currentIndex]} crop={crop} zoom={zoom} aspect={aspect} onCropChange={setCrop} onCropComplete={onCropComplete} onZoomChange={setZoom} />
              )}
              
              <div className="absolute bottom-4 left-4 z-50">
                {showRatioMenu && mediaTypes[currentIndex] === 'image' && (
                  <div className="mb-2 bg-black/80 rounded-lg p-2 flex flex-col gap-1 text-white text-sm shadow-lg">
                    <button onClick={() => setAspect(1)} className={`p-2 hover:bg-white/20 rounded ${aspect === 1 ? 'text-amber-400' : ''}`}>1:1</button>
                    <button onClick={() => setAspect(4/5)} className={`p-2 hover:bg-white/20 rounded ${aspect === 4/5 ? 'text-amber-400' : ''}`}>4:5</button>
                    <button onClick={() => setAspect(16/9)} className={`p-2 hover:bg-white/20 rounded ${aspect === 16/9 ? 'text-amber-400' : ''}`}>16:9</button>
                  </div>
                )}
                {mediaTypes[currentIndex] === 'image' && (
                  <button onClick={() => { setShowRatioMenu(!showRatioMenu); setShowMultiMenu(false); }} className="w-10 h-10 rounded-lg bg-black/60 text-white flex items-center justify-center shadow-md">⧉</button>
                )}
              </div>

              <div className="absolute bottom-4 right-4 z-50 flex flex-col items-end">
                {showMultiMenu && (
                  <div className="mb-2 bg-black/80 rounded-lg p-3 flex gap-3 overflow-x-auto shadow-lg max-w-xs">
                    {mediaList.map((url, idx) => (
                      <div key={idx} onClick={() => setCurrentIndex(idx)} className={`relative w-12 h-12 shrink-0 cursor-pointer border-2 rounded-sm overflow-hidden ${currentIndex === idx ? 'border-amber-500' : 'border-transparent'}`}>
                        {mediaTypes[idx] === 'video' ? (
                          <video src={url} className="w-full h-full object-cover" />
                        ) : (
                          <NextImage src={url} alt="이미지" width={48} height={48} className="w-full h-full object-cover" unoptimized />
                        )}
                      </div>
                    ))}
                    <div onClick={() => multiFileInputRef.current?.click()} className="w-12 h-12 shrink-0 border border-dashed border-gray-400 rounded-sm flex items-center justify-center text-gray-400 cursor-pointer hover:bg-white/10">+</div>
                  </div>
                )}
                <input type="file" multiple ref={multiFileInputRef} className="hidden" accept="image/*,video/*" onChange={handleAddMoreFiles} />
                <button onClick={() => { setShowMultiMenu(!showMultiMenu); setShowRatioMenu(false); }} className="w-10 h-10 rounded-full bg-black/60 text-white flex items-center justify-center shadow-md">❐</button>
              </div>
            </div>
          )}

          {step === 3 && croppedImages.length > 0 && (
            <div className="w-full h-full flex flex-col overflow-y-auto md:flex-row md:overflow-hidden">
              
              <div className="relative w-full md:w-[60%] h-[42dvh] shrink-0 md:h-full bg-gray-100 flex items-center justify-center border-b md:border-b-0 md:border-r border-gray-200 group overflow-hidden">
                {mediaTypes[currentIndex] === 'video' ? (
                  <video src={croppedImages[currentIndex]} className="max-w-full max-h-full object-contain" controls autoPlay muted playsInline />
                ) : (
                  <NextImage 
                    src={croppedImages[currentIndex]} 
                    alt="게시할 이미지" 
                    width={600} 
                    height={600}
                    unoptimized
                    className="h-full w-full object-contain shadow-sm" 
                  />
                )}
                
                {currentIndex > 0 && (
                  <button onClick={() => setCurrentIndex(prev => prev - 1)} className="absolute left-4 w-8 h-8 flex items-center justify-center bg-black/50 text-white rounded-full opacity-80 hover:opacity-100 transition-opacity z-10">‹</button>
                )}
                {currentIndex < croppedImages.length - 1 && (
                  <button onClick={() => setCurrentIndex(prev => prev + 1)} className="absolute right-4 w-8 h-8 flex items-center justify-center bg-black/50 text-white rounded-full opacity-80 hover:opacity-100 transition-opacity z-10">›</button>
                )}
                {croppedImages.length > 1 && (
                  <div className="absolute bottom-4 left-0 right-0 flex justify-center gap-1.5 z-10">
                    {croppedImages.map((_, idx) => (
                      <div key={idx} className={`h-1.5 rounded-full transition-all duration-300 shadow-sm ${currentIndex === idx ? 'w-3 bg-blue-500' : 'w-1.5 bg-black/30'}`} />
                    ))}
                  </div>
                )}
              </div>

              <div className="w-full md:w-[40%] md:h-full bg-white flex flex-col">
                <div className="flex flex-col md:h-full">
                  <div className="flex items-center gap-3 p-4">
                    <div className="w-8 h-8 bg-amber-100 rounded-full flex items-center justify-center text-lg shadow-inner">😀</div>
                    <span className="font-bold text-sm text-gray-900">오늘의 육아일기</span>
                  </div>
                  <div className="px-4 pb-4 border-b border-gray-100">
                    <label className="block text-xs font-bold text-gray-500 mb-2">일기 날짜</label>
                    <input
                      type="date"
                      value={eventDate}
                      max={new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Seoul' })}
                      onChange={(e) => setEventDate(e.target.value)}
                      disabled={isUploading}
                      className="w-full px-3 py-2 bg-gray-50 border border-gray-200 rounded-md text-sm text-gray-800 focus:outline-none focus:ring-2 focus:ring-amber-300"
                    />
                  </div>
                  <div className="px-4 pb-4 pt-4 border-b border-gray-100">
                    <label className="block text-xs font-bold text-gray-500 mb-2">짧은 메모</label>
                    <textarea
                      value={aiMemo}
                      onChange={(e) => setAiMemo(e.target.value)}
                      placeholder="예: 공원에서 비눗방울을 보고 계속 웃었다"
                      maxLength={1000}
                      disabled={isUploading || isGeneratingDraft}
                      className="w-full h-16 resize-none rounded-md border border-gray-200 bg-gray-50 px-3 py-2 text-sm text-black placeholder:text-gray-400 outline-none focus:ring-2 focus:ring-amber-300 disabled:opacity-50"
                    />
                    <button
                      type="button"
                      onClick={handleCreateAiDraft}
                      disabled={isUploading || isGeneratingDraft || !aiMemo.trim()}
                      className="mt-2 w-full rounded-md bg-amber-500 px-3 py-2 text-sm font-bold text-white hover:bg-amber-600 disabled:cursor-not-allowed disabled:opacity-50"
                    >
                      {isGeneratingDraft ? 'AI 초안 만드는 중...' : 'AI 초안 만들기'}
                    </button>
                    {aiError && <p className="mt-2 text-xs leading-relaxed text-red-600">{aiError}</p>}
                    <p className="mt-2 text-[11px] leading-relaxed text-gray-400">초안은 아래 일기 칸에만 채워지고, 저장 버튼을 눌러야 저장됩니다.</p>
                  </div>
                  <div className="px-4 pb-8 pt-4 border-b border-gray-100 md:flex-1 md:overflow-y-auto">
                    <label className="block text-xs font-bold text-gray-500 mb-2">육아일기</label>
                    <textarea 
                      value={content}
                      onChange={(e) => setContent(e.target.value)}
                      placeholder="오늘 아이와 있었던 일을 적어주세요..." 
                      className="w-full min-h-44 resize-none outline-none text-sm text-black placeholder:text-gray-400 bg-transparent"
                      autoFocus
                      disabled={isUploading || isGeneratingDraft}
                    />
                  </div>
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
    </main>
  )
}

export default function GrowthWritePage() {
  return (
    <Suspense fallback={null}>
      <GrowthWritePageContent />
    </Suspense>
  )
}
