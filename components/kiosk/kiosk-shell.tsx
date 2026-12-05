"use client"

import React, { useState, useEffect, useCallback, useRef } from "react"
import Link from "next/link"
import {
  BookOpen,
  Calculator,
  FileText,
  Globe,
  Headset,
  Lock,
  LockOpen,
  MessageSquare,
  Mic,
  MicOff,
  PackageCheck,
  Plus,
  Search,
  ShoppingBag,
  Sparkles,
  Video,
  X,
  Zap,
} from "lucide-react"
import { toast } from "sonner"
import { cn } from "@/lib/utils"
import { useVoiceInput } from "@/hooks/use-voice-input"
import {
  generateKioskTicketCode,
  resolveUnitWeightKg,
  type KioskOrderItem,
} from "@/lib/kiosk-calculator"
import {
  DATA_SOURCE_CONFIG,
  saveCachedSpec,
  searchSabanCatalog,
  type CacheSourceType,
} from "@/lib/dataService"
import type {
  CounterPresentationCard,
  CounterProductCard,
  CounterSpecCard,
  CounterVideoCard,
} from "@/lib/types/counter-coaching"
import { KioskProductDetail } from "./kiosk-product-detail"
import { KioskOrderDrawer } from "./kiosk-order-drawer"
import { KioskSpecialistChat } from "./kiosk-specialist-chat"
import { KioskMethodologyPanel } from "./kiosk-methodology-panel"

const DEFAULT_FALLBACK_IMG = "/products/default-building-material.svg"
const ORDER_STORAGE_KEY = "saban_kiosk_order_items"
const TICKET_STORAGE_KEY = "saban_kiosk_ticket_code"
const SESSION_STORAGE_KEY = "saban_kiosk_session_id"
const REP_MODE_STORAGE_KEY = "saban_kiosk_rep_mode"

const QUICK_PROMPTS = [
  { label: "איטום גג מרוצף", query: "איטום גג סיקה 107" },
  { label: "הדבקת גרניט פורצלן 120x60", query: "דבק פורצלן 109" },
  { label: "לוח גבס ירוק למקלחת", query: "לוח גבס ירוק 260" },
  { label: "טיח תרמי ומיישר", query: "טיח תרמי" },
  { label: "בטון, מלט וברזל", query: "מלט בטון רשת ברזל" },
]

