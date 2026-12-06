/**
 * lib/product-media-server.ts
 *
 * מודול צד-שרת לסנכרון מלאי המוצרים, התמונות והסרטונים של ח. סבן:
 * 1. סריקה דינמית של קבצים מקומיים ב-public/products/
 * 2. חיבור חי לגיליון מילון_לוגיסטי (Google Sheet ID: 1FsLseQrKbIj_AvlE6-dW4J12Gr88P3uaoFVBjEcUjsw, gid=769309855)
 *    כולל כל 17 העמודות: מק"ט, שם רשמי, קטגוריה, יח' מידה, מילות מפתח, פקדונות, משקל, מחסן, נהג,
 *    מחיר מחירון (₪), אחוז הנחה (%), מחיר נטו לפני מע"מ (₪), מחסן מוצא, mediaCode, imageUrl, videoUrl.
 * 3. שליפה ממוקדת לפי חיפוש בזמן אמת (כדי לתמוך ב-2,489 מוצרים מבלי להעמיס על חלון ההקשר של המודל).
 */

import fs from "fs"
import path from "path"
import { PRODUCT_MEDIA_CATALOG } from "./product-media"
import {
  LOGISTICS_SPREADSHEET_ID,
  fetchSheetLogisticsDictionary,
  searchSheetLogistics,
  isYouTubeUrl,
  type SheetLogisticsItem,
} from "./sheet-logistics-dictionary"
import { extractSkuFromText } from "./product-data-service"
import { TRAINING_PRODUCTS } from "./training-videos"

export interface ScannedProductMedia {
  sku: string
  name: string
  url: string
  fileName: string
  fileSize: number
  isRealUpload: boolean
  source: "local_upload" | "sheet_image_url" | "catalog_default"
}

export interface ResolvedProductMedia {
  sku: string
  name: string
  primaryUrl: string
  localUrl: string | null
  sheetUrl: string | null
  videoUrl: string | null
  youtubeUrl: string | null
  hasLocalFile: boolean
  hasSheetUrl: boolean
  hasVideoUrl: boolean
  isRealLocalUpload: boolean
  source: "local_upload" | "sheet_image_url" | "catalog_default" | "fallback"
  sheetItem?: SheetLogisticsItem | null
}

const PRODUCTS_DIR = path.join(process.cwd(), "public/products")
const MEDIA_SCAN_TTL_MS = 60 * 1000
let cachedScanResult: { data: Record<string, ScannedProductMedia>; cachedAt: number } | null = null
let cachedMediaPrompt: { text: string; cachedAt: number } | null = null

/**
 * מסנכרן אוטומטית קבצי תמונה שהועלו לשורש המערכת (process.cwd()) ישירות ל-public/products
 */
function syncRootUploadedImages(): void {
  try {
    const rootDir = process.cwd()
    if (!fs.existsSync(PRODUCTS_DIR)) {
      fs.mkdirSync(PRODUCTS_DIR, { recursive: true })
    }

    const rootFiles = fs.readdirSync(rootDir)
    const imgExtRegex = /^\d+\.(jpg|jpeg|png|webp|svg)$/i

    for (const file of rootFiles) {
      if (imgExtRegex.test(file)) {
        const rootPath = path.join(rootDir, file)
        const targetPath = path.join(PRODUCTS_DIR, file)

        try {
          const stats = fs.statSync(rootPath)
          if (stats.isFile() && stats.size > 0) {
            if (!fs.existsSync(targetPath) || fs.statSync(targetPath).size !== stats.size) {
              fs.copyFileSync(rootPath, targetPath)
              console.log(`[ProductMediaServer] Synced root image ${file} to public/products/`)
            }
          }
        } catch (e) {
          console.warn(`[ProductMediaServer] Error syncing root image ${file}:`, e)
        }
      }
    }
  } catch (err) {
    console.warn("[ProductMediaServer] Failed root sync check:", err)
  }
}

/**
 * סורק את ספריית public/products ומחזיר מיפוי עדכני של כל המק"טים לקובץ התמונה המקומי שלהם (עם מטמון 60 שניות)
 */
