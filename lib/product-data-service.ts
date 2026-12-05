/**
 * lib/product-data-service.ts
 *
 * Service to fetch and look up live product inventory from the connected Google Sheet:
 * Spreadsheet ID: 1FsLseQrKbIj_AvlE6-dW4J12Gr88P3uaoFVBjEcUjsw
 * Tab: מילון_לוגיסטי (gid=769309855 / מילון_לוגיסט)
 *
 * Supports all 17 columns:
 * SKU, Name, Category, Unit, Keywords, Deposits, Weight (kg), Default Warehouse,
 * Default Driver, List Price, Discount %, Net Price, Origin Warehouse,
 * Secondary Deposits, mediaCode, imageUrl, videoUrl.
 */

import {
  LOGISTICS_SPREADSHEET_ID,
  LOGISTICS_TAB_GID,
  fetchSheetLogisticsDictionary,
  clearSheetLogisticsCache,
  parseCsv,
  parseSheetRowsToItems,
  normalizeProductImageUrl,
  normalizeProductVideoUrl,
  isYouTubeUrl,
  searchSheetLogistics,
  type SheetLogisticsItem,
  type SearchLogisticsOptions,
  type SearchLogisticsResult,
} from "./sheet-logistics-dictionary"

export {
  normalizeProductImageUrl,
  normalizeProductVideoUrl,
  searchSheetLogistics,
  type SheetLogisticsItem,
  type SearchLogisticsOptions,
  type SearchLogisticsResult,
}

export interface ProductRecord {
  /** Stock Keeping Unit (מק״ט ראשי SKU) */
  sku: string
  /** Official product name (קומקס) */
  name: string
  /** Logistic category */
  category?: string
  /** Unit of measurement (שק, בלה, יח', etc.) */
  unit?: string
  /** Search keywords and slang terms */
  keywords?: string
  /** Pallet and deposit specifications */
  deposits?: string
  /** Weight in kilograms per unit */
  weightKg?: number | null
  /** Default dispatch warehouse */
  warehouse?: string
  /** Default assigned driver or vehicle */
  driver?: string
  /** List price before discount (₪) */
  listPrice?: number | null
  /** Discount percentage (%) */
  discountPercent?: number | string | null
  /** Net price before VAT (₪) — primary display price */
  netPriceBeforeVat?: number | null
  /** Net price before VAT alias (₪) */
  netPrice?: number | null
  /** Origin warehouse (מחסן מוצא) */
  originWarehouse?: string
  /** Secondary deposit classification */
  depositsSecondary?: string
  /** Media code (e.g. SKU_10002) */
  mediaCode?: string
  /** Resolved Product Image URL (imageUrl column or local upload) */
  imageUrl?: string
  /** Product Video URL (videoUrl column) */
  videoUrl?: string
  /** Official YouTube URL if videoUrl is YouTube or from training catalog */
  youtubeUrl?: string
  /** Data resolution source */
  source: "apps_script" | "google_sheet" | "cache"
}

export interface ProductLookupResult {
  found: boolean
  sku: string
  product?: ProductRecord
  imageUrl?: string
  localImageUrl?: string | null
  sheetImageUrl?: string | null
  videoUrl?: string | null
  youtubeUrl?: string | null
  source?: "local_upload" | "sheet_image_url" | "catalog_default" | "none"
  hasLocalFile?: boolean
  hasSheetUrl?: boolean
  hasVideoUrl?: boolean
}

/**
 * Safely inspects local disk on server side for product image existence without breaking client bundling
 */
