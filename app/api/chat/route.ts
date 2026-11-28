/**
 * Working chat API route (compact restore).
 * Fixes: systemInstruction requires apiVersion v1beta.
 * Includes multi-key Gemini rotation, response_cache, streaming.
 */
import { GoogleGenAI } from "@google/genai"
import {
  lookupResponseCache,
  storeResponseCache,
} from "@/lib/response-cache"

export const runtime = "nodejs"
export const maxDuration = 60
export const dynamic = "force-dynamic"

const clientCache = new Map<string, GoogleGenAI>()

function getApiKeys(): string[] {
  const raw = process.env.GEMINI_API_KEYS || process.env.GEMINI_API_KEY || ""
  return Array.from(
    new Set(
      raw
        .split(",")
        .map((k) => k.trim())
        .filter(Boolean)
    )
  )
}

function getGenAI(apiKey?: string): GoogleGenAI {
  const keys = getApiKeys()
  const key = apiKey || keys[0]
  if (!key) {
    throw new Error("No Gemini API key configured (GEMINI_API_KEYS / GEMINI_API_KEY)")
  }
  let client = clientCache.get(key)
  if (!client) {
    // v1beta required for systemInstruction and many flash models
    client = new GoogleGenAI({
      apiKey: key,
      apiVersion: "v1beta",
      httpOptions: { headers: { "User-Agent": "aistudio-build" } },
    })
    clientCache.set(key, client)
  }
  return client
}

function isBillingOrQuotaError(err: unknown): boolean {
  const msg = err instanceof Error ? err.message : String(err)
  const lower = msg.toLowerCase()
  return (
    msg.includes("402") ||
    msg.includes("429") ||
    msg.includes("503") ||
    msg.includes("RESOURCE_EXHAUSTED") ||
    msg.includes("UNAVAILABLE") ||
    lower.includes("credits are depleted") ||
    lower.includes("prepayment") ||
    lower.includes("quota") ||
    lower.includes("billing") ||
    lower.includes("rate limit")
  )
}

const MODELS = [
  "gemini-2.0-flash",
  "gemini-2.0-flash-lite",
  "gemini-1.5-flash",
  "gemini-1.5-flash-8b",
  "gemini-flash-latest",
  "gemini-2.5-flash",
]

const SYSTEM_HE = `את נועה — עוזרת AI תפעולית של ח. סבן חומרי בניין.
עני בעברית ברורה, תמציתית ומקצועית.
בשאלות על מק"טים, מחירים, הובלות ופקדונות — היי מדויקת ככל האפשר לפי הידע שלך על סבן.
אם חסר מידע — בקשי פרטים קצרים (כתובת, כמות, מק"ט).`

