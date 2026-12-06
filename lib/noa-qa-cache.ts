import { doc, getDoc, setDoc, serverTimestamp } from "firebase/firestore"
import { serverDb } from "./learned-memory"
import firebaseConfig from "../firebase-applet-config.json"
import {
  LOGISTICS_SPREADSHEET_ID,
  parseCsv,
  searchSheetLogistics,
  type SheetLogisticsItem,
} from "./sheet-logistics-dictionary"
import { extractSkuFromText } from "./product-data-service"
import {
  findNotebookLmKnowledgeBySkuOrName,
  searchNotebookLmKnowledge,
  type NotebookLmProductKnowledge,
} from "./notebooklm-knowledge"
import { findTrainingVideos } from "./training-videos"
import { findBestClientMatch } from "./historical-clients"

/**
 * lib/noa-qa-cache.ts
 *
 * מנגנון מטמון ושליפה מהירה של שאלות ותשובות עבור נועה AI:
 * 1. שכבה 1 (0ms): מטמון זיכרון חם (In-Memory LRU + TTL)
 * 2. שכבה 2: מטמון ענן Firestore בקולקציית response_cache (גישת O(1) לפי cacheKey)
 * 3. שכבה 3 (0 קריאות Gemini): מנוע תשובות דטרמיניסטי ממקורות האמת של סבן
 *    (מילון לוגיסטי 2,180+ מק"טים, NotebookLM, סרטוני הדרכה, לקוחות היסטוריים)
 * 4. שכבה 4: גיליון לוג_שאלות_ותשובות (gid=164406151) + Apps Script Web App — טעינה וזיהוי חכם כולל התאמת דמיון
 *
 * בסיום כל מענה תקין — שמירה אסינכרונית (Non-Blocking) חזרה לזיכרון, ל-Firestore (response_cache) ול-Google Sheet!
 */

export const QA_LOG_SPREADSHEET_ID = LOGISTICS_SPREADSHEET_ID
export const QA_LOG_SHEET_GID = "164406151"
export const QA_LOG_LEGACY_GID = "1132613266"
export const QA_LOG_SHEET_NAME = "לוג_שאלות_ותשובות"
export const QA_FIRESTORE_COLLECTION = "response_cache"
export const DEFAULT_QA_APPS_SCRIPT_URL =
  "https://script.google.com/macros/s/AKfycbyih8pZz1TjKXzUroSVcnlZ0fe8OyyBmsAl2YD8B9PEEXinRUJD-a8rgrDoZo5dmk-9/exec"

export function getQaAppsScriptUrl(): string {
  return (
    process.env.SABAN_QA_APPS_SCRIPT_URL?.trim() ||
    process.env.SABAN_APPS_SCRIPT_URL?.trim() ||
    DEFAULT_QA_APPS_SCRIPT_URL
  )
}

export type QaAnswerSource =
  | "MEMORY_CACHE"
  | "FIRESTORE_CACHE"
  | "SHEET_QA_LOG"
  | "DETERMINISTIC_KNOWLEDGE"
  | "GEMINI_AI"

export interface QaCacheRecord {
  cacheKey: string
  question: string
  normalizedQuestion: string
  answer: string
  summary: string
  source: QaAnswerSource
  intent: string
  subIntent?: string
  sku?: string
  userName?: string
  aiSaved: boolean
  hitCount: number
  createdAt: string
  updatedAt: string
}

export interface QaLookupResult {
  hit: boolean
  record?: QaCacheRecord
  matchedBy?: "exact_key" | "normalized" | "fuzzy" | "deterministic"
  similarity?: number
  latencyMs: number
}

const MEMORY_TTL_MS = 30 * 60 * 1000 // 30 דקות
const MEMORY_MAX_ENTRIES = 500
const SHEET_LOG_TTL_MS = 3 * 60 * 1000 // 3 דקות
const SHEET_APPEND_DEDUPE_MS = 5 * 60 * 1000 // מניעת כפילויות בגיליון תוך 5 דקות

const memoryQaCache = new Map<string, { record: QaCacheRecord; cachedAt: number }>()
let sheetLogCache: QaCacheRecord[] = []
let lastSheetLogFetchAt = 0
let sheetLogInFlight: Promise<QaCacheRecord[]> | null = null
const recentSheetAppendMap = new Map<string, number>()

const HEBREW_STOPWORDS = new Set([
  "מה",
  "איך",
  "כמה",
  "מי",
  "מתי",
  "איפה",
  "לאן",
  "למה",
  "האם",
  "של",
  "את",
  "על",
  "עם",
  "אל",
  "מן",
  "זה",
  "זאת",
  "אלו",
  "יש",
  "אין",
  "לי",
  "לנו",
  "לו",
  "לה",
  "שלי",
  "בבקשה",
  "נועה",
  "תגידי",
  "אפשר",
  "צריך",
  "רוצה",
  "מבקש",
  "היי",
  "שלום",
  "תודה",
  "כדי",
  "או",
  "גם",
  "רק",
  "כל",
  "הכי",
  "לגבי",
  "עבור",
  "בשביל",
])

/**
 * נירמול שאלה למחרוזת נקייה ואחידה לחיפוש והשוואה
 */
