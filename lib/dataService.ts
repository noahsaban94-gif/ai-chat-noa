/**
 * lib/dataService.ts
 *
 * שכבת ניהול הנתונים והמטמון של עמדת הקיוסק — "סבן חומרי בניין (1994) בע״מ".
 *
 * כל הקריאה והכתיבה מול הגיליון של סבן עוברת דרך נתיב השרת האחוד (/api/saban-dictionary),
 * המשתמש בצד השרת במשתנה הסביבה היחיד SABAN_APPS_SCRIPT_URL (ללא NEXT_PUBLIC_).
 * במידה והחיבור אינו מוגדר או נתקל בשגיאה, השכבה טוענת נתונים מקובץ ה-Fallback המקומי
 * (SABAN_FALLBACK_CATALOG) ושומרת השלמות חדשות ב-IndexedDB ו-localStorage בצד הלקוח.
 */

import type {
  CounterPresentationCard,
  CounterProductCard,
  CounterSpecCard,
  CounterVideoCard,
} from "./types/counter-coaching"
import type { KioskOrderItem } from "./kiosk-calculator"
import { SABAN_FALLBACK_CATALOG } from "./saban-fallback-catalog"
import { getAuthHeaders } from "./firebase-auth"
import {
  CatalogResponseSchema,
  type CatalogProduct,
  type CatalogSource,
} from "./catalog-schema"
import {
  NOTEBOOKLM_KNOWLEDGE_BASE,
  findNotebookLmKnowledgeBySkuOrName,
  notebookLmToLogisticsItem,
  toEnrichedTechnicalSpec,
} from "./notebooklm-knowledge"

// ============================================================================
// 🔧 הגדרות תצורה מקומיות (קוד PIN לנציג או הדבקת JSON מקומי ידני)
// ============================================================================
export const DATA_SOURCE_CONFIG = {
  /** קוד PIN ברירת מחדל למעבר למצב נציג שירות */
  SERVICE_REP_PIN: "1234",
  /** הדביקו כאן מערך JSON מקומי אם תרצו לעקוף מקומית את נתיב השרת */
  CUSTOM_LOGISTICS_JSON: [] as Array<Partial<CounterProductCard> & { sku: string; name: string }>,
}

export type CacheSourceType = "dictionary" | "fast_cache" | "ai_grounded"

export interface EnrichedTechnicalSpec {
  sku: string
  productName: string
  manufacturer?: string
  standardNorm?: string
  packageWeightKg?: number
  packageVolumeLabel?: string
  coverageKgPerSqm?: number
  coverageSqmPerUnit?: number
  dilutionRatio?: string
  dryingTime?: string
  substratePrep?: string[]
  applicationSteps?: string[]
  safetyNotes?: string[]
  repUpsellNotes?: string[]
  repFailurePreventionNotes?: string[]
  groundingSources?: Array<{ title: string; uri: string }>
  source: CacheSourceType
  approvedByRep?: boolean
  approvedByName?: string
  updatedAt: string
}

export interface CachedSearchPayload {
  queryKey: string
  products: CounterProductCard[]
  specs: CounterSpecCard[]
  videos: CounterVideoCard[]
  presentations: CounterPresentationCard[]
  complementaryProducts: CounterProductCard[]
  categories: string[]
  totalCatalogCount: number
  source: CacheSourceType
  apiSource?: CatalogSource
  fetchedAt?: string
  isStale?: boolean
  cachedAt: string
}

const LOCAL_SEARCH_CACHE_PREFIX = "saban_kiosk_search_cache_v1:"
const LOCAL_SPEC_CACHE_PREFIX = "saban_kiosk_spec_cache_v1:"
const IDB_NAME = "saban_kiosk_cache_db"
const IDB_VERSION = 1
const IDB_STORE_SEARCH = "search_cache"
const IDB_STORE_SPECS = "spec_cache"
const CACHE_MAX_AGE_MS = 1000 * 60 * 60 * 24 * 7

