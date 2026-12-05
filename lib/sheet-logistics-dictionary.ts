/**
 * lib/sheet-logistics-dictionary.ts
 *
 * חיבור וסנכרון ישיר של נועה AI לגיליון מלאי המוצרים (מילון_לוגיסט):
 * Spreadsheet ID: 1FsLseQrKbIj_AvlE6-dW4J12Gr88P3uaoFVBjEcUjsw
 * Sheet name: מילון_לוגיסט (gid=1132613266)
 *
 * Data Contract (גרסה 1.0) — 16 העמודות הרשמיות לפי סדר:
 * 0.  מק״ט ראשי (SKU)
 * 1.  שם מוצר רשמי (קומקס)
 * 2.  קטגוריה לוגיסטית
 * 3.  יחידת מידה
 * 4.  סלנג ומילות מפתח לנרמול AI
 * 5.  סיווג וחישוב פקדונות
 * 6.  משקל יח' (ק"ג)
 * 7.  מחסן מקור ברירת מחדל
 * 8.  שיוך נהג ומשאית ברירת מחדל
 * 9.  מחיר מחירון (₪)
 * 10. אחוז הנחה (%)
 * 11. מחיר נטו לפני מע״מ (₪) ← המחיר העיקרי להצגה
 * 12. מחסן מוצא
 * 13. סיווג וחישוב פקדונות (שני)
 * 14. mediaCode
 * 15. imageUrl
 * 16. videoUrl (אופציונלי מורחב)
 */

import {
  CatalogProductSchema,
  type CatalogProduct,
  type CatalogSource,
  normalizeCatalogImageUrl,
  parseCatalogDiscount,
  parseCatalogNumber,
} from "./catalog-schema"

export interface SheetLogisticsItem {
  sku: string
  name: string
  category: string
  unit: string
  keywords: string
  deposits: string
  weightKg: number | null
  warehouse: string
  driver: string
  listPrice?: number | null
  discountPercent?: number | string | null
  netPrice?: number | null
  netPriceBeforeVat?: number | null
  originWarehouse?: string
  depositsSecondary?: string
  mediaCode?: string
  imageUrl?: string
  videoUrl?: string
  youtubeUrl?: string
  techUrl?: string
  technicalInfo?: string
  productImageColJ?: string
}

export interface SheetLogisticsFetchResult {
  items: SheetLogisticsItem[]
  source: CatalogSource
  fetchedAt: string
  isStale: boolean
}

export const LOGISTICS_SPREADSHEET_ID = "1FsLseQrKbIj_AvlE6-dW4J12Gr88P3uaoFVBjEcUjsw"
export const LOGISTICS_TAB_GID = "769309855"
export const LOGISTICS_LEGACY_TAB_GID = "1132613266"
export const LOGISTICS_TAB_NAMES = ["מילון_לוגיסט", "מילון_לוגיסטי"]

let cachedDictionary: SheetLogisticsItem[] | null = null
let lastFetchTime = 0
let lastFetchedAtIso = ""
const CACHE_TTL_MS = 60 * 1000 // מטמון חי של דקה אחת

/**
 * מפרק טקסט CSV מלא (RFC-4180) כולל תמיכה בתאי מירכאות מרובי שורות
 */
export function parseCsv(csvText: string): string[][] {
  const rows: string[][] = []
  let currentRow: string[] = []
  let currentCell = ""
  let inQuotes = false

  const text = csvText.replace(/^\uFEFF/, "")

  for (let i = 0; i < text.length; i++) {
    const char = text[i]

    if (char === '"') {
      if (inQuotes && text[i + 1] === '"') {
        currentCell += '"'
        i++
      } else {
        inQuotes = !inQuotes
      }
    } else if (char === "," && !inQuotes) {
      currentRow.push(currentCell.trim())
      currentCell = ""
    } else if ((char === "\n" || char === "\r") && !inQuotes) {
      if (char === "\r" && text[i + 1] === "\n") {
        i++
      }
      currentRow.push(currentCell.trim())
      if (currentRow.some((c) => c !== "")) {
        rows.push(currentRow)
      }
      currentRow = []
      currentCell = ""
    } else {
      currentCell += char
    }
  }

  if (currentCell.length > 0 || currentRow.length > 0) {
    currentRow.push(currentCell.trim())
    if (currentRow.some((c) => c !== "")) {
      rows.push(currentRow)
    }
  }

  return rows
}

