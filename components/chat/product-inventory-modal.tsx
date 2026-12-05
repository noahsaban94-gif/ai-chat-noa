"use client"

import React, { useState, useEffect, useCallback } from "react"
import { motion, AnimatePresence } from "motion/react"
import {
  X,
  Search,
  RefreshCw,
  Database,
  Video,
  Image as ImageIcon,
  Truck,
  Warehouse,
  Weight,
  Tag,
  MessageSquarePlus,
  ExternalLink,
  Package,
  ChevronRight,
  ChevronLeft,
  BadgePercent,
} from "lucide-react"
import { Button } from "@/components/ui/button"
import { cn } from "@/lib/utils"
import type { SheetLogisticsItem } from "@/lib/sheet-logistics-dictionary"
import { extractYouTubeVideoId } from "@/lib/training-videos"
import { YouTubeEmbed } from "./youtube-embed"
import { ProductVideoEmbed } from "./product-video-embed"

interface ProductInventoryModalProps {
  isOpen: boolean
  onClose: () => void
  onSendProductToChat: (promptText: string) => void
}

const SHEET_EDIT_URL =
  "https://docs.google.com/spreadsheets/d/1FsLseQrKbIj_AvlE6-dW4J12Gr88P3uaoFVBjEcUjsw/edit?gid=769309855#gid=769309855"

const PAGE_SIZE = 24

