import { NextRequest, NextResponse } from "next/server"
import {
  fetchSheetLogisticsDictionaryWithMeta,
  searchSheetLogistics,
  findSheetProduct,
  sheetItemToCatalogProduct,
  type SheetLogisticsItem,
} from "@/lib/sheet-logistics-dictionary"
import { CatalogResponseSchema, type CatalogProduct } from "@/lib/catalog-schema"
import {
  searchLogisticsDictionaryForCounter,
  findComplementaryDictionaryItems,
} from "@/lib/logistics-dict.server"
import { findTrainingVideos } from "@/lib/training-videos"
import { findMatchingPresentations } from "@/lib/presentation-library"
import type {
  CounterPresentationCard,
  CounterProductCard,
  CounterSpecCard,
  CounterVideoCard,
} from "@/lib/types/counter-coaching"

export const runtime = "nodejs"
export const dynamic = "force-dynamic"

function mapSheetToProductCard(item: SheetLogisticsItem, sourceLabel = "מילון לוגיסטי (מלאי חי)"): CounterProductCard {
  const netPriceBeforeVat = item.netPriceBeforeVat ?? item.netPrice ?? null
  return {
    sku: item.sku,
    name: item.name,
    category: item.category,
    unit: item.unit,
    weightKg: item.weightKg ?? null,
    warehouse: item.warehouse || undefined,
    originWarehouse: item.originWarehouse || undefined,
    deposits: item.deposits || item.depositsSecondary || undefined,
    listPrice: item.listPrice ?? null,
    discountPercent: item.discountPercent ?? null,
    netPriceBeforeVat,
    netPrice: netPriceBeforeVat,
    mediaCode: item.mediaCode || undefined,
    imageUrl: item.imageUrl || undefined,
    videoUrl: item.videoUrl || item.youtubeUrl || undefined,
    techUrl: item.techUrl || undefined,
    technicalInfo: item.technicalInfo || undefined,
    sourceLabel,
  }
}

function buildDossierForItems(
  primaryItems: SheetLogisticsItem[],
  complementaryItems: SheetLogisticsItem[],
  queryText: string
): {
  specs: CounterSpecCard[]
  videos: CounterVideoCard[]
  presentations: CounterPresentationCard[]
  complementaryProducts: CounterProductCard[]
} {
  const combinedText = `${queryText} ${primaryItems.map((i) => `${i.name} ${i.category} ${i.sku}`).join(" ")}`.trim()
  const matchedTraining = findTrainingVideos(combinedText)
  const presentations = findMatchingPresentations(combinedText, primaryItems)

  const specs: CounterSpecCard[] = []
  const seenSpecKeys = new Set<string>()

  for (const item of primaryItems) {
    if (!item.techUrl && !item.technicalInfo) continue
    const key = `sheet-${item.sku}`
    if (seenSpecKeys.has(key)) continue
    seenSpecKeys.add(key)

    specs.push({
      id: key,
      title: `מפרט טכני — ${item.name}`,
      sku: item.sku,
      summary: item.technicalInfo || "מפרט טכני מאושר מתוך גיליון המלאי של ח. סבן.",
      techUrl: item.techUrl,
      sourceName: "מילון לוגיסטי · שדה מידע טכני מאומת",
    })
  }

  for (const tr of matchedTraining.slice(0, 3)) {
    const key = `training-${tr.id}`
    if (seenSpecKeys.has(key)) continue
    seenSpecKeys.add(key)

    specs.push({
      id: key,
      title: tr.name,
      sku: tr.sku,
      summary: tr.description,
      steps: tr.keyTechnicalSteps,
      safetyNotes: tr.safetyNotes,
      sourceName: "מאגר המפרטים וההדרכות המאושר (ח. סבן)",
    })
  }

  const videos: CounterVideoCard[] = []
  const seenVideoUrls = new Set<string>()

  for (const item of primaryItems) {
    const url = item.videoUrl || item.youtubeUrl
    if (!url || seenVideoUrls.has(url)) continue
    seenVideoUrls.add(url)
    videos.push({
      id: `sheet-vid-${item.sku}`,
      title: `סרטון מוצר — ${item.name}`,
      sku: item.sku,
      videoUrl: url,
    })
  }

  for (const tr of matchedTraining.slice(0, 2)) {
    if (!tr.youtubeUrl || seenVideoUrls.has(tr.youtubeUrl)) continue
    seenVideoUrls.add(tr.youtubeUrl)
    videos.push({
      id: `train-vid-${tr.id}`,
      title: tr.videoTitle || tr.name,
      sku: tr.sku,
      videoUrl: tr.youtubeUrl,
      duration: tr.duration,
      keyTechnicalSteps: tr.keyTechnicalSteps,
    })
  }

  const complementaryProducts = complementaryItems.map((cp) =>
    mapSheetToProductCard(cp, "מוצר משלים מאומת במילון")
  )

  return { specs, videos, presentations, complementaryProducts }
}

