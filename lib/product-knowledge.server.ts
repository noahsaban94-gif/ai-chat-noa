/**
 * lib/product-knowledge.server.ts
 *
 * שכבת איחוד ידע מאומת לנציגי הדלפק של ח. סבן חומרי בניין (1994) בע"מ.
 */

import {
  searchLogisticsDictionaryForCounter,
  findComplementaryDictionaryItems,
  type SheetLogisticsItem,
} from "./logistics-dict.server"
import { findMatchingPresentations } from "./presentation-library"
import { findTrainingVideos } from "./training-videos"
import type {
  ChatIntentType,
  CounterKnowledgeBundle,
  CounterProductCard,
  CounterSpecCard,
  CounterVideoCard,
} from "./types/counter-coaching"

function mapToProductCard(item: SheetLogisticsItem, sourceLabel: string): CounterProductCard {
  return {
    sku: item.sku,
    name: item.name,
    category: item.category,
    unit: item.unit,
    weightKg: item.weightKg || undefined,
    warehouse: item.warehouse || undefined,
    originWarehouse: item.originWarehouse || undefined,
    deposits: item.deposits || item.depositsSecondary || undefined,
    listPrice: item.listPrice ?? null,
    discountPercent: item.discountPercent ?? null,
    netPrice: item.netPrice ?? null,
    mediaCode: item.mediaCode || undefined,
    imageUrl: item.imageUrl || undefined,
    videoUrl: item.videoUrl || item.youtubeUrl || undefined,
    techUrl: item.techUrl || undefined,
    technicalInfo: item.technicalInfo || undefined,
    sourceLabel,
  }
}

export async function retrieveVerifiedCounterKnowledge(
  userMessage: string,
  recentUserTurns: string[] = [],
  intent: ChatIntentType = "counter_sales_training"
): Promise<CounterKnowledgeBundle> {
  const combinedText = [...recentUserTurns.slice(-2), userMessage].join(" ").trim()

  const matchedSheetItems = await searchLogisticsDictionaryForCounter(userMessage, recentUserTurns, 5)
  const matchedTraining = findTrainingVideos(combinedText)
  const complementaryItems = await findComplementaryDictionaryItems(matchedSheetItems, 3)
  const presentations = findMatchingPresentations(combinedText, matchedSheetItems)

  const products: CounterProductCard[] = matchedSheetItems.map((item) =>
    mapToProductCard(item, "מילון לוגיסטי (מלאי חי)")
  )

  const complementaryProducts: CounterProductCard[] = complementaryItems.map((item) =>
    mapToProductCard(item, "מוצר משלים מאומת במילון")
  )

  const specs: CounterSpecCard[] = []
  const seenSpecKeys = new Set<string>()

  for (const item of matchedSheetItems) {
    if (!item.techUrl && !item.technicalInfo) continue
    const key = `sheet-${item.sku}`
    if (seenSpecKeys.has(key)) continue
    seenSpecKeys.add(key)

    specs.push({
      id: key,
      title: `מפרט טכני — ${item.name}`,
      sku: item.sku,
      summary: item.technicalInfo || `קישור למפרט היצרן הרשמי מתוך המילון הלוגיסטי.`,
      techUrl: item.techUrl,
      sourceName: "מילון לוגיסטי · שדה מידע טכני מאומת",
    })
  }

  for (const tr of matchedTraining.slice(0, 2)) {
    const key = `training-${tr.id}`
    if (seenSpecKeys.has(key)) continue
    seenSpecKeys.add(key)

    specs.push({
      id: key,
      title: tr.name,
      sku: tr.sku,
      summary: tr.description,
      steps: tr.keyTechnicalSteps,
      safetyNotes: tr.safetyNotes,
      sourceName: "מאגר המפרטים וההדרכות המאושר (ח. סבן)",
    })
  }

  const videos: CounterVideoCard[] = []
  const seenVideoUrls = new Set<string>()

  for (const item of matchedSheetItems) {
    const url = item.videoUrl || item.youtubeUrl
    if (!url || seenVideoUrls.has(url)) continue
    seenVideoUrls.add(url)
    videos.push({
      id: `sheet-vid-${item.sku}`,
      title: `סרטון מוצר — ${item.name}`,
      sku: item.sku,
      videoUrl: url,
    })
  }

  for (const tr of matchedTraining.slice(0, 2)) {
    if (!tr.youtubeUrl || seenVideoUrls.has(tr.youtubeUrl)) continue
    seenVideoUrls.add(tr.youtubeUrl)
    videos.push({
      id: `train-vid-${tr.id}`,
      title: tr.videoTitle || tr.name,
      sku: tr.sku,
      videoUrl: tr.youtubeUrl,
      duration: tr.duration,
      keyTechnicalSteps: tr.keyTechnicalSteps,
    })
  }

  const hasVerifiedData =
    products.length > 0 ||
    specs.length > 0 ||
    videos.length > 0 ||
    presentations.length > 0

  return {
    intent,
    hasVerifiedData,
    products,
    specs,
    videos,
    presentations,
    complementaryProducts,
  }
}

