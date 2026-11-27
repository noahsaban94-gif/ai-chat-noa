"use client"

import React, { useState, useEffect } from "react"
import { useOnlineStatus } from "@/hooks/use-online-status"
import { WifiOff } from "lucide-react"

export const OfflineIndicator: React.FC = () => {
  const [mounted, setMounted] = useState(false)
  const isOnline = useOnlineStatus()

  useEffect(() => {
    setMounted(true)
  }, [])

  // Never render on server or during initial hydration
  if (!mounted || isOnline) return null

  return (
    <div
      className="fixed bottom-[calc(env(safe-area-inset-bottom)+5.5rem)] left-1/2 -translate-x-1/2 z-40 max-w-[calc(100vw-2rem)] flex items-center gap-2 rounded-xl bg-amber-700/95 backdrop-blur-md px-3.5 py-2 text-xs font-medium text-white shadow-lg border border-amber-500/40 animate-in fade-in slide-in-from-bottom-3 duration-200"
      dir="rtl"
      role="status"
    >
      <WifiOff className="w-3.5 h-3.5 shrink-0 text-amber-200" />
      <span className="truncate">מצב לא מקוון — ממתין לחיבור רשת</span>
    </div>
  )
}