export function KioskShell() {
  const [activeTab, setActiveTab] = useState<"catalog" | "methodology">("catalog")
  const [queryText, setQueryText] = useState("")
  const [submittedQuery, setSubmittedQuery] = useState("")
  const [selectedCategory, setSelectedCategory] = useState("all")
  const [categories, setCategories] = useState<string[]>([])
  const [totalCatalogCount, setTotalCatalogCount] = useState<number>(0)
  const [cacheSource, setCacheSource] = useState<CacheSourceType>("dictionary")

  const [products, setProducts] = useState<CounterProductCard[]>([])
  const [specs, setSpecs] = useState<CounterSpecCard[]>([])
  const [videos, setVideos] = useState<CounterVideoCard[]>([])
  const [presentations, setPresentations] = useState<CounterPresentationCard[]>([])
  const [complementaryProducts, setComplementaryProducts] = useState<CounterProductCard[]>([])
  const [isLoading, setIsLoading] = useState(true)

  // PIN-Protected Service Rep Mode
  const [isRepMode, setIsRepMode] = useState(false)
  const [isPinModalOpen, setIsPinModalOpen] = useState(false)
  const [pinInput, setPinInput] = useState("")
  const [pinError, setPinError] = useState("")

  // Selected product dossier view
  const [selectedProduct, setSelectedProduct] = useState<CounterProductCard | null>(null)
  const [productDossier, setProductDossier] = useState<{
    specs: CounterSpecCard[]
    videos: CounterVideoCard[]
    presentations: CounterPresentationCard[]
    complementaryProducts: CounterProductCard[]
  } | null>(null)
  const [isLoadingDossier, setIsLoadingDossier] = useState(false)

  // Persistent Order List & Ticket Code
  const [orderItems, setOrderItems] = useState<KioskOrderItem[]>([])
  const [ticketCode, setTicketCode] = useState<string>("K-1042")
  const [kioskSessionId, setKioskSessionId] = useState<string>("kiosk_default")
  const [isOrderDrawerOpen, setIsOrderDrawerOpen] = useState(false)

  // Real-time human specialist chat
  const [isSpecialistOpen, setIsSpecialistOpen] = useState(false)
  const [specialistDraft, setSpecialistDraft] = useState("")
  const [specialistAreaSqm, setSpecialistAreaSqm] = useState<number | undefined>(undefined)

  // Load persisted kiosk state
  useEffect(() => {
    try {
      const savedOrder = localStorage.getItem(ORDER_STORAGE_KEY)
      if (savedOrder) {
        const parsed = JSON.parse(savedOrder)
        if (Array.isArray(parsed)) setOrderItems(parsed)
      }

      let savedTicket = localStorage.getItem(TICKET_STORAGE_KEY)
      if (!savedTicket) {
        savedTicket = generateKioskTicketCode()
        localStorage.setItem(TICKET_STORAGE_KEY, savedTicket)
      }
      setTicketCode(savedTicket)

      let savedSession = localStorage.getItem(SESSION_STORAGE_KEY)
      if (!savedSession) {
        savedSession = `kiosk_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`
        localStorage.setItem(SESSION_STORAGE_KEY, savedSession)
      }
      setKioskSessionId(savedSession)

      if (sessionStorage.getItem(REP_MODE_STORAGE_KEY) === "true") {
        setIsRepMode(true)
      }
    } catch {
      // Ignore storage access errors
    }
  }, [])

  useEffect(() => {
    try {
      localStorage.setItem(ORDER_STORAGE_KEY, JSON.stringify(orderItems))
    } catch {
      // Ignore storage errors
    }
  }, [orderItems])

  const fetchCatalog = useCallback(async (q: string, category: string) => {
    setIsLoading(true)
    try {
      const payload = await searchSabanCatalog({
        query: q,
        category,
        limit: 18,
      })
      setProducts(payload.products || [])
      setSpecs(payload.specs || [])
      setVideos(payload.videos || [])
      setPresentations(payload.presentations || [])
      setComplementaryProducts(payload.complementaryProducts || [])
      if (Array.isArray(payload.categories)) setCategories(payload.categories)
      if (typeof payload.totalCatalogCount === "number") {
        setTotalCatalogCount(payload.totalCatalogCount)
      }
      setCacheSource(payload.source)
    } catch (err) {
      console.error("Failed loading kiosk catalog:", err)
      toast.error("שגיאה בטעינת מילון המוצרים של סבן")
    } finally {
      setIsLoading(false)
    }
  }, [])

  useEffect(() => {
    fetchCatalog(submittedQuery, selectedCategory)
  }, [fetchCatalog, submittedQuery, selectedCategory])

  // Voice input integration for hands-free branch search (Hebrew & Arabic)
  const triggerSearchRef = useRef<(q: string) => void>(() => {})
  triggerSearchRef.current = (q: string) => {
    setActiveTab("catalog")
    setSelectedProduct(null)
    setSubmittedQuery(q.trim())
  }

  const {
    language: voiceLang,
    languageMeta: voiceLangMeta,
    isListening,
    isTranscribing,
    interimText,
    toggleListening,
    toggleLanguage,
    resetSession: resetVoiceSession,
  } = useVoiceInput({
    currentValue: queryText,
    onTranscriptChange: (next) => setQueryText(next),
    onAutoSend: (finalText) => triggerSearchRef.current(finalText),
  })

  const handleSearchSubmit = (e?: React.FormEvent) => {
    e?.preventDefault()
    if (isListening) resetVoiceSession()
    setActiveTab("catalog")
    setSelectedProduct(null)
    setSubmittedQuery(queryText.trim())
  }

  const handleToggleRepMode = () => {
    if (isRepMode) {
      setIsRepMode(false)
      try {
        sessionStorage.removeItem(REP_MODE_STORAGE_KEY)
      } catch {}
      toast.info("חזרת למצב קיוסק לקוח")
    } else {
      setPinInput("")
      setPinError("")
      setIsPinModalOpen(true)
    }
  }

  const handleSubmitPin = (e: React.FormEvent) => {
    e.preventDefault()
    if (pinInput.trim() === DATA_SOURCE_CONFIG.SERVICE_REP_PIN) {
      setIsRepMode(true)
      setIsPinModalOpen(false)
      setPinError("")
      try {
        sessionStorage.setItem(REP_MODE_STORAGE_KEY, "true")
      } catch {}
      toast.success("מצב נציג שירות הופעל (תצוגת Upsell ועריכת מפרטים זמינה)")
    } else {
      setPinError("קוד PIN שגוי (קוד ברירת מחדל: 1234)")
    }
  }

  const handleOpenProductDossier = async (product: CounterProductCard) => {
    setActiveTab("catalog")
    setSelectedProduct(product)
    setProductDossier(null)
    setIsLoadingDossier(true)

    try {
      const res = await fetch(`/api/saban-dictionary?sku=${encodeURIComponent(product.sku)}`)
      const data = await res.json()
      if (res.ok && data.success) {
        if (data.enrichedSpec) {
          await saveCachedSpec(data.enrichedSpec)
        }
        setProductDossier({
          specs: data.specs || [],
          videos: data.videos || [],
          presentations: data.presentations || [],
          complementaryProducts: data.complementaryProducts || [],
        })
      }
    } catch {
      // Fall back to existing search-level specs
    } finally {
      setIsLoadingDossier(false)
    }
  }

  const addItemsToOrder = useCallback((incoming: KioskOrderItem[]) => {
    setOrderItems((prev) => {
      const next = [...prev]
      for (const item of incoming) {
        const idx = next.findIndex((x) => x.sku === item.sku)
        if (idx >= 0) {
          next[idx] = {
            ...next[idx],
            quantity: next[idx].quantity + item.quantity,
            ...(item.weightKg ? { weightKg: item.weightKg } : {}),
            ...(item.calculatedForSqm ? { calculatedForSqm: item.calculatedForSqm } : {}),
            ...(item.note ? { note: item.note } : {}),
          }
        } else {
          next.push(item)
        }
      }
      return next
    })
    toast.success(
      incoming.length > 1
        ? `נוספו ${incoming.length} פריטים לרשימה לדלפק`
        : `המוצר "${incoming[0]?.name}" נוסף לרשימה לדלפק`
    )
  }, [])

  const handleQuickAddSingle = (product: CounterProductCard) => {
    addItemsToOrder([
      {
        sku: product.sku,
        name: product.name,
        category: product.category,
        unit: product.unit || "אריזה",
        quantity: 1,
        weightKg: resolveUnitWeightKg(product),
        netPriceBeforeVat: product.netPriceBeforeVat ?? product.netPrice ?? null,
        netPrice: product.netPriceBeforeVat ?? product.netPrice ?? null,
        listPrice: product.listPrice,
        techUrl: product.techUrl,
      },
    ])
  }

  const handleQuickWhatsAppShare = (itemsToAdd: KioskOrderItem[]) => {
    addItemsToOrder(itemsToAdd)
    setIsOrderDrawerOpen(true)
  }

  const handleUpdateOrderQty = (sku: string, nextQty: number) => {
    if (nextQty <= 0) {
      setOrderItems((prev) => prev.filter((it) => it.sku !== sku))
      return
    }
    setOrderItems((prev) =>
      prev.map((it) => (it.sku === sku ? { ...it, quantity: nextQty } : it))
    )
  }

  const totalOrderUnits = orderItems.reduce((sum, item) => sum + item.quantity, 0)

  return (
    <div className="min-h-full bg-stone-50 text-stone-900 flex flex-col" dir="rtl">
      {/* Clean Single-Row 3-Zone Top Header */}
      <header className="sticky top-0 z-30 bg-white border-b border-stone-200">
        <div className="max-w-7xl mx-auto h-16 px-4 sm:px-6 flex items-center justify-between gap-2.5">
          {/* Zone 1: Brand Identity */}
          <div className="flex items-center gap-3 min-w-0">
            <img
              src="/assets/noa-profile.png"
              alt="סבן חומרי בניין"
              className="w-9 h-9 rounded-full object-cover object-top border border-stone-200 shrink-0"
              referrerPolicy="no-referrer"
            />
            <div className="min-w-0 leading-tight">
              <span className="text-sm sm:text-base font-bold text-stone-900 block truncate">
                סבן חומרי בניין · עמדת קיוסק
              </span>
              <span className="text-[11px] text-stone-500 font-mono tabular-nums block truncate">
                {totalCatalogCount > 0 ? `${totalCatalogCount.toLocaleString("he-IL")} מק״טים מאומתים` : "מילון לוגיסטי חי"} · {isRepMode ? "מצב נציג פעיל" : `פנייה ${ticketCode}`}
              </span>
            </div>
          </div>

          {/* Zone 2: Primary Mode Tabs */}
          <nav className="hidden md:flex items-center gap-1 bg-stone-100 p-1 rounded-xl border border-stone-200">
            <button
              type="button"
              onClick={() => setActiveTab("catalog")}
              className={cn(
                "min-h-[36px] px-3.5 rounded-lg text-xs font-bold transition-colors cursor-pointer",
                activeTab === "catalog"
                  ? "bg-white text-stone-900 shadow-2xs"
                  : "text-stone-600 hover:text-stone-900"
              )}
            >
              קטלוג, מפרטים וחישוב מ״ר
            </button>
            <button
              type="button"
              onClick={() => setActiveTab("methodology")}
              className={cn(
                "min-h-[36px] px-3.5 rounded-lg text-xs font-bold transition-colors cursor-pointer inline-flex items-center gap-1.5",
                activeTab === "methodology"
                  ? "bg-white text-stone-900 shadow-2xs"
                  : "text-stone-600 hover:text-stone-900"
              )}
            >
              <BookOpen className="w-3.5 h-3.5 text-emerald-700" />
              <span>מתודולוגיית הידע</span>
            </button>
          </nav>

          {/* Zone 3: PIN Rep Toggle, Specialist Chat, Order Drawer & Staff Link */}
          <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
            <button
              type="button"
              onClick={handleToggleRepMode}
              className={cn(
                "min-h-[44px] px-3 rounded-xl border text-xs font-bold inline-flex items-center gap-1.5 transition-colors cursor-pointer",
                isRepMode
                  ? "bg-amber-50 border-amber-300 text-amber-950"
                  : "bg-white border-stone-200 hover:bg-stone-100 text-stone-700"
              )}
              title="מעבר למצב נציג שירות (מוגן בקוד PIN)"
            >
              {isRepMode ? (
                <LockOpen className="w-4 h-4 text-amber-700 shrink-0" />
              ) : (
                <Lock className="w-4 h-4 text-stone-500 shrink-0" />
              )}
              <span className="hidden sm:inline">{isRepMode ? "נציג שירות" : "מצב נציג"}</span>
            </button>

            <button
              type="button"
              onClick={() => {
                setSpecialistDraft("")
                setSpecialistAreaSqm(undefined)
                setIsSpecialistOpen(true)
              }}
              className="min-h-[44px] px-3 rounded-xl bg-white border border-stone-200 hover:bg-stone-100 text-stone-900 text-xs font-bold inline-flex items-center gap-1.5 transition-colors cursor-pointer"
            >
              <Headset className="w-4 h-4 text-emerald-700 shrink-0" />
              <span className="hidden sm:inline">מומחה בזמן אמת</span>
            </button>

            <button
              type="button"
              onClick={() => setIsOrderDrawerOpen(true)}
              className="min-h-[44px] px-3.5 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-bold inline-flex items-center gap-2 transition-colors cursor-pointer"
            >
              <ShoppingBag className="w-4 h-4 shrink-0" />
              <span>רשימה לדלפק</span>
              <span className="font-mono tabular-nums bg-emerald-900/60 px-1.5 py-0.5 rounded-md">
                {totalOrderUnits}
              </span>
            </button>

            <Link
              href="/chat"
              className="hidden xl:inline-flex min-h-[44px] px-3 rounded-xl border border-stone-200 bg-stone-50 hover:bg-stone-100 text-stone-700 text-xs font-semibold items-center gap-1.5 transition-colors"
            >
              <MessageSquare className="w-3.5 h-3.5" />
              <span>נועה AI</span>
            </Link>
          </div>
        </div>
      </header>

      {/* Main Content Container */}
      <main className="flex-1 w-full max-w-7xl mx-auto px-4 sm:px-6 py-6 space-y-6">
        {/* Mobile Tab Switcher */}
        <div className="flex md:hidden items-center gap-2">
          <button
            type="button"
            onClick={() => setActiveTab("catalog")}
            className={cn(
              "flex-1 min-h-[44px] rounded-xl text-xs font-bold border cursor-pointer",
              activeTab === "catalog"
                ? "bg-stone-900 text-white border-stone-900"
                : "bg-white text-stone-700 border-stone-200"
            )}
          >
            קטלוג וחישוב מ״ר
          </button>
          <button
            type="button"
            onClick={() => setActiveTab("methodology")}
            className={cn(
              "flex-1 min-h-[44px] rounded-xl text-xs font-bold border cursor-pointer",
              activeTab === "methodology"
                ? "bg-stone-900 text-white border-stone-900"
                : "bg-white text-stone-700 border-stone-200"
            )}
          >
            מתודולוגיית הידע
          </button>
        </div>

        {activeTab === "methodology" ? (
          <KioskMethodologyPanel />
        ) : selectedProduct ? (
          <KioskProductDetail
            product={selectedProduct}
            specs={productDossier?.specs ?? specs}
            videos={productDossier?.videos ?? videos}
            presentations={productDossier?.presentations ?? presentations}
            complementaryProducts={productDossier?.complementaryProducts ?? complementaryProducts}
            isLoadingDossier={isLoadingDossier}
            isRepMode={isRepMode}
            onBack={() => setSelectedProduct(null)}
            onAddItemsToOrder={addItemsToOrder}
            onQuickWhatsAppShare={handleQuickWhatsAppShare}
            onAskHumanSpecialist={(ctx, area) => {
              setSpecialistDraft(ctx)
              setSpecialistAreaSqm(area)
              setIsSpecialistOpen(true)
            }}
            onSelectProduct={(nextProduct) => handleOpenProductDossier(nextProduct)}
          />
        ) : (
          <>
            {/* Focused Kiosk Hero Search Section */}
            <section className="bg-white border border-stone-200 rounded-2xl p-5 sm:p-7 space-y-5 relative">
              {/* Subtle Corner Cache Status Indicator */}
              <div className="flex items-center justify-between gap-2 text-xs text-stone-500">
                <span className="font-semibold text-stone-600">
                  מקור אמת: המילון הלוגיסטי המאומת של סבן
                </span>
                <span className="inline-flex items-center gap-1 font-medium text-stone-600">
                  {cacheSource === "ai_grounded" ? (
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

              <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4">
                <div className="space-y-1.5 max-w-2xl">
                  <h1 className="text-2xl sm:text-3xl font-bold text-stone-900 tracking-tight">
                    איתור חומרים, חישוב כמויות למ״ר והכנת הזמנה לדלפק
                  </h1>
                  <p className="text-sm text-stone-600 leading-relaxed">
                    חפשו בשפה טבעית או במק״ט — קבלו מוצר רשמי מסבן, מחשבון מ״ר כולל משקל להובלה, סל משלימים מלא ושליחה מהירה לוואטסאפ.
                  </p>
                </div>

                {/* Voice Language Toggle (Hebrew / Arabic) */}
                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={toggleLanguage}
                    className="min-h-[40px] px-3 rounded-xl border border-stone-200 bg-stone-50 hover:bg-stone-100 text-xs font-bold text-stone-800 cursor-pointer"
                    title="החלף שפת חיפוש קולי (עברית / ערבית)"
                  >
                    שפה קולית: {voiceLang === "he-IL" ? "עברית (עב)" : "العربية (عر)"}
                  </button>
                </div>
              </div>

              {/* Search Bar + Voice Trigger */}
              <form onSubmit={handleSearchSubmit} className="flex flex-col sm:flex-row gap-2.5">
                <div className="relative flex-1 flex items-center">
                  <Search className="w-5 h-5 text-stone-400 absolute right-4 pointer-events-none" />
                  <input
                    type="text"
                    value={queryText}
                    onChange={(e) => setQueryText(e.target.value)}
                    placeholder="חפשו מוצר, מק״ט או משימה (למשל: איטום גג מרוצף, הדבקת גרניט פורצלן 120x60...)"
                    className="w-full min-h-[52px] pr-12 pl-24 rounded-xl border border-stone-300 bg-stone-50/60 focus:bg-white text-base text-stone-900 placeholder:text-stone-400 focus:outline-none focus:ring-2 focus:ring-emerald-600/30"
                  />

                  <div className="absolute left-2 flex items-center gap-1">
                    {queryText && (
                      <button
                        type="button"
                        onClick={() => {
                          setQueryText("")
                          setSubmittedQuery("")
                        }}
                        className="min-h-[38px] min-w-[38px] rounded-lg text-stone-400 hover:text-stone-700 flex items-center justify-center cursor-pointer"
                        aria-label="נקה חיפוש"
                      >
                        <X className="w-4 h-4" />
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={toggleListening}
                      className={cn(
                        "min-h-[38px] px-3 rounded-lg border text-xs font-bold inline-flex items-center gap-1.5 transition-colors cursor-pointer",
                        isListening
                          ? "bg-red-600 border-red-600 text-white"
                          : "bg-white border-stone-200 hover:bg-stone-100 text-stone-800"
                      )}
                      aria-label={isListening ? "עצור חיפוש קולי" : "חיפוש קולי בעברית או ערבית"}
                    >
                      {isListening ? <MicOff className="w-4 h-4" /> : <Mic className="w-4 h-4 text-emerald-700" />}
                      <span>{isListening ? "עצור" : voiceLangMeta.shortLabel}</span>
                    </button>
                  </div>
                </div>

                <button
                  type="submit"
                  className="min-h-[52px] px-7 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white text-sm font-bold transition-colors cursor-pointer shrink-0"
                >
                  חפש מפרט ומוצרים
                </button>
              </form>

              {(isListening || isTranscribing) && (
                <div className="text-xs text-emerald-800 font-medium flex items-center gap-2">
                  <Mic className="w-3.5 h-3.5" />
                  <span>
                    {isTranscribing
                      ? "מתמלל הקלטה..."
                      : interimText || voiceLangMeta.listeningText}
                  </span>
                </div>
              )}

              {/* Quick Task Queries */}
              <div className="flex flex-wrap items-center gap-2 pt-1">
                <span className="text-xs font-semibold text-stone-500">חיפושים מהירים:</span>
                {QUICK_PROMPTS.map((item) => (
                  <button
                    key={item.label}
                    type="button"
                    onClick={() => {
                      setQueryText(item.query)
                      setSubmittedQuery(item.query)
                    }}
                    className="min-h-[36px] px-3 rounded-lg bg-stone-100 hover:bg-stone-200/80 text-stone-800 text-xs font-semibold transition-colors cursor-pointer"
                  >
                    {item.label}
                  </button>
                ))}
              </div>
            </section>

            {/* Category Filters Row */}
            {categories.length > 0 && (
              <div className="flex items-center gap-2 overflow-x-auto pb-1">
                <button
                  type="button"
                  onClick={() => setSelectedCategory("all")}
                  className={cn(
                    "min-h-[40px] px-3.5 rounded-xl text-xs font-bold border whitespace-nowrap transition-colors cursor-pointer",
                    selectedCategory === "all"
                      ? "bg-stone-900 text-white border-stone-900"
                      : "bg-white text-stone-700 border-stone-200 hover:bg-stone-100"
                  )}
                >
                  כל הקטגוריות
                </button>
                {categories.slice(0, 12).map((cat) => (
                  <button
                    key={cat}
                    type="button"
                    onClick={() => setSelectedCategory(cat)}
                    className={cn(
                      "min-h-[40px] px-3.5 rounded-xl text-xs font-bold border whitespace-nowrap transition-colors cursor-pointer",
                      selectedCategory === cat
                        ? "bg-stone-900 text-white border-stone-900"
                        : "bg-white text-stone-700 border-stone-200 hover:bg-stone-100"
                    )}
                  >
                    {cat}
                  </button>
                ))}
              </div>
            )}

            {/* Instant Search Technical Guidance Summary when query is active */}
            {submittedQuery && (specs.length > 0 || complementaryProducts.length > 0) && (
              <section className="bg-white border border-stone-200 rounded-2xl p-5 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <Sparkles className="w-4 h-4 text-emerald-700" />
                    <h2 className="text-sm sm:text-base font-bold text-stone-900">
                      מדריך מערכת והתאמות עבור &quot;{submittedQuery}&quot;
                    </h2>
                  </div>
                  <span className="text-xs text-stone-500">
                    לחצו על מוצר לפתיחת מחשבון מ״ר, משקל הובלה ומפרט יישום מלא
                  </span>
                </div>

                {specs[0] && (
                  <div className="rounded-xl bg-stone-50 border border-stone-200 p-4 space-y-2">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="text-xs font-bold text-stone-900">{specs[0].title}</span>
                      <span className="text-[11px] text-stone-500">{specs[0].sourceName}</span>
                    </div>
                    <p className="text-xs text-stone-700 leading-relaxed">{specs[0].summary}</p>
                  </div>
                )}

                {complementaryProducts.length > 0 && (
                  <div className="flex flex-wrap items-center gap-2 text-xs">
                    <span className="font-bold text-stone-700 flex items-center gap-1">
                      <PackageCheck className="w-4 h-4 text-emerald-700" />
                      סל משלימים מאומת במילון סבן:
                    </span>
                    {complementaryProducts.map((cp) => (
                      <button
                        key={cp.sku}
                        type="button"
                        onClick={() => handleOpenProductDossier(cp)}
                        className="min-h-[36px] px-3 rounded-lg border border-stone-200 bg-stone-50 hover:bg-stone-100 text-stone-800 font-semibold cursor-pointer"
                      >
                        {cp.name} (מק״ט {cp.sku})
                      </button>
                    ))}
                  </div>
                )}
              </section>
            )}

            {/* Product Grid */}
            {isLoading ? (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
                {Array.from({ length: 6 }).map((_, idx) => (
                  <div
                    key={idx}
                    className="bg-white border border-stone-200 rounded-2xl overflow-hidden animate-pulse"
                  >
                    <div className="aspect-[4/3] bg-stone-100" />
                    <div className="p-5 space-y-3">
                      <div className="h-3 w-1/2 bg-stone-200 rounded" />
                      <div className="h-5 w-4/5 bg-stone-200 rounded" />
                      <div className="h-10 w-full bg-stone-100 rounded-xl" />
                    </div>
                  </div>
                ))}
              </div>
            ) : products.length === 0 ? (
              <div className="bg-white border border-stone-200 rounded-2xl p-10 text-center space-y-3">
                <p className="text-base font-bold text-stone-900">
                  לא נמצאו מוצרים במילון סבן עבור &quot;{submittedQuery}&quot;
                </p>
                <p className="text-sm text-stone-600 max-w-md mx-auto">
                  אנו מציגים רק פריטים מאומתים מהמילון הלוגיסטי. נסו חיפוש כללי יותר או פנו למומחה סבן בזמן אמת.
                </p>
                <div className="flex flex-wrap justify-center gap-2 pt-2">
                  <button
                    type="button"
                    onClick={() => {
                      setQueryText("")
                      setSubmittedQuery("")
                      setSelectedCategory("all")
                    }}
                    className="min-h-[44px] px-4 rounded-xl border border-stone-300 bg-white hover:bg-stone-100 text-xs font-bold text-stone-800 cursor-pointer"
                  >
                    הצג את כל המילון
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setSpecialistDraft(`לא מצאתי בקיוסק מוצר עבור: "${submittedQuery}"`)
                      setIsSpecialistOpen(true)
                    }}
                    className="min-h-[44px] px-4 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-bold cursor-pointer"
                  >
                    התייעצות עם מומחה סבן בזמן אמת
                  </button>
                </div>
              </div>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
                {products.map((product) => {
                  const displayPrice =
                    product.netPriceBeforeVat ?? product.netPrice ?? product.listPrice ?? null
                  const hasSpec = Boolean(product.techUrl || product.technicalInfo)
                  const hasVideo = Boolean(product.videoUrl)

                  return (
                    <article
                      key={product.sku}
                      className="bg-white border border-stone-200 rounded-2xl overflow-hidden flex flex-col justify-between transition-colors hover:border-stone-300"
                    >
                      <div>
                        {/* Framed 4:3 Image */}
                        <button
                          type="button"
                          onClick={() => handleOpenProductDossier(product)}
                          className="w-full aspect-[4/3] bg-stone-100 border-b border-stone-200 flex items-center justify-center p-4 cursor-pointer"
                        >
                          <img
                            src={product.imageUrl || DEFAULT_FALLBACK_IMG}
                            alt={product.name}
                            className="max-h-full max-w-full object-contain"
                            loading="lazy"
                            referrerPolicy="no-referrer"
                            onError={(e) => {
                              const el = e.currentTarget
                              if (!el.src.endsWith(DEFAULT_FALLBACK_IMG)) {
                                el.src = DEFAULT_FALLBACK_IMG
                              }
                            }}
                          />
                        </button>

                        {/* Clean Unboxed Metadata & Title */}
                        <div className="p-5 space-y-2.5">
                          <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-stone-500">
                            <span className="font-mono font-bold text-stone-800 tabular-nums">
                              מק״ט {product.sku}
                            </span>
                            {product.category && (
                              <>
                                <span>·</span>
                                <span className="truncate max-w-[160px]">{product.category}</span>
                              </>
                            )}
                            <span>·</span>
                            <span className="tabular-nums">
                              {resolveUnitWeightKg(product)} ק״ג ({product.unit || "יח׳"})
                            </span>
                          </div>

                          <h3
                            onClick={() => handleOpenProductDossier(product)}
                            className="text-base font-bold text-stone-900 leading-snug line-clamp-2 cursor-pointer hover:text-emerald-800"
                          >
                            {product.name}
                          </h3>

                          {product.technicalInfo && (
                            <p className="text-xs text-stone-600 line-clamp-2 leading-relaxed">
                              {product.technicalInfo}
                            </p>
                          )}

                          {/* Capability Inline Indicators */}
                          {(hasSpec || hasVideo || displayPrice != null) && (
                            <div className="pt-1 flex flex-wrap items-center justify-between gap-2 text-xs">
                              <div className="flex items-center gap-3 text-stone-500">
                                {hasSpec && (
                                  <span className="inline-flex items-center gap-1">
                                    <FileText className="w-3.5 h-3.5 text-emerald-700" />
                                    <span>מפרט</span>
                                  </span>
                                )}
                                {hasVideo && (
                                  <span className="inline-flex items-center gap-1">
                                    <Video className="w-3.5 h-3.5 text-stone-700" />
                                    <span>סרטון</span>
                                  </span>
                                )}
                              </div>

                              {displayPrice != null && (
                                <span className="font-mono font-bold text-base text-stone-900 tabular-nums">
                                  ₪{displayPrice.toLocaleString("he-IL")}
                                </span>
                              )}
                            </div>
                          )}
                        </div>
                      </div>

                      {/* Card Touch Actions */}
                      <div className="px-5 pb-5 pt-1 flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => handleOpenProductDossier(product)}
                          className="flex-1 min-h-[44px] px-3 rounded-xl bg-stone-900 hover:bg-stone-800 text-white text-xs font-bold inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
                        >
                          <Calculator className="w-4 h-4" />
                          <span>מפרט וחישוב מ״ר</span>
                        </button>

                        <button
                          type="button"
                          onClick={() => handleQuickAddSingle(product)}
                          className="min-h-[44px] px-3.5 rounded-xl border border-stone-300 bg-white hover:bg-stone-100 text-stone-900 text-xs font-bold inline-flex items-center justify-center gap-1 transition-colors cursor-pointer"
                          title="הוסף אריזה אחת לרשימה לדלפק"
                        >
                          <Plus className="w-4 h-4 text-emerald-700" />
                          <span>הוסף</span>
                        </button>
                      </div>
                    </article>
                  )
                })}
              </div>
            )}
          </>
        )}
      </main>

      {/* PIN Modal for Service Rep Mode */}
      {isPinModalOpen && (
        <div
          className="fixed inset-0 z-50 bg-stone-950/50 backdrop-blur-xs flex items-center justify-center p-4"
          dir="rtl"
          onClick={(e) => {
            if (e.target === e.currentTarget) setIsPinModalOpen(false)
          }}
        >
          <form
            onSubmit={handleSubmitPin}
            className="w-full max-w-sm bg-white border border-stone-200 rounded-2xl p-6 shadow-2xl space-y-4"
          >
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Lock className="w-5 h-5 text-amber-700" />
                <h2 className="text-base font-bold text-stone-900">
                  כניסה למצב נציג שירות
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setIsPinModalOpen(false)}
                className="min-h-[36px] min-w-[36px] rounded-lg hover:bg-stone-100 flex items-center justify-center text-stone-500 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <p className="text-xs text-stone-600 leading-relaxed">
              הזן קוד PIN לפתיחת הערות מכירה (Upsell), דגשים למניעת כשלי יישום ועריכה/אישור מפרטים למאגר הקבוע.
            </p>

            <div>
              <input
                type="password"
                inputMode="numeric"
                autoFocus
                value={pinInput}
                onChange={(e) => setPinInput(e.target.value)}
                placeholder="קוד PIN (ברירת מחדל: 1234)"
                className="w-full min-h-[48px] text-center font-mono text-xl tracking-[0.35em] border border-stone-300 rounded-xl bg-stone-50 focus:bg-white focus:outline-none focus:ring-2 focus:ring-emerald-600/30"
              />
              {pinError && (
                <p className="text-xs text-red-600 font-semibold mt-1.5">{pinError}</p>
              )}
            </div>

            <div className="flex gap-2">
              <button
                type="submit"
                className="flex-1 min-h-[44px] rounded-xl bg-stone-900 hover:bg-stone-800 text-white text-sm font-bold cursor-pointer"
              >
                אמת והפעל מצב נציג
              </button>
              <button
                type="button"
                onClick={() => setIsPinModalOpen(false)}
                className="min-h-[44px] px-4 rounded-xl border border-stone-200 hover:bg-stone-100 text-stone-700 text-xs font-bold cursor-pointer"
              >
                ביטול
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Modals & Drawers */}
      <KioskOrderDrawer
        isOpen={isOrderDrawerOpen}
        onClose={() => setIsOrderDrawerOpen(false)}
        ticketCode={ticketCode}
        items={orderItems}
        onUpdateQuantity={handleUpdateOrderQty}
        onRemoveItem={(sku) => setOrderItems((prev) => prev.filter((it) => it.sku !== sku))}
        onClearOrder={() => setOrderItems([])}
      />

      <KioskSpecialistChat
        isOpen={isSpecialistOpen}
        onClose={() => setIsSpecialistOpen(false)}
        sessionId={kioskSessionId}
        ticketCode={ticketCode}
        activeProduct={selectedProduct}
        initialDraft={specialistDraft}
        initialAreaSqm={specialistAreaSqm}
      />
    </div>
  )
}
