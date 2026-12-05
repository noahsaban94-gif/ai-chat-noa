import { NextRequest, NextResponse } from "next/server"
import { doc, getDoc, setDoc, serverTimestamp } from "firebase/firestore"
import { db } from "@/lib/firebase-auth"
import { requireApiAuth } from "@/lib/api-auth"
import {
  fetchSheetLogisticsDictionary,
  scoreLogisticsItem,
  type SheetLogisticsItem,
} from "@/lib/sheet-logistics-dictionary"
import { buildExpandedCounterQuery } from "@/lib/logistics-dict.server"
import { findTrainingVideos } from "@/lib/training-videos"
import { findMatchingPresentations } from "@/lib/presentation-library"
import { SABAN_FALLBACK_CATALOG } from "@/lib/saban-fallback-catalog"
import {
  NOTEBOOKLM_KNOWLEDGE_BASE,
  findNotebookLmKnowledgeBySkuOrName,
  notebookLmToLogisticsItem,
  toEnrichedTechnicalSpec,
} from "@/lib/notebooklm-knowledge"
import type {
  CounterPresentationCard,
  CounterProductCard,
  CounterSpecCard,
  CounterVideoCard,
} from "@/lib/types/counter-coaching"
import type { EnrichedTechnicalSpec } from "@/lib/dataService"

export const runtime = "nodejs"
export const dynamic = "force-dynamic"

const APPS_SCRIPT_CACHE_TTL_MS = 60 * 1000
let cachedAppsScriptItems: SheetLogisticsItem[] | null = null
let cachedAppsScriptTs = 0

function normalizeExternalRowToItem(raw: Record<string, unknown>): SheetLogisticsItem | null {
  const sku = String(raw.sku ?? raw.SKU ?? raw["מק״ט"] ?? raw["מקט"] ?? "").trim()
  const name = String(raw.name ?? raw.productName ?? raw["שם מוצר"] ?? "").trim()
  if (!sku && !name) return null

  const parseNum = (v: unknown): number | null => {
    if (typeof v === "number" && Number.isFinite(v)) return v
    if (typeof v === "string") {
      const n = Number(v.replace(/[₪%,\s]/g, ""))
      return Number.isFinite(n) ? n : null
    }
    return null
  }

  return {
    sku: sku || name.slice(0, 12),
    name: name || `מוצר ${sku}`,
    category: String(raw.category ?? raw["קטגוריה"] ?? "חומרי בניין").trim(),
    unit: String(raw.unit ?? raw["יחידת מידה"] ?? "יח׳").trim(),
    keywords: String(raw.keywords ?? raw["מילות מפתח"] ?? "").trim(),
    deposits: String(raw.deposits ?? "ללא").trim(),
    weightKg: parseNum(raw.weightKg ?? raw.packageWeightKg ?? raw["משקל"]) ?? 0,
    warehouse: String(raw.warehouse ?? raw["מחסן"] ?? "סניף סבן").trim(),
    driver: String(raw.driver ?? "").trim(),
    listPrice: parseNum(raw.listPrice),
    discountPercent: parseNum(raw.discountPercent),
    netPrice: parseNum(raw.netPrice),
    mediaCode: raw.mediaCode ? String(raw.mediaCode) : undefined,
    imageUrl: raw.imageUrl ? String(raw.imageUrl) : undefined,
    videoUrl: raw.videoUrl ? String(raw.videoUrl) : undefined,
    youtubeUrl: raw.youtubeUrl ? String(raw.youtubeUrl) : undefined,
    techUrl: raw.techUrl ? String(raw.techUrl) : undefined,
    technicalInfo: raw.technicalInfo ? String(raw.technicalInfo) : undefined,
  }
}