function checkLocalProductImage(cleanSku: string): { localUrl: string | null; isReal: boolean } {
  if (typeof window !== "undefined") {
    return { localUrl: `/products/${cleanSku}.jpg`, isReal: false }
  }
  try {
    const fs = (eval("require"))("fs")
    const path = (eval("require"))("path")
    const productsDir = path.join(process.cwd(), "public/products")

    const rootDir = process.cwd()
    const exts = ["jpg", "png", "jpeg", "webp", "svg"]
    for (const ext of exts) {
      const rootCandidate = path.join(rootDir, `${cleanSku}.${ext}`)
      const targetCandidate = path.join(productsDir, `${cleanSku}.${ext}`)
      if (fs.existsSync(rootCandidate) && !fs.existsSync(targetCandidate)) {
        try {
          fs.copyFileSync(rootCandidate, targetCandidate)
        } catch {}
      }

      if (fs.existsSync(targetCandidate)) {
        const stats = fs.statSync(targetCandidate)
        if (stats.size > 100) {
          return {
            localUrl: `/products/${cleanSku}.${ext}`,
            isReal: ext !== "svg" && stats.size > 1000,
          }
        }
      }
    }
  } catch {
    // non-node environment
  }
  return { localUrl: null, isReal: false }
}

export interface ProductServiceConfig {
  /** Optional custom Google Apps Script endpoint URL */
  scriptUrl?: string
  /** Google Spreadsheet ID */
  spreadsheetId?: string
  /** Sheet tab name or GID */
  tabName?: string
  tabGid?: string
  /** In-memory cache duration in milliseconds (default: 60,000ms / 1 min) */
  cacheTtlMs?: number
  /** Request timeout in milliseconds (default: 9,000ms) */
  timeoutMs?: number
  /** Bypass cache and force reload */
  forceRefresh?: boolean
}

export const DEFAULT_APPS_SCRIPT_URL = ""
export const DEFAULT_SPREADSHEET_ID = LOGISTICS_SPREADSHEET_ID
export const DEFAULT_TAB_GID = LOGISTICS_TAB_GID
export const DEFAULT_TAB_NAME = "מילון_לוגיסטי"
export const DEFAULT_FALLBACK_IMAGE = "/products/default-building-material.svg"

let cachedProducts: Map<string, ProductRecord> = new Map()
let cachedByMediaCode: Map<string, ProductRecord> = new Map()
let lastCacheTimestamp = 0

function mapSheetItemToProductRecord(item: SheetLogisticsItem): ProductRecord {
  return {
    sku: item.sku,
    name: item.name || `מוצר ${item.sku}`,
    category: item.category || undefined,
    unit: item.unit || undefined,
    keywords: item.keywords || undefined,
    deposits: item.deposits || undefined,
    weightKg: item.weightKg ?? null,
    warehouse: item.warehouse || undefined,
    driver: item.driver || undefined,
    listPrice: item.listPrice ?? null,
    discountPercent: item.discountPercent ?? null,
    netPriceBeforeVat: item.netPriceBeforeVat ?? item.netPrice ?? null,
    netPrice: item.netPriceBeforeVat ?? item.netPrice ?? null,
    originWarehouse: item.originWarehouse || undefined,
    depositsSecondary: item.depositsSecondary || undefined,
    mediaCode: item.mediaCode || undefined,
    imageUrl: item.imageUrl || undefined,
    videoUrl: item.videoUrl || undefined,
    youtubeUrl: item.youtubeUrl || (isYouTubeUrl(item.videoUrl) ? item.videoUrl : undefined),
    source: "google_sheet",
  }
}

/**
 * Fetches full product inventory directly from the connected Google Sheet (מילון_לוגיסטי / gid=769309855)
 * or an explicitly configured scriptUrl / custom spreadsheetId.
 */
