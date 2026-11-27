"use client"

import { useState } from "react"
import { cn } from "@/lib/utils"
import type { Message } from "./chat-shell"
import { Clock, Volume2, VolumeX, Loader2, X } from "lucide-react"
import { MarkdownRenderer } from "./markdown-renderer"
import { ReadReceiptIndicator } from "./read-receipt-indicator"
import { CounterCoachingCards } from "./counter-coaching-cards"

interface MessageBubbleProps {
  message: Message
  isStreaming?: boolean
  onActionClick?: (action: string) => void
  isSpeaking?: boolean
  isLoadingSpeech?: boolean
  onToggleSpeech?: (messageId: string, text: string) => void
  onReplyWhatsApp?: (phone: string, name: string) => void
}

export function formatTime(date: Date | string | number | undefined): string {
  if (!date) return ""
  try {
    const d = date instanceof Date ? date : new Date(date)
    if (isNaN(d.getTime())) return ""
    return d.toLocaleTimeString("he-IL", { hour: "2-digit", minute: "2-digit" })
  } catch {
    return ""
  }
}

export function formatFullDateTime(date: Date | string | number | undefined): string {
  if (!date) return ""
  try {
    const d = date instanceof Date ? date : new Date(date)
    if (isNaN(d.getTime())) return ""
    return d.toLocaleString("he-IL", {
      weekday: "long",
      year: "numeric",
      month: "long",
      day: "numeric",
      hour: "2-digit",
      minute: "2-digit",
    })
  } catch {
    return ""
  }
}

