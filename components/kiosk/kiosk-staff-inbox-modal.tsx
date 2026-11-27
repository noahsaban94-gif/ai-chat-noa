"use client"

import React, { useState, useEffect } from "react"
import { Headset, Send, X } from "lucide-react"
import { toast } from "sonner"
import { cn } from "@/lib/utils"
import {
  listenToActiveKioskSessions,
  listenToKioskSessionMessages,
  sendKioskLiveMessage,
  type KioskChatMessage,
  type KioskLiveSessionSummary,
} from "@/lib/kiosk-live-chat"

interface KioskStaffInboxModalProps {
  isOpen: boolean
  onClose: () => void
  staffName: string
  sessions: KioskLiveSessionSummary[]
}

export function KioskStaffInboxModal({
  isOpen,
  onClose,
  staffName,
  sessions,
}: KioskStaffInboxModalProps) {
  const [selectedSessionId, setSelectedSessionId] = useState<string>("")
  const [messages, setMessages] = useState<KioskChatMessage[]>([])
  const [replyText, setReplyText] = useState("")
  const [isSending, setIsSending] = useState(false)

  useEffect(() => {
    if (isOpen && sessions.length > 0 && !selectedSessionId) {
      setSelectedSessionId(sessions[0].sessionId)
    }
  }, [isOpen, sessions, selectedSessionId])

  useEffect(() => {
    if (!isOpen || !selectedSessionId) return
    const unsub = listenToKioskSessionMessages(selectedSessionId, (msgs) => {
      setMessages(msgs)
    })
    return () => unsub()
  }, [isOpen, selectedSessionId])

  if (!isOpen) return null

  const activeSession = sessions.find((s) => s.sessionId === selectedSessionId) || null

  const handleSendReply = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!activeSession || !replyText.trim() || isSending) return

    setIsSending(true)
    const text = replyText.trim()
    setReplyText("")
    try {
      await sendKioskLiveMessage({
        sessionId: activeSession.sessionId,
        ticketCode: activeSession.ticketCode,
        senderRole: "specialist",
        senderName: `${staffName} · יועץ דלפק ח. סבן`,
        text,
        customerName: activeSession.customerName,
      })
    } catch {
      toast.error("שגיאה בשליחת מענה לקיוסק")
      setReplyText(text)
    } finally {
      setIsSending(false)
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
      <div className="w-full max-w-4xl h-[min(640px,90dvh)] bg-white border border-stone-200 rounded-2xl shadow-2xl flex flex-col overflow-hidden">
        <div className="px-5 py-4 border-b border-stone-200 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <Headset className="w-5 h-5 text-emerald-700" />
            <div>
              <h2 className="text-base font-bold text-stone-900">
                מענה בזמן אמת ללקוחות עמדת הקיוסק
              </h2>
              <p className="text-xs text-stone-500">
                {sessions.length} פניות פעילות בעמדות הסניף
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="min-h-[40px] min-w-[40px] rounded-xl bg-stone-100 hover:bg-stone-200 text-stone-700 flex items-center justify-center cursor-pointer"
            aria-label="סגור חלון פניות קיוסק"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="flex-1 min-h-0 grid grid-cols-1 md:grid-cols-12">
          {/* Sessions Sidebar */}
          <div className="md:col-span-4 border-b md:border-b-0 md:border-l border-stone-200 overflow-y-auto bg-stone-50 p-2.5 space-y-1.5">
            {sessions.length === 0 ? (
              <p className="text-xs text-stone-500 p-4 text-center">
                אין כרגע פניות פתוחות מעמדת הקיוסק.
              </p>
            ) : (
              sessions.map((s) => (
                <button
                  key={s.sessionId}
                  type="button"
                  onClick={() => setSelectedSessionId(s.sessionId)}
                  className={cn(
                    "w-full text-right p-3 rounded-xl border transition-colors cursor-pointer space-y-1",
                    selectedSessionId === s.sessionId
                      ? "bg-white border-emerald-600/50"
                      : "bg-transparent border-transparent hover:bg-white/80"
                  )}
                >
                  <div className="flex items-center justify-between gap-2 text-xs">
                    <span className="font-bold text-stone-900 truncate">{s.customerName}</span>
                    <span className="font-mono text-[11px] text-emerald-700 font-semibold tabular-nums">
                      {s.ticketCode}
                    </span>
                  </div>
                  {s.activeProductName && (
                    <p className="text-[11px] text-stone-500 truncate">
                      {s.activeProductName}
                    </p>
                  )}
                  <p className="text-xs text-stone-700 line-clamp-1">{s.lastMessageText}</p>
                </button>
              ))
            )}
          </div>

          {/* Active Conversation */}
          <div className="md:col-span-8 flex flex-col min-h-0">
            <div className="flex-1 overflow-y-auto p-4 space-y-3 bg-stone-50/30">
              {!activeSession ? (
                <div className="h-full flex items-center justify-center text-xs text-stone-500">
                  בחרו פניית קיוסק מהרשימה לצפייה ומענה
                </div>
              ) : (
                messages.map((m) => {
                  const isStaff = m.senderRole === "specialist"
                  return (
                    <div
                      key={m.id}
                      className={cn(
                        "max-w-[85%] rounded-2xl px-4 py-2.5 text-sm leading-relaxed",
                        isStaff
                          ? "mr-auto bg-emerald-700 text-white"
                          : "ml-auto bg-white border border-stone-200 text-stone-900"
                      )}
                    >
                      <div className="flex items-center justify-between gap-3 text-[11px] opacity-75 mb-1">
                        <span className="font-bold">{m.senderName}</span>
                        <span className="font-mono tabular-nums">
                          {m.createdAt.toLocaleTimeString("he-IL", {
                            hour: "2-digit",
                            minute: "2-digit",
                          })}
                        </span>
                      </div>
                      <p className="whitespace-pre-wrap">{m.text}</p>
                    </div>
                  )
                })
              )}
            </div>

            {activeSession && (
              <form
                onSubmit={handleSendReply}
                className="p-3.5 border-t border-stone-200 bg-white flex items-center gap-2"
              >
                <input
                  type="text"
                  value={replyText}
                  onChange={(e) => setReplyText(e.target.value)}
                  placeholder={`השב ל-${activeSession.customerName} (${activeSession.ticketCode})...`}
                  className="flex-1 min-h-[42px] px-3.5 rounded-xl border border-stone-200 text-sm text-stone-900 focus:outline-none focus:ring-2 focus:ring-emerald-600/30"
                />
                <button
                  type="submit"
                  disabled={!replyText.trim() || isSending}
                  className="min-h-[42px] px-4 rounded-xl bg-emerald-700 hover:bg-emerald-800 disabled:opacity-50 text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <Send className="w-3.5 h-3.5" />
                  <span>שלח לקיוסק</span>
                </button>
              </form>
            )}
          </div>
        </div>
      </div>
    </div>
  )
}

export { listenToActiveKioskSessions }