// ----------------------------------------------------------------------------
// IndexedDB + localStorage Dual-Layer Cache Helpers
// ----------------------------------------------------------------------------
function openCacheDb(): Promise<IDBDatabase | null> {
  if (typeof window === "undefined" || !("indexedDB" in window)) {
    return Promise.resolve(null)
  }

  return new Promise((resolve) => {
    try {
      const req = window.indexedDB.open(IDB_NAME, IDB_VERSION)
      req.onupgradeneeded = () => {
        const db = req.result
        if (!db.objectStoreNames.contains(IDB_STORE_SEARCH)) {
          db.createObjectStore(IDB_STORE_SEARCH, { keyPath: "queryKey" })
        }
        if (!db.objectStoreNames.contains(IDB_STORE_SPECS)) {
          db.createObjectStore(IDB_STORE_SPECS, { keyPath: "sku" })
        }
      }
      req.onsuccess = () => resolve(req.result)
      req.onerror = () => resolve(null)
    } catch {
      resolve(null)
    }
  })
}

async function idbGet<T>(storeName: string, key: string): Promise<T | null> {
  const db = await openCacheDb()
  if (!db) return null
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(storeName, "readonly")
      const store = tx.objectStore(storeName)
      const req = store.get(key)
      req.onsuccess = () => resolve((req.result as T) || null)
      req.onerror = () => resolve(null)
    } catch {
      resolve(null)
    }
  })
}

async function idbPut<T>(storeName: string, value: T): Promise<void> {
  const db = await openCacheDb()
  if (!db) return
  await new Promise<void>((resolve) => {
    try {
      const tx = db.transaction(storeName, "readwrite")
      const store = tx.objectStore(storeName)
      store.put(value)
      tx.oncomplete = () => resolve()
      tx.onerror = () => resolve()
    } catch {
      resolve()
    }
  })
}

function isFreshIsoDate(iso?: string): boolean {
  if (!iso) return false
  const ts = Date.parse(iso)
  if (!Number.isFinite(ts)) return false
  return Date.now() - ts < CACHE_MAX_AGE_MS
}

function mapCatalogProductToCard(
  item: CatalogProduct,
  sourceLabel = "מילון לוגיסטי (גיליון סבן)"
): CounterProductCard {
  const netPriceBeforeVat = item.netPriceBeforeVat ?? null
  return {
    sku: item.sku,
    name: item.productName,
    category: item.category,
    unit: item.unit,
    weightKg: item.weightKg ?? null,
    warehouse: item.defaultWarehouse ?? undefined,
    originWarehouse: item.originWarehouse ?? undefined,
    deposits: item.depositInfo ?? item.depositInfoSecondary ?? undefined,
    listPrice: item.listPrice ?? null,
    discountPercent: item.discountPercent ?? null,
    netPriceBeforeVat,
    netPrice: netPriceBeforeVat,
    mediaCode: item.mediaCode ?? undefined,
    imageUrl: item.imageUrl || undefined,
    sourceLabel,
  }
}

function buildLocalFallbackPayload(
  q: string,
  category: string,
  limit: number,
  queryKey: string
): CachedSearchPayload {
  const nowIso = new Date().toISOString()
  const qLower = q.toLowerCase()
  const existingSkus = new Set(SABAN_FALLBACK_CATALOG.map((it) => it.sku.toLowerCase()))
  const combinedSource = [
    ...SABAN_FALLBACK_CATALOG,
    ...NOTEBOOKLM_KNOWLEDGE_BASE.filter((n) => !existingSkus.has(n.sku.toLowerCase())).map(
      notebookLmToLogisticsItem
    ),
  ]

  const allFallback: CounterProductCard[] = combinedSource.map((item) => {
    const netPriceBeforeVat = item.netPriceBeforeVat ?? item.netPrice ?? null
    return {
      sku: item.sku,
      name: item.name,
      category: item.category,
      unit: item.unit,
      weightKg: item.weightKg ?? null,
      warehouse: item.warehouse || undefined,
      listPrice: item.listPrice ?? null,
      discountPercent: item.discountPercent ?? null,
      netPriceBeforeVat,
      netPrice: netPriceBeforeVat,
      imageUrl: item.imageUrl || undefined,
      videoUrl: item.videoUrl || item.youtubeUrl || undefined,
      techUrl: item.techUrl || undefined,
      technicalInfo: item.technicalInfo || undefined,
      sourceLabel: "מילון סבן מקומי (Fallback)",
    }
  })

  const filtered = allFallback.filter((item) => {
    if (category !== "all" && item.category !== category) return false
    if (!qLower) return true
    const rawSource = combinedSource.find((x) => x.sku === item.sku)
    const hay = `${item.sku} ${item.name} ${item.category} ${rawSource?.keywords || ""}`.toLowerCase()
    return qLower.split(/\s+/).some((tok) => tok.length >= 2 && hay.includes(tok)) || hay.includes(qLower)
  })

  return {
    queryKey,
    products: filtered.slice(0, limit),
    specs: [],
    videos: [],
    presentations: [],
    complementaryProducts: [],
    categories: Array.from(new Set(allFallback.map((i) => i.category))),
    totalCatalogCount: allFallback.length,
    source: "fast_cache",
    apiSource: "fallback",
    fetchedAt: nowIso,
    isStale: true,
    cachedAt: nowIso,
  }
}

