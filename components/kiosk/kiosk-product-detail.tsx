"use client"

import React, { useState, useMemo, useEffect, useCallback } from "react"
import {
  ArrowRight,
  Award,
  Calculator,
  CheckCircle2,
  Clock,
  Droplets,
  Edit3,
  ExternalLink,
  FileText,
  Globe,
  Headset,
  Layers,
  MessageSquare,
  Minus,
  Package,
  Plus,
  Ruler,
  Save,
  Scale,
  ShieldAlert,
  Sparkles,
  TrendingUp,
  Wrench,
  Zap,
} from "lucide-react"
import { toast } from "sonner"
import { cn } from "@/lib/utils"
import { extractYouTubeVideoId } from "@/lib/training-videos"
import { YouTubeEmbed } from "@/components/chat/youtube-embed"
import { ProductVideoEmbed } from "@/components/chat/product-video-embed"
import {
  calculateKioskQuantities,
  resolveCoverageProfile,
  resolveUnitWeightKg,
  type KioskOrderItem,
} from "@/lib/kiosk-calculator"
import {
  approveAndPersistRepSpec,
  getCachedSpec,
  resolveOrEnrichProductSpec,
  type EnrichedTechnicalSpec,
} from "@/lib/dataService"
import type {
  CounterPresentationCard,
  CounterProductCard,
  CounterSpecCard,
  CounterVideoCard,
} from "@/lib/types/counter-coaching"

interface KioskProductDetailProps {
  product: CounterProductCard
  specs: CounterSpecCard[]
  videos: CounterVideoCard[]
  presentations: CounterPresentationCard[]
  complementaryProducts: CounterProductCard[]
  isLoadingDossier: boolean
  isRepMode: boolean
  onBack: () => void
  onAddItemsToOrder: (items: KioskOrderItem[]) => void
  onQuickWhatsAppShare: (items: KioskOrderItem[]) => void
  onAskHumanSpecialist: (contextText: string, areaSqm?: number) => void
  onSelectProduct: (product: CounterProductCard) => void
}

const DEFAULT_FALLBACK_IMG = "/products/default-building-material.svg"

