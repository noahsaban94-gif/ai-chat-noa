/**
 * Response Cache — חיסכון במכסת Gemini
 * קולקציה: response_cache/{cacheKey}
 *
 * HIT  → מחזיר תשובה שמורה (0 קריאות API)
 * MISS → קורא ל-Gemini ואז שומר (לפי shouldCache)
 */

import {
  doc,
  getDoc,
  setDoc,
  updateDoc,
  increment,
  serverTimestamp,
} from "firebase/firestore"
import { db } from "@/lib/firebase-auth"

export const RESPONSE_CACHE_COLLECTION = "response_cache"
export const DEFAULT_TTL_DAYS = 14

/** Intents שמותר לשמור במטמון (יציבים יחסית) */
const CACHEABLE_INTENTS = new Set([
  "product_lookup",
  "pricing",
  "logistics_faq",
  "client_profile",
  "counter_sales_training",
  "catalog",
  "sku_query",
  "general_faq",
])

/** מילים שמצביעות על שאלה תלוית-זמן — לא לשמור */
const TIME_SENSITIVE_RE =
  /היום|מחר|אתמול|עכשיו|הבוקר|הצהריים|הערב|הלילה|השבוע|החודש|סידור יומי|משאיות היום|מה קורה עכשיו|סטטוס הזמנה/i

export interface CachedResponse {
  normalizedQuery: string
  answer: string
  intent: string
  modelUsed: string
  hitCount: number
  createdAt?: unknown
  lastUsedAt?: unknown
  ttlDays: number
  partial: boolean
}

export interface CacheLookupResult {
  hit: boolean
  answer?: string
  cacheKey: string
  normalizedQuery: string
  intent?: string
  modelUsed?: string
}

/** נירמול שאלה להתאמת cache יציבה */
export function normalizeQuery(q: string): string {
  return (q || "")
    .trim()
    .toLowerCase()
    .replace(/[.,!?;:"'`״׳]/g, "")
    .replace(/\s+/g, " ")
    .replace(/\b(בבקשה|אנא|תודה|נועה|ראמי|שלום|היי)\b/g, "")
    .replace(/\s+/g, " ")
    .trim()
}

/** hash קצר ויציב (FNV-1a 32-bit → hex) — בלי תלות ב-crypto */
export function hashQuery(normalized: string): string {
  let h = 0x811c9dc5
  for (let i = 0; i < normalized.length; i++) {
    h ^= normalized.charCodeAt(i)
    h = Math.imul(h, 0x01000193)
  }
  return (h >>> 0).toString(16).padStart(8, "0")
}

export function buildCacheKey(query: string): { cacheKey: string; normalizedQuery: string } {
  const normalizedQuery = normalizeQuery(query)
  const cacheKey = hashQuery(normalizedQuery || "empty")
  return { cacheKey, normalizedQuery }
}

/** האם מותר לשמור את התשובה במטמון */
export function shouldCache(intent: string | undefined, query: string): boolean {
  if (!query || query.trim().length < 4) return false
  if (TIME_SENSITIVE_RE.test(query)) return false

  const intentKey = (intent || "").trim().toLowerCase()
  if (intentKey && CACHEABLE_INTENTS.has(intentKey)) return true

  if (
    /(?:מק["״]?ט|מקט|sku|מחיר|מחירון|פקדון|בלה|מלט|סומסום|טיט|גבס|הובלה|שעות פתיחה|איפה הסניף)/i.test(
      query
    )
  ) {
    return true
  }

  return false
}

/**
 * חיפוש במטמון. מחזיר HIT אם קיים, בתוקף, ויש תשובה.
 */
export async function lookupResponseCache(
  query: string
): Promise<CacheLookupResult> {
  const { cacheKey, normalizedQuery } = buildCacheKey(query)

  if (!db || !normalizedQuery) {
    return { hit: false, cacheKey, normalizedQuery }
  }

  try {
    const ref = doc(db, RESPONSE_CACHE_COLLECTION, cacheKey)
    const snap = await getDoc(ref)

    if (!snap.exists()) {
      return { hit: false, cacheKey, normalizedQuery }
    }

    const data = snap.data() as CachedResponse
    const answer = (data.answer || "").trim()
    if (!answer) {
      return { hit: false, cacheKey, normalizedQuery }
    }

    const ttlDays = typeof data.ttlDays === "number" ? data.ttlDays : DEFAULT_TTL_DAYS
    let ageDays = 0
    const created = data.createdAt as { toMillis?: () => number; seconds?: number } | undefined
    if (created && typeof created.toMillis === "function") {
      ageDays = (Date.now() - created.toMillis()) / 86_400_000
    } else if (created && typeof created.seconds === "number") {
      ageDays = (Date.now() - created.seconds * 1000) / 86_400_000
    }

    if (ageDays > ttlDays) {
      return { hit: false, cacheKey, normalizedQuery }
    }

    updateDoc(ref, {
      hitCount: increment(1),
      lastUsedAt: serverTimestamp(),
    }).catch(() => {})

    return {
      hit: true,
      answer,
      cacheKey,
      normalizedQuery,
      intent: data.intent,
      modelUsed: data.modelUsed,
    }
  } catch (err) {
    console.warn("[response-cache] lookup failed:", err)
    return { hit: false, cacheKey, normalizedQuery }
  }
}

/**
 * שמירת תשובה במטמון (merge). שגיאות לא זורקות החוצה.
 */
export async function storeResponseCache(params: {
  query: string
  answer: string
  intent?: string
  modelUsed?: string
  ttlDays?: number
  partial?: boolean
}): Promise<string | null> {
  const { query, answer, intent, modelUsed, ttlDays, partial } = params
  const trimmed = (answer || "").trim()
  if (!trimmed || trimmed.length < 20) return null
  if (!shouldCache(intent, query)) return null

  const { cacheKey, normalizedQuery } = buildCacheKey(query)
  if (!db || !normalizedQuery) return null

  try {
    const ref = doc(db, RESPONSE_CACHE_COLLECTION, cacheKey)
    await setDoc(
      ref,
      {
        normalizedQuery,
        answer: trimmed,
        intent: intent || "general",
        modelUsed: modelUsed || "unknown",
        hitCount: 0,
        createdAt: serverTimestamp(),
        lastUsedAt: serverTimestamp(),
        ttlDays: ttlDays ?? DEFAULT_TTL_DAYS,
        partial: Boolean(partial),
      },
      { merge: true }
    )
    console.log(`[response-cache] STORED key=${cacheKey} intent=${intent || "?"}`)
    return cacheKey
  } catch (err) {
    console.warn("[response-cache] store failed:", err)
    return null
  }
}
