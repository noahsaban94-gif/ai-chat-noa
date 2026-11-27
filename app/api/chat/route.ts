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