export function MessageBubble({
  message,
  isStreaming = false,
  onActionClick,
  isSpeaking = false,
  isLoadingSpeech = false,
  onToggleSpeech,
}: MessageBubbleProps) {
  const [zoomedImage, setZoomedImage] = useState<string | null>(null)
  const isUser = message.role === "user"
  const timeFormatted = formatTime(message.createdAt)
  const fullDateTime = formatFullDateTime(message.createdAt)

  return (
    <>
      <div
        id={`message-item-${message.id}`}
        className={cn(
          "flex w-full min-w-0 gap-2 sm:gap-2.5",
          isUser
            ? "flex-row-reverse user-message-enter"
            : "animate-in fade-in slide-in-from-bottom-2 duration-300 items-start",
        )}
      >
        {/* Compact Responsive Avatar */}
        <div
          className={cn(
            "w-8 h-8 sm:w-9 sm:h-9 rounded-full flex items-center justify-center shrink-0 mt-5",
            isUser
              ? "bg-emerald-700 text-white border border-emerald-800/20 shadow-2xs"
              : "",
          )}
          aria-hidden="true"
        >
          {isUser ? (
            <span className="text-xs sm:text-sm font-bold">ר</span>
          ) : (
            <img
              src="/assets/noa-profile.png"
              alt="נועה — מדריכת הדלפק"
              className="w-8 h-8 sm:w-9 sm:h-9 rounded-full object-cover object-top border border-stone-200 shadow-2xs"
              referrerPolicy="no-referrer"
            />
          )}
        </div>

        {/* Message content */}
        <div
          className={cn(
            "flex flex-col flex-1 min-w-0",
            isUser ? "items-end text-right" : "items-start text-right",
          )}
        >
          {/* Role & Time header */}
          <div
            className={cn(
              "flex items-center gap-1.5 mb-1 px-1 text-[11px] select-none text-stone-500",
              isUser ? "flex-row-reverse" : "flex-row",
            )}
            dir="rtl"
          >
            <span className={cn("font-semibold", isUser ? "text-emerald-800" : "text-stone-800")}>
              {isUser ? "נציג דלפק" : "נועה"}
            </span>
            {!isUser && (
              <span className="text-stone-400 hidden sm:inline">· מדריכת דלפק</span>
            )}
            {message.device && (
              <>
                <span className="text-stone-300">·</span>
                <span className="text-[10px] text-stone-500">
                  {message.device === "samsung_mobile"
                    ? "מובייל"
                    : message.device === "whatsapp"
                    ? "וואטסאפ"
                    : "דלפק"}
                </span>
              </>
            )}
          </div>

          {/* Bubble */}
          <div
            id={`message-bubble-${message.id}`}
            className={cn(
              "w-full min-w-0 overflow-hidden rounded-2xl border shadow-2xs transition-colors",
              isUser
                ? "bg-emerald-50/90 border-emerald-200/90 text-stone-900 rounded-tr-sm px-3.5 py-2.5 sm:px-4 sm:py-3 max-w-fit"
                : "bg-white/95 border-stone-200/90 text-stone-900 rounded-tl-sm px-3.5 py-2.5 sm:px-4 sm:py-3",
            )}
          >
            {isUser ? (
              <div className="flex flex-col gap-2 min-w-0">
                {message.imageData && (
                  <button
                    type="button"
                    onClick={() => setZoomedImage(message.imageData || null)}
                    className="block w-36 h-36 sm:w-44 sm:h-44 rounded-xl overflow-hidden border border-stone-200 bg-stone-100 cursor-zoom-in"
                    aria-label="הגדל תמונה"
                  >
                    <img
                      src={message.imageData}
                      alt="תמונה שצורפה להודעה"
                      className="w-full h-full object-cover"
                      referrerPolicy="no-referrer"
                    />
                  </button>
                )}
                <p className="whitespace-pre-wrap break-words text-[15px] font-medium text-stone-900 leading-[1.6]">
                  {message.content}
                </p>
              </div>
            ) : (
              <MarkdownRenderer
                content={message.content || " "}
                isStreaming={isStreaming}
                onActionClick={onActionClick}
                className="text-[15px] font-normal text-stone-900 leading-[1.65]"
              />
            )}
          </div>

          {/* Structured Counter Sales Coaching Cards */}
          {!isUser && !isStreaming && message.content && (
            <CounterCoachingCards
              counterData={message.counterData}
              assistantContent={message.content}
              onActionClick={onActionClick}
            />
          )}

          {/* Timestamp, Read Receipt & Speech controls */}
          <div
            className={cn(
              "flex items-center gap-2 text-[11px] text-stone-400 mt-1 px-1 select-none",
              isUser ? "justify-end" : "justify-start",
            )}
            dir="rtl"
          >
            {timeFormatted && (
              <div className="flex items-center gap-1 tabular-nums" title={fullDateTime}>
                <Clock className="w-3 h-3 text-stone-400 shrink-0" />
                <span>{timeFormatted}</span>
                {isUser && (
                  <ReadReceiptIndicator
                    status={message.status || "read"}
                    createdAt={message.createdAt}
                    deliveredAt={message.deliveredAt}
                    readAt={message.readAt}
                    recipientName={
                      message.device === "whatsapp"
                        ? "נמען וואטסאפ"
                        : "נועה AI (ח. סבן)"
                    }
                    theme="chat"
                    size="sm"
                    interactive={true}
                  />
                )}
              </div>
            )}

            {!isUser && !isStreaming && onToggleSpeech && message.content && (
              <button
                type="button"
                id={`speak-btn-${message.id}`}
                onClick={() => onToggleSpeech(message.id, message.content)}
                className={cn(
                  "inline-flex items-center gap-1 min-h-[32px] px-2.5 py-1 rounded-lg text-[11px] font-medium transition-colors cursor-pointer border",
                  isSpeaking
                    ? "bg-rose-50 hover:bg-rose-100 text-rose-700 border-rose-200"
                    : "bg-white hover:bg-stone-100 text-stone-600 hover:text-stone-900 border-stone-200/80",
                )}
                title={isSpeaking ? "עצור הקראה" : "השמע הודעה בקול"}
                aria-label={isSpeaking ? "עצור הקראה" : "השמע הודעה בקול"}
              >
                {isLoadingSpeech ? (
                  <>
                    <Loader2 className="w-3 h-3 animate-spin text-stone-500" />
                    <span>מכין קול...</span>
                  </>
                ) : isSpeaking ? (
                  <>
                    <VolumeX className="w-3 h-3 text-rose-600" />
                    <span className="font-semibold text-rose-700">עצור</span>
                  </>
                ) : (
                  <>
                    <Volume2 className="w-3 h-3 text-stone-500" />
                    <span>השמע</span>
                  </>
                )}
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Image Lightbox Preview */}
      {zoomedImage && (
        <div
          className="fixed inset-0 z-50 bg-black/80 backdrop-blur-xs flex items-center justify-center p-4"
          onClick={() => setZoomedImage(null)}
          dir="rtl"
        >
          <div className="relative max-w-lg w-full rounded-2xl overflow-hidden bg-stone-950 border border-stone-800 shadow-2xl" onClick={(e) => e.stopPropagation()}>
            <button
              type="button"
              onClick={() => setZoomedImage(null)}
              className="absolute top-3 left-3 z-10 min-h-[40px] min-w-[40px] rounded-full bg-black/70 text-white flex items-center justify-center hover:bg-black cursor-pointer"
              aria-label="סגור תמונה"
            >
              <X className="w-5 h-5" />
            </button>
            <img
              src={zoomedImage}
              alt="תצוגה מוגדלת"
              className="w-full max-h-[80dvh] object-contain"
              referrerPolicy="no-referrer"
            />
          </div>
        </div>
      )}
    </>
  )
}