export function KioskProductDetail({
  product,
  specs,
  videos,
  presentations,
  complementaryProducts,
  isLoadingDossier,
  isRepMode,
  onBack,
  onAddItemsToOrder,
  onQuickWhatsAppShare,
  onAskHumanSpecialist,
  onSelectProduct,
}: KioskProductDetailProps) {
  const [enrichedSpec, setEnrichedSpec] = useState<EnrichedTechnicalSpec | null>(null)
  const [isEnriching, setIsEnriching] = useState(false)
  const [specSourceTag, setSpecSourceTag] = useState<"fast_cache" | "ai_grounded" | "dictionary">(
    "dictionary"
  )

  // Rep Editing State (only visible when PIN Rep Mode is active)
  const [isEditingSpec, setIsEditingSpec] = useState(false)
  const [editCoverageKg, setEditCoverageKg] = useState("")
  const [editWeightKg, setEditWeightKg] = useState("")
  const [editDilution, setEditDilution] = useState("")
  const [editDrying, setEditDrying] = useState("")
  const [editNorm, setEditNorm] = useState("")
  const [isSavingRepSpec, setIsSavingRepSpec] = useState(false)

  // m² vs Length × Width Calculator State
  const [areaInputMode, setAreaInputMode] = useState<"direct" | "dimensions">("direct")
  const [areaSqm, setAreaSqm] = useState<number>(20)
  const [lengthM, setLengthM] = useState<number>(5)
  const [widthM, setWidthM] = useState<number>(4)

  const effectiveAreaSqm = useMemo(() => {
    if (areaInputMode === "dimensions") {
      return Math.max(0.5, Math.round(lengthM * widthM * 100) / 100)
    }
    return areaSqm
  }, [areaInputMode, areaSqm, lengthM, widthM])

  const defaultProfile = useMemo(
    () => resolveCoverageProfile(product, enrichedSpec),
    [product, enrichedSpec]
  )

  const [coats, setCoats] = useState<number>(defaultProfile.defaultCoats)
  const [wastePercent, setWastePercent] = useState<number>(defaultProfile.recommendedWastePercent)
  const [selectedComplementarySkus, setSelectedComplementarySkus] = useState<Record<string, boolean>>({})

  useEffect(() => {
    setCoats(defaultProfile.defaultCoats)
    setWastePercent(defaultProfile.recommendedWastePercent)
  }, [product.sku, defaultProfile.defaultCoats, defaultProfile.recommendedWastePercent])

  useEffect(() => {
    const initial: Record<string, boolean> = {}
    complementaryProducts.forEach((cp) => {
      initial[cp.sku] = true
    })
    setSelectedComplementarySkus(initial)
  }, [product.sku, complementaryProducts])

  // Check local IndexedDB/localStorage cache first -> auto-enrich via Google Search Grounding if technical fields are missing
  const runEnrichmentLookup = useCallback(
    async (forceAiSearch = false) => {
      setIsEnriching(true)
      try {
        const result = await resolveOrEnrichProductSpec(product, { forceAiSearch })
        if (result) {
          setEnrichedSpec(result)
          setSpecSourceTag(result.source === "ai_grounded" ? "ai_grounded" : "fast_cache")
          if (forceAiSearch) {
            toast.success("מפרט היצרן הושלם מהרשת ונשמר במטמון")
          }
        }
      } catch (err) {
        if (forceAiSearch) {
          toast.error(err instanceof Error ? err.message : "לא ניתן להשלים מהרשת כרגע")
        }
      } finally {
        setIsEnriching(false)
      }
    },
    [product]
  )

  useEffect(() => {
    let cancelled = false
    setEnrichedSpec(null)
    setIsEditingSpec(false)

    const needsTechnicalFallback =
      !product.technicalInfo || !product.weightKg || !product.techUrl

    getCachedSpec(product.sku).then((cached) => {
      if (cancelled) return
      if (cached) {
        setEnrichedSpec(cached)
        setSpecSourceTag("fast_cache")
      } else if (needsTechnicalFallback) {
        setSpecSourceTag("dictionary")
        runEnrichmentLookup(false)
      } else {
        setSpecSourceTag("dictionary")
      }
    })

    return () => {
      cancelled = true
    }
  }, [product.sku, product.technicalInfo, product.weightKg, product.techUrl, runEnrichmentLookup])

  const openRepEditor = () => {
    setEditCoverageKg(
      enrichedSpec?.coverageKgPerSqm
        ? String(enrichedSpec.coverageKgPerSqm)
        : defaultProfile.mode === "kg_per_sqm"
        ? String(defaultProfile.ratePerCoat)
        : ""
    )
    setEditWeightKg(String(resolveUnitWeightKg(product, enrichedSpec?.packageWeightKg)))
    setEditDilution(enrichedSpec?.dilutionRatio || "")
    setEditDrying(enrichedSpec?.dryingTime || "")
    setEditNorm(enrichedSpec?.standardNorm || defaultProfile.standardNorm || "")
    setIsEditingSpec(true)
  }

  const handleSaveRepApproval = async (e: React.FormEvent) => {
    e.preventDefault()
    setIsSavingRepSpec(true)
    try {
      const updatedSpec: EnrichedTechnicalSpec = {
        sku: product.sku,
        productName: product.name,
        manufacturer: enrichedSpec?.manufacturer,
        standardNorm: editNorm.trim() || undefined,
        packageWeightKg: Number(editWeightKg) > 0 ? Number(editWeightKg) : undefined,
        coverageKgPerSqm: Number(editCoverageKg) > 0 ? Number(editCoverageKg) : undefined,
        coverageSqmPerUnit: enrichedSpec?.coverageSqmPerUnit,
        dilutionRatio: editDilution.trim() || undefined,
        dryingTime: editDrying.trim() || undefined,
        substratePrep: enrichedSpec?.substratePrep,
        applicationSteps: enrichedSpec?.applicationSteps,
        safetyNotes: enrichedSpec?.safetyNotes,
        repUpsellNotes: enrichedSpec?.repUpsellNotes,
        repFailurePreventionNotes: enrichedSpec?.repFailurePreventionNotes,
        groundingSources: enrichedSpec?.groundingSources,
        source: "fast_cache",
        updatedAt: new Date().toISOString(),
      }

      const res = await approveAndPersistRepSpec(updatedSpec, "נציג דלפק סבן")
      setEnrichedSpec(res.spec)
      setSpecSourceTag("fast_cache")
      setIsEditingSpec(false)
      toast.success(
        res.webhookDispatched
          ? "המפרט אושר ונשמר במאגר הקבוע וב-Webhook!"
          : "המפרט אושר ונשמר במאגר הקבוע של סבן"
      )
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "שגיאה בשמירת המפרט")
    } finally {
      setIsSavingRepSpec(false)
    }
  }

  const calculation = useMemo(
    () =>
      calculateKioskQuantities(
        product,
        effectiveAreaSqm,
        coats,
        wastePercent,
        complementaryProducts,
        enrichedSpec
      ),
    [product, effectiveAreaSqm, coats, wastePercent, complementaryProducts, enrichedSpec]
  )

  const displayPrice = product.netPriceBeforeVat ?? product.netPrice ?? product.listPrice ?? null

  const substratePrepSteps = useMemo(() => {
    if (enrichedSpec?.substratePrep?.length) return enrichedSpec.substratePrep
    return ["ניקוי יסודי של התשתית מאבק, שמנים וחלקים רופפים, ואימות יציבות התשתית לפני היישום."]
  }, [enrichedSpec])

  const matchedSpecSteps = useMemo(() => {
    if (enrichedSpec?.applicationSteps?.length) return enrichedSpec.applicationSteps
    const allSteps: string[] = []
    specs.forEach((s) => {
      if (s.steps?.length) allSteps.push(...s.steps)
    })
    if (allSteps.length === 0) {
      presentations.forEach((pr) => {
        pr.slides?.forEach((sl) => {
          allSteps.push(...sl.bullets)
        })
      })
    }
    return Array.from(new Set(allSteps)).slice(0, 6)
  }, [enrichedSpec, specs, presentations])

  const matchedSafetyNotes = useMemo(() => {
    if (enrichedSpec?.safetyNotes?.length) return enrichedSpec.safetyNotes
    const notes: string[] = []
    specs.forEach((s) => {
      if (s.safetyNotes?.length) notes.push(...s.safetyNotes)
    })
    return Array.from(new Set(notes))
  }, [enrichedSpec, specs])

  const primaryVideo = useMemo(() => {
    if (product.videoUrl) {
      return {
        url: product.videoUrl,
        title: `סרטון מוצר — ${product.name}`,
      }
    }
    if (videos.length > 0) {
      return {
        url: videos[0].videoUrl,
        title: videos[0].title,
      }
    }
    return null
  }, [product.videoUrl, product.name, videos])

  const buildCalculatedOrderItems = (includeComplementary: boolean): KioskOrderItem[] => {
    const items: KioskOrderItem[] = [
      {
        sku: product.sku,
        name: product.name,
        category: product.category,
        unit: product.unit || "אריזה",
        quantity: calculation.primaryUnits,
        weightKg: calculation.primaryUnitWeightKg,
        netPriceBeforeVat: product.netPriceBeforeVat ?? product.netPrice ?? null,
        netPrice: product.netPriceBeforeVat ?? product.netPrice ?? null,
        listPrice: product.listPrice,
        techUrl: product.techUrl,
        calculatedForSqm: effectiveAreaSqm,
        note: `${coats} שכבות · ${wastePercent}% פחת`,
      },
    ]

    if (includeComplementary) {
      calculation.complementary.forEach((comp) => {
        if (selectedComplementarySkus[comp.product.sku]) {
          items.push({
            sku: comp.product.sku,
            name: comp.product.name,
            category: comp.product.category,
            unit: comp.product.unit || "יח׳",
            quantity: comp.recommendedUnits,
            weightKg: comp.unitWeightKg,
            netPriceBeforeVat: comp.product.netPriceBeforeVat ?? comp.product.netPrice ?? null,
            netPrice: comp.product.netPriceBeforeVat ?? comp.product.netPrice ?? null,
            listPrice: comp.product.listPrice,
            techUrl: comp.product.techUrl,
            calculatedForSqm: effectiveAreaSqm,
            note: comp.rationale,
          })
        }
      })
    }

    return items
  }

  const selectedSystemTotalWeightKg = useMemo(() => {
    const compWeight = calculation.complementary.reduce((acc, c) => {
      return selectedComplementarySkus[c.product.sku] ? acc + c.totalWeightKg : acc
    }, 0)
    return Math.round((calculation.primaryTotalWeightKg + compWeight) * 10) / 10
  }, [calculation, selectedComplementarySkus])

  const youtubeId = primaryVideo ? extractYouTubeVideoId(primaryVideo.url) : null

  return (
    <div className="space-y-6" dir="rtl">
      {/* Top Breadcrumb / Actions & Corner Cache Indicator */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={onBack}
            className="min-h-[44px] px-3.5 rounded-xl bg-white border border-stone-200 hover:bg-stone-100 text-stone-800 text-sm font-semibold inline-flex items-center gap-2 transition-colors cursor-pointer"
          >
            <ArrowRight className="w-4 h-4 text-stone-600" />
            <span>חזרה לקטלוג סבן</span>
          </button>

          {/* Corner Indicator: Fast Cache vs AI Web Grounded */}
          <span className="text-xs font-semibold text-stone-600 inline-flex items-center gap-1">
            {isEnriching ? (
              <span>משלים מפרט יצרן מהרשת...</span>
            ) : specSourceTag === "ai_grounded" ? (
              <>
                <Globe className="w-3.5 h-3.5 text-sky-700" />
                <span>הושלם באמצעות AI 🌐</span>
              </>
            ) : (
              <>
                <Zap className="w-3.5 h-3.5 text-emerald-700" />
                <span>נטען מהמאגר המהיר ⚡</span>
              </>
            )}
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() =>
              onAskHumanSpecialist(
                `התייעצות לגבי ${product.name} (מק״ט ${product.sku}) עבור שטח של ${effectiveAreaSqm} מ״ר`,
                effectiveAreaSqm
              )
            }
            className="min-h-[44px] px-4 rounded-xl bg-white border border-stone-200 hover:bg-stone-100 text-stone-900 text-sm font-semibold inline-flex items-center gap-2 transition-colors cursor-pointer"
          >
            <Headset className="w-4 h-4 text-emerald-700" />
            <span>התייעצות עם מומחה סבן בזמן אמת</span>
          </button>

          <button
            type="button"
            onClick={() => onQuickWhatsAppShare(buildCalculatedOrderItems(true))}
            className="min-h-[44px] px-4 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white text-sm font-semibold inline-flex items-center gap-2 transition-colors cursor-pointer"
          >
            <MessageSquare className="w-4 h-4" />
            <span>שלח רשימה מוכנה לוואטסאפ שלי</span>
          </button>
        </div>
      </div>

      {/* Main Split Dossier: Product Hero + m² System Calculator */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Right Column (7 cols): Primary Product Card, Application Guide, Rep Layer, Video */}
        <div className="lg:col-span-7 space-y-6">
          <section className="bg-white border border-stone-200 rounded-2xl overflow-hidden">
            <div className="grid grid-cols-1 md:grid-cols-12">
              <div className="md:col-span-5 bg-stone-100 border-b md:border-b-0 md:border-l border-stone-200 flex items-center justify-center p-5 aspect-[4/3] md:aspect-auto md:min-h-[260px]">
                <img
                  src={product.imageUrl || DEFAULT_FALLBACK_IMG}
                  alt={product.name}
                  className="max-h-56 w-full object-contain"
                  referrerPolicy="no-referrer"
                  onError={(e) => {
                    const el = e.currentTarget
                    if (!el.src.endsWith(DEFAULT_FALLBACK_IMG)) {
                      el.src = DEFAULT_FALLBACK_IMG
                    }
                  }}
                />
              </div>

              <div className="md:col-span-7 p-5 sm:p-6 flex flex-col justify-between gap-4">
                <div className="space-y-2.5">
                  <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-stone-600">
                    <span className="font-mono text-sm font-bold text-stone-900 tabular-nums">
                      מק״ט {product.sku}
                    </span>
                    <span>·</span>
                    <span>{product.category || "חומרי בניין"}</span>
                    <span>·</span>
                    <span className="tabular-nums">
                      אריזה: {calculation.primaryUnitWeightKg} ק״ג ({product.unit || "יח׳"})
                    </span>
                    {defaultProfile.standardNorm && (
                      <>
                        <span>·</span>
                        <span className="inline-flex items-center gap-1 font-semibold text-stone-800">
                          <Award className="w-3.5 h-3.5 text-emerald-700" />
                          תקן: {defaultProfile.standardNorm}
                        </span>
                      </>
                    )}
                  </div>

                  <h1 className="text-xl sm:text-2xl font-bold text-stone-900 leading-snug">
                    {product.name}
                  </h1>

                  <p className="text-sm text-stone-600 leading-relaxed">
                    {product.technicalInfo || defaultProfile.applicationNote}
                  </p>

                  {/* Key Technical Metrics Row */}
                  {(enrichedSpec?.dilutionRatio ||
                    enrichedSpec?.dryingTime ||
                    enrichedSpec?.manufacturer) && (
                    <div className="pt-2 grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs">
                      {enrichedSpec?.dilutionRatio && (
                        <div className="bg-stone-50 border border-stone-200 rounded-xl px-3 py-2 flex items-center gap-2">
                          <Droplets className="w-4 h-4 text-sky-700 shrink-0" />
                          <div>
                            <span className="text-stone-500 block">יחס דילול / ערבוב</span>
                            <span className="font-semibold text-stone-900">
                              {enrichedSpec.dilutionRatio}
                            </span>
                          </div>
                        </div>
                      )}
                      {enrichedSpec?.dryingTime && (
                        <div className="bg-stone-50 border border-stone-200 rounded-xl px-3 py-2 flex items-center gap-2">
                          <Clock className="w-4 h-4 text-amber-700 shrink-0" />
                          <div>
                            <span className="text-stone-500 block">זמני ייבוש</span>
                            <span className="font-semibold text-stone-900">
                              {enrichedSpec.dryingTime}
                            </span>
                          </div>
                        </div>
                      )}
                    </div>
                  )}
                </div>

                <div className="pt-3 border-t border-stone-100 flex flex-wrap items-end justify-between gap-3">
                  <div>
                    {displayPrice != null ? (
                      <div className="flex items-baseline gap-2">
                        <span className="text-2xl font-bold text-stone-900 font-mono tabular-nums">
                          ₪{displayPrice.toLocaleString("he-IL")}
                        </span>
                        <span className="text-xs text-stone-500">
                          ל{product.unit || "יח׳"} (לפני מע״מ)
                        </span>
                      </div>
                    ) : (
                      <span className="text-sm font-medium text-stone-600">
                        מחיר מעודכן יופק בדלפק לפי מק״ט {product.sku}
                      </span>
                    )}
                    {product.warehouse && (
                      <p className="text-xs text-stone-500 mt-0.5">
                        זמין במחסן: {product.warehouse}
                      </p>
                    )}
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() => runEnrichmentLookup(true)}
                      disabled={isEnriching}
                      className="min-h-[40px] px-3 rounded-xl border border-stone-200 bg-white hover:bg-stone-100 text-stone-800 text-xs font-semibold inline-flex items-center gap-1.5 transition-colors cursor-pointer"
                    >
                      <Globe className="w-3.5 h-3.5 text-sky-700" />
                      <span>{isEnriching ? "מחפש מפרט..." : "השלם מפרט יצרן מהרשת"}</span>
                    </button>

                    {product.techUrl && (
                      <a
                        href={product.techUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="min-h-[40px] px-3.5 rounded-xl border border-stone-200 bg-stone-50 hover:bg-stone-100 text-stone-800 text-xs font-semibold inline-flex items-center gap-1.5 transition-colors"
                      >
                        <FileText className="w-4 h-4 text-emerald-700" />
                        <span>מפרט יצרן</span>
                        <ExternalLink className="w-3.5 h-3.5 text-stone-400" />
                      </a>
                    )}
                  </div>
                </div>
              </div>
            </div>
          </section>

          {/* Service Rep PIN-Protected Layer (Upsell + Failure Prevention + Edit/Approve) */}
          {isRepMode && (
            <section className="bg-amber-50/60 border border-amber-300 rounded-2xl p-5 sm:p-6 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-amber-200 pb-3">
                <div className="flex items-center gap-2">
                  <TrendingUp className="w-5 h-5 text-amber-800" />
                  <div>
                    <h2 className="text-sm sm:text-base font-bold text-amber-950">
                      תצוגת נציג שירות (מצב PIN מאומת)
                    </h2>
                    <p className="text-xs text-amber-800">
                      טיפים להגדלת סל (Upsell), מניעת כשלי יישום ואישור מפרטים למאגר הקבוע
                    </p>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => (isEditingSpec ? setIsEditingSpec(false) : openRepEditor())}
                  className="min-h-[38px] px-3.5 rounded-xl bg-white border border-amber-300 hover:bg-amber-100 text-amber-950 text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <Edit3 className="w-3.5 h-3.5" />
                  <span>{isEditingSpec ? "סגור עריכה" : "ערוך ואשר נתוני מפרט"}</span>
                </button>
              </div>

              {isEditingSpec ? (
                <form onSubmit={handleSaveRepApproval} className="bg-white rounded-xl border border-amber-200 p-4 space-y-3">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                    <div>
                      <label className="font-bold text-stone-700 block mb-1">
                        צריכה למ״ר (ק״ג למ״ר לשכבה)
                      </label>
                      <input
                        type="number"
                        step="0.05"
                        value={editCoverageKg}
                        onChange={(e) => setEditCoverageKg(e.target.value)}
                        placeholder="לדוגמה: 1.5"
                        className="w-full min-h-[40px] px-3 rounded-lg border border-stone-200 font-mono"
                      />
                    </div>
                    <div>
                      <label className="font-bold text-stone-700 block mb-1">
                        משקל אריזה מאושר (ק״ג)
                      </label>
                      <input
                        type="number"
                        step="0.1"
                        value={editWeightKg}
                        onChange={(e) => setEditWeightKg(e.target.value)}
                        placeholder="לדוגמה: 25"
                        className="w-full min-h-[40px] px-3 rounded-lg border border-stone-200 font-mono"
                      />
                    </div>
                    <div>
                      <label className="font-bold text-stone-700 block mb-1">יחס דילול / ערבוב</label>
                      <input
                        type="text"
                        value={editDilution}
                        onChange={(e) => setEditDilution(e.target.value)}
                        placeholder="לדוגמה: 6 ליטר מים לשק 25 ק״ג"
                        className="w-full min-h-[40px] px-3 rounded-lg border border-stone-200"
                      />
                    </div>
                    <div>
                      <label className="font-bold text-stone-700 block mb-1">זמני ייבוש</label>
                      <input
                        type="text"
                        value={editDrying}
                        onChange={(e) => setEditDrying(e.target.value)}
                        placeholder="לדוגמה: 4-6 שעות בין שכבות"
                        className="w-full min-h-[40px] px-3 rounded-lg border border-stone-200"
                      />
                    </div>
                    <div className="sm:col-span-2">
                      <label className="font-bold text-stone-700 block mb-1">תקן מוצר רשמי</label>
                      <input
                        type="text"
                        value={editNorm}
                        onChange={(e) => setEditNorm(e.target.value)}
                        placeholder="לדוגמה: ת״י 4004 C2TE-S1"
                        className="w-full min-h-[40px] px-3 rounded-lg border border-stone-200"
                      />
                    </div>
                  </div>
                  <div className="flex justify-end gap-2">
                    <button
                      type="submit"
                      disabled={isSavingRepSpec}
                      className="min-h-[40px] px-4 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
                    >
                      <Save className="w-3.5 h-3.5" />
                      <span>{isSavingRepSpec ? "שומר..." : "אשר ושמור למאגר הקבוע"}</span>
                    </button>
                  </div>
                </form>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
                  <div className="bg-white rounded-xl border border-amber-200/80 p-3.5 space-y-2">
                    <h3 className="font-bold text-emerald-900 flex items-center gap-1.5">
                      <TrendingUp className="w-4 h-4 text-emerald-700" />
                      המלצות מכירה והגדלת סל (Upsell)
                    </h3>
                    <ul className="space-y-1.5 text-stone-700 list-disc pr-4">
                      {defaultProfile.repUpsellTips.map((tip, i) => (
                        <li key={i}>{tip}</li>
                      ))}
                    </ul>
                  </div>

                  <div className="bg-white rounded-xl border border-amber-200/80 p-3.5 space-y-2">
                    <h3 className="font-bold text-red-900 flex items-center gap-1.5">
                      <ShieldAlert className="w-4 h-4 text-red-700" />
                      דגשים למניעת כשלי יישום ותלונות
                    </h3>
                    <ul className="space-y-1.5 text-stone-700 list-disc pr-4">
                      {defaultProfile.repFailurePreventionTips.map((tip, i) => (
                        <li key={i}>{tip}</li>
                      ))}
                    </ul>
                  </div>
                </div>
              )}
            </section>
          )}

          {/* Short Structured Application Guide (Prep -> Application -> Drying & Safety) */}
          <section className="bg-white border border-stone-200 rounded-2xl p-5 sm:p-6 space-y-5">
            <div className="flex items-center justify-between gap-2 border-b border-stone-100 pb-3">
              <div className="flex items-center gap-2">
                <Wrench className="w-4 h-4 text-emerald-700" />
                <h2 className="text-base font-bold text-stone-900">
                  מדריך יישום מקוצר: תשתית, ביצוע וזמני ייבוש
                </h2>
              </div>
              {isLoadingDossier && (
                <span className="text-xs text-stone-500">טוען נתוני מערכת...</span>
              )}
            </div>

            {/* 1. Substrate Prep */}
            <div className="space-y-2">
              <h3 className="text-xs font-bold text-stone-700 flex items-center gap-1.5">
                <Layers className="w-3.5 h-3.5 text-emerald-700" />
                שלב 1 · הכנת תשתית
              </h3>
              <ul className="space-y-1.5 text-sm text-stone-700 bg-stone-50 border border-stone-200/80 rounded-xl p-3.5">
                {substratePrepSteps.map((s, idx) => (
                  <li key={idx} className="flex items-start gap-2">
                    <CheckCircle2 className="w-4 h-4 text-emerald-700 shrink-0 mt-0.5" />
                    <span>{s}</span>
                  </li>
                ))}
              </ul>
            </div>

            {/* 2. Application Steps */}
            <div className="space-y-2">
              <h3 className="text-xs font-bold text-stone-700">שלב 2 · יישום העבודה</h3>
              {matchedSpecSteps.length > 0 ? (
                <ol className="space-y-2.5">
                  {matchedSpecSteps.map((step, idx) => (
                    <li key={idx} className="flex items-start gap-3 text-sm text-stone-700 leading-relaxed">
                      <span className="w-6 h-6 rounded-lg bg-stone-100 border border-stone-200 text-stone-800 font-mono text-xs font-bold flex items-center justify-center shrink-0 mt-0.5 tabular-nums">
                        {idx + 1}
                      </span>
                      <span>{step}</span>
                    </li>
                  ))}
                </ol>
              ) : (
                <p className="text-sm text-stone-700 leading-relaxed">
                  {defaultProfile.applicationNote}
                </p>
              )}
            </div>

            {/* 3. Drying Times & Safety */}
            {(enrichedSpec?.dryingTime || matchedSafetyNotes.length > 0) && (
              <div className="rounded-xl bg-amber-50/70 border border-amber-200 p-4 space-y-1.5">
                <div className="flex items-center gap-2 text-xs font-bold text-amber-900">
                  <ShieldAlert className="w-4 h-4 text-amber-700" />
                  <span>זמני ייבוש ודגשי בטיחות בשטח</span>
                </div>
                {enrichedSpec?.dryingTime && (
                  <p className="text-xs font-semibold text-amber-950">
                    זמן ייבוש: {enrichedSpec.dryingTime}
                  </p>
                )}
                {matchedSafetyNotes.length > 0 && (
                  <ul className="space-y-1 text-xs text-amber-950/90 list-disc pr-5">
                    {matchedSafetyNotes.map((note, idx) => (
                      <li key={idx}>{note}</li>
                    ))}
                  </ul>
                )}
              </div>
            )}

            {/* Verified Manufacturer Web Grounding Sources */}
            {enrichedSpec?.groundingSources && enrichedSpec.groundingSources.length > 0 && (
              <div className="pt-2 border-t border-stone-100 space-y-1.5">
                <span className="text-xs font-bold text-stone-700 block">
                  מקורות יצרן מאומתים מהרשת:
                </span>
                <div className="flex flex-wrap gap-2">
                  {enrichedSpec.groundingSources.map((src, idx) => (
                    <a
                      key={idx}
                      href={src.uri}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="text-xs text-sky-800 hover:underline inline-flex items-center gap-1 bg-sky-50 border border-sky-200 rounded-lg px-2.5 py-1"
                    >
                      <span className="truncate max-w-[220px]">{src.title}</span>
                      <ExternalLink className="w-3 h-3 shrink-0" />
                    </a>
                  ))}
                </div>
              </div>
            )}

            {/* Marketing Value Points for End Customer */}
            <div className="pt-2 border-t border-stone-100 space-y-2">
              <div className="flex items-center gap-2 text-xs font-bold text-stone-800">
                <Sparkles className="w-4 h-4 text-emerald-700" />
                <span>יתרונות עיקריים ובחירה מקצועית</span>
              </div>
              <ul className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                {defaultProfile.marketingPoints.map((pt, idx) => (
                  <li
                    key={idx}
                    className="flex items-start gap-2 text-xs text-stone-700 bg-stone-50 border border-stone-200/80 rounded-xl p-3"
                  >
                    <CheckCircle2 className="w-4 h-4 text-emerald-700 shrink-0 mt-0.5" />
                    <span>{pt}</span>
                  </li>
                ))}
              </ul>
            </div>
          </section>

          {/* Embedded Training / Product Video */}
          {primaryVideo && (
            <section className="bg-white border border-stone-200 rounded-2xl p-5 sm:p-6">
              <h2 className="text-base font-bold text-stone-900 mb-3">
                הדרכת וידאו ליישום נכון
              </h2>
              {youtubeId ? (
                <YouTubeEmbed videoId={youtubeId} url={primaryVideo.url} title={primaryVideo.title} />
              ) : (
                <ProductVideoEmbed url={primaryVideo.url} title={primaryVideo.title} />
              )}
            </section>
          )}
        </div>

        {/* Left Column (5 cols): Smart m² / L×W Quantity Calculator & Total Weight */}
        <aside className="lg:col-span-5 space-y-5 lg:sticky lg:top-20">
          <section className="bg-white border border-stone-200 rounded-2xl p-5 sm:p-6 space-y-5">
            <div className="flex items-center justify-between gap-2 border-b border-stone-100 pb-3">
              <div className="flex items-center gap-2">
                <Calculator className="w-5 h-5 text-emerald-700" />
                <div>
                  <h2 className="text-base font-bold text-stone-900">
                    מחשבון כמויות חכם למ״ר ומשקל הובלה
                  </h2>
                  <p className="text-xs text-stone-500">{calculation.profile.label}</p>
                </div>
              </div>
            </div>

            {/* Input Mode Switch: Direct m² vs Length × Width */}
            <div className="grid grid-cols-2 gap-1.5 bg-stone-100 p-1 rounded-xl border border-stone-200">
              <button
                type="button"
                onClick={() => setAreaInputMode("direct")}
                className={cn(
                  "min-h-[38px] rounded-lg text-xs font-bold transition-colors cursor-pointer",
                  areaInputMode === "direct"
                    ? "bg-white text-stone-900 shadow-2xs"
                    : "text-stone-600 hover:text-stone-900"
                )}
              >
                שטח ישיר (מ״ר)
              </button>
              <button
                type="button"
                onClick={() => setAreaInputMode("dimensions")}
                className={cn(
                  "min-h-[38px] rounded-lg text-xs font-bold inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer",
                  areaInputMode === "dimensions"
                    ? "bg-white text-stone-900 shadow-2xs"
                    : "text-stone-600 hover:text-stone-900"
                )}
              >
                <Ruler className="w-3.5 h-3.5 text-emerald-700" />
                <span>אורך × רוחב</span>
              </button>
            </div>

            {areaInputMode === "direct" ? (
              <div className="space-y-2">
                <div className="flex items-center justify-between text-xs font-semibold text-stone-700">
                  <label htmlFor="kiosk-area-input">שטח עבודה נדרש (מ״ר)</label>
                  <span className="font-mono tabular-nums text-stone-900 font-bold">
                    {effectiveAreaSqm} מ״ר
                  </span>
                </div>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setAreaSqm((prev) => Math.max(1, prev - 5))}
                    className="min-h-[44px] min-w-[44px] rounded-xl border border-stone-200 bg-stone-50 hover:bg-stone-100 flex items-center justify-center text-stone-800 cursor-pointer"
                    aria-label="הפחת 5 מ״ר"
                  >
                    <Minus className="w-4 h-4" />
                  </button>
                  <input
                    id="kiosk-area-input"
                    type="number"
                    min={1}
                    max={5000}
                    value={areaSqm}
                    onChange={(e) => setAreaSqm(Math.max(1, Number(e.target.value) || 1))}
                    className="flex-1 min-h-[44px] text-center font-mono tabular-nums text-lg font-bold text-stone-900 border border-stone-200 rounded-xl bg-white focus:outline-none focus:ring-2 focus:ring-emerald-600/30"
                  />
                  <button
                    type="button"
                    onClick={() => setAreaSqm((prev) => Math.min(5000, prev + 5))}
                    className="min-h-[44px] min-w-[44px] rounded-xl border border-stone-200 bg-stone-50 hover:bg-stone-100 flex items-center justify-center text-stone-800 cursor-pointer"
                    aria-label="הוסף 5 מ״ר"
                  >
                    <Plus className="w-4 h-4" />
                  </button>
                </div>

                <div className="grid grid-cols-4 gap-1.5 pt-1">
                  {[10, 25, 50, 100].map((preset) => (
                    <button
                      key={preset}
                      type="button"
                      onClick={() => setAreaSqm(preset)}
                      className={cn(
                        "min-h-[36px] rounded-lg text-xs font-mono tabular-nums font-semibold border transition-colors cursor-pointer",
                        areaSqm === preset
                          ? "bg-stone-900 text-white border-stone-900"
                          : "bg-stone-50 text-stone-700 border-stone-200 hover:bg-stone-100"
                      )}
                    >
                      {preset} מ״ר
                    </button>
                  ))}
                </div>
              </div>
            ) : (
              <div className="space-y-2">
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="text-xs font-semibold text-stone-700 block mb-1">
                      אורך (מטר)
                    </label>
                    <input
                      type="number"
                      step="0.5"
                      min={0.5}
                      value={lengthM}
                      onChange={(e) => setLengthM(Math.max(0.5, Number(e.target.value) || 0.5))}
                      className="w-full min-h-[44px] text-center font-mono tabular-nums text-base font-bold border border-stone-200 rounded-xl bg-white"
                    />
                  </div>
                  <div>
                    <label className="text-xs font-semibold text-stone-700 block mb-1">
                      רוחב (מטר)
                    </label>
                    <input
                      type="number"
                      step="0.5"
                      min={0.5}
                      value={widthM}
                      onChange={(e) => setWidthM(Math.max(0.5, Number(e.target.value) || 0.5))}
                      className="w-full min-h-[44px] text-center font-mono tabular-nums text-base font-bold border border-stone-200 rounded-xl bg-white"
                    />
                  </div>
                </div>
                <p className="text-xs text-stone-600 text-center font-mono tabular-nums">
                  שטח מחושב: {lengthM} × {widthM} ={" "}
                  <strong className="text-stone-900">{effectiveAreaSqm} מ״ר</strong>
                </p>
              </div>
            )}

            {/* Coats & Waste Controls */}
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <span className="text-xs font-semibold text-stone-700 block">שכבות יישום</span>
                <div className="grid grid-cols-3 gap-1">
                  {[1, 2, 3].map((c) => (
                    <button
                      key={c}
                      type="button"
                      onClick={() => setCoats(c)}
                      className={cn(
                        "min-h-[40px] rounded-lg text-xs font-mono tabular-nums font-semibold border cursor-pointer",
                        coats === c
                          ? "bg-emerald-700 text-white border-emerald-700"
                          : "bg-stone-50 text-stone-700 border-stone-200 hover:bg-stone-100"
                      )}
                    >
                      {c}
                    </button>
                  ))}
                </div>
              </div>

              <div className="space-y-1.5">
                <span className="text-xs font-semibold text-stone-700 block">תוספת פחת</span>
                <div className="grid grid-cols-3 gap-1">
                  {[5, 10, 15].map((w) => (
                    <button
                      key={w}
                      type="button"
                      onClick={() => setWastePercent(w)}
                      className={cn(
                        "min-h-[40px] rounded-lg text-xs font-mono tabular-nums font-semibold border cursor-pointer",
                        wastePercent === w
                          ? "bg-emerald-700 text-white border-emerald-700"
                          : "bg-stone-50 text-stone-700 border-stone-200 hover:bg-stone-100"
                      )}
                    >
                      {w}%
                    </button>
                  ))}
                </div>
              </div>
            </div>

            {/* Primary Result + Total Shipping Weight Box */}
            <div className="rounded-xl bg-stone-50 border border-stone-200 p-4 space-y-2.5">
              <div className="flex items-baseline justify-between gap-2">
                <span className="text-xs font-semibold text-stone-600">אריזות שלמות למוצר:</span>
                <span className="text-2xl font-bold font-mono tabular-nums text-emerald-800">
                  {calculation.primaryUnits} {calculation.profile.unitLabel}
                </span>
              </div>

              <div className="text-xs text-stone-600 space-y-0.5 tabular-nums">
                <p>דרישה מחושבת: {calculation.netRequirementLabel}</p>
                <p>אספקה מעוגלת מעלה: {calculation.totalPackageMeasureLabel}</p>
              </div>

              <div className="pt-2 border-t border-stone-200/80 flex items-center justify-between text-xs font-bold text-stone-900 tabular-nums">
                <span className="inline-flex items-center gap-1.5">
                  <Scale className="w-4 h-4 text-emerald-700" />
                  <span>משקל כולל של הסל להובלה:</span>
                </span>
                <span className="font-mono text-sm">
                  {selectedSystemTotalWeightKg.toLocaleString("he-IL")} ק״ג
                </span>
              </div>

              {displayPrice != null && (
                <div className="flex items-center justify-between text-xs font-semibold text-stone-700 tabular-nums">
                  <span>עלות משוערת למוצר ראשי (לפני מע״מ):</span>
                  <span className="font-mono text-sm text-stone-900">
                    ₪{(displayPrice * calculation.primaryUnits).toLocaleString("he-IL")}
                  </span>
                </div>
              )}
            </div>

            {/* Calculated Complementary Products (Full System Basket) */}
            {calculation.complementary.length > 0 && (
              <div className="space-y-2.5">
                <span className="text-xs font-bold text-stone-800 flex items-center gap-1.5">
                  <Package className="w-4 h-4 text-emerald-700" />
                  סל מערכת מלא — מוצרים משלימים ל-{effectiveAreaSqm} מ״ר
                </span>

                <div className="space-y-2">
                  {calculation.complementary.map((comp) => {
                    const checked = Boolean(selectedComplementarySkus[comp.product.sku])
                    return (
                      <div
                        key={comp.product.sku}
                        className={cn(
                          "rounded-xl border p-3 transition-colors",
                          checked
                            ? "bg-white border-emerald-600/40"
                            : "bg-stone-50 border-stone-200 opacity-75"
                        )}
                      >
                        <div className="flex items-start justify-between gap-2">
                          <label className="flex items-start gap-2.5 cursor-pointer flex-1 min-w-0">
                            <input
                              type="checkbox"
                              checked={checked}
                              onChange={() =>
                                setSelectedComplementarySkus((prev) => ({
                                  ...prev,
                                  [comp.product.sku]: !prev[comp.product.sku],
                                }))
                              }
                              className="mt-1 w-4 h-4 accent-emerald-700 rounded cursor-pointer"
                            />
                            <div className="min-w-0">
                              <button
                                type="button"
                                onClick={() => onSelectProduct(comp.product)}
                                className="text-xs font-bold text-stone-900 hover:text-emerald-800 text-right truncate block w-full cursor-pointer"
                              >
                                {comp.product.name}
                              </button>
                              <p className="text-[11px] text-stone-500 font-mono tabular-nums">
                                מק״ט {comp.product.sku} · {comp.rationale} · {comp.totalWeightKg} ק״ג
                              </p>
                            </div>
                          </label>

                          <span className="text-xs font-bold font-mono tabular-nums text-stone-900 shrink-0">
                            {comp.recommendedUnits} {comp.product.unit || "יח׳"}
                          </span>
                        </div>
                      </div>
                    )
                  })}
                </div>
              </div>
            )}

            {/* Primary Actions */}
            <div className="space-y-2 pt-1">
              <button
                type="button"
                onClick={() => onAddItemsToOrder(buildCalculatedOrderItems(true))}
                className="w-full min-h-[48px] px-4 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white text-sm font-bold flex items-center justify-center gap-2 transition-colors cursor-pointer"
              >
                <Plus className="w-4 h-4" />
                <span>
                  הוסף סל מלא לרשימה (
                  {1 +
                    calculation.complementary.filter((c) => selectedComplementarySkus[c.product.sku])
                      .length}{" "}
                  פריטים · {selectedSystemTotalWeightKg} ק״ג)
                </span>
              </button>

              <button
                type="button"
                onClick={() => onQuickWhatsAppShare(buildCalculatedOrderItems(true))}
                className="w-full min-h-[44px] px-4 rounded-xl bg-white border border-stone-300 hover:bg-stone-100 text-stone-900 text-xs font-bold flex items-center justify-center gap-2 transition-colors cursor-pointer"
              >
                <MessageSquare className="w-4 h-4 text-emerald-700" />
                <span>שלח רשימה מוכנה לוואטסאפ שלי</span>
              </button>
            </div>
          </section>
        </aside>
      </div>
    </div>
  )
}
