import { NextResponse } from "next/server"
import { seedFirestoreConversations } from "@/lib/seed-conversations"
import { seedResponseCache } from "@/lib/noa-qa-cache"
import { requireApiAuth } from "@/lib/api-auth"

export async function POST(req: Request) {
  const authCheck = await requireApiAuth(req)
  if (!authCheck.authorized) return authCheck.response

  try {
    const body = await req.json().catch(() => ({}))
    const force = Boolean(body.force)

    const authHeader = req.headers.get("authorization") || ""
    const bearerToken = /^Bearer\s+/i.test(authHeader)
      ? authHeader.replace(/^Bearer\s+/i, "").trim()
      : undefined

    const [conversationResult, responseCacheResult] = await Promise.all([
      seedFirestoreConversations(force),
      seedResponseCache({ firebaseIdToken: bearerToken, force }),
    ])

    return NextResponse.json({
      ...conversationResult,
      responseCache: responseCacheResult,
    })
  } catch (error: unknown) {
    console.error("Error seeding Firestore conversations:", error)
    const errMessage = error instanceof Error ? error.message : "Unknown error"
    return NextResponse.json(
      { success: false, error: errMessage },
      { status: 500 }
    )
  }
}