export function scanProductMediaFiles(forceRefresh = false): Record<string, ScannedProductMedia> {
  if (!forceRefresh && cachedScanResult && Date.now() - cachedScanResult.cachedAt < MEDIA_SCAN_TTL_MS) {
    return cachedScanResult.data
  }

  const result: Record<string, ScannedProductMedia> = {}

  try {
    syncRootUploadedImages()

    if (!fs.existsSync(PRODUCTS_DIR)) {
      fs.mkdirSync(PRODUCTS_DIR, { recursive: true })
      cachedScanResult = { data: result, cachedAt: Date.now() }
      return result
    }

    const files = fs.readdirSync(PRODUCTS_DIR)

    const extPriority: Record<string, number> = {
      ".jpg": 1,
      ".png": 2,
      ".jpeg": 3,
      ".webp": 4,
      ".svg": 5,
    }

    for (const file of files) {
      const ext = path.extname(file).toLowerCase()
      if (!extPriority[ext]) continue

      const baseName = path.basename(file, ext)
      if (baseName === "default-building-material") continue

      const filePath = path.join(PRODUCTS_DIR, file)
      const stats = fs.statSync(filePath)

      const sku = baseName
      const catalogInfo = PRODUCT_MEDIA_CATALOG[sku]
      const name = catalogInfo?.name || `מוצר מק"ט ${sku}`
      const url = `/products/${file}`
      const isRealUpload = ext !== ".svg" && stats.size > 100

      const existing = result[sku]
      if (!existing) {
        result[sku] = {
          sku,
          name,
          url,
          fileName: file,
          fileSize: stats.size,
          isRealUpload,
          source: isRealUpload ? "local_upload" : "catalog_default",
        }
      } else {
        const existingExt = path.extname(existing.fileName).toLowerCase()
        const currentScore = (isRealUpload ? 0 : 10) + (extPriority[ext] || 99)
        const existingScore = (existing.isRealUpload ? 0 : 10) + (extPriority[existingExt] || 99)

        if (currentScore < existingScore) {
          result[sku] = {
            sku,
            name,
            url,
            fileName: file,
            fileSize: stats.size,
            isRealUpload,
            source: isRealUpload ? "local_upload" : "catalog_default",
          }
        }
      }
    }
  } catch (err) {
    console.warn("Failed scanning public/products directory:", err)
  }

  cachedScanResult = { data: result, cachedAt: Date.now() }
  return result
}

/**
 * מבצע רזולוציה מלאה והיברידית של נתוני מוצר, תמונה וסרטון לפי מק"ט או mediaCode
 */
export async function resolveProductMedia(sku: string): Promise<ResolvedProductMedia> {
  const rawClean = String(sku || "").trim().toLowerCase()
  const cleanSku = rawClean.startsWith("sku_") ? rawClean.slice(4) : rawClean
  const scanned = scanProductMediaFiles()
  const local = scanned[cleanSku]

  let sheetUrl: string | null = null
  let sheetVideoUrl: string | null = null
  let sheetYoutubeUrl: string | null = null
  let sheetItem: SheetLogisticsItem | null = null
  let productName = local?.name || PRODUCT_MEDIA_CATALOG[cleanSku]?.name || `מוצר ${cleanSku}`

  try {
    const sheetItems = await fetchSheetLogisticsDictionary()
    const match = sheetItems.find(
      (i) =>
        i.sku.toLowerCase() === cleanSku ||
        i.sku.toLowerCase() === rawClean ||
        (i.mediaCode && i.mediaCode.toLowerCase() === rawClean)
    )
    if (match) {
      sheetItem = match
      if (match.imageUrl) {
        sheetUrl = match.imageUrl
      }
      if (match.videoUrl) {
        sheetVideoUrl = match.videoUrl
      }
      if (match.youtubeUrl) {
        sheetYoutubeUrl = match.youtubeUrl
      } else if (match.videoUrl && isYouTubeUrl(match.videoUrl)) {
        sheetYoutubeUrl = match.videoUrl
      }
      if (match.name) {
        productName = match.name
      }
    }
  } catch (e) {
    console.warn("[ProductMediaServer] Sheet fetch error during resolve:", e)
  }

  let youtubeUrl: string | null = sheetYoutubeUrl
  if (!youtubeUrl) {
    const trainingMatch = TRAINING_PRODUCTS.find(
      (p) => p.sku?.toLowerCase() === cleanSku || p.keywords.some((k) => k.toLowerCase() === cleanSku)
    )
    if (trainingMatch?.youtubeUrl) {
      youtubeUrl = trainingMatch.youtubeUrl
    } else if (cleanSku === "112260") {
      youtubeUrl = "https://www.youtube.com/watch?v=6B0Ih74mpkk"
    }
  }

  const videoUrl = sheetVideoUrl || youtubeUrl
  const localUrl = local ? local.url : null
  const isRealLocalUpload = Boolean(local?.isRealUpload)

  let primaryUrl = "/products/default-building-material.svg"
  let source: ResolvedProductMedia["source"] = "fallback"

  if (isRealLocalUpload && localUrl) {
    primaryUrl = localUrl
    source = "local_upload"
  } else if (sheetUrl) {
    primaryUrl = sheetUrl
    source = "sheet_image_url"
  } else if (localUrl) {
    primaryUrl = localUrl
    source = "catalog_default"
  }

  return {
    sku: sheetItem?.sku || cleanSku,
    name: productName,
    primaryUrl,
    localUrl,
    sheetUrl,
    videoUrl,
    youtubeUrl,
    hasLocalFile: Boolean(localUrl),
    hasSheetUrl: Boolean(sheetUrl),
    hasVideoUrl: Boolean(videoUrl),
    isRealLocalUpload,
    source,
    sheetItem,
  }
}

