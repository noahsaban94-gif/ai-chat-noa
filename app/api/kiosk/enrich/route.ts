import { NextRequest, NextResponse } from "next/server"
import { GoogleGenAI } from "@google/genai"
import { doc, getDoc, setDoc, serverTimestamp } from "firebase/firestore"
import { db } from "@/lib/firebase-auth"
import { requireApiAuth } from "@/lib/api-auth"
import { findSheetProduct } from "@/lib/sheet-logistics-dictionary"
import { parseCatalogNumber } from "@/lib/catalog-schema"
import { SABAN_FALLBACK_CATALOG } from "@/lib/saban-fallback-catalog"
import {
  findNotebookLmKnowledgeBySkuOrName,
  notebookLmToLogisticsItem,
  toEnrichedTechnicalSpec,
} from "@/lib/notebooklm-knowledge"
import type { EnrichedTechnicalSpec } from "@/lib/dataService"

export const runtime = "nodejs"
export const dynamic = "force-dynamic"

let aiClient: GoogleGenAI | null = null

function getGenAI(): GoogleGenAI {
  if (!aiClient) {
    const rawKeys = process.env.GEMINI_API_KEYS || process.env.GEMINI_API_KEY || ""
    const apiKey = rawKeys.split(",")[0]?.trim() || process.env.GEMINI_API_KEY
    aiClient = new GoogleGenAI({
      apiKey,
      httpOptions: {
        headers: {
          "User-Agent": "aistudio-build",
        },
      },
    })
  }
  return aiClient
}

function extractJsonBlock(text: string): Record<string, unknown> | null {
  if (!text) return null
  const fenced = text.match(/```(?:json)?\s*([\s\S]*?)```/i)
  const candidate = (fenced ? fenced[1] : text).trim()
  const start = candidate.indexOf("{")
  const end = candidate.lastIndexOf("}")
  if (start === -1 || end === -1 || end <= start) return null
  try {
    return JSON.parse(candidate.slice(start, end + 1)) as Record<string, unknown>
  } catch {
    return null
  }
}

function toStringArray(val: unknown): string[] {
  if (!Array.isArray(val)) return []
  return val.map((v) => String(v || "").trim()).filter(Boolean)
}

function toOptionalNum(val: unknown): number | undefined {
  if (typeof val === "number" && Number.isFinite(val) && val > 0) return val
  if (typeof val === "string") {
    const m = val.match(/[\d.]+/)
    if (m) {
      const n = Number(m[0])
      if (Number.isFinite(n) && n > 0) return n
    }
  }
  return undefined
}

async function resolveVerifiedCatalogProduct(sku: string) {
  const cleanSku = sku.trim().toLowerCase()
  const scriptUrl = process.env.SABAN_APPS_SCRIPT_URL?.trim()
  if (scriptUrl && /^https?:\/\//i.test(scriptUrl)) {
    try {
      const controller = new AbortController()
      const timeout = setTimeout(() => controller.abort(), 6000)
      const res = await fetch(scriptUrl, {
        method: "GET",
        signal: controller.signal,
        cache: "no-store",
        headers: { Accept: "application/json" },
      })
      clearTimeout(timeout)
      if (res.ok) {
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
        for (const row of rawRows) {
          if (!row || typeof row !== "object") continue
          const rec = row as Record<string, unknown>
          const rowSku = String(rec.sku ?? rec.SKU ?? rec["מק״ט"] ?? rec["מקט"] ?? "").trim()
          if (rowSku.toLowerCase() === cleanSku) {
            return {
              sku: rowSku,
              name: String(rec.name ?? rec.productName ?? rec["שם מוצר"] ?? rowSku).trim(),
              category: String(rec.category ?? rec["קטגוריה"] ?? "חומרי בניין").trim(),
              unit: String(rec.unit ?? rec["יחידת מידה"] ?? "יח׳").trim(),
              keywords: String(rec.keywords ?? "").trim(),
              deposits: String(rec.deposits ?? "").trim(),
              warehouse: String(rec.warehouse ?? "").trim(),
              driver: String(rec.driver ?? "").trim(),
              weightKg: parseCatalogNumber(rec.weightKg ?? rec.packageWeightKg),
              technicalInfo: rec.technicalInfo ? String(rec.technicalInfo) : undefined,
              techUrl: rec.techUrl ? String(rec.techUrl) : undefined,
            }
          }
        }
      }
    } catch {
      // Graceful fallback
    }
  }

  try {
    const sheetMatch = await findSheetProduct(sku)
    if (sheetMatch) return sheetMatch
  } catch {
    // Graceful fallback to local catalog
  }
  const fallbackMatch = SABAN_FALLBACK_CATALOG.find(
    (it) => it.sku.toLowerCase() === cleanSku
  )
  if (fallbackMatch) return fallbackMatch

  const nlmMatch = findNotebookLmKnowledgeBySkuOrName(sku)
  return nlmMatch ? notebookLmToLogisticsItem(nlmMatch) : null
}

