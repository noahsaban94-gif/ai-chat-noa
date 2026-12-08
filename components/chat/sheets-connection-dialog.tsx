"use client"

import React, { useState } from "react"
import { Copy, Check, ExternalLink, Sheet, RefreshCw, ShieldAlert, Loader2 } from "lucide-react"
import { toast } from "sonner"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"

interface SheetsConnectionDialogProps {
  isOpen: boolean
  onClose: () => void
  unauthorizedDomainInfo: {
    hostname: string
    projectId: string
    consoleUrl: string
  } | null
  onRetryOAuth: () => Promise<void>
  onSyncPublicSheet: (sheetUrlOrId: string) => Promise<boolean>
  isSyncing: boolean
}

export function SheetsConnectionDialog({
  isOpen,
  onClose,
  unauthorizedDomainInfo,
  onRetryOAuth,
  onSyncPublicSheet,
  isSyncing,
}: SheetsConnectionDialogProps) {
  const [copiedDomain, setCopiedDomain] = useState<string | null>(null)
  const [sheetUrlInput, setSheetUrlInput] = useState("")
  const [localError, setLocalError] = useState<string | null>(null)

  const currentHostname =
    unauthorizedDomainInfo?.hostname ||
    (typeof window !== "undefined" ? window.location.hostname : "")
  const projectId = unauthorizedDomainInfo?.projectId || "gen-lang-client-0128713331"
  const consoleUrl =
    unauthorizedDomainInfo?.consoleUrl ||
    `https://console.firebase.google.com/project/${projectId}/authentication/settings`

  const sharedPreviewDomain = currentHostname.startsWith("ais-dev-")
    ? currentHostname.replace(/^ais-dev-/, "ais-pre-")
    : null

  const handleCopy = async (value: string) => {
    try {
      await navigator.clipboard.writeText(value)
      setCopiedDomain(value)
      toast.success("הדומיין הועתק ללוח")
      setTimeout(() => setCopiedDomain(null), 2000)
    } catch {
      toast.error("לא ניתן להעתיק אוטומטית — סמן והעתק ידנית")
    }
  }

  const handlePublicSyncSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setLocalError(null)
    const trimmed = sheetUrlInput.trim()
    if (!trimmed) return
    const ok = await onSyncPublicSheet(trimmed)
    if (ok) {
      setSheetUrlInput("")
      onClose()
    } else {
      setLocalError('לא ניתן היה לקרוא את הטאב "מילון_לוגיסט". בדוק שהקישור תקין ושהגיליון משותף לצפייה ("כל מי שקיבל את הקישור").')
    }
  }

  return (
    <Dialog open={isOpen} onOpenChange={(open) => !open && onClose()}>
      <DialogContent
        className="max-w-xl max-h-[88vh] overflow-y-auto bg-white border border-stone-200 text-right p-5 sm:p-6"
        dir="rtl"
      >
        <DialogHeader className="text-right pb-3 border-b border-stone-200">
          <div className="flex items-center gap-2">
            <ShieldAlert className="w-5 h-5 text-amber-600 shrink-0" />
            <DialogTitle className="text-base sm:text-lg font-bold text-stone-900">
              חיבור Google Sheets · אישור דומיין Firebase Auth
            </DialogTitle>
          </div>
          <DialogDescription className="text-xs text-stone-600 text-right mt-1 leading-relaxed">
            שגיאת <span className="font-mono font-semibold">auth/unauthorized-domain</span> מתרחשת כאשר דומיין התצוגה המקדימה הנוכחי טרם נוסף לרשימת הדומיינים המורשים בפרויקט Firebase (<span className="font-mono">{projectId}</span>).
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-4 mt-3 text-xs">
          {/* Option 1: Allowlist domain in Firebase Console */}
          <div className="p-3.5 rounded-lg border border-stone-200 bg-stone-50 space-y-2.5">
            <p className="font-bold text-stone-900">
              אפשרות א׳ (מומלצת לחשבון Google פרטי): הוספת הדומיין ב-Firebase Console
            </p>
            <ol className="list-decimal list-inside space-y-1 text-stone-700 leading-relaxed pr-1">
              <li>העתק את הדומיין הנוכחי (ואת דומיין השיתוף אם נדרש):</li>
            </ol>

            {currentHostname && (
              <div className="flex items-center justify-between gap-2 bg-white border border-stone-200 rounded-md px-2.5 py-2">
                <code className="font-mono text-[11px] text-stone-800 break-all" dir="ltr">
                  {currentHostname}
                </code>
                <button
                  type="button"
                  onClick={() => handleCopy(currentHostname)}
                  className="shrink-0 inline-flex items-center gap-1 px-2 py-1 rounded bg-stone-100 hover:bg-stone-200 text-stone-700 font-medium cursor-pointer"
                >
                  {copiedDomain === currentHostname ? (
                    <Check className="w-3.5 h-3.5 text-emerald-600" />
                  ) : (
                    <Copy className="w-3.5 h-3.5" />
                  )}
                  <span>העתק</span>
                </button>
              </div>
            )}

            {sharedPreviewDomain && (
              <div className="flex items-center justify-between gap-2 bg-white border border-stone-200 rounded-md px-2.5 py-2">
                <code className="font-mono text-[11px] text-stone-700 break-all" dir="ltr">
                  {sharedPreviewDomain}
                </code>
                <button
                  type="button"
                  onClick={() => handleCopy(sharedPreviewDomain)}
                  className="shrink-0 inline-flex items-center gap-1 px-2 py-1 rounded bg-stone-100 hover:bg-stone-200 text-stone-700 font-medium cursor-pointer"
                >
                  {copiedDomain === sharedPreviewDomain ? (
                    <Check className="w-3.5 h-3.5 text-emerald-600" />
                  ) : (
                    <Copy className="w-3.5 h-3.5" />
                  )}
                  <span>העתק</span>
                </button>
              </div>
            )}

            <ol start={2} className="list-decimal list-inside space-y-1 text-stone-700 leading-relaxed pr-1">
              <li>
                פתח את הגדרות האימות ב-Firebase Console והוסף תחת{" "}
                <strong>Authentication → Settings → Authorized domains</strong>.
              </li>
            </ol>

            <div className="flex flex-wrap items-center gap-2 pt-1">
              <a
                href={consoleUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="h-8 px-3 rounded-lg bg-stone-900 hover:bg-stone-800 text-white font-semibold inline-flex items-center gap-1.5 transition-colors"
              >
                <ExternalLink className="w-3.5 h-3.5" />
                <span>פתח Authorized Domains ב-Firebase</span>
              </a>
              <button
                type="button"
                onClick={onRetryOAuth}
                disabled={isSyncing}
                className="h-8 px-3 rounded-lg border border-stone-300 bg-white hover:bg-stone-100 text-stone-800 font-semibold inline-flex items-center gap-1.5 transition-colors cursor-pointer"
              >
                {isSyncing ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <RefreshCw className="w-3.5 h-3.5" />
                )}
                <span>נסה התחברות Google מחדש</span>
              </button>
            </div>
          </div>

          {/* Option 2: Direct Link Sync without Firebase Popup */}
          <form
            onSubmit={handlePublicSyncSubmit}
            className="p-3.5 rounded-lg border border-teal-200 bg-teal-50/40 space-y-2.5"
          >
            <div className="flex items-center gap-1.5 font-bold text-stone-900">
              <Sheet className="w-4 h-4 text-teal-700 shrink-0" />
              <span>אפשרות ב׳ (מיידית ללא חסימת דומיין): סנכרון ישיר מקישור Google Sheet</span>
            </div>
            <p className="text-stone-600 leading-relaxed">
              אם הגיליון משותף לצפייה (&quot;כל מי שיש לו את הקישור&quot;) ומכיל את הטאב{" "}
              <strong className="font-mono">מילון_לוגיסט</strong>, הדבק כאן את כתובת הגיליון או ה-ID שלו:
            </p>
            <div className="flex items-center gap-2">
              <input
                type="text"
                value={sheetUrlInput}
                onChange={(e) => setSheetUrlInput(e.target.value)}
                placeholder="https://docs.google.com/spreadsheets/d/..."
                className="flex-1 h-9 px-3 rounded-lg border border-stone-300 bg-white text-xs font-mono text-stone-900 focus:outline-none focus:ring-2 focus:ring-teal-600/20 focus:border-teal-600"
                dir="ltr"
              />
              <button
                type="submit"
                disabled={!sheetUrlInput.trim() || isSyncing}
                className="h-9 px-3.5 rounded-lg bg-teal-700 hover:bg-teal-800 disabled:opacity-40 text-white font-semibold shrink-0 cursor-pointer transition-colors"
              >
                {isSyncing ? "מסנכרן..." : "סנכרן עכשיו"}
              </button>
            </div>
            {localError && (
              <p className="text-[11px] text-red-700 font-medium">{localError}</p>
            )}
          </form>
        </div>
      </DialogContent>
    </Dialog>
  )
}