export async function fetchProductDataFromScript(
  config: ProductServiceConfig = {}
): Promise<ProductRecord[]> {
  const scriptUrl = config.scriptUrl
  const spreadsheetId = config.spreadsheetId || DEFAULT_SPREADSHEET_ID
  const cacheTtlMs = config.cacheTtlMs ?? 60 * 1000
  const timeoutMs = config.timeoutMs ?? 9000
  const forceRefresh = config.forceRefresh ?? false

  const now = Date.now()
  if (
    !forceRefresh &&
    !scriptUrl &&
    spreadsheetId === DEFAULT_SPREADSHEET_ID &&
    cachedProducts.size > 0 &&
    now - lastCacheTimestamp < cacheTtlMs
  ) {
    return Array.from(cachedProducts.values())
  }

  // 1. Only use Apps Script if caller explicitly provides scriptUrl
  if (scriptUrl) {
    try {
      const controller = new AbortController()
      const timer = setTimeout(() => controller.abort(), timeoutMs)

      const response = await fetch(scriptUrl, {
        method: "GET",
        headers: {
          Accept: "application/json, text/plain, */*",
          "User-Agent": "Noa-AI-Logistics/2.0",
        },
        signal: controller.signal,
      })
      clearTimeout(timer)

      if (response.ok) {
        const contentType = response.headers.get("content-type") || ""
        if (contentType.includes("application/json")) {
          const json = await response.json()
          const rawList = Array.isArray(json)
            ? json
            : Array.isArray(json?.data)
            ? json.data
            : Array.isArray(json?.products)
            ? json.products
            : null

          if (rawList && rawList.length > 0) {
            const mapped: ProductRecord[] = []
            for (const item of rawList) {
              const sku = String(
                item.sku || item.SKU || item["מק״ט ראשי (SKU)"] || item["מק\"ט"] || item.itemCode || ""
              ).trim()
              if (!sku) continue

              const imageUrl = normalizeProductImageUrl(
                item.imageUrl || item.image || item.Image || item["תמונה"] || ""
              )
              const videoUrl = normalizeProductVideoUrl(
                item.videoUrl || item.video || item["סרטון"] || ""
              )

              mapped.push({
                sku,
                name: String(
                  item.name || item["שם מוצר רשמי (קומקס)"] || item["שם מוצר"] || `מוצר ${sku}`
                ),
                category: item.category || item["קטגוריה לוגיסטית"],
                unit: item.unit || item["יחידת מידה"],
                keywords: item.keywords || item["סלנג ומילות מפתח לנרמול AI"],
                deposits: item.deposits || item["סיווג וחישוב פקדונות"],
                weightKg:
                  item.weightKg != null && item.weightKg !== ""
                    ? Number(item.weightKg)
                    : item["משקל יח' (ק\"ג)"] != null && item["משקל יח' (ק\"ג)"] !== ""
                    ? Number(item["משקל יח' (ק\"ג)"])
                    : null,
                warehouse: item.warehouse || item["מחסן מקור ברירת מחדל"],
                driver: item.driver || item["שיוך נהג ומשאית ברירת מחדל"],
                listPrice: item.listPrice != null && item.listPrice !== "" ? Number(item.listPrice) : null,
                discountPercent:
                  item.discountPercent != null && item.discountPercent !== ""
                    ? item.discountPercent
                    : null,
                netPriceBeforeVat:
                  item.netPriceBeforeVat != null && item.netPriceBeforeVat !== ""
                    ? Number(item.netPriceBeforeVat)
                    : item.netPrice != null && item.netPrice !== ""
                    ? Number(item.netPrice)
                    : null,
                netPrice:
                  item.netPriceBeforeVat != null && item.netPriceBeforeVat !== ""
                    ? Number(item.netPriceBeforeVat)
                    : item.netPrice != null && item.netPrice !== ""
                    ? Number(item.netPrice)
                    : null,
                originWarehouse: item.originWarehouse || item["מחסן מוצא"],
                mediaCode: item.mediaCode,
                imageUrl,
                videoUrl,
                youtubeUrl: isYouTubeUrl(videoUrl) ? videoUrl : undefined,
                source: "apps_script",
              })
            }

            if (mapped.length > 0) {
              cachedProducts = new Map(mapped.map((p) => [p.sku.toLowerCase(), p]))
              cachedByMediaCode = new Map(
                mapped.filter((p) => p.mediaCode).map((p) => [p.mediaCode!.toLowerCase(), p])
              )
              lastCacheTimestamp = now
              return mapped
            }
          }
        }
      }
    } catch (scriptErr) {
      console.warn("[ProductDataService] Custom Apps Script failed, falling back to Google Sheet:", scriptErr)
    }
  }

  // 2. Default logistics sheet (uses gid=769309855 + full 17-col parser + header validation)
  if (spreadsheetId === DEFAULT_SPREADSHEET_ID && !config.tabName && !config.tabGid) {
    const items = await fetchSheetLogisticsDictionary(forceRefresh)
    const mapped = items.map(mapSheetItemToProductRecord)
    if (mapped.length > 0) {
      cachedProducts = new Map(mapped.map((p) => [p.sku.toLowerCase(), p]))
      cachedByMediaCode = new Map(
        mapped.filter((p) => p.mediaCode).map((p) => [p.mediaCode!.toLowerCase(), p])
      )
      lastCacheTimestamp = now
    }
    return mapped
  }

  // 3. Custom spreadsheet fallback
  try {
    const queryParam = config.tabGid
      ? `gid=${encodeURIComponent(config.tabGid)}`
      : `sheet=${encodeURIComponent(config.tabName || DEFAULT_TAB_NAME)}`
    const exportUrl = `https://docs.google.com/spreadsheets/d/${spreadsheetId}/gviz/tq?tqx=out:csv&${queryParam}`

    const controller = new AbortController()
    const timer = setTimeout(() => controller.abort(), timeoutMs)

    const response = await fetch(exportUrl, {
      method: "GET",
      headers: {
        Accept: "text/csv, text/plain, */*",
        "User-Agent": "Noa-AI-Logistics/2.0",
      },
      signal: controller.signal,
    })
    clearTimeout(timer)

    if (!response.ok) {
      throw new Error(`Failed to fetch sheet CSV: ${response.status} ${response.statusText}`)
    }

    const csvText = await response.text()
    const rows = parseCsv(csvText)
    const parsedItems = parseSheetRowsToItems(rows)
    const mapped = parsedItems.map(mapSheetItemToProductRecord)
    if (mapped.length > 0) {
      cachedProducts = new Map(mapped.map((p) => [p.sku.toLowerCase(), p]))
      cachedByMediaCode = new Map(
        mapped.filter((p) => p.mediaCode).map((p) => [p.mediaCode!.toLowerCase(), p])
      )
      lastCacheTimestamp = now
    }
    return mapped
  } catch (err) {
    console.error("[ProductDataService] Error loading custom sheet:", err)
    return Array.from(cachedProducts.values())
  }
}

