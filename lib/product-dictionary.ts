import type { DictionaryProductRecord, TechnicalSpecField } from "@/lib/types/product-advisor"

export const LOGISTICS_DICTIONARY_TAB_NAME = "מילון_לוגיסט"

/**
 * מאגר עוגן מאומת (Anchor Dictionary) למק"טים מאומתים בלבד.
 * הערה קריטית: אין להוסיף שדות טכניים לא מאומתים או מומצאים.
 * מקור האמת הראשי בזמן חיבור הוא הטאב "מילון_לוגיסט" ב-Google Sheets.
 */
export const ANCHOR_DICTIONARY_PRODUCTS: Record<string, DictionaryProductRecord> = {
  "9882500": {
    sku: "9882500",
    officialName: "טיח ממ\"ד רב תכליתי 25 ק\"ג P",
    manufacturer: null,
    category: "טיח וגמר למרחבים מוגנים (ממ\"ד)",
    packagingWeight: "שק 25 ק\"ג",
    shortDescription: null,
    imageUrl: null,
    videoUrl: null,
    videoTitle: null,
    officialSpecUrl: null,
    specs: {},
    requiredSkus: [],
    complementarySkus: [],
    dictionaryOrigin: "anchor_dictionary",
  },
  "9882515": {
    sku: "9882515",
    officialName: "סיקה לסטיק 560 (SikaLastic-560)",
    manufacturer: "Sika (סיקה)",
    category: "איטום גגות ומערכות ציפוי אלסטומריות",
    packagingWeight: null,
    shortDescription: null,
    imageUrl: null,
    videoUrl: null,
    videoTitle: null,
    officialSpecUrl: null,
    specs: {},
    requiredSkus: [],
    complementarySkus: [],
    dictionaryOrigin: "anchor_dictionary",
  },
  "11501": {
    sku: "11501",
    officialName: "חול שק גדול (בלה)",
    manufacturer: null,
    category: "חומרי מחצבה וצבר",
    packagingWeight: "שק גדול (בלה)",
    dictionaryOrigin: "anchor_dictionary",
    requiredSkus: [
      {
        sku: "60002",
        whyRequired: "חיוב פקדון שק גדול (בלה) ביחס 1:1 על פי נוהל ח. סבן",
        applicationStage: "העמסה וחיוב הובלה",
        requiredConditions: "נדרש בכל הובלה רגילה (למעט פטור ייעודי בהובלת משאית פלטה 818xxx)",
        authoritativeSource: "נוהל פקדונות ח. סבן — מילון_לוגיסט",
      },
    ],
  },
  "10002": {
    sku: "10002",
    officialName: "מלט אפור 25 ק\"ג נשר",
    manufacturer: "נשר מפעלי מלט ישראליים",
    category: "מלט וצמנט",
    packagingWeight: "שק 25 ק\"ג",
    dictionaryOrigin: "anchor_dictionary",
    requiredSkus: [
      {
        sku: "60060",
        whyRequired: "משטח סבן פקדון נדרש עבור משטח שלם (40 שקים)",
        applicationStage: "שינוע והעמסת משטח",
        requiredConditions: "בכל הזמנה של משטח 40 שקים ומעלה",
        authoritativeSource: "נוהל משטחי פקדון ח. סבן — מילון_לוגיסט",
      },
    ],
  },
  "60002": {
    sku: "60002",
    officialName: "שק גדול פקדון (בלה)",
    manufacturer: null,
    category: "פקדונות ואריזות שינוע",
    packagingWeight: "יחידה",
    dictionaryOrigin: "anchor_dictionary",
  },
  "60060": {
    sku: "60060",
    officialName: "משטח סבן פקדון",
    manufacturer: null,
    category: "פקדונות ואריזות שינוע",
    packagingWeight: "משטח עץ תקני",
    dictionaryOrigin: "anchor_dictionary",
  },
  "111260": {
    sku: "111260",
    officialName: "לוחות גבס לבן 260",
    manufacturer: null,
    category: "גבס ובנייה יבשה",
    packagingWeight: "לוח 260 ס\"מ",
    dictionaryOrigin: "anchor_dictionary",
  },
}

/**
 * נרמול מק"ט לצורה קנונית מדויקת (ללא רווחים מיותרים)
 */
export function normalizeSku(sku: string | null | undefined): string {
  if (!sku) return ""
  return String(sku).trim().toUpperCase()
}

/**
 * חילוץ מק"ט מהודעת משתמש (לדוגמה: 9882500 או "מק״ט 9882500")
 * זיהוי מדויק של קוד מק"ט מספרי/אלפא-נומרי בלבד, לא לפי דמיון בשם.
 */
