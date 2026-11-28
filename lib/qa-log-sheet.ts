/**
 * לוג_שאלות_ותשובות — חיבור לגיליון Google לשימוש חוזר וחיסכון במכסת Gemini
 * Spreadsheet: כמו מילון_לוגיסטי | Tab: לוג_שאלות_ותשובות
 * קריאה: CSV ציבורי | כתיבה: QA_LOG_WEBHOOK_URL / SABAN_APPS_SCRIPT_URL
 */

import { LOGISTICS_SPREADSHEET_ID } from "@/lib/sheet-logistics-dictionary"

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

function hashQuery(normalized: string): string {
  let h = 0x811c9dc5
  for (let i = 0; i < normalized.length; i++) {
    h ^= normalized.charCodeAt(i)
    h = Math.imul(h, 0x01000193)
  }
  return (h >>> 0).toString(16).padStart(8, "0")
}

function buildCacheKey(query: string): { cacheKey: string; normalizedQuery: string } {
  const normalizedQuery = normalizeQuery(query)
  return { cacheKey: hashQuery(normalizedQuery || "empty"), normalizedQuery }
}

export const QA_LOG_SPREADSHEET_ID =
  process.env.QA_LOG_SPREADSHEET_ID?.trim() || LOGISTICS_SPREADSHEET_ID

export const QA_LOG_TAB_NAMES = ["לוג_שאלות_ותשובות", "לוג שאלות ותשובות"]

export interface QaLogEntry {
  timestamp: string
  user: string
  originalQuery: string
  normalizedQuery: string
  answerSummary: string
  answerSource: string
  intent: string
  savedAiCall: boolean
  skuOrProduct: string
  cacheKey: string
  fullAnswer?: string
}

const CACHE_TTL_MS = 45_000
let cachedEntries: QaLogEntry[] | null = null
let lastFetch = 0

function parseCsv(csvText: string): string[][] {
  const rows: string[][] = []
  let currentRow: string[] = []
  let currentCell = ""
  let inQuotes = false
  const text = csvText.replace(/^\uFEFF/, "")

  for (let i = 0; i < text.length; i++) {
    const char = text[i]
    if (char === '"') {
      if (inQuotes && text[i + 1] === '"') {
        currentCell += '"'
        i++
      } else {
        inQuotes = !inQuotes
      }
    } else if (char === "," && !inQuotes) {
      currentRow.push(currentCell)
      currentCell = ""
    } else if ((char === "\n" || char === "\r") && !inQuotes) {
      if (char === "\r" && text[i + 1] === "\n") i++
      currentRow.push(currentCell)
      currentCell = ""
      if (currentRow.some((c) => c.trim())) rows.push(currentRow)
      currentRow = []
    } else {
      currentCell += char
    }
  }
  if (currentCell || currentRow.length) {
    currentRow.push(currentCell)
    if (currentRow.some((c) => c.trim())) rows.push(currentRow)
  }
  return rows
}

function rowToEntry(row: string[]): QaLogEntry | null {
  if (!row || row.length < 5) return null
  const originalQuery = (row[2] || "").trim()
  const normalizedQuery = (row[3] || "").trim() || normalizeQuery(originalQuery)
  const answerSummary = (row[4] || "").trim()
  if (!originalQuery && !normalizedQuery) return null
  if (!answerSummary || answerSummary.length < 8) return null

  return {
    timestamp: (row[0] || "").trim(),
    user: (row[1] || "").trim(),
    originalQuery,
    normalizedQuery,
    answerSummary,
    answerSource: (row[5] || "").trim(),
    intent: (row[6] || "").trim(),
    savedAiCall: /כן|true|1|yes/i.test(row[7] || ""),
    skuOrProduct: (row[8] || "").trim(),
    cacheKey: (row[9] || "").trim() || hashQuery(normalizedQuery || originalQuery),
    fullAnswer: answerSummary,
  }
}

