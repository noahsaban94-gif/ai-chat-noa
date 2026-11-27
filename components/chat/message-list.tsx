"use client"

import { useEffect, useRef, useState } from "react"
import { MessageBubble } from "./message-bubble"
import type { Message } from "./chat-shell"
import { TypingIndicator } from "./typing-indicator"
import {
  AlertCircle,
  RefreshCw,
  Calendar,
  Package,
  AlertTriangle,
  Layers,
  Scale,
  Tag,
  GraduationCap,
  Truck,
  ClipboardList,
  ArrowDown,
} from "lucide-react"
import { Button } from "@/components/ui/button"
import { AnimatedOrb } from "./animated-orb"
import { cn } from "@/lib/utils"

interface MessageListProps {
  messages: Message[]
  isStreaming: boolean
  error: string | null
  onRetry: () => void
  isLoaded: boolean
  onSendMessage?: (text: string) => void
  speakingMessageId?: string | null
  isLoadingSpeech?: boolean
  onToggleSpeech?: (messageId: string, text: string) => void
  onReplyWhatsApp?: (phone: string, name: string) => void
}

function getDayKey(date: Date | string | number | undefined): string {
  if (!date) return ""
  try {
    const d = date instanceof Date ? date : new Date(date)
    if (isNaN(d.getTime())) return ""
    return `${d.getFullYear()}-${d.getMonth()}-${d.getDate()}`
  } catch {
    return ""
  }
}

function getDayLabel(date: Date | string | number | undefined): string {
  if (!date) return ""
  try {
    const d = date instanceof Date ? date : new Date(date)
    if (isNaN(d.getTime())) return ""
    const now = new Date()
    const today = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime()
    const msgDay = new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime()
    const diffDays = Math.round((today - msgDay) / (1000 * 60 * 60 * 24))

    if (diffDays === 0) return "היום"
    if (diffDays === 1) return "אתמול"
    if (diffDays < 7 && diffDays > 0) {
      return d.toLocaleDateString("he-IL", { weekday: "long" })
    }
    return d.toLocaleDateString("he-IL", {
      day: "numeric",
      month: "long",
      year: d.getFullYear() !== now.getFullYear() ? "numeric" : undefined,
    })
  } catch {
    return ""
  }
}

const LAUNCH_SOUND_URL = "https://hebbkx1anhila5yf.public.blob.vercel-storage.com/launch-SUi0itAGHr1wtvdDYYG5bzFLsIYHtP.mp3"

