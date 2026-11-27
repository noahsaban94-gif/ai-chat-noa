/**
 * lib/intent-classifier.ts
 *
 * זיהוי כוונה מדויק להפרדה בין:
 * 1. הדרכת נציגי דלפק ואימון מכירות (counter_sales_training)
 * 2. תפעול לוגיסטי, משאיות, סידור עבודה והזמנות קבלנים קיימות (logistics_ops)
 * 3. ניסוח מענה וואטסאפ ללקוח (whatsapp_customer_reply)
 * 4. שיחה כללית / פיתוח / מערכת (general_ops)
 */

import { findBestClientMatch } from "./historical-clients"
import type { ChatIntentType } from "./types/counter-coaching"

interface HistoryMsg {
  role: string
  content: string
}

const WHATSAPP_PATTERN = /\{\{1\.|\bwhatsapp\b|מענה וואטסאפ|שלח לוואטסאפ|נסח.*וואטסאפ|סימולטור וואטסאפ/i

const LOGISTICS_OPS_STRONG_PATTERN =
  /סידור עבודה|שיבוץ משא|חכמת|עלי\s*(?:איסוזו|פלטה)|מרצדס מנוף|איסוזו|תעודת משלוח|כרטיס סידור|הפק תעודה|קואורדינטות|waze|דוח סוף יום|שיקוף פניות|onesignal|פקדון\s*(?:60002|60060)|גליה|הנה"ח|חריגת משקל|עומס סרנים|מכולת?\s*פסולת|רמסע|אספקה לאתר|כתובת אספקה/i

const DEV_OR_ENGINEERING_PATTERN =
  /ארכיטקטור|קומפוננט|typescript|react|next\.js|firestore|api\/|github|שגיאת קוד|באג במערכת/i

const COUNTER_TRAINING_PATTERN =
  /לקוח\s*(?:מבקש|רוצה|מתלונן|שואל|משווה|אומר|מתנגד|מתלבט|נכנס|מחפש|לא בטוח|טוען|מתעניין)|נכנס לקוח|נציג.*דלפק|מדריכת דלפק|תרגול שיחת מכירה|התנגדות למחיר|אבחון צורך|מערכת לעבודה|השוואה בין מוצרים|הדרכה על מוצר|איטום גג|נזילות|רטיבות בקיר|צבע לקיר|הדבקת אריחים|תשתית קיימת|מה לשאול את הלקוח|מה לענות ללקוח|מה לומר ללקוח|איך להסביר|כיצד להסביר|הבדל בין|שני מוצרים|מוצר מתחרה|מוצר משלים|יקר לי|מתחרה זול|סרטון הדרכה/i

export function classifyChatIntent(
  latestUserMessage: string,
  history: HistoryMsg[] = []
): { intent: ChatIntentType; subIntent: string } {
  const msg = (latestUserMessage || "").trim()

  if (WHATSAPP_PATTERN.test(msg)) {
    return { intent: "whatsapp_customer_reply", subIntent: "whatsapp_template" }
  }

  const matchedClient = findBestClientMatch(msg)
  if (LOGISTICS_OPS_STRONG_PATTERN.test(msg) || matchedClient) {
    return {
      intent: "logistics_ops",
      subIntent: matchedClient ? "client_dispatch" : "operations",
    }
  }

  if (DEV_OR_ENGINEERING_PATTERN.test(msg)) {
    return { intent: "general_ops", subIntent: "engineering" }
  }

  if (COUNTER_TRAINING_PATTERN.test(msg)) {
    let subIntent = "product_consultation"
    if (/יקר|מחיר|זול יותר|התנגדות/i.test(msg)) subIntent = "price_objection"
    else if (/השוואה|משווה|הבדל בין|לעומת/i.test(msg)) subIntent = "product_comparison"
    else if (/נזיל|רטיבות|בעיה|תקלה|סדק|מתקלף/i.test(msg)) subIntent = "problem_diagnosis"
    else if (/מערכת|תהליך|שלבים/i.test(msg)) subIntent = "system_matching"
    else if (/סרטון|הדרכה על מוצר|הדרכה/i.test(msg)) subIntent = "product_training"
    else if (/משלים/i.test(msg)) subIntent = "complementary_upsell"

    return { intent: "counter_sales_training", subIntent }
  }

  const recentTurnsText = history
    .slice(-4)
    .map((m) => m.content)
    .join(" ")

  if (
    /מה הלקוח באמת צריך|מה הנציג צריך לומר|חשוב לברר קודם|גג בטון|תשתית|פנים או בחוץ|תרחיש דלפק|תרגול שיחת מכירה|איזה מוצר הלקוח/i.test(
      recentTurnsText
    ) &&
    !/סידור|משאית|נהג|הובלה|waze/i.test(msg)
  ) {
    return { intent: "counter_sales_training", subIntent: "diagnostic_followup" }
  }

  if (/מלט|גבס|צבע|איטום|דבק|אריח|טיח|שפכטל|בטון|רובה|פריימר|חול|בלוק|ברזל|מק["״]?ט|\d{4,6}/i.test(msg)) {
    return { intent: "counter_sales_training", subIntent: "product_inquiry" }
  }

  return { intent: "logistics_ops", subIntent: "general_logistics" }
}