export function normalizeQuestion(text: string): string {
  if (!text) return ""
  let cleaned = text
    .toLowerCase()
    .replace(/[\u0591-\u05C7]/g, "") // ניקוד
    .replace(/["״׳'`~!?.,:;()\[\]{}<>/\\|+*_@#$%^&=-]+/g, " ")
    .replace(/\s+/g, " ")
    .trim()

  // הסרת פתיחי פנייה נפוצים כדי ש-"נועה איך מיישמים סיקה 107" יתאים ל-"איך מיישמים סיקה 107"
  cleaned = cleaned
    .replace(/^(?:היי|שלום|אהלן|נועה|ראמי|תגידי|תגיד|בבקשה|אפשר לשאול)\s+/g, "")
    .replace(/^(?:נועה|תגידי|בבקשה)\s+/g, "")
    .trim()

  return cleaned
}

/**
 * יצירת מפתח מטמון דטרמיניסטי קומפקטי בפורמט qa_<hash>_<len>
 */
export function buildQaCacheKey(questionOrNormalized: string, scope = ""): string {
  const norm = normalizeQuestion(questionOrNormalized)
  const input = scope ? `${scope}:${norm}` : norm
  let hash = 2166136261
  for (let i = 0; i < input.length; i++) {
    hash ^= input.charCodeAt(i)
    hash = Math.imul(hash, 16777619)
  }
  const unsigned = hash >>> 0
  return `qa_${unsigned.toString(36)}_${norm.length}`
}

const PRODUCT_QUESTION_FILLER = new Set([
  ...HEBREW_STOPWORDS,
  "מיישמים",
  "מיישם",
  "יישום",
  "ליישם",
  "מורחים",
  "מערבבים",
  "מפרט",
  "טכני",
  "עולה",
  "מחיר",
  "מחירון",
  "נטו",
  "הנחה",
  "שוקל",
  "משקל",
  "צריכה",
  "למטר",
  "למר",
  "דילול",
  "ערבוב",
  "זמן",
  "ייבוש",
  "מחסן",
  "פקדון",
  "פקדונות",
  "מקט",
  "הוראות",
  "עבודה",
  "תקן",
  "מוצר",
  "תן",
  "תני",
  "ספר",
  "ספרי",
  "הסבר",
  "הסבירי",
  "מלאי",
])

const PRODUCT_SYNONYM_GROUPS: string[][] = [
  ["sikatop", "sika top", "סיקה טופ"],
  ["sika", "סיקה"],
  ["top", "טופ"],
  ["sikaflex", "סיקפלקס"],
  ["sikalastic", "סיקה לסטיק", "סיקהלסטיק"],
  ["sikaceram", "סיקה סרם", "סיקהסרם", "סטארפלקס"],
  ["armatec", "ארמטק"],
  ["polygag", "פוליגג"],
  ["superflex", "סופרפלקס"],
  ["uniflott", "יוניפלוט"],
  ["super", "סופר"],
  ["cement", "מלט", "צמנט"],
  ["seal", "איטום", "סיל"],
]

function escapeRegExp(str: string): string {
  return str.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")
}

function expandProductTokenAliases(token: string): string[] {
  const low = token.toLowerCase()
  const aliases = new Set<string>([low])
  for (const group of PRODUCT_SYNONYM_GROUPS) {
    if (group.some((item) => item === low || (low.length >= 4 && item.replace(/\s+/g, "") === low))) {
      for (const item of group) {
        aliases.add(item)
        aliases.add(item.replace(/\s+/g, ""))
      }
    }
  }
  if (low.startsWith("sika") && low.length > 4) {
    aliases.add("sika")
    aliases.add("סיקה")
  }
  return Array.from(aliases)
}

function hasStandaloneNumber(haystack: string, num: string): boolean {
  if (!haystack || !num) return false
  const re = new RegExp(`(?:^|[^0-9])${escapeRegExp(num)}(?:[^0-9]|$)`)
  return re.test(haystack)
}

function extractProductQueryTerms(question: string): {
  cleanedQuery: string
  nonNumericTokens: string[]
  numericTokens: string[]
} {
  const norm = normalizeQuestion(question)
  const rawTokens = norm
    .split(/\s+/)
    .map((t) => t.trim())
    .filter((t) => (t.length >= 2 || /^\d+$/.test(t)) && !PRODUCT_QUESTION_FILLER.has(t))

  const numericTokens = Array.from(
    new Set(rawTokens.filter((t) => /^\d+$/.test(t) || /\d/.test(t)).flatMap((t) => t.match(/\d{2,7}/g) || []))
  )
  const nonNumericTokens = rawTokens.filter((t) => !/^\d+$/.test(t))
  const cleanedQuery = rawTokens.join(" ").trim()
  return { cleanedQuery, nonNumericTokens, numericTokens }
}

function scoreProductCandidateRelevance(
  params: {
    detectedSku: string | null
    nonNumericTokens: string[]
    numericTokens: string[]
  },
  candidate: {
    sku?: string
    name?: string
    keywords?: string
    extra?: string
  }
): { score: number; matchedNums: number; matchedBrandTerms: number } {
  const skuLow = (candidate.sku || "").toLowerCase()
  const nameLow = (candidate.name || "").toLowerCase()
  const kwLow = (candidate.keywords || "").toLowerCase()
  const extraLow = (candidate.extra || "").toLowerCase()
  const nameCompact = nameLow.replace(/[\s-]+/g, "")
  const kwCompact = kwLow.replace(/[\s-]+/g, "")
  const fullHay = `${skuLow} ${nameLow} ${kwLow} ${extraLow}`

  let score = 0
  let matchedNums = 0
  let matchedBrandTerms = 0

  if (params.detectedSku && skuLow === params.detectedSku.toLowerCase()) {
    score += 320
  }

  for (const num of params.numericTokens) {
    if (hasStandaloneNumber(nameLow, num)) {
      score += 130
      matchedNums++
    } else if (skuLow === num || skuLow.startsWith(num)) {
      score += 105
      matchedNums++
    } else if (hasStandaloneNumber(kwLow, num)) {
      score += 70
      matchedNums++
    } else if (hasStandaloneNumber(skuLow, num)) {
      score += 55
      matchedNums++
    }
  }

  // נעילת מספר דגם: אם השואל ציין מספר מוצר (למשל 107) ולמועמד אין שום התאמה למספר הזה — פסילה מוחלטת
  if (params.numericTokens.length > 0 && matchedNums === 0) {
    return { score: -1000, matchedNums: 0, matchedBrandTerms: 0 }
  }

  for (const tok of params.nonNumericTokens) {
    const aliases = expandProductTokenAliases(tok)
    const inName = aliases.some((a) => nameLow.includes(a) || nameCompact.includes(a.replace(/\s+/g, "")))
    const inKw = aliases.some((a) => kwLow.includes(a) || kwCompact.includes(a.replace(/\s+/g, "")))
    const inExtra = aliases.some((a) => fullHay.includes(a))

    if (inName) {
      score += 55
      matchedBrandTerms++
    } else if (inKw) {
      score += 32
      matchedBrandTerms++
    } else if (inExtra) {
      score += 15
      matchedBrandTerms++
    }
  }

  // אם יש מותג מובהק בשאלה (כגון sikatop / סיקה) והמועמד לא מכיל אף מונח מהמותג — הפחתת ניקוד חדה
  if (params.nonNumericTokens.length > 0 && matchedBrandTerms === 0) {
    score -= 90
  }

  return { score, matchedNums, matchedBrandTerms }
}

/**
 * חילוץ טוקנים משמעותיים להשוואת דמיון בין שאלות
 */
function tokenizeMeaningful(normalized: string): string[] {
  return normalized
    .split(/\s+/)
    .map((t) => t.trim())
    .filter((t) => (t.length >= 2 || /^\d+$/.test(t)) && !HEBREW_STOPWORDS.has(t))
}

function extractNumericTokens(normalized: string): string[] {
  return Array.from(new Set(normalized.match(/\d{2,7}/g) || []))
}

function computeQuestionSimilarity(normA: string, normB: string): number {
  if (!normA || !normB) return 0
  if (normA === normB) return 1

  // נעילת מספרים/מק"טים: אם באחת השאלות יש מק"ט או מספר מוצר, הוא חייב להתאים
  const numsA = extractNumericTokens(normA)
  const numsB = extractNumericTokens(normB)
  if (numsA.length > 0 || numsB.length > 0) {
    if (numsA.length !== numsB.length) return 0
    for (const n of numsA) {
      if (!numsB.includes(n)) return 0
    }
  }

  const tokensA = tokenizeMeaningful(normA)
  const tokensB = tokenizeMeaningful(normB)
  if (tokensA.length === 0 || tokensB.length === 0) return 0

  const setA = new Set(tokensA)
  const setB = new Set(tokensB)

  let intersection = 0
  for (const t of setA) {
    if (setB.has(t)) intersection++
  }

  const union = new Set([...setA, ...setB]).size
  if (union === 0) return 0

  return intersection / union
}

/**
 * בדיקה האם השאלה מתאימה לשליפה/שמירה במטמון Q&A
 * (מחריגה שאלות תלויות-זמן, פקודות לימוד, תמונות והמשכי שיחה עמומים)
 */
export function isCacheEligibleQuestion(
  latestUserMessage: string,
  options: { hasImage?: boolean; messageCount?: number; isLearningTrigger?: boolean } = {}
): { eligible: boolean; reason?: string } {
  const msg = (latestUserMessage || "").trim()
  if (options.hasImage) {
    return { eligible: false, reason: "has_image" }
  }
  if (options.isLearningTrigger) {
    return { eligible: false, reason: "learning_trigger" }
  }
  if (msg.length < 4) {
    return { eligible: false, reason: "too_short" }
  }
  if (
    /^(?:כן|לא|אוקיי|סבבה|תודה|מעולה|תמשיכי|עוד|בסדר|יופי|שלח|אשר|תן לי|מה עוד)\b/i.test(
      msg
    ) &&
    msg.length < 25
  ) {
    return { eligible: false, reason: "conversational_followup" }
  }

  // פקודות דינמיות / תלויות זמן / שיבוץ משאיות בזמן אמת
  if (
    /סידור\s*עבודה|משאיות\s*(?:היום|עכשיו)|דוח\s*סוף\s*יום|שיקוף\s*פניות|onesignal|דחיפת\s*התראה|\{\{1\.|תעודת\s*משלוח|הפק\s*הזמנה|סגור\s*הזמנה|שעה\s*עכשיו|מה\s*התאריך|תזכרי|כלל\s*חדש|תרשמי\s*לפנייך/i.test(
      msg
    )
  ) {
    return { eligible: false, reason: "dynamic_or_command" }
  }

  // הודעות וואטסאפ עם מספרי טלפון או תיאור הזמנה מורכבת
  if (/05\d[\s-]?\d{7}/.test(msg) && /שק|בלה|לוח|פלטה|מנוף|הובלה|רחוב/i.test(msg)) {
    return { eligible: false, reason: "live_order_dispatch" }
  }

  return { eligible: true }
}

function summarizeAnswer(answer: string): string {
  const clean = answer
    .replace(/!\[[^\]]*\]\([^)]+\)/g, "")
    .replace(/https?:\/\/\S+/g, "")
    .replace(/🔘\s*`\[[^\]]+\]`/g, "")
    .replace(/[*`#|]/g, " ")
    .replace(/\s+/g, " ")
    .trim()
  return clean.length > 280 ? `${clean.slice(0, 277)}...` : clean
}

function setMemoryCache(record: QaCacheRecord): void {
  if (memoryQaCache.size >= MEMORY_MAX_ENTRIES) {
    // פינוי הערך הוותיק ביותר (LRU בסיסי לפי סדר הכנסה ב-Map)
    const oldestKey = memoryQaCache.keys().next().value
    if (oldestKey) memoryQaCache.delete(oldestKey)
  }
  memoryQaCache.delete(record.cacheKey)
  memoryQaCache.set(record.cacheKey, {
    record,
    cachedAt: Date.now(),
  })
}

/**
 * טעינת רשומות מגיליון Google Sheets: לוג_שאלות_ותשובות (gid=164406151)
 * תומך אוטומטית בשני מבני העמודות:
 * - מבנה ישן (10 עמודות: תאריך, משתמש, שאלה מקורית, מנורמלת, תשובה, מקור, כוונה, חסך AI, מק"ט, מפתח מטמון)
 * - מבנה Apps Script חדש (9 עמודות: חותם_זמן, מזהה_בדיקה, מפתח_מטמון, שאלה_מקורית, שאלה_מנורמלת, תשובה, מקור, מקט, סטטוס)
 */
export async function fetchSheetQaLogRecords(forceRefresh = false): Promise<QaCacheRecord[]> {
  const now = Date.now()
  if (!forceRefresh && sheetLogCache.length > 0 && now - lastSheetLogFetchAt < SHEET_LOG_TTL_MS) {
    return sheetLogCache
  }
  if (sheetLogInFlight && !forceRefresh) {
    return sheetLogInFlight
  }

  sheetLogInFlight = (async () => {
    const csvUrl = `https://docs.google.com/spreadsheets/d/${QA_LOG_SPREADSHEET_ID}/gviz/tq?tqx=out:csv&gid=${QA_LOG_SHEET_GID}`
    const deduped = new Map<string, QaCacheRecord>()

    const shouldSkipRow = (params: {
      userName: string
      testId: string
      question: string
      answer: string
      sourceLabel: string
    }): boolean => {
      if (!params.question || !params.answer || params.answer.length < 15) return true
      if (params.userName === "Noa System Check") return true
      if (/TWO_WAY_VERIFY|GAS_2WAY_VERIFY/i.test(params.sourceLabel)) return true
      if (/^(?:test|gas)_\d+$/i.test(params.testId)) return true
      if (/בדיקת חיבור גיליון|בדיקת קשר דו כיווני|חיבור תקין/i.test(params.question)) return true
      if (/^חיבור תקין|^תשובת בדיקה/i.test(params.answer)) return true
      return false
    }

    try {
      const controller = new AbortController()
      const timeout = setTimeout(() => controller.abort(), 3500)
      const res = await fetch(csvUrl, {
        method: "GET",
        signal: controller.signal,
        cache: "no-store",
        headers: {
          Accept: "text/csv",
          "User-Agent": "Saban-Noa-QACache/1.0",
        },
      })
      clearTimeout(timeout)

      if (res.ok) {
        const csvText = await res.text()
        const rows = parseCsv(csvText)
        if (rows.length >= 2) {
          const header = rows[0].map((h) => h.trim())
          const headerIsAppsScriptSchema = header.some(
            (h) => h.includes("מזהה_בדיקה") || h.includes("חותם_זמן")
          )

          const col = (namePart: string, fallbackIdx: number): number => {
            const idx = header.findIndex((h) => h.includes(namePart))
            return idx >= 0 ? idx : fallbackIdx
          }

          const idxDate = col("תאריך", 0)
          const idxUser = col("משתמש", 1)
          const idxOrigQ = col("שאלה מקורית", 2)
          const idxNormQ = col("שאלה מנורמלת", 3)
          const idxSummary = col("תקציר תשובה", 4)
          const idxSource = col("מקור תשובה", 5)
          const idxIntent = col("כוונה", 6)
          const idxSaved = col("חסך קריאת", 7)
          const idxSku = col("מק״ט", 8)
          const idxKey = col("מפתח מטמון", 9)

          for (let i = 1; i < rows.length; i++) {
            const r = rows[i]
            const col2 = (r[2] || "").trim()
            const col3 = (r[3] || "").trim()
            const isAppsScriptRow =
              headerIsAppsScriptSchema || (/^qa_/i.test(col2) && col3.length > 0)

            let dateVal = ""
            let userName = ""
            let testId = ""
            let question = ""
            let normRaw = ""
            let rawAnswer = ""
            let sourceLabel = ""
            let intentVal = "GENERAL"
            let aiSavedRaw = "כן"
            let skuVal = ""
            let rawKey = ""

            if (isAppsScriptRow) {
              dateVal = (r[0] || "").trim()
              testId = (r[1] || "").trim()
              rawKey = col2
              question = col3
              normRaw = (r[4] || "").trim()
              rawAnswer = (r[5] || "").trim()
              sourceLabel = (r[6] || "").trim()
              skuVal = (r[7] || "").trim()
              userName = testId && !/^(?:test|gas)_/i.test(testId) ? testId : "ראמי מסארוה"
            } else {
              dateVal = (r[idxDate] || "").trim()
              userName = (r[idxUser] || "").trim()
              question = (r[idxOrigQ] || "").trim()
              normRaw = (r[idxNormQ] || "").trim()
              rawAnswer = (r[idxSummary] || "").trim()
              sourceLabel = (r[idxSource] || "").trim()
              intentVal = (r[idxIntent] || "GENERAL").trim()
              aiSavedRaw = (r[idxSaved] || "כן").trim()
              skuVal = (r[idxSku] || "").trim()
              rawKey = (r[idxKey] || "").trim()
            }

            if (
              shouldSkipRow({
                userName,
                testId,
                question,
                answer: rawAnswer,
                sourceLabel,
              })
            ) {
              continue
            }

            const normalizedQuestion = normalizeQuestion(normRaw || question)
            if (!normalizedQuestion) continue

            const cacheKey =
              rawKey && !/^\d+\.\d+E\+/i.test(rawKey)
                ? rawKey
                : buildQaCacheKey(normalizedQuestion)

            const record: QaCacheRecord = {
              cacheKey,
              question,
              normalizedQuestion,
              answer: rawAnswer,
              summary: summarizeAnswer(rawAnswer),
              source: "SHEET_QA_LOG",
              intent: intentVal || "GENERAL",
              sku: skuVal || undefined,
              userName: userName || undefined,
              aiSaved: /כן|true|1/i.test(aiSavedRaw || "כן"),
              hitCount: 1,
              createdAt: dateVal,
              updatedAt: dateVal,
            }

            const existing = deduped.get(cacheKey)
            if (!existing || record.answer.length >= 100 || record.answer.length >= existing.answer.length) {
              deduped.set(cacheKey, record)
            }
          }
        }
      }

      // Fallback דרך Apps Script ?action=list_qa_log אם ה-CSV נחסם או חזר ריק
      if (deduped.size === 0) {
        const scriptUrl = getQaAppsScriptUrl()
        if (scriptUrl) {
          const listUrl = `${scriptUrl}${scriptUrl.includes("?") ? "&" : "?"}action=list_qa_log&limit=200`
          const controller = new AbortController()
          const timeout = setTimeout(() => controller.abort(), 3500)
          const gasRes = await fetch(listUrl, { signal: controller.signal, cache: "no-store" })
          clearTimeout(timeout)
          if (gasRes.ok) {
            const payload = (await gasRes.json().catch(() => null)) as {
              rows?: Array<Record<string, unknown>>
            } | null
            for (const row of payload?.rows || []) {
              const question = String(row.question || "").trim()
              const rawAnswer = String(row.answer || "").trim()
              const testId = String(row.testId || "").trim()
              const sourceLabel = String(row.source || "").trim()
              if (
                shouldSkipRow({
                  userName: testId,
                  testId,
                  question,
                  answer: rawAnswer,
                  sourceLabel,
                })
              ) {
                continue
              }
              const normalizedQuestion = normalizeQuestion(
                String(row.normalizedQuestion || question)
              )
              if (!normalizedQuestion) continue
              const rawKey = String(row.cacheKey || "").trim()
              const cacheKey = rawKey || buildQaCacheKey(normalizedQuestion)
              deduped.set(cacheKey, {
                cacheKey,
                question,
                normalizedQuestion,
                answer: rawAnswer,
                summary: summarizeAnswer(rawAnswer),
                source: "SHEET_QA_LOG",
                intent: "GENERAL",
                sku: String(row.sku || "").trim() || undefined,
                aiSaved: true,
                hitCount: 1,
                createdAt: String(row.timestamp || "").trim(),
                updatedAt: String(row.timestamp || "").trim(),
              })
            }
          }
        }
      }

      if (deduped.size > 0) {
        sheetLogCache = Array.from(deduped.values())
        lastSheetLogFetchAt = Date.now()
      }
      return sheetLogCache
    } catch (err) {
      console.warn("[NoaQACache] Sheet log fetch warning:", err)
      return sheetLogCache
    } finally {
      sheetLogInFlight = null
    }
  })()

  return sheetLogInFlight
}

/**
 * קריאה בטוחה מ-Firestore response_cache/{cacheKey} עם Fallback ל-REST כשיש idToken
 */
async function readFirestoreQaCache(
  cacheKey: string,
  firebaseIdToken?: string
): Promise<QaCacheRecord | null> {
  // 1. ניסיון מהיר עם Firebase Client SDK (עם הגבלת זמן קשיחה של 900ms)
  try {
    const docRef = doc(serverDb, "response_cache", cacheKey)
    const snap = await Promise.race([
      getDoc(docRef),
      new Promise<null>((resolve) => setTimeout(() => resolve(null), 900)),
    ])
    if (snap && snap.exists()) {
      const d = snap.data()
      if (d?.answer && typeof d.answer === "string") {
        return {
          cacheKey,
          question: String(d.question || ""),
          normalizedQuestion: String(d.normalizedQuestion || ""),
          answer: String(d.answer),
          summary: String(d.summary || summarizeAnswer(String(d.answer))),
          source: "FIRESTORE_CACHE",
          intent: String(d.intent || "GENERAL"),
          subIntent: d.subIntent ? String(d.subIntent) : undefined,
          sku: d.sku ? String(d.sku) : undefined,
          userName: d.userName ? String(d.userName) : undefined,
          aiSaved: true,
          hitCount: Number(d.hitCount || 1),
          createdAt: String(d.createdAtIso || ""),
          updatedAt: String(d.updatedAtIso || ""),
        }
      }
    }
  } catch {
    // ייתכן ש-firestore.rules דורש request.auth != null -> ננסה עם REST + idToken אם קיים
  }

  // 2. Fallback דרך Firestore REST API עם ID Token של המשתמש המחובר
  if (firebaseIdToken && firebaseConfig.projectId) {
    try {
      const url = `https://firestore.googleapis.com/v1/projects/${firebaseConfig.projectId}/databases/(default)/documents/response_cache/${encodeURIComponent(cacheKey)}`
      const controller = new AbortController()
      const timeout = setTimeout(() => controller.abort(), 900)
      const res = await fetch(url, {
        headers: { Authorization: `Bearer ${firebaseIdToken}` },
        signal: controller.signal,
      })
      clearTimeout(timeout)
      if (res.ok) {
        const json = (await res.json()) as {
          fields?: Record<string, { stringValue?: string; integerValue?: string }>
        }
        const f = json.fields
        const answer = f?.answer?.stringValue
        if (answer) {
          return {
            cacheKey,
            question: f?.question?.stringValue || "",
            normalizedQuestion: f?.normalizedQuestion?.stringValue || "",
            answer,
            summary: f?.summary?.stringValue || summarizeAnswer(answer),
            source: "FIRESTORE_CACHE",
            intent: f?.intent?.stringValue || "GENERAL",
            sku: f?.sku?.stringValue || undefined,
            userName: f?.userName?.stringValue || undefined,
            aiSaved: true,
            hitCount: Number(f?.hitCount?.integerValue || 1),
            createdAt: f?.createdAtIso?.stringValue || "",
            updatedAt: f?.updatedAtIso?.stringValue || "",
          }
        }
      }
    } catch {
      // Ignore quietly
    }
  }

  return null
}

/**
 * מנוע תשובות דטרמיניסטי (0 קריאות Gemini!) עבור שאלות מוצר/יישום/מפרט/מחיר/לקוח/שעות פתיחה
 */
export async function tryBuildDeterministicKnowledgeAnswer(
  question: string,
  intent: string = "general_ops"
): Promise<{ answer: string; sku?: string; productName?: string } | null> {
  const q = (question || "").trim()
  if (!q) return null

  // 1. שעות פתיחה / מיקום איסוף עצמי
  if (
    /שעות פתיחה|מתי פתוח|מתי סוגרים|איפה.*חצר|כתובת.*כפר ברא|איסוף עצמי/i.test(q) &&
    !/סידור|הזמנה|מנוף/i.test(q)
  ) {
    return {
      answer: `**ראמי, להלן שעות הפעילות ומיקום האיסוף העצמי של ח. סבן חומרי בניין:** 🏬

⏰ **שעות פעילות (איסוף עצמי ואספקות):**
• ימים א׳–ה׳: **06:00 – 17:00** רצוף
• יום ו׳: **06:00 – 13:00**
• שבת: סגור

🏭 **סניפים ומחסנים:**
• **סניף 4 החרש (חצר, מנוף ואגרגטים):** החרש 4, הוד השרון / חצר המכר כפר ברא (ליקוט: אורן)
• **סניף 1 התלמיד (גבס, צבע, איטום ופרזול):** התלמיד 1, הוד השרון (ליקוט: שי / תמיר)

📍 **ניווט Waze ישיר:**
https://waze.com/ul?q=ח.סבן+כפר+ברא

🔘 \`[ 📦 בדיקת מלאי ומק"טים ]\`
🔘 \`[ 🚚 סידור עבודה יומי ]\`
🔘 \`[ 💬 נסח הודעת איסוף ללקוח ]\``,
    }
  }

  // 2. שאילתת פרטי לקוח / Waze ישירה מהמאגר ההיסטורי (63 הלקוחות)
  if (/פרטי לקוח|קומקס של|טלפון של|כתובת של|וויז ל|waze ל|מק["״]?ט מנוף של/i.test(q)) {
    const client = findBestClientMatch(q)
    if (client) {
      const alertLine =
        client.status === "problematic"
          ? `\n⚠️ **אתר בעייתי!** ${client.riskDetails || ""} | הנחיות: ${client.observations}`
          : ""
      return {
        answer: `**פרטי הלקוח המאומתים עבור ${client.name} (קומקס ${client.comaxId}):** 👤

📍 **כתובת אתר:** ${client.address}, ${client.city} (${client.district})
📞 **איש קשר:** ${client.contactName} (${client.contactPhone})
🧭 **ניווט Waze:** https://waze.com/ul?ll=${client.lat},${client.lng}&navigate=yes
💳 **תנאי תשלום:** ${client.paymentTerms}${/מזומן|מראש/.test(client.paymentTerms) ? " ⛔ (דורש אישור גבייה מראש)" : ""}
🏗️ **מק"טי הובלה:** מנוף: **${client.craneBarcode}** (${client.basePriceNis} ₪${client.surchargePercent ? ` +${client.surchargePercent}%` : ""}) | פלטה: **${client.flatbedBarcode}**
⏱️ **זמני פריקה ושיבוץ:** מנוף ~${client.craneUnloadMinutes} דק׳ | פלטה ~${client.flatbedUnloadMinutes} דק׳ | שעות מועדפות: ${client.preferredDeliveryHours}${alertLine}

🔘 \`[ 📋 פתח כרטיס סידור מלא ללקוח ]\`
🔘 \`[ 💬 שלח קישור Waze לנהג ]\`
🔘 \`[ 📦 היסטוריית הזמנות לקוח ]\``,
        sku: client.craneBarcode,
        productName: client.name,
      }
    }
  }

  // 3. שאילתת מוצר טכנית / יישום / מחיר / משקל / מפרט
  // לא עוצרים בדטרמיניסטי אם מדובר בתרגול נציגי דלפק מורכב ("לקוח מתלונן", "יקר לי", "השוואה")
  const isComplexCounterScenario =
    intent === "counter_sales_training" &&
    /התנגדות|יקר|מתחרה|למה עדיף|השוואה|הבדל בין|לעומת|נכנס לקוח/i.test(q)
  if (isComplexCounterScenario) {
    return null
  }

  const isProductQuestion =
    /איך מיישמ|יישום|מפרט|כמה עולה|מה המחיר|מחיר נטו|מחירון|כמה שוקל|משקל|צריכה למ|דילול|ערבוב|זמן ייבוש|באיזה מחסן|פקדון|מק["״]?ט|הוראות עבודה|תקן|sika|סיקה|מלט|דבק|גבס|טיט|חול|סומסום|סופרפלקס|יוניפלוט|סופר 7/i.test(
      q
    )

  if (!isProductQuestion) {
    return null
  }

  // אם השאלה מזכירה מוצרים מרובים ברצף להזמנה — עדיף לתת ל-Gemini לנתח
  if ((q.match(/\n/g) || []).length >= 2 || /סידור|שלח משאית|ספק ל|רחוב/i.test(q)) {
    return null
  }

  const detectedSku = extractSkuFromText(q)
  const { cleanedQuery, nonNumericTokens, numericTokens } = extractProductQueryTerms(q)
  const searchQuery = cleanedQuery || q

  // 3א. איתור מדורג ב-NotebookLM קודם (מונע דריסה על ידי התאמת גיליון שגויה כמו Armatec 110 במקום SikaTop 107)
  const nlmCandidatesMap = new Map<string, NotebookLmProductKnowledge>()
  if (detectedSku) {
    const bySku = findNotebookLmKnowledgeBySkuOrName(detectedSku)
    if (bySku) nlmCandidatesMap.set(bySku.sku, bySku)
  }
  for (const cand of searchNotebookLmKnowledge(searchQuery, 4)) {
    nlmCandidatesMap.set(cand.sku, cand)
  }
  if (searchQuery !== q) {
    for (const cand of searchNotebookLmKnowledge(q, 3)) {
      nlmCandidatesMap.set(cand.sku, cand)
    }
  }

  const scoredNlm = Array.from(nlmCandidatesMap.values())
    .map((entry) => ({
      entry,
      rel: scoreProductCandidateRelevance(
        { detectedSku, nonNumericTokens, numericTokens },
        {
          sku: entry.sku,
          name: entry.productName,
          keywords: `${entry.manufacturer || ""} ${entry.category} ${entry.standardNorm || ""}`,
          extra: `${entry.customerPitch || ""} ${(entry.complementarySkus || []).join(" ")}`,
        }
      ),
    }))
    .filter((x) => x.rel.score >= 55)
    .sort((a, b) => b.rel.score - a.rel.score)

  let nlmMatch: NotebookLmProductKnowledge | null = scoredNlm[0]?.entry || null

  // 3ב. חיפוש במילון הלוגיסטי עם שאילתת המוצר הנקייה + דירוג ונעילת מספר דגם קשיחה
  let rawSheetItems: SheetLogisticsItem[] = []
  try {
    const res = await searchSheetLogistics(searchQuery, { limit: 12 })
    rawSheetItems = res.items
  } catch {
    rawSheetItems = []
  }

  const scoredSheet = rawSheetItems
    .map((item) => ({
      item,
      rel: scoreProductCandidateRelevance(
        { detectedSku, nonNumericTokens, numericTokens },
        {
          sku: item.sku,
          name: item.name,
          keywords: item.keywords,
          extra: `${item.category} ${item.technicalInfo || ""}`,
        }
      ),
    }))
    .filter((x) => x.rel.score >= 55)
    .sort((a, b) => b.rel.score - a.rel.score)

  const sheetItems = scoredSheet.slice(0, 4).map((x) => x.item)
  const primarySheet =
    (detectedSku
      ? sheetItems.find((i) => i.sku.toLowerCase() === detectedSku.toLowerCase())
      : null) || sheetItems[0]

  // אם טרם נמצא NotebookLM מדויק מהשאילתה אך יש פריט גיליון מאומת — נבדוק לפי SKU/שם של פריט הגיליון המאומת
  if (!nlmMatch && primarySheet) {
    const fallbackNlm = findNotebookLmKnowledgeBySkuOrName(primarySheet.sku, primarySheet.name)
    if (fallbackNlm) {
      const checkRel = scoreProductCandidateRelevance(
        { detectedSku, nonNumericTokens, numericTokens },
        {
          sku: fallbackNlm.sku,
          name: fallbackNlm.productName,
          keywords: `${fallbackNlm.manufacturer || ""} ${fallbackNlm.category}`,
        }
      )
      if (checkRel.score >= 55) {
        nlmMatch = fallbackNlm
      }
    }
  }

  const matchedVideos = findTrainingVideos(searchQuery)
  const trainingVideo = matchedVideos.find((v) => Boolean(v.youtubeUrl))

  // חובה שהשאלה באמת תתאים למוצר ספציפי שנמצא (ולא התאמה מקרית קלושה)
  if (!nlmMatch && !primarySheet) {
    return null
  }

  // אם שואלים איך מיישמים / מפרט טכני ואין לנו מידע טכני מ-NotebookLM או מהגיליון — ניתן ל-Gemini
  const asksTechnical = /איך מיישמ|יישום|מפרט|דילול|ערבוב|ייבוש|צריכה|תשתית|שלבים/i.test(q)
  if (
    asksTechnical &&
    !nlmMatch &&
    !primarySheet?.technicalInfo &&
    !primarySheet?.techUrl &&
    matchedVideos.length === 0
  ) {
    return null
  }

  // אם שואלים על מחיר ואין מחיר בפריט שנמצא — ניתן ל-Gemini/זיכרון קשיח
  const asksPrice = /מחיר|עולה|מחירון|נטו|הנחה/i.test(q)
  if (
    asksPrice &&
    primarySheet &&
    primarySheet.netPriceBeforeVat == null &&
    primarySheet.netPrice == null &&
    primarySheet.listPrice == null
  ) {
    return null
  }

  const productName = nlmMatch?.productName || primarySheet?.name || "מוצר סבן"
  const sku = nlmMatch?.sku || primarySheet?.sku || detectedSku || ""
  const imageUrl = primarySheet?.imageUrl || ""
  const videoUrl = primarySheet?.videoUrl || primarySheet?.youtubeUrl || trainingVideo?.youtubeUrl || ""

  const lines: string[] = []

  // שורה תחתונה מיידית (1-2 משפטים מודגשים)
  if (nlmMatch?.customerPitch) {
    lines.push(`**${productName}${sku ? ` (מק"ט ${sku})` : ""}: ${nlmMatch.customerPitch}**`)
  } else if (primarySheet) {
    const net = primarySheet.netPriceBeforeVat ?? primarySheet.netPrice
    const priceSnippet =
      net != null
        ? ` | מחיר נטו לפני מע"מ: **${net.toFixed(2)} ₪**`
        : primarySheet.listPrice != null
        ? ` | מחיר מחירון: **${primarySheet.listPrice.toFixed(2)} ₪**`
        : ""
    lines.push(
      `**${primarySheet.name} (מק"ט ${primarySheet.sku}) — ${primarySheet.category || "מלאי סבן"}${priceSnippet}.**`
    )
  }

  if (imageUrl) {
    lines.push("", `![${productName}](${imageUrl})`)
  }

  if (nlmMatch) {
    lines.push("", "🧱 **מפרט טכני ושלבי יישום מאומתים:**")
    if (nlmMatch.manufacturer || nlmMatch.standardNorm) {
      lines.push(
        `• **יצרן ותקן:** ${[nlmMatch.manufacturer, nlmMatch.standardNorm].filter(Boolean).join(" | ")}`
      )
    }
    if (nlmMatch.packageVolumeLabel || nlmMatch.packageWeightKg) {
      lines.push(
        `• **אריזה ומשקל:** ${nlmMatch.packageVolumeLabel || `${nlmMatch.packageWeightKg} ק"ג`}`
      )
    }
    if (nlmMatch.coverageKgPerSqm || nlmMatch.coverageSqmPerUnit) {
      const cov = [
        nlmMatch.coverageKgPerSqm ? `${nlmMatch.coverageKgPerSqm} ק"ג/מ"ר` : "",
        nlmMatch.coverageSqmPerUnit ? `כ-${nlmMatch.coverageSqmPerUnit} מ"ר ליחידה` : "",
      ]
        .filter(Boolean)
        .join(" | ")
      lines.push(`• **כושר כיסוי וצריכה:** ${cov}`)
    }
    if (nlmMatch.dilutionRatio) {
      lines.push(`• **יחס ערבוב / דילול:** ${nlmMatch.dilutionRatio}`)
    }
    if (nlmMatch.dryingTime) {
      lines.push(`• **זמני ייבוש:** ${nlmMatch.dryingTime}`)
    }
    if (nlmMatch.substratePrep && nlmMatch.substratePrep.length > 0) {
      lines.push(`• **הכנת תשתית:** ${nlmMatch.substratePrep.join(" · ")}`)
    }
    if (nlmMatch.applicationSteps && nlmMatch.applicationSteps.length > 0) {
      lines.push("", "📋 **שלבי יישום בשטח:**")
      nlmMatch.applicationSteps.forEach((step, idx) => {
        lines.push(`${idx + 1}. ${step}`)
      })
    }
    if (nlmMatch.safetyNotes && nlmMatch.safetyNotes.length > 0) {
      lines.push("", `⚠️ **בטיחות ומניעת כשלים:** ${[...nlmMatch.safetyNotes, ...(nlmMatch.repFailurePreventionNotes || [])].slice(0, 3).join(" | ")}`)
    }
  }

  // טבלת מק"טים ותמחור מהגיליון החי (2,180+ מוצרים)
  const tableItems = sheetItems.length > 0 ? sheetItems.slice(0, 3) : []
  if (tableItems.length > 0) {
    lines.push(
      "",
      "📦 **נתוני מלאי ותמחור חיים ממילון סבן:**",
      "| מק\"ט | שם מוצר רשמי | משקל / יח' | נטו לפני מע\"מ | מחסן מוצא |",
      "| :--- | :--- | :--- | :--- | :--- |"
    )
    for (const item of tableItems) {
      const net = item.netPriceBeforeVat ?? item.netPrice
      const priceCol =
        net != null
          ? `**${net.toFixed(2)} ₪**`
          : item.listPrice != null
          ? `${item.listPrice.toFixed(2)} ₪ (מחירון)`
          : "לפי תמחור קומקס"
      const weightCol =
        item.weightKg != null ? `⚖️ ${item.weightKg} ק"ג (${item.unit})` : item.unit || "יח'"
      const warehouseCol = item.warehouse || item.originWarehouse || "🏭 4 החרש"
      const depositsNote = item.deposits ? ` (${item.deposits})` : ""
      lines.push(
        `| 📦 **${item.sku}** | ${item.name}${depositsNote} | ${weightCol} | ${priceCol} | ${warehouseCol} |`
      )
    }
  }

  if (primarySheet?.technicalInfo) {
    lines.push("", `📄 **מידע טכני מהמילון:** ${primarySheet.technicalInfo}`)
  }
  if (primarySheet?.techUrl) {
    lines.push(`🔗 **דף מפרט רשמי:** ${primarySheet.techUrl}`)
  }

  if (nlmMatch?.complementarySkus && nlmMatch.complementarySkus.length > 0) {
    lines.push("", `💡 **מוצרים משלימים מומלצים:** ${nlmMatch.complementarySkus.join(" · ")}`)
  }

  if (videoUrl) {
    lines.push("", videoUrl, "")
  }

  const shortProductLabel =
    productName.replace(/\([^)]*\)/g, "").trim().slice(0, 26).trim() || productName.slice(0, 22)

  lines.push(
    "",
    `🔘 \`[ 📦 הפק הזמנת ${shortProductLabel} כולל מק"טים ]\``,
    `🔘 \`[ 💬 נסח הודעת וואטסאפ עם מפרט לקבלן ]\``,
    `🔘 \`[ 🔍 בדוק מוצרים משלימים ופקדונות ]\``
  )

  return {
    answer: lines.join("\n"),
    sku,
    productName,
  }
}

/**
 * שליפה מהירה מרובת-שכבות עבור שאלה לפני פנייה ל-Gemini API
 */
export async function lookupFastQaAnswer(
  question: string,
  options: {
    intent?: string
    hasImage?: boolean
    messageCount?: number
    isLearningTrigger?: boolean
    firebaseIdToken?: string
    skipDeterministic?: boolean
  } = {}
): Promise<QaLookupResult> {
  const startedAt = Date.now()
  const eligibility = isCacheEligibleQuestion(question, options)
  if (!eligibility.eligible) {
    return { hit: false, latencyMs: Date.now() - startedAt }
  }

  const normalized = normalizeQuestion(question)
  const cacheKey = buildQaCacheKey(normalized)
  const now = Date.now()

  // שכבה 1: בדיקת התאמה מדויקת או קרובה מאוד בזיכרון החם (0ms)
  const exactMem = memoryQaCache.get(cacheKey)
  if (exactMem && now - exactMem.cachedAt < MEMORY_TTL_MS) {
    exactMem.record.hitCount += 1
    return {
      hit: true,
      record: { ...exactMem.record, source: "MEMORY_CACHE" },
      matchedBy: "exact_key",
      similarity: 1,
      latencyMs: Date.now() - startedAt,
    }
  }

  // בדיקת דמיון בזיכרון החם
  let bestMemMatch: { record: QaCacheRecord; sim: number } | null = null
  for (const [, entry] of memoryQaCache) {
    if (now - entry.cachedAt >= MEMORY_TTL_MS) continue
    const sim = computeQuestionSimilarity(normalized, entry.record.normalizedQuestion)
    if (sim >= 0.86 && (!bestMemMatch || sim > bestMemMatch.sim)) {
      bestMemMatch = { record: entry.record, sim }
    }
  }
  if (bestMemMatch) {
    bestMemMatch.record.hitCount += 1
    return {
      hit: true,
      record: { ...bestMemMatch.record, source: "MEMORY_CACHE" },
      matchedBy: "fuzzy",
      similarity: bestMemMatch.sim,
      latencyMs: Date.now() - startedAt,
    }
  }

  // שכבה 2: שליפת O(1) מ-Firestore response_cache (אם קיימת תשובה מלאה שנשמרה בענן)
  const fsRecord = await readFirestoreQaCache(cacheKey, options.firebaseIdToken)
  if (fsRecord) {
    setMemoryCache(fsRecord)
    return {
      hit: true,
      record: fsRecord,
      matchedBy: "exact_key",
      similarity: 1,
      latencyMs: Date.now() - startedAt,
    }
  }

  // שכבה 3: מנוע תשובות דטרמיניסטי ממקורות האמת (0 קריאות Gemini!)
  if (!options.skipDeterministic) {
    const deterministic = await tryBuildDeterministicKnowledgeAnswer(question, options.intent)
    if (deterministic && deterministic.answer) {
      const nowIso = new Date().toISOString()
      const detRecord: QaCacheRecord = {
        cacheKey,
        question: question.trim(),
        normalizedQuestion: normalized,
        answer: deterministic.answer,
        summary: summarizeAnswer(deterministic.answer),
        source: "DETERMINISTIC_KNOWLEDGE",
        intent: options.intent || "KNOWLEDGE_SEARCH",
        sku: deterministic.sku,
        aiSaved: true,
        hitCount: 1,
        createdAt: nowIso,
        updatedAt: nowIso,
      }
      setMemoryCache(detRecord)
      return {
        hit: true,
        record: detRecord,
        matchedBy: "deterministic",
        similarity: 1,
        latencyMs: Date.now() - startedAt,
      }
    }
  }

  // שכבה 4: התאמה מתוך גיליון לוג_שאלות_ותשובות (gid=1132613266)
  const sheetRecords = await fetchSheetQaLogRecords()
  let bestSheetMatch: { record: QaCacheRecord; sim: number; matchedBy: "exact_key" | "normalized" | "fuzzy" } | null = null

  for (const rec of sheetRecords) {
    if (rec.cacheKey === cacheKey) {
      bestSheetMatch = { record: rec, sim: 1, matchedBy: "exact_key" }
      break
    }
    if (rec.normalizedQuestion === normalized) {
      bestSheetMatch = { record: rec, sim: 1, matchedBy: "normalized" }
      break
    }
    const sim = computeQuestionSimilarity(normalized, rec.normalizedQuestion)
    if (sim >= 0.85 && (!bestSheetMatch || sim > bestSheetMatch.sim)) {
      bestSheetMatch = { record: rec, sim, matchedBy: "fuzzy" }
    }
  }

  if (bestSheetMatch) {
    const matched = bestSheetMatch.record
    const formattedSheetAnswer = `**ראמי, מצאתי מענה שמור ממאגר השאלות והתשובות של סבן${matched.sku ? ` (מק"ט ${matched.sku})` : ""}:** 📚

${matched.answer}

🔘 \`[ 🔍 הרחב מפרט טכני מלא ]\`
🔘 \`[ 📦 הצג מחיר ומלאי בגיליון ]\`
🔘 \`[ 💬 נסח הודעת וואטסאפ ללקוח ]\``

    const cachedSheetRec: QaCacheRecord = {
      ...matched,
      answer: matched.answer.length > 260 ? matched.answer : formattedSheetAnswer,
      source: "SHEET_QA_LOG",
      aiSaved: true,
    }
    setMemoryCache(cachedSheetRec)
    return {
      hit: true,
      record: cachedSheetRec,
      matchedBy: bestSheetMatch.matchedBy,
      similarity: bestSheetMatch.sim,
      latencyMs: Date.now() - startedAt,
    }
  }

  return { hit: false, latencyMs: Date.now() - startedAt }
}

/**
 * חיפוש מהיר במאגר השאלות והתשובות (כלי עזר לשליפה וסינון מיידי ב-0 קריאות AI)
 */
export async function searchFastQaKnowledge(
  queryText: string,
  maxResults = 10
): Promise<{
  results: Array<QaCacheRecord & { score: number }>
  stats: { memoryCount: number; sheetCount: number }
}> {
  const sheetRecords = await fetchSheetQaLogRecords()
  const allMap = new Map<string, QaCacheRecord>()

  for (const rec of sheetRecords) {
    allMap.set(rec.cacheKey, rec)
  }
  for (const [, entry] of memoryQaCache) {
    allMap.set(entry.record.cacheKey, entry.record)
  }

  const all = Array.from(allMap.values())
  const normQuery = normalizeQuestion(queryText)

  if (!normQuery) {
    return {
      results: all.slice(0, maxResults).map((r) => ({ ...r, score: 1 })),
      stats: { memoryCount: memoryQaCache.size, sheetCount: sheetRecords.length },
    }
  }

  const queryTokens = tokenizeMeaningful(normQuery)
  const scored: Array<QaCacheRecord & { score: number }> = []

  for (const rec of all) {
    let score = 0
    if (rec.normalizedQuestion === normQuery || rec.cacheKey === queryText.trim()) {
      score = 100
    } else if (
      rec.normalizedQuestion.includes(normQuery) ||
      rec.question.toLowerCase().includes(normQuery) ||
      rec.answer.toLowerCase().includes(normQuery) ||
      (rec.sku && normQuery.includes(rec.sku.toLowerCase()))
    ) {
      score = 65
    } else if (queryTokens.length > 0) {
      const hay = `${rec.normalizedQuestion} ${rec.sku || ""} ${rec.summary}`.toLowerCase()
      const hits = queryTokens.filter((t) => hay.includes(t)).length
      if (hits > 0) {
        score = Math.round((hits / queryTokens.length) * 50)
      }
    }

    if (score > 0) {
      scored.push({ ...rec, score })
    }
  }

  scored.sort((a, b) => b.score - a.score)
  return {
    results: scored.slice(0, maxResults),
    stats: { memoryCount: memoryQaCache.size, sheetCount: sheetRecords.length },
  }
}

/**
 * שמירה משולבת (Memory + Firestore response_cache + Google Sheet לוג_שאלות_ותשובות)
 * רצה ברקע מבלי לעכב את המשתמש!
 */
export async function persistQaAnswer(params: {
  question: string
  answer: string
  source: QaAnswerSource
  intent: string
  subIntent?: string
  sku?: string
  userName?: string
  aiSaved: boolean
  firebaseIdToken?: string
  skipSheetAppend?: boolean
}): Promise<{
  cacheKey: string
  memorySaved: boolean
  firestoreSaved: boolean
  sheetLogged: boolean
}> {
  const cleanQ = (params.question || "").trim()
  const cleanA = (params.answer || "").trim()
  if (!cleanQ || cleanA.length < 20) {
    return { cacheKey: "", memorySaved: false, firestoreSaved: false, sheetLogged: false }
  }

  // לא שומרים הודעות שגיאה / עומס זמני במטמון
  if (/זיהיתי עומס רגעי|לא נמצא מפתח API|אירעה שגיאה/i.test(cleanA)) {
    return { cacheKey: "", memorySaved: false, firestoreSaved: false, sheetLogged: false }
  }

  const normalizedQuestion = normalizeQuestion(cleanQ)
  const cacheKey = buildQaCacheKey(normalizedQuestion)
  const detectedSku = params.sku || extractSkuFromText(cleanQ) || extractSkuFromText(cleanA) || ""
  const now = new Date()
  const nowIso = now.toISOString()
  const israelTimestamp = now
    .toLocaleString("sv-SE", { timeZone: "Asia/Jerusalem" })
    .replace("T", " ")

  const boundedAnswer = cleanA.length > 16000 ? cleanA.slice(0, 16000) : cleanA
  const summary = summarizeAnswer(boundedAnswer)

  const record: QaCacheRecord = {
    cacheKey,
    question: cleanQ,
    normalizedQuestion,
    answer: boundedAnswer,
    summary,
    source: params.source,
    intent: params.intent || "GENERAL",
    subIntent: params.subIntent,
    sku: detectedSku || undefined,
    userName: params.userName || "ראמי מסארוה",
    aiSaved: params.aiSaved,
    hitCount: 1,
    createdAt: nowIso,
    updatedAt: nowIso,
  }

  // 1. שמירה מיידית בזיכרון החם
  setMemoryCache(record)
  const memorySaved = true

  // 2. שמירה ב-Firestore קולקציית response_cache/{cacheKey}
  let firestoreSaved = false
  try {
    await setDoc(
      doc(serverDb, "response_cache", cacheKey),
      {
        cacheKey,
        question: cleanQ,
        normalizedQuestion,
        answer: boundedAnswer,
        summary,
        source: params.source,
        intent: params.intent || "GENERAL",
        subIntent: params.subIntent || "",
        sku: detectedSku,
        userName: record.userName,
        aiSaved: params.aiSaved,
        hitCount: 1,
        createdAtIso: nowIso,
        updatedAtIso: nowIso,
        savedAt: serverTimestamp(),
      },
      { merge: true }
    )
    firestoreSaved = true
  } catch {
    // Fallback ל-REST עם Firebase ID Token של המשתמש המחובר אם הכללים דורשים auth
    if (params.firebaseIdToken && firebaseConfig.projectId) {
      try {
        const url = `https://firestore.googleapis.com/v1/projects/${firebaseConfig.projectId}/databases/(default)/documents/response_cache/${encodeURIComponent(cacheKey)}`
        const res = await fetch(url, {
          method: "PATCH",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${params.firebaseIdToken}`,
          },
          body: JSON.stringify({
            fields: {
              cacheKey: { stringValue: cacheKey },
              question: { stringValue: cleanQ },
              normalizedQuestion: { stringValue: normalizedQuestion },
              answer: { stringValue: boundedAnswer },
              summary: { stringValue: summary },
              source: { stringValue: params.source },
              intent: { stringValue: params.intent || "GENERAL" },
              sku: { stringValue: detectedSku },
              userName: { stringValue: record.userName || "ראמי מסארוה" },
              aiSaved: { booleanValue: params.aiSaved },
              createdAtIso: { stringValue: nowIso },
              updatedAtIso: { stringValue: nowIso },
            },
          }),
        })
        firestoreSaved = res.ok
      } catch {
        // Ignore quietly
      }
    }
  }

  // 3. רישום אסינכרוני לגיליון לוג_שאלות_ותשובות דרך Apps Script (save_sequential)
  let sheetLogged = false
  const scriptUrl = getQaAppsScriptUrl()
  const lastAppendAt = recentSheetAppendMap.get(cacheKey) || 0
  const shouldAppendToSheet =
    !params.skipSheetAppend &&
    Boolean(scriptUrl && /^https?:\/\//i.test(scriptUrl)) &&
    Date.now() - lastAppendAt > SHEET_APPEND_DEDUPE_MS

  if (shouldAppendToSheet && scriptUrl) {
    recentSheetAppendMap.set(cacheKey, Date.now())
    try {
      const controller = new AbortController()
      const timeout = setTimeout(() => controller.abort(), 5000)
      const res = await fetch(scriptUrl, {
        method: "POST",
        signal: controller.signal,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "save_sequential",
          sheetName: QA_LOG_SHEET_NAME,
          gid: QA_LOG_SHEET_GID,
          timestamp: israelTimestamp,
          testId: record.userName || "noa_ai",
          userName: record.userName,
          cacheKey,
          question: cleanQ,
          normalizedQuestion,
          summary,
          answer: boundedAnswer,
          source: params.source,
          intent: params.intent || "GENERAL",
          subIntent: params.subIntent || "",
          aiSaved: params.aiSaved ? "כן (נחסכה קריאה)" : "לא (קריאת AI חדשה)",
          sku: detectedSku,
          status: "SAVED",
          ...(params.firebaseIdToken ? { firebaseIdToken: params.firebaseIdToken } : {}),
        }),
      })
      clearTimeout(timeout)
      const gasPayload = (await res.json().catch(() => null)) as {
        success?: boolean
        sheet?: { ok?: boolean }
      } | null
      sheetLogged = Boolean(res.ok && (gasPayload ? Boolean(gasPayload.sheet?.ok || gasPayload.success) : true))
    } catch {
      sheetLogged = false
    }
  }

  return {
    cacheKey,
    memorySaved,
    firestoreSaved,
    sheetLogged,
  }
}

/**
 * אתחול רשומות ליבה בקולקציית response_cache ב-Firestore
 * (מבטיח שהקולקציה קיימת ב-Firebase Console ומכילה תשובות דטרמיניסטיות מוכנות לשימוש)
 */
export async function seedResponseCache(options: {
  firebaseIdToken?: string
  force?: boolean
} = {}): Promise<{
  seededCount: number
  firestoreSavedCount: number
  cacheKeys: string[]
}> {
  const starterQuestions = [
    {
      question: "איך מיישמים SikaTop 107?",
      intent: "TECHNICAL_GUIDANCE",
      subIntent: "product_application",
    },
    {
      question: "שעות פתיחה של ח. סבן ואיסוף עצמי",
      intent: "OPERATIONAL_LOGISTICS",
      subIntent: "opening_hours",
    },
  ]

  let firestoreSavedCount = 0
  const cacheKeys: string[] = []

  for (const item of starterQuestions) {
    const det = await tryBuildDeterministicKnowledgeAnswer(item.question, item.intent)
    if (!det?.answer) continue

    const res = await persistQaAnswer({
      question: item.question,
      answer: det.answer,
      source: "DETERMINISTIC_KNOWLEDGE",
      intent: item.intent,
      subIntent: item.subIntent,
      sku: det.sku,
      userName: "ראמי מסארוה",
      aiSaved: true,
      firebaseIdToken: options.firebaseIdToken,
      skipSheetAppend: true,
    })

    if (res.cacheKey) {
      cacheKeys.push(res.cacheKey)
      if (res.firestoreSaved) firestoreSavedCount++
    }
  }

  return {
    seededCount: cacheKeys.length,
    firestoreSavedCount,
    cacheKeys,
  }
}

/**
 * בדיקת תקינות מול נקודת ה-Apps Script Web App (?action=ping)
 */
export async function pingQaAppsScript(): Promise<{
  ok: boolean
  url: string
  spreadsheetId?: string
  sheetName?: string
  sheetId?: number
  firestoreCollection?: string
  totalEntries?: number
  error?: string
}> {
  const url = getQaAppsScriptUrl()
  if (!url) {
    return { ok: false, url: "", error: "Apps Script URL is not configured" }
  }

  try {
    const controller = new AbortController()
    const timeout = setTimeout(() => controller.abort(), 4500)
    const pingUrl = `${url}${url.includes("?") ? "&" : "?"}action=ping`
    const res = await fetch(pingUrl, { signal: controller.signal, cache: "no-store" })
    clearTimeout(timeout)

    if (!res.ok) {
      return { ok: false, url, error: `HTTP ${res.status}` }
    }
    const data = (await res.json().catch(() => null)) as {
      ok?: boolean
      spreadsheetId?: string
      sheetName?: string
      sheetId?: number
      firestoreCollection?: string
      totalEntries?: number
    } | null

    return {
      ok: Boolean(data?.ok),
      url,
      spreadsheetId: data?.spreadsheetId,
      sheetName: data?.sheetName,
      sheetId: data?.sheetId,
      firestoreCollection: data?.firestoreCollection,
      totalEntries: data?.totalEntries,
    }
  } catch (err: unknown) {
    return {
      ok: false,
      url,
      error: err instanceof Error ? err.message : String(err),
    }
  }
}

export function getQaCacheStats(): {
  memoryEntries: number
  sheetLogEntries: number
  sheetLastFetchedAt: string | null
  spreadsheetId: string
  sheetGid: string
  legacySheetGid: string
  sheetName: string
  firestoreCollection: string
  firestoreProjectId: string
  appsScriptUrl: string
  appsScriptConfigured: boolean
} {
  const appsScriptUrl = getQaAppsScriptUrl()
  return {
    memoryEntries: memoryQaCache.size,
    sheetLogEntries: sheetLogCache.length,
    sheetLastFetchedAt: lastSheetLogFetchAt ? new Date(lastSheetLogFetchAt).toISOString() : null,
    spreadsheetId: QA_LOG_SPREADSHEET_ID,
    sheetGid: QA_LOG_SHEET_GID,
    legacySheetGid: QA_LOG_LEGACY_GID,
    sheetName: QA_LOG_SHEET_NAME,
    firestoreCollection: QA_FIRESTORE_COLLECTION,
    firestoreProjectId: firebaseConfig.projectId,
    appsScriptUrl,
    appsScriptConfigured: Boolean(appsScriptUrl),
  }
}
