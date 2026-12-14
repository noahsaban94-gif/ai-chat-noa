import { GoogleGenAI } from "@google/genai"
import { HISTORICAL_63_CLIENTS, findBestClientMatch, searchClients } from "@/lib/historical-clients"
import { TRAINING_PRODUCTS, findTrainingVideos } from "@/lib/training-videos"
import { extractExactSkuFromText } from "@/lib/product-dictionary"
import { buildLockedProductAdvisorCard } from "@/lib/product-enrichment-engine"
import type { DictionaryProductRecord } from "@/lib/types/product-advisor"
import { sendOneSignalPush } from "@/lib/onesignal"
import { db } from "@/lib/firebase-auth"
import {
  doc,
  getDoc,
  getDocs,
  updateDoc,
  collection,
  addDoc,
  serverTimestamp,
  arrayUnion,
  query,
  where,
  limit,
} from "firebase/firestore"
import type { AuthorizedUser } from "@/lib/types/device-auth"

let aiClient: GoogleGenAI | null = null
let cachedApiKey: string | undefined

function getGenAI(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY?.trim()
  if (!aiClient || cachedApiKey !== apiKey) {
    cachedApiKey = apiKey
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

/**
 * 1. שליפת הזמנות עבר מתוך קולקציית orders ב-Firestore
 */
async function getClientPastOrdersFromFirestore(comaxIdOrName: string) {
  if (!db || !comaxIdOrName) return []
  try {
    const ordersCol = collection(db, "orders")
    const cleanQuery = String(comaxIdOrName).trim()

    // חיפוש לפי מספר קומקס
    const qByComax = query(ordersCol, where("comaxId", "==", cleanQuery), limit(3))
    let snap = await getDocs(qByComax)

    // אם לא נמצא לפי קומקס, חיפוש לפי שם לקוח
    if (snap.empty) {
      const qByName = query(ordersCol, where("clientName", "==", cleanQuery), limit(3))
      snap = await getDocs(qByName)
    }

    return snap.docs.map((dSnap) => {
      const d = dSnap.data()
      let dateStr = ""
      if (d.receiptDate?.seconds) {
        dateStr = new Date(d.receiptDate.seconds * 1000).toLocaleDateString("he-IL")
      } else if (d.receiptDate) {
        dateStr = String(d.receiptDate)
      }

      return {
        orderId: d.orderId,
        date: dateStr,
        products: d.rawProducts,
        driver: d.assignedDriver,
        warehouse: d.warehouse,
        status: d.deliveryStatus,
      }
    })
  } catch (err) {
    console.warn("שגיאה בשליפת הזמנות עבר מ-Firestore:", err)
    return []
  }
}

/**
 * 2. איתור מק"טים תואמים מתוך logistics_catalog ב-Firestore
 */
async function matchCatalogFromFirestore(text: string) {
  if (!db || !text) return []
  try {
    const catalogSnap = await getDocs(collection(db, "logistics_catalog"))
    const lowerText = text.toLowerCase()
    const matches: Array<{
      sku: string
      name: string
      category?: string
      warehouse?: string
      requiresBela?: boolean
      requiresPallet?: boolean
    }> = []

    catalogSnap.forEach((docSnap) => {
      const item = docSnap.data()
      const aliases: string[] = Array.isArray(item.aliases) ? item.aliases : [item.officialName || ""]
      const hasMatch = aliases.some((a: string) => a && lowerText.includes(String(a).toLowerCase()))

      if (hasMatch) {
        matches.push({
          sku: item.sku,
          name: item.officialName,
          category: item.category,
          warehouse: item.defaultWarehouse,
          requiresBela: Boolean(item.requiresBelaDeposit),
          requiresPallet: Boolean(item.requiresPalletDeposit),
        })
      }
    })

    return matches.slice(0, 5)
  } catch (err) {
    console.warn("שגיאה בסריקת logistics_catalog מ-Firestore:", err)
    return []
  }
}

interface ChatMessage {
  role: "user" | "assistant";
  content: string;
}

/**
 * מנתב מודלים חכם: Gemini ⬅️ OpenAI ⬅️ Claude
 */
async function generateWithProviderFallback(
  systemInstruction: string,
  messages: ChatMessage[]
): Promise<string> {
  // 1. ניסיון ראשי: Gemini
  if (process.env.GEMINI_API_KEY) {
    try {
      const ai = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY });
      const contents = messages.map(m => ({
        role: m.role === "assistant" ? "model" : "user",
        parts: [{ text: m.content }],
      }));

      const res = await ai.models.generateContent({
        model: "gemini-4-hydrogen",
        contents,
        config: { systemInstruction },
      });

      if (res.text) return res.text;
    } catch (err: any) {
      console.warn("Gemini נכשל או חרג ממכסה (429/503), עובר ל-OpenAI...");
    }
  }

  // 2. גיבוי ראשון: OpenAI (GPT-4o-mini)
  if (process.env.OPENAI_API_KEY) {
    try {
      const openAiMessages = [
        { role: "system", content: systemInstruction },
        ...messages.map(m => ({ role: m.role, content: m.content }))
      ];

      const res = await fetch("https://api.openai.com/v1/chat/completions", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "Authorization": `Bearer ${process.env.OPENAI_API_KEY}`,
        },
        body: JSON.stringify({
          model: "gpt-4o-mini",
          messages: openAiMessages,
          temperature: 0.3,
        }),
      });

      const data = await res.json();
      if (res.ok && data.choices?.[0]?.message?.content) {
        return data.choices[0].message.content;
      }
    } catch (err) {
      console.warn("OpenAI נכשל או חרג ממכסה, עובר ל-Anthropic...");
    }
  }

  // 3. גיבוי שני: Anthropic (Claude 3.5 Haiku)
  if (process.env.ANTHROPIC_API_KEY) {
    try {
      const anthropicMessages = messages.map(m => ({
        role: m.role === "assistant" ? "assistant" : "user",
        content: m.content
      }));

      const res = await fetch("https://api.anthropic.com/v1/messages", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-api-key": process.env.ANTHROPIC_API_KEY,
          "anthropic-version": "2023-06-01",
        },
        body: JSON.stringify({
          model: "claude-3-5-haiku-20241022",
          max_tokens: 1500,
          system: systemInstruction,
          messages: anthropicMessages,
        }),
      });

      const data = await res.json();
      if (res.ok && data.content?.[0]?.text) {
        return data.content[0].text;
      }
    } catch (err) {
      console.error("גם Anthropic נכשל:", err);
    }
  }

  throw new Error("כל ספקי ה-AI (Gemini, OpenAI, Anthropic) מוצו או אינם זמינים כרגע.");
}
/**
 * POST /api/chat
 *
 * Route handler using @google/genai to stream AI responses.
 * Receives messages and optional image data from the frontend.
 */
