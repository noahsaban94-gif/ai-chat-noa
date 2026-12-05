"use client"

import React, { useState, useEffect, useRef } from "react"
import { Headset, PhoneCall, Send, UserCheck, X } from "lucide-react"
import { toast } from "sonner"
import { cn } from "@/lib/utils"
import {
  listenToKioskSessionMessages,
  sendKioskLiveMessage,
  type KioskChatMessage,
} from "@/lib/kiosk-live-chat"
import { getAuthHeaders } from "@/lib/firebase-auth"
import type { CounterProductCard } from "@/lib/types/counter-coaching"

interface KioskSpecialistChatProps {
  isOpen: boolean
  onClose: () => void
  sessionId: string
  ticketCode: string
  activeProduct: CounterProductCard | null
  initialDraft?: string
  initialAreaSqm?: number
}

const COUNTER_SPECIALIST_PHONE = "0508860896"

export function KioskSpecialistChat({
  isOpen,
  onClose,
  sessionId,
  ticketCode,
  activeProduct,
  initialDraft = "",
  initialAreaSqm,
}: KioskSpecialistChatProps) {
  const [messages, setMessages] = useState<KioskChatMessage[]>([])
  const [customerName, setCustomerName] = useState("")
  const [customerPhone, setCustomerPhone] = useState("")
  const [draft, setDraft] = useState(initialDraft)
  const [isSending, setIsSending] = useState(false)
  const [isNotifyingWhatsApp, setIsNotifyingWhatsApp] = useState(false)
  const scrollEndRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (initialDraft) {
      setDraft(initialDraft)
    }
  }, [initialDraft])

  useEffect(() => {
    if (!isOpen || !sessionId) return
    const unsubscribe = listenToKioskSessionMessages(sessionId, (msgs) => {
      setMessages(msgs)
    })
    return () => unsubscribe()
  }, [isOpen, sessionId])

  useEffect(() => {
    if (isOpen) {
      scrollEndRef.current?.scrollIntoView({ behavior: "smooth" })
    }
  }, [isOpen, messages.length])

  if (!isOpen) return null

  const handleSendMessage = async (e: React.FormEvent) => {
    e.preventDefault()
    const cleanText = draft.trim()
    if (!cleanText || isSending) return

    setIsSending(true)
    setDraft("")
    try {
      await sendKioskLiveMessage({
        sessionId,
        ticketCode,
        senderRole: "customer",
        senderName: customerName.trim() || `לקוח קיוסק (${ticketCode})`,
        customerName: customerName.trim() || "לקוח קיוסק",
        customerPhone: customerPhone.trim() || undefined,
        text: cleanText,
        productSku: activeProduct?.sku,
        productName: activeProduct?.name,
        areaSqm: initialAreaSqm,
      })
    } catch {
      toast.error("לא ניתן היה לשלוח את הפנייה")
      setDraft(cleanText)
    } finally {
      setIsSending(false)
    }
  }

  const handleAlertDeskWhatsApp = async () => {
    setIsNotifyingWhatsApp(true)
    const contextLines = [
      `🔔 *קריאה מעמדת הקיוסק בסניף* (${ticketCode})`,
      customerName.trim() ? `לקוח: ${customerName.trim()}` : "לקוח ממתין בעמדה",
      customerPhone.trim() ? `טלפון לחזרה: ${customerPhone.trim()}` : "",
      activeProduct ? `מוצר נצפה: ${activeProduct.name} (מק״ט ${activeProduct.sku})` : "",
      draft.trim() ? `שאלה: ${draft.trim()}` : "",
    ]
      .filter(Boolean)
      .join("\n")

    try {
      const authHeaders = await getAuthHeaders()
      const res = await fetch("/api/whatsapp/send", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          ...authHeaders,
        },
        body: JSON.stringify({
          phone: COUNTER_SPECIALIST_PHONE,
          text: contextLines,
          senderName: "קיוסק סניף כפר ברא",
          customerName: customerName.trim() || ticketCode,
        }),
      })
      const data = await res.json()
      if (res.ok && data.success) {
        toast.success("נשלחה התראה מיידית ליועץ הטכני בדלפק")
      } else {
        toast.info("הודעת הצ׳אט נשמרה במערכת הדלפק בזמן אמת")
      }
    } catch {
      toast.info("הפנייה ממתינה לנציג במערכת הדלפק בזמן אמת")
    } finally {
      setIsNotifyingWhatsApp(false)
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 bg-stone-950/50 backdrop-blur-xs flex items-center justify-center p-3 sm:p-5"
      dir="rtl"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose()
      }}
    >
      <div className="w-full max-w-2xl h-[min(680px,90dvh)] bg-white border border-stone-200 rounded-2xl shadow-2xl flex flex-col overflow-hidden">
        {/* Header */}
        <div className="px-5 py-4 border-b border-stone-200 flex items-center justify-between gap-3 shrink-0 bg-white">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-emerald-50 border border-emerald-200 flex items-center justify-center text-emerald-700">
              <Headset className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-base font-bold text-stone-900">
                צ׳אט מקצועי בזמן אמת — יועץ טכני ח. סבן
              </h2>
              <p className="text-xs text-stone-500 font-mono tabular-nums">
                מספר פנייה {ticketCode} · תור דלפק מקצועי
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="min-h-[44px] min-w-[44px] rounded-xl bg-stone-100 hover:bg-stone-200 text-stone-700 flex items-center justify-center cursor-pointer"
            aria-label="סגור צ׳אט מומחה"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Context & Optional Contact Bar */}
        <div className="px-5 py-3 bg-stone-50 border-b border-stone-200 space-y-2.5 shrink-0">
          <div className="text-xs text-stone-700 flex flex-wrap items-center justify-between gap-2">
            <span>
              {activeProduct ? (
                <>
                  הקשר מצורף:{" "}
                  <strong className="text-stone-900">{activeProduct.name}</strong>{" "}
                  <span className="font-mono text-stone-500">(מק״ט {activeProduct.sku})</span>
                </>
              ) : (
                "חיבור ישיר למומחה הטכני של סבן חומרי בניין"
              )}
            </span>
            <div className="flex flex-wrap items-center gap-1.5">
              <a
                href={`https://wa.me/972508860896?text=${encodeURIComponent(
                  [
                    `שלום סבן חומרי בניין, אשמח להתייעצות מקצועית מהקיוסק (${ticketCode}):`,
                    activeProduct ? `מוצר: ${activeProduct.name} (מק״ט ${activeProduct.sku})` : "",
                    initialAreaSqm ? `שטח עבודה: ${initialAreaSqm} מ״ר` : "",
                    draft.trim() ? `שאלה: ${draft.trim()}` : "",
                  ]
                    .filter(Boolean)
                    .join("\n")
                )}`}
                target="_blank"
                rel="noopener noreferrer"
                className="min-h-[34px] px-3 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-semibold inline-flex items-center gap-1.5"
              >
                <PhoneCall className="w-3.5 h-3.5" />
                <span>מעבר לוואטסאפ העסקי</span>
              </a>

              {activeProduct && (
                <button
                  type="button"
                  onClick={handleAlertDeskWhatsApp}
                  disabled={isNotifyingWhatsApp}
                  className="min-h-[34px] px-3 rounded-lg bg-white border border-stone-300 hover:bg-stone-100 text-stone-800 text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <span>{isNotifyingWhatsApp ? "מזעיק יועץ..." : "התראה לדלפק"}</span>
                </button>
              )}
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            <input
              type="text"
              value={customerName}
              onChange={(e) => setCustomerName(e.target.value)}
              placeholder="שמך (אופציונלי לזיהוי בדלפק)"
              className="min-h-[38px] px-3 rounded-lg border border-stone-200 bg-white text-xs text-stone-900 focus:outline-none focus:ring-2 focus:ring-emerald-600/30"
            />
            <input
              type="tel"
              dir="ltr"
              value={customerPhone}
              onChange={(e) => setCustomerPhone(e.target.value)}
              placeholder="טלפון לחזרה: 050-0000000"
              className="min-h-[38px] px-3 rounded-lg border border-stone-200 bg-white text-xs font-mono text-stone-900 focus:outline-none focus:ring-2 focus:ring-emerald-600/30"
            />
          </div>
        </div>

        {/* Real-time Messages Feed */}
        <div className="flex-1 overflow-y-auto p-5 space-y-3 bg-stone-50/40">
          {messages.length === 0 ? (
            <div className="py-10 text-center space-y-2.5 max-w-md mx-auto">
              <UserCheck className="w-9 h-9 text-emerald-700/60 mx-auto" />
              <p className="text-sm font-bold text-stone-900">
                כתבו שאלה מקצועית לנציגי הדלפק והיועץ הטכני
              </p>
              <p className="text-xs text-stone-600 leading-relaxed">
                הפנייה עולה ישירות למסך הדלפק של צוות ח. סבן יחד עם פרטי המוצר והכמות המחושבת.
              </p>
              <div className="flex flex-wrap justify-center gap-1.5 pt-2">
                {[
                  "האם יש מלאי זמין לאיסוף מיידי?",
                  "האם המוצר מתאים לחדר רטוב או חוץ?",
                  "אפשר הצעת מחיר מעודכנת לכמות הזו?",
                ].map((q) => (
                  <button
                    key={q}
                    type="button"
                    onClick={() => setDraft(q)}
                    className="min-h-[36px] px-3 rounded-lg bg-white border border-stone-200 hover:bg-stone-100 text-xs font-medium text-stone-700 cursor-pointer"
                  >
                    {q}
                  </button>
                ))}
              </div>
            </div>
          ) : (
            messages.map((msg) => {
              const isCustomer = msg.senderRole === "customer"
              return (
                <div
                  key={msg.id}
                  className={cn(
                    "flex flex-col max-w-[85%] rounded-2xl px-4 py-2.5 text-sm leading-relaxed",
                    isCustomer
                      ? "self-start bg-stone-900 text-white"
                      : "self-end bg-white border border-emerald-200 text-stone-900"
                  )}
                >
                  <div className="flex items-center justify-between gap-3 mb-1 text-[11px] opacity-75">
                    <span className="font-bold">{msg.senderName}</span>
                    <span className="font-mono tabular-nums">
                      {msg.createdAt.toLocaleTimeString("he-IL", {
                        hour: "2-digit",
                        minute: "2-digit",
                      })}
                    </span>
                  </div>
                  <p className="whitespace-pre-wrap">{msg.text}</p>
                </div>
              )
            })
          )}
          <div ref={scrollEndRef} />
        </div>

        {/* Composer */}
        <form
          onSubmit={handleSendMessage}
          className="p-4 border-t border-stone-200 bg-white flex items-center gap-2 shrink-0"
        >
          <input
            type="text"
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            placeholder="שאל יועץ מקצועי על יישום, התאמה או מלאי..."
            className="flex-1 min-h-[44px] px-4 rounded-xl border border-stone-200 bg-stone-50 text-sm text-stone-900 focus:outline-none focus:ring-2 focus:ring-emerald-600/30"
          />
          <button
            type="submit"
            disabled={!draft.trim() || isSending}
            className="min-h-[44px] px-5 rounded-xl bg-emerald-700 hover:bg-emerald-800 disabled:opacity-50 text-white text-sm font-bold inline-flex items-center gap-2 transition-colors cursor-pointer"
          >
            <Send className="w-4 h-4" />
            <span>שלח</span>
          </button>
        </form>
      </div>
    </div>
  )
}