async function fetchFromSabanAppsScript(): Promise<SheetLogisticsItem[] | null> {
  const scriptUrl = process.env.SABAN_APPS_SCRIPT_URL?.trim()
  if (!scriptUrl || !/^https?:\/\//i.test(scriptUrl)) {
    return null
  }

  const now = Date.now()
  if (cachedAppsScriptItems && cachedAppsScriptItems.length > 0 && now - cachedAppsScriptTs < APPS_SCRIPT_CACHE_TTL_MS) {
    return cachedAppsScriptItems
  }

  try {
    const controller = new AbortController()
    const timeout = setTimeout(() => controller.abort(), 8000)

    const res = await fetch(scriptUrl, {
      method: "GET",
      signal: controller.signal,
      cache: "no-store",
      headers: {
        Accept: "application/json",
      },
    })
    clearTimeout(timeout)

    if (!res.ok) {
      console.warn(`[SabanDictionaryAPI] SABAN_APPS_SCRIPT_URL returned HTTP ${res.status}`)
      return null
    }

    const payload = await res.json()
    const rawRows: unknown[] = Array.isArray(payload)
      ? payload
      : Array.isArray(payload?.items)
      ? payload.items
      : Array.isArray(payload?.products)
      ? payload.products
      : Array.isArray(payload?.data)
      ? payload.data
      : []

    const parsed = rawRows
      .filter((r): r is Record<string, unknown> => Boolean(r && typeof r === "object"))
      .map(normalizeExternalRowToItem)
      .filter((item): item is SheetLogisticsItem => Boolean(item))

    if (parsed.length > 0) {
      cachedAppsScriptItems = parsed
      cachedAppsScriptTs = now
      return parsed
    }
  } catch (err) {
    console.warn("[SabanDictionaryAPI] Error fetching SABAN_APPS_SCRIPT_URL, using fallback:", err)
  }

  return null
}

function mergeWithNotebookLmCatalog(baseItems: SheetLogisticsItem[]): SheetLogisticsItem[] {
  const existingSkus = new Set(baseItems.map((it) => it.sku.toLowerCase()))
  const merged = baseItems.map((it) => {
    const nlm = findNotebookLmKnowledgeBySkuOrName(it.sku, it.name)
    if (!nlm) return it
    return {
      ...it,
      weightKg: it.weightKg || nlm.packageWeightKg || 0,
      technicalInfo:
        it.technicalInfo ||
        [
          nlm.customerPitch,
          nlm.coverageKgPerSqm ? `צריכה: ${nlm.coverageKgPerSqm} ק״ג/מ״ר` : null,
          nlm.dryingTime ? `ייבוש: ${nlm.dryingTime}` : null,
        ]
          .filter(Boolean)
          .join(" · "),
    }
  })

  for (const nlm of NOTEBOOKLM_KNOWLEDGE_BASE) {
    if (!existingSkus.has(nlm.sku.toLowerCase())) {
      merged.push(notebookLmToLogisticsItem(nlm))
      existingSkus.add(nlm.sku.toLowerCase())
    }
  }
  return merged
}

async function loadUnifiedCatalog(): Promise<{
  items: SheetLogisticsItem[]
  source: "apps_script" | "google_sheet" | "local_fallback"
}> {
  // 1. נסה דרך משתנה הסביבה היחיד SABAN_APPS_SCRIPT_URL
  const scriptItems = await fetchFromSabanAppsScript()
  if (scriptItems && scriptItems.length > 0) {
    return { items: mergeWithNotebookLmCatalog(scriptItems), source: "apps_script" }
  }

  // 2. נסה דרך גיליון המילון הלוגיסטי המחובר (Fallback ראשון)
  try {
    const sheetItems = await fetchSheetLogisticsDictionary()
    if (sheetItems && sheetItems.length > 0) {
      return { items: mergeWithNotebookLmCatalog(sheetItems), source: "google_sheet" }
    }
  } catch (err) {
    console.warn("[SabanDictionaryAPI] Google Sheet CSV unavailable, falling back to local JSON:", err)
  }

  // 3. מערך JSON מקומי מוכן מראש (Fallback מובטח — לעולם לא מפיל את האפליקציה)
  return { items: mergeWithNotebookLmCatalog(SABAN_FALLBACK_CATALOG), source: "local_fallback" }
}

