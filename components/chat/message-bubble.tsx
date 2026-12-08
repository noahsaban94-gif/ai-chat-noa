"use client"

import { useState } from "react"
import { cn } from "@/lib/utils"
import type { Message } from "./chat-shell"
import { Clock, Volume2, VolumeX, Loader2 } from "lucide-react"
import { MarkdownRenderer } from "./markdown-renderer"
import { ProductAdvisorCard } from "./product-advisor-card"
import Image from "next/image"

interface MessageBubbleProps {
  message: Message
  isStreaming?: boolean
  onActionClick?: (action: string, sku?: string) => void
  onSwitchSku?: (sku: string) => void
  isSpeaking?: boolean
  isLoadingSpeech?: boolean
  onToggleSpeech?: (messageId: string, text: string) => void
}

// Format time for display (e.g. 10:24)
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

// Format full date and time for tooltip and accessibility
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
  onSwitchSku,
  isSpeaking = false,
  isLoadingSpeech = false,
  onToggleSpeech,
}: MessageBubbleProps) {
  const isUser = message.role === "user"
  const timeFormatted = formatTime(message.createdAt)
  const fullDateTime = formatFullDateTime(message.createdAt)

  return (
    <div
      id={`message-item-${message.id}`}
      className={cn(
        "flex w-full gap-2.5",
        isUser
          ? "max-w-[92%] md:max-w-[78%] ml-auto flex-row-reverse user-message-enter"
          : message.advisorCard
            ? "max-w-full mr-auto animate-in fade-in slide-in-from-bottom-2 duration-300 items-start"
            : "max-w-[95%] md:max-w-[85%] mr-auto animate-in fade-in slide-in-from-bottom-2 duration-300 items-end",
      )}
    >
      {/* Avatar */}
      <div
        className={cn(
          "w-9 h-9 rounded-full flex items-center justify-center shrink-0 relative mt-1",
          isUser ? "bg-white border border-stone-200" : "",
          !isUser && isStreaming && "sticky bottom-4 self-end transition-all duration-300",
        )}
        aria-hidden="true"
      >
        {isUser ? (
          <span className="text-xs font-bold text-teal-800">ר</span>
        ) : (
          <img
            src="/assets/noa-profile.png"
            alt="נועה AI - ח. סבן"
            className="w-9 h-9 rounded-full object-cover object-top border border-stone-300"
            referrerPolicy="no-referrer"
          />
        )}
      </div>

      {/* Message content */}
      <div
        className={cn("flex flex-col flex-1 min-w-0", isUser ? "items-end text-right" : "items-start text-right")}
      >
        {/* Role & Time header */}
        <div
          className={cn(
            "flex items-center gap-1.5 mb-1 px-1 text-xs select-none text-stone-500",
            isUser ? "flex-row-reverse" : "flex-row",
          )}
          dir="rtl"
        >
          {isUser ? (
            <span className="font-semibold text-stone-800">ראמי מסארוה</span>
          ) : (
            <span className="font-semibold text-stone-800">
              נועה AI · יועצת מוצר ח. סבן
            </span>
          )}
          {message.selectedSku && (
            <>
              <span aria-hidden="true">·</span>
              <span className="font-mono tabular-nums text-[11px] font-semibold text-teal-700">
                מק&quot;ט {message.selectedSku}
              </span>
            </>
          )}
          {timeFormatted && (
            <>
              <span aria-hidden="true">·</span>
              <time
                dateTime={message.createdAt ? new Date(message.createdAt).toISOString() : undefined}
                className="text-[11px] font-mono tabular-nums text-stone-500 flex items-center gap-1"
                title={fullDateTime}
              >
                <Clock className="w-3 h-3 text-stone-400 inline shrink-0" />
                <span>{timeFormatted}</span>
              </time>
            </>
          )}
        </div>

        {/* Structured Product Advisor Card (when SKU is locked/queried) */}
        {!isUser && message.advisorCard && (
          <ProductAdvisorCard
            card={message.advisorCard}
            onAskQuestion={(q, sku) => onActionClick?.(q, sku)}
            onSwitchSku={onSwitchSku}
          />
        )}

        {/* Bubble */}
        {(isUser || message.content.trim().length > 0) && (
          <div
            id={`message-bubble-${message.id}`}
            className={cn(
              "rounded-xl overflow-hidden w-full",
              isUser
                ? "bg-stone-900 text-white rounded-br-sm w-fit max-w-full"
                : "bg-white text-stone-800 rounded-bl-sm border border-stone-200 p-3.5 sm:p-4",
            )}
          >
            <div className={cn(isUser ? "px-4 py-2.5" : "")}>
              {isUser ? (
                <div className="flex flex-col gap-2">
                  {message.imageData && (
                    <div className="w-20 h-20 rounded-lg overflow-hidden border border-stone-700">
                      <Image
                        src={message.imageData || "/placeholder.svg"}
                        alt="Uploaded image"
                        width={80}
                        height={80}
                        className="w-full h-full object-cover"
                      />
                    </div>
                  )}
                  <p className="whitespace-pre-wrap break-words text-sm font-medium text-white leading-relaxed">
                    {message.content}
                  </p>
                </div>
              ) : (
                <MarkdownRenderer
                  content={message.content || " "}
                  isStreaming={isStreaming}
                  onActionClick={(action) => onActionClick?.(action, message.selectedSku)}
                  className="text-sm font-normal text-stone-800 leading-relaxed"
                />
              )}
            </div>
          </div>
        )}

        {/* Timestamp & Speech controls next to bubble footer */}
        <div
          className={cn(
            "flex items-center gap-2 text-[11px] text-stone-400 mt-1 px-1.5 select-none",
            isUser ? "justify-end" : "justify-start",
          )}
          dir="rtl"
        >
          {timeFormatted && (
            <div
              className="flex items-center gap-1"
              title={fullDateTime}
              style={
                message.id === "OIhXf4iq5qKDJYMSSYQd"
                  ? { fontWeight: "bold", color: "#ebb07f" }
                  : undefined
              }
            >
              <Clock
                className="w-2.5 h-2.5 text-stone-400/80 shrink-0"
                style={
                  message.id === "OIhXf4iq5qKDJYMSSYQd"
                    ? { color: "#f9811c" }
                    : undefined
                }
              />
              <span>{timeFormatted}</span>
            </div>
          )}

          {/* Voice Speak Button for Noa's messages */}
          {!isUser && !isStreaming && onToggleSpeech && message.content && (
            <button
              type="button"
              id={`speak-btn-${message.id}`}
              onClick={() => onToggleSpeech(message.id, message.content)}
              className={cn(
                "flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-medium transition-all cursor-pointer active:scale-95",
                isSpeaking
                  ? "bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 shadow-2xs animate-pulse"
                  : "bg-stone-100 hover:bg-stone-200/80 text-stone-600 hover:text-stone-900 border border-stone-200/60 shadow-2xs",
              )}
              title={isSpeaking ? "עצור הקראה של נועה" : "השמעת הודעה בקול נשי של נועה (עברית מלאה)"}
              aria-label={isSpeaking ? "עצור הקראה" : "השמעת הודעה בקול"}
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
                  <Volume2 className="w-3 h-3 text-stone-500 hover:text-stone-800" />
                  <span>השמעה</span>
                </>
              )}
            </button>
          )}
        </div>
      </div>
    </div>
  )
}