/**
 * Looks up a single product by SKU or mediaCode, returning imageUrl, videoUrl, pricing & logistics fields.
 */
export async function lookupProductBySku(
  sku: string,
  config: ProductServiceConfig = {}
): Promise<ProductLookupResult> {
  const rawClean = String(sku || "").trim().toLowerCase()
  if (!rawClean) {
    return { found: false, sku: "" }
  }

  // Strip SKU_ prefix if queried via mediaCode like SKU_10002
  const normalizedNumericSku = rawClean.startsWith("sku_") ? rawClean.slice(4) : rawClean

  const localCheck = checkLocalProductImage(normalizedNumericSku)
  await fetchProductDataFromScript(config)

  let product =
    cachedProducts.get(rawClean) ||
    cachedProducts.get(normalizedNumericSku) ||
    cachedByMediaCode.get(rawClean)

  if (!product) {
    for (const [key, item] of cachedProducts.entries()) {
      if (key.includes(normalizedNumericSku) || normalizedNumericSku.includes(key)) {
        product = item
        break
      }
    }
  }

  const sheetImageUrl = product?.imageUrl || null
  const localImageUrl = localCheck.localUrl
  const videoUrl = product?.videoUrl || null
  const youtubeUrl =
    product?.youtubeUrl ||
    (videoUrl && isYouTubeUrl(videoUrl) ? videoUrl : null) ||
    (normalizedNumericSku === "112260" ? "https://www.youtube.com/watch?v=6B0Ih74mpkk" : null)

  const hasLocalFile = Boolean(localImageUrl)
  const hasSheetUrl = Boolean(sheetImageUrl)
  const hasVideoUrl = Boolean(videoUrl || youtubeUrl)

  let chosenImageUrl: string | undefined = undefined
  let source: ProductLookupResult["source"] = "none"

  if (localCheck.isReal && localImageUrl) {
    chosenImageUrl = localImageUrl
    source = "local_upload"
  } else if (sheetImageUrl) {
    chosenImageUrl = sheetImageUrl
    source = "sheet_image_url"
  } else if (localImageUrl) {
    chosenImageUrl = localImageUrl
    source = "catalog_default"
  }

  if (product || hasLocalFile) {
    const finalProduct: ProductRecord = product || {
      sku: normalizedNumericSku,
      name: `מוצר מק"ט ${normalizedNumericSku}`,
      category: "חומרי בניין",
      unit: "יח'",
      source: "cache",
      imageUrl: chosenImageUrl,
      videoUrl: videoUrl || youtubeUrl || undefined,
      youtubeUrl: youtubeUrl || undefined,
    }

    return {
      found: true,
      sku: finalProduct.sku,
      product: {
        ...finalProduct,
        imageUrl: chosenImageUrl,
        videoUrl: videoUrl || youtubeUrl || undefined,
        youtubeUrl: youtubeUrl || undefined,
      },
      imageUrl: chosenImageUrl,
      localImageUrl,
      sheetImageUrl,
      videoUrl: videoUrl || youtubeUrl,
      youtubeUrl,
      source,
      hasLocalFile,
      hasSheetUrl,
      hasVideoUrl,
    }
  }

  return { found: false, sku, videoUrl: null, youtubeUrl: null }
}