export function MessageList({
  messages,
  isStreaming,
  error,
  onRetry,
  isLoaded,
  onSendMessage,
  speakingMessageId,
  isLoadingSpeech,
  onToggleSpeech,
  onReplyWhatsApp,
}: MessageListProps) {
  const containerRef = useRef<HTMLDivElement>(null)
  const bottomRef = useRef<HTMLDivElement>(null)
  const [autoScroll, setAutoScroll] = useState(true)
  const [showScrollDown, setShowScrollDown] = useState(false)
  const [hasAnimated, setHasAnimated] = useState(false)
  const audioRef = useRef<HTMLAudioElement | null>(null)
  const hasPlayedIntroRef = useRef(false)

  useEffect(() => {
    if (!isLoaded) return

    if (messages.length === 0 && !hasPlayedIntroRef.current) {
      setHasAnimated(true)
      hasPlayedIntroRef.current = true

      audioRef.current = new Audio(LAUNCH_SOUND_URL)
      audioRef.current.volume = 0.4
      audioRef.current.play().catch(() => {})
    } else if (messages.length > 0) {
      setHasAnimated(false)
      hasPlayedIntroRef.current = true
    }

    return () => {
      if (audioRef.current) {
        audioRef.current.pause()
        audioRef.current = null
      }
    }
  }, [isLoaded, messages.length])

  // Snap to bottom when a new message is added
  useEffect(() => {
    const container = containerRef.current
    if (!container) return
    container.scrollTo({ top: container.scrollHeight, behavior: "smooth" })
    setAutoScroll(true)
    setShowScrollDown(false)
  }, [messages.length])

  // Follow streaming output smoothly unless the user scrolled up to read earlier messages
  const lastContentLen = messages[messages.length - 1]?.content?.length || 0
  useEffect(() => {
    if (!isStreaming || !autoScroll || !containerRef.current) return
    const container = containerRef.current
    const rafId = requestAnimationFrame(() => {
      container.scrollTop = container.scrollHeight
    })
    return () => cancelAnimationFrame(rafId)
  }, [isStreaming, autoScroll, lastContentLen])

  const handleScroll = () => {
    if (!containerRef.current) return
    const { scrollTop, scrollHeight, clientHeight } = containerRef.current
    const distanceFromBottom = scrollHeight - scrollTop - clientHeight
    const isNearBottom = distanceFromBottom < 120
    setAutoScroll(isNearBottom)
    setShowScrollDown(distanceFromBottom > 240 && messages.length > 0)
  }

  const scrollToBottom = () => {
    if (!containerRef.current) return
    setAutoScroll(true)
    setShowScrollDown(false)
    containerRef.current.scrollTo({
      top: containerRef.current.scrollHeight,
      behavior: "smooth",
    })
  }

  const lastMessage = messages[messages.length - 1]
  const showTypingIndicator =
    isStreaming &&
    (messages.length === 0 ||
      lastMessage?.role === "user" ||
      (lastMessage?.role === "assistant" && lastMessage?.content === ""))

  if (!isLoaded) {
    return (
      <div className="flex-1 min-h-0 flex items-center justify-center">
        <AnimatedOrb size={56} />
      </div>
    )
  }

  return (
    <div className="relative flex-1 min-h-0 w-full flex flex-col">
      <div
        ref={containerRef}
        onScroll={handleScroll}
        className="flex-1 min-h-0 w-full overflow-y-auto chat-scroll-viewport px-3 sm:px-6 py-4"
        role="log"
        aria-label="Chat messages"
        aria-live="polite"
      >
        <div className="max-w-3xl mx-auto w-full min-w-0 space-y-4">
          {/* Empty state */}
          {messages.length === 0 && !error && !isStreaming && (
            <div
              className="flex flex-col items-center justify-center min-h-[65dvh] text-center text-stone-700 px-2 py-4 sm:py-8"
              dir="rtl"
            >
              <div className={`mb-3.5 relative ${hasAnimated ? "orb-intro" : ""}`}>
                <img
                  src="/assets/noa-profile.png"
                  alt="נועה — מדריכת הדלפק החכמה | ח. סבן"
                  className="w-20 h-20 sm:w-24 sm:h-24 rounded-full object-cover object-top border-2 border-emerald-600 shadow-md"
                  referrerPolicy="no-referrer"
                />
              </div>
              <h1
                className={`text-xl sm:text-2xl font-bold text-stone-900 tracking-tight ${hasAnimated ? "text-blur-intro" : ""}`}
              >
                נועה — מדריכת הדלפק החכמה
              </h1>

              <p className="text-sm text-stone-600 mt-1.5 max-w-md leading-relaxed">
                מעלים סיטואציה אמיתית מהדלפק, לומדים איך לאבחן את הצורך ומקבלים את הכלים לתת ללקוח מענה מקצועי.
              </p>

              {/* 6 Counter Coaching Starter Scenarios */}
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2 mt-5 w-full max-w-2xl">
                {[
                  { icon: Package, text: "לקוח מבקש מוצר." },
                  { icon: AlertTriangle, text: "לקוח מתאר בעיה." },
                  { icon: Layers, text: "התאמת מערכת לעבודה." },
                  { icon: Scale, text: "השוואה בין מוצרים." },
                  { icon: Tag, text: "התמודדות עם התנגדות למחיר." },
                  { icon: GraduationCap, text: "הדרכה על מוצר חדש." },
                ].map((item, idx) => {
                  const Icon = item.icon
                  return (
                    <button
                      key={idx}
                      type="button"
                      onClick={() => onSendMessage?.(item.text)}
                      className="flex items-center justify-start gap-2.5 min-h-[46px] px-3.5 py-2.5 rounded-xl bg-white/95 hover:bg-emerald-50 hover:text-emerald-900 hover:border-emerald-300 border border-stone-200/90 text-stone-800 text-[13px] font-semibold shadow-2xs transition-all cursor-pointer active:scale-[0.98] text-right"
                    >
                      <Icon className="w-4 h-4 text-emerald-700 shrink-0" />
                      <span>{item.text}</span>
                    </button>
                  )
                })}
              </div>

              {/* Quiet secondary logistics dispatch shortcuts */}
              <div className="flex flex-wrap items-center justify-center gap-2 mt-5 pt-4 border-t border-stone-200/70 w-full max-w-md">
                <span className="text-xs text-stone-500 font-medium">חמ״ל לוגיסטיקה:</span>
                <button
                  type="button"
                  onClick={() => onSendMessage?.("סידור עבודה יומי לנהגים ולמשאיות")}
                  className="inline-flex items-center gap-1.5 min-h-[38px] px-3 py-1.5 rounded-xl bg-white hover:bg-stone-100 border border-stone-200 text-xs font-medium text-stone-700 transition-colors cursor-pointer"
                >
                  <Truck className="w-3.5 h-3.5 text-stone-600" />
                  <span>סידור עבודה יומי</span>
                </button>
                <button
                  type="button"
                  onClick={() => onSendMessage?.("בדיקת סטטוס מלאי חומרי בניין והזמנות רכש")}
                  className="inline-flex items-center gap-1.5 min-h-[38px] px-3 py-1.5 rounded-xl bg-white hover:bg-stone-100 border border-stone-200 text-xs font-medium text-stone-700 transition-colors cursor-pointer"
                >
                  <ClipboardList className="w-3.5 h-3.5 text-stone-600" />
                  <span>מלאי ומק״טים</span>
                </button>
              </div>
            </div>
          )}

          {/* Messages */}
          {(() => {
            const visibleMessages = messages.filter((message) => {
              if (isStreaming && message.role === "assistant" && message === lastMessage && message.content === "") {
                return false
              }
              return true
            })

            return visibleMessages.map((message, index) => {
              const prevMessage = index > 0 ? visibleMessages[index - 1] : null
              const showDateDivider = !prevMessage || getDayKey(message.createdAt) !== getDayKey(prevMessage.createdAt)
              const dayLabel = getDayLabel(message.createdAt)

              return (
                <div key={message.id} className="space-y-3 min-w-0">
                  {showDateDivider && dayLabel && (
                    <div className="flex items-center justify-center my-2 select-none" dir="rtl">
                      <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-lg bg-stone-200/65 text-stone-600 text-[11px] font-medium border border-stone-300/50">
                        <Calendar className="w-3 h-3 text-stone-500" />
                        <span>{dayLabel}</span>
                      </div>
                    </div>
                  )}
                  <div
                    className={cn(
                      "w-full flex min-w-0",
                      message.isIncomingWhatsApp
                        ? "justify-start"
                        : message.role === "user"
                        ? "justify-end"
                        : "justify-start"
                    )}
                    dir="ltr"
                  >
                    <div dir="rtl" className="w-full max-w-[94%] sm:max-w-[85%] min-w-0">
                      <MessageBubble
                        message={message}
                        isStreaming={isStreaming && message.role === "assistant" && message === lastMessage}
                        onActionClick={onSendMessage}
                        isSpeaking={speakingMessageId === message.id}
                        isLoadingSpeech={isLoadingSpeech && speakingMessageId === message.id}
                        onToggleSpeech={onToggleSpeech}
                        onReplyWhatsApp={onReplyWhatsApp}
                      />
                    </div>
                  </div>
                </div>
              )
            })
          })()}

          {showTypingIndicator && <TypingIndicator />}

          {/* Error state */}
          {error && (
            <div
              className="flex items-center gap-3 p-3.5 sm:p-4 bg-red-50 border border-red-200 rounded-2xl"
              role="alert"
            >
              <AlertCircle className="w-5 h-5 text-red-500 shrink-0" aria-hidden="true" />
              <div className="flex-1 min-w-0">
                <p className="text-sm font-semibold text-red-800">אירעה שגיאה בשליחת ההודעה</p>
                <p className="text-xs text-red-600 mt-0.5 break-words">{error}</p>
              </div>
              <Button
                variant="ghost"
                size="sm"
                onClick={onRetry}
                className="min-h-[40px] px-3 text-red-700 hover:text-red-800 hover:bg-red-100 transition-colors cursor-pointer shrink-0"
                aria-label="נסה שוב"
              >
                <RefreshCw className="w-4 h-4 ml-1" aria-hidden="true" />
                <span>נסה שוב</span>
              </Button>
            </div>
          )}

          {/* Scroll anchor */}
          <div ref={bottomRef} aria-hidden="true" className="h-3" />
        </div>
      </div>

      {/* Floating Scroll-to-Bottom Action */}
      {showScrollDown && (
        <button
          type="button"
          onClick={scrollToBottom}
          className="absolute bottom-4 left-4 sm:left-6 z-20 min-h-[44px] min-w-[44px] px-3 rounded-full bg-white/95 hover:bg-stone-100 text-stone-800 border border-stone-200 shadow-lg flex items-center justify-center gap-1.5 text-xs font-semibold transition-all cursor-pointer active:scale-95"
          aria-label="גלול להודעה האחרונה"
        >
          <ArrowDown className="w-4 h-4 text-emerald-700" />
          <span className="hidden sm:inline">להודעה האחרונה</span>
        </button>
      )}
    </div>
  )
}