// ----------------------------------------------------------------------------
// 1. שליפת המילון הלוגיסטי (מטמון מקומי -> GET /api/saban-dictionary -> Fallback)
// ----------------------------------------------------------------------------
export async function searchSabanCatalog(params: {
  query?: string
  category?: string
  limit?: number
  bypassCache?: boolean
}): Promise<CachedSearchPayload> {
  const q = (params.query || "").trim()
  const category = (params.category || "all").trim()
  const limit = params.limit || 18
  const queryKey = `${category}::${q.toLowerCase()}::${limit}`

  // א. תמיכה במערך JSON מודבק ידנית אם המשתמש מילא אותו
  if (DATA_SOURCE_CONFIG.CUSTOM_LOGISTICS_JSON.length > 0) {
    const nowIso = new Date().toISOString()
    const qLower = q.toLowerCase()
    const allCustom: CounterProductCard[] = DATA_SOURCE_CONFIG.CUSTOM_LOGISTICS_JSON.map((raw) => {
      const netPriceBeforeVat = raw.netPriceBeforeVat ?? raw.netPrice ?? null
      return {
        sku: raw.sku,
        name: raw.name,
        category: raw.category || "חומרי בניין",
        unit: raw.unit || "יח׳",
        weightKg: raw.weightKg ?? null,
        listPrice: raw.listPrice ?? null,
        netPriceBeforeVat,
        netPrice: netPriceBeforeVat,
        imageUrl: raw.imageUrl,
        videoUrl: raw.videoUrl,
        techUrl: raw.techUrl,
        technicalInfo: raw.technicalInfo,
        sourceLabel: "מילון JSON מקומי (סבן)",
      }
    })
    const filtered = allCustom.filter((item) => {
      if (category !== "all" && item.category !== category) return false
      if (!qLower) return true
      return (
        item.sku.toLowerCase().includes(qLower) ||
        item.name.toLowerCase().includes(qLower) ||
        item.category.toLowerCase().includes(qLower)
      )
    })
    return {
      queryKey,
      products: filtered.slice(0, limit),
      specs: [],
      videos: [],
      presentations: [],
      complementaryProducts: [],
      categories: Array.from(new Set(allCustom.map((i) => i.category))),
      totalCatalogCount: allCustom.length,
      source: "fast_cache",
      apiSource: "fallback",
      fetchedAt: nowIso,
      isStale: true,
      cachedAt: nowIso,
    }
  }

  // ב. בדיקת מטמון מקומי (IndexedDB + localStorage) לחיסכון בקריאות API
  if (!params.bypassCache && typeof window !== "undefined") {
    const idbHit = await idbGet<CachedSearchPayload>(IDB_STORE_SEARCH, queryKey)
    if (idbHit && isFreshIsoDate(idbHit.cachedAt)) {
      return { ...idbHit, source: "fast_cache", apiSource: "cache", isStale: false }
    }

    try {
      const lsRaw = window.localStorage.getItem(`${LOCAL_SEARCH_CACHE_PREFIX}${queryKey}`)
      if (lsRaw) {
        const parsed = JSON.parse(lsRaw) as CachedSearchPayload
        if (parsed && isFreshIsoDate(parsed.cachedAt)) {
          return { ...parsed, source: "fast_cache", apiSource: "cache", isStale: false }
        }
      }
    } catch {
      // Ignore malformed cache
    }
  }

  // ג. קריאה לנתיב השרת האחוד (/api/saban-dictionary) המשתמש ב-SABAN_APPS_SCRIPT_URL בצד השרת
  try {
    const sp = new URLSearchParams()
    if (q) sp.set("q", q)
    if (category && category !== "all") sp.set("category", category)
    sp.set("limit", String(limit))

    const res = await fetch(`/api/saban-dictionary?${sp.toString()}`)
    const data = await res.json()
    if (!res.ok || !data.success) {
      throw new Error(data.error || "שגיאה בטעינת מילון המוצרים")
    }

    const contractParsed = CatalogResponseSchema.safeParse(data)
    const apiSource: CatalogSource = contractParsed.success
      ? contractParsed.data.source
      : "fallback"
    const fetchedAt = contractParsed.success
      ? contractParsed.data.fetchedAt
      : new Date().toISOString()
    const isStale = contractParsed.success ? contractParsed.data.isStale : true

    const productCards: CounterProductCard[] =
      Array.isArray(data.productCards) && data.productCards.length > 0
        ? data.productCards
        : contractParsed.success
        ? contractParsed.data.products.map((p) => mapCatalogProductToCard(p))
        : []

    const payload: CachedSearchPayload = {
      queryKey,
      products: productCards,
      specs: data.specs || [],
      videos: data.videos || [],
      presentations: data.presentations || [],
      complementaryProducts: data.complementaryProducts || [],
      categories: data.categories || [],
      totalCatalogCount: typeof data.totalCatalogCount === "number" ? data.totalCatalogCount : productCards.length,
      source: apiSource === "cache" ? "fast_cache" : "dictionary",
      apiSource,
      fetchedAt,
      isStale,
      cachedAt: new Date().toISOString(),
    }

    await persistSearchCache(payload)
    return payload
  } catch (err) {
    console.warn("[dataService] Falling back to local JSON catalog:", err)
    const fallback = buildLocalFallbackPayload(q, category, limit, queryKey)
    await persistSearchCache(fallback)
    return fallback
  }
}

