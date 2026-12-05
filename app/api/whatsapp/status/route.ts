import { NextRequest, NextResponse } from "next/server"
import {
  checkWhatsAppBridgeStatus,
  getRecentWhatsAppLiveMessages,
} from "@/lib/whatsapp-bridge-service"
import { requireApiAuth } from "@/lib/api-auth"

export const runtime = "nodejs"
export const dynamic = "force-dynamic"

export async function GET(req: NextRequest) {
  const authCheck = await requireApiAuth(req)
  if (!authCheck.authorized) return authCheck.response

  const status = await checkWhatsAppBridgeStatus()
  const recentMessages = getRecentWhatsAppLiveMessages(10)

  return NextResponse.json({
    bridge: status,
    recentCount: recentMessages.length,
    recentMessages,
    timestamp: Date.now(),
  })
}