function mapToProductCard(item: SheetLogisticsItem, sourceLabel: string): CounterProductCard {
  return {
    sku: item.sku,
    name: item.name,
    category: item.category,
    unit: item.unit,
    weightKg: item.weightKg || undefined,
    warehouse: item.warehouse || undefined,
    originWarehouse: item.originWarehouse || undefined,
    deposits: item.deposits || item.depositsSecondary || undefined,
    listPrice: item.listPrice ?? null,
    discountPercent: item.discountPercent ?? null,
    netPrice: item.netPrice ?? null,
    mediaCode: item.mediaCode || undefined,
    imageUrl: item.imageUrl || undefined,
    videoUrl: item.videoUrl || item.youtubeUrl || undefined,
    techUrl: item.techUrl || undefined,
    technicalInfo: item.technicalInfo || undefined,
    sourceLabel,
  }
}

function findComplementaryFromPool(
  primaryItems: SheetLogisticsItem[],
  pool: SheetLogisticsItem[],
  limit = 4
): SheetLogisticsItem[] {
  if (!primaryItems.length || !pool.length) return []
  const primarySkus = new Set(primaryItems.map((p) => p.sku))
  const combined = primaryItems
    .map((p) => `${p.name} ${p.category} ${p.keywords}`)
    .join(" ")
    .toLowerCase()

  const targetTerms: string[] = []
  if (/גבס|לוח/.test(combined)) {
    targetTerms.push("ניצב", "מסלול", "בורג גבס", "יוניפלוט", "סרט שריון", "בונדרול")
  }
  if (/דבק|קרמיקה|פורצלן|אריח/.test(combined)) {
    targetTerms.push("רובה", "ספייסר", "פריימר", "בונדרול")
  }
  if (/איטום|סיקה|פוליגג|זפת/.test(combined)) {
    targetTerms.push("פריימר", "רשת", "אינטרגלס", "11fc", "מסטיק")
  }
  if (/צבע|סופרקריל|סיד/.test(combined)) {
    targetTerms.push("בונדרול", "פריימר", "שפכטל")
  }
  if (/מלט|טיט|חול|סומסום|בטון|רשת/.test(combined)) {
    targetTerms.push("מלט", "חול", "רשת", "דבק")
  }

  const results: SheetLogisticsItem[] = []
  for (const term of targetTerms) {
    if (results.length >= limit) break
    const match = pool.find(
      (item) =>
        !primarySkus.has(item.sku) &&
        !results.some((r) => r.sku === item.sku) &&
        (item.name.toLowerCase().includes(term) || item.keywords.toLowerCase().includes(term))
    )
    if (match) results.push(match)
  }
  return results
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
      summary: item.technicalInfo || "מפרט טכני מאושר מתוך המילון הלוגיסטי של סבן.",
      techUrl: item.techUrl,
      sourceName: "המילון הלוגיסטי של סבן",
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
    mapToProductCard(cp, "מוצר משלים מאומת במילון סבן")
  )

  return { specs, videos, presentations, complementaryProducts }
}

/**
 * GET /api/saban-dictionary
 * משיכת המילון הלוגיסטי דרך SABAN_APPS_SCRIPT_URL עם Fallback לגיליון/JSON מקומי
 */