async function persistSearchCache(payload: CachedSearchPayload): Promise<void> {
  if (typeof window === "undefined") return
  await idbPut(IDB_STORE_SEARCH, payload)
  try {
    window.localStorage.setItem(
      `${LOCAL_SEARCH_CACHE_PREFIX}${payload.queryKey}`,
      JSON.stringify(payload)
    )
  } catch {
    // Quota exceeded
  }
}

// ----------------------------------------------------------------------------
// 2. מטמון מפרטים והשלמת מפרט חסר (Global Search Grounding + שמירה למאגר)
// ----------------------------------------------------------------------------
export async function getCachedSpec(sku: string): Promise<EnrichedTechnicalSpec | null> {
  if (!sku || typeof window === "undefined") return null

  const idbHit = await idbGet<EnrichedTechnicalSpec>(IDB_STORE_SPECS, sku)
  if (idbHit && isFreshIsoDate(idbHit.updatedAt)) {
    return { ...idbHit, source: "fast_cache" }
  }

  try {
    const raw = window.localStorage.getItem(`${LOCAL_SPEC_CACHE_PREFIX}${sku}`)
    if (raw) {
      const parsed = JSON.parse(raw) as EnrichedTechnicalSpec
      if (parsed && isFreshIsoDate(parsed.updatedAt)) {
        return { ...parsed, source: "fast_cache" }
      }
    }
  } catch {
    // Ignore
  }

  return null
}

export async function saveCachedSpec(spec: EnrichedTechnicalSpec): Promise<void> {
  if (typeof window === "undefined" || !spec.sku) return
  await idbPut(IDB_STORE_SPECS, spec)
  try {
    window.localStorage.setItem(`${LOCAL_SPEC_CACHE_PREFIX}${spec.sku}`, JSON.stringify(spec))
  } catch {
    // Ignore quota errors
  }
}

/**
 * בודק מטמון מקומי -> שולף מ-Firestore או משלים מהרשת באמצעות Google Search Grounding
 */
