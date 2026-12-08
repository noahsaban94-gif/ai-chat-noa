"use client"

import React, { useState } from "react"
import {
  ShieldCheck,
  ShieldAlert,
  ChevronDown,
  ChevronUp,
  ImageOff,
  VideoOff,
  FileText,
  ExternalLink,
  AlertTriangle,
  CheckCircle2,
  HelpCircle,
  Lock,
  ArrowLeftRight,
  PackageCheck,
  Layers,
  Info,
} from "lucide-react"
import { cn } from "@/lib/utils"
import { YouTubeEmbed } from "./youtube-embed"
import {
  RELIABILITY_STAMP_LABELS,
  type CoachingCategory,
  type ProductAdvisorCardData,
  type ReliabilityStamp,
} from "@/lib/types/product-advisor"

interface ProductAdvisorCardProps {
  card: ProductAdvisorCardData
  onAskQuestion: (questionText: string, sku: string) => void
  onSwitchSku?: (sku: string) => void
}

function getStampTextClass(stamp: ReliabilityStamp): string {
  switch (stamp) {
    case "verified_manufacturer":
      return "text-emerald-700"
    case "verified_dictionary":
      return "text-teal-700"
    case "external_pending":
      return "text-amber-700"
    case "source_conflict":
      return "text-red-700"
    case "not_applicable":
      return "text-stone-400"
    case "missing_info":
    default:
      return "text-stone-500"
  }
}

function StampIndicator({ stamp }: { stamp: ReliabilityStamp }) {
  const label = RELIABILITY_STAMP_LABELS[stamp]
  return (
    <span className={cn("inline-flex items-center gap-1 text-[11px] font-medium shrink-0", getStampTextClass(stamp))}>
      {stamp === "verified_manufacturer" || stamp === "verified_dictionary" ? (
        <CheckCircle2 className="w-3 h-3 shrink-0" />
      ) : stamp === "source_conflict" ? (
        <AlertTriangle className="w-3 h-3 shrink-0" />
      ) : stamp === "external_pending" ? (
        <Info className="w-3 h-3 shrink-0" />
      ) : (
        <HelpCircle className="w-3 h-3 shrink-0" />
      )}
      <span>{label}</span>
    </span>
  )
}

