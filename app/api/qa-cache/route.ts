import { NextRequest, NextResponse } from "next/server"
import { requireApiAuth } from "@/lib/api-auth"
import {
  fetchSheetQaLogRecords,
  getQaCacheStats,
  lookupFastQaAnswer,
  persistQaAnswer,
  pingQaAppsScript,
  searchFastQaKnowledge,
  seedResponseCache,
} from "@/lib/noa-qa-cache"

export const runtime = "nodejs"
export const dynamic = "force-dynamic"

export async function GET(req: NextRequest) {
  const authCheck = await requireApiAuth(req)
  if (!authCheck.authorized) return authCheck.response

  try {
    const { searchParams } = new URL(req.url)
    const query = (searchParams.get("q") || "").trim()
    const action = (searchParams.get("action") || "").trim()
    const limitParam = Number(searchParams.get("limit") || "10")
    const maxResults = Number.isFinite(limitParam) ? Math.min(Math.max(limitParam, 1), 50) : 10
    const forceRefresh = searchParams.get("refresh") === "true"

    if (forceRefresh) {
      await fetchSheetQaLogRecords(true)
    }

    if (action === "ping") {
      const appsScriptPing = await pingQaAppsScript()
      return NextResponse.json({
        success: true,
        appsScriptPing,
        stats: getQaCacheStats(),
      })
    }

    const authHeader = req.headers.get("authorization") || ""
    const bearerToken = /^Bearer\s+/i.test(authHeader)
      ? authHeader.replace(/^Bearer\s+/i, "").trim()
      : undefined

    const [directLookup, searchRes] = await Promise.all([
      query
        ? lookupFastQaAnswer(query, { firebaseIdToken: bearerToken })
        : Promise.resolve(null),
      searchFastQaKnowledge(query, maxResults),
    ])

    return NextResponse.json({
      success: true,
      query,
      directMatch: directLookup?.hit
        ? {
            matchedBy: directLookup.matchedBy,
            similarity: directLookup.similarity,
            latencyMs: directLookup.latencyMs,
            record: directLookup.record,
          }
        : null,
      results: searchRes.results,
      stats: getQaCacheStats(),
    })
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : String(err)
    return NextResponse.json(
      { success: false, error: `שגיאה בשליפת מטמון שאלות ותשובות: ${msg}` },
      { status: 500 }
    )
  }
}

export async function POST(req: NextRequest) {
  const authCheck = await requireApiAuth(req)
  if (!authCheck.authorized) return authCheck.response

  try {
    const body = (await req.json().catch(() => ({}))) as {
      action?: string
      question?: string
      answer?: string
      intent?: string
      sku?: string
      userName?: string
      force?: boolean
    }

    const authHeader = req.headers.get("authorization") || ""
    const bearerToken = /^Bearer\s+/i.test(authHeader)
      ? authHeader.replace(/^Bearer\s+/i, "").trim()
      : undefined

    if (body.action === "refresh") {
      const records = await fetchSheetQaLogRecords(true)
      return NextResponse.json({
        success: true,
        refreshedCount: records.length,
        stats: getQaCacheStats(),
      })
    }

    if (body.action === "seed") {
      const seedResult = await seedResponseCache({
        firebaseIdToken: bearerToken,
        force: Boolean(body.force),
      })
      return NextResponse.json({
        success: true,
        ...seedResult,
        stats: getQaCacheStats(),
      })
    }

    if (body.action === "ping") {
      const appsScriptPing = await pingQaAppsScript()
      return NextResponse.json({
        success: appsScriptPing.ok,
        appsScriptPing,
        stats: getQaCacheStats(),
      })
    }

    const question = String(body.question || "").trim()
    const answer = String(body.answer || "").trim()

    if (!question || !answer) {
      return NextResponse.json(
        { success: false, error: "שדות 'question' ו-'answer' הם חובה לשמירת Q&A" },
        { status: 400 }
      )
    }

    const saved = await persistQaAnswer({
      question,
      answer,
      source: "MEMORY_CACHE",
      intent: body.intent || "MANUAL_KNOWLEDGE",
      sku: body.sku,
      userName: body.userName || "ראמי מסארוה",
      aiSaved: true,
      firebaseIdToken: bearerToken,
    })

    return NextResponse.json({
      success: true,
      ...saved,
      stats: getQaCacheStats(),
    })
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : String(err)
    return NextResponse.json(
      { success: false, error: `שגיאה בשמירת Q&A למטמון: ${msg}` },
      { status: 500 }
    )
  }
}