function cleanCell(value?: string): string {
  if (!value) return ""
  return value.replace(/^"+|"+$/g, "").trim()
}

function normalizeHeaderText(header?: string): string {
  return cleanCell(header)
    .toLowerCase()
    .replace(/["״׳'`]/g, "")
    .replace(/\s+/g, " ")
    .trim()
}

function parseNumericCell(value?: string): number | null {
  return parseCatalogNumber(value)
}

function parseDiscountCell(value?: string): number | string | null {
  return parseCatalogDiscount(value)
}

/**
 * מנקה ומנרמל קישור תמונה (Google Drive / Thumbnail / ImgBB / CDN)
 */
export function normalizeProductImageUrl(url?: string): string | undefined {
  const trimmed = cleanCell(url)
  if (!trimmed || trimmed.toLowerCase() === "null" || trimmed.toLowerCase() === "undefined") {
    return undefined
  }

  if (trimmed.startsWith("http://") || trimmed.startsWith("https://") || trimmed.startsWith("/")) {
    // אם כבר קיים קישור thumbnail רשמי של Drive, נשאיר אותו כפי שהוא
    if (trimmed.includes("drive.google.com/thumbnail")) {
      return trimmed
    }

    // אם זה קישור לצפייה בקובץ Drive, נמיר ל-thumbnail אמין
    const gDriveFileMatch = trimmed.match(/drive\.google\.com\/file\/d\/([a-zA-Z0-9_-]+)/i)
    if (gDriveFileMatch && gDriveFileMatch[1]) {
      return `https://drive.google.com/thumbnail?id=${gDriveFileMatch[1]}&sz=w800`
    }

    const gDriveOpenMatch = trimmed.match(/drive\.google\.com\/(?:open|uc)\?(?:.*&)?id=([a-zA-Z0-9_-]+)/i)
    if (gDriveOpenMatch && gDriveOpenMatch[1] && !trimmed.includes("export=view")) {
      return `https://drive.google.com/thumbnail?id=${gDriveOpenMatch[1]}&sz=w800`
    }

    return trimmed
  }

  return undefined
}

/**
 * מנקה ומנרמל קישור סרטון (YouTube / Google Drive / MP4 / WebM)
 */
export function normalizeProductVideoUrl(url?: string): string | undefined {
  const trimmed = cleanCell(url)
  if (!trimmed || trimmed.toLowerCase() === "null" || trimmed.toLowerCase() === "undefined") {
    return undefined
  }

  if (trimmed.startsWith("http://") || trimmed.startsWith("https://") || trimmed.startsWith("/")) {
    return trimmed
  }

  return undefined
}

export function isYouTubeUrl(url?: string): boolean {
  if (!url) return false
  return /youtube\.com|youtu\.be/i.test(url)
}

function isLogisticsDictionaryHeader(headerRow: string[]): boolean {
  const normalized = headerRow.map(normalizeHeaderText)
  const hasSku = normalized.some((h) => h.includes("מקט") || h.includes("sku"))
  const hasName = normalized.some((h) => h.includes("שם מוצר") || h.includes("קומקס"))
  const hasMediaOrCategory = normalized.some(
    (h) =>
      h.includes("imageurl") ||
      h.includes("mediacode") ||
      h.includes("קטגוריה לוגיסטית") ||
      h.includes("יחידת מידה") ||
      h.includes("מחיר נטו")
  )
  // בגיליון מילון_לוגיסט תא A1 עשוי להיות ריק (" "), ולכן זיהוי לפי שם מוצר + קטגוריה/מדיה/מחיר תקין גם ללא כותרת SKU מפורשת
  return (hasSku && (hasName || hasMediaOrCategory)) || (hasName && hasMediaOrCategory)
}

function findLogisticsHeaderRowIndex(rows: string[][]): number {
  const maxScan = Math.min(rows.length, 6)
  for (let i = 0; i < maxScan; i++) {
    if (isLogisticsDictionaryHeader(rows[i])) return i
  }
  return -1
}

interface ColumnMap {
  sku: number
  name: number
  category: number
  unit: number
  keywords: number
  deposits: number
  weightKg: number
  warehouse: number
  driver: number
  listPrice: number
  discountPercent: number
  netPrice: number
  originWarehouse: number
  depositsSecondary: number
  mediaCode: number
  imageUrl: number
  videoUrl: number
}

function buildColumnMap(headerRow: string[]): ColumnMap {
  const normalized = headerRow.map(normalizeHeaderText)

  const findIdx = (predicate: (h: string, i: number) => boolean, fallback: number): number => {
    const idx = normalized.findIndex(predicate)
    return idx !== -1 ? idx : fallback
  }

  const depositsPrimaryIdx = findIdx((h) => h.includes("פקדונות"), 5)
  const depositsSecondaryIdx = normalized.findIndex(
    (h, i) => i > depositsPrimaryIdx && h.includes("פקדונות")
  )

  return {
    sku: findIdx((h) => h.includes("מקט ראשי") || h.includes("sku") || h.includes("מקט"), 0),
    name: findIdx((h) => h.includes("שם מוצר") || h.includes("קומקס"), 1),
    category: findIdx((h) => h.includes("קטגוריה"), 2),
    unit: findIdx((h) => h.includes("יחידת מידה"), 3),
    keywords: findIdx((h) => h.includes("סלנג") || h.includes("מילות מפתח"), 4),
    deposits: depositsPrimaryIdx,
    weightKg: findIdx((h) => h.includes("משקל"), 6),
    warehouse: findIdx(
      (h) => h.includes("מחסן מקור") || (h.includes("מחסן") && h.includes("ברירת מחדל")),
      7
    ),
    driver: findIdx((h) => h.includes("נהג") || h.includes("משאית"), 8),
    listPrice: findIdx((h) => h.includes("מחירון"), 9),
    discountPercent: findIdx((h) => h.includes("הנחה"), 10),
    netPrice: findIdx(
      (h) => h.includes("מחיר נטו") || h.includes("נטו לפני מעמ") || h.includes("לפני מעמ"),
      11
    ),
    originWarehouse: findIdx(
      (h) => h === "מחסן מוצא" || (h.includes("מחסן מוצא") && !h.includes("מקור")),
      12
    ),
    depositsSecondary: depositsSecondaryIdx !== -1 ? depositsSecondaryIdx : 13,
    mediaCode: findIdx((h) => h === "mediacode" || h.includes("mediacode"), 14),
    imageUrl: findIdx((h) => h === "imageurl" || h === "תמונה" || h.includes("imageurl"), 15),
    videoUrl: findIdx(
      (h) => h === "videourl" || h.includes("videourl") || h.includes("יוטיוב") || h.includes("סרטון"),
      16
    ),
  }
}

export function sheetItemToCatalogProduct(item: SheetLogisticsItem): CatalogProduct | null {
  const sku = cleanCell(item.sku)
  const productName = cleanCell(item.name)
  if (!sku || !productName) return null

  const candidate = {
    sku,
    productName,
    category: cleanCell(item.category) || "חומרי בניין",
    unit: cleanCell(item.unit) || "יח'",
    keywords: cleanCell(item.keywords),
    depositInfo: cleanCell(item.deposits) || null,
    weightKg: parseCatalogNumber(item.weightKg),
    defaultWarehouse: cleanCell(item.warehouse) || null,
    defaultDriver: cleanCell(item.driver) || null,
    listPrice: parseCatalogNumber(item.listPrice),
    discountPercent: parseCatalogDiscount(item.discountPercent),
    netPriceBeforeVat: parseCatalogNumber(item.netPriceBeforeVat ?? item.netPrice),
    originWarehouse: cleanCell(item.originWarehouse) || null,
    depositInfoSecondary: cleanCell(item.depositsSecondary) || null,
    mediaCode: cleanCell(item.mediaCode) || null,
    imageUrl: normalizeCatalogImageUrl(item.imageUrl),
  }

  const parsed = CatalogProductSchema.safeParse(candidate)
  return parsed.success ? parsed.data : null
}

/**
 * מפרק מטריצת שורות (מ-CSV או Google Sheets API v4) לרשימת מוצרים מובנית לפי Data Contract v1.0
 */
export function parseSheetRowsToItems(rows: string[][]): SheetLogisticsItem[] {
  if (!rows || rows.length < 2) return []

  const detectedHeaderIdx = findLogisticsHeaderRowIndex(rows)
  const headerIdx = detectedHeaderIdx >= 0 ? detectedHeaderIdx : 0
  const colsMap = buildColumnMap(rows[headerIdx])
  const items: SheetLogisticsItem[] = []
  const seenSkus = new Set<string>()

  for (let i = headerIdx + 1; i < rows.length; i++) {
    const row = rows[i]
    if (!row || row.length === 0) continue

    const sku = cleanCell(row[colsMap.sku])
    const name = cleanCell(row[colsMap.name])
    if (!sku || !name) continue

    const skuKey = sku.toLowerCase()
    if (seenSkus.has(skuKey)) continue
    seenSkus.add(skuKey)

    const category = cleanCell(row[colsMap.category]) || "חומרי בניין"
    const unit = cleanCell(row[colsMap.unit]) || "יח'"
    const keywords = cleanCell(row[colsMap.keywords])
    const deposits = cleanCell(row[colsMap.deposits])
    const weightKg = parseNumericCell(row[colsMap.weightKg])
    const warehouse = cleanCell(row[colsMap.warehouse])
    const driver = cleanCell(row[colsMap.driver])

    const listPrice = parseNumericCell(row[colsMap.listPrice])
    const discountPercent = parseDiscountCell(row[colsMap.discountPercent])
    const netPriceBeforeVat = parseNumericCell(row[colsMap.netPrice])
    const originWarehouse = cleanCell(row[colsMap.originWarehouse])
    const depositsSecondary = cleanCell(row[colsMap.depositsSecondary])
    const mediaCode = cleanCell(row[colsMap.mediaCode])

    const rawImageUrl = cleanCell(row[colsMap.imageUrl])
    const rawVideoUrl = cleanCell(row[colsMap.videoUrl])

    let techUrl: string | undefined
    let technicalInfo: string | undefined
    let embeddedYoutubeInKeywords: string | undefined

    if (keywords) {
      const techMatch = keywords.match(/מידע טכני:\s*([\s\S]+)/i)
      if (techMatch?.[1]) {
        technicalInfo = techMatch[1].trim()
      }

      const urlMatches = keywords.match(/https?:\/\/[^\s)>"']+/gi) || []
      for (const rawUrl of urlMatches) {
        const cleanUrl = rawUrl.replace(/[.,;)]+$/, "")
        if (isYouTubeUrl(cleanUrl)) {
          if (!embeddedYoutubeInKeywords) embeddedYoutubeInKeywords = cleanUrl
        } else if (!techUrl) {
          techUrl = cleanUrl
        }
      }
    }

    const imageUrl = !isYouTubeUrl(rawImageUrl) ? normalizeProductImageUrl(rawImageUrl) : undefined
    let videoUrl = normalizeProductVideoUrl(rawVideoUrl)

    if (!videoUrl && isYouTubeUrl(rawImageUrl)) {
      videoUrl = normalizeProductVideoUrl(rawImageUrl)
    }
    if (!videoUrl && embeddedYoutubeInKeywords) {
      videoUrl = embeddedYoutubeInKeywords
    }

    let youtubeUrl = isYouTubeUrl(videoUrl) ? videoUrl : embeddedYoutubeInKeywords

    if (!youtubeUrl && (sku === "112260" || name.includes("גבס ירוק 260"))) {
      youtubeUrl = "https://www.youtube.com/watch?v=6B0Ih74mpkk"
      if (!videoUrl) videoUrl = youtubeUrl
    }

    items.push({
      sku,
      name,
      category,
      unit,
      keywords,
      deposits,
      weightKg,
      warehouse,
      driver,
      listPrice,
      discountPercent,
      netPrice: netPriceBeforeVat,
      netPriceBeforeVat,
      originWarehouse: originWarehouse || undefined,
      depositsSecondary: depositsSecondary || undefined,
      mediaCode: mediaCode || undefined,
      imageUrl,
      videoUrl,
      youtubeUrl,
      techUrl,
      technicalInfo,
    })
  }

  return items
}

/**
 * שולף ומעדכן את המילון הלוגיסטי מגיליון מלאי המוצרים כולל מטא-דאטה של מקור ועדכניות (stale/cache)
 */
export async function fetchSheetLogisticsDictionaryWithMeta(
  forceRefresh = false
): Promise<SheetLogisticsFetchResult> {
  const now = Date.now()
  if (
    !forceRefresh &&
    cachedDictionary &&
    cachedDictionary.length > 0 &&
    now - lastFetchTime < CACHE_TTL_MS
  ) {
    return {
      items: cachedDictionary,
      source: "cache",
      fetchedAt: lastFetchedAtIso || new Date(lastFetchTime).toISOString(),
      isStale: false,
    }
  }

  const candidateUrls = [
    ...LOGISTICS_TAB_NAMES.map(
      (name) =>
        `https://docs.google.com/spreadsheets/d/${LOGISTICS_SPREADSHEET_ID}/gviz/tq?tqx=out:csv&sheet=${encodeURIComponent(
          name
        )}`
    ),
    `https://docs.google.com/spreadsheets/d/${LOGISTICS_SPREADSHEET_ID}/gviz/tq?tqx=out:csv&gid=${LOGISTICS_TAB_GID}`,
    `https://docs.google.com/spreadsheets/d/${LOGISTICS_SPREADSHEET_ID}/export?format=csv&gid=${LOGISTICS_TAB_GID}`,
    `https://docs.google.com/spreadsheets/d/${LOGISTICS_SPREADSHEET_ID}/gviz/tq?tqx=out:csv&gid=${LOGISTICS_LEGACY_TAB_GID}`,
    `https://docs.google.com/spreadsheets/d/${LOGISTICS_SPREADSHEET_ID}/export?format=csv&gid=${LOGISTICS_LEGACY_TAB_GID}`,
  ]

  for (const exportUrl of candidateUrls) {
    try {
      const controller = new AbortController()
      const timeout = setTimeout(() => controller.abort(), 9000)

      const response = await fetch(exportUrl, {
        signal: controller.signal,
        headers: {
          "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) Noa-AI-Logistics/2.0",
        },
        cache: forceRefresh ? "no-store" : "default",
      })
      clearTimeout(timeout)

      if (!response.ok) {
        console.warn(`[SheetDictionary] HTTP ${response.status} from ${exportUrl}`)
        continue
      }

      const csvData = await response.text()
      if (!csvData || csvData.trim().startsWith("<!DOCTYPE") || csvData.trim().startsWith("<html")) {
        continue
      }

      const rows = parseCsv(csvData)
      if (rows.length < 2) continue

      const headerRowIdx = findLogisticsHeaderRowIndex(rows)
      if (headerRowIdx === -1) {
        console.warn(`[SheetDictionary] Skipping unexpected tab header from ${exportUrl}:`, rows[0].slice(0, 5))
        continue
      }

      const items = parseSheetRowsToItems(rows.slice(headerRowIdx))
      if (items.length > 0) {
        const fetchedIso = new Date(now).toISOString()
        cachedDictionary = items
        lastFetchTime = now
        lastFetchedAtIso = fetchedIso
        return {
          items,
          source: "sheet",
          fetchedAt: fetchedIso,
          isStale: false,
        }
      }
    } catch (err) {
      console.warn(`[SheetDictionary] Error fetching ${exportUrl}:`, err)
    }
  }

  if (cachedDictionary && cachedDictionary.length > 0) {
    return {
      items: cachedDictionary,
      source: "cache",
      fetchedAt: lastFetchedAtIso || new Date(lastFetchTime || now).toISOString(),
      isStale: true,
    }
  }

  return {
    items: [],
    source: "fallback",
    fetchedAt: new Date(now).toISOString(),
    isStale: true,
  }
}

/**
 * שולף ומעדכן את המילון הלוגיסטי מגיליון מלאי המוצרים
 */
export async function fetchSheetLogisticsDictionary(forceRefresh = false): Promise<SheetLogisticsItem[]> {
  const result = await fetchSheetLogisticsDictionaryWithMeta(forceRefresh)
  return result.items
}

export function clearSheetLogisticsCache(): void {
  cachedDictionary = null
  lastFetchTime = 0
  lastFetchedAtIso = ""
}

/**
 * ניקוד רלוונטיות מהיר לחיפוש פריטים בתוך 2,489 השורות של הגיליון
 */
export function scoreLogisticsItem(item: SheetLogisticsItem, normalizedQuery: string, tokens: string[]): number {
  let score = 0
  const skuLower = item.sku.toLowerCase()
  const mediaCodeLower = (item.mediaCode || "").toLowerCase()
  const nameLower = item.name.toLowerCase()
  const categoryLower = item.category.toLowerCase()
  const keywordsLower = item.keywords.toLowerCase()

  if (skuLower === normalizedQuery || (mediaCodeLower && mediaCodeLower === normalizedQuery)) {
    return 1000
  }

  // בדיקת מק"ט בתוך משפט (לדוגמה "מק"ט 10002")
  if (skuLower.length >= 3 && normalizedQuery.includes(skuLower)) {
    score += 500
  }
  if (mediaCodeLower && normalizedQuery.includes(mediaCodeLower)) {
    score += 400
  }
  if (skuLower.startsWith(normalizedQuery)) {
    score += 300
  }

  if (nameLower === normalizedQuery) {
    score += 250
  } else if (nameLower.includes(normalizedQuery)) {
    score += 120
  } else if (normalizedQuery.length >= 3 && normalizedQuery.includes(nameLower) && nameLower.length >= 3) {
    score += 90
  }

  if (categoryLower.includes(normalizedQuery)) {
    score += 45
  }
  if (keywordsLower.includes(normalizedQuery)) {
    score += 65
  }

  if (tokens.length > 0) {
    let matchedTokenCount = 0
    for (const token of tokens) {
      let tokenHit = false
      if (skuLower === token) {
        score += 200
        tokenHit = true
      } else if (skuLower.includes(token)) {
        score += 80
        tokenHit = true
      }
      if (nameLower.includes(token)) {
        score += 35
        tokenHit = true
      }
      if (keywordsLower.includes(token)) {
        score += 20
        tokenHit = true
      }
      if (categoryLower.includes(token)) {
        score += 12
        tokenHit = true
      }
      if (tokenHit) matchedTokenCount++
    }
    if (matchedTokenCount === tokens.length && tokens.length > 1) {
      score += 80
    }
  }

  return score
}

export interface SearchLogisticsOptions {
  category?: string
  hasPriceOnly?: boolean
  hasVideoOnly?: boolean
  hasImageOnly?: boolean
  limit?: number
  offset?: number
  forceRefresh?: boolean
}

export interface SearchLogisticsResult {
  items: SheetLogisticsItem[]
  total: number
  totalCatalogCount: number
  categories: string[]
}

/**
 * חיפוש, סינון ודיפדוף בכל מאגר המלאי מגיליון מילון_לוגיסטי
 */
export async function searchSheetLogistics(
  query = "",
  options: SearchLogisticsOptions = {}
): Promise<SearchLogisticsResult> {
  const dict = await fetchSheetLogisticsDictionary(options.forceRefresh ?? false)
  const categoriesSet = new Set<string>()
  for (const item of dict) {
    if (item.category) categoriesSet.add(item.category)
  }
  const categories = Array.from(categoriesSet).sort((a, b) => a.localeCompare(b, "he"))

  let filtered = dict

  if (options.category && options.category !== "all") {
    filtered = filtered.filter((item) => item.category === options.category)
  }
  if (options.hasPriceOnly) {
    filtered = filtered.filter((item) => item.netPrice !== null && item.netPrice !== undefined || (item.listPrice !== null && item.listPrice !== undefined))
  }
  if (options.hasVideoOnly) {
    filtered = filtered.filter((item) => Boolean(item.videoUrl || item.youtubeUrl))
  }
  if (options.hasImageOnly) {
    filtered = filtered.filter((item) => Boolean(item.imageUrl))
  }

  const normalizedQuery = query
    .trim()
    .toLowerCase()
    .replace(/["״׳]/g, "")

  let ranked: SheetLogisticsItem[] = filtered

  if (normalizedQuery) {
    const tokens = normalizedQuery
      .split(/[\s,;|/\\+\-()]+/)
      .map((t) => t.trim())
      .filter((t) => t.length >= 2 || /^\d+$/.test(t))

    const scored: { item: SheetLogisticsItem; score: number }[] = []
    for (const item of filtered) {
      const score = scoreLogisticsItem(item, normalizedQuery, tokens)
      if (score > 0) {
        scored.push({ item, score })
      }
    }

    scored.sort((a, b) => {
      if (b.score !== a.score) return b.score - a.score
      const aHasNet = a.item.netPrice != null ? 1 : 0
      const bHasNet = b.item.netPrice != null ? 1 : 0
      if (bHasNet !== aHasNet) return bHasNet - aHasNet
      return a.item.name.localeCompare(b.item.name, "he")
    })

    ranked = scored.map((s) => s.item)
  }

  const offset = Math.max(0, options.offset ?? 0)
  const limit = Math.max(1, Math.min(200, options.limit ?? 30))
  const paged = ranked.slice(offset, offset + limit)

  return {
    items: paged,
    total: ranked.length,
    totalCatalogCount: dict.length,
    categories,
  }
}

/**
 * חיפוש פריט בודד במילון הלוגיסטי לפי מק"ט, mediaCode, שם או מילות מפתח
 */
export async function findSheetProduct(query: string): Promise<SheetLogisticsItem | null> {
  const dict = await fetchSheetLogisticsDictionary()
  if (!query || !dict.length) return null

  const clean = query.trim().toLowerCase()

  // 1. התאמת מק"ט או mediaCode מדויקת
  const bySku = dict.find(
    (item) =>
      item.sku.toLowerCase() === clean ||
      (item.mediaCode && item.mediaCode.toLowerCase() === clean)
  )
  if (bySku) return bySku

  // 2. חיפוש מדורג
  const searchRes = await searchSheetLogistics(query, { limit: 1 })
  return searchRes.items[0] || null
}

/**
 * שליפת כל הפריטים שיש להם קישור תמונה פעיל בגיליון
 */
export async function getSheetProductsWithImages(): Promise<SheetLogisticsItem[]> {
  const dict = await fetchSheetLogisticsDictionary()
  return dict.filter((item) => Boolean(item.imageUrl))
}