/**
 * מחזיר נתיב תמונה חי עבור מק"ט נתון
 */
export async function getLiveProductImageUrl(sku: string): Promise<string> {
  const resolved = await resolveProductMedia(sku)
  return resolved.primaryUrl
}

function formatSheetProductDetails(item: SheetLogisticsItem, resolvedPrimaryUrl?: string): string {
  const parts: string[] = [
    `- **מק״ט ראשי (SKU):** ${item.sku}${item.mediaCode ? ` | **mediaCode:** ${item.mediaCode}` : ""}`,
    `- **שם מוצר רשמי (קומקס):** ${item.name}`,
    `- **קטגוריה לוגיסטית:** ${item.category || "לא צוין"} | **יחידת מידה:** ${item.unit || "יח'"} | **משקל יח':** ${item.weightKg != null ? `${item.weightKg} ק"ג` : "לא צוין"}`,
  ]

  const warehouses: string[] = []
  if (item.warehouse) warehouses.push(`מחסן מקור ברירת מחדל: ${item.warehouse}`)
  if (item.originWarehouse) warehouses.push(`מחסן מוצא: ${item.originWarehouse}`)
  if (item.driver) warehouses.push(`שיוך נהג ומשאית: ${item.driver}`)
  if (warehouses.length > 0) parts.push(`- **לוגיסטיקה ושינוע:** ${warehouses.join(" | ")}`)

  const depositsList = [item.deposits, item.depositsSecondary]
    .filter(Boolean)
    .filter((v, idx, arr) => arr.indexOf(v) === idx)
  if (depositsList.length > 0) {
    parts.push(`- **סיווג וחישוב פקדונות:** ${depositsList.join(" / ")}`)
  }

  const priceParts: string[] = []
  if (item.listPrice != null) priceParts.push(`מחיר מחירון: ${item.listPrice.toFixed(2)} ₪`)
  if (item.discountPercent != null) priceParts.push(`אחוז הנחה: ${item.discountPercent}%`)
  if (item.netPrice != null) priceParts.push(`מחיר נטו לפני מע״מ: ${item.netPrice.toFixed(2)} ₪`)
  if (priceParts.length > 0) {
    parts.push(`- **תמחור חי מהגיליון:** ${priceParts.join(" | ")}`)
  }

  const imgToUse = resolvedPrimaryUrl || item.imageUrl
  if (imgToUse) {
    parts.push(`- **imageUrl (לשליפה כתמונה):** \`${imgToUse}\``)
  }
  const vidToUse = item.videoUrl || item.youtubeUrl
  if (vidToUse) {
    parts.push(`- **videoUrl (סרטון מוצר להטמעה):** \`${vidToUse}\``)
  }

  return parts.join("\n")
}

/**
 * מייצר הנחיה תמציתית ובריאה עבור נועה AI לגבי סנכרון מלאי המוצרים המלא (מבלי להזריק 2,489 שורות למודל)
 */
