"use client"

import React, { useState } from "react"
import { motion, AnimatePresence } from "motion/react"
import { Clock, Eye, Check, CheckCheck, Info, X } from "lucide-react"
import { cn } from "@/lib/utils"

export type MessageStatus = "sending" | "sent" | "delivered" | "read"

interface ReadReceiptIndicatorProps {
  status?: MessageStatus
  createdAt?: Date | string | number
  deliveredAt?: Date | string | number
  readAt?: Date | string | number
  recipientName?: string
  recipientPhone?: string
  theme?: "chat" | "whatsapp"
  size?: "xs" | "sm" | "md"
  interactive?: boolean
  className?: string
}

export function formatSimpleTime(val?: Date | string | number): string {
  if (!val) return ""
  try {
    const d = val instanceof Date ? val : new Date(val)
    if (isNaN(d.getTime())) return ""
    return d.toLocaleTimeString("he-IL", { hour: "2-digit", minute: "2-digit", second: "2-digit" })
  } catch {
    return ""
  }
}

export function formatSimpleDate(val?: Date | string | number): string {
  if (!val) return ""
  try {
    const d = val instanceof Date ? val : new Date(val)
    if (isNaN(d.getTime())) return ""
    return d.toLocaleDateString("he-IL", { day: "numeric", month: "numeric", year: "2-digit" })
  } catch {
    return ""
  }
}

/**
 * Authentic WhatsApp Checkmark SVGs
 */
export function WhatsAppSingleCheck({ className }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 16 15"
      width="15"
      height="14"
      fill="currentColor"
      className={cn("inline-block shrink-0", className)}
      aria-hidden="true"
    >
      <path d="M15.01 3.316l-.478-.372a.365.365 0 0 0-.51.063L6.066 12.35 1.986 8.27a.365.365 0 0 0-.517 0l-.477.478a.365.365 0 0 0 0 .517l4.793 4.793a.365.365 0 0 0 .548-.035l8.74-10.198a.366.366 0 0 0-.063-.509z" />
    </svg>
  )
}

export function WhatsAppDoubleCheck({
  className,
  isRead = false,
}: {
  className?: string
  isRead?: boolean
}) {
  return (
    <motion.svg
      viewBox="0 0 16 11"
      width="16"
      height="11"
      fill="currentColor"
      className={cn("inline-block shrink-0", className)}
      aria-hidden="true"
      initial={isRead ? { scale: 0.8, opacity: 0.8 } : false}
      animate={isRead ? { scale: [1, 1.25, 1], opacity: 1 } : { scale: 1, opacity: 1 }}
      transition={{ duration: 0.3, ease: "easeOut" }}
    >
      {/* First checkmark */}
      <path d="M11.05 1.3a.5.5 0 0 0-.71 0l-5.8 5.8-2.3-2.3a.5.5 0 1 0-.71.71l2.65 2.65a.5.5 0 0 0 .71 0l6.16-6.16a.5.5 0 0 0 0-.7z" />
      {/* Overlapping second checkmark */}
      <path d="M15.05 1.3a.5.5 0 0 0-.71 0l-5.8 5.8-.88-.88a.5.5 0 1 0-.71.71l1.24 1.24a.5.5 0 0 0 .71 0l6.15-6.17a.5.5 0 0 0 0-.7z" />
    </motion.svg>
  )
}

