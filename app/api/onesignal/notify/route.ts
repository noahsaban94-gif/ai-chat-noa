import { NextRequest, NextResponse } from "next/server"
import { sendOneSignalPush } from "@/lib/onesignal"
import { requireApiAuth } from "@/lib/api-auth"

interface NotificationPayload {
  title?: string
  message: string
  signature?: string
  url?: string
  data?: Record<string, unknown>
}

export async function GET(req: NextRequest) {
  const authCheck = await requireApiAuth(req)
  if (!authCheck.authorized) return authCheck.response

  const appId = process.env.ONESIGNAL_APP_ID?.trim()
  const apiKey = process.env.ONESIGNAL_REST_API_KEY?.trim()

  const isConfigured = Boolean(appId && apiKey)

  return NextResponse.json({
    service: "OneSignal Push Notification System",
    isConfigured,
    appIdConfigured: Boolean(appId),
    apiKeyConfigured: Boolean(apiKey),
    hint: isConfigured
      ? "מערכת OneSignal מוגדרת ומוכנה לדחיפת התראות אוטומטית."
      : "יש להגדיר ONESIGNAL_APP_ID ו-ONESIGNAL_REST_API_KEY במשתני הסביבה של השרת.",
  })
}

export async function POST(req: NextRequest) {
  const authCheck = await requireApiAuth(req)
  if (!authCheck.authorized) return authCheck.response

  try {
    const body: NotificationPayload = await req.json().catch(() => ({ message: "" }))
    const rawMessage = body.message?.trim()

    if (!rawMessage) {
      return NextResponse.json(
        {
          success: false,
          error: "תוכן ההודעה ריק. יש להזין טקסט לדחיפת ההתראה.",
        },
        { status: 400 },
      )
    }

    const appId = process.env.ONESIGNAL_APP_ID?.trim()
    const apiKey = process.env.ONESIGNAL_REST_API_KEY?.trim()

    if (!appId || !apiKey) {
      return NextResponse.json(
        {
          success: false,
          error: "משתני הסביבה ONESIGNAL_APP_ID או ONESIGNAL_REST_API_KEY אינם מוגדרים בשרת.",
        },
        { status: 500 },
      )
    }

    const result = await sendOneSignalPush({
      appId,
      apiKey,
      title: body.title,
      message: rawMessage,
      signature: body.signature,
      url: body.url,
      data: body.data,
    })

    if (!result.success) {
      return NextResponse.json(
        {
          success: false,
          status: result.status || 401,
          error: result.error || "שגיאה בדחיפת התראה ל-OneSignal. ודא תקינות מפתח API.",
          hint: "https://documentation.onesignal.com/docs/en/keys-and-ids#api-keys",
        },
        { status: result.status || 401 },
      )
    }

    return NextResponse.json({
      success: true,
      notificationId: result.id,
      recipients: result.recipients || 0,
      timestamp: new Date().toISOString(),
      authUsed: result.authUsed,
      responseData: result.data,
    })
  } catch (err: unknown) {
    const errorMsg = err instanceof Error ? err.message : String(err)
    console.error("OneSignal API server error:", errorMsg)
    return NextResponse.json(
      {
        success: false,
        error: errorMsg || "שגיאת שרת פנימית בביצוע הדחיפה ל-OneSignal",
      },
      { status: 500 },
    )
  }
}