export function ProductAdvisorCard({
  card,
  onAskQuestion,
  onSwitchSku,
}: ProductAdvisorCardProps) {
  const [specsExpanded, setSpecsExpanded] = useState(false)
  const [mediaChecksExpanded, setMediaChecksExpanded] = useState(false)
  const [scoreExpanded, setScoreExpanded] = useState(false)
  const [activeCategory, setActiveCategory] = useState<CoachingCategory | "all">("all")

  const categories: Array<{ id: CoachingCategory | "all"; label: string }> = [
    { id: "all", label: "הכל" },
    { id: "customer_needs", label: "הבנת צורכי הלקוח" },
    { id: "technical_guidance", label: "הכוונה טכנית" },
    { id: "sales_coaching", label: "הדרכת מכירה" },
    { id: "objection_handling", label: "התנגדויות לקוח" },
  ]

  const filteredQuestions =
    activeCategory === "all"
      ? card.coachingQuestions
      : card.coachingQuestions.filter((q) => q.category === activeCategory)

  const statusTone =
    card.knowledgeStatus === "מאומת"
      ? "text-emerald-700"
      : card.knowledgeStatus === "נדרשת בדיקת התאמה"
        ? "text-red-700"
        : card.knowledgeStatus === "חלקי"
          ? "text-amber-700"
          : "text-stone-600"

  return (
    <article
      className="w-full bg-white border border-stone-200 rounded-xl overflow-hidden text-right mb-3"
      dir="rtl"
      aria-label={`כרטיס מוצר ${card.officialName} מק״ט ${card.sku}`}
    >
      {/* Mismatch / Contamination Alert Banner */}
      {card.identityLock.mismatchDetected && (
        <div className="px-4 py-3 bg-red-50 border-b border-red-200 flex items-start gap-2.5 text-red-900">
          <ShieldAlert className="w-4 h-4 text-red-600 shrink-0 mt-0.5" />
          <div className="text-xs space-y-1">
            <p className="font-bold">נדרשת בדיקת התאמה — הצגת נתון לא תואם נעצרה</p>
            {card.identityLock.mismatchReason && (
              <p className="text-red-800">{card.identityLock.mismatchReason}</p>
            )}
          </div>
        </div>
      )}

      {/* א. כותרת מוצר (Product Header) */}
      <div className="p-4 sm:p-5 border-b border-stone-200">
        <div className="flex flex-col sm:flex-row gap-4 items-start">
          {/* Verified Product Image or Clean Architectural Fallback */}
          <div className="w-full sm:w-28 h-28 rounded-lg border border-stone-200 bg-stone-50 flex flex-col items-center justify-center shrink-0 overflow-hidden text-center p-2">
            {card.media.image.verified && card.media.image.url ? (
              <img
                src={card.media.image.url}
                alt={card.media.image.alt}
                referrerPolicy="no-referrer"
                className="w-full h-full object-contain"
              />
            ) : (
              <>
                <ImageOff className="w-5 h-5 text-stone-400 mb-1.5" />
                <span className="text-[11px] font-medium text-stone-500 leading-tight">
                  תמונה לא אומתה
                </span>
              </>
            )}
          </div>

          <div className="flex-1 min-w-0 space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-xs text-stone-500">
                <Lock className="w-3.5 h-3.5 text-teal-700 shrink-0" />
                <span className="font-semibold text-stone-700">מוצר בסיס (BASE)</span>
                <span aria-hidden="true">·</span>
                <span className="font-mono tabular-nums font-bold text-stone-900">
                  מק&quot;ט {card.sku}
                </span>
              </div>

              <button
                type="button"
                onClick={() => setScoreExpanded((prev) => !prev)}
                className="inline-flex items-center gap-1.5 text-xs font-semibold text-stone-700 hover:text-stone-950 transition-colors cursor-pointer"
                title="פירוט ציון הידע ושדות חסרים"
              >
                <span className={cn("font-bold", statusTone)}>
                  סטטוס ידע: {card.knowledgeStatus}
                </span>
                <span aria-hidden="true" className="text-stone-300">·</span>
                <span className="font-mono tabular-nums text-stone-900">
                  {card.knowledgeScore.scorePercent}%
                </span>
                {scoreExpanded ? (
                  <ChevronUp className="w-3.5 h-3.5 text-stone-400" />
                ) : (
                  <ChevronDown className="w-3.5 h-3.5 text-stone-400" />
                )}
              </button>
            </div>

            <h3 className="text-lg sm:text-xl font-bold text-stone-900 leading-snug">
              {card.officialName}
            </h3>

            {/* Zero-Pill Metadata Line */}
            <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs text-stone-600">
              <span>
                יצרן:{" "}
                <strong className="font-semibold text-stone-800">
                  {card.manufacturer || "לא אומת במקור היצרן"}
                </strong>
              </span>
              <span aria-hidden="true" className="text-stone-300">/</span>
              <span>
                קטגוריה:{" "}
                <strong className="font-semibold text-stone-800">
                  {card.category || "לא אומת במילון"}
                </strong>
              </span>
              <span aria-hidden="true" className="text-stone-300">/</span>
              <span className="tabular-nums">
                אריזה ומשקל:{" "}
                <strong className="font-semibold text-stone-800">
                  {card.packagingWeight || "לא אומת במילון"}
                </strong>
              </span>
            </div>

            <div className="text-[11px] text-stone-500 flex items-center gap-1.5">
              <ShieldCheck className="w-3.5 h-3.5 text-teal-700 shrink-0" />
              <span>
                מקור זהות:{" "}
                {card.dictionaryOrigin === "google_sheets_live"
                  ? "Google Sheets (מילון_לוגיסט — סנכרון חי)"
                  : "מילון_לוגיסט (רשומת עוגן מאומתת)"}
              </span>
            </div>
          </div>
        </div>

        {/* Knowledge Score Breakdown (Expandable) */}
        {scoreExpanded && (
          <div className="mt-4 pt-3 border-t border-stone-100 text-xs space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2 text-stone-700">
              <span className="font-semibold">
                פירוט ציון ידע מאומת: {card.knowledgeScore.verifiedCount} מתוך{" "}
                {card.knowledgeScore.relevantTotal} שדות רלוונטיים
                {card.knowledgeScore.notApplicableCount > 0
                  ? ` (${card.knowledgeScore.notApplicableCount} שדות סומנו N/A ואינם מחושבים כחוסר)`
                  : ""}
              </span>
              <span className="text-stone-500">
                100% ניתן רק לאחר אימות כל השדות הרלוונטיים מול מקור יצרן
              </span>
            </div>
            {card.knowledgeScore.missingFields.length > 0 && (
              <div className="bg-stone-50 border border-stone-200 rounded-lg p-3 space-y-1">
                <p className="font-semibold text-stone-800">
                  שדות חסרי מקור ({card.knowledgeScore.missingFields.length}):
                </p>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-4 gap-y-1 text-[11px] text-stone-600">
                  {card.knowledgeScore.missingFields.map((mf, i) => (
                    <div key={i} className="truncate">
                      • <span className="font-medium text-stone-800">{mf.label}:</span> {mf.reason}
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}
      </div>

      {/* ב. הסבר מקצועי קצר */}
      <div className="p-4 sm:px-5 border-b border-stone-200 bg-stone-50/50 space-y-1.5">
        <div className="flex items-center justify-between gap-2">
          <h4 className="text-xs font-bold text-stone-800">הסבר מקצועי לנציג דלפק</h4>
          <StampIndicator stamp={card.shortExplanationStamp} />
        </div>
        <p className="text-sm text-stone-700 leading-relaxed font-normal">
          {card.shortExplanation}
        </p>
      </div>

      {/* ג. מפרט טכני תמציתי (תצוגה מתקפלת) */}
      <div className="border-b border-stone-200">
        <button
          type="button"
          onClick={() => setSpecsExpanded((prev) => !prev)}
          className="w-full px-4 sm:px-5 py-3 flex items-center justify-between gap-2 text-right hover:bg-stone-50 transition-colors cursor-pointer"
          aria-expanded={specsExpanded}
        >
          <div className="flex items-center gap-2">
            <FileText className="w-4 h-4 text-stone-500 shrink-0" />
            <span className="text-xs sm:text-sm font-bold text-stone-900">
              מפרט טכני תמציתי
            </span>
            <span className="text-xs text-stone-500 tabular-nums">
              ({card.technicalSpecs.filter((s) => Boolean(s.value) && s.stamp !== "not_applicable").length}/
              {card.technicalSpecs.filter((s) => s.isRelevant).length} מאומתים)
            </span>
          </div>
          <span className="text-xs font-medium text-teal-700 flex items-center gap-1">
            <span>{specsExpanded ? "הסתר מפרט" : "הצג מפרט טכני"}</span>
            {specsExpanded ? (
              <ChevronUp className="w-4 h-4" />
            ) : (
              <ChevronDown className="w-4 h-4" />
            )}
          </span>
        </button>

        {specsExpanded && (
          <div className="px-4 sm:px-5 pb-4 divide-y divide-stone-100 border-t border-stone-100">
            {card.technicalSpecs.map((spec) => (
              <div
                key={spec.key}
                className="py-2.5 flex flex-col sm:flex-row sm:items-start justify-between gap-1.5 text-xs"
              >
                <div className="sm:w-44 font-semibold text-stone-800 shrink-0">
                  {spec.label}
                </div>
                <div className="flex-1 text-stone-700">
                  {spec.stamp === "not_applicable" ? (
                    <span className="text-stone-400 font-mono">N/A</span>
                  ) : spec.value ? (
                    <span>{spec.value}</span>
                  ) : (
                    <span className="text-stone-500">לא אומת במקור היצרן</span>
                  )}
                </div>
                <div className="shrink-0">
                  <StampIndicator stamp={spec.stamp} />
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* ד. אזור מדיה מאומתת (תמונה, סרטון, מפרט רשמי) */}
      <div className="p-4 sm:px-5 border-b border-stone-200 space-y-3">
        <div className="flex items-center justify-between gap-2">
          <h4 className="text-xs sm:text-sm font-bold text-stone-900">
            מדיה ומסמכי יצרן מאומתים
          </h4>
          <button
            type="button"
            onClick={() => setMediaChecksExpanded((prev) => !prev)}
            className="text-[11px] font-medium text-stone-600 hover:text-stone-900 underline underline-offset-2 cursor-pointer"
          >
            {mediaChecksExpanded ? "הסתר בדיקת התאמה" : "בדיקת התאמת מדיה (5 שלבים)"}
          </button>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          {/* Video Slot */}
          <div className="border border-stone-200 rounded-lg p-3 bg-stone-50/50 space-y-2">
            <div className="flex items-center justify-between gap-2 text-xs">
              <span className="font-semibold text-stone-800">סרטון הדרכה</span>
              <StampIndicator stamp={card.media.video.stamp} />
            </div>

            {card.media.video.verified && card.media.video.videoId ? (
              <div className="space-y-1.5">
                {card.media.video.isSystemVideo && card.media.video.systemVideoLabel && (
                  <p className="text-[11px] font-medium text-amber-800">
                    {card.media.video.systemVideoLabel}
                  </p>
                )}
                <YouTubeEmbed
                  videoId={card.media.video.videoId}
                  url={card.media.video.url || undefined}
                  title={card.media.video.title || card.officialName}
                  className="my-0"
                />
              </div>
            ) : (
              <div className="flex items-center gap-2.5 py-2 text-xs text-stone-600">
                <VideoOff className="w-4 h-4 text-stone-400 shrink-0" />
                <div>
                  <p className="font-medium text-stone-700">{card.media.video.statusMessage}</p>
                  <p className="text-[11px] text-stone-500 mt-0.5">
                    {card.media.video.checks.mediaSource}
                  </p>
                </div>
              </div>
            )}
          </div>

          {/* Official Spec Link & Image Verification */}
          <div className="border border-stone-200 rounded-lg p-3 bg-stone-50/50 space-y-3">
            <div className="flex items-center justify-between gap-2 text-xs">
              <span className="font-semibold text-stone-800">מפרט רשמי של היצרן</span>
              <StampIndicator stamp={card.media.officialSpec.stamp} />
            </div>

            {card.media.officialSpec.verified && card.media.officialSpec.url ? (
              <a
                href={card.media.officialSpec.url}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 text-xs font-semibold text-teal-700 hover:text-teal-800 underline underline-offset-2"
              >
                <span>פתיחת מפרט יצרן רשמי</span>
                <ExternalLink className="w-3.5 h-3.5" />
              </a>
            ) : (
              <p className="text-xs text-stone-600">
                {card.media.officialSpec.sourceLabel}
              </p>
            )}

            <div className="pt-2 border-t border-stone-200/70 flex items-center justify-between text-xs">
              <span className="text-stone-600">סטטוס תמונת מוצר:</span>
              <StampIndicator stamp={card.media.image.stamp} />
            </div>
          </div>
        </div>

        {/* 5-Point Media Verification Report */}
        {mediaChecksExpanded && (
          <div className="border border-stone-200 rounded-lg p-3 bg-white text-[11px] text-stone-700 space-y-1.5">
            <p className="font-bold text-stone-900">דוח התאמת מדיה למק&quot;ט {card.sku}:</p>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
              <span>1. התאמת שם ומק&quot;ט (וידאו): {card.media.video.checks.nameAndSkuMatch ? "מאומת" : "לא אומת"}</span>
              <span>2. התאמת יצרן: {card.media.video.checks.manufacturerMatch ? "מאומת" : "חסר יצרן"}</span>
              <span>3. התאמת סוג המוצר והיישום: {card.media.video.checks.productTypeMatch ? "מאומת" : "לא אומת"}</span>
              <span>4. בדיקת תקינות הקישור: {card.media.video.checks.linkValid ? "תקין" : "אין קישור"}</span>
            </div>
            <p className="text-stone-500 pt-1">
              5. מקור המדיה: {card.media.video.checks.mediaSource}
            </p>
          </div>
        )}
      </div>

      {/* ה. מנוע מוצרים קשורים — הפרדה מוחלטת */}
      <div className="p-4 sm:px-5 border-b border-stone-200 grid grid-cols-1 md:grid-cols-2 gap-4">
        {/* REQUIRED */}
        <section aria-label="מוצרים נדרשים להתקנה" className="space-y-2.5">
          <div className="flex items-center justify-between gap-2 pb-1.5 border-b border-stone-200">
            <div className="flex items-center gap-1.5">
              <PackageCheck className="w-4 h-4 text-stone-700 shrink-0" />
              <h4 className="text-xs sm:text-sm font-bold text-stone-900">
                מוצרים נדרשים להתקנה (REQUIRED)
              </h4>
            </div>
            <span className="text-[11px] font-mono tabular-nums text-stone-500">
              {card.requiredProducts.length}
            </span>
          </div>

          {card.requiredProducts.length === 0 ? (
            <p className="text-xs text-stone-500 leading-relaxed">
              לא אומתו מוצרים נדרשים במקור יצרן או תקן עבור מק&quot;ט {card.sku}. ללא מקור מחייב, מוצר אינו מסומן כחובה.
            </p>
          ) : (
            <div className="space-y-2.5">
              {card.requiredProducts.map((req) => (
                <div
                  key={req.sku}
                  className="p-3 rounded-lg border border-stone-200 bg-stone-50/70 space-y-1.5 text-xs"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-bold text-stone-900">{req.name}</span>
                    <button
                      type="button"
                      onClick={() => onSwitchSku?.(req.sku)}
                      className="font-mono tabular-nums text-teal-700 hover:underline inline-flex items-center gap-1 cursor-pointer shrink-0"
                      title={`עבור למק"ט ${req.sku}`}
                    >
                      <span>מק&quot;ט {req.sku}</span>
                      <ArrowLeftRight className="w-3 h-3" />
                    </button>
                  </div>
                  <p className="text-stone-700"><strong className="font-semibold">מדוע נדרש:</strong> {req.whyRequired}</p>
                  <p className="text-stone-600"><strong className="font-semibold">שלב שימוש:</strong> {req.applicationStage}</p>
                  <p className="text-stone-600"><strong className="font-semibold">תנאים:</strong> {req.requiredConditions}</p>
                  <p className="text-[11px] text-emerald-700 font-medium">
                    מקור מחייב: {req.authoritativeSource}
                  </p>
                </div>
              ))}
            </div>
          )}
        </section>

        {/* COMPLEMENTARY */}
        <section aria-label="מוצרים משלימים מומלצים" className="space-y-2.5">
          <div className="flex items-center justify-between gap-2 pb-1.5 border-b border-stone-200">
            <div className="flex items-center gap-1.5">
              <Layers className="w-4 h-4 text-stone-700 shrink-0" />
              <h4 className="text-xs sm:text-sm font-bold text-stone-900">
                מוצרים משלימים מומלצים (COMPLEMENTARY)
              </h4>
            </div>
            <span className="text-[11px] font-mono tabular-nums text-stone-500">
              {card.complementaryProducts.length}
            </span>
          </div>

          {card.complementaryProducts.length === 0 ? (
            <p className="text-xs text-stone-500 leading-relaxed">
              לא אומתו מוצרים משלימים עם הצדקה מקצועית מוכחת למק&quot;ט {card.sku}. המערכת אינה מציעה מוצרים לפי קטגוריה בלבד.
            </p>
          ) : (
            <div className="space-y-2.5">
              {card.complementaryProducts.map((comp) => (
                <div
                  key={comp.sku}
                  className="p-3 rounded-lg border border-stone-200 bg-stone-50/70 space-y-1.5 text-xs"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-bold text-stone-900">{comp.name}</span>
                    <button
                      type="button"
                      onClick={() => onSwitchSku?.(comp.sku)}
                      className="font-mono tabular-nums text-teal-700 hover:underline inline-flex items-center gap-1 cursor-pointer shrink-0"
                      title={`עבור למק"ט ${comp.sku}`}
                    >
                      <span>מק&quot;ט {comp.sku}</span>
                      <ArrowLeftRight className="w-3 h-3" />
                    </button>
                  </div>
                  <p className="text-stone-700">{comp.reasonOneLiner}</p>
                  <p className="text-stone-600"><strong className="font-semibold">מתי להציע:</strong> {comp.whenToOffer}</p>
                  <p className="text-[11px] text-stone-500 font-medium">
                    סיווג: {comp.recommendationType} · מאומת במילון
                  </p>
                </div>
              ))}
            </div>
          )}
        </section>
      </div>

      {/* ו. שאלות הדרכה מקצועיות לפי ההקשר */}
      <div className="p-4 sm:px-5 space-y-3 bg-white">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <h4 className="text-xs sm:text-sm font-bold text-stone-900">
            שאלות הדרכה מקצועיות · מק&quot;ט {card.sku}
          </h4>

          {/* Interactive Category Segmented Filter */}
          <div className="flex flex-wrap items-center gap-1 p-1 bg-stone-100 rounded-lg">
            {categories.map((cat) => (
              <button
                key={cat.id}
                type="button"
                onClick={() => setActiveCategory(cat.id)}
                className={cn(
                  "px-2.5 py-1 text-[11px] font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer",
                  activeCategory === cat.id
                    ? "bg-white text-stone-900 shadow-2xs"
                    : "text-stone-600 hover:text-stone-900"
                )}
              >
                {cat.label}
              </button>
            ))}
          </div>
        </div>

        <div className="flex flex-wrap gap-2">
          {filteredQuestions.map((q) => (
            <button
              key={q.id}
              type="button"
              onClick={() => onAskQuestion(q.question, card.sku)}
              className="px-3.5 py-2 rounded-lg border border-stone-200 bg-stone-50 hover:bg-teal-50 hover:border-teal-300 hover:text-teal-900 text-stone-800 text-xs font-medium transition-colors text-right cursor-pointer active:scale-[0.99]"
            >
              {q.question}
            </button>
          ))}
        </div>
      </div>
    </article>
  )
}
