/**
 * lib/logistics-dict.server.ts
 *
 * מילון הלוגיסטיקה והמוצרים (צד שרת) עבור ח. סבן חומרי בניין (1994) בע"מ.
 * מספק שליפה ממוקדת מ-2,489 הפריטים בגיליון מילון_לוגיסטי כולל techUrl,
 * מפרטים טכניים מאומתים, התאמה לפי בעיה/שימוש/קטגוריה/מק"ט, ומוצרים משלימים.
 */

import {
  fetchSheetLogisticsDictionary,
  searchSheetLogistics,
  scoreLogisticsItem,
  type SheetLogisticsItem,
} from "./sheet-logistics-dictionary"

export type { SheetLogisticsItem }

const PROBLEM_AND_USAGE_SYNONYMS: Array<{ trigger: RegExp; expandTerms: string[] }> = [
  { trigger: /איטום\s*גג|נזיל|גשם|חורף|מרפסת|רטיבות/i, expandTerms: ["איטום", "פוליגג", "סיקה", "טופ סיל", "פריימר", "יריעות", "אלסטומרי", "צמנטי"] },
  { trigger: /אריח|פורצלן|קרמיקה|ריצוף|הדבקה/i, expandTerms: ["דבק קרמיקה", "פורצלן", "מיסטר פיקס", "109", "114", "רובה", "פילוס"] },
  { trigger: /צבע.*חוץ|קיר חיצוני|שליכט/i, expandTerms: ["צבע", "אקרילי", "סופרקריל", "שליכט", "פריימר", "בונדרול"] },
  { trigger: /צבע.*פנים|סיד|אמבט|תקרה/i, expandTerms: ["סופרקריל", "סיד", "אקווניר", "פוליסיד", "טמבור", "נירלט"] },
  { trigger: /גבס|מחיצה|חדר רטוב|מקלחת|תקרה אקוסטית/i, expandTerms: ["גבס", "גבס ירוק", "ניצב", "מסלול", "יוניפלוט", "בורג גבס", "שפכטל"] },
  { trigger: /סדק|תיקון\s*קיר|חורים|שפכטל|החלקה/i, expandTerms: ["שפכטל", "יוניפלוט", "פרופילה", "קלסימו", "טיח"] },
  { trigger: /בטון|יציקה|יסודות|ברזל/i, expandTerms: ["מלט", "בטון מוכן", "חצץ", "סומסום", "חול", "רשת", "ברזל"] },
]

/**
 * מחלץ שאילתת חיפוש מורחבת מתוך פניית נציג הדלפק (שילוב תיאור חופשי + בעיה + הקשר שיחה)
 */
export function buildExpandedCounterQuery(userMessage: string, recentUserTurns: string[] = []): string {
  const combined = [...recentUserTurns.slice(-2), userMessage].join(" ").trim()
  const extraTokens: string[] = []

  for (const rule of PROBLEM_AND_USAGE_SYNONYMS) {
    if (rule.trigger.test(combined)) {
      extraTokens.push(...rule.expandTerms)
    }
  }

  return `${combined} ${extraTokens.join(" ")}`.trim()
}

const CONVERSATIONAL_STOPWORDS = new Set([
  "לקוח", "הלקוח", "נציג", "הנציג", "נועה", "שלום", "היי", "בבקשה", "תודה",
  "נכנס", "מבקש", "מחפש", "רוצה", "שואל", "אומר", "טוען", "משווה", "מתלונן", "מתנגד", "מתלבט",
  "חומר", "מוצר", "מוצרים", "בשם", "שאין", "במאגר", "קיים", "קיימים", "שלנו", "שלהם",
  "עבודה", "לעבודה", "שימוש", "בעיה", "תקלה", "המלצה", "השוואה", "הבדל", "מתחרה", "זול", "יותר", "יקר", "מדי",
  "אפשר", "איך", "כיצד", "מה", "איזה", "אילו", "כמה", "למה", "האם", "אם", "לגבי", "עבור", "בדלפק",
  "שני", "שתי", "חדש", "חדשה", "קיים", "קיימת", "בפנים", "בחוץ", "לפני", "אחרי", "בחורף", "האחרון", "היו",
  "סרטון", "הדרכה", "מפרט", "טכני", "מצגת", "מידע", "קישור", "שלו", "שלה", "שלי", "לו", "לי",
])

