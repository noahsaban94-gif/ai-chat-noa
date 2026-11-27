"use client"

import React, { useState, useEffect } from "react"
import { usePWAInstall } from "@/hooks/use-pwa-install"
import { Download, Share2, PlusSquare, X } from "lucide-react"

export const PWAInstallButton: React.FC = () => {
  const [mounted, setMounted] = useState(false)
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall()
  const [showIOSGuide, setShowIOSGuide] = useState(false)

  useEffect(() => {
    setMounted(true)
  }, [])

  // Hide on server, during initial hydration, or if already running in standalone PWA mode
  if (!mounted || isInstalled) {
    return null
  }

  // Chromium / Android / Desktop install flow
  if (isInstallable) {
    return (
      <button
        type="button"
        onClick={install}
        className="inline-flex items-center justify-center gap-1.5 min-h-[40px] sm:min-h-[36px] px-3 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold shadow-xs transition-all cursor-pointer active:scale-95 shrink-0"
        title="התקנת אפליקציית נועה AI במכשיר"
      >
        <Download className="w-4 h-4 shrink-0" />
        <span className="hidden sm:inline">התקן אפליקציה</span>
        <span className="sm:hidden">התקן</span>
      </button>
    )
  }

  // iOS Safari flow
  if (isIOS) {
    return (
      <>
        <button
          type="button"
          onClick={() => setShowIOSGuide(true)}
          className="inline-flex items-center justify-center gap-1.5 min-h-[40px] sm:min-h-[36px] px-3 py-1.5 rounded-xl bg-stone-100 hover:bg-stone-200 text-stone-800 border border-stone-200 text-xs font-semibold transition-all cursor-pointer active:scale-95 shrink-0"
          title="התקנת נועה AI באייפון / אייפד"
        >
          <Download className="w-4 h-4 text-emerald-700 shrink-0" />
          <span className="hidden sm:inline">התקנה ב-iOS</span>
          <span className="sm:hidden">התקן</span>
        </button>

        {showIOSGuide && (
          <div
            className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/50 backdrop-blur-xs p-0 sm:p-4"
            dir="rtl"
            onClick={() => setShowIOSGuide(false)}
          >
            <div
              className="w-full sm:max-w-sm rounded-t-2xl sm:rounded-2xl bg-white p-5 pb-[max(1.25rem,env(safe-area-inset-bottom))] shadow-2xl border border-stone-200 text-right animate-in fade-in slide-in-from-bottom-4 sm:zoom-in-95 duration-200"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="flex items-center justify-between pb-3 border-b border-stone-100">
                <h3 className="text-sm font-bold text-stone-900">
                  התקנת נועה AI במסך הבית (iPhone / iPad)
                </h3>
                <button
                  type="button"
                  onClick={() => setShowIOSGuide(false)}
                  className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-xl text-stone-500 hover:text-stone-800 hover:bg-stone-100 cursor-pointer"
                  aria-label="סגור"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="mt-4 space-y-3 text-sm text-stone-700 leading-relaxed">
                <div className="flex items-start gap-2.5">
                  <div className="w-6 h-6 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200 flex items-center justify-center shrink-0 font-bold text-xs mt-0.5">
                    1
                  </div>
                  <div>
                    לחץ על כפתור <strong>השיתוף (Share)</strong> <Share2 className="w-3.5 h-3.5 inline mx-1 text-blue-600" /> בסרגל הדפדפן בתחתית המסך.
                  </div>
                </div>

                <div className="flex items-start gap-2.5">
                  <div className="w-6 h-6 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200 flex items-center justify-center shrink-0 font-bold text-xs mt-0.5">
                    2
                  </div>
                  <div>
                    גלול מטה ולחץ על <strong>״הוסף למסך הבית״ (Add to Home Screen)</strong> <PlusSquare className="w-3.5 h-3.5 inline mx-1 text-emerald-600" />.
                  </div>
                </div>

                <div className="flex items-start gap-2.5">
                  <div className="w-6 h-6 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200 flex items-center justify-center shrink-0 font-bold text-xs mt-0.5">
                    3
                  </div>
                  <div>
                    לחץ על <strong>״הוסף״ (Add)</strong> בפינה העליונה — והמערכת תיפתח כאפליקציה מלאה ללא שורת כתובת.
                  </div>
                </div>
              </div>

              <button
                type="button"
                onClick={() => setShowIOSGuide(false)}
                className="mt-5 w-full min-h-[44px] rounded-xl bg-emerald-600 py-2.5 text-sm font-semibold text-white shadow-xs hover:bg-emerald-700 transition cursor-pointer"
              >
                הבנתי, תודה
              </button>
            </div>
          </div>
        )}
      </>
    )
  }

  return null
}