export async function GET(req: NextRequest) {
  try {
    const sp = req.nextUrl.searchParams
    const sku = sp.get("sku")?.trim() || ""
    const query = sp.get("q")?.trim() || ""
    const category = sp.get("category")?.trim() || "all"
    const limit = Math.max(1, Math.min(48, parseInt(sp.get("limit") || "18", 10) || 18))
    const offset = Math.max(0, parseInt(sp.get("offset") || "0", 10) || 0)

    // Mode 1: Single product technical dossier by SKU
    if (sku) {
      const sheetMeta = await fetchSheetLogisticsDictionaryWithMeta()
      const sheetItem = await findSheetProduct(sku)
      if (!sheetItem) {
        const notFoundPayload = CatalogResponseSchema.parse({
          success: false,
          source: sheetMeta.source,
          fetchedAt: sheetMeta.fetchedAt,
          isStale: sheetMeta.isStale,
          products: [],
          error: "מוצר לא נמצא במאגר",
        })
        return NextResponse.json(notFoundPayload, { status: 404 })
      }
      const complementary = await findComplementaryDictionaryItems([sheetItem], 5)
      const dossier = buildDossierForItems([sheetItem], complementary, `${sheetItem.name} ${sheetItem.category} ${sheetItem.sku}`)
      const contractProduct = sheetItemToCatalogProduct(sheetItem)
      const contractEnvelope = CatalogResponseSchema.parse({
        success: true,
        source: sheetMeta.source,
        fetchedAt: sheetMeta.fetchedAt,
        isStale: sheetMeta.isStale,
        products: contractProduct ? [contractProduct] : [],
      })
      const card = mapSheetToProductCard(sheetItem)

      return NextResponse.json({
        ...contractEnvelope,
        product: card,
        productCards: [card],
        ...dossier,
      })
    }

    // Mode 2: Kiosk Search / Category Browse
    const sheetMeta = await fetchSheetLogisticsDictionaryWithMeta()
    const dict = sheetMeta.items
    const categoriesSet = new Set<string>()
    for (const item of dict) {
      if (item.category) categoriesSet.add(item.category)
    }
    const categories = Array.from(categoriesSet).sort((a, b) => a.localeCompare(b, "he"))

    let matchedItems: SheetLogisticsItem[] = []
    let totalMatched = 0

    if (query) {
      // Combine intelligent counter synonym matching + standard dictionary search
      const [counterMatches, directSearch] = await Promise.all([
        searchLogisticsDictionaryForCounter(query, [], limit),
        searchSheetLogistics(query, { category, limit: limit * 2, offset }),
      ])

      const merged = new Map<string, SheetLogisticsItem>()
      for (const item of counterMatches) {
        if (category === "all" || item.category === category) {
          merged.set(item.sku, item)
        }
      }
      for (const item of directSearch.items) {
        if (!merged.has(item.sku)) {
          merged.set(item.sku, item)
        }
      }
      const allMerged = Array.from(merged.values())
      matchedItems = allMerged.slice(0, limit)
      totalMatched = Math.max(directSearch.total, allMerged.length)
    } else {
      // Browse mode: prioritize rich items (items with images, tech specs, videos, prices)
      const pool = category !== "all" ? dict.filter((i) => i.category === category) : dict
      const prioritized = [...pool].sort((a, b) => {
        const scoreItem = (x: SheetLogisticsItem) =>
          (x.imageUrl ? 4 : 0) +
          (x.techUrl || x.technicalInfo ? 3 : 0) +
          (x.videoUrl || x.youtubeUrl ? 3 : 0) +
          ((x.netPriceBeforeVat ?? x.netPrice) != null || x.listPrice != null ? 2 : 0)
        return scoreItem(b) - scoreItem(a)
      })
      totalMatched = prioritized.length
      matchedItems = prioritized.slice(offset, offset + limit)
    }

    const productCards = matchedItems.map((item) => mapSheetToProductCard(item))
    const contractProducts = matchedItems
      .map(sheetItemToCatalogProduct)
      .filter((p): p is CatalogProduct => Boolean(p))

    const contractEnvelope = CatalogResponseSchema.parse({
      success: true,
      source: sheetMeta.source,
      fetchedAt: sheetMeta.fetchedAt,
      isStale: sheetMeta.isStale,
      products: contractProducts,
    })

    // Build top-level technical dossier for the first few matched items when searching
    const topPrimary = matchedItems.slice(0, 3)
    const complementaryItems = topPrimary.length > 0
      ? await findComplementaryDictionaryItems(topPrimary, 4)
      : []

    const dossier = buildDossierForItems(topPrimary, complementaryItems, query)

    return NextResponse.json({
      ...contractEnvelope,
      query,
      category,
      total: totalMatched,
      totalCatalogCount: dict.length,
      categories,
      productCards,
      ...dossier,
    })
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : String(err)
    console.error("[API /kiosk/search] Error:", msg)
    const errorPayload = CatalogResponseSchema.parse({
      success: false,
      source: "fallback",
      fetchedAt: new Date().toISOString(),
      isStale: true,
      products: [],
      error: "שגיאה בשליפת נתוני הקיוסק",
    })
    return NextResponse.json(
      { ...errorPayload, details: msg },
      { status: 500 }
    )
  }
}
