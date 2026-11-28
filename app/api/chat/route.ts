import { GoogleGenAI } from "@google/genai"
import { HISTORICAL_63_CLIENTS, findBestClientMatch, searchClients } from "@/lib/historical-clients"
import { TRAINING_PRODUCTS, findTrainingVideos } from "@/lib/training-videos"
import { PRODUCT_MEDIA_CATALOG } from "@/lib/product-media"
import { buildProductMediaPrompt, buildTargetedProductMediaSnippet } from "@/lib/product-media-server"
import { sendOneSignalPush } from "@/lib/onesignal"
import { classifyChatIntent } from "@/lib/intent-classifier"
import {
  retrieveVerifiedCounterKnowledge,
  formatCounterKnowledgeForPrompt,
} from "@/lib/product-knowledge.server"
import { db } from "@/lib/firebase-auth"
import {
  detectAndExtractLearningTrigger,
  saveLearnedFact,
  getActiveLearnedKnowledge,
  ensureLearnedKnowledgeBootstrapped,
} from "@/lib/learned-memory"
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


// ─── Gemini client helpers ───────────────────────────────────────────
const clientCache = new Map<string, GoogleGenAI>()

function getApiKeys(): string[] {
  // 1. ניסיון קריאה ב-Gemini (אם מוגדר מפתח GEMINI_API_KEYS או GEMINI_API_KEY)
    if (process.env.GEMINI_API_KEYS || process.env.GEMINI_API_KEY) {
      try {
        const apiKeys = getApiKeys()
        if (apiKeys.length === 0) {
          throw new Error("No valid Gemini API keys found")
        }

        const modelsToTry = [
          "gemini-4-hydrogen",
          "gemini-3.1-flash-lite",
          "gemini-flash-lite-latest",
          "gemini-3.5-flash-lite",
          "gemini-flash-latest",
          "gemini-3.8-flash",
          "gemini-3.6-flash",
        ]

        const startKeyIdx = Math.floor(Math.random() * apiKeys.length)

        outer: for (const modelName of modelsToTry) {
          for (let i = 0; i < apiKeys.length; i++) {
            const keyIdx = (startKeyIdx + i) % apiKeys.length
            const currentKey = apiKeys[keyIdx]
            const ai = getGenAI(currentKey)

            for (let attempt = 0; attempt < 2; attempt++) {
              try {
                responseStream = await ai.models.generateContentStream({
                  model: modelName,
                  contents,
                  config: { systemInstruction },
                })
                if (responseStream) break outer
              } catch (err: unknown) {
                lastStreamError = err
                const errMsg = err instanceof Error ? err.message : String(err)

                if (
                  (errMsg.includes("503") || errMsg.includes("UNAVAILABLE")) &&
                  attempt === 0
                ) {
                  await new Promise((r) => setTimeout(r, 600))
                  continue
                }

                if (isBillingOrQuotaError(err)) {
                  console.warn(`Key #${keyIdx} billing/quota for ${modelName}, next key`)
                  break
                }

                console.warn(`Model ${modelName} (key #${keyIdx}) stream failed:`, errMsg)
                break
              }
            }
          }
        }

        if (!responseStream) {
          for (const modelName of modelsToTry) {
            for (let i = 0; i < apiKeys.length; i++) {
              const keyIdx = (startKeyIdx + i) % apiKeys.length
              try {
                const ai = getGenAI(apiKeys[keyIdx])
                const directRes = await ai.models.generateContent({
                  model: modelName,
                  contents,
                  config: { systemInstruction },
                })
                if (directRes.text) {
                  return new Response(directRes.text, {
                    headers: {
                      "Content-Type": "text/plain; charset=utf-8",
                      "Cache-Control": "no-cache, no-transform",
                      "X-Noa-Intent": intentClassification.intent,
                      "X-Noa-Sub-Intent": intentClassification.subIntent,
                    },
                  })
                }
              } catch (e) {
                console.warn(`Direct generateContent ${modelName} key#${keyIdx} failed:`, e)
                if (isBillingOrQuotaError(e)) continue
              }
            }
          }
        }
      } catch (geminiErr) {
        console.warn("Gemini client error, moving to multi-provider fallback:", geminiErr)
      }
    }

function getGenAI(apiKey?: string): GoogleGenAI {
  const keys = getApiKeys()
  const key = apiKey || keys[0]
  if (!key) {
    throw new Error("No Gemini API key configured (GEMINI_API_KEYS / GEMINI_API_KEY)")
  }

  let client = clientCache.get(key)
  if (!client) {
    client = new GoogleGenAI({
      apiKey: key,
      httpOptions: {
        headers: { "User-Agent": "aistudio-build" },
      },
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
// ─────────────────────────────────────────────────────────────────────