async function syncSpecToAppsScript(spec: EnrichedTechnicalSpec): Promise<boolean> {
  const scriptUrl = process.env.SABAN_APPS_SCRIPT_URL?.trim()
  if (!scriptUrl || !/^https?:\/\//i.test(scriptUrl)) {
    return false
  }
  try {
    const controller = new AbortController()
    const timeout = setTimeout(() => controller.abort(), 8000)
    const res = await fetch(scriptUrl, {
      method: "POST",
      signal: controller.signal,
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        action: "update_spec",
        ...spec,
      }),
    })
    clearTimeout(timeout)
    return res.ok
  } catch (err) {
    console.warn("[API /kiosk/enrich] SABAN_APPS_SCRIPT_URL sync failed gracefully:", err)
    return false
  }
}

export async function POST(req: NextRequest) {
  const authCheck = await requireApiAuth(req)
  if (!authCheck.authorized) return authCheck.response

  try {
    const body = await req.json()
    const action = String(body.action || "enrich")

    // Action 1: Service Rep Approval & Permanent Persistence (Firestore + SABAN_APPS_SCRIPT_URL)
    if (action === "approve_and_persist") {
      const rawSpec = body.spec as EnrichedTechnicalSpec | undefined
      if (!rawSpec?.sku || !rawSpec?.productName) {
        return NextResponse.json(
          { success: false, error: "מק״ט ושם מוצר הם שדות חובה לשמירה" },
          { status: 400 }
        )
      }

      const dictItem = await resolveVerifiedCatalogProduct(rawSpec.sku)
      if (!dictItem) {
        return NextResponse.json(
          { success: false, error: `מק״ט ${rawSpec.sku} אינו קיים במילון הלוגיסטי של סבן` },
          { status: 404 }
        )
      }

      const persistedSpec: EnrichedTechnicalSpec = {
        ...rawSpec,
        sku: dictItem.sku,
        productName: dictItem.name,
        approvedByRep: true,
        source: "fast_cache",
        updatedAt: new Date().toISOString(),
      }

      if (db) {
        await setDoc(
          doc(db, "kiosk_enriched_specs", dictItem.sku),
          {
            ...persistedSpec,
            savedAt: serverTimestamp(),
          },
          { merge: true }
        ).catch(() => {})
      }

      const appsScriptSynced = await syncSpecToAppsScript(persistedSpec)

      return NextResponse.json({
        success: true,
        spec: persistedSpec,
        appsScriptSynced,
      })
    }

    // Action 2: Enrich missing specs strictly for an existing SKU in Saban's dictionary
    const sku = String(body.sku || "").trim()
    const forceAiSearch = Boolean(body.forceAiSearch)

    if (!sku) {
      return NextResponse.json({ success: false, error: "חסר מק״ט מוצר" }, { status: 400 })
    }

    const verifiedItem = await resolveVerifiedCatalogProduct(sku)
    if (!verifiedItem) {
      return NextResponse.json(
        {
          success: false,
          error: `המוצר עם מק״ט ${sku} לא נמצא במילון הלוגיסטי של סבן`,
        },
        { status: 404 }
      )
    }

    // Check permanent Firestore cache first (0 Gemini API calls)
    if (!forceAiSearch && db) {
      try {
        const snap = await getDoc(doc(db, "kiosk_enriched_specs", verifiedItem.sku))
        if (snap.exists()) {
          const cachedData = snap.data() as EnrichedTechnicalSpec
          return NextResponse.json({
            success: true,
            fromPermanentCache: true,
            spec: {
              ...cachedData,
              sku: verifiedItem.sku,
              productName: verifiedItem.name,
              source: "fast_cache",
            },
          })
        }
      } catch (cacheErr) {
        console.warn("[API /kiosk/enrich] Firestore cache read warning:", cacheErr)
      }
    }

    if (!forceAiSearch) {
      const nlmHit = findNotebookLmKnowledgeBySkuOrName(verifiedItem.sku, verifiedItem.name)
      if (nlmHit) {
        return NextResponse.json({
          success: true,
          fromPermanentCache: true,
          spec: toEnrichedTechnicalSpec(nlmHit, verifiedItem.sku, verifiedItem.name),
        })
      }
    }

    // Trigger Google Search Grounding via Gemini API to locate official manufacturer datasheet details
    const apiKey = process.env.GEMINI_API_KEYS?.split(",")[0]?.trim() || process.env.GEMINI_API_KEY
    if (!apiKey) {
      return NextResponse.json(
        { success: false, error: "מפתח שרת לחיפוש מפרטים אינו זמין כרגע" },
        { status: 500 }
      )
    }

    const ai = getGenAI()
    const prompt = `
אתה מהנדס חומרי בניין של רשת "ח. סבן חומרי בניין".
המוצר המאומת במילון הלוגיסטי של סבן הוא:
- מק"ט: ${verifiedItem.sku}
- שם מוצר רשמי: ${verifiedItem.name}
- קטגוריה: ${verifiedItem.category || "חומרי בניין"}
- יחידת מידה: ${verifiedItem.unit || "יח'"}
- משקל במילון: ${verifiedItem.weightKg ? `${verifiedItem.weightKg} ק"ג` : "חסר"}
- מידע קיים במילון: ${verifiedItem.technicalInfo || "חסר"}
- קישור מפרט קיים: ${verifiedItem.techUrl || "לא קיים"}

חפש באמצעות Google Search את המפרט הטכני הרשמי של היצרן (למשל סיקה, כרמית מיסטר פיקס, טמבור, תרמוקיר, אורבונד, בי ג'י בונד, נירלט וכו') עבור מוצר זה בלבד.
החזר JSON תקין בלבד (בתוך בלוק \`\`\`json ... \`\`\`) עם המבנה הבא בעברית:
{
  "manufacturer": "שם היצרן הרשמי",
  "standardNorm": "תקן רשמי (למשל ת\\"י 4004 / EN 12004 C2TE)",
  "packageWeightKg": number | null,
  "packageVolumeLabel": "נפח או גודל אריזה אם קיים",
  "coverageKgPerSqm": number | null,
  "coverageSqmPerUnit": number | null,
  "dilutionRatio": "יחס ערבוב או דילול רשמי (או 'ללא דילול / מוכן לשימוש')",
  "dryingTime": "זמני ייבוש ומעבר בין שכבות",
  "substratePrep": ["שלב 1 בהכנת תשתית", "שלב 2 בהכנת תשתית"],
  "applicationSteps": ["שלב 1 ביישום", "שלב 2 ביישום", "שלב 3 ביישום"],
  "safetyNotes": ["אזהרת בטיחות/אחסון"],
  "repUpsellNotes": ["טיפ מכירה והגדלת סל לנציג הדלפק"],
  "repFailurePreventionNotes": ["דגש טכני קריטי למניעת כשל יישום"]
}
הקפד לא להמציא נתונים; אם נתון מספרי לא מופיע במפרט היצרן השאר null.
`.trim()

    const response = await ai.models.generateContent({
      model: "gemini-4-hydrogen",
      contents: prompt,
      config: {
        tools: [{ googleSearch: {} }],
      },
    })

    const parsed = extractJsonBlock(response.text || "") || {}
    const chunks = response.candidates?.[0]?.groundingMetadata?.groundingChunks || []
    const groundingSources = chunks
      .map((c) => {
        const web = (c as { web?: { uri?: string; title?: string } }).web
        if (!web?.uri) return null
        return {
          title: web.title || web.uri,
          uri: web.uri,
        }
      })
      .filter((x): x is { title: string; uri: string } => Boolean(x))
      .slice(0, 4)

    const enrichedSpec: EnrichedTechnicalSpec = {
      sku: verifiedItem.sku,
      productName: verifiedItem.name,
      manufacturer: typeof parsed.manufacturer === "string" ? parsed.manufacturer : undefined,
      standardNorm: typeof parsed.standardNorm === "string" ? parsed.standardNorm : undefined,
      packageWeightKg: toOptionalNum(parsed.packageWeightKg) || (verifiedItem.weightKg || undefined),
      packageVolumeLabel:
        typeof parsed.packageVolumeLabel === "string" ? parsed.packageVolumeLabel : undefined,
      coverageKgPerSqm: toOptionalNum(parsed.coverageKgPerSqm),
      coverageSqmPerUnit: toOptionalNum(parsed.coverageSqmPerUnit),
      dilutionRatio: typeof parsed.dilutionRatio === "string" ? parsed.dilutionRatio : undefined,
      dryingTime: typeof parsed.dryingTime === "string" ? parsed.dryingTime : undefined,
      substratePrep: toStringArray(parsed.substratePrep),
      applicationSteps: toStringArray(parsed.applicationSteps),
      safetyNotes: toStringArray(parsed.safetyNotes),
      repUpsellNotes: toStringArray(parsed.repUpsellNotes),
      repFailurePreventionNotes: toStringArray(parsed.repFailurePreventionNotes),
      groundingSources,
      source: "ai_grounded",
      approvedByRep: false,
      updatedAt: new Date().toISOString(),
    }

    // Persist in Firestore + optional SABAN_APPS_SCRIPT_URL
    if (db) {
      await setDoc(
        doc(db, "kiosk_enriched_specs", verifiedItem.sku),
        {
          ...enrichedSpec,
          savedAt: serverTimestamp(),
        },
        { merge: true }
      ).catch((e) => console.warn("[API /kiosk/enrich] Firestore save warning:", e))
    }

    await syncSpecToAppsScript(enrichedSpec)

    return NextResponse.json({
      success: true,
      fromPermanentCache: false,
      spec: enrichedSpec,
    })
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : String(err)
    console.error("[API /kiosk/enrich] Error:", msg)
    return NextResponse.json(
      { success: false, error: `שגיאה בהשלמת מפרט היצרן: ${msg}` },
      { status: 500 }
    )
  }
}
