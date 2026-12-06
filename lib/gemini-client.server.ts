import { GoogleGenAI, ThinkingLevel, type Content, type GenerateContentConfig } from "@google/genai"

/**
 * lib/gemini-client.server.ts
 *
 * ניהול מרכזי וחסכוני במכסת מפתחות Gemini API עבור צד השרת:
 * - תומך בריבוי מפתחות ב-GEMINI_API_KEYS (מופרד בפסיקים) ובגיבוי GEMINI_API_KEY
 * - שומר מצב Cooldown זמני למפתחות שחצו 429/RESOURCE_EXHAUSTED כדי למנוע בזבוז זמן וקריאות סרק
 * - מבצע Round-Robin מאוזן בין מפתחות תקינים
 * - מפעיל ThinkingLevel.LOW במודל gemini-4-hydrogen לזמן תגובה ראשון (TTFB) מהיר במיוחד
 */

export const FAST_GEMINI_MODELS = [
  "gemini-4-hydrogen",
  "gemini-3.1-flash-lite",
  "gemini-flash-latest",
] as const

const clientCache = new Map<string, GoogleGenAI>()
const keyCooldownUntil = new Map<string, number>()
let roundRobinCursor = 0

const QUOTA_COOLDOWN_MS = 60 * 1000
const TRANSIENT_COOLDOWN_MS = 10 * 1000

export function getConfiguredGeminiKeys(): string[] {
  const rawCombined = [
    process.env.GEMINI_API_KEYS || "",
    process.env.GEMINI_API_KEY || "",
  ]
    .filter(Boolean)
    .join(",")

  const keys = rawCombined
    .split(/[\s,;]+/)
    .map((k) => k.trim())
    .filter((k) => k.length > 10)

  return Array.from(new Set(keys))
}

export function hasConfiguredGeminiKeys(): boolean {
  return getConfiguredGeminiKeys().length > 0
}

export function getGenAIClientForKey(apiKey: string): GoogleGenAI {
  let client = clientCache.get(apiKey)
  if (!client) {
    client = new GoogleGenAI({
      apiKey,
      httpOptions: {
        headers: {
          "User-Agent": "aistudio-build",
        },
      },
    })
    clientCache.set(apiKey, client)
  }
  return client
}

export function getOrderedGeminiKeys(): string[] {
  const allKeys = getConfiguredGeminiKeys()
  if (allKeys.length <= 1) return allKeys

  const now = Date.now()
  const start = roundRobinCursor % allKeys.length
  roundRobinCursor = (roundRobinCursor + 1) % allKeys.length

  const rotated = [...allKeys.slice(start), ...allKeys.slice(0, start)]
  const active = rotated.filter((k) => (keyCooldownUntil.get(k) || 0) <= now)
  const cooling = rotated.filter((k) => (keyCooldownUntil.get(k) || 0) > now)

  return [...active, ...cooling]
}

function classifyGeminiError(err: unknown): {
  isQuota: boolean
  isTransient: boolean
  isInvalidArg: boolean
  message: string
} {
  const message = err instanceof Error ? err.message : String(err)
  const lower = message.toLowerCase()
  const isQuota =
    lower.includes("429") ||
    lower.includes("resource_exhausted") ||
    lower.includes("quota") ||
    lower.includes("rate limit")
  const isTransient =
    lower.includes("503") ||
    lower.includes("502") ||
    lower.includes("unavailable") ||
    lower.includes("high demand") ||
    lower.includes("timeout")
  const isInvalidArg =
    lower.includes("400") ||
    lower.includes("invalid_argument") ||
    lower.includes("not found") ||
    lower.includes("404")
  return { isQuota, isTransient, isInvalidArg, message }
}

function markKeyOutcome(apiKey: string, err: unknown): void {
  const { isQuota, isTransient } = classifyGeminiError(err)
  if (isQuota) {
    keyCooldownUntil.set(apiKey, Date.now() + QUOTA_COOLDOWN_MS)
  } else if (isTransient) {
    keyCooldownUntil.set(apiKey, Date.now() + TRANSIENT_COOLDOWN_MS)
  }
}

export function buildModelConfig(
  modelName: string,
  options: {
    systemInstruction?: string
    maxOutputTokens?: number
    temperature?: number
    topP?: number
    topK?: number
    stopSequences?: string[]
    lowLatencyThinking?: boolean
  } = {}
): GenerateContentConfig {
  const config: GenerateContentConfig = {}

  if (options.systemInstruction && options.systemInstruction.trim()) {
    config.systemInstruction = options.systemInstruction.trim()
  }
  if (typeof options.maxOutputTokens === "number") {
    config.maxOutputTokens = options.maxOutputTokens
  }
  if (Array.isArray(options.stopSequences) && options.stopSequences.length > 0) {
    config.stopSequences = options.stopSequences
  }

  const isGemini4 = modelName.startsWith("gemini-4")
  if (isGemini4) {
    if (options.lowLatencyThinking !== false) {
      config.thinkingConfig = {
        thinkingLevel: ThinkingLevel.LOW,
      }
    }
  } else {
    if (typeof options.temperature === "number") {
      config.temperature = options.temperature
    }
    if (typeof options.topP === "number") {
      config.topP = options.topP
    }
    if (typeof options.topK === "number") {
      config.topK = options.topK
    }
  }

  return config
}

