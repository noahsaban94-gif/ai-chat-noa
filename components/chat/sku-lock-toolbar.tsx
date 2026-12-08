"use client"

import React, { useState } from "react"
import { Search, Lock, Unlock, Sheet, ClipboardCheck, Loader2, CheckCircle2 } from "lucide-react"
import { cn } from "@/lib/utils"
import type { ProductAdvisorCardData } from "@/lib/types/product-advisor"

interface SkuLockToolbarProps {
  selectedSku: string | null
  activeCard: ProductAdvisorCardData | null
  onSelectSku: (sku: string) => void
  onClearSku: () => void
  onSyncGoogleSheets: () => Promise<void>
  isSyncingSheets: boolean
  sheetsStatus: { connected: boolean; title?: string; count?: number; error?: string } | null
  onOpenAcceptanceTests: () => void
}

export function SkuLockToolbar({
  selectedSku,
  activeCard,
  onSelectSku,
  onClearSku,
  onSyncGoogleSheets,
  isSyncingSheets,
  sheetsStatus,
  onOpenAcceptanceTests,
}: SkuLockToolbarProps) {
  const [skuInput, setSkuInput] = useState("")

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault()
    const clean = skuInput.trim()
    if (!clean) return
    onSelectSku(clean)
    setSkuInput("")
  }

  return (
    <div
      className="w-full bg-white/95 backdrop-blur-sm border-b border-stone-200 px-3 sm:px-6 py-2.5 z-20"
      dir="rtl"
    >
      <div className="max-w-5xl mx-auto flex flex-wrap items-center justify-between gap-2.5">
        {/* SKU Search & Lock Form */}
        <form onSubmit={handleSubmit} className="flex items-center gap-2 flex-1 min-w-[240px] max-w-md">
          <div className="relative flex-1">
            <Search className="w-3.5 h-3.5 text-stone-400 absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={skuInput}
              onChange={(e) => setSkuInput(e.target.value)}
              placeholder='הזן מק"ט מדויק (לדוגמה: 9882500 או 9882515)'
              className="w-full h-9 pr-9 pl-3 text-xs bg-stone-50 border border-stone-200 rounded-lg text-stone-900 placeholder:text-stone-400 focus:outline-none focus:ring-2 focus:ring-teal-600/20 focus:border-teal-600 font-mono tabular-nums"
              aria-label='חיפוש ונעילת מק"ט'
            />
          </div>
          <button
            type="submit"
            disabled={!skuInput.trim()}
            className="h-9 px-3.5 rounded-lg bg-stone-900 hover:bg-stone-800 disabled:opacity-40 text-white text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            נעל מק&quot;ט
          </button>
        </form>

        {/* Active Lock Indicator + Quick Switchers */}
        <div className="flex flex-wrap items-center gap-2 text-xs">
          {selectedSku && activeCard ? (
            <div className="flex items-center gap-2 px-2.5 py-1.5 rounded-lg bg-stone-100 border border-stone-200 text-stone-800">
              <Lock className="w-3.5 h-3.5 text-teal-700 shrink-0" />
              <span className="font-mono tabular-nums font-bold">{activeCard.sku}</span>
              <span aria-hidden="true" className="text-stone-300">·</span>
              <span className="truncate max-w-[170px] sm:max-w-[240px] font-medium">
                {activeCard.officialName}
              </span>
              <button
                type="button"
                onClick={onClearSku}
                className="text-stone-500 hover:text-red-700 transition-colors mr-1 cursor-pointer flex items-center gap-1"
                title="שחרר נעילת מק״ט ועבור לשיחה כללית"
              >
                <Unlock className="w-3.5 h-3.5" />
              </button>
            </div>
          ) : (
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => onSelectSku("9882500")}
                className="h-8 px-2.5 rounded-lg border border-stone-200 bg-stone-50 hover:bg-teal-50 hover:border-teal-300 text-stone-700 text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer font-mono tabular-nums"
              >
                9882500 · טיח ממ&quot;ד
              </button>
              <button
                type="button"
                onClick={() => onSelectSku("9882515")}
                className="h-8 px-2.5 rounded-lg border border-stone-200 bg-stone-50 hover:bg-teal-50 hover:border-teal-300 text-stone-700 text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer font-mono tabular-nums"
              >
                9882515 · סיקה לסטיק 560
              </button>
            </div>
          )}

          {/* Google Sheets Sync Button */}
          <button
            type="button"
            onClick={onSyncGoogleSheets}
            disabled={isSyncingSheets}
            className={cn(
              "h-8 px-3 rounded-lg border text-xs font-medium inline-flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0 cursor-pointer",
              sheetsStatus?.connected
                ? "bg-emerald-50 border-emerald-200 text-emerald-800 hover:bg-emerald-100"
                : "bg-white border-stone-200 text-stone-700 hover:bg-stone-50"
            )}
            title="חיבור וסנכרון טאב מילון_לוגיסט מ-Google Sheets"
          >
            {isSyncingSheets ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
            ) : sheetsStatus?.connected ? (
              <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
            ) : (
              <Sheet className="w-3.5 h-3.5 text-stone-500" />
            )}
            <span>
              {sheetsStatus?.connected
                ? `מילון_לוגיסט (${sheetsStatus.count || 0})`
                : "חבר מילון_לוגיסט"}
            </span>
          </button>

          {/* 10 Acceptance Tests Trigger */}
          <button
            type="button"
            onClick={onOpenAcceptanceTests}
            className="h-8 px-3 rounded-lg border border-stone-200 bg-white hover:bg-stone-50 text-stone-700 text-xs font-medium inline-flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <ClipboardCheck className="w-3.5 h-3.5 text-stone-500" />
            <span>בדיקות קבלה (10)</span>
          </button>
        </div>
      </div>
    </div>
  )
}