/**
 * Returns the Image URL for a given SKU from the connected Google Sheet or local cache.
 */
export async function getProductImageUrlBySku(
  sku: string,
  fallback: string = DEFAULT_FALLBACK_IMAGE
): Promise<string> {
  const result = await lookupProductBySku(sku)
  if (result.found && result.imageUrl) {
    return result.imageUrl
  }
  return fallback
}

/**
 * Batch lookup of product images for multiple SKUs.
 */
export async function batchLookupProductImages(
  skus: string[],
  config: ProductServiceConfig = {}
): Promise<Map<string, string>> {
  await fetchProductDataFromScript(config)
  const results = new Map<string, string>()

  for (const rawSku of skus) {
    const clean = String(rawSku).trim().toLowerCase()
    const numeric = clean.startsWith("sku_") ? clean.slice(4) : clean
    const product = cachedProducts.get(clean) || cachedProducts.get(numeric) || cachedByMediaCode.get(clean)
    if (product?.imageUrl) {
      results.set(product.sku, product.imageUrl)
    }
  }

  return results
}

/**
 * Clears in-memory product cache to force fresh sheet reload.
 */
export function clearProductDataCache(): void {
  cachedProducts.clear()
  cachedByMediaCode.clear()
  lastCacheTimestamp = 0
  clearSheetLogisticsCache()
}

/**
 * Extracts a candidate SKU number or mediaCode from user text (e.g., "10002", "SKU_10002", "מק\"ט 11511").
 */
export function extractSkuFromText(text: string): string | null {
  if (!text) return null
  const cleaned = text.trim()

  // 1. mediaCode format: SKU_10002
  const mediaCodeMatch = cleaned.match(/\bSKU_(\d{3,7})\b/i)
  if (mediaCodeMatch && mediaCodeMatch[1]) {
    return mediaCodeMatch[1]
  }

  // 2. Explicit pattern: מק"ט / מקט / מק״ט / sku / מוצר followed by digits
  const explicitMatch = cleaned.match(/(?:מק["״]?ט|מקט|sku|פריט|מוצר)\s*[:#-]?\s*(\d{4,7})/i)
  if (explicitMatch && explicitMatch[1]) {
    return explicitMatch[1]
  }

  // 3. Standalone or delimited 4-7 digit number
  const digitMatch = cleaned.match(/\b(1\d{4,5}|6\d{4}|[1-9]\d{3,6})\b/)
  if (digitMatch && digitMatch[1]) {
    return digitMatch[1]
  }

  return null
}
