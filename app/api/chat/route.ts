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

const STATIC_LOGISTICS_CATALOG = [
  // --- אגרגטים ותפזורת בלות ---
  {
    sku: "11501",
    officialName: "חול שק גדול (בלה חול ~750 ק״ג)",
    category: "אגרגטים וחומרי מחצבה",
    defaultWarehouse: "סניף 4 החרש",
    requiresBelaDeposit: true,
    requiresPalletDeposit: false,
    aliases: ["בלה חול", "בלות חול", "חול בלה", "שק חול גדול", "רמל בלה", "חול ים"]
  },
  {
    sku: "11511",
    officialName: "סומסום שק גדול (בלה סומסום נקי ~730 ק״ג)",
    category: "אגרגטים וחומרי מחצבה",
    defaultWarehouse: "סניף 4 החרש",
    requiresBelaDeposit: true,
    requiresPalletDeposit: false,
    aliases: ["בלה סומסום", "סומסום בלה", "סמסם", "מצע לריצוף", "חצץ דק לריצוף"]
  },
  {
    sku: "11551",
    officialName: "טיט מוכן שק גדול (בלה טיט לבנייה וטיח ~700 ק״ג)",
    category: "אגרגטים וחומרי מחצבה",
    defaultWarehouse: "סניף 4 החרש",
    requiresBelaDeposit: true,
    requiresPalletDeposit: false,
    aliases: ["בלה טיט", "טיט בלה", "טיט מוכן לבנייה", "טיין בלה"]
  },
  {
    sku: "11506",
    officialName: "חצץ שק גדול (בלה חצץ מדורג שטוף ונקי ~700 ק״ג)",
    category: "אגרגטים וחומרי מחצבה",
    defaultWarehouse: "סניף 4 החרש",
    requiresBelaDeposit: true,
    requiresPalletDeposit: false,
    aliases: ["בלה חצץ", "חצץ בלה", "חצץ מדורג", "חצץ ליציקות"]
  },
  {
    sku: "11540",
    officialName: "מצע שק גדול (בלה מצע מהודק מדורג סוג א׳ לתשתיות ~700 ק״ג)",
    category: "אגרגטים וחומרי מחצבה",
    defaultWarehouse: "סניף 4 החרש",
    requiresBelaDeposit: true,
    requiresPalletDeposit: false,
    aliases: ["בלה מצע", "מצע סוג א", "מצע מהודק", "מצע מעצ"]
  },
  {
    sku: "11570",
    officialName: "חמרה שק גדול (בלה אדמת חמרה אדומה נקייה לגינון ופיתוח ~700 ק״ג)",
    category: "אגרגטים וחומרי מחצבה",
    defaultWarehouse: "סניף 4 החרש",
    requiresBelaDeposit: true,
    requiresPalletDeposit: false,
    aliases: ["בלה חמרה", "אדמת חמרה", "חמרה אדומה", "אדמה לגינה"]
  },
  {
    sku: "11521",
    officialName: "שליכט שק גדול (בלה חול שליכט מחצבה שטוף לשכבת גמר ~700 ק״ג)",
    category: "אגרגטים וחומרי מחצבה",
    defaultWarehouse: "סניף 4 החרש",
    requiresBelaDeposit: true,
    requiresPalletDeposit: false,
    aliases: ["בלה שליכט", "שליכט בלה", "חול שליכט", "חול טיח גמר"]
  },

  // --- שקים בודדים (25 ק"ג) ואגרגטים ---
  {
    sku: "10002",
    officialName: "מלט אפור 25 ק״ג נשר (CEM II 42.5 N/B-LL)",
    category: "חומרי מליטה וצמנט",
    defaultWarehouse: "סניף 4 החרש",
    requiresBelaDeposit: false,
    requiresPalletDeposit: true,
    aliases: ["מלט אפור", "מלט נשר", "שק מלט", "מלט 25 קג", "אסמנת", "צמנט אפור"]
  },
  {
    sku: "10001",
    officialName: "מלט לבן 25 ק״ג נשר (CEM II 42.5 N או CEM I 52.5 R)",
    category: "חומרי מליטה וצמנט",
    defaultWarehouse: "סניף 4 החרש",
    requiresBelaDeposit: false,
    requiresPalletDeposit: true,
    aliases: ["מלט לבן", "צמנט לבן", "נשר לבן", "מלט לבן 25"]
  },
  {
    sku: "10011",
    officialName: "בטון מוכן 25 ק״ג תרמוקיר (בטון 30 MO 011)",
    category: "חומרי מליטה וצמנט",
    defaultWarehouse: "סניף 4 החרש",
    requiresBelaDeposit: false,
    requiresPalletDeposit: true,
    aliases: ["בטון מוכן", "בטון יבש", "בטון 30", "תרמוקיר בטון", "MO 011"]
  },
  {
    sku: "11500",
    officialName: "חול שק 25 ק״ג (חול ים שטוף ומסונן לבנייה)",
    category: "אגרגטים וחומרי מחצבה",
    defaultWarehouse: "סניף 4 החרש",
    requiresBelaDeposit: false,
    requiresPalletDeposit: true,
    aliases: ["שק חול", "חול 25 קג", "חול שטוף", "שק רמל"]
  },
  {
    sku: "11510",
    officialName: "סומסום שק 25 ק״ג (מצע חצץ דק נקי ומדורג לריצוף)",
    category: "אגרגטים וחומרי מחצבה",
    defaultWarehouse: "סניף 4 החרש",
    requiresBelaDeposit: false,
    requiresPalletDeposit: true,
    aliases: ["שק סומסום", "סומסום 25 קג", "סומסום שק", "חצץ דק"]
  },
  {
    sku: "11550",
    officialName: "טיט מוכן שק 25 ק״ג (תערובת טיט יבשה לבנייה וטיח)",
    category: "אגרגטים וחומרי מחצבה",
    defaultWarehouse: "סניף 4 החרש",
    requiresBelaDeposit: false,
    requiresPalletDeposit: true,
    aliases: ["שק טיט", "טיט 25 קג", "טיט מוכן", "טיט לבנייה"]
  },
  {
    sku: "11505",
    officialName: "חצץ שק 25 ק״ג (חצץ מדורג שטוף ונקי לבטון ותשתיות)",
    category: "אגרגטים וחומרי מחצבה",
    defaultWarehouse: "סניף 4 החרש",
    requiresBelaDeposit: false,
    requiresPalletDeposit: true,
    aliases: ["שק חצץ", "חצץ 25 קג", "חצץ בטון"]
  },

  // --- דבקים, טיט ואיטום צמנטי ---
  {
    sku: "19255",
    officialName: "סיקה סרם 255 סטארפלקס (SikaCeram-255)",
    category: "דבקים ואיטום",
    defaultWarehouse: "סניף 4 החרש",
    requiresBelaDeposit: false,
    requiresPalletDeposit: true,
    aliases: ["סיקה סרם 255", "סיקה 255", "סטארפלקס", "דבק קרמיקה סיקה"]
  },
  {
    sku: "10701",
    officialName: "סיקה טופ 107 (SikaTop Seal-107)",
    category: "חומרי איטום צמנטיים",
    defaultWarehouse: "סניף 4 החרש",
    requiresBelaDeposit: false,
    requiresPalletDeposit: true,
    aliases: ["סיקה 107", "סיקה טופ 107", "ערכת סיקה 107", "איטום חדרים רטובים"]
  },
  {
    sku: "10702",
    officialName: "סיקה לטקס SBR (SikaLatex SBR)",
    category: "מוספים ודבקים לטיח",
    defaultWarehouse: "סניף 1 התלמיד",
    requiresBelaDeposit: false,
    requiresPalletDeposit: false,
    aliases: ["סיקה לטקס", "לטקס SBR", "ביג בונד", "דבק מוסף לרולקות", "לטקס 5 ליטר"]
  },
  {
    sku: "15181",
    officialName: "טיט לריצוף 181 כרמית מיסטר פיקס 25 ק״ג (ריצופית)",
    category: "דבקים וטיט לריצוף",
    defaultWarehouse: "סניף 4 החרש",
    requiresBelaDeposit: false,
    requiresPalletDeposit: true,
    aliases: ["טיט לריצוף 181", "מיסטר פיקס 181", "ריצופית", "טיט 181", "כרמית 181"]
  },
  {
    sku: "14603",
    officialName: "דבק פלסטומר AD 603 אפור 25 ק״ג מותג :תרמוקיר",
    category: "דבקים ומליטה",
    defaultWarehouse: "סניף 4 החרש",
    requiresBelaDeposit: false,
    requiresPalletDeposit: true,
    aliases: ["תרמוקיר 603", "AD 603", "פלסטומר 603", "דבק קרמיקה תרמוקיר"]
  },
  {
    sku: "14075",
    officialName: "טיח גבס MP75 שק 25 ק״ג קנאוף (Knauf MP75)",
    category: "טיח וגמר פנים",
    defaultWarehouse: "סניף 4 החרש",
    requiresBelaDeposit: false,
    requiresPalletDeposit: true,
    aliases: ["טיח גבס", "MP75", "קנאוף MP75", "טיח מכונה", "טיח פנים"]
  },
  {
    sku: "14104",
    officialName: "טיח חוץ מיישר סופר PL 102s תרמוקיר 25 ק״ג (טיח בריכות וסביבה ימית)",
    category: "טייחים ואיטום",
    defaultWarehouse: "סניף 4 החרש",
    requiresBelaDeposit: false,
    requiresPalletDeposit: true,
    aliases: ["תרמוקיר PL 102s", "PL 102s", "טיח בריכות", "טיח מיישר חוץ"]
  },
  {
    sku: "15770",
    officialName: "טיח ממ״ד 770 כרמית מיסטר פיקס 25 ק״ג (טיח צמנטי רב-תכליתי למרחבים מוגנים)",
    category: "טייחים ומרחבים מוגנים",
    defaultWarehouse: "סניף 4 החרש",
    requiresBelaDeposit: false,
    requiresPalletDeposit: true,
    aliases: ["טיח ממד", "מיסטר פיקס 770", "טיח 770", "טיח למקלטים"]
  },
  {
    sku: "14400",
    officialName: "טיח תרמי 400 תרמוקיר 23 ק״ג (75 ליטר) Termokir TH 400",
    category: "טיח ובידוד תרמי",
    defaultWarehouse: "סניף 4 החרש",
    requiresBelaDeposit: false,
    requiresPalletDeposit: true,
    aliases: ["טיח תרמי 400", "תרמוקיר TH 400", "טיח תרמי", "TH 400"]
  },

  // --- איטום גגות, שפכטלים ודבקים מיוחדים ---
  {
    sku: "20110",
    officialName: "טמבור סופרפלקס לבן (טמבור פח 18 ליטר)",
    category: "איטום גגות וציפויים",
    defaultWarehouse: "סניף 1 התלמיד",
    requiresBelaDeposit: false,
    requiresPalletDeposit: true,
    aliases: ["סופרפלקס לבן", "סופרפלקס טמבור", "איטום גגות לבן", "פח סופרפלקס"]
  },
  {
    sku: "15090",
    officialName: "רוקבונד שפכטל אמריקאי מוכן 28 ק״ג (Rockbond)",
    category: "שפכטלים וגמר פנים",
    defaultWarehouse: "סניף 1 התלמיד",
    requiresBelaDeposit: false,
    requiresPalletDeposit: true,
    aliases: ["רוקבונד", "שפכטל אמריקאי מוכן", "שפכטל דלי", "שפכטל רוקבונד 28"]
  },
  {
    sku: "15453",
    officialName: "סופר 7 שקוף 290 מ״ל Bostik Super 7",
    category: "דבקים ואיטום",
    defaultWarehouse: "סניף 1 התלמיד",
    requiresBelaDeposit: false,
    requiresPalletDeposit: false,
    aliases: ["סופר 7", "סופר 7 שקוף", "סופר שבע", "Super 7", "בוסטיק שקוף", "דבק MS"]
  },
  {
    sku: "15680",
    officialName: "סיקפלקס FC11 תרמיל 300 מ״ל SIKA (Sikaflex-11 FC Purform)",
    category: "איטום והדבקה גמישה",
    defaultWarehouse: "סניף 1 התלמיד",
    requiresBelaDeposit: false,
    requiresPalletDeposit: false,
    aliases: ["סיקפלקס", "סיקפלקס 11", "FC11", "מסטיק פוליאוריטן סיקה"]
  },
  {
    sku: "30501",
    officialName: "קצף פוליאוריטן סיקה בום (Sika Boom-157)",
    category: "קצף ואיטום מרווחים",
    defaultWarehouse: "סניף 4 החרש",
    requiresBelaDeposit: false,
    requiresPalletDeposit: false,
    aliases: ["סיקה בום", "קצף פוליאוריטן", "פוליאוריטן מוקצף", "ספריי קצף"]
  },

  // --- לוחות גבס ---
  {
    sku: "111260",
    officialName: "לוח גבס לבן 260 ע׳ 12.50 מ״מ אורבונד / טמבור",
    category: "לוחות גבס ומחיצות",
    defaultWarehouse: "סניף 1 התלמיד",
    requiresBelaDeposit: false,
    requiresPalletDeposit: false,
    aliases: ["גבס לבן 2.60", "לוח גבס לבן 260", "לוח גבס רגיל", "גבס 260"]
  },
  {
    sku: "112260",
    officialName: "לוח גבס ירוק 260 עמידות מוגברת בלחות (עובי 12.5 מ״מ)",
    category: "לוחות גבס ומחיצות",
    defaultWarehouse: "סניף 1 התלמיד",
    requiresBelaDeposit: false,
    requiresPalletDeposit: false,
    aliases: ["גבס ירוק 2.60", "לוח גבס ירוק 260", "גבס עמיד לחות", "ירוק 2.60", "גבס למקלחות", "112260"],
    youtubeUrl: "https://www.youtube.com/watch?v=6B0Ih74mpkk"
  },
  {
    sku: "111200",
    officialName: "לוח גבס לבן 200 ע׳ 12.50 מ״מ אורבונד / טמבור",
    category: "לוחות גבס ומחיצות",
    defaultWarehouse: "סניף 1 התלמיד",
    requiresBelaDeposit: false,
    requiresPalletDeposit: false,
    aliases: ["גבס לבן 2 מטר", "לוח גבס 2.00", "גבס לבן 200"]
  },
  {
    sku: "112200",
    officialName: "לוח גבס ירוק 200 ע׳ 12.50 מ״מ אורבונד / טמבור",
    category: "לוחות גבס ומחיצות",
    defaultWarehouse: "סניף 1 התלמיד",
    requiresBelaDeposit: false,
    requiresPalletDeposit: false,
    aliases: ["גבס ירוק 2 מטר", "לוח גבס ירוק 200", "ירוק 2 מטר"]
  },
  {
    sku: "113260",
    officialName: "לוח גבס ורוד 260 ע׳ 12.50 מ״מ (מעכב בעירה FR)",
    category: "לוחות גבס ומחיצות",
    defaultWarehouse: "סניף 1 התלמיד",
    requiresBelaDeposit: false,
    requiresPalletDeposit: false,
    aliases: ["גבס ורוד", "גבס אדום", "גבס חסין אש", "לוח גבס ורוד 260", "גבס מעכב בעירה"]
  },
  {
    sku: "114260",
    officialName: "לוח גבס כחול 260 ע׳ 12.50 מ״מ (עמיד מים, אש וקול)",
    category: "לוחות גבס ומחיצות",
    defaultWarehouse: "סניף 1 התלמיד",
    requiresBelaDeposit: false,
    requiresPalletDeposit: false,
    aliases: ["גבס כחול", "לוח גבס כחול", "גבס אקוסטי כחול", "לוח כחול 260"]
  },

  // --- בלוקים ---
  {
    sku: "10020",
    officialName: "בלוק בטון חלול תקני 20 ס״מ",
    category: "בלוקים ומחיצות",
    defaultWarehouse: "סניף 4 החרש",
    requiresBelaDeposit: false,
    requiresPalletDeposit: true,
    aliases: ["בלוק 20", "בלוק בטון 20", "בלוק שחור 20", "בלוקים 20"]
  },

  // --- פקדונות לוגיסטיים ---
  {
    sku: "60002",
    officialName: "פקדון שק גדול (בלה ריקה)",
    category: "פקדונות אריזה",
    defaultWarehouse: "סניף 4 החרש",
    requiresBelaDeposit: false,
    requiresPalletDeposit: false,
    aliases: ["פקדון בלה", "שק גדול פקדון", "שוואל", "שואיל", "פקדון שק"]
  },
  {
    sku: "60060",
    officialName: "משטח עץ סבן תקני פקדון",
    category: "פקדונות אריזה",
    defaultWarehouse: "סניף 4 החרש",
    requiresBelaDeposit: false,
    requiresPalletDeposit: false,
    aliases: ["משטח סבן", "פקדון משטח", "משטח עץ", "פקדון משטח 60060"]
  },

  // --- מק"טים חדשים: מודול זיכרון קשיח, מחירון סגירה וסדר ליקוט מבצעי ---
  // א. מוצרי חצר ומגרש (מחסן 4 החרש — ליקוט: אורן)
  {
    sku: "15109",
    officialName: "דבק קרמיקה 109 כרמית 25 ק״ג",
    category: "דבקים ומליטה",
    defaultWarehouse: "סניף 4 החרש",
    requiresBelaDeposit: false,
    requiresPalletDeposit: true,
    aliases: ["דבק 109", "דבק קרמיקה 109", "כרמית 109", "109 כרמית", "דבק קרמיקה 109 כרמית 25 קג"]
  },
  {
    sku: "114200",
    officialName: "לוח גבס כחול 2.00 מ׳ ע׳ 12.50 מ״מ",
    category: "לוחות גבס ומחיצות",
    defaultWarehouse: "סניף 4 החרש",
    requiresBelaDeposit: false,
    requiresPalletDeposit: false,
    aliases: ["גבס כחול 2 מטר", "לוח גבס כחול 2.00", "לוח כחול 200", "גבס כחול 200"]
  },
  {
    sku: "9570300",
    officialName: "ניצב 0.5 70/300 (מספר 8)",
    category: "פרופילים וקונסטרוקציה לגבס",
    defaultWarehouse: "סניף 4 החרש",
    requiresBelaDeposit: false,
    requiresPalletDeposit: false,
    aliases: ["ניצב 70/300", "ניצב 70", "ניצב 0.5 70", "ניצב מספר 8", "ניצב 8", "9570300"]
  },
  {
    sku: "8570300",
    officialName: "מסלול 0.5 70/300 (מספר 8)",
    category: "פרופילים וקונסטרוקציה לגבס",
    defaultWarehouse: "סניף 4 החרש",
    requiresBelaDeposit: false,
    requiresPalletDeposit: false,
    aliases: ["מסלול 70/300", "מסלול 70", "מסלול 0.5 70", "מסלול מספר 8", "מסלול 8", "8570300"]
  },
  {
    sku: "9550300",
    officialName: "ניצב 0.5 50/300",
    category: "פרופילים וקונסטרוקציה לגבס",
    defaultWarehouse: "סניף 4 החרש",
    requiresBelaDeposit: false,
    requiresPalletDeposit: false,
    aliases: ["ניצב 50/300", "ניצב 50", "ניצב 0.5 50", "9550300"]
  },
  {
    sku: "8550300",
    officialName: "מסלול 0.5 50/300",
    category: "פרופילים וקונסטרוקציה לגבס",
    defaultWarehouse: "סניף 4 החרש",
    requiresBelaDeposit: false,
    requiresPalletDeposit: false,
    aliases: ["מסלול 50/300", "מסלול 50", "מסלול 0.5 50", "8550300"]
  },
  {
    sku: "75300",
    officialName: "ניצב אומגה תקן 300",
    category: "פרופילים וקונסטרוקציה לגבס",
    defaultWarehouse: "סניף 4 החרש",
    requiresBelaDeposit: false,
    requiresPalletDeposit: false,
    aliases: ["אומגה תקן 300", "ניצב אומגה 300", "פרופיל אומגה", "אומגה 3 מטר", "75300"]
  },
  {
    sku: "9876797",
    officialName: "ניצב F47 אורך 3 מטר",
    category: "פרופילים וקונסטרוקציה לגבס",
    defaultWarehouse: "סניף 4 החרש",
    requiresBelaDeposit: false,
    requiresPalletDeposit: false,
    aliases: ["ניצב F47", "פרופיל F47", "F47 3 מטר", "ניצב F-47", "9876797"]
  },
  {
    sku: "9876798",
    officialName: "מסלול F47 אורך 3 מטר",
    category: "פרופילים וקונסטרוקציה לגבס",
    defaultWarehouse: "סניף 4 החרש",
    requiresBelaDeposit: false,
    requiresPalletDeposit: false,
    aliases: ["מסלול F47", "מסלול F-47", "מסלול F47 3 מטר", "9876798"]
  },

  // ב. מוצרי חנות, גמר ופרזול (מחסן 1 התלמיד / דלפק החרש — ליקוט: שי)
  {
    sku: "53009",
    officialName: "סופרקריל לבן 18 ליטר טמבור",
    category: "צבעים וציפויים",
    defaultWarehouse: "סניף 1 התלמיד",
    requiresBelaDeposit: false,
    requiresPalletDeposit: false,
    aliases: ["סופרקריל לבן 18", "סופרקריל טמבור", "סופרקריל 18 ליטר", "צבע סופרקריל", "טמבור לבן 18", "53009"]
  },
  {
    sku: "56201",
    officialName: "אקווניר לאמבט 5 ליטר נירלט",
    category: "צבעים וציפויים",
    defaultWarehouse: "סניף 1 התלמיד",
    requiresBelaDeposit: false,
    requiresPalletDeposit: false,
    aliases: ["אקווניר לאמבט", "אקווניר 5 ליטר", "אקווניר נירלט", "צבע לאמבטיה נירלט", "56201"]
  },
  {
    sku: "56013",
    officialName: "צבע סיד סינטטי לתקרות 18 ליטר",
    category: "צבעים וציפויים",
    defaultWarehouse: "סניף 1 התלמיד",
    requiresBelaDeposit: false,
    requiresPalletDeposit: false,
    aliases: ["סיד סינטטי", "סיד לתקרות", "סיד 18 ליטר", "צבע לתקרות סיד", "56013"]
  },
  {
    sku: "58053",
    officialName: "דלי צבע לבן 18 ליטר (ריק)",
    category: "ציוד וכלי עבודה",
    defaultWarehouse: "סניף 1 התלמיד",
    requiresBelaDeposit: false,
    requiresPalletDeposit: false,
    aliases: ["דלי צבע לבן 18", "דלי ריק 18 ליטר", "דלי לבן 18", "58053"]
  },
  {
    sku: "58044",
    officialName: "דלי עבודה שחור 10 ליטר",
    category: "ציוד וכלי עבודה",
    defaultWarehouse: "סניף 1 התלמיד",
    requiresBelaDeposit: false,
    requiresPalletDeposit: false,
    aliases: ["דלי עבודה שחור", "דלי שחור 10 ליטר", "דלי פלסטיק שחור", "דלי בנאים", "58044"]
  },
  {
    sku: "76011",
    officialName: "בידוד מינרלי 12 ק״ג 24 מ״ר",
    category: "בידוד וגבס",
    defaultWarehouse: "סניף 1 התלמיד",
    requiresBelaDeposit: false,
    requiresPalletDeposit: false,
    aliases: ["בידוד מינרלי 12 קג", "צמר זכוכית", "בידוד מינרלי 24 מר", "בידוד לגבס 12 קג", "76011"]
  },
  {
    sku: "76012",
    officialName: "בידוד צמר סלעים 24 ק״ג 12 מ״ר",
    category: "בידוד וגבס",
    defaultWarehouse: "סניף 1 התלמיד",
    requiresBelaDeposit: false,
    requiresPalletDeposit: false,
    aliases: ["צמר סלעים 24 קג", "בידוד צמר סלעים", "צמר סלעים 12 מר", "צמר סלעים לגבס", "76012"]
  },
  {
    sku: "24050",
    officialName: "גליל קרטון גלי מגן ריצוף 50 מ״ר (מק״ט 24050 / 72050)",
    category: "מיגון וכיסוי אתרים",
    defaultWarehouse: "סניף 1 התלמיד",
    requiresBelaDeposit: false,
    requiresPalletDeposit: false,
    aliases: ["קרטון גלי 50 מר", "מגן ריצוף", "גליל קרטון גלי", "קרטון להגנת ריצוף", "24050", "72050"]
  },
  {
    sku: "14290",
    officialName: "שפכטל יוניפלוט (UNIFLOTT) קנאוף 5 ק״ג",
    category: "שפכטלים וגמר גבס",
    defaultWarehouse: "סניף 1 התלמיד",
    requiresBelaDeposit: false,
    requiresPalletDeposit: false,
    aliases: ["יוניפלוט", "UNIFLOTT", "יוניפלוט 5 קג", "קנאוף יוניפלוט", "שפכטל יוניפלוט", "14290"]
  },
  {
    sku: "71793",
    officialName: "פיבה FIBAFUSE 76 מ.א. (מק״ט 71793 / 71799)",
    category: "סרטי שריון וגבס",
    defaultWarehouse: "סניף 1 התלמיד",
    requiresBelaDeposit: false,
    requiresPalletDeposit: false,
    aliases: ["פיבה פיוז", "FIBAFUSE", "סרט פיבה", "פיבהפיוז 76", "71793", "71799"]
  },
  {
    sku: "71720",
    officialName: "סרט פינה משתנה 30 מ.א. ריין",
    category: "סרטי שריון וגבס",
    defaultWarehouse: "סניף 1 התלמיד",
    requiresBelaDeposit: false,
    requiresPalletDeposit: false,
    aliases: ["סרט פינה משתנה", "פינה משתנה ריין", "פינה משתנה 30 מטר", "סרט פינה ריין", "71720"]
  },
  {
    sku: "6412010",
    officialName: "נייר לטש שחור 120 (10 מ.א.)",
    category: "ציוד וכלי עבודה",
    defaultWarehouse: "סניף 1 התלמיד",
    requiresBelaDeposit: false,
    requiresPalletDeposit: false,
    aliases: ["נייר לטש 120", "נייר זכוכית 120", "לטש שחור 120", "נייר שיוף 120", "6412010"]
  },
  {
    sku: "41993",
    officialName: "ספייסר לפילוס 3 מ״מ RLS (250 יח׳)",
    category: "פילוס וריצוף",
    defaultWarehouse: "סניף 1 התלמיד",
    requiresBelaDeposit: false,
    requiresPalletDeposit: false,
    aliases: ["ספייסר פילוס 3 ממ", "ספייסרים RLS", "קליפסים לפילוס 3 ממ", "ספייסר 3 ממ 250 יח", "41993"]
  },
  {
    sku: "41997",
    officialName: "קלין לספייסר פילוס (250 יח׳)",
    category: "פילוס וריצוף",
    defaultWarehouse: "סניף 1 התלמיד",
    requiresBelaDeposit: false,
    requiresPalletDeposit: false,
    aliases: ["קלין לספייסר", "קלינים לפילוס", "טריזים לפילוס", "קלין 250 יח", "41997"]
  },
  {
    sku: "76206",
    officialName: "בורג גבס 25 מ״מ 1000 יח׳ VERO",
    category: "ברגים ופרזול",
    defaultWarehouse: "סניף 1 התלמיד",
    requiresBelaDeposit: false,
    requiresPalletDeposit: false,
    aliases: ["בורג גבס 25", "בורג 25 גבס", "ברגי גבס 25 ממ", "בורג ורו 25", "76206"]
  },
  {
    sku: "76216",
    officialName: "בורג גבס 35 מ״מ 1000 יח׳ VERO",
    category: "ברגים ופרזול",
    defaultWarehouse: "סניף 1 התלמיד",
    requiresBelaDeposit: false,
    requiresPalletDeposit: false,
    aliases: ["בורג גבס 35", "בורג 35 גבס", "ברגי גבס 35 ממ", "בורג ורו 35", "76216"]
  },
  {
    sku: "76133",
    officialName: "בורג פחפח 13 מ״מ 1000 יח׳ VERO",
    category: "ברגים ופרזול",
    defaultWarehouse: "סניף 1 התלמיד",
    requiresBelaDeposit: false,
    requiresPalletDeposit: false,
    aliases: ["בורג פחפח 13", "פחפח 13 ממ", "ברגי פחפח", "בורג לפחפח 1000", "76133"]
  },
  {
    sku: "76193",
    officialName: "בורג עדש לדיבל 7 (500 יח׳)",
    category: "ברגים ופרזול",
    defaultWarehouse: "סניף 1 התלמיד",
    requiresBelaDeposit: false,
    requiresPalletDeposit: false,
    aliases: ["בורג עדש", "בורג לדיבל 7", "בורג ראש עדש", "עדש לדיבל 7", "76193"]
  },
  {
    sku: "720497",
    officialName: "דיבל 7 אדום (100 יח׳)",
    category: "ברגים ופרזול",
    defaultWarehouse: "סניף 1 התלמיד",
    requiresBelaDeposit: false,
    requiresPalletDeposit: false,
    aliases: ["דיבל 7 אדום", "דיבל 7", "דיבלים 7 אדום", "דיבל אדום 100", "720497"]
  },
  {
    sku: "76260",
    officialName: "ערכת דבש שלישייה 100 יח׳",
    category: "ברגים ופרזול",
    defaultWarehouse: "סניף 1 התלמיד",
    requiresBelaDeposit: false,
    requiresPalletDeposit: false,
    aliases: ["ערכת דבש", "ערכת דבש שלישיה", "דיבל דבש", "שלישיית דבש", "76260"]
  }
];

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
