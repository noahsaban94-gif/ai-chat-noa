"use client"

import React, { useMemo, useState } from "react"
import { motion, AnimatePresence } from "motion/react"
import {
  Package,
  FileText,
  Video,
  Presentation,
  Layers,
  MessageSquareQuote,
  Sparkles,
  ExternalLink,
  Copy,
  Check,
  ChevronDown,
  ChevronUp,
  ChevronLeft,
  ChevronRight,
  X,
  ShieldAlert,
} from "lucide-react"
import type {
  CounterKnowledgeBundle,
  CounterPresentationCard,
  CounterProductCard,
} from "@/lib/types/counter-coaching"
import { YouTubeEmbed } from "./youtube-embed"
import { ProductVideoEmbed } from "./product-video-embed"
import { cn } from "@/lib/utils"

interface CounterCoachingCardsProps {
  counterData?: CounterKnowledgeBundle
  assistantContent: string
  onActionClick?: (prompt: string) => void
}

function extractYouTubeId(url: string): string | null {
  if (!url) return null
  const match = url.match(
    /(?:youtube\.com\/(?:watch\?v=|embed\/|shorts\/)|youtu\.be\/)([a-zA-Z0-9_-]{11})/
  )
  return match?.[1] || null
}

function extractCustomerScript(content: string): string | null {
  if (!content) return null
  const sectionMatch = content.match(
    /(?:\*{0,2}2\.\s*מה הנציג צריך לומר ללקוח\??\*{0,2})([\s\S]*?)(?=(?:\*{0,2}3\.\s*אילו מוצרים|\n\s*\*{0,2}3\.|$))/i
  )
  if (!sectionMatch?.[1]) return null

  const cleaned = sectionMatch[1]
    .replace(/^[\s:–—-]+/, "")
    .replace(/\*\*/g, "")
    .trim()

  if (cleaned.length < 12) return null
  return cleaned
}

const ROLEPLAY_PROMPTS = [
  "מה לענות אם הלקוח אומר שזה יקר?",
  "מה לשאול אם הלקוח לא בטוח?",
  "כיצד להסביר את ההבדל בין שני מוצרים?",
  "איזה מוצר משלים מוצדק להציע?",
]