export function formatCounterKnowledgeForPrompt(bundle: CounterKnowledgeBundle): string {
  if (!bundle.hasVerifiedData) {
    return `
### 📚 תוצאות שליפה ממקורות החברה המאומתים:
לא נמצאה התאמה ישירה למוצר, מפרט או סרטון במילון הלוגיסטי ובמאגר ההדרכות עבור שאילתה זו.
**חוק אמינות מחייב (חובה לביצוע):**
- אל תמציאי מוצרים, מק"טים, מחירים, זמני ייבוש, יחס ערבוב, צריכה או קישורים!
- צייני במפורש כבר בתחילת התשובה את המשפט המדויק הבא מילה במילה:
"המידע אינו מופיע במקורות המאושרים במאגר. יש לפנות ליועץ הטכני."
- לאחר מכן, אם ניתן לבדוק חלופה מהמאגר לפי צורך/תשתית, שאלי את הנציג שאלת אבחון אחת קצרה על מטרת העבודה והתשתית.
`
  }

  const lines: string[] = [
    "### 📚 מקורות חברה מאומתים שנשלפו בזמן אמת (מותר להשתמש רק בעובדות אלה):",
  ]

  if (bundle.products.length > 0) {
    lines.push("\n#### 1. מוצרים מתוך המילון הלוגיסטי (logistics-dict):")
    for (const p of bundle.products) {
      const priceStr =
        p.netPrice != null
          ? `מחירון: ${p.listPrice ?? "—"} ₪ | נטו לפני מע"מ: ${p.netPrice} ₪`
          : p.listPrice != null
          ? `מחיר מחירון: ${p.listPrice} ₪`
          : "ללא מחיר מפורש בגיליון (לא להמציא מחיר)"
      lines.push(
        `- **${p.name}** | מק"ט: \`${p.sku}\` | קטגוריה: ${p.category} | יח': ${p.unit} | ${priceStr}` +
          (p.warehouse ? ` | מחסן: ${p.warehouse}` : "") +
          (p.technicalInfo ? `\n  מידע טכני מאומת: ${p.technicalInfo}` : "") +
          (p.techUrl ? `\n  קישור מפרט/יצרן (techUrl): ${p.techUrl}` : "") +
          (p.imageUrl ? `\n  תמונה (imageUrl): ${p.imageUrl}` : "") +
          (p.videoUrl ? `\n  סרטון (videoUrl): ${p.videoUrl}` : "")
      )
    }
  }

  if (bundle.specs.length > 0) {
    lines.push("\n#### 2. מפרטים ושלבי יישום מאומתים (product-knowledge):")
    for (const s of bundle.specs) {
      lines.push(`- **${s.title}** (${s.sourceName}): ${s.summary}`)
      if (s.steps?.length) lines.push(`  שלבים מאושרים: ${s.steps.join(" | ")}`)
      if (s.safetyNotes?.length) lines.push(`  הערות בטיחות: ${s.safetyNotes.join(" | ")}`)
      if (s.techUrl) lines.push(`  קישור מאומת: ${s.techUrl}`)
    }
  }

  if (bundle.videos.length > 0) {
    lines.push("\n#### 3. סרטוני הדרכה קיימים במאגר:")
    for (const v of bundle.videos) {
      lines.push(`- **${v.title}**${v.sku ? ` (מק"ט ${v.sku})` : ""} -> קישור להצגה בשורה נפרדת: ${v.videoUrl}`)
    }
  }

  if (bundle.presentations.length > 0) {
    lines.push("\n#### 4. מצגות וחומרי הדרכה מאושרים (presentation-library):")
    for (const pr of bundle.presentations) {
      lines.push(`- **${pr.title}**: ${pr.summary}${pr.externalUrl ? ` (${pr.externalUrl})` : ""}`)
    }
  }

  if (bundle.complementaryProducts.length > 0) {
    lines.push("\n#### 5. מוצרים משלימים אפשריים מתוך המילון (הציעי רק אם יש הצדקה מקצועית):")
    for (const cp of bundle.complementaryProducts) {
      lines.push(`- **${cp.name}** (מק"ט \`${cp.sku}\` | ${cp.category})`)
    }
  }

  return lines.join("\n")
}