export function sanitizeModelChain(requestedModel?: string): string[] {
  const cleanRequested = (requestedModel || "").trim()
  const isDeprecatedOrLegacy =
    !cleanRequested ||
    /gemini-1\.5|gemini-2\.0|google\/gemini/i.test(cleanRequested)

  if (isDeprecatedOrLegacy) {
    return [...FAST_GEMINI_MODELS]
  }

  return Array.from(new Set([cleanRequested, ...FAST_GEMINI_MODELS]))
}

export interface GeminiRotationOptions {
  contents: string | Content[]
  systemInstruction?: string
  requestedModel?: string
  maxOutputTokens?: number
  temperature?: number
  topP?: number
  topK?: number
  stopSequences?: string[]
  lowLatencyThinking?: boolean
}

export async function streamGeminiWithRotation(options: GeminiRotationOptions): Promise<{
  stream: AsyncIterable<{ text?: string }>
  modelUsed: string
  keyIndex: number
  attempts: number
}> {
  const keys = getOrderedGeminiKeys()
  if (keys.length === 0) {
    throw new Error("No valid Gemini API keys configured in GEMINI_API_KEYS or GEMINI_API_KEY.")
  }

  const models = sanitizeModelChain(options.requestedModel)
  let attempts = 0
  let lastError: unknown = null

  for (const modelName of models) {
    const config = buildModelConfig(modelName, options)

    for (let i = 0; i < keys.length; i++) {
      const apiKey = keys[i]
      attempts++

      try {
        const ai = getGenAIClientForKey(apiKey)
        const stream = await ai.models.generateContentStream({
          model: modelName,
          contents: options.contents,
          config,
        })
        return {
          stream,
          modelUsed: modelName,
          keyIndex: i,
          attempts,
        }
      } catch (err) {
        lastError = err
        markKeyOutcome(apiKey, err)
        const { isInvalidArg, message } = classifyGeminiError(err)
        console.warn(
          `[GeminiClient] Stream attempt #${attempts} failed (${modelName}, key #${i}):`,
          message.slice(0, 180)
        )
        if (isInvalidArg) {
          break
        }
      }
    }
  }

  throw lastError instanceof Error ? lastError : new Error(String(lastError || "All Gemini attempts failed"))
}

export async function generateGeminiWithRotation(options: GeminiRotationOptions): Promise<{
  text: string
  modelUsed: string
  keyIndex: number
  attempts: number
}> {
  const keys = getOrderedGeminiKeys()
  if (keys.length === 0) {
    throw new Error("No valid Gemini API keys configured in GEMINI_API_KEYS or GEMINI_API_KEY.")
  }

  const models = sanitizeModelChain(options.requestedModel)
  let attempts = 0
  let lastError: unknown = null

  for (const modelName of models) {
    const config = buildModelConfig(modelName, options)

    for (let i = 0; i < keys.length; i++) {
      const apiKey = keys[i]
      attempts++

      try {
        const ai = getGenAIClientForKey(apiKey)
        const res = await ai.models.generateContent({
          model: modelName,
          contents: options.contents,
          config,
        })
        const text = res.text ?? ""
        if (text.trim()) {
          return {
            text,
            modelUsed: modelName,
            keyIndex: i,
            attempts,
          }
        }
      } catch (err) {
        lastError = err
        markKeyOutcome(apiKey, err)
        const { isInvalidArg, message } = classifyGeminiError(err)
        console.warn(
          `[GeminiClient] Generate attempt #${attempts} failed (${modelName}, key #${i}):`,
          message.slice(0, 180)
        )
        if (isInvalidArg) {
          break
        }
      }
    }
  }

  throw lastError instanceof Error ? lastError : new Error(String(lastError || "All Gemini attempts failed"))
}

export function getGeminiKeyStats(): {
  totalKeys: number
  availableKeys: number
  coolingDownKeys: number
} {
  const keys = getConfiguredGeminiKeys()
  const now = Date.now()
  const coolingDownKeys = keys.filter((k) => (keyCooldownUntil.get(k) || 0) > now).length
  return {
    totalKeys: keys.length,
    availableKeys: Math.max(0, keys.length - coolingDownKeys),
    coolingDownKeys,
  }
}