export async function GET(req: NextRequest) {
  try {
    const sp = req.nextUrl.searchParams
    const sku = sp.get("sku")?.trim() || ""
    const query = sp.get("q")?.trim() || ""
    const category = sp.get("category")?.trim() || "all"
    const limit = Math.max(1, Math.min(48, parseInt(sp.get("limit") || "18", 10) || 18))
    const offset = Math.max(0, parseInt(sp.get("offset") || "0", 10) || 0)

    const { items: pool, source } = await loadUnifiedCatalog()
    const sourceLabel =
      source === "apps_script"
        ? "סבן Apps Script (חי)"
        : source === "google_sheet"
        ? "מילון לוגיסטי (גיליון סבן)"
        : "מילון סבן מקומי (Fallback)"

    // שליפת כרטיס מוצר בודד לפי מק״ט
    if (sku) {
      const cleanSku = sku.toLowerCase()
      const found =
        pool.find(
          (it) =>
            it.sku.toLowerCase() === cleanSku ||
            (it.mediaCode && it.mediaCode.toLowerCase() === cleanSku)
        ) || null

      if (!found) {
        return NextResponse.json(
          { success: false, error: `מק״ט ${sku} לא נמצא במילון הלוגיסטי של סבן` },
          { status: 404 }
        )
      }

      const complementary = findComplementaryFromPool([found], pool, 5)
      const dossier = buildDossierForItems(
        [found],
        complementary,
        `${found.name} ${found.category} ${found.sku}`
      )

      // בדוק אם קיימת העשרה מאומתת ב-Firestore או במאגר ה-NotebookLM
      let cachedEnrichment: EnrichedTechnicalSpec | null = null
      if (db) {
        try {
          const snap = await getDoc(doc(db, "kiosk_enriched_specs", found.sku))
          if (snap.exists()) {
            cachedEnrichment = snap.data() as EnrichedTechnicalSpec
          }
        } catch {}
      }

      if (!cachedEnrichment) {
        const nlmMatch = findNotebookLmKnowledgeBySkuOrName(found.sku, found.name)
        if (nlmMatch) {
          cachedEnrichment = toEnrichedTechnicalSpec(nlmMatch, found.sku, found.name)
        }
      }

      return NextResponse.json({
        success: true,
        source,
        product: mapToProductCard(found, sourceLabel),
        enrichedSpec: cachedEnrichment,
        ...dossier,
      })
    }

    // חיפוש וסינון במאגר
    const categories = Array.from(new Set(pool.map((i) => i.category).filter(Boolean))).sort((a, b) =>
      a.localeCompare(b, "he")
    )

    let filtered = category !== "all" ? pool.filter((i) => i.category === category) : pool

    if (query) {
      const expanded = buildExpandedCounterQuery(query, [])
      const normalizedQuery = query.toLowerCase().replace(/["״׳]/g, "").trim()
      const tokens = expanded
        .toLowerCase()
        .replace(/["״׳?!.,:;()]/g, " ")
        .split(/[\s/|\\+\-]+/)
        .map((t) => t.trim())
        .filter((t) => t.length >= 2 || /^\d+$/.test(t))

      const scored: { item: SheetLogisticsItem; score: number }[] = []
      for (const item of filtered) {
        const s = scoreLogisticsItem(item, normalizedQuery, tokens)
        if (s > 0) scored.push({ item, score: s })
      }
      scored.sort((a, b) => b.score - a.score)
      filtered = scored.map((x) => x.item)
    } else {
      filtered = [...filtered].sort((a, b) => {
        const rank = (x: SheetLogisticsItem) =>
          (x.imageUrl ? 4 : 0) +
          (x.techUrl || x.technicalInfo ? 3 : 0) +
          (x.videoUrl || x.youtubeUrl ? 3 : 0) +
          (x.netPrice != null || x.listPrice != null ? 2 : 0)
        return rank(b) - rank(a)
      })
    }

    const paged = filtered.slice(offset, offset + limit)
    const products = paged.map((it) => mapToProductCard(it, sourceLabel))

    const topPrimary = paged.slice(0, 3)
    const complementary = topPrimary.length > 0 ? findComplementaryFromPool(topPrimary, pool, 4) : []
    const dossier = buildDossierForItems(topPrimary, complementary, query)

    return NextResponse.json({
      success: true,
      source,
      query,
      category,
      total: filtered.length,
      totalCatalogCount: pool.length,
      categories,
      products,
      ...dossier,
    })
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : String(err)
    console.error("[API /saban-dictionary GET] Unexpected fallback triggered:", msg)
    // Fallback חירום כדי שהאפליקציה לעולם לא תיפול
    const products = SABAN_FALLBACK_CATALOG.map((it) =>
      mapToProductCard(it, "מילון סבן מקומי (Fallback)")
    )
    return NextResponse.json({
      success: true,
      source: "local_fallback",
      total: products.length,
      totalCatalogCount: products.length,
      categories: Array.from(new Set(products.map((p) => p.category))),
      products,
      specs: [],
      videos: [],
      presentations: [],
      complementaryProducts: [],
    })
  }
}

/**
 * POST /api/saban-dictionary
 * שמירת השלמות מפרט / משקלים / צריכה למ"ר חזרה ל-SABAN_APPS_SCRIPT_URL + Firestore
 */
export async function POST(req: NextRequest) {
  const authCheck = await requireApiAuth(req)
  if (!authCheck.authorized) return authCheck.response

  try {
    const body = await req.json()
    const rawSpec = (body.spec || body) as Partial<EnrichedTechnicalSpec> | undefined
    const sku = String(rawSpec?.sku || "").trim()

    if (!sku) {
      return NextResponse.json(
        { success: false, error: "מק״ט (sku) הוא שדה חובה לשמירת מפרט" },
        { status: 400 }
      )
    }

    const { items: pool } = await loadUnifiedCatalog()
    const verifiedItem = pool.find((it) => it.sku.toLowerCase() === sku.toLowerCase())

    if (!verifiedItem) {
      return NextResponse.json(
        { success: false, error: `מק״ט ${sku} אינו קיים במילון הלוגיסטי של סבן` },
        { status: 404 }
      )
    }

    const persistedSpec: EnrichedTechnicalSpec = {
      sku: verifiedItem.sku,
      productName: verifiedItem.name,
      manufacturer: rawSpec?.manufacturer,
      standardNorm: rawSpec?.standardNorm,
      packageWeightKg: rawSpec?.packageWeightKg ?? (verifiedItem.weightKg || undefined),
      packageVolumeLabel: rawSpec?.packageVolumeLabel,
      coverageKgPerSqm: rawSpec?.coverageKgPerSqm,
      coverageSqmPerUnit: rawSpec?.coverageSqmPerUnit,
      dilutionRatio: rawSpec?.dilutionRatio,
      dryingTime: rawSpec?.dryingTime,
      substratePrep: rawSpec?.substratePrep,
      applicationSteps: rawSpec?.applicationSteps,
      safetyNotes: rawSpec?.safetyNotes,
      repUpsellNotes: rawSpec?.repUpsellNotes,
      repFailurePreventionNotes: rawSpec?.repFailurePreventionNotes,
      groundingSources: rawSpec?.groundingSources,
      source: "fast_cache",
      approvedByRep: Boolean(rawSpec?.approvedByRep ?? true),
      approvedByName: rawSpec?.approvedByName || "נציג דלפק סבן",
      updatedAt: new Date().toISOString(),
    }

    // 1. שמירה קבועה ב-Firestore
    let firestoreSaved = false
    if (db) {
      try {
        await setDoc(
          doc(db, "kiosk_enriched_specs", verifiedItem.sku),
          {
            ...persistedSpec,
            savedAt: serverTimestamp(),
          },
          { merge: true }
        )
        firestoreSaved = true
      } catch (fsErr) {
        console.warn("[API /saban-dictionary POST] Firestore save warning:", fsErr)
      }
    }

    // 2. כתיבה חזרה ל-SABAN_APPS_SCRIPT_URL בצד השרת (אם מוגדר)
    let appsScriptSynced = false
    const scriptUrl = process.env.SABAN_APPS_SCRIPT_URL?.trim()
    if (scriptUrl && /^https?:\/\//i.test(scriptUrl)) {
      try {
        const controller = new AbortController()
        const timeout = setTimeout(() => controller.abort(), 8000)

        const asRes = await fetch(scriptUrl, {
          method: "POST",
          signal: controller.signal,
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            action: "update_spec",
            ...persistedSpec,
          }),
        })
        clearTimeout(timeout)
        appsScriptSynced = asRes.ok
        if (asRes.ok) {
          // נקה מטמון של Apps Script כדי שהשליפה הבאה תכלול את העדכון
          cachedAppsScriptItems = null
        }
      } catch (asErr) {
        console.warn("[API /saban-dictionary POST] Apps Script sync failed gracefully:", asErr)
      }
    }

    return NextResponse.json({
      success: true,
      spec: persistedSpec,
      firestoreSaved,
      appsScriptSynced,
    })
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : String(err)
    console.error("[API /saban-dictionary POST] Error:", msg)
    return NextResponse.json(
      { success: false, error: `שגיאה בשמירת עדכון המפרט: ${msg}` },
      { status: 500 }
    )
  }
}