export function ReadReceiptIndicator({
  status = "read",
  createdAt,
  deliveredAt,
  readAt,
  recipientName = "הלקוח",
  recipientPhone,
  theme = "chat",
  size = "sm",
  interactive = true,
  className,
}: ReadReceiptIndicatorProps) {
  const [isModalOpen, setIsModalOpen] = useState(false)
  const isRead = status === "read"
  const isDelivered = status === "delivered" || status === "read"
  const isSent = status === "sent" || status === "delivered" || status === "read"
  const isSending = status === "sending"

  // Status text for accessibility and tooltips
  const statusLabel = isRead
    ? "נקרא על ידי הנמען (וי כחול כפול)"
    : isDelivered
    ? "נמסר למכשיר הנמען (וי כפול אפור)"
    : isSent
    ? "נשלח לשרת (וי בודד)"
    : "נשלח כעת..."

  // WhatsApp signature colors:
  // Read = vivid cyan-blue #53bdeb
  // Unread delivered/sent = neutral grey #8696a0
  const checkColor = isRead
    ? theme === "whatsapp"
      ? "text-[#53bdeb] drop-shadow-[0_0_6px_rgba(83,189,235,0.6)]"
      : "text-sky-500"
    : theme === "whatsapp"
    ? "text-emerald-200/60"
    : "text-stone-400"

  const iconSizes = {
    xs: "w-3 h-3 text-[10px]",
    sm: "w-3.5 h-3.5 text-xs",
    md: "w-4 h-4 text-sm",
  }

  const renderIcon = () => {
    if (isSending) {
      return (
        <Clock
          className={cn(
            iconSizes[size],
            "animate-spin-slow shrink-0",
            theme === "whatsapp" ? "text-emerald-200/60" : "text-stone-400",
          )}
          style={{ animationDuration: "3s" }}
        />
      )
    }

    if (status === "sent") {
      return (
        <span title="נשלח לשרת (וי בודד)">
          <WhatsAppSingleCheck className={cn(iconSizes[size], checkColor)} />
        </span>
      )
    }

    // "delivered" or "read"
    return (
      <span title={isRead ? "נקרא על ידי הלקוח בוואטסאפ (וי כחול כפול)" : "נמסר למכשיר הלקוח (וי אפור כפול)"}>
        <WhatsAppDoubleCheck className={cn(iconSizes[size], checkColor)} isRead={isRead} />
      </span>
    )
  }

  const handleOpenInfo = (e: React.MouseEvent) => {
    if (!interactive) return
    e.stopPropagation()
    setIsModalOpen(true)
  }

  return (
    <>
      <div
        onClick={handleOpenInfo}
        className={cn(
          "inline-flex items-center gap-1 select-none transition-transform",
          interactive ? "cursor-pointer hover:scale-110 active:scale-95" : "cursor-default",
          className,
        )}
        title={`${statusLabel}${interactive ? " • לחץ לפרטי הודעה" : ""}`}
        aria-label={statusLabel}
        role={interactive ? "button" : "status"}
        tabIndex={interactive ? 0 : undefined}
        onKeyDown={(e) => {
          if (interactive && (e.key === "Enter" || e.key === " ")) {
            e.preventDefault()
            setIsModalOpen(true)
          }
        }}
      >
        {renderIcon()}
      </div>

      {/* WhatsApp Message Info Modal / Popover */}
      <AnimatePresence>
        {isModalOpen && (
          <div
            className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs"
            onClick={(e) => {
              e.stopPropagation()
              setIsModalOpen(false)
            }}
            dir="rtl"
          >
            <motion.div
              initial={{ opacity: 0, scale: 0.92, y: 15 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.95, y: 10 }}
              transition={{ duration: 0.2 }}
              onClick={(e) => e.stopPropagation()}
              className="w-full max-w-sm bg-stone-900 border border-stone-800 rounded-3xl shadow-2xl overflow-hidden text-stone-100"
            >
              {/* Header */}
              <div className="flex items-center justify-between p-4 border-b border-stone-800 bg-stone-950/60">
                <div className="flex items-center gap-2">
                  <div className="w-8 h-8 rounded-full bg-emerald-500/20 border border-emerald-500/40 flex items-center justify-center text-emerald-400">
                    <Info className="w-4 h-4" />
                  </div>
                  <div>
                    <h3 className="text-sm font-bold text-stone-100">פרטי הודעה ואישורי קריאה</h3>
                    <p className="text-[11px] text-stone-400">סטטוס הודעת וואטסאפ בזמן אמת</p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setIsModalOpen(false)}
                  className="w-8 h-8 rounded-full flex items-center justify-center text-stone-400 hover:text-stone-200 hover:bg-stone-800 transition-colors cursor-pointer"
                  aria-label="סגור חלון"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              {/* Body: WhatsApp Message Info Breakdown */}
              <div className="p-4 space-y-4 text-xs">
                {/* Recipient Details */}
                <div className="p-3 rounded-2xl bg-stone-950/50 border border-stone-800/80 flex items-center justify-between">
                  <div>
                    <span className="text-[10px] text-stone-500 uppercase tracking-wider block">נמען הודעה</span>
                    <span className="font-semibold text-stone-200 text-sm">{recipientName}</span>
                    {recipientPhone && <span className="text-stone-400 text-xs mr-2">({recipientPhone})</span>}
                  </div>
                  <div className="px-2.5 py-1 rounded-full bg-emerald-500/10 border border-emerald-500/30 text-emerald-400 text-[11px] font-medium flex items-center gap-1">
                    <span>וואטסאפ עסקי</span>
                  </div>
                </div>

                {/* Timeline Lifecycle */}
                <div className="space-y-3 p-3.5 rounded-2xl bg-stone-950 border border-stone-800">
                  {/* 1. Read Item */}
                  <div className="flex items-start justify-between pb-3 border-b border-stone-800/70">
                    <div className="flex items-center gap-2.5">
                      <div className="w-7 h-7 rounded-full bg-sky-500/15 border border-sky-500/30 flex items-center justify-center text-[#53bdeb]">
                        <WhatsAppDoubleCheck className="w-3.5 h-3.5 text-[#53bdeb]" isRead={true} />
                      </div>
                      <div>
                        <div className="font-semibold text-stone-200 flex items-center gap-1.5">
                          <span>נקרא</span>
                          {isRead && (
                            <span className="text-[10px] px-1.5 py-0.2 bg-sky-500/20 text-[#53bdeb] rounded-md font-bold">
                              מאושר ✓✓
                            </span>
                          )}
                        </div>
                        <p className="text-[11px] text-stone-400">
                          {isRead ? "הלקוח פתח וקרא את ההודעה" : "הנמען טרם צפה בהודעה"}
                        </p>
                      </div>
                    </div>
                    <div className="text-left font-mono text-[11px]">
                      {isRead ? (
                        <>
                          <span className="font-bold text-sky-400 block">
                            {formatSimpleTime(readAt || createdAt || new Date())}
                          </span>
                          <span className="text-[10px] text-stone-500">
                            {formatSimpleDate(readAt || createdAt || new Date())}
                          </span>
                        </>
                      ) : (
                        <span className="text-stone-500 italic">ממתין לקריאה...</span>
                      )}
                    </div>
                  </div>

                  {/* 2. Delivered Item */}
                  <div className="flex items-start justify-between pb-3 border-b border-stone-800/70">
                    <div className="flex items-center gap-2.5">
                      <div className="w-7 h-7 rounded-full bg-stone-800 border border-stone-700 flex items-center justify-center text-stone-300">
                        <WhatsAppDoubleCheck className="w-3.5 h-3.5 text-stone-300" isRead={false} />
                      </div>
                      <div>
                        <div className="font-semibold text-stone-200 flex items-center gap-1.5">
                          <span>נמסר</span>
                          {isDelivered && (
                            <span className="text-[10px] px-1.5 py-0.2 bg-stone-800 text-stone-300 rounded-md font-semibold">
                              נמסר בהצלחה
                            </span>
                          )}
                        </div>
                        <p className="text-[11px] text-stone-400">הגיע למכשיר הלקוח (התקבלה התראה)</p>
                      </div>
                    </div>
                    <div className="text-left font-mono text-[11px]">
                      {isDelivered ? (
                        <>
                          <span className="font-bold text-stone-300 block">
                            {formatSimpleTime(deliveredAt || createdAt || new Date())}
                          </span>
                          <span className="text-[10px] text-stone-500">
                            {formatSimpleDate(deliveredAt || createdAt || new Date())}
                          </span>
                        </>
                      ) : (
                        <span className="text-stone-500 italic">בשידור...</span>
                      )}
                    </div>
                  </div>

                  {/* 3. Sent Item */}
                  <div className="flex items-start justify-between">
                    <div className="flex items-center gap-2.5">
                      <div className="w-7 h-7 rounded-full bg-stone-800/60 border border-stone-700/80 flex items-center justify-center text-stone-400">
                        <WhatsAppSingleCheck className="w-3 h-3 text-stone-400" />
                      </div>
                      <div>
                        <div className="font-semibold text-stone-200">
                          <span>נשלח</span>
                        </div>
                        <p className="text-[11px] text-stone-400">ההודעה שוגרה משרת נועה AI</p>
                      </div>
                    </div>
                    <div className="text-left font-mono text-[11px]">
                      <span className="font-bold text-stone-400 block">
                        {formatSimpleTime(createdAt || new Date())}
                      </span>
                      <span className="text-[10px] text-stone-500">
                        {formatSimpleDate(createdAt || new Date())}
                      </span>
                    </div>
                  </div>
                </div>

                {/* Explanation Footer */}
                <div className="p-3 rounded-2xl bg-emerald-950/20 border border-emerald-500/20 text-[11px] text-emerald-300/90 leading-relaxed flex items-center gap-2">
                  <span className="text-base shrink-0">📱</span>
                  <span>
                    אישורי קריאה מאפשרים לצוות הסידור (ראמי, מוחמד, עלי וחכמת) לדעת בדיוק מתי הלקוח צפה בפרטי האספקה או בהצעת המחיר.
                  </span>
                </div>
              </div>

              {/* Bottom Action */}
              <div className="p-3 bg-stone-950 border-t border-stone-800 flex justify-end">
                <button
                  type="button"
                  onClick={() => setIsModalOpen(false)}
                  className="px-4 py-1.5 rounded-xl bg-stone-800 hover:bg-stone-700 text-stone-200 text-xs font-semibold cursor-pointer transition-colors"
                >
                  הבנתי, סגור
                </button>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </>
  )
}