function ProductCardItem({
  product,
  onActionClick,
}: {
  product: CounterProductCard
  onActionClick?: (prompt: string) => void
}) {
  const [showTech, setShowTech] = useState(false)
  const [showVideo, setShowVideo] = useState(false)
  const [imgFailed, setImgFailed] = useState(false)

  const ytId = product.videoUrl ? extractYouTubeId(product.videoUrl) : null
  const hasExpandableTech = Boolean(
    product.technicalInfo || product.deposits || product.originWarehouse || product.warehouse
  )

  return (
    <div className="rounded-xl border border-stone-200 bg-white p-3 transition-colors hover:border-stone-300">
      <div className="flex items-start gap-3">
        <div className="w-16 h-16 rounded-xl border border-stone-200 bg-stone-50 overflow-hidden shrink-0 flex items-center justify-center p-1">
          <img
            src={!imgFailed && product.imageUrl ? product.imageUrl : "/products/default-building-material.svg"}
            alt={product.name}
            referrerPolicy="no-referrer"
            onError={() => setImgFailed(true)}
            className="w-full h-full object-contain"
          />
        </div>

        <div className="flex-1 min-w-0">
          <div className="flex items-start justify-between gap-2">
            <h4 className="text-[13px] sm:text-sm font-semibold text-stone-900 leading-snug">
              {product.name}
            </h4>
            {(() => {
              const primaryNetPrice = product.netPriceBeforeVat ?? product.netPrice
              if (primaryNetPrice != null) {
                return (
                  <span className="text-xs font-semibold text-emerald-700 tabular-nums shrink-0">
                    {primaryNetPrice.toFixed(2)} ₪ נטו
                  </span>
                )
              }
              if (product.listPrice != null) {
                return (
                  <span className="text-xs font-medium text-stone-700 tabular-nums shrink-0">
                    {product.listPrice.toFixed(2)} ₪ מחירון
                  </span>
                )
              }
              return null
            })()}
          </div>

          <p className="text-[11px] text-stone-500 mt-0.5 flex flex-wrap items-center gap-1.5">
            <span className="font-mono tabular-nums text-stone-700">מק״ט {product.sku}</span>
            {product.category && (
              <>
                <span>·</span>
                <span>{product.category}</span>
              </>
            )}
            {product.unit && (
              <>
                <span>·</span>
                <span>{product.unit}</span>
              </>
            )}
            {product.weightKg ? (
              <>
                <span>·</span>
                <span className="tabular-nums">{product.weightKg} ק״ג</span>
              </>
            ) : null}
          </p>

          <div className="flex flex-wrap items-center gap-1.5 mt-2.5">
            {hasExpandableTech && (
              <button
                type="button"
                onClick={() => setShowTech((v) => !v)}
                className="inline-flex items-center gap-1 min-h-[36px] px-2.5 py-1 rounded-lg border border-stone-200 bg-stone-50 hover:bg-stone-100 text-xs font-medium text-stone-700 transition-colors cursor-pointer"
              >
                <FileText className="w-3.5 h-3.5 text-stone-500" />
                <span>נתוני מלאי ויישום</span>
                {showTech ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
              </button>
            )}

            {product.techUrl && (
              <a
                href={product.techUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 min-h-[36px] px-2.5 py-1 rounded-lg border border-blue-200 bg-blue-50/70 hover:bg-blue-100/80 text-xs font-medium text-blue-800 transition-colors"
              >
                <ExternalLink className="w-3.5 h-3.5" />
                <span>מפרט יצרן מאומת</span>
              </a>
            )}

            {product.videoUrl && (
              <button
                type="button"
                onClick={() => setShowVideo((v) => !v)}
                className="inline-flex items-center gap-1 min-h-[36px] px-2.5 py-1 rounded-lg border border-rose-200 bg-rose-50/70 hover:bg-rose-100/80 text-xs font-medium text-rose-800 transition-colors cursor-pointer"
              >
                <Video className="w-3.5 h-3.5" />
                <span>{showVideo ? "הסתר סרטון" : "סרטון מוצר"}</span>
              </button>
            )}

            {onActionClick && (
              <button
                type="button"
                onClick={() =>
                  onActionClick(`איך מציגים ללקוח את ${product.name} (מק"ט ${product.sku}) ומה חשוב לבדוק לפני מכירה?`)
                }
                className="inline-flex items-center gap-1 min-h-[36px] px-2.5 py-1 rounded-lg border border-stone-200 bg-white hover:bg-stone-50 text-xs font-medium text-stone-700 transition-colors cursor-pointer"
              >
                <Sparkles className="w-3.5 h-3.5 text-emerald-600" />
                <span>הדרכת מכירה</span>
              </button>
            )}
          </div>
        </div>
      </div>

      <AnimatePresence>
        {showTech && hasExpandableTech && (
          <motion.div
            initial={{ opacity: 0, height: 0 }}
            animate={{ opacity: 1, height: "auto" }}
            exit={{ opacity: 0, height: 0 }}
            className="overflow-hidden"
          >
            <div className="mt-2.5 pt-2.5 border-t border-stone-100 text-[11px] text-stone-700 space-y-1">
              {product.technicalInfo && (
                <p className="leading-relaxed">
                  <span className="font-semibold text-stone-900">מידע טכני מאומת: </span>
                  {product.technicalInfo}
                </p>
              )}
              {(product.warehouse || product.originWarehouse) && (
                <p>
                  <span className="font-semibold text-stone-900">מחסן מוצא: </span>
                  {product.originWarehouse || product.warehouse}
                </p>
              )}
              {product.deposits && (
                <p>
                  <span className="font-semibold text-stone-900">פקדונות: </span>
                  {product.deposits}
                </p>
              )}
            </div>
          </motion.div>
        )}

        {showVideo && product.videoUrl && (
          <motion.div
            initial={{ opacity: 0, height: 0 }}
            animate={{ opacity: 1, height: "auto" }}
            exit={{ opacity: 0, height: 0 }}
            className="overflow-hidden mt-2"
          >
            {ytId ? (
              <YouTubeEmbed videoId={ytId} url={product.videoUrl} title={product.name} />
            ) : (
              <ProductVideoEmbed url={product.videoUrl} title={product.name} />
            )}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  )
}

export function CounterCoachingCards({
  counterData,
  assistantContent,
  onActionClick,
}: CounterCoachingCardsProps) {
  const [copiedScript, setCopiedScript] = useState(false)
  const [activeVideoId, setActiveVideoId] = useState<string | null>(null)
  const [expandedSpecId, setExpandedSpecId] = useState<string | null>(null)
  const [openDeck, setOpenDeck] = useState<CounterPresentationCard | null>(null)
  const [slideIndex, setSlideIndex] = useState(0)

  const customerScript = useMemo(() => extractCustomerScript(assistantContent), [assistantContent])

  const hasCounterCards =
    Boolean(customerScript) ||
    Boolean(
      counterData &&
        (counterData.products.length > 0 ||
          counterData.specs.length > 0 ||
          counterData.videos.length > 0 ||
          counterData.presentations.length > 0 ||
          counterData.complementaryProducts.length > 0 ||
          counterData.intent === "counter_sales_training")
    )

  if (!hasCounterCards) return null

  const handleCopyScript = async () => {
    if (!customerScript) return
    try {
      await navigator.clipboard.writeText(customerScript)
      setCopiedScript(true)
      setTimeout(() => setCopiedScript(false), 2000)
    } catch {
      // ignore clipboard restrictions
    }
  }

  return (
    <div className="mt-2.5 space-y-2.5 w-full" dir="rtl">
      {customerScript && (
        <div className="rounded-xl border border-emerald-200 bg-emerald-50/50 p-3">
          <div className="flex items-center justify-between gap-2 mb-1.5">
            <div className="flex items-center gap-1.5 text-xs font-semibold text-emerald-900">
              <MessageSquareQuote className="w-4 h-4 text-emerald-700" />
              <span>ניסוח מומלץ ללקוח בדלפק</span>
            </div>
            <button
              type="button"
              onClick={handleCopyScript}
              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md border border-emerald-200 bg-white hover:bg-emerald-50 text-[11px] font-medium text-emerald-800 transition-colors cursor-pointer"
            >
              {copiedScript ? (
                <>
                  <Check className="w-3 h-3 text-emerald-600" />
                  <span>הועתק</span>
                </>
              ) : (
                <>
                  <Copy className="w-3 h-3" />
                  <span>העתק ניסוח</span>
                </>
              )}
            </button>
          </div>
          <p className="text-xs sm:text-[13px] text-stone-800 leading-relaxed whitespace-pre-wrap">
            {customerScript}
          </p>
        </div>
      )}

      {counterData && counterData.products.length > 0 && (
        <div className="space-y-1.5">
          <div className="flex items-center gap-1.5 px-0.5 text-[11px] font-semibold text-stone-600">
            <Package className="w-3.5 h-3.5 text-stone-500" />
            <span>מוצרים מהמילון הלוגיסטי ({counterData.products.length})</span>
          </div>
          <div className="space-y-2">
            {counterData.products.slice(0, 4).map((product) => (
              <ProductCardItem
                key={product.sku}
                product={product}
                onActionClick={onActionClick}
              />
            ))}
          </div>
        </div>
      )}

      {counterData && counterData.specs.length > 0 && (
        <div className="space-y-1.5">
          <div className="flex items-center gap-1.5 px-0.5 text-[11px] font-semibold text-stone-600">
            <FileText className="w-3.5 h-3.5 text-stone-500" />
            <span>מפרט טכני והנחיות יישום מאושרות</span>
          </div>
          <div className="grid grid-cols-1 gap-2">
            {counterData.specs.slice(0, 3).map((spec) => {
              const isExpanded = expandedSpecId === spec.id
              const hasStepsOrSafety = Boolean(spec.steps?.length || spec.safetyNotes?.length)
              return (
                <div
                  key={spec.id}
                  className="rounded-xl border border-stone-200 bg-white p-3"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <h5 className="text-xs font-semibold text-stone-900">{spec.title}</h5>
                      <p className="text-[11px] text-stone-500 mt-0.5">{spec.sourceName}</p>
                    </div>
                    <div className="flex items-center gap-1.5 shrink-0">
                      {hasStepsOrSafety && (
                        <button
                          type="button"
                          onClick={() => setExpandedSpecId(isExpanded ? null : spec.id)}
                          className="inline-flex items-center gap-1 px-2 py-1 rounded-md border border-stone-200 bg-stone-50 hover:bg-stone-100 text-[11px] font-medium text-stone-700 cursor-pointer"
                        >
                          <span>{isExpanded ? "סגור מפרט" : "הצג שלבי יישום"}</span>
                          {isExpanded ? <ChevronUp className="w-3 h-3" /> : <ChevronDown className="w-3 h-3" />}
                        </button>
                      )}
                      {spec.techUrl && (
                        <a
                          href={spec.techUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 px-2 py-1 rounded-md border border-blue-200 bg-blue-50/70 hover:bg-blue-100/80 text-[11px] font-medium text-blue-800"
                        >
                          <ExternalLink className="w-3 h-3" />
                          <span>קישור מפרט</span>
                        </a>
                      )}
                    </div>
                  </div>
                  <p className="text-xs text-stone-700 mt-1.5 leading-relaxed">{spec.summary}</p>
                  {isExpanded && hasStepsOrSafety && (
                    <div className="mt-2.5 pt-2 border-t border-stone-100 space-y-2 text-[11px] text-stone-700">
                      {spec.steps && spec.steps.length > 0 && (
                        <ul className="list-disc list-inside space-y-1">
                          {spec.steps.map((step, i) => (
                            <li key={i}>{step}</li>
                          ))}
                        </ul>
                      )}
                      {spec.safetyNotes && spec.safetyNotes.length > 0 && (
                        <div className="rounded-lg border border-amber-200 bg-amber-50/60 p-2 text-amber-900 flex items-start gap-1.5">
                          <ShieldAlert className="w-3.5 h-3.5 text-amber-700 shrink-0 mt-0.5" />
                          <div className="space-y-0.5">
                            {spec.safetyNotes.map((note, idx) => (
                              <p key={idx}>{note}</p>
                            ))}
                          </div>
                        </div>
                      )}
                    </div>
                  )}
                </div>
              )
            })}
          </div>
        </div>
      )}

      {counterData && (counterData.videos.length > 0 || counterData.presentations.length > 0) && (
        <div className="grid grid-cols-1 gap-2">
          {counterData.videos.slice(0, 2).map((video) => {
            const isOpen = activeVideoId === video.id
            const ytId = extractYouTubeId(video.videoUrl)
            return (
              <div key={video.id} className="rounded-xl border border-stone-200 bg-white p-3">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2 min-w-0">
                    <Video className="w-4 h-4 text-rose-600 shrink-0" />
                    <div className="min-w-0">
                      <p className="text-xs font-semibold text-stone-900 truncate">{video.title}</p>
                      <p className="text-[11px] text-stone-500">
                        {video.sku ? `מק״ט ${video.sku}` : "סרטון הדרכה"}
                        {video.duration ? ` · ${video.duration}` : ""}
                      </p>
                    </div>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      onClick={() => setActiveVideoId(isOpen ? null : video.id)}
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md border border-rose-200 bg-rose-50 hover:bg-rose-100 text-[11px] font-medium text-rose-800 cursor-pointer"
                    >
                      <span>{isOpen ? "סגור נגן" : "צפה בסרטון"}</span>
                    </button>
                    <a
                      href={video.videoUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 px-2 py-1 rounded-md border border-stone-200 bg-stone-50 hover:bg-stone-100 text-[11px] font-medium text-stone-700"
                    >
                      <ExternalLink className="w-3 h-3" />
                      <span>פתח</span>
                    </a>
                  </div>
                </div>
                {isOpen && (
                  <div className="mt-2">
                    {ytId ? (
                      <YouTubeEmbed videoId={ytId} url={video.videoUrl} title={video.title} />
                    ) : (
                      <ProductVideoEmbed url={video.videoUrl} title={video.title} />
                    )}
                  </div>
                )}
              </div>
            )
          })}

          {counterData.presentations.slice(0, 2).map((pres) => (
            <div key={pres.id} className="rounded-xl border border-stone-200 bg-white p-3">
              <div className="flex items-start justify-between gap-2">
                <div className="flex items-start gap-2 min-w-0">
                  <Presentation className="w-4 h-4 text-indigo-600 shrink-0 mt-0.5" />
                  <div className="min-w-0">
                    <p className="text-xs font-semibold text-stone-900">{pres.title}</p>
                    <p className="text-[11px] text-stone-600 mt-0.5 leading-relaxed">{pres.summary}</p>
                  </div>
                </div>
                <div className="shrink-0">
                  {pres.sourceType === "internal_deck" && pres.slides && pres.slides.length > 0 ? (
                    <button
                      type="button"
                      onClick={() => {
                        setOpenDeck(pres)
                        setSlideIndex(0)
                      }}
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md border border-indigo-200 bg-indigo-50 hover:bg-indigo-100 text-[11px] font-medium text-indigo-800 cursor-pointer"
                    >
                      <Presentation className="w-3 h-3" />
                      <span>פתח מצגת ({pres.slides.length})</span>
                    </button>
                  ) : pres.externalUrl ? (
                    <a
                      href={pres.externalUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md border border-indigo-200 bg-indigo-50 hover:bg-indigo-100 text-[11px] font-medium text-indigo-800"
                    >
                      <ExternalLink className="w-3 h-3" />
                      <span>פתח מסמך</span>
                    </a>
                  ) : null}
                </div>
              </div>
            </div>
          ))}
        </div>
      )}

      {counterData && counterData.complementaryProducts.length > 0 && (
        <div className="rounded-xl border border-stone-200 bg-stone-50/70 p-3">
          <div className="flex items-center gap-1.5 text-[11px] font-semibold text-stone-700 mb-2">
            <Layers className="w-3.5 h-3.5 text-stone-600" />
            <span>מוצרים משלימים רלוונטיים מהמילון (להצעה רק בהצדקה מקצועית)</span>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
            {counterData.complementaryProducts.map((cp) => (
              <button
                key={cp.sku}
                type="button"
                onClick={() =>
                  onActionClick?.(`מתי ואיך מוצדק להציע ללקוח את המוצר המשלים ${cp.name} (מק"ט ${cp.sku})?`)
                }
                className={cn(
                  "text-right rounded-lg border border-stone-200 bg-white px-2.5 py-2 transition-colors",
                  onActionClick ? "hover:border-emerald-300 hover:bg-emerald-50/40 cursor-pointer" : ""
                )}
              >
                <div className="text-xs font-medium text-stone-900 truncate">{cp.name}</div>
                <div className="text-[11px] text-stone-500 mt-0.5 font-mono tabular-nums">
                  מק״ט {cp.sku} · {cp.category}
                </div>
              </button>
            ))}
          </div>
        </div>
      )}

      {onActionClick && (customerScript || counterData?.intent === "counter_sales_training") && (
        <div className="rounded-xl border border-stone-200 bg-white p-2.5">
          <div className="flex items-center gap-1.5 text-[11px] font-semibold text-stone-600 mb-2">
            <Sparkles className="w-3.5 h-3.5 text-emerald-600" />
            <span>תרגול שיחת מכירה בדלפק</span>
          </div>
          <div className="flex flex-wrap gap-1.5">
            {ROLEPLAY_PROMPTS.map((promptText) => (
              <button
                key={promptText}
                type="button"
                onClick={() => onActionClick(promptText)}
                className="px-2.5 py-1 rounded-lg border border-stone-200 bg-stone-50 hover:bg-emerald-50 hover:border-emerald-300 hover:text-emerald-900 text-[11px] font-medium text-stone-700 transition-colors cursor-pointer"
              >
                {promptText}
              </button>
            ))}
          </div>
        </div>
      )}

      <AnimatePresence>
        {openDeck && openDeck.slides && openDeck.slides.length > 0 && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-50 bg-stone-950/60 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4"
            onClick={() => setOpenDeck(null)}
          >
            <motion.div
              initial={{ opacity: 0, scale: 0.96, y: 8 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.96, y: 8 }}
              className="w-full sm:max-w-xl max-h-[88dvh] flex flex-col rounded-t-2xl sm:rounded-2xl border border-stone-200 bg-white shadow-xl overflow-hidden"
              dir="rtl"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="flex items-center justify-between px-4 py-3 border-b border-stone-200 bg-stone-50 shrink-0">
                <div className="min-w-0">
                  <p className="text-[11px] text-indigo-700 font-semibold">{openDeck.category}</p>
                  <h4 className="text-sm font-bold text-stone-900 truncate">{openDeck.title}</h4>
                </div>
                <button
                  type="button"
                  onClick={() => setOpenDeck(null)}
                  className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-xl text-stone-500 hover:text-stone-800 hover:bg-stone-200/70 cursor-pointer"
                  aria-label="סגור מצגת"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="p-5 min-h-[200px] overflow-y-auto flex-1">
                <div className="text-[11px] font-medium text-stone-500 mb-2 tabular-nums">
                  שקף {slideIndex + 1} מתוך {openDeck.slides.length}
                </div>
                <h5 className="text-base font-bold text-stone-900 mb-3">
                  {openDeck.slides[slideIndex]?.heading}
                </h5>
                <ul className="space-y-2 text-sm text-stone-700 leading-relaxed">
                  {openDeck.slides[slideIndex]?.bullets.map((bullet, idx) => (
                    <li key={idx} className="flex items-start gap-2">
                      <span className="w-1.5 h-1.5 rounded-full bg-indigo-600 mt-2 shrink-0" />
                      <span>{bullet}</span>
                    </li>
                  ))}
                </ul>
              </div>

              <div className="flex items-center justify-between px-4 py-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] border-t border-stone-200 bg-stone-50 shrink-0">
                <button
                  type="button"
                  disabled={slideIndex === 0}
                  onClick={() => setSlideIndex((i) => Math.max(0, i - 1))}
                  className="inline-flex items-center gap-1 min-h-[42px] px-4 py-1.5 rounded-xl border border-stone-200 bg-white text-xs font-semibold text-stone-700 disabled:opacity-40 cursor-pointer disabled:cursor-not-allowed"
                >
                  <ChevronRight className="w-4 h-4" />
                  <span>הקודם</span>
                </button>
                <button
                  type="button"
                  disabled={slideIndex >= openDeck.slides.length - 1}
                  onClick={() =>
                    setSlideIndex((i) => Math.min((openDeck.slides?.length || 1) - 1, i + 1))
                  }
                  className="inline-flex items-center gap-1 min-h-[42px] px-4 py-1.5 rounded-xl border border-indigo-600 bg-indigo-600 text-xs font-semibold text-white disabled:opacity-40 cursor-pointer disabled:cursor-not-allowed"
                >
                  <span>הבא</span>
                  <ChevronLeft className="w-4 h-4" />
                </button>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  )
}
