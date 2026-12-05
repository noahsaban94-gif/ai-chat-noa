import { NextRequest, NextResponse } from "next/server"
import {
  lookupProductBySku,
  batchLookupProductImages,
  clearProductDataCache,
  searchSheetLogistics,
  DEFAULT_SPREADSHEET_ID,
} from "@/lib/product-data-service"
import {
  LOGISTICS_TAB_NAMES,
  fetchSheetLogisticsDictionaryWithMeta,
  parseSheetRowsToItems,
  sheetItemToCatalogProduct,
  type SheetLogisticsItem,
} from "@/lib/sheet-logistics-dictionary"
import { CatalogResponseSchema, type CatalogProduct } from "@/lib/catalog-schema"
import { getSpreadsheet, readSheetValues } from "@/lib/google-sheets"

async function fetchViaOAuthToken(accessToken: string): Promise<SheetLogisticsItem[] | null> {
  try {
    const metadata = await getSpreadsheet(accessToken, DEFAULT_SPREADSHEET_ID)
    const matchedSheet = metadata.sheets?.find(
      (s) =>
        s.sheetId === 1132613266 ||
        s.sheetId === 769309855 ||
        LOGISTICS_TAB_NAMES.includes(s.title || "")
    )
    const targetTitle = matchedSheet?.title || "מילון_לוגיסט"
    const res = await readSheetValues(accessToken, DEFAULT_SPREADSHEET_ID, `'${targetTitle}'!A:Q`)
    if (res.values && res.values.length > 1) {
      return parseSheetRowsToItems(res.values)
    }
  } catch (err) {
    console.warn("[ProductLookupAPI] OAuth Sheets read failed, falling back to public CSV:", err)
  }
  return null
}

export async function GET(req: NextRequest) {
  try {
    const searchParams = req.nextUrl.searchParams
    const sku = searchParams.get("sku")
    const skusParam = searchParams.get("skus")
    const query = searchParams.get("q")
    const category = searchParams.get("category") || undefined
    const hasPriceOnly = searchParams.get("hasPrice") === "true"
    const hasVideoOnly = searchParams.get("hasVideo") === "true"
    const hasImageOnly = searchParams.get("hasImage") === "true"
    const limit = parseInt(searchParams.get("limit") || "24", 10)
    const offset = parseInt(searchParams.get("offset") || "0", 10)
    const refresh = searchParams.get("refresh") === "true"

    if (refresh) {
      clearProductDataCache()
    }

    const authHeader = req.headers.get("Authorization")
    const oauthToken = authHeader?.startsWith("Bearer ") ? authHeader.slice(7).trim() : null

    // 1. Batch lookup by SKUs
    if (skusParam) {
      const skus = skusParam.split(",").map((s) => s.trim()).filter(Boolean)
      const imagesMap = await batchLookupProductImages(skus, { forceRefresh: refresh })
      const result: Record<string, string> = {}
      imagesMap.forEach((url, s) => {
        result[s] = url
      })
      return NextResponse.json({ success: true, images: result })
    }

    // 2. Single SKU lookup
    if (sku) {
      const result = await lookupProductBySku(sku, { forceRefresh: refresh })
      return NextResponse.json({
        success: true,
        found: result.found,
        sku: result.sku,
        imageUrl: result.imageUrl || null,
        localImageUrl: result.localImageUrl || null,
        sheetImageUrl: result.sheetImageUrl || null,
        videoUrl: result.videoUrl || null,
        youtubeUrl: result.youtubeUrl || null,
        source: result.source || "none",
        hasLocalFile: result.hasLocalFile || false,
        hasSheetUrl: result.hasSheetUrl || false,
        hasVideoUrl: result.hasVideoUrl || false,
        product: result.product || null,
      })
    }

    // 3. Catalog search / browse (supports optional OAuth Sheets v4 path or public CSV cache)
    if (query !== null || category || hasPriceOnly || hasVideoOnly || hasImageOnly || searchParams.has("limit")) {
      if (oauthToken) {
        const oauthItems = await fetchViaOAuthToken(oauthToken)
        if (oauthItems && oauthItems.length > 0) {
          const cleanQuery = (query || "").trim().toLowerCase()
          const filtered = oauthItems.filter((item) => {
            if (category && category !== "all" && item.category !== category) return false
            if (hasPriceOnly && item.netPrice == null && item.listPrice == null) return false
            if (hasVideoOnly && !item.videoUrl && !item.youtubeUrl) return false
            if (hasImageOnly && !item.imageUrl) return false
            if (!cleanQuery) return true
            return (
              item.sku.toLowerCase().includes(cleanQuery) ||
              (item.mediaCode || "").toLowerCase().includes(cleanQuery) ||
              item.name.toLowerCase().includes(cleanQuery) ||
              item.keywords.toLowerCase().includes(cleanQuery) ||
              item.category.toLowerCase().includes(cleanQuery)
            )
          })
          const categories = Array.from(new Set(oauthItems.map((i) => i.category).filter(Boolean))).sort((a, b) =>
            a.localeCompare(b, "he")
          )
          const pagedOauth = filtered.slice(offset, offset + limit)
          const contractProducts = pagedOauth
            .map(sheetItemToCatalogProduct)
            .filter((p): p is CatalogProduct => Boolean(p))
          const contractEnvelope = CatalogResponseSchema.parse({
            success: true,
            source: "sheet",
            fetchedAt: new Date().toISOString(),
            isStale: false,
            products: contractProducts,
          })

          return NextResponse.json({
            ...contractEnvelope,
            spreadsheetId: DEFAULT_SPREADSHEET_ID,
            items: pagedOauth,
            total: filtered.length,
            totalCatalogCount: oauthItems.length,
            categories,
          })
        }
      }

      const [sheetMeta, searchResult] = await Promise.all([
        fetchSheetLogisticsDictionaryWithMeta(refresh),
        searchSheetLogistics(query || "", {
          category,
          hasPriceOnly,
          hasVideoOnly,
          hasImageOnly,
          limit,
          offset,
          forceRefresh: refresh,
        }),
      ])
      const contractProducts = searchResult.items
        .map(sheetItemToCatalogProduct)
        .filter((p): p is CatalogProduct => Boolean(p))
      const contractEnvelope = CatalogResponseSchema.parse({
        success: true,
        source: sheetMeta.source,
        fetchedAt: sheetMeta.fetchedAt,
        isStale: sheetMeta.isStale,
        products: contractProducts,
      })

      return NextResponse.json({
        ...contractEnvelope,
        spreadsheetId: DEFAULT_SPREADSHEET_ID,
        ...searchResult,
      })
    }

    return NextResponse.json(
      { error: "Missing required query parameter: 'sku', 'skus', or 'q'" },
      { status: 400 }
    )
  } catch (error) {
    console.error("[ProductLookupAPI] Error during product lookup:", error)
    return NextResponse.json(
      { error: "Internal server error performing product lookup" },
      { status: 500 }
    )
  }
}
