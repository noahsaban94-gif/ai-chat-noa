"use client"

import React, { useMemo } from "react"
import { CheckCircle2, XCircle, ShieldCheck } from "lucide-react"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import { runMandatoryAcceptanceTests } from "@/lib/product-acceptance-tests"
import { buildLockedProductAdvisorCard } from "@/lib/product-enrichment-engine"
import type { DictionaryProductRecord } from "@/lib/types/product-advisor"

interface AcceptanceTestsDialogProps {
  isOpen: boolean
  onClose: () => void
  liveRecords?: Record<string, DictionaryProductRecord>
}

export function AcceptanceTestsDialog({
  isOpen,
  onClose,
  liveRecords,
}: AcceptanceTestsDialogProps) {
  const results = useMemo(() => {
    if (!isOpen) return []
    return runMandatoryAcceptanceTests(liveRecords)
  }, [isOpen, liveRecords])

  const card9882500 = useMemo(() => {
    if (!isOpen) return null
    return buildLockedProductAdvisorCard({
      selectedSku: "9882500",
      liveRecords,
    })
  }, [isOpen, liveRecords])

  const passedCount = results.filter((r) => r.passed).length

  return (
    <Dialog open={isOpen} onOpenChange={(open) => !open && onClose()}>
      <DialogContent
        className="max-w-2xl max-h-[85vh] overflow-y-auto bg-white border border-stone-200 text-right p-5 sm:p-6"
        dir="rtl"
      >
        <DialogHeader className="text-right pb-3 border-b border-stone-200">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <ShieldCheck className="w-5 h-5 text-teal-700 shrink-0" />
              <DialogTitle className="text-base sm:text-lg font-bold text-stone-900">
                10 מבחני הקבלה המחייבים · נועה AI
              </DialogTitle>
            </div>
            <span className="text-xs font-mono tabular-nums font-bold text-emerald-700">
              {passedCount}/{results.length} עברו בהצלחה
            </span>
          </div>
          <DialogDescription className="text-xs text-stone-500 text-right mt-1">
            אימות נעילת זהות מק&quot;ט 9882500 (טיח ממ&quot;ד רב תכליתי 25 ק&quot;ג P), בידוד ממק&quot;ט 9882515 (סיקה לסטיק 560) ומניעת מידע מומצא.
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-2 mt-3">
          {results.map((item) => (
            <div
              key={item.testNumber}
              className="p-3 rounded-lg border border-stone-200 bg-stone-50/70 flex items-start gap-2.5 text-xs"
            >
              {item.passed ? (
                <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
              ) : (
                <XCircle className="w-4 h-4 text-red-600 shrink-0 mt-0.5" />
              )}
              <div className="space-y-0.5 flex-1">
                <p className="font-bold text-stone-900">
                  {item.testNumber}. {item.title}
                </p>
                <p className="text-stone-600">{item.details}</p>
              </div>
              <span
                className={`text-[11px] font-bold shrink-0 ${
                  item.passed ? "text-emerald-700" : "text-red-700"
                }`}
              >
                {item.passed ? "PASS" : "FAIL"}
              </span>
            </div>
          ))}
        </div>

        {/* Missing data transparency for 9882500 */}
        {card9882500 && card9882500.knowledgeScore.missingFields.length > 0 && (
          <div className="mt-4 p-3.5 rounded-lg border border-stone-200 bg-stone-50 text-xs space-y-1.5">
            <p className="font-bold text-stone-900">
              נתונים חסרים במק&quot;ט 9882500 ומדוע ({card9882500.knowledgeScore.scorePercent}% מאומת):
            </p>
            <p className="text-stone-600 leading-relaxed">
              בהיעדר דף מפרט יצרן מאומת במילון הלוגיסטי עבור מק&quot;ט 9882500, המערכת מונעת המצאה של יצרן, תקן, צריכה, זמני ייבוש או מוצרים נדרשים ומסמנת אותם כחסרי מקור:
            </p>
            <ul className="list-disc list-inside text-stone-700 space-y-0.5 pr-1">
              {card9882500.knowledgeScore.missingFields.map((mf, idx) => (
                <li key={idx}>
                  <span className="font-semibold">{mf.label}:</span> {mf.reason}
                </li>
              ))}
            </ul>
          </div>
        )}
      </DialogContent>
    </Dialog>
  )
}