export async function buildProductMediaPrompt(): Promise<string> {
  if (cachedMediaPrompt && Date.now() - cachedMediaPrompt.cachedAt < MEDIA_SCAN_TTL_MS) {
    return cachedMediaPrompt.text
  }

  const scanned = scanProductMediaFiles()

  let sheetItems: SheetLogisticsItem[] = []
  try {
    sheetItems = await fetchSheetLogisticsDictionary()
  } catch (err) {
    console.warn("Could not load sheet items for prompt:", err)
  }

  const sheetImageCount = sheetItems.filter((i) => Boolean(i.imageUrl)).length
  const sheetVideoCount = sheetItems.filter((i) => Boolean(i.videoUrl || i.youtubeUrl)).length
  const sheetPriceCount = sheetItems.filter((i) => i.netPrice != null || i.listPrice != null).length

  const sheetBySku = new Map<string, SheetLogisticsItem>()
  for (const item of sheetItems) {
    sheetBySku.set(item.sku.toLowerCase(), item)
  }

  // רק מוצרי הליבה המובילים בקטלוג הבסיס (~15 פריטים) — שאר 2,489 הפריטים נשלפים בזמן אמת ב-buildTargetedProductMediaSnippet!
  const featuredLines: string[] = []
  for (const [sku, item] of Object.entries(PRODUCT_MEDIA_CATALOG).slice(0, 15)) {
    const cleanSku = sku.toLowerCase()
    const liveLocal = scanned[cleanSku]
    const sheetItem = sheetBySku.get(cleanSku)

    const activeUrl = liveLocal?.isRealUpload
      ? liveLocal.url
      : sheetItem?.imageUrl || liveLocal?.url || item.imagePath

    const priceNote =
      sheetItem?.netPrice != null
        ? ` | מחיר נטו: ${sheetItem.netPrice} ₪`
        : sheetItem?.listPrice != null
        ? ` | מחירון: ${sheetItem.listPrice} ₪`
        : ""
    const videoNote = sheetItem?.videoUrl ? ` | videoUrl: ${sheetItem.videoUrl}` : ""

    featuredLines.push(
      `- מק"ט **${sku}** (${sheetItem?.name || item.name}${priceNote})${videoNote} ⬅️ ![${
        sheetItem?.name || item.name
      }](${activeUrl})`
    )
  }

  const promptText = `
### 🖼️ מאגר מלאי מוצרים חי מגיליון מילון_לוגיסטי (Google Sheets):
נועה AI מחוברת בזמן אמת לגיליון **מילון_לוגיסטי** (\`${LOGISTICS_SPREADSHEET_ID}\`):
- **סה״כ פריטים במאגר החי:** ${sheetItems.length.toLocaleString("he-IL")} מק"טים פעילים
- **מוצרים עם תמונה (imageUrl):** ${sheetImageCount.toLocaleString("he-IL")} | **עם תמחור נטו/מחירון:** ${sheetPriceCount.toLocaleString("he-IL")} | **עם סרטון (videoUrl):** ${sheetVideoCount.toLocaleString("he-IL")}
- **מאגר תמונות מקומי (public/products/):** קבצים פיזיים מאומתים בשרת מקבלים עדיפות במקרה הצורך.

חוקי ברזל להצגת נתוני מוצר, תמונות וסרטונים:
1. **שליפת תמונת מוצר מיידית:** בכל פעם שהמשתמש מבקש לראות מוצר, מזכיר מק"ט או שם מוצר מהמלאי, הציגי את התמונה שלו בשורה נפרדת בתחביר Markdown:
   \`![שם המוצר](כתובת-התמונה)\`
2. **שליפת סרטון מוצר (videoUrl):** כאשר קיים \`videoUrl\` למוצר (או כאשר המשתמש מבקש סרטון), הציגי את הקישור בשורה נפרדת לחלוטין (עם שורות ריקות מעל ומתחת) כדי שהנגן המובנה (YouTube / Google Drive / MP4) יוצג אוטומטית בתוך הצ'אט.
3. **תמונת ברירת מחדל:** אם הוזכר מוצר ללא תמונה זמינה בגיליון או במאגר המקומי:
   \`![חומרי בניין סבן](/products/default-building-material.svg)\`

מדגם מוצרי ליבה זמינים מיידית (שאר ${sheetItems.length} הפריטים נשלפים אוטומטית לפי השאילתה שלך):
${featuredLines.join("\n")}
`

  cachedMediaPrompt = { text: promptText, cachedAt: Date.now() }
  return promptText
}

