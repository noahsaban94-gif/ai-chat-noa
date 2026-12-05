"use client"

import React, { useState, useEffect, useMemo } from "react"
import QRCode from "qrcode"
import {
  Check,
  Copy,
  ExternalLink,
  MessageSquare,
  Minus,
  Plus,
  QrCode,
  Scale,
  Send,
  ShoppingBag,
  Trash2,
  X,
} from "lucide-react"
import { toast } from "sonner"
import { cn } from "@/lib/utils"
import {
  computeOrderTotalWeightKg,
  formatKioskWhatsAppSummary,
  type KioskOrderItem,
} from "@/lib/kiosk-calculator"
import { buildReadyCounterWhatsAppPayload } from "@/lib/dataService"
import { getAuthHeaders } from "@/lib/firebase-auth"

interface KioskOrderDrawerProps {
  isOpen: boolean
  onClose: () => void
  ticketCode: string
  items: KioskOrderItem[]
  onUpdateQuantity: (sku: string, nextQuantity: number) => void
  onRemoveItem: (sku: string) => void
  onClearOrder: () => void
}

export function KioskOrderDrawer({
  isOpen,
  onClose,
  ticketCode,
  items,
  onUpdateQuantity,
  onRemoveItem,
  onClearOrder,
}: KioskOrderDrawerProps) {
  const [customerName, setCustomerName] = useState("")
  const [customerPhone, setCustomerPhone] = useState("")
  const [includeTechSpecs, setIncludeTechSpecs] = useState(true)
  const [isSendingWhatsApp, setIsSendingWhatsApp] = useState(false)
  const [sendResult, setSendResult] = useState<{
    success: boolean
    message: string
    waMeUrl: string
  } | null>(null)
  const [qrDataUrl, setQrDataUrl] = useState<string>("")
  const [copied, setCopied] = useState(false)

  const totalWeightKg = useMemo(() => computeOrderTotalWeightKg(items), [items])

  const summaryText = useMemo(
    () =>
      formatKioskWhatsAppSummary({
        ticketCode,
        customerName,
        items,
        includeTechSpecs,
      }),
    [ticketCode, customerName, items, includeTechSpecs]
  )

  const waMeDirectUrl = useMemo(() => {
    const built = buildReadyCounterWhatsAppPayload({
      ticketCode,
      customerName,
      items,
      totalWeightKg,
      branchPhone: customerPhone,
    })
    return customerPhone.replace(/[^0-9]/g, "").length >= 9
      ? built.waUrl.replace(
          /text=[^&]+/,
          `text=${encodeURIComponent(summaryText)}`
        )
      : `https://wa.me/?text=${encodeURIComponent(summaryText)}`
  }, [ticketCode, customerName, items, totalWeightKg, customerPhone, summaryText])

  useEffect(() => {
    if (!isOpen || items.length === 0) {
      setQrDataUrl("")
      return
    }

    let cancelled = false
    QRCode.toDataURL(waMeDirectUrl, {
      width: 220,
      margin: 1,
      errorCorrectionLevel: "M",
      color: { dark: "#1c1917", light: "#ffffff" },
    })
      .then((url) => {
        if (!cancelled) setQrDataUrl(url)
      })
      .catch(() => {
        if (!cancelled) setQrDataUrl("")
      })

    return () => {
      cancelled = true
    }
  }, [isOpen, items.length, waMeDirectUrl])

  const estimatedTotal = useMemo(() => {
    let total = 0
    items.forEach((it) => {
      const p = it.netPriceBeforeVat ?? it.netPrice ?? it.listPrice ?? 0
      if (p > 0) total += p * it.quantity
    })
    return total
  }, [items])

  if (!isOpen) return null

  const handleCopySummary = async () => {
    try {
      await navigator.clipboard.writeText(summaryText)
      setCopied(true)
      toast.success("הצעת הכמויות והמק״טים הועתקה ללוח")
      setTimeout(() => setCopied(false), 2000)
    } catch {
      toast.error("לא ניתן להעתיק ללוח בדפדפן זה")
    }
  }

  const handleSendWhatsApp = async (e: React.FormEvent) => {
    e.preventDefault()
    if (items.length === 0) return

    const cleanDigits = customerPhone.replace(/[^0-9]/g, "")
    if (cleanDigits.length < 9) {
      window.open(waMeDirectUrl, "_blank", "noopener,noreferrer")
      return
    }

    setIsSendingWhatsApp(true)
    setSendResult(null)

    try {
      const authHeaders = await getAuthHeaders()
      const res = await fetch("/api/whatsapp/send", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          ...authHeaders,
        },
        body: JSON.stringify({
          phone: customerPhone.trim(),
          text: summaryText,
          senderName: "קיוסק סבן חומרי בניין",
          customerName: customerName.trim() || `לקוח קיוסק ${ticketCode}`,
        }),
      })
      const data = await res.json()
      const fallbackUrl = data.waMeFallbackUrl || waMeDirectUrl

      if (res.ok && data.success) {
        setSendResult({
          success: true,
          message: `הרשימה נשלחה בהצלחה לוואטסאפ של ${customerPhone}!`,
          waMeUrl: fallbackUrl,
        })
        toast.success("רשימת ההזמנה נשלחה לוואטסאפ בהצלחה")
      } else {
        setSendResult({
          success: false,
          message:
            "גשר הוואטסאפ הסניפי אינו מקוון כרגע — לחצו על 'שלח רשימה מוכנה לוואטסאפ שלי' או סרקו QR.",
          waMeUrl: fallbackUrl,
        })
      }
    } catch {
      setSendResult({
        success: false,
        message: "ניתן לסרוק את קוד ה-QR או ללחוץ לפתיחה ישירה בוואטסאפ.",
        waMeUrl: waMeDirectUrl,
      })
    } finally {
      setIsSendingWhatsApp(false)
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 bg-stone-950/50 backdrop-blur-xs flex justify-end"
      dir="rtl"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose()
      }}
    >
      <div className="w-full max-w-xl bg-white h-full border-r border-stone-200 flex flex-col shadow-2xl">
        {/* Drawer Header */}
        <div className="px-5 py-4 border-b border-stone-200 flex items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-2.5">
            <div className="w-10 h-10 rounded-xl bg-emerald-50 border border-emerald-200 flex items-center justify-center text-emerald-700">
              <ShoppingBag className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-base font-bold text-stone-900">
                הצעת כמויות לדלפק ושיתוף לוואטסאפ
              </h2>
              <p className="text-xs text-stone-500 font-mono tabular-nums">
                פנייה {ticketCode} · {items.length} שורות · {totalWeightKg.toLocaleString("he-IL")} ק״ג להובלה
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="min-h-[44px] min-w-[44px] rounded-xl bg-stone-100 hover:bg-stone-200 text-stone-700 flex items-center justify-center cursor-pointer"
            aria-label="סגור סיכום הזמנה"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Scrollable Content */}
        <div className="flex-1 overflow-y-auto p-5 space-y-5">
          {items.length === 0 ? (
            <div className="py-16 text-center space-y-2">
              <ShoppingBag className="w-10 h-10 text-stone-300 mx-auto" />
              <p className="text-sm font-semibold text-stone-800">
                הרשימה לדלפק ריקה כרגע
              </p>
              <p className="text-xs text-stone-500 max-w-xs mx-auto">
                בחרו מוצרים מהמילון של סבן או השתמשו במחשבון המ״ר כדי לבנות רשימה מוכנה עם מק״טים ומשקל להובלה.
              </p>
            </div>
          ) : (
            <>
              {/* Itemized Counter List */}
              <div className="space-y-2.5">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold text-stone-700">
                    פריטים ברשימה לדלפק המכירה
                  </span>
                  <button
                    type="button"
                    onClick={onClearOrder}
                    className="text-xs font-semibold text-red-600 hover:text-red-700 cursor-pointer"
                  >
                    נקה רשימה
                  </button>
                </div>

                {items.map((item) => {
                  const unitPrice = item.netPriceBeforeVat ?? item.netPrice ?? item.listPrice ?? null
                  const rowWeightKg = Math.round(((item.weightKg ?? 10) * item.quantity) * 10) / 10
                  return (
                    <div
                      key={item.sku}
                      className="rounded-xl border border-stone-200 bg-stone-50/70 p-3.5 flex items-start justify-between gap-3"
                    >
                      <div className="min-w-0 space-y-1">
                        <p className="text-sm font-bold text-stone-900 leading-snug">
                          {item.name}
                        </p>
                        <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-stone-500 font-mono tabular-nums">
                          <span>מק״ט {item.sku}</span>
                          <span>·</span>
                          <span>{item.unit || "אריזה"}</span>
                          <span>·</span>
                          <span className="text-stone-700 font-semibold">
                            ~{rowWeightKg.toLocaleString("he-IL")} ק״ג
                          </span>
                          {unitPrice != null && unitPrice > 0 && (
                            <>
                              <span>·</span>
                              <span className="text-stone-900 font-bold">
                                ₪{(unitPrice * item.quantity).toLocaleString("he-IL")}
                              </span>
                            </>
                          )}
                        </div>
                        {item.note && (
                          <p className="text-[11px] text-emerald-800">
                            {item.calculatedForSqm ? `שטח ${item.calculatedForSqm} מ״ר · ` : ""}
                            {item.note}
                          </p>
                        )}
                      </div>

                      <div className="flex items-center gap-1.5 shrink-0">
                        <button
                          type="button"
                          onClick={() => onUpdateQuantity(item.sku, item.quantity - 1)}
                          className="min-h-[38px] min-w-[38px] rounded-lg border border-stone-200 bg-white hover:bg-stone-100 flex items-center justify-center text-stone-700 cursor-pointer"
                          aria-label="הפחת כמות"
                        >
                          <Minus className="w-3.5 h-3.5" />
                        </button>
                        <span className="w-8 text-center font-mono tabular-nums text-sm font-bold text-stone-900">
                          {item.quantity}
                        </span>
                        <button
                          type="button"
                          onClick={() => onUpdateQuantity(item.sku, item.quantity + 1)}
                          className="min-h-[38px] min-w-[38px] rounded-lg border border-stone-200 bg-white hover:bg-stone-100 flex items-center justify-center text-stone-700 cursor-pointer"
                          aria-label="הוסף כמות"
                        >
                          <Plus className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => onRemoveItem(item.sku)}
                          className="min-h-[38px] min-w-[38px] rounded-lg border border-stone-200 bg-white hover:bg-red-50 text-stone-400 hover:text-red-600 flex items-center justify-center cursor-pointer"
                          aria-label="הסר פריט"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  )
                })}

                {/* Total Shipping Weight + Estimated Subtotal */}
                <div className="rounded-xl bg-stone-900 text-white px-4 py-3 space-y-1.5 tabular-nums">
                  <div className="flex items-center justify-between text-sm font-bold">
                    <span className="inline-flex items-center gap-1.5">
                      <Scale className="w-4 h-4 text-emerald-400" />
                      <span>משקל כולל להובלה / פריקה</span>
                    </span>
                    <span className="font-mono text-base">
                      {totalWeightKg.toLocaleString("he-IL")} ק״ג
                    </span>
                  </div>
                  {estimatedTotal > 0 && (
                    <div className="flex items-center justify-between text-xs text-stone-300 border-t border-stone-700 pt-1.5">
                      <span>סיכום ביניים משוער (לפני מע״מ)</span>
                      <span className="font-mono text-sm text-white font-bold">
                        ₪{estimatedTotal.toLocaleString("he-IL")}
                      </span>
                    </div>
                  )}
                </div>
              </div>

              {/* WhatsApp Quick Share Card */}
              <form
                onSubmit={handleSendWhatsApp}
                className="rounded-2xl border border-stone-200 bg-white p-4 space-y-3.5"
              >
                <div className="flex items-center gap-2">
                  <MessageSquare className="w-4 h-4 text-emerald-700" />
                  <h3 className="text-sm font-bold text-stone-900">
                    שלח רשימה מוכנה לוואטסאפ שלי
                  </h3>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <div>
                    <label className="text-xs font-semibold text-stone-600 block mb-1">
                      שם הלקוח (אופציונלי)
                    </label>
                    <input
                      type="text"
                      value={customerName}
                      onChange={(e) => setCustomerName(e.target.value)}
                      placeholder="לדוגמה: ישראל ישראלי"
                      className="w-full min-h-[42px] px-3 rounded-xl border border-stone-200 text-sm text-stone-900 focus:outline-none focus:ring-2 focus:ring-emerald-600/30"
                    />
                  </div>
                  <div>
                    <label className="text-xs font-semibold text-stone-600 block mb-1">
                      טלפון לשליחה אוטומטית (אופציונלי)
                    </label>
                    <input
                      type="tel"
                      dir="ltr"
                      value={customerPhone}
                      onChange={(e) => setCustomerPhone(e.target.value)}
                      placeholder="050-0000000"
                      className="w-full min-h-[42px] px-3 rounded-xl border border-stone-200 text-sm font-mono text-stone-900 focus:outline-none focus:ring-2 focus:ring-emerald-600/30"
                    />
                  </div>
                </div>

                <label className="flex items-center gap-2 text-xs text-stone-700 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={includeTechSpecs}
                    onChange={(e) => setIncludeTechSpecs(e.target.checked)}
                    className="w-4 h-4 accent-emerald-700 cursor-pointer"
                  />
                  <span>צרף קישורים למפרטים טכניים מאושרים בהודעה</span>
                </label>

                <div className="flex flex-wrap gap-2">
                  <a
                    href={waMeDirectUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="flex-1 min-h-[46px] px-4 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white text-sm font-bold inline-flex items-center justify-center gap-2 transition-colors"
                  >
                    <MessageSquare className="w-4 h-4" />
                    <span>שלח רשימה מוכנה לוואטסאפ שלי</span>
                    <ExternalLink className="w-3.5 h-3.5" />
                  </a>

                  {customerPhone.replace(/[^0-9]/g, "").length >= 9 && (
                    <button
                      type="submit"
                      disabled={isSendingWhatsApp}
                      className="min-h-[46px] px-4 rounded-xl border border-emerald-700 bg-emerald-50 hover:bg-emerald-100 text-emerald-900 text-xs font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer"
                    >
                      <Send className="w-3.5 h-3.5" />
                      <span>{isSendingWhatsApp ? "שולח..." : "שגר לטלפון"}</span>
                    </button>
                  )}

                  <button
                    type="button"
                    onClick={handleCopySummary}
                    className="min-h-[46px] px-3.5 rounded-xl border border-stone-300 bg-white hover:bg-stone-100 text-stone-700 text-xs font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer"
                  >
                    {copied ? <Check className="w-4 h-4 text-emerald-700" /> : <Copy className="w-4 h-4" />}
                    <span>{copied ? "הועתק" : "העתק"}</span>
                  </button>
                </div>

                {sendResult && (
                  <div
                    className={cn(
                      "rounded-xl p-3 text-xs flex flex-col gap-2 border",
                      sendResult.success
                        ? "bg-emerald-50 border-emerald-200 text-emerald-900"
                        : "bg-amber-50 border-amber-200 text-amber-900"
                    )}
                  >
                    <span>{sendResult.message}</span>
                  </div>
                )}
              </form>

              {/* Scannable QR Code + Formatted Message Preview */}
              <div className="rounded-2xl border border-stone-200 bg-stone-50 p-4 grid grid-cols-1 sm:grid-cols-12 gap-4 items-center">
                <div className="sm:col-span-5 flex flex-col items-center text-center gap-2">
                  <div className="bg-white p-2.5 rounded-xl border border-stone-200">
                    {qrDataUrl ? (
                      <img
                        src={qrDataUrl}
                        alt="קוד QR לשיתוף הצעת כמויות לוואטסאפ"
                        className="w-36 h-36 object-contain"
                      />
                    ) : (
                      <div className="w-36 h-36 flex items-center justify-center text-stone-400">
                        <QrCode className="w-10 h-10" />
                      </div>
                    )}
                  </div>
                  <span className="text-[11px] font-semibold text-stone-700">
                    סרקו עם המצלמה וקחו לדלפק
                  </span>
                </div>

                <div className="sm:col-span-7 space-y-1.5">
                  <span className="text-xs font-bold text-stone-700 block">
                    תצוגה מקדימה של הצעת הכמויות:
                  </span>
                  <pre className="text-[11px] font-sans text-stone-700 bg-white border border-stone-200 rounded-xl p-3 whitespace-pre-wrap leading-relaxed max-h-48 overflow-y-auto">
                    {summaryText}
                  </pre>
                </div>
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  )
}