export function extractExactSkuFromText(
  text: string,
  liveRecords?: Record<string, DictionaryProductRecord> | DictionaryProductRecord[]
): string | null {
  if (!text || !text.trim()) return null

  const dictionary = getCombinedDictionary(liveRecords)

  // 1. חיפוש תבניות מפורשות עם המילה מק"ט / SKU
  const explicitMatch = text.match(/(?:מק["״']?ט|sku)\s*[:#-]?\s*([A-Za-z0-9_-]{4,20})/i)
  if (explicitMatch && explicitMatch[1]) {
    const candidate = normalizeSku(explicitMatch[1])
    if (dictionary[candidate]) return candidate
  }

  // 2. חיפוש מספר מק"ט מדויק (5-8 ספרות) שקיים במילון
  const numericTokens = text.match(/\b\d{5,8}\b/g) || []
  for (const token of numericTokens) {
    const candidate = normalizeSku(token)
    if (dictionary[candidate]) {
      return candidate
    }
  }

  // 3. אם המשתמש הקליד ישירות קוד מק"ט בלבד (אפילו אם עדיין אינו במילון)
  const trimmed = normalizeSku(text)
  if (/^\d{5,8}$/.test(trimmed)) {
    return trimmed
  }

  return null
}

/**
 * איחוד המילון: רשומות חיות מ-Google Sheets (טאב מילון_לוגיסט) גוברות תמיד על עוגן מקומי.
 */
export function getCombinedDictionary(
  liveRecords?: Record<string, DictionaryProductRecord> | DictionaryProductRecord[]
): Record<string, DictionaryProductRecord> {
  const merged: Record<string, DictionaryProductRecord> = { ...ANCHOR_DICTIONARY_PRODUCTS }

  if (!liveRecords) return merged

  if (Array.isArray(liveRecords)) {
    for (const rec of liveRecords) {
      const key = normalizeSku(rec.sku)
      if (key) {
        merged[key] = { ...rec, sku: key }
      }
    }
  } else {
    for (const [k, rec] of Object.entries(liveRecords)) {
      const key = normalizeSku(rec.sku || k)
      if (key) {
        merged[key] = { ...rec, sku: key }
      }
    }
  }

  return merged
}

/**
 * שליפה מחייבת לפי מק"ט מדויק בלבד (Exact SKU Lookup)
 * אסור לשלוף מוצר לפי דמיון בשם!
 */
export function lookupProductByExactSku(
  sku: string | null | undefined,
  liveRecords?: Record<string, DictionaryProductRecord> | DictionaryProductRecord[]
): DictionaryProductRecord | null {
  const cleanSku = normalizeSku(sku)
  if (!cleanSku) return null

  const dictionary = getCombinedDictionary(liveRecords)
  return dictionary[cleanSku] || null
}

/**
 * אימות קיום מק"ט במילון הלוגיסטי (עבור מוצרים נדרשים ומשלימים)
 */
export function verifySkuExistsInDictionary(
  sku: string,
  liveRecords?: Record<string, DictionaryProductRecord> | DictionaryProductRecord[]
): DictionaryProductRecord | null {
  return lookupProductByExactSku(sku, liveRecords)
}

/**
 * פענוח שורות גולמיות מתוך הטאב "מילון_לוגיסט" ב-Google Sheets
 * תומך בכותרות עמודות גמישות בעברית ובאנגלית ללא ניחוש נתונים חסרים.
 */
export function parseLogisticsSheetRows(rows: string[][]): DictionaryProductRecord[] {
  if (!Array.isArray(rows) || rows.length < 2) return []

  const headers = rows[0].map((h) => String(h || "").trim())
  const normalizeHeader = (h: string) => h.toLowerCase().replace(/["״'`_\s-]/g, "")

  const findColIndex = (candidates: string[]): number => {
    const normalizedCandidates = candidates.map(normalizeHeader)
    return headers.findIndex((h) => {
      const nh = normalizeHeader(h)
      return normalizedCandidates.some((c) => nh === c || nh.includes(c))
    })
  }

  const colSku = findColIndex(["מקט", "sku", "קודפריט", "מקטפריט", "barcode", "ברקוד"])
  const colName = findColIndex(["שםמוצר", "תיאורפריט", "תיאורמוצר", "שםרשמי", "officialname", "productname", "שם", "name"])
  const colManufacturer = findColIndex(["יצרן", "מותג", "ספק", "manufacturer", "brand"])
  const colCategory = findColIndex(["קטגוריה", "משפחה", "קבוצה", "category"])
  const colPackaging = findColIndex(["אריזה", "משקל", "יחידתמידה", "משקלאריזה", "packaging", "weight"])
  const colDesc = findColIndex(["תיאורמקצועי", "הסבר", "description", "notes"])
  const colImage = findColIndex(["תמונה", "קישורתמונה", "image", "imageurl"])
  const colVideo = findColIndex(["סרטון", "וידאו", "יוטיוב", "video", "videourl", "youtube"])
  const colSpecUrl = findColIndex(["מפרט", "קישורמפרט", "דףמוצר", "datasheet", "specurl"])

  // עמודות מפרט טכני אופציונליות אם קיימות בגיליון
  const specColumnMapping: Array<{ key: TechnicalSpecField["key"]; candidates: string[] }> = [
    { key: "usesAndPurpose", candidates: ["שימושים", "ייעוד", "uses"] },
    { key: "suitableSubstrates", candidates: ["תשתיות", "תשתיתמתאימה", "substrates"] },
    { key: "substratePreparation", candidates: ["הכנתתשתית", "הכנה", "preparation"] },
    { key: "applicationMethod", candidates: ["אופןיישום", "הוראותיישום", "application"] },
    { key: "layerThicknessAndConsumption", candidates: ["עובישכבה", "צריכה", "consumption", "thickness"] },
    { key: "workingAndDryingTimes", candidates: ["זמןעבודה", "זמןייבוש", "זמניעבודה", "dryingtime"] },
    { key: "applicationLimitations", candidates: ["מגבלות", "מגבלותיישום", "limitations"] },
    { key: "safety", candidates: ["בטיחות", "אזהרות", "safety"] },
    { key: "officialStandard", candidates: ["תקן", "מפרטרשמי", "standard"] },
  ]

  const colRequired = findColIndex(["מוצריםנדרשים", "מוצריחובה", "requiredskus", "required"])
  const colComplementary = findColIndex(["מוצריםמשלימים", "משלימים", "complementaryskus", "complementary"])

  if (colSku === -1 || colName === -1) {
    return []
  }

  const parsed: DictionaryProductRecord[] = []

  for (let i = 1; i < rows.length; i++) {
    const row = rows[i]
    if (!row || row.length === 0) continue

    const rawSku = normalizeSku(row[colSku])
    const rawName = String(row[colName] || "").trim()
    if (!rawSku || !rawName) continue

    const getCell = (idx: number): string | null => {
      if (idx < 0 || idx >= row.length) return null
      const val = String(row[idx] || "").trim()
      return val.length > 0 ? val : null
    }

    const specs: DictionaryProductRecord["specs"] = {}
    for (const mapping of specColumnMapping) {
      const idx = findColIndex(mapping.candidates)
      const val = getCell(idx)
      if (val) {
        specs[mapping.key] = {
          value: val,
          stamp: "verified_dictionary",
          source: `Google Sheets · ${LOGISTICS_DICTIONARY_TAB_NAME} (שורה ${i + 1})`,
          isRelevant: true,
        }
      }
    }

    const rawColumns: Record<string, string> = {}
    headers.forEach((h, hIdx) => {
      if (h && row[hIdx] !== undefined && String(row[hIdx]).trim() !== "") {
        rawColumns[h] = String(row[hIdx]).trim()
      }
    })

    // פענוח מק"טים קשורים (פורמט: "60002,60060" או JSON או רשימה מופרדת בפסיקים)
    const parseSkuRefs = (raw: string | null) => {
      if (!raw) return []
      return raw
        .split(/[,;|]+/)
        .map((s) => normalizeSku(s))
        .filter((s) => s.length >= 3)
    }

    const requiredSkuTokens = parseSkuRefs(getCell(colRequired))
    const complementarySkuTokens = parseSkuRefs(getCell(colComplementary))

    parsed.push({
      sku: rawSku,
      officialName: rawName,
      manufacturer: getCell(colManufacturer),
      category: getCell(colCategory),
      packagingWeight: getCell(colPackaging),
      shortDescription: getCell(colDesc),
      imageUrl: getCell(colImage),
      videoUrl: getCell(colVideo),
      officialSpecUrl: getCell(colSpecUrl),
      specs,
      requiredSkus: requiredSkuTokens.map((reqSku) => ({
        sku: reqSku,
        whyRequired: "מופיע בעמודת מוצרים נדרשים במילון הלוגיסטי",
        applicationStage: "לפי מפרט מילון_לוגיסט",
        requiredConditions: "נדרשת בדיקת מקור יצרן לתנאי יישום מלאים",
        authoritativeSource: `Google Sheets · ${LOGISTICS_DICTIONARY_TAB_NAME} (שורה ${i + 1})`,
      })),
      complementarySkus: complementarySkuTokens.map((compSku) => ({
        sku: compSku,
        reasonOneLiner: "מופיע בעמודת מוצרים משלימים במילון הלוגיסטי",
        whenToOffer: "כאשר קיים צורך תואם ביישום אצל הלקוח",
        recommendationType: "המלצה טכנית",
      })),
      dictionaryOrigin: "google_sheets_live",
      sheetRowNumber: i + 1,
      rawColumns,
    })
  }

  return parsed
}