/**
 * מחפש ומצרף בזמן אמת את כל נתוני האמת של המוצרים הרלוונטיים מתוך 2,489 השורות של גיליון מילון_לוגיסטי
 */
export async function buildTargetedProductMediaSnippet(userMessage: string): Promise<string> {
  if (!userMessage || userMessage.trim().length < 2) {
    return ""
  }

  const detectedSku = extractSkuFromText(userMessage)
  const isVideoRequested = /סרטון|הדרכה|וידאו|יוטיוב|youtube|video|videourl|מדריך|לראות.*סרט/i.test(userMessage)
  const isImageRequested = /תמונה|תמונת|הצג|הראי|תראי|image|imageurl|איך נראה/i.test(userMessage)

  // 1. אם זוהה מק"ט מפורש, שלוף אותו במדויק
  if (detectedSku) {
    const resolved = await resolveProductMedia(detectedSku)
    if (resolved.sheetItem || resolved.hasLocalFile || resolved.hasSheetUrl) {
      const sheetItem = resolved.sheetItem || {
        sku: resolved.sku,
        name: resolved.name,
        category: "חומרי בניין",
        unit: "יח'",
        keywords: "",
        deposits: "",
        weightKg: null,
        warehouse: "",
        driver: "",
        imageUrl: resolved.primaryUrl,
        videoUrl: resolved.videoUrl || undefined,
        youtubeUrl: resolved.youtubeUrl || undefined,
      }

      const activeVideo = resolved.videoUrl || resolved.youtubeUrl
      const videoBlock = activeVideo
        ? `\n**סרטון המוצר (videoUrl) — חובה להציג בשורה נפרדת כדי שהנגן ייפתח:**\n${activeVideo}\n`
        : ""

      return `
### 🎯 התאמת מק״ט מדויקת מתוך מאגר המלאי החי (גיליון מילון_לוגיסטי):
${formatSheetProductDetails(sheetItem, resolved.primaryUrl)}

**הנחיה מחייבת להצגת המוצר למשתמש:**
הציגי את פרטי המוצר המלאים מתוך הגיליון (שם רשמי, מק״ט, מחיר/הנחה/מחסן/פקדון/משקל אם קיימים) והציגי את תמונת המוצר בשורה נפרדת לחלוטין:
![${resolved.name}](${resolved.primaryUrl})
${videoBlock}`
    }
  }

  // 2. חיפוש חכם על פני כל 2,489 הפריטים בגיליון לפי מילות מפתח / שם / סלנג
  const searchRes = await searchSheetLogistics(userMessage, { limit: 4 })
  if (searchRes.items.length === 0) {
    return ""
  }

  const scanned = scanProductMediaFiles()
  const cards = searchRes.items.map((item) => {
    const cleanSku = item.sku.toLowerCase()
    const local = scanned[cleanSku]
    const primaryUrl = local?.isRealUpload
      ? local.url
      : item.imageUrl || local?.url || "/products/default-building-material.svg"
    return { item, primaryUrl }
  })

  return `
### 📦 התאמות מלאי חיות מתוך גיליון מילון_לוגיסטי (${searchRes.totalCatalogCount.toLocaleString("he-IL")} מוצרים מסונכרנים):
להלן המוצרים הרלוונטיים ביותר שנמצאו עכשיו בגיליון לפי פניית המשתמש:
${cards
  .map(
    ({ item, primaryUrl }, idx) =>
      `#### ${idx + 1}. ${item.name} (מק״ט ${item.sku})\n${formatSheetProductDetails(item, primaryUrl)}`
  )
  .join("\n\n")}

**הוראות שימוש בנתונים שנשלפו:**
- השתמשי בנתונים הרשמיים הללו (מק״ט, \`mediaCode\`, מחירים, מחסן מוצא, נהג, משקל ופקדונות) בלבד — אל תמציאי מחירים או מק״טים.
- ${isImageRequested ? "המשתמש ביקש תמונה — " : ""}לכל מוצר רלוונטי שאת מציגה בתשובה, שלבי את תמונתו בשורה נפרדת בפורמט: \`![שם המוצר](imageUrl)\`
- ${isVideoRequested ? "המשתמש ביקש סרטון — " : ""}אם קיים \`videoUrl\` למוצר הרלוונטי, הציגי אותו בשורה נפרדת כדי שהממשק יטמיע את הנגן.
`
}