export function ProductInventoryModal({
  isOpen,
  onClose,
  onSendProductToChat,
}: ProductInventoryModalProps) {
  const [query, setQuery] = useState("")
  const [debouncedQuery, setDebouncedQuery] = useState("")
  const [category, setCategory] = useState("all")
  const [hasPriceOnly, setHasPriceOnly] = useState(false)
  const [hasVideoOnly, setHasVideoOnly] = useState(false)
  const [offset, setOffset] = useState(0)

  const [items, setItems] = useState<SheetLogisticsItem[]>([])
  const [categories, setCategories] = useState<string[]>([])
  const [total, setTotal] = useState(0)
  const [totalCatalogCount, setTotalCatalogCount] = useState(0)
  const [isLoading, setIsLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [selectedItem, setSelectedItem] = useState<SheetLogisticsItem | null>(null)

  useEffect(() => {
    const t = setTimeout(() => {
      setDebouncedQuery(query)
      setOffset(0)
    }, 280)
    return () => clearTimeout(t)
  }, [query])

  const fetchInventory = useCallback(
    async (forceRefresh = false) => {
      if (!isOpen) return
      setIsLoading(true)
      setError(null)
      try {
        const params = new URLSearchParams({
          q: debouncedQuery,
          limit: String(PAGE_SIZE),
          offset: String(offset),
        })
        if (category && category !== "all") params.set("category", category)
        if (hasPriceOnly) params.set("hasPrice", "true")
        if (hasVideoOnly) params.set("hasVideo", "true")
        if (forceRefresh) params.set("refresh", "true")

        const res = await fetch(`/api/products/lookup?${params.toString()}`)
        if (!res.ok) {
          throw new Error(`שגיאה בטעינת מלאי (${res.status})`)
        }
        const data = await res.json()
        setItems(Array.isArray(data.items) ? data.items : [])
        setTotal(Number(data.total || 0))
        setTotalCatalogCount(Number(data.totalCatalogCount || 0))
        if (Array.isArray(data.categories)) {
          setCategories(data.categories)
        }
      } catch (err) {
        setError(err instanceof Error ? err.message : "שגיאה בטעינת מאגר המוצרים")
      } finally {
        setIsLoading(false)
      }
    },
    [isOpen, debouncedQuery, category, hasPriceOnly, hasVideoOnly, offset]
  )

  useEffect(() => {
    fetchInventory(false)
  }, [fetchInventory])

  if (!isOpen) return null

  const totalPages = Math.max(1, Math.ceil(total / PAGE_SIZE))
  const currentPage = Math.floor(offset / PAGE_SIZE) + 1

  const renderDetailVideo = (item: SheetLogisticsItem) => {
    const activeVideo = item.videoUrl || item.youtubeUrl
    if (!activeVideo) return null
    const ytId = extractYouTubeVideoId(activeVideo)
    if (ytId) {
      return <YouTubeEmbed videoId={ytId} url={activeVideo} title={`${item.name} (${item.sku})`} />
    }
    return <ProductVideoEmbed url={activeVideo} title={`${item.name} (${item.sku})`} />
  }

  return (
    <AnimatePresence>
      <motion.div
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        exit={{ opacity: 0 }}
        className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/65 backdrop-blur-sm p-2 sm:p-4"
        dir="rtl"
      >
        <motion.div
          initial={{ opacity: 0, scale: 0.97, y: 12 }}
          animate={{ opacity: 1, scale: 1, y: 0 }}
          exit={{ opacity: 0, scale: 0.97, y: 12 }}
          transition={{ duration: 0.18 }}
          className="relative w-full max-w-6xl h-[90vh] bg-white rounded-2xl shadow-2xl border border-stone-200 flex flex-col overflow-hidden"
        >
          {/* Header */}
          <div className="flex items-center justify-between gap-3 px-4 sm:px-6 py-3.5 bg-stone-50 border-b border-stone-200 shrink-0">
            <div className="flex items-center gap-3 min-w-0">
              <div className="w-9 h-9 rounded-xl bg-emerald-600 text-white flex items-center justify-center shrink-0 shadow-xs">
                <Database className="w-4.5 h-4.5" />
              </div>
              <div className="min-w-0">
                <div className="flex items-center gap-2 flex-wrap">
                  <h2 className="text-sm sm:text-base font-extrabold text-stone-900 truncate">
                    מאגר מלאי מוצרים — מילון לוגיסטי
                  </h2>
                  {totalCatalogCount > 0 && (
                    <span className="px-2 py-0.5 rounded-full text-[11px] font-bold bg-emerald-100 text-emerald-800 border border-emerald-200">
                      {totalCatalogCount.toLocaleString("he-IL")} מק״טים חיים
                    </span>
                  )}
                </div>
                <p className="text-[11px] text-stone-500 truncate">
                  מסונכרן ישירות לטאב מילון_לוגיסטי • תמונות, סרטונים, מחירונים ומחסני מוצא
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2 shrink-0">
              <a
                href={SHEET_EDIT_URL}
                target="_blank"
                rel="noopener noreferrer"
                className="hidden sm:inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold bg-white hover:bg-stone-100 text-stone-700 border border-stone-200 transition-colors"
              >
                <ExternalLink className="w-3.5 h-3.5 text-emerald-600" />
                <span>פתח גיליון</span>
              </a>

              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => fetchInventory(true)}
                disabled={isLoading}
                className="h-8 rounded-xl text-xs gap-1.5 cursor-pointer"
                title="רענן נתונים חיים מהגיליון"
              >
                <RefreshCw className={cn("w-3.5 h-3.5", isLoading && "animate-spin")} />
                <span className="hidden sm:inline">רענן</span>
              </Button>

              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={onClose}
                className="h-8 w-8 p-0 rounded-xl text-stone-500 hover:text-stone-900 hover:bg-stone-200/70 cursor-pointer"
                aria-label="סגור"
              >
                <X className="w-4 h-4" />
              </Button>
            </div>
          </div>

          {/* Search & Filters */}
          <div className="px-4 sm:px-6 py-3 bg-white border-b border-stone-200/80 flex flex-wrap items-center gap-2.5 shrink-0">
            <div className="relative flex-1 min-w-[220px]">
              <Search className="w-4 h-4 text-stone-400 absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="חיפוש לפי מק״ט (10002), mediaCode, שם מוצר או סלנג..."
                className="w-full h-9 pr-9 pl-3 rounded-xl border border-stone-200 bg-stone-50 focus:bg-white focus:border-emerald-500 focus:outline-none text-xs sm:text-sm text-stone-900"
              />
            </div>

            <select
              value={category}
              onChange={(e) => {
                setCategory(e.target.value)
                setOffset(0)
              }}
              className="h-9 px-3 rounded-xl border border-stone-200 bg-stone-50 text-xs font-medium text-stone-800 focus:border-emerald-500 focus:outline-none max-w-[200px]"
            >
              <option value="all">כל הקטגוריות ({categories.length})</option>
              {categories.map((cat) => (
                <option key={cat} value={cat}>
                  {cat}
                </option>
              ))}
            </select>

            <button
              type="button"
              onClick={() => {
                setHasPriceOnly((v) => !v)
                setOffset(0)
              }}
              className={cn(
                "h-9 px-3 rounded-xl border text-xs font-semibold flex items-center gap-1.5 transition-colors cursor-pointer",
                hasPriceOnly
                  ? "bg-emerald-50 border-emerald-400 text-emerald-800"
                  : "bg-stone-50 border-stone-200 text-stone-600 hover:bg-stone-100"
              )}
            >
              <BadgePercent className="w-3.5 h-3.5" />
              <span>עם תמחור</span>
            </button>

            <button
              type="button"
              onClick={() => {
                setHasVideoOnly((v) => !v)
                setOffset(0)
              }}
              className={cn(
                "h-9 px-3 rounded-xl border text-xs font-semibold flex items-center gap-1.5 transition-colors cursor-pointer",
                hasVideoOnly
                  ? "bg-amber-50 border-amber-400 text-amber-800"
                  : "bg-stone-50 border-stone-200 text-stone-600 hover:bg-stone-100"
              )}
            >
              <Video className="w-3.5 h-3.5" />
              <span>עם סרטון</span>
            </button>
          </div>

          {/* Content Split: Product Grid or Selected Detail */}
          <div className="flex-1 overflow-y-auto bg-stone-50/60 p-4 sm:p-6">
            {error && (
              <div className="mb-4 p-3 rounded-xl bg-red-50 border border-red-200 text-red-800 text-xs font-medium">
                {error}
              </div>
            )}

            {selectedItem ? (
              <div className="bg-white rounded-2xl border border-stone-200 shadow-sm overflow-hidden">
                <div className="flex items-center justify-between px-4 py-3 bg-stone-50 border-b border-stone-200">
                  <button
                    type="button"
                    onClick={() => setSelectedItem(null)}
                    className="inline-flex items-center gap-1.5 text-xs font-bold text-stone-700 hover:text-emerald-700 cursor-pointer"
                  >
                    <ChevronRight className="w-4 h-4" />
                    <span>חזרה לרשימת המוצרים</span>
                  </button>
                  <Button
                    type="button"
                    size="sm"
                    onClick={() => {
                      onSendProductToChat(
                        `שלפי לי נתונים מלאים, תמונה${selectedItem.videoUrl ? " וסרטון" : ""} עבור מק״ט ${selectedItem.sku} (${selectedItem.name})`
                      )
                      onClose()
                    }}
                    className="h-8 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold gap-1.5 cursor-pointer"
                  >
                    <MessageSquarePlus className="w-3.5 h-3.5" />
                    <span>שאל את נועה בצ׳אט</span>
                  </Button>
                </div>

                <div className="p-4 sm:p-6 grid grid-cols-1 lg:grid-cols-12 gap-6">
                  {/* Image & Video Column */}
                  <div className="lg:col-span-5 space-y-4">
                    <div className="rounded-2xl overflow-hidden border border-stone-200 bg-stone-100 flex items-center justify-center min-h-[240px] relative">
                      <img
                        src={selectedItem.imageUrl || "/products/default-building-material.svg"}
                        alt={selectedItem.name}
                        referrerPolicy="no-referrer"
                        onError={(e) => {
                          const target = e.currentTarget
                          if (!target.src.endsWith("/products/default-building-material.svg")) {
                            target.src = "/products/default-building-material.svg"
                          }
                        }}
                        className="w-full max-h-80 object-contain p-2"
                      />
                      {selectedItem.mediaCode && (
                        <span className="absolute top-3 right-3 px-2.5 py-1 rounded-lg bg-slate-900/85 text-white font-mono text-[11px] font-bold">
                          {selectedItem.mediaCode}
                        </span>
                      )}
                    </div>

                    {renderDetailVideo(selectedItem)}
                  </div>

                  {/* Specs Column */}
                  <div className="lg:col-span-7 space-y-4">
                    <div>
                      <div className="flex items-center gap-2 flex-wrap mb-1.5">
                        <span className="px-2.5 py-0.5 rounded-lg bg-emerald-50 text-emerald-800 border border-emerald-200 font-mono text-xs font-bold">
                          מק״ט {selectedItem.sku}
                        </span>
                        {selectedItem.category && (
                          <span className="px-2.5 py-0.5 rounded-lg bg-stone-100 text-stone-700 border border-stone-200 text-xs font-semibold">
                            {selectedItem.category}
                          </span>
                        )}
                      </div>
                      <h3 className="text-lg sm:text-xl font-extrabold text-stone-900">
                        {selectedItem.name}
                      </h3>
                    </div>

                    {/* Pricing Cards */}
                    {(selectedItem.listPrice != null ||
                      selectedItem.discountPercent != null ||
                      selectedItem.netPriceBeforeVat != null ||
                      selectedItem.netPrice != null) && (
                      <div className="grid grid-cols-3 gap-2.5">
                        <div className="p-3 rounded-xl bg-stone-50 border border-stone-200">
                          <div className="text-[11px] text-stone-500">מחיר מחירון</div>
                          <div className="text-base font-extrabold text-stone-900 mt-0.5">
                            {selectedItem.listPrice != null ? `${selectedItem.listPrice.toFixed(2)} ₪` : "—"}
                          </div>
                        </div>
                        <div className="p-3 rounded-xl bg-amber-50/70 border border-amber-200">
                          <div className="text-[11px] text-amber-700">אחוז הנחה</div>
                          <div className="text-base font-extrabold text-amber-900 mt-0.5">
                            {selectedItem.discountPercent != null
                              ? String(selectedItem.discountPercent).includes("%")
                                ? String(selectedItem.discountPercent)
                                : `${selectedItem.discountPercent}%`
                              : "—"}
                          </div>
                        </div>
                        <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-200">
                          <div className="text-[11px] text-emerald-700">מחיר נטו לפני מע״מ</div>
                          <div className="text-base font-extrabold text-emerald-900 mt-0.5">
                            {(selectedItem.netPriceBeforeVat ?? selectedItem.netPrice) != null
                              ? `${(selectedItem.netPriceBeforeVat ?? selectedItem.netPrice)!.toFixed(2)} ₪`
                              : "—"}
                          </div>
                        </div>
                      </div>
                    )}

                    {/* Logistics Table */}
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-xs">
                      <div className="p-3 rounded-xl bg-stone-50 border border-stone-200/80 flex items-center gap-2.5">
                        <Package className="w-4 h-4 text-stone-500 shrink-0" />
                        <div>
                          <div className="text-stone-500 text-[11px]">יחידת מידה</div>
                          <div className="font-bold text-stone-900">{selectedItem.unit || "—"}</div>
                        </div>
                      </div>
                      <div className="p-3 rounded-xl bg-stone-50 border border-stone-200/80 flex items-center gap-2.5">
                        <Weight className="w-4 h-4 text-stone-500 shrink-0" />
                        <div>
                          <div className="text-stone-500 text-[11px]">משקל יח׳</div>
                          <div className="font-bold text-stone-900">
                            {selectedItem.weightKg ? `${selectedItem.weightKg} ק״ג` : "—"}
                          </div>
                        </div>
                      </div>
                      <div className="p-3 rounded-xl bg-stone-50 border border-stone-200/80 flex items-center gap-2.5">
                        <Warehouse className="w-4 h-4 text-stone-500 shrink-0" />
                        <div>
                          <div className="text-stone-500 text-[11px]">מחסן מקור / מחסן מוצא</div>
                          <div className="font-bold text-stone-900">
                            {selectedItem.warehouse || "—"}
                            {selectedItem.originWarehouse ? ` (${selectedItem.originWarehouse})` : ""}
                          </div>
                        </div>
                      </div>
                      <div className="p-3 rounded-xl bg-stone-50 border border-stone-200/80 flex items-center gap-2.5">
                        <Truck className="w-4 h-4 text-stone-500 shrink-0" />
                        <div>
                          <div className="text-stone-500 text-[11px]">שיוך נהג ומשאית ברירת מחדל</div>
                          <div className="font-bold text-stone-900">{selectedItem.driver || "—"}</div>
                        </div>
                      </div>
                    </div>

                    {(selectedItem.deposits || selectedItem.depositsSecondary) && (
                      <div className="p-3 rounded-xl bg-sky-50/70 border border-sky-200/80 text-xs">
                        <div className="font-bold text-sky-900 mb-0.5 flex items-center gap-1.5">
                          <Tag className="w-3.5 h-3.5 text-sky-700" />
                          <span>סיווג וחישוב פקדונות</span>
                        </div>
                        <div className="text-sky-800">{selectedItem.deposits || selectedItem.depositsSecondary}</div>
                      </div>
                    )}

                    {selectedItem.keywords && (
                      <div className="p-3 rounded-xl bg-stone-50 border border-stone-200/80 text-xs">
                        <div className="font-bold text-stone-700 mb-1">סלנג, מילות מפתח ומידע טכני (AI):</div>
                        <div className="text-stone-600 leading-relaxed break-words">{selectedItem.keywords}</div>
                      </div>
                    )}
                  </div>
                </div>
              </div>
            ) : isLoading && items.length === 0 ? (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-3.5">
                {Array.from({ length: 8 }).map((_, i) => (
                  <div
                    key={i}
                    className="h-64 rounded-2xl bg-white border border-stone-200 animate-pulse"
                  />
                ))}
              </div>
            ) : items.length === 0 ? (
              <div className="py-16 text-center text-stone-500 text-sm">
                לא נמצאו מוצרים התואמים לחיפוש הנוכחי בגיליון מילון_לוגיסטי.
              </div>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-3.5">
                {items.map((item) => {
                  const hasVideo = Boolean(item.videoUrl || item.youtubeUrl)
                  return (
                    <div
                      key={`${item.sku}-${item.mediaCode || ""}`}
                      className="bg-white rounded-2xl border border-stone-200/90 hover:border-emerald-400 shadow-2xs hover:shadow-md transition-all flex flex-col overflow-hidden group"
                    >
                      <button
                        type="button"
                        onClick={() => setSelectedItem(item)}
                        className="relative h-36 bg-stone-100 flex items-center justify-center overflow-hidden cursor-pointer w-full"
                      >
                        <img
                          src={item.imageUrl || "/products/default-building-material.svg"}
                          alt={item.name}
                          loading="lazy"
                          referrerPolicy="no-referrer"
                          onError={(e) => {
                            const target = e.currentTarget
                            if (!target.src.endsWith("/products/default-building-material.svg")) {
                              target.src = "/products/default-building-material.svg"
                            }
                          }}
                          className="w-full h-full object-contain p-2 transition-transform duration-300 group-hover:scale-105"
                        />

                        <span className="absolute top-2 right-2 px-2 py-0.5 rounded-md bg-slate-900/85 text-white font-mono text-[10px] font-bold">
                          {item.sku}
                        </span>

                        <div className="absolute bottom-2 left-2 flex items-center gap-1">
                          {item.imageUrl && (
                            <span className="p-1 rounded-md bg-white/90 text-emerald-700 shadow-2xs" title="קיימת תמונה">
                              <ImageIcon className="w-3 h-3" />
                            </span>
                          )}
                          {hasVideo && (
                            <span className="p-1 rounded-md bg-amber-500 text-white shadow-2xs" title="קיים סרטון">
                              <Video className="w-3 h-3" />
                            </span>
                          )}
                        </div>
                      </button>

                      <div className="p-3 flex-1 flex flex-col justify-between gap-2">
                        <div>
                          <button
                            type="button"
                            onClick={() => setSelectedItem(item)}
                            className="text-right font-bold text-xs sm:text-sm text-stone-900 hover:text-emerald-700 line-clamp-2 cursor-pointer"
                          >
                            {item.name}
                          </button>
                          <div className="text-[11px] text-stone-500 mt-0.5 truncate">
                            {item.category} {item.unit ? `• ${item.unit}` : ""}
                          </div>
                        </div>

                        <div className="flex items-center justify-between pt-2 border-t border-stone-100 gap-2">
                          <div className="text-xs font-extrabold text-emerald-700">
                            {(item.netPriceBeforeVat ?? item.netPrice) != null
                              ? `${(item.netPriceBeforeVat ?? item.netPrice)!.toFixed(2)} ₪ נטו`
                              : item.listPrice != null
                              ? `${item.listPrice.toFixed(2)} ₪`
                              : item.warehouse || "זמין במלאי"}
                          </div>

                          <Button
                            type="button"
                            size="sm"
                            variant="ghost"
                            onClick={() => {
                              onSendProductToChat(
                                `שלפי לי נתונים מלאים ותמונה${hasVideo ? " וסרטון" : ""} עבור מק״ט ${item.sku} (${item.name})`
                              )
                              onClose()
                            }}
                            className="h-7 px-2 rounded-lg text-[11px] font-bold text-emerald-700 hover:bg-emerald-50 cursor-pointer shrink-0"
                          >
                            לצ׳אט
                          </Button>
                        </div>
                      </div>
                    </div>
                  )
                })}
              </div>
            )}
          </div>

          {/* Footer Pagination */}
          {!selectedItem && (
            <div className="px-4 sm:px-6 py-2.5 bg-stone-50 border-t border-stone-200 flex items-center justify-between text-xs text-stone-600 shrink-0">
              <div>
                מציג {items.length === 0 ? 0 : offset + 1}–{Math.min(offset + items.length, total)} מתוך{" "}
                <strong className="text-stone-900">{total.toLocaleString("he-IL")}</strong> תוצאות
              </div>
              <div className="flex items-center gap-1.5">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  disabled={offset === 0 || isLoading}
                  onClick={() => setOffset((o) => Math.max(0, o - PAGE_SIZE))}
                  className="h-7 px-2 rounded-lg text-xs cursor-pointer"
                >
                  <ChevronRight className="w-3.5 h-3.5" />
                  <span>הקודם</span>
                </Button>
                <span className="px-2 font-mono text-[11px]">
                  {currentPage} / {totalPages}
                </span>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  disabled={offset + PAGE_SIZE >= total || isLoading}
                  onClick={() => setOffset((o) => o + PAGE_SIZE)}
                  className="h-7 px-2 rounded-lg text-xs cursor-pointer"
                >
                  <span>הבא</span>
                  <ChevronLeft className="w-3.5 h-3.5" />
                </Button>
              </div>
            </div>
          )}
        </motion.div>
      </motion.div>
    </AnimatePresence>
  )
}