export async function resolveOrEnrichProductSpec(
  product: CounterProductCard,
  options: { forceAiSearch?: boolean } = {}
): Promise<EnrichedTechnicalSpec | null> {
  if (!options.forceAiSearch) {
    const localHit = await getCachedSpec(product.sku)
    if (localHit) {
      return localHit
    }

    const nlmMatch = findNotebookLmKnowledgeBySkuOrName(product.sku, product.name)
    if (nlmMatch) {
      const nlmSpec = toEnrichedTechnicalSpec(nlmMatch, product.sku, product.name)
      await saveCachedSpec(nlmSpec)
      return nlmSpec
    }
  }

  const authHeaders = await getAuthHeaders()
  const res = await fetch("/api/kiosk/enrich", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      ...authHeaders,
    },
    body: JSON.stringify({
      action: "enrich",
      sku: product.sku,
      productName: product.name,
      category: product.category,
      unit: product.unit,
      weightKg: product.weightKg ?? undefined,
      technicalInfo: product.technicalInfo,
      techUrl: product.techUrl,
      forceAiSearch: Boolean(options.forceAiSearch),
    }),
  })

  const data = await res.json()
  if (!res.ok || !data.success || !data.spec) {
    throw new Error(data.error || "לא ניתן היה להשלים את מפרט היצרן כעת")
  }

  const spec = data.spec as EnrichedTechnicalSpec
  await saveCachedSpec(spec)
  return spec
}

/**
 * שמירת השלמות מפרט / משקלים / צריכה למ״ר ב-localStorage + IndexedDB
 * ושליחת POST לנתיב השרת האחוד (/api/saban-dictionary) לסנכרון עם SABAN_APPS_SCRIPT_URL ו-Firestore
 */
export async function approveAndPersistRepSpec(
  spec: EnrichedTechnicalSpec,
  repName = "נציג דלפק סבן"
): Promise<{
  success: boolean
  spec: EnrichedTechnicalSpec
  webhookDispatched: boolean
}> {
  const payloadSpec: EnrichedTechnicalSpec = {
    ...spec,
    approvedByRep: true,
    approvedByName: repName,
    source: "fast_cache",
    updatedAt: new Date().toISOString(),
  }

  // שמירה מיידית ב-localStorage + IndexedDB בצד הלקוח לחיסכון בקריאות API
  await saveCachedSpec(payloadSpec)

  try {
    const authHeaders = await getAuthHeaders()
    const res = await fetch("/api/saban-dictionary", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        ...authHeaders,
      },
      body: JSON.stringify({ spec: payloadSpec }),
    })
    const data = await res.json()
    if (res.ok && data.success) {
      return {
        success: true,
        spec: data.spec || payloadSpec,
        webhookDispatched: Boolean(data.appsScriptSynced),
      }
    }
  } catch (err) {
    console.warn("[dataService] Server persistence offline; saved locally in browser cache:", err)
  }

  return {
    success: true,
    spec: payloadSpec,
    webhookDispatched: false,
  }
}

// ----------------------------------------------------------------------------
// 3. מחולל קישור וואטסאפ מעוצב עם מק״טים, כמויות ומשקל כולל להובלה
// ----------------------------------------------------------------------------
export function buildReadyCounterWhatsAppPayload(params: {
  ticketCode: string
  customerName?: string
  items: KioskOrderItem[]
  totalWeightKg: number
  branchPhone?: string
}): { text: string; waUrl: string } {
  const { ticketCode, customerName, items, totalWeightKg, branchPhone } = params
  const lines: string[] = [
    `🏗️ *הצעת כמויות - סבן חומרי בניין*`,
    `🎫 מספר פנייה לדלפק: *${ticketCode}*`,
    ...(customerName?.trim() ? [`👤 לקוח: *${customerName.trim()}*`] : []),
    `────────────────────`,
  ]

  items.forEach((item, idx) => {
    lines.push(`${idx + 1}. *${item.name}*`)
    lines.push(`   מק״ט: \`${item.sku}\` | כמות: *${item.quantity} ${item.unit || "אריזות"}*`)
    if (item.calculatedForSqm) {
      lines.push(`   חושב ל-${item.calculatedForSqm} מ״ר${item.note ? ` (${item.note})` : ""}`)
    }
  })

  lines.push(`────────────────────`)
  lines.push(`⚖️ *משקל כולל להובלה / איסוף: ${totalWeightKg.toLocaleString("he-IL")} ק״ג*`)
  lines.push(`📍 נא לגשת עם רשימה זו לדלפק המכירה בסניף סבן חומרי בניין לביצוע הזמנה מהירה.`)

  const text = lines.join("\n")
  const digits = (branchPhone || "").replace(/[^0-9]/g, "")
  const intl = digits.startsWith("0") ? `972${digits.slice(1)}` : digits
  const waUrl =
    intl.length >= 9
      ? `https://wa.me/${intl}?text=${encodeURIComponent(text)}`
      : `https://wa.me/?text=${encodeURIComponent(text)}`

  return { text, waUrl }
}