function extractFocusedSearchTerms(text: string): string[] {
  return text
    .toLowerCase()
    .replace(/["״׳?!.,:;()]/g, " ")
    .split(/[\s/|\\+\-]+/)
    .map((t) => t.trim())
    .filter((t) => (t.length >= 2 || /^\d+$/.test(t)) && !CONVERSATIONAL_STOPWORDS.has(t))
}

/**
 * חיפוש מאומת במילון הלוגיסטי לפי שם מוצר, קוד מוצר, קטגוריה, שימוש, בעיה ותיאור חופשי
 */
export async function searchLogisticsDictionaryForCounter(
  userMessage: string,
  recentUserTurns: string[] = [],
  limit = 6
): Promise<SheetLogisticsItem[]> {
  const dict = await fetchSheetLogisticsDictionary()
  if (!dict.length) return []

  const expandedQuery = buildExpandedCounterQuery(userMessage, recentUserTurns)
  const focusedDirectTerms = extractFocusedSearchTerms(userMessage)
  const focusedExpandedTokens = extractFocusedSearchTerms(expandedQuery)

  if (focusedExpandedTokens.length === 0) return []

  const directFocusedQuery = focusedDirectTerms.join(" ")
  const directRes = directFocusedQuery
    ? await searchSheetLogistics(directFocusedQuery, { limit })
    : { items: [] }

  const scored = new Map<string, { item: SheetLogisticsItem; score: number }>()

  for (const item of directRes.items) {
    const baseDirect = scoreLogisticsItem(item, directFocusedQuery, focusedDirectTerms)
    if (baseDirect >= 30) {
      scored.set(item.sku, { item, score: baseDirect + 60 })
    }
  }

  for (const item of dict) {
    const baseScore = scoreLogisticsItem(item, directFocusedQuery, focusedExpandedTokens)
    if (baseScore < 30) continue

    let totalScore = baseScore
    if (item.techUrl) totalScore += 18
    if (item.technicalInfo) totalScore += 14
    if (item.videoUrl || item.youtubeUrl) totalScore += 15
    if (item.netPrice != null || item.listPrice != null) totalScore += 8

    const prev = scored.get(item.sku)
    if (!prev || totalScore > prev.score) {
      scored.set(item.sku, { item, score: totalScore })
    }
  }

  return Array.from(scored.values())
    .sort((a, b) => b.score - a.score)
    .slice(0, limit)
    .map((entry) => entry.item)
}

/**
 * מאתר מוצרים משלימים אמיתיים מתוך המילון על בסיס המוצרים הראשיים שנמצאו
 */
export async function findComplementaryDictionaryItems(
  primaryItems: SheetLogisticsItem[],
  limit = 4
): Promise<SheetLogisticsItem[]> {
  if (!primaryItems.length) return []
  const dict = await fetchSheetLogisticsDictionary()
  if (!dict.length) return []

  const primarySkus = new Set(primaryItems.map((p) => p.sku))
  const combinedText = primaryItems
    .map((p) => `${p.name} ${p.category} ${p.keywords}`)
    .join(" ")
    .toLowerCase()

  const targetTerms: string[] = []
  if (/גבס|לוח/.test(combinedText)) {
    targetTerms.push("ניצב", "מסלול", "בורג גבס", "יוניפלוט", "סרט שריון", "פיבה")
  }
  if (/דבק|קרמיקה|פורצלן|אריח/.test(combinedText)) {
    targetTerms.push("ספייסר", "קלין", "רובה", "פריימר")
  }
  if (/מלט|טיט|חול|סומסום|בטון/.test(combinedText)) {
    targetTerms.push("מלט", "דבק", "בי גי בונד", "לטקס")
  }
  if (/איטום|סיקה|פוליגג|זפת/.test(combinedText)) {
    targetTerms.push("פריימר", "רשת", "סיקה", "מסטיק")
  }
  if (/צבע|סופרקריל|סיד/.test(combinedText)) {
    targetTerms.push("בונדרול", "פריימר", "שפכטל", "נייר לטש", "דלי")
  }

  if (targetTerms.length === 0) return []

  const results: SheetLogisticsItem[] = []
  for (const term of targetTerms) {
    if (results.length >= limit) break
    const match = dict.find(
      (item) =>
        !primarySkus.has(item.sku) &&
        !results.some((r) => r.sku === item.sku) &&
        (item.name.toLowerCase().includes(term) || item.keywords.toLowerCase().includes(term))
    )
    if (match) {
      results.push(match)
    }
  }

  return results
}