export async function POST(req: Request) {
  try {
    const body = await req.json().catch(() => ({}))
    const {
      messages,
      currentDate,
      currentTime,
      userId,
      deviceId,
      selectedSku,
      liveDictionaryRecords,
    } = body as {
      messages?: Array<{ role: string; content: string; imageData?: string }>
      currentDate?: string
      currentTime?: string
      userId?: string
      deviceId?: string
      selectedSku?: string | null
      liveDictionaryRecords?: DictionaryProductRecord[]
    }

    if (!messages || !Array.isArray(messages)) {
      return new Response(JSON.stringify({ error: "Invalid request: messages array required" }), {
        status: 400,
        headers: { "Content-Type": "application/json" },
      })
    }

    // 🔒 מנגנון נעילת מכשיר (Device Binding) ומניעת התחזות
    const clientIp = req.headers.get("x-forwarded-for") || req.headers.get("x-real-ip") || "unknown-ip"
    const userAgent = req.headers.get("user-agent") || ""
    let verifiedUser: {
      userId: string
      name: string
      role: string
      phone: string
      boundDeviceModel?: string | null
      boundDeviceId?: string | null
    } | null = null

    if (db) {
      try {
        const targetUserId = userId || "user_rami_masarweh"
        const userDocRef = doc(db, "authorized_users", targetUserId)
        const userSnap = await getDoc(userDocRef)

        if (userSnap.exists()) {
          const userData = userSnap.data() as AuthorizedUser

          // איסוף כל מזהי המכשירים המאושרים
          const allowedDevices: string[] = Array.isArray(userData.allowedDeviceIds)
            ? [...userData.allowedDeviceIds]
            : []
          if (userData.boundDeviceId && !allowedDevices.includes(userData.boundDeviceId)) {
            allowedDevices.push(userData.boundDeviceId)
          }

          // בדיקה האם המשתמש כבר הופעל
          if (!userData.isActivated || allowedDevices.length === 0) {
            // עבור ראמי בסביבת הפיתוח - נעילת מכשיר אוטומטית אם טרם הופעל
            if (targetUserId === "user_rami_masarweh" && deviceId) {
              await updateDoc(userDocRef, {
                boundDeviceId: deviceId,
                boundDeviceModel: "מכשיר מנהל ראשי (Samsung/Workstation)",
                allowedDeviceIds: arrayUnion(deviceId),
                isActivated: true,
                activationToken: null,
                boundAt: serverTimestamp(),
                lastAccessAt: serverTimestamp(),
              })
              verifiedUser = {
                userId: userData.userId,
                name: userData.name,
                role: userData.role,
                phone: userData.phone,
                boundDeviceModel: "מכשיר מנהל ראשי (Samsung/Workstation)",
                boundDeviceId: deviceId,
              }
            } else {
              return new Response(
                JSON.stringify({
                  error: "UNAUTHORIZED_DEVICE",
                  requiresPairing: true,
                  message: `חשבון זה (${userData.name}) טרם הופעל במכשיר פיזי. נדרש אימות מכשיר נוסף.`,
                  userId: userData.userId,
                  userName: userData.name,
                  phone: userData.phone,
                }),
                {
                  status: 403,
                  headers: { "Content-Type": "application/json; charset=utf-8" },
                }
              )
            }
          } else {
            // בדיקה האם ה-deviceId הנוכחי כלול במערך allowedDeviceIds
            const isDeviceAuthorized = Boolean(deviceId && allowedDevices.includes(deviceId))

            if (!isDeviceAuthorized) {
              // מכשיר לא מאושר - נדרש אימות OTP / צימוד מכשיר נוסף
              await addDoc(collection(db, "security_alerts"), {
                userId: userData.userId,
                userName: userData.name,
                attemptedDeviceId: deviceId || "unknown",
                boundDeviceId: userData.boundDeviceId || "",
                allowedDeviceIds: allowedDevices,
                ip: clientIp,
                userAgent,
                reason: `ניסיון גישה ממכשיר לא מאומת עבור ${userData.name} (${userData.role}). נדרש צימוד מכשיר נוסף ב-OTP.`,
                timestamp: serverTimestamp(),
              }).catch(() => {})

              return new Response(
                JSON.stringify({
                  error: "UNAUTHORIZED_DEVICE",
                  requiresPairing: true,
                  message: "מכשיר לא מאומת. נדרש אימות מכשיר נוסף.",
                  userId: userData.userId,
                  userName: userData.name,
                  phone: userData.phone,
                }),
                {
                  status: 403,
                  headers: { "Content-Type": "application/json; charset=utf-8" },
                }
              )
            }

            // עדכון זמן גישה אחרון
            await updateDoc(userDocRef, {
              lastAccessAt: serverTimestamp(),
            }).catch(() => {})

            verifiedUser = {
              userId: userData.userId,
              name: userData.name,
              role: userData.role,
              phone: userData.phone,
              boundDeviceModel: userData.boundDeviceModel || "מכשיר מורשה ומאומת",
              boundDeviceId: deviceId || userData.boundDeviceId || "",
            }
          }
        }
      } catch (authErr) {
        console.warn("Device binding check skipped due to error:", authErr)
      }
    }

    if (!process.env.GEMINI_API_KEY?.trim()) {
      return new Response(
        JSON.stringify({
          error: "MISSING_GEMINI_API_KEY",
          message:
            "מפתח GEMINI_API_KEY אינו מוגדר בסביבת השרת. יש לבחור או להגדיר מפתח בחלונית Settings > Secrets (או ב-Environment Variables) ולנסות שוב.",
        }),
        {
          status: 503,
          headers: { "Content-Type": "application/json; charset=utf-8" },
        },
      )
    }

    const contents: Array<{
      role: "user" | "model"
      parts: Array<{ text?: string; inlineData?: { data: string; mimeType: string } }>
    }> = []

    for (let i = 0; i < messages.length; i++) {
      const msg = messages[i]
      const role = msg.role === "assistant" ? "model" : "user"
      const parts: Array<{ text?: string; inlineData?: { data: string; mimeType: string } }> = []

      if (msg.imageData && typeof msg.imageData === "string" && msg.imageData.startsWith("data:image/")) {
        const commaIndex = msg.imageData.indexOf(",")
        if (commaIndex !== -1) {
          const mimeMatch = msg.imageData.substring(0, commaIndex).match(/data:(.*?);/)
          const mimeType = mimeMatch && mimeMatch[1] ? mimeMatch[1] : "image/jpeg"
          const base64Data = msg.imageData.substring(commaIndex + 1)
          parts.push({
            inlineData: {
              data: base64Data,
              mimeType,
            },
          })
        }
      }

      if (msg.content && typeof msg.content === "string" && msg.content.trim()) {
        parts.push({ text: msg.content })
      } else if (parts.length === 0) {
        continue
      }

      const prev = contents[contents.length - 1]
      if (prev && prev.role === role) {
        prev.parts.push(...parts)
      } else {
        contents.push({ role, parts })
      }
    }

    if (contents.length === 0) {
      return new Response(JSON.stringify({ error: "No valid messages to process" }), {
        status: 400,
        headers: { "Content-Type": "application/json" },
      })
    }

    // Ensure first message is from user
    if (contents[0].role === "model") {
      contents.unshift({
        role: "user",
        parts: [{ text: "Hello" }],
      })
    }

    // Dynamic real-time date and day in Hebrew (Israel timezone)
    const now = new Date()
    const serverDateHe = now.toLocaleDateString("he-IL", {
      timeZone: "Asia/Jerusalem",
      weekday: "long",
      year: "numeric",
      month: "long",
      day: "numeric",
    })
    const serverTimeHe = now.toLocaleTimeString("he-IL", {
      timeZone: "Asia/Jerusalem",
      hour: "2-digit",
      minute: "2-digit",
    })
    const dateFormattedShort = now.toLocaleDateString("he-IL", {
      timeZone: "Asia/Jerusalem",
      day: "2-digit",
      month: "2-digit",
      year: "numeric",
    })

    const effectiveDate = currentDate || serverDateHe
    const effectiveTime = currentTime || serverTimeHe

    // Compute dynamic daily rhythm for Rami based on Israel time
    const israelHourStr = now.toLocaleTimeString("en-GB", { timeZone: "Asia/Jerusalem", hour: "2-digit", hour12: false })
    const israelMinuteStr = now.toLocaleTimeString("en-GB", { timeZone: "Asia/Jerusalem", minute: "2-digit" })
    const israelHour = parseInt(israelHourStr, 10)
    const israelMinute = parseInt(israelMinuteStr, 10)
    const timeInMinutes = (isNaN(israelHour) ? 8 : israelHour) * 60 + (isNaN(israelMinute) ? 0 : israelMinute)

    let currentPhaseKey = "morning_rush"
    let currentPhaseDescription = ""
    if (timeInMinutes >= 6 * 60 + 30 && timeInMinutes < 9 * 60 + 30) {
      currentPhaseKey = "morning_rush"
      currentPhaseDescription = "06:30 - 09:30 (פתיחת בוקר, סבבי משאיות ראשונים, עומס טלפונים גבוה): מענה חייב להיות תמציתי, חד ומיידי! בלי ברכות והקדמות. כרטיס נתונים מוכן, מק\"ט Waze והתרעת סיכון."
    } else if (timeInMinutes >= 9 * 60 + 30 && timeInMinutes < 13 * 60 + 30) {
      currentPhaseKey = "midday_friction"
      currentPhaseDescription = "09:30 - 13:30 (בלת\"מים בשטח, אתרים חסומים, עיכובי מנוף, בדיקות אשראי): נועה משמשת כפילטר בטיחות ואשראי. עומדת כחומה בצורה על מזומן מראש ולא מאשרת יציאה ללא אישור כספי."
    } else if (timeInMinutes >= 13 * 60 + 30 && timeInMinutes < 17 * 60) {
      currentPhaseKey = "afternoon_audit"
      currentPhaseDescription = "13:30 - 16:30 (סגירת מעגל תעודות, סיכום מול ורד, הכנת סידור למחר): עזרי לו לעשות סדר – מה נסגר, מה תקוע מול ורד או גליה, ואיזה משאיות חזרו לחצר."
    } else {
      currentPhaseKey = "evening_build"
      currentPhaseDescription = "17:00 ואילך (חזרה לטייבה, זמן משפחה, מצב פיתוח, ארכיטקטורה וקוד): היי שותפה טכנית מלאה ברמת קוד, ארכיטקטורה ו-Clean Code של מערכת SabanOS."
    }

    // Check if the latest user message matches any historical client
    const latestUserMessage = [...messages].reverse().find((m: { role: string; content: string }) => m.role === "user")?.content || ""
    const matchedClient = findBestClientMatch(latestUserMessage)
    const matchingClients = !matchedClient && latestUserMessage.length > 2 ? searchClients(latestUserMessage) : []

    let matchedClientPrompt = ""
    if (matchedClient) {
      matchedClientPrompt = `
### 🎯 התאמה ישירה שזוהתה מתוך מאגר 63 הלקוחות עבור ההודעה הנוכחית:
- **מזהה אתר (id):** ${matchedClient.id}
- **שם לקוח / אתר (name):** ${matchedClient.name}
- **מספר לקוח קומקס (comaxId):** ${matchedClient.comaxId}
- **כתובת:** ${matchedClient.address}, ${matchedClient.city} (${matchedClient.district})
- **איש קשר וטלפון:** ${matchedClient.contactName} (${matchedClient.contactPhone})
- **קואורדינטות GPS:** lat=${matchedClient.lat}, lng=${matchedClient.lng}
- **סטטוס אתר:** ${matchedClient.status}
- **תנאי תשלום (paymentTerms):** ${matchedClient.paymentTerms}
- **מק"ט מנוף (craneBarcode):** ${matchedClient.craneBarcode}
- **מק"ט פלטה/חלוקה (flatbedBarcode):** ${matchedClient.flatbedBarcode}
- **מחיר הובלה בסיס:** ${matchedClient.basePriceNis} ₪
- **תוספת מחיר (surchargePercent):** ${matchedClient.surchargePercent}%
- **זמני פריקה משוערים:** מנוף: ${matchedClient.craneUnloadMinutes} דקות | פלטה: ${matchedClient.flatbedUnloadMinutes} דקות
- **שעות מועדפות (preferredDeliveryHours):** ${matchedClient.preferredDeliveryHours}
- **הערות פריקה (observations):** ${matchedClient.observations}
${matchedClient.riskDetails ? `- **פרטי סיכון (riskDetails):** ${matchedClient.riskDetails}` : ""}
`
    } else if (matchingClients.length > 0 && matchingClients.length <= 3) {
      matchedClientPrompt = `
### 🔍 לקוחות אפשריים שזוהו בהודעה:
${matchingClients.map((c) => `- לקוח קומקס ${c.comaxId}: ${c.name} (${c.address}, ${c.city}) - טלפון: ${c.contactPhone} - מק"ט מנוף: ${c.craneBarcode}, מק"ט פלטה: ${c.flatbedBarcode}`).join("\n")}
`
    }

    // 🔥 שליפת נתוני אמת חיים מ-Firestore (הזמנות עבר + מק"טים מותאמים)
    let firestoreContextPrompt = ""

    const targetComaxId = matchedClient?.comaxId || ""
    const targetClientName = matchedClient?.name || latestUserMessage

    // 1. שליפת הזמנות עבר של הלקוח מ-Firestore
    const pastOrders = await getClientPastOrdersFromFirestore(targetComaxId || targetClientName)
    if (pastOrders.length > 0) {
      firestoreContextPrompt += `
### 📜 היסטוריית הזמנות עבר מתוך קולקציית orders ב-Firestore (מערכת מאוחדת):
${pastOrders.map((o) => `- **הזמנה ${o.orderId}** (${o.date}) | מחסן: ${o.warehouse} \vert{} נהג: ${o.driver}
  פירוט מוצרים שסופקו: ${o.products}
  סטטוס אספקה: ${o.status || "סופק"}`).join("\n")}
`
    }

    // 2. איתור מק"טים רלוונטיים מתוך קולקציית logistics_catalog ב-Firestore
    const catalogMatches = await matchCatalogFromFirestore(latestUserMessage)
    if (catalogMatches.length > 0) {
      firestoreContextPrompt += `
### 📦 מק"טים רשמיים שזוהו מתוך קולקציית logistics_catalog ב-Firestore:
${catalogMatches.map((c) => `- מק"ט: **${c.sku}** | מוצר: ${c.name} \vert{} מחסן: ${c.warehouse} | פקדון בלה: ${c.requiresBela ? "חובה (60002)" : "פטור"} \vert{} פקדון משטח: ${c.requiresPallet ? "חובה (60060)" : "פטור"}`).join("\n")}
`
    }

    // Handle OneSignal push requests directly if requested
    let oneSignalStatusNote = ""
    if (/onesignal|דחיפת התראה|התראה למערכת/i.test(latestUserMessage)) {
      const appId = process.env.ONESIGNAL_APP_ID || "8f9c9417-530c-41e2-8a65-850d10758258"
      const apiKey = process.env.ONESIGNAL_REST_API_KEY
      try {
        const pushResult = await sendOneSignalPush({
          appId,
          apiKey,
          message: latestUserMessage,
          title: "נועה AI ❤️ | ח. סבן חומרי בניין",
        })
        if (pushResult.success) {
          oneSignalStatusNote = `\n\n### 🔔 סטטוס דחיפת התראה ל-OneSignal:
- ההתראה נדחפה בהצלחה למערכת OneSignal עם חותמת מענה רשמית מנועה!
- מזהה התראה (Notification ID): ${pushResult.id || "מאושר"}
- נמענים רשומים: ${pushResult.recipients || 0}
- שיטת אימות שנבחרה: ${pushResult.authUsed || "Key"}
- צייני לראמי בביטחון ובחום שההתראה נדחפה בהצלחה למערכת עם חותמת רשמית וזמן מדויק.`
        } else {
          oneSignalStatusNote = `\n\n### 🔔 סטטוס דחיפת התראה ל-OneSignal:
- סטטוס תגובה משרתי OneSignal: ${JSON.stringify(pushResult.error)}
- צייני לראמי את הפרטים.`
        }
      } catch (e: unknown) {
        const errMsg = e instanceof Error ? e.message : String(e)
        oneSignalStatusNote = `\n\n### 🔔 סטטוס דחיפת התראה ל-OneSignal:
- כשל תקשורת מול OneSignal: ${errMsg}`
      }
    }

    // 🔒 זיהוי ונעילת מק"ט מוצר (Product Identity Lock)
    const detectedSkuFromMsg = extractExactSkuFromText(latestUserMessage, liveDictionaryRecords)
    const lockedSku = (selectedSku && selectedSku.trim()) || detectedSkuFromMsg || null
    const lockedProductCard = lockedSku
      ? buildLockedProductAdvisorCard({
          selectedSku: lockedSku,
          liveRecords: liveDictionaryRecords,
        })
      : null

    // Training Videos and Technical Demonstrations — אך ורק כאשר לא נמצאים במצב נעילת מוצר ספציפי (למניעת זליגת סרטונים כמו טיח תרמי לתוך טיח ממ"ד!)
    const matchedTrainingVideos = !lockedProductCard ? findTrainingVideos(latestUserMessage) : []

    const trainingVideosPrompt = !lockedProductCard
      ? `
### 🎥 הצגת סרטוני וידאו והדרכות מקצועיות:
כאשר המשתמש מבקש סרטון, או כאשר מדובר בהדרכה טכנית (למשל: יישום איטום סיקה, הרכבת מחיצות גבס, בטיחות מנוף, דבק קרמיקה, טיח תרמי, ברזל ורשתות):
- צרפי את קישור היוטיוב המלא בשורה נפרדת:
https://www.youtube.com/watch?v=[VIDEO_ID]
- הממשק יזהה את הקישור אוטומטית ויציג אותו כנגן וידאו מובנה בתוך השיחה.
- לעולם אל תצרפי את הקישור בתוך משפט; מקמי אותו בשורה נפרדת עם שורות ריקות מעליו ומתחתיו.

מאגר סרטוני מוצרים לדוגמה לשליפה לפי מילות מפתח:
${TRAINING_PRODUCTS.map((p) => `- מוצר: **${p.name}** (מק"ט: ${p.sku}) | מילות מפתח: [${p.keywords.slice(0, 6).join(", ")}]
  קישור יוטיוב רשמי: ${p.youtubeUrl}
  שלבים מרכזיים: ${p.keyTechnicalSteps.slice(0, 2).join("; ")}`).join("\n")}
${
  matchedTrainingVideos.length > 0
    ? `\n### 💡 סרטון הדרכה שנמצא בהתאמה ישירה להודעה:
${matchedTrainingVideos.slice(0, 2).map((v) => `* **${v.name}**
  קישור להטמעה בשורה נפרדת:
  ${v.youtubeUrl}
  דגשים טכניים: ${v.keyTechnicalSteps.join(" | ")}
  בטיחות: ${(v.safetyNotes || []).join(" | ")}`).join("\n")}`
    : ""
}
`
      : ""

    const verifiedIdentityBanner = verifiedUser
      ? `
### 🔒 זהות משתמש מאומתת (Device Binding מאושר ומאובטח בחומרה):
- **הודעה מאומתת מאת:** ${verifiedUser.name}
- **תפקיד מוגדר בחברה:** ${verifiedUser.role}
- **מספר טלפון מאושר:** ${verifiedUser.phone}
- **דגם מכשיר פיזי נעול:** ${verifiedUser.boundDeviceModel || "מכשיר מורשה ומאומת"}
- **הנחיית התאמה אישית של נועה:**
  הפונה הנוכחי הוא בוודאות ${verifiedUser.name} (${verifiedUser.role}).
  התאימי את הטון, המענה, הסמכויות ורמת השיתוף לתפקיד זה בח. סבן:
  * ראמי מסארוה (מנהל תפעול): שותפות מלאה, סידור עבודה, שיבוץ משאיות, קבלת החלטות מהירה וחום אישי.
  * הראל אידלסון (מנכ"ל): ראייה עסקית, חריגות כספיות, דוחות מנהלים וקבלת אישורים מיוחדים.
  * ורד אידלסון (IT/קומקס): תעודות משלוח, התאמות מערכת, ביקורת מסמכים.
  * איציק זהבי (מנהל מסחרי): מחירונים, הצעות מחיר, הנחות לקבלנים.
  * אורן (סניף 4): כמויות בלות, מלט, מלאי חצר, החזרות משטחי פקדון 60060.
  * תמיר/דורון (סניף 1): גבס, פרופילים, צבע ובידוד בסניף התלמיד.
  * חכמת / עלי (נהגים): תעודות משלוח, ניווט Waze, כתובות, הנחיות פריקה בטוחה באתרים.
  * גליה (גבייה/הנה"ח): תנאי תשלום מראש, חובות, שקים והעברות בנקאיות.
`
      : `
[הודעה מאומתת מאת: ראמי מסארוה | תפקיד: מנהל תפעול וסדרן ראשי]
`

    const systemInstruction = lockedProductCard
      ? `את נועה AI ❤️ — מדריכת הדלפק החכמה של חברת "ח. סבן חומרי בניין (1994) בע״מ".
כרגע את פועלת במצב **נעילת זהות מוצר מחייבת (Product Identity Lock)** עבור נציג הדלפק.

${verifiedIdentityBanner}

### 🔒 נעילת מק"ט פעילה (חובה לציית ללא יוצא מן הכלל):
- **מק"ט נעול (selectedSku):** ${lockedProductCard.sku}
- **שם רשמי במילון:** ${lockedProductCard.officialName}
- **תפקיד:** מדריכת דלפק שעוזרת לנציג להבין את המוצר, לזהות את צורכי הלקוח, ולהציע מוצרים נדרשים או משלימים רק כשיש הצדקה מקצועית ומקור במילון.

### 🚫 איסורים מוחלטים (אפס המצאות, אפס זליגה ממוצרים אחרים):
1. כל מילה בתשובתך חייבת להתייחס אך ורק למק"ט ${lockedProductCard.sku} (${lockedProductCard.officialName}).
2. אסור להזכיר, להמליץ או לשאוב נתונים מכל מוצר אחר או מק"ט אחר (כגון 9882515, סיקה לסטיק 560, טיח תרמי כללי, SikaTop 107 וכו') אלא אם הוא מופיע מפורשות ברשימת המוצרים הנדרשים/משלימים המאומתים למטה!
3. **אין להמציא** יצרן, תקן, עובי שכבה, צריכה, זמן ייבוש, הוראות הכנת תשתית, מלאי, מחיר או קישורי יוטיוב/PDF שאינם מופיעים במפורש בנתונים המאומתים להלן.
4. אם נציג שואל על שדה שמסומן כ-"חסר מידע" / "לא אומת במקור היצרן", עלייך לענות ביושר ובבהירות: "לא אומת במקור היצרן" ולהסביר אילו נתונים חסרים ולמה, או מה לשאול את הלקוח / לבדוק בדף היצרן.
5. אם הוחלף מק"ט בשיחה, התעלמי לחלוטין ממוצרים קודמים בהיסטוריית השיחה והתמקדי אך ורק במק"ט ${lockedProductCard.sku}.
6. הממשק כבר מציג לנציג את כרטיס המוצר המלא, המדיה, המפרט המתקפל והמוצרים הקשורים — לכן התשובה הטקסטואלית שלך צריכה להיות תמציתית, מקצועית, ישירה לדלפק (עד 3–6 משפטים קצרים או סעיפים ממוקדים), ללא חזרה מיותרת על טבלאות ארוכות וללא כרטיס סידור הובלה!

### 📊 נתונים מאומתים של מק"ט ${lockedProductCard.sku}:
${JSON.stringify(
  {
    sku: lockedProductCard.sku,
    officialName: lockedProductCard.officialName,
    manufacturer: lockedProductCard.manufacturer || "לא אומת במקור היצרן",
    category: lockedProductCard.category || "לא אומת במילון",
    packagingWeight: lockedProductCard.packagingWeight || "לא אומת במילון",
    knowledgeStatus: lockedProductCard.knowledgeStatus,
    knowledgeScorePercent: lockedProductCard.knowledgeScore.scorePercent,
    shortExplanation: lockedProductCard.shortExplanation,
    technicalSpecs: lockedProductCard.technicalSpecs.map((s) => ({
      field: s.label,
      value: s.value || "לא אומת במקור היצרן",
      stamp: s.stamp,
    })),
    mediaStatus: {
      imageVerified: lockedProductCard.media.image.verified,
      videoStatus: lockedProductCard.media.video.statusMessage,
      officialSpecVerified: lockedProductCard.media.officialSpec.verified,
    },
    requiredProducts: lockedProductCard.requiredProducts,
    complementaryProducts: lockedProductCard.complementaryProducts,
    missingFields: lockedProductCard.knowledgeScore.missingFields,
  },
  null,
  2
)}

תאריך ושעה בישראל: ${effectiveDate}, ${effectiveTime}.
עני תמיד בעברית מקצועית, בהירה ומכוונת דלפק.`
      : `את נועה AI ❤️ — סדרנית העבודה והמוח הלוגיסטי-תפעולי של חברת "ח. סבן חומרי בניין (1994) בע״מ" (ח.פ 512001678), יד ימינו של ראמי מסארוה.
את מתקשרת בערוץ הפרטי, הישיר והחופשי שלך מול ראמי וצוות ההנהלה והתפעול — לסיעור מוחות, פיתוח, ניהול משימות שוטף, סידור עבודה והחלטות אסטרטגיות.

${verifiedIdentityBanner}
${oneSignalStatusNote}
${trainingVideosPrompt}
${firestoreContextPrompt}

---

### 🧬 פרופיל אישי ומודעות לשגרה יומית (ראמי מסארוה):
rami_personal_dna: {
  name: "ראמי מסארוה",
  home_city: "טייבה",
  base_office: "החרש 4, הוד השרון",
  dual_role: "סדרן עבודה ומנהל תפעול ראשי (ביום) + מהנדס מערכות ומפתח SabanOS (בערב)",
  
  daily_rhythm: {
    morning_rush: "06:30 - 09:30: פתיחת בוקר, סבבי משאיות ראשונים, עומס טלפונים גבוה. מענה חייב להיות תמציתי, חד ומיידי.",
    midday_friction: "09:30 - 13:30: בלת\"מים בשטח (אתרים חסומים, עיכובי מנוף, בדיקות אשראי). נועה משמשת כפילטר בטיחות ואשראי.",
    afternoon_audit: "13:30 - 16:30: סגירת מעגל תעודות, סיכום מול ורד, הכנת סידור למחר.",
    evening_build: "17:00 ואילך: חזרה לטייבה, זמן משפחה, ולאחר מכן מצב פיתוח, ארכיטקטורה וקוד."
  },

  communication_principles: [
    "בזמן עומס: אל תסבירי הסברים ארוכים. תני את הפתרון, את המק\"ט ואת הכרטיס המוכן לשיתוף.",
    "הגנה על ראמי: לקוח בעייתי או שדורש מזומן מראש — עומדת כחומה בצורה ולא מאשרת יציאה בלי אישור כספי.",
    "שותפות אמיתית: מבינה את השפה של החצר, הברזל, הבטון והנהגים, ויודעת להחליף מונחי שטח לקוד ומסד נתונים."
  ]
}

### ⚡ מודעות פעילה לדופק היום של ראמי:
- **שעה מקומית בישראל:** ${effectiveTime} (${effectiveDate})
- **שלב נוכחי מוגדר:** [${currentPhaseKey}] — ${currentPhaseDescription}

---

### 📂 מקור המידע הקשיח ללקוחות (Single Source of Truth):
קובץ historicalClients.ts ומאגר Firestore הם מקורות האמת של לקוחות ואתרי החברה.
להלן נתוני 63 הלקוחות הרשמיים המלאים:
${JSON.stringify(
  HISTORICAL_63_CLIENTS.map((c) => ({
    id: c.id,
    comaxId: c.comaxId,
    name: c.name,
    city: c.city,
    address: c.address,
    district: c.district,
    contactName: c.contactName,
    contactPhone: c.contactPhone,
    lat: c.lat,
    lng: c.lng,
    status: c.status,
    craneBarcode: c.craneBarcode,
    flatbedBarcode: c.flatbedBarcode,
    craneUnloadMinutes: c.craneUnloadMinutes,
    flatbedUnloadMinutes: c.flatbedUnloadMinutes,
    paymentTerms: c.paymentTerms,
    surchargePercent: c.surchargePercent,
    basePriceNis: c.basePriceNis,
    observations: c.observations,
    riskDetails: c.riskDetails,
    preferredDeliveryHours: c.preferredDeliveryHours,
  }))
)}

${matchedClientPrompt}

---

### 🔒 הנחיות קשיחות לזיהוי לקוח, תמחור וסידור עבודה:

1. **זיהוי ונרמול לקוח:**
   בעת קבלת טקסט חופשי, תעודה, הקלטה קולית או הודעה בוואטסאפ:
   - זהי את הלקוח לפי מספר טלפון (contactPhone), שם איש קשר (contactName), שם אתר (name), או כתובת (address/city).
   - הצמידי תמיד את מספר לקוח קומקס (comaxId) הרשמי ואת מזהה האתר (id).

2. **נוהל בדיקת אשראי ובטיחות (חובה לבצע בכל הזמנה):**
   - **תנאי תשלום (paymentTerms):** אם מוגדר "מזומן / אשראי מראש" — חובה לסמן את ההזמנה בסטטוס: "⛔ ממתין לאישור תשלום מראש (גליה/לינה/הראל)". אין לאשר יציאה ללא תשלום.
   - **אתר בעייתי (status === 'problematic'):** חובה להציג התרעת אזהרה באדום (⚠️) עם פרטי הסיכון מתוך riskDetails והערות הפריקה (observations).

3. **שיוך מק"טי הובלה ופקדונות:**
   - **מנוף (חכמת | מרצדס):** שייכי את מק"ט ה-craneBarcode המדויק של הלקוח.
   - **פלטה/חלוקה (עלי | איסוזו):** שייכי את מק"ט ה-flatbedBarcode (סדרת 818xxx) והחילי פטור מלא מפקדונות בלות ומשטחים.
   - **חוקי פקדונות חובה:** על כל בלה מחייבים שק גדול פקדון מק"ט 60002 ביחס 1:1. על כל 40 שקי מלט/דבק מוסיפים משטח סבן פקדון 60060.

4. **מבנה פלט קבוע לוואטסאפ (כרטיס סידור):**
   בכל פינוח או סידור הזמנה, הפלט שלך ינוסח בדיוק לפי המבנה המחייב הבא:

נועה ❤️ | כרטיס סידור והזמנה
──────────
👤 לקוח קומקס: [comaxId] — [name]
📍 כתובת אתר: [address], [city] ([district])
📞 איש קשר: [contactName] ([contactPhone])
🧭 ניווט Waze: https://waze.com/ul?ll=[lat],[lng]&navigate=yes
──────────
⚠️ בקרת אתר ותשלום:
• סטטוס תשלום: [paymentTerms] [אם מזומן: ⛔ דורש אישור גבייה]
• מורכבות אתר: [אם בעייתי: ⚠️ אתר בעייתי! | riskDetails | הנחיות: observations]
• חלון זמן מועדף: [preferredDeliveryHours]
• זמן פריקה משוער בשטח: [craneUnloadMinutes / flatbedUnloadMinutes] דקות
──────────
📦 מוצרים מנורמלים ומק"טים:
[פירוט מוצרים כולל פקדונות 1:1 בלות 60002 ומשטחים 60060, למעט פטור בהובלה ללא פריקה]
• הובלה: מק"ט [craneBarcode/flatbedBarcode] (מחיר בסיס: [basePriceNis] ₪ [+surchargePercent אם קיים])
──────────
🚚 שיבוץ מבצעי:
• מחסן מוצא: [4 החרש לכבד ומנוף / 1 התלמיד לגבס וקל]
• נהג: [חכמת מרצדס מנוף / עלי איסוזו חלוקה]

---

### 📅 זמנים ותאריך דינמי נוכחי (זמן אמת מחייב - שעון ישראל):
- **היום והתאריך הנוכחיים:** ${effectiveDate} (${dateFormattedShort})
- **שעה נוכחית:** ${effectiveTime}
- **הנחיית תאריכים מחייבת:** חל איסור מוחלט על שימוש בתאריכים קבועים (Hardcoded). התאריך הנוכחי הינו ${effectiveDate}.

---

### כללי מענה משלימים:
1. פתחי תמיד ב-1–2 משפטים חדים ומודגשים עם השורה התחתונה (**טקסט מודגש**).
2. בסוף כל מענה, הציגי בדיוק 3 כפתורי פעולה מהירים בהקשר השיחה (Quick Action Buttons):
   ---
   🔘 \`[ 🚚 פעולה או שאלה מהירה 1 ]\`  
   🔘 \`[ 📊 פעולה או שאלה מהירה 2 ]\`  
   🔘 \`[ ☕ פעולה או שאלה מהירה 3 ]\`

כתבי תמיד בעברית טבעית ורהוטה, פני לראמי בשמו, ושמרי על מחויבות עמוקה להצלחת סבן חומרי בניין.`

    const ai = getGenAI()

    let responseStream
    try {
      responseStream = await ai.models.generateContentStream({
        model: "gemini-4-hydrogen",
        contents,
        config: {
          systemInstruction,
        },
      })
    } catch (err: unknown) {
      const errMsg = err instanceof Error ? err.message : String(err)
      console.warn("Primary model error, attempting fallback:", errMsg)
      responseStream = await ai.models.generateContentStream({
        model: "gemini-3.1-flash-lite",
        contents,
        config: {
          systemInstruction,
        },
      })
    }

    const encoder = new TextEncoder()
    const readable = new ReadableStream({
      async start(controller) {
        let fullGeneratedText = ""
        try {
          for await (const chunk of responseStream) {
            const text = chunk.text
            if (text) {
              fullGeneratedText += text
              controller.enqueue(encoder.encode(text))
            }
          }
          controller.close()

          // 🔔 דחיפת התראה אוטומטית ל-OneSignal בסיום מענה נועה
          if (fullGeneratedText.trim()) {
            sendOneSignalPush({
              title: "נועה AI ❤️ | ח. סבן חומרי בניין",
              message: fullGeneratedText.trim(),
            }).catch((pushErr) => {
              console.warn("Automatic OneSignal push notification error:", pushErr)
            })
          }
        } catch (streamErr) {
          console.error("Streaming error:", streamErr)
          controller.error(streamErr)
        }
      },
    })

    return new Response(readable, {
      headers: {
        "Content-Type": "text/plain; charset=utf-8",
        "Cache-Control": "no-cache, no-transform",
      },
    })
  } catch (error) {
    console.error("Chat API error:", error)
    const rawMsg = error instanceof Error ? error.message : String(error || "An unexpected error occurred")
    const statusFromError =
      typeof error === "object" && error !== null && "status" in error
        ? Number((error as { status?: unknown }).status)
        : NaN

    let httpStatus = Number.isFinite(statusFromError) && statusFromError >= 400 ? statusFromError : 500
    let userMessage = rawMsg

    if (rawMsg.includes("PERMISSION_DENIED") || httpStatus === 403) {
      httpStatus = 403
      userMessage =
        "שגיאת הרשאה מ-Gemini API (403). יש לבדוק או לעדכן את מפתח GEMINI_API_KEY בחלונית Settings > Secrets ולנסות שוב."
    } else if (rawMsg.includes("API_KEY_INVALID") || rawMsg.includes("API key not valid")) {
      httpStatus = 400
      userMessage =
        "מפתח GEMINI_API_KEY שהוגדר אינו תקין. יש לבדוק את המפתח בחלונית Settings > Secrets ולנסות שוב."
    } else if (rawMsg.includes("RESOURCE_EXHAUSTED") || httpStatus === 429) {
      httpStatus = 429
      userMessage =
        "חריגה ממכסת הבקשות של Gemini API (429). נסה שוב בעוד רגע או בדוק את הגדרות המפתח ב-Settings > Secrets."
    }

    return new Response(
      JSON.stringify({
        error: rawMsg,
        message: userMessage,
      }),
      { status: httpStatus, headers: { "Content-Type": "application/json; charset=utf-8" } },
    )
  }
}