export async function POST(req: Request) {
  try {
    const body = await req.json().catch(() => ({}))
    const messages = body?.messages

    if (!messages || !Array.isArray(messages) || messages.length === 0) {
      return new Response(JSON.stringify({ error: "messages array required" }), {
        status: 400,
        headers: { "Content-Type": "application/json" },
      })
    }

    const latestUserMessage =
      [...messages]
        .reverse()
        .find((m: { role?: string; content?: string }) => m.role === "user")
        ?.content || ""

    if (latestUserMessage.trim()) {
      try {
        const cacheResult = await lookupResponseCache(latestUserMessage)
        if (cacheResult.hit && cacheResult.answer) {
          return new Response(cacheResult.answer, {
            headers: {
              "Content-Type": "text/plain; charset=utf-8",
              "Cache-Control": "no-cache, no-transform",
              "X-Noa-Cache": "HIT",
              "X-Noa-Cache-Key": cacheResult.cacheKey,
            },
          })
        }
      } catch (e) {
        console.warn("[response-cache] lookup error:", e)
      }
    }

    const apiKeys = getApiKeys()
    if (apiKeys.length === 0) {
      return new Response(
        JSON.stringify({
          error: "No Gemini API keys configured in GEMINI_API_KEYS / GEMINI_API_KEY",
        }),
        { status: 500, headers: { "Content-Type": "application/json" } }
      )
    }

    const contents = messages
      .filter((m: { content?: string }) => m?.content && String(m.content).trim())
      .map((m: { role?: string; content?: string }) => ({
        role: m.role === "assistant" || m.role === "model" ? "model" : "user",
        parts: [{ text: String(m.content) }],
      }))

    const normalized: { role: string; parts: { text: string }[] }[] = []
    for (const c of contents) {
      const last = normalized[normalized.length - 1]
      if (last && last.role === c.role) {
        last.parts.push(...c.parts)
      } else {
        normalized.push({ role: c.role, parts: [...c.parts] })
      }
    }

    // Prepend system persona as first user turn (works on v1 and v1beta)
    const withSystem = [
      {
        role: "user",
        parts: [{ text: `[הוראות מערכת]\n${SYSTEM_HE}` }],
      },
      {
        role: "model",
        parts: [{ text: "הבנתי. אני נועה מסבן — מוכנה לעזור." }],
      },
      ...normalized,
    ]

    const startKeyIdx = Math.floor(Math.random() * apiKeys.length)
    let lastError: unknown = null

    for (const modelName of MODELS) {
      for (let i = 0; i < apiKeys.length; i++) {
        const keyIdx = (startKeyIdx + i) % apiKeys.length
        const ai = getGenAI(apiKeys[keyIdx])
        try {
          // Prefer systemInstruction on v1beta; contents already include persona fallback
          const responseStream = await ai.models.generateContentStream({
            model: modelName,
            contents: withSystem,
            config: { systemInstruction: SYSTEM_HE },
          })

          const encoder = new TextEncoder()
          let fullText = ""

          const readable = new ReadableStream({
            async start(controller) {
              try {
                for await (const chunk of responseStream) {
                  const text = chunk.text
                  if (text) {
                    fullText += text
                    controller.enqueue(encoder.encode(text))
                  }
                }
              } catch (streamErr) {
                console.warn("stream iteration error:", streamErr)
                if (!fullText.trim()) {
                  controller.enqueue(
                    encoder.encode("ראמי, זיהיתי עומס רגעי במודל. נסה שוב בעוד רגע.")
                  )
                }
              } finally {
                controller.close()
                if (fullText.trim() && latestUserMessage.trim()) {
                  storeResponseCache({
                    query: latestUserMessage,
                    answer: fullText,
                    intent: "general",
                    modelUsed: modelName,
                  }).catch(() => {})
                }
              }
            },
          })

          return new Response(readable, {
            headers: {
              "Content-Type": "text/plain; charset=utf-8",
              "Cache-Control": "no-cache, no-transform",
              "X-Noa-Cache": "MISS",
              "X-Noa-Model": modelName,
            },
          })
        } catch (err) {
          lastError = err
          const msg = err instanceof Error ? err.message : String(err)
          console.warn(`Gemini ${modelName} key#${keyIdx} failed:`, msg.slice(0, 200))

          // Retry same key/model without systemInstruction if API version rejects it
          if (msg.includes("systemInstruction") || msg.includes("Developer instruction") || msg.includes("v1beta")) {
            try {
              const responseStream = await ai.models.generateContentStream({
                model: modelName,
                contents: withSystem,
              })
              const encoder = new TextEncoder()
              let fullText = ""
              const readable = new ReadableStream({
                async start(controller) {
                  try {
                    for await (const chunk of responseStream) {
                      const text = chunk.text
                      if (text) {
                        fullText += text
                        controller.enqueue(encoder.encode(text))
                      }
                    }
                  } catch {
                    if (!fullText.trim()) {
                      controller.enqueue(encoder.encode("ראמי, נסה שוב בעוד רגע."))
                    }
                  } finally {
                    controller.close()
                    if (fullText.trim() && latestUserMessage.trim()) {
                      storeResponseCache({
                        query: latestUserMessage,
                        answer: fullText,
                        intent: "general",
                        modelUsed: modelName,
                      }).catch(() => {})
                    }
                  }
                },
              })
              return new Response(readable, {
                headers: {
                  "Content-Type": "text/plain; charset=utf-8",
                  "X-Noa-Cache": "MISS",
                  "X-Noa-Model": modelName,
                },
              })
            } catch (err2) {
              lastError = err2
              continue
            }
          }
          continue
        }
      }
    }

    // Direct non-stream fallback (no systemInstruction — max compatibility)
    for (const modelName of MODELS) {
      for (let i = 0; i < apiKeys.length; i++) {
        const keyIdx = (startKeyIdx + i) % apiKeys.length
        try {
          const ai = getGenAI(apiKeys[keyIdx])
          const direct = await ai.models.generateContent({
            model: modelName,
            contents: withSystem,
          })
          const text = direct.text || ""
          if (text.trim()) {
            storeResponseCache({
              query: latestUserMessage,
              answer: text,
              intent: "general",
              modelUsed: modelName,
            }).catch(() => {})
            return new Response(text, {
              headers: {
                "Content-Type": "text/plain; charset=utf-8",
                "X-Noa-Cache": "MISS",
                "X-Noa-Model": modelName,
              },
            })
          }
        } catch (err) {
          lastError = err
          if (isBillingOrQuotaError(err)) continue
        }
      }
    }

    const errMsg =
      lastError instanceof Error ? lastError.message : "All Gemini keys/models failed"
    const needsBilling =
      errMsg.includes("402") || errMsg.toLowerCase().includes("credit")
    const graceful = needsBilling
      ? "**ראמי שלום,**\n\nנראה שמכסת ה-credits התרוקנה — יש לטעון ב-https://ai.studio/projects\n\n🔘 `[ 🔄 שלח שוב ]`"
      : "**ראמי שלום,**\n\nזיהיתי עומס רגעי במודלים. נסה שוב בעוד רגע.\n\n🔘 `[ 🔄 שלח שוב ]`"

    return new Response(graceful, {
      headers: { "Content-Type": "text/plain; charset=utf-8" },
    })
  } catch (error) {
    console.error("Chat API error:", error)
    return new Response(
      JSON.stringify({
        error: error instanceof Error ? error.message : "Unexpected error",
      }),
      { status: 500, headers: { "Content-Type": "application/json" } }
    )
  }
}