export async function fetchQaLogEntries(forceRefresh = false): Promise<QaLogEntry[]> {
  const now = Date.now()
  if (!forceRefresh && cachedEntries && cachedEntries.length > 0 && now - lastFetch < CACHE_TTL_MS) {
    return cachedEntries
  }

  const urls: string[] = []
  for (const tab of QA_LOG_TAB_NAMES) {
    urls.push(
      `https://docs.google.com/spreadsheets/d/${QA_LOG_SPREADSHEET_ID}/gviz/tq?tqx=out:csv&sheet=${encodeURIComponent(tab)}`
    )
  }

  for (const url of urls) {
    try {
      const res = await fetch(url, {
        headers: { "User-Agent": "NoaAI-QALog/1.0" },
        next: { revalidate: 30 },
      } as RequestInit)
      if (!res.ok) continue
      const text = await res.text()
      if (!text || text.trim().startsWith("<!DOCTYPE") || text.trim().startsWith("<html")) continue
      const rows = parseCsv(text)
      if (rows.length < 2) continue

      const entries: QaLogEntry[] = []
      for (let i = 1; i < rows.length; i++) {
        const entry = rowToEntry(rows[i])
        if (entry) entries.push(entry)
      }

      if (entries.length > 0) {
        cachedEntries = entries
        lastFetch = now
        console.log(`[qa-log-sheet] loaded ${entries.length} entries from sheet`)
        return entries
      }
    } catch (err) {
      console.warn("[qa-log-sheet] fetch error:", err)
    }
  }

  return cachedEntries || []
}

export async function lookupQaLog(
  query: string
): Promise<{ hit: boolean; answer?: string; entry?: QaLogEntry; cacheKey: string }> {
  const { cacheKey, normalizedQuery } = buildCacheKey(query)
  if (!normalizedQuery || normalizedQuery.length < 3) {
    return { hit: false, cacheKey }
  }

  try {
    const entries = await fetchQaLogEntries()
    if (!entries.length) return { hit: false, cacheKey }

    let match = entries.find((e) => e.cacheKey && e.cacheKey === cacheKey)
    if (!match) {
      match = entries.find((e) => e.normalizedQuery && e.normalizedQuery === normalizedQuery)
    }
    if (!match) {
      match = entries.find((e) => normalizeQuery(e.originalQuery) === normalizedQuery)
    }
    if (!match && normalizedQuery.length >= 8) {
      match = entries.find((e) => {
        const n = e.normalizedQuery || normalizeQuery(e.originalQuery)
        if (!n || n.length < 6) return false
        return n.includes(normalizedQuery) || normalizedQuery.includes(n)
      })
    }

    if (match && (match.fullAnswer || match.answerSummary)) {
      const answer = (match.fullAnswer || match.answerSummary).trim()
      if (answer.length >= 12) {
        console.log(`[qa-log-sheet] HIT key=${cacheKey} source=${match.answerSource || "SHEET"}`)
        return { hit: true, answer, entry: match, cacheKey }
      }
    }
  } catch (err) {
    console.warn("[qa-log-sheet] lookup error:", err)
  }

  return { hit: false, cacheKey }
}

export interface AppendQaLogParams {
  query: string
  answer: string
  intent?: string
  user?: string
  source?: string
  skuOrProduct?: string
  savedAiCall?: boolean
}

export async function appendQaLog(params: AppendQaLogParams): Promise<boolean> {
  const { query, answer, intent, user, source, skuOrProduct, savedAiCall } = params
  const trimmed = (answer || "").trim()
  if (!query?.trim() || trimmed.length < 12) return false

  const { cacheKey, normalizedQuery } = buildCacheKey(query)
  const now = new Date()
  const ts = now.toLocaleString("sv-SE", { timeZone: "Asia/Jerusalem" }).replace("T", " ")

  const row = {
    timestamp: ts,
    user: user || "noa-api",
    originalQuery: query.trim(),
    normalizedQuery,
    answerSummary: trimmed.length > 4500 ? trimmed.slice(0, 4500) + "…" : trimmed,
    answerSource: source || "GEMINI",
    intent: intent || "general",
    savedAiCall: savedAiCall === false ? "לא" : "כן (נחסכה קריאה בפעם הבאה)",
    skuOrProduct: skuOrProduct || "",
    cacheKey,
  }

  lastFetch = 0

  const webhook =
    process.env.QA_LOG_WEBHOOK_URL?.trim() ||
    process.env.SABAN_APPS_SCRIPT_URL?.trim() ||
    ""

  if (!webhook || !/^https?:\/\//i.test(webhook)) {
    console.log("[qa-log-sheet] skip append (no webhook) key=", cacheKey)
    return false
  }

  try {
    const res = await fetch(webhook, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        action: "append_qa_log",
        sheet: "לוג_שאלות_ותשובות",
        spreadsheetId: QA_LOG_SPREADSHEET_ID,
        row,
        ...row,
      }),
    })
    if (!res.ok) {
      console.warn("[qa-log-sheet] append HTTP", res.status)
      return false
    }
    console.log("[qa-log-sheet] APPENDED key=", cacheKey)
    return true
  } catch (err) {
    console.warn("[qa-log-sheet] append failed:", err)
    return false
  }
}

export function clearQaLogMemoryCache(): void {
  cachedEntries = null
  lastFetch = 0
}
