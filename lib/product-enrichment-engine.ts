import {
  getCombinedDictionary,
  lookupProductByExactSku,
  normalizeSku,
  verifySkuExistsInDictionary,
  LOGISTICS_DICTIONARY_TAB_NAME,
} from "@/lib/product-dictionary"
import { TRAINING_PRODUCTS, extractYouTubeVideoId } from "@/lib/training-videos"
import type {
  CoachingQuestion,
  ComplementaryProductItem,
  DictionaryProductRecord,
  IdentityLockReport,
  KnowledgeScoreBreakdown,
  KnowledgeStatus,
  ProductAdvisorCardData,
  ReliabilityStamp,
  RequiredProductItem,
  TechnicalSpecField,
  VerifiedImageMedia,
  VerifiedSpecLink,
  VerifiedVideoMedia,
} from "@/lib/types/product-advisor"

const CANONICAL_SPEC_DEFINITIONS: Array<{ key: TechnicalSpecField["key"]; label: string }> = [
  { key: "usesAndPurpose", label: "שימושים וייעוד" },
  { key: "suitableSubstrates", label: "סוגי תשתית מתאימים" },
  { key: "substratePreparation", label: "הכנת התשתית" },
  { key: "applicationMethod", label: "אופן יישום" },
  { key: "layerThicknessAndConsumption", label: "עובי שכבה וצריכה" },
  { key: "workingAndDryingTimes", label: "זמני עבודה וייבוש" },
  { key: "applicationLimitations", label: "מגבלות יישום" },
  { key: "safety", label: "בטיחות" },
  { key: "officialStandard", label: "תקן או מפרט רשמי" },
]

function isValidUrl(url: string | null | undefined): boolean {
  if (!url) return false
  const trimmed = url.trim()
  if (trimmed.startsWith("/")) return true
  try {
    const parsed = new URL(trimmed)
    return parsed.protocol === "https:" || parsed.protocol === "http:"
  } catch {
    return false
  }
}

/**
 * מילות זיהוי ממוצרים אחרים למניעת זליגה צולבת (Cross-Product Contamination Firewall)
 */
function buildForbiddenCrossTokens(
  selectedSku: string,
  liveRecords?: Record<string, DictionaryProductRecord> | DictionaryProductRecord[]
): Array<{ sku: string; token: string; label: string }> {
  const dict = getCombinedDictionary(liveRecords)
  const forbidden: Array<{ sku: string; token: string; label: string }> = []
  const cleanSelected = normalizeSku(selectedSku)

  for (const [sku, rec] of Object.entries(dict)) {
    const cleanOther = normalizeSku(sku)
    if (cleanOther === cleanSelected) continue

    forbidden.push({ sku: cleanOther, token: cleanOther.toLowerCase(), label: `מק"ט ${cleanOther}` })

    const lowerName = rec.officialName.toLowerCase()
    if (lowerName.includes("סיקה לסטיק") || cleanOther === "9882515") {
      forbidden.push({ sku: cleanOther, token: "סיקה לסטיק", label: "סיקה לסטיק 560" })
      forbidden.push({ sku: cleanOther, token: "sikalastic", label: "SikaLastic-560" })
      forbidden.push({ sku: cleanOther, token: "560", label: "דגם 560 (9882515)" })
    }
  }

  // חסימה ייעודית של סרטוני טיח תרמי או איטום זר עבור מוצרי טיח ממ"ד
  if (cleanSelected === "9882500") {
    forbidden.push({ sku: "PLASTER-THERM-FIX", token: "טיח תרמי", label: "טיח תרמי כללי" })
    forbidden.push({ sku: "SIKA-107-SET", token: "sikatop", label: "SikaTop Seal-107" })
    forbidden.push({ sku: "SIKA-11FC-GREY", token: "sikaflex", label: "Sikaflex-11 FC+" })
  }

  return forbidden
}

function detectCrossContamination(
  textToCheck: string | null | undefined,
  forbiddenTokens: Array<{ sku: string; token: string; label: string }>
): string | null {
  if (!textToCheck) return null
  const lower = textToCheck.toLowerCase()
  for (const item of forbiddenTokens) {
    if (lower.includes(item.token)) {
      return `נחסמה זליגת מידע ממוצר אחר (${item.label})`
    }
  }
  return null
}

/**
 * בדיקת 5 תנאי ההתאמה למדיה (תמונה / סרטון)
 */
function verifyImageMedia(
  record: DictionaryProductRecord,
  forbiddenTokens: Array<{ sku: string; token: string; label: string }>
): { media: VerifiedImageMedia; blockedReason: string | null } {
  const url = record.imageUrl?.trim() || null

  if (!url) {
    return {
      media: {
        url: null,
        verified: false,
        stamp: "missing_info",
        alt: record.officialName,
        checks: {
          nameAndSkuMatch: false,
          manufacturerMatch: false,
          productTypeMatch: false,
          linkValid: false,
          mediaSource: "לא נמצאה תמונת מוצר מאומתת במילון",
        },
      },
      blockedReason: null,
    }
  }

  const leak = detectCrossContamination(url, forbiddenTokens)
  const linkValid = isValidUrl(url)

  if (leak || !linkValid) {
    return {
      media: {
        url: null,
        verified: false,
        stamp: leak ? "source_conflict" : "missing_info",
        alt: record.officialName,
        checks: {
          nameAndSkuMatch: !leak,
          manufacturerMatch: Boolean(record.manufacturer) && !leak,
          productTypeMatch: !leak,
          linkValid,
          mediaSource: leak ? `נחסמה תמונה לא תואמת: ${leak}` : "קישור תמונה אינו תקין",
        },
      },
      blockedReason: leak || "קישור תמונה לא תקין",
    }
  }

  // אימות התאמה מול מק"ט/יצרן
  const hasMfg = Boolean(record.manufacturer)
  return {
    media: {
      url,
      verified: true,
      stamp: record.dictionaryOrigin === "google_sheets_live" ? "verified_dictionary" : "verified_manufacturer",
      alt: `${record.officialName} (מק"ט ${record.sku})`,
      checks: {
        nameAndSkuMatch: true,
        manufacturerMatch: hasMfg,
        productTypeMatch: true,
        linkValid: true,
        mediaSource:
          record.dictionaryOrigin === "google_sheets_live"
            ? `Google Sheets · ${LOGISTICS_DICTIONARY_TAB_NAME}`
            : "מקור יצרן מאומת",
      },
    },
    blockedReason: null,
  }
}

function verifyVideoMedia(
  record: DictionaryProductRecord,
  forbiddenTokens: Array<{ sku: string; token: string; label: string }>
): { media: VerifiedVideoMedia; blockedReason: string | null } {
  const rawVideoUrl = record.videoUrl?.trim() || null
  const rawVideoTitle = record.videoTitle?.trim() || null

  // בדיקה שהסרטון מוגדר ישירות על רשומת המוצר (לעולם לא ניחוש לפי מילות מפתח כמו "טיח")
  if (!rawVideoUrl) {
    // אימות אם קיים סרטון במאגר ההדרכה אך ורק בהתאמת מק"ט מדויקת
    const exactTrainingMatch = TRAINING_PRODUCTS.find(
      (tp) => normalizeSku(tp.sku) === normalizeSku(record.sku)
    )

    if (!exactTrainingMatch) {
      return {
        media: {
          url: null,
          videoId: null,
          title: null,
          verified: false,
          isSystemVideo: false,
          stamp: "missing_info",
          statusMessage: "טרם נמצא סרטון מוצר מאומת",
          systemVideoLabel: null,
          checks: {
            nameAndSkuMatch: false,
            manufacturerMatch: false,
            productTypeMatch: false,
            linkValid: false,
            mediaSource:
              record.sku === "9882500"
                ? "אין סרטון יצרן מאומת למק\"ט 9882500 (סרטון טיח תרמי כללי נפסל)"
                : "לא קיים סרטון מוצר מאומת במילון",
          },
        },
        blockedReason: null,
      }
    }
  }

  const targetUrl = rawVideoUrl || ""
  const leakUrl = detectCrossContamination(targetUrl, forbiddenTokens)
  const leakTitle = detectCrossContamination(rawVideoTitle, forbiddenTokens)
  const leak = leakUrl || leakTitle
  const videoId = extractYouTubeVideoId(targetUrl)
  const linkValid = isValidUrl(targetUrl) && Boolean(videoId)

  if (leak || !linkValid) {
    return {
      media: {
        url: null,
        videoId: null,
        title: null,
        verified: false,
        isSystemVideo: false,
        stamp: leak ? "source_conflict" : "missing_info",
        statusMessage: leak ? "נדרשת בדיקת התאמה — סרטון נחסם עקב אי התאמה למוצר" : "טרם נמצא סרטון מוצר מאומת",
        checks: {
          nameAndSkuMatch: !leak,
          manufacturerMatch: Boolean(record.manufacturer) && !leak,
          productTypeMatch: !leak,
          linkValid,
          mediaSource: leak || "קישור וידאו אינו תקין או שאינו תואם למק\"ט",
        },
      },
      blockedReason: leak || "קישור וידאו אינו תקין",
    }
  }

  const isSystem = Boolean(record.isSystemVideo)
  return {
    media: {
      url: targetUrl,
      videoId,
      title: rawVideoTitle || `${record.officialName} (מק"ט ${record.sku})`,
      verified: true,
      isSystemVideo: isSystem,
      stamp: isSystem ? "external_pending" : "verified_manufacturer",
      statusMessage: isSystem ? "סרטון מערכת רלוונטי (מסומן כסרטון מערכת)" : "סרטון מוצר מאומת",
      systemVideoLabel: isSystem ? "סרטון מערכת כללי (אינו סרטון יצרן ספציפי למק\"ט)" : null,
      checks: {
        nameAndSkuMatch: true,
        manufacturerMatch: Boolean(record.manufacturer),
        productTypeMatch: true,
        linkValid: true,
        mediaSource:
          record.dictionaryOrigin === "google_sheets_live"
            ? `Google Sheets · ${LOGISTICS_DICTIONARY_TAB_NAME}`
            : "מקור יצרן מאומת",
      },
    },
    blockedReason: null,
  }
}

function verifyOfficialSpecLink(
  record: DictionaryProductRecord,
  forbiddenTokens: Array<{ sku: string; token: string; label: string }>
): VerifiedSpecLink {
  const url = record.officialSpecUrl?.trim() || null
  if (!url) {
    return {
      url: null,
      verified: false,
      stamp: "missing_info",
      sourceLabel: "לא אומת קישור למפרט רשמי של היצרן",
    }
  }

  const leak = detectCrossContamination(url, forbiddenTokens)
  if (leak || !isValidUrl(url)) {
    return {
      url: null,
      verified: false,
      stamp: leak ? "source_conflict" : "missing_info",
      sourceLabel: leak || "קישור מפרט אינו תקין",
    }
  }

  return {
    url,
    verified: true,
    stamp: "verified_manufacturer",
    sourceLabel: record.manufacturer ? `מפרט רשמי — ${record.manufacturer}` : "קישור מפרט מהמילון",
  }
}

/**
 * יצירת שאלות הדרכה ממוקדות לפי הקשר המק"ט הנבחר בלבד
 */
export function buildContextualCoachingQuestions(sku: string, officialName: string): CoachingQuestion[] {
  const cleanSku = normalizeSku(sku)

  // התאמה מדויקת לשאלות דלפק לפי תחום המוצר הנעול
  const isMamadPlaster = cleanSku === "9882500" || officialName.includes("טיח ממ\"ד") || officialName.includes("טיח ממ״ד")
  const isRoofWaterproofing = cleanSku === "9882515" || officialName.includes("סיקה לסטיק")

  if (isMamadPlaster) {
    return [
      // הבנת צורכי הלקוח
      {
        id: `${cleanSku}-needs-1`,
        sku: cleanSku,
        category: "customer_needs",
        categoryLabel: "הבנת צורכי הלקוח",
        question: "לאיזה אזור בממ\"ד מיועד הטיח?",
      },
      {
        id: `${cleanSku}-needs-2`,
        sku: cleanSku,
        category: "customer_needs",
        categoryLabel: "הבנת צורכי הלקוח",
        question: "האם מדובר בתשתית חדשה או בתיקון קיים?",
      },
      {
        id: `${cleanSku}-needs-3`,
        sku: cleanSku,
        category: "customer_needs",
        categoryLabel: "הבנת צורכי הלקוח",
        question: "מה מצב התשתית לפני היישום?",
      },
      // הכוונה טכנית
      {
        id: `${cleanSku}-tech-1`,
        sku: cleanSku,
        category: "technical_guidance",
        categoryLabel: "הכוונה טכנית",
        question: "כיצד מכינים את התשתית לפני היישום?",
      },
      {
        id: `${cleanSku}-tech-2`,
        sku: cleanSku,
        category: "technical_guidance",
        categoryLabel: "הכוונה טכנית",
        question: "מהן מגבלות היישום שחשוב להכיר?",
      },
      {
        id: `${cleanSku}-tech-3`,
        sku: cleanSku,
        category: "technical_guidance",
        categoryLabel: "הכוונה טכנית",
        question: "אילו שלבי עבודה אסור לדלג עליהם?",
      },
      // הדרכת מכירה
      {
        id: `${cleanSku}-sales-1`,
        sku: cleanSku,
        category: "sales_coaching",
        categoryLabel: "הדרכת מכירה",
        question: "איך להסביר ללקוח את היתרון של המוצר?",
      },
      {
        id: `${cleanSku}-sales-2`,
        sku: cleanSku,
        category: "sales_coaching",
        categoryLabel: "הדרכת מכירה",
        question: "איזה מוצר נדרש להתקנה, אם בכלל?",
      },
      {
        id: `${cleanSku}-sales-3`,
        sku: cleanSku,
        category: "sales_coaching",
        categoryLabel: "הדרכת מכירה",
        question: "איזה מוצר משלים מוצדק להציע במקרה הזה?",
      },
      // התנגדויות לקוח
      {
        id: `${cleanSku}-obj-1`,
        sku: cleanSku,
        category: "objection_handling",
        categoryLabel: "התנגדויות לקוח",
        question: "מה לענות ללקוח שאומר שזה יקר?",
      },
      {
        id: `${cleanSku}-obj-2`,
        sku: cleanSku,
        category: "objection_handling",
        categoryLabel: "התנגדויות לקוח",
        question: "מה לשאול לקוח שאינו בטוח שזה המוצר המתאים?",
      },
      {
        id: `${cleanSku}-obj-3`,
        sku: cleanSku,
        category: "objection_handling",
        categoryLabel: "התנגדויות לקוח",
        question: "כיצד להסביר הבדל בין שני מוצרים דומים?",
      },
    ]
  }

  if (isRoofWaterproofing) {
    return [
      {
        id: `${cleanSku}-needs-1`,
        sku: cleanSku,
        category: "customer_needs",
        categoryLabel: "הבנת צורכי הלקוח",
        question: `לאיזו תשתית גג מיועד ${officialName}?`,
      },
      {
        id: `${cleanSku}-needs-2`,
        sku: cleanSku,
        category: "customer_needs",
        categoryLabel: "הבנת צורכי הלקוח",
        question: "האם מדובר באיטום חדש או חידוש על איטום קיים?",
      },
      {
        id: `${cleanSku}-tech-1`,
        sku: cleanSku,
        category: "technical_guidance",
        categoryLabel: "הכוונה טכנית",
        question: `אילו הכנות תשתית נדרשות עבור ${officialName}?`,
      },
      {
        id: `${cleanSku}-tech-2`,
        sku: cleanSku,
        category: "technical_guidance",
        categoryLabel: "הכוונה טכנית",
        question: "מהן מגבלות הלחות והיישום של המוצר?",
      },
      {
        id: `${cleanSku}-sales-1`,
        sku: cleanSku,
        category: "sales_coaching",
        categoryLabel: "הדרכת מכירה",
        question: "האם קיימים מוצרים נדרשים מאומתים למערכת?",
      },
      {
        id: `${cleanSku}-obj-1`,
        sku: cleanSku,
        category: "objection_handling",
        categoryLabel: "התנגדויות לקוח",
        question: "מה לשאול לקוח שמתלבט לגבי התאמת האיטום לגג?",
      },
    ]
  }

  return [
    {
      id: `${cleanSku}-needs-1`,
      sku: cleanSku,
      category: "customer_needs",
      categoryLabel: "הבנת צורכי הלקוח",
      question: `לאיזה יישום בשטח הלקוח מבקש את ${officialName}?`,
    },
    {
      id: `${cleanSku}-needs-2`,
      sku: cleanSku,
      category: "customer_needs",
      categoryLabel: "הבנת צורכי הלקוח",
      question: `מה מצב התשתית לפני השימוש במק"ט ${cleanSku}?`,
    },
    {
      id: `${cleanSku}-tech-1`,
      sku: cleanSku,
      category: "technical_guidance",
      categoryLabel: "הכוונה טכנית",
      question: `מה מאומת ומה חסר במפרט הטכני של מק"ט ${cleanSku}?`,
    },
    {
      id: `${cleanSku}-sales-1`,
      sku: cleanSku,
      category: "sales_coaching",
      categoryLabel: "הדרכת מכירה",
      question: `איזה מוצר נדרש או משלים מאומת עבור מק"ט ${cleanSku}?`,
    },
    {
      id: `${cleanSku}-obj-1`,
      sku: cleanSku,
      category: "objection_handling",
      categoryLabel: "התנגדויות לקוח",
      question: `מה לשאול לקוח שאינו בטוח שמק"ט ${cleanSku} מתאים לצורך שלו?`,
    },
  ]
}

/**
 * מנוע ההעשרה ונעילת זהות המוצר:
 * מבצע אימות קשיח: selectedSku -> רשומת מילון -> מפרט יצרן -> מדיה -> מוצרים קשורים
 */
export function buildLockedProductAdvisorCard(params: {
  selectedSku: string
  liveRecords?: Record<string, DictionaryProductRecord> | DictionaryProductRecord[]
  /** אופציונלי לבדיקות זליגה / התאמה */
  candidateExternalOverride?: Partial<DictionaryProductRecord>
}): ProductAdvisorCardData {
  const cleanSku = normalizeSku(params.selectedSku)
  const record = lookupProductByExactSku(cleanSku, params.liveRecords)
  const verifiedAt = new Date().toISOString()

  if (!record) {
    const missingFields = CANONICAL_SPEC_DEFINITIONS.map((d) => ({
      label: d.label,
      reason: `מק"ט ${cleanSku} לא אותר בטאב ${LOGISTICS_DICTIONARY_TAB_NAME}`,
    }))

    return {
      role: "BASE",
      sku: cleanSku,
      officialName: `מק"ט ${cleanSku} — לא אותר במילון הלוגיסטי`,
      manufacturer: null,
      manufacturerStamp: "missing_info",
      category: null,
      categoryStamp: "missing_info",
      packagingWeight: null,
      packagingStamp: "missing_info",
      dictionaryOrigin: "anchor_dictionary",
      knowledgeStatus: "חסר מקור",
      knowledgeScore: {
        scorePercent: 0,
        verifiedCount: 0,
        relevantTotal: 16,
        notApplicableCount: 0,
        missingFields,
      },
      identityLock: {
        selectedSku: cleanSku,
        matchedRecordSku: null,
        matchedOfficialName: null,
        isLockedAndValid: false,
        mismatchDetected: false,
        mismatchReason: `מק"ט ${cleanSku} אינו קיים בטאב ${LOGISTICS_DICTIONARY_TAB_NAME}. אין להמציא מוצר או נתונים.`,
        contaminationBlocked: [],
        verifiedAt,
      },
      shortExplanation: `מק"ט ${cleanSku} לא נמצא במקור האמת (${LOGISTICS_DICTIONARY_TAB_NAME}). יש לחבר או לעדכן את הגיליון כדי לטעון נתונים מאומתים.`,
      shortExplanationStamp: "missing_info",
      technicalSpecs: CANONICAL_SPEC_DEFINITIONS.map((def) => ({
        key: def.key,
        label: def.label,
        value: null,
        stamp: "missing_info",
        source: "לא אומת במקור היצרן",
        isRelevant: true,
      })),
      media: {
        image: {
          url: null,
          verified: false,
          stamp: "missing_info",
          alt: `מק"ט ${cleanSku}`,
          checks: {
            nameAndSkuMatch: false,
            manufacturerMatch: false,
            productTypeMatch: false,
            linkValid: false,
            mediaSource: "לא אותר מוצר במילון",
          },
        },
        video: {
          url: null,
          videoId: null,
          title: null,
          verified: false,
          isSystemVideo: false,
          stamp: "missing_info",
          statusMessage: "טרם נמצא סרטון מוצר מאומת",
          checks: {
            nameAndSkuMatch: false,
            manufacturerMatch: false,
            productTypeMatch: false,
            linkValid: false,
            mediaSource: "לא אותר מוצר במילון",
          },
        },
        officialSpec: {
          url: null,
          verified: false,
          stamp: "missing_info",
          sourceLabel: "לא אומת קישור למפרט רשמי של היצרן",
        },
      },
      requiredProducts: [],
      complementaryProducts: [],
      coachingQuestions: buildContextualCoachingQuestions(cleanSku, `מק"ט ${cleanSku}`),
      auditNotes: [`מק"ט ${cleanSku} לא נמצא ב-${LOGISTICS_DICTIONARY_TAB_NAME}`],
    }
  }

  // איחוד מבוקר עם override אם הועבר (למשל משכבת העשרה חיצונית) תוך אכיפת חומת אש
  const mergedRecord: DictionaryProductRecord = params.candidateExternalOverride
    ? {
        ...record,
        ...params.candidateExternalOverride,
        sku: params.candidateExternalOverride.sku || record.sku,
      }
    : record

  const forbiddenTokens = buildForbiddenCrossTokens(cleanSku, params.liveRecords)
  const contaminationBlocked: string[] = []
  let mismatchDetected = false
  let mismatchReason: string | null = null

  // בדיקת התאמת מק"ט קשיחה
  if (normalizeSku(mergedRecord.sku) !== cleanSku) {
    mismatchDetected = true
    mismatchReason = `חוסר התאמה: המזהה הנעול הוא ${cleanSku} אך המקור החזיר מק"ט ${mergedRecord.sku}`
    contaminationBlocked.push(mismatchReason)
  }

  // בדיקת זליגה בשם המוצר
  const nameLeak = detectCrossContamination(mergedRecord.officialName, forbiddenTokens)
  if (nameLeak) {
    mismatchDetected = true
    mismatchReason = `נדרשת בדיקת התאמה: ${nameLeak}`
    contaminationBlocked.push(nameLeak)
  }

  // בדיקת זליגה בתיאור קצר
  let safeShortDesc = mergedRecord.shortDescription?.trim() || null
  const descLeak = detectCrossContamination(safeShortDesc, forbiddenTokens)
  if (descLeak) {
    mismatchDetected = true
    contaminationBlocked.push(`תיאור נחסם: ${descLeak}`)
    safeShortDesc = null
  }

  // בניית 9 שדות המפרט הטכני עם בדיקת זליגה וחתימת אמינות
  const technicalSpecs: TechnicalSpecField[] = CANONICAL_SPEC_DEFINITIONS.map((def) => {
    const rawSpec = mergedRecord.specs?.[def.key]
    if (!rawSpec) {
      return {
        key: def.key,
        label: def.label,
        value: null,
        stamp: "missing_info",
        source: "חסר מקור יצרן מאומת",
        isRelevant: true,
      }
    }

    if (rawSpec.isRelevant === false || rawSpec.stamp === "not_applicable") {
      return {
        key: def.key,
        label: def.label,
        value: "N/A",
        stamp: "not_applicable",
        source: rawSpec.source || "לא רלוונטי לסוג מוצר זה",
        isRelevant: false,
      }
    }

    const specLeak = detectCrossContamination(rawSpec.value, forbiddenTokens)
    if (specLeak) {
      mismatchDetected = true
      contaminationBlocked.push(`שדה "${def.label}" נחסם: ${specLeak}`)
      return {
        key: def.key,
        label: def.label,
        value: null,
        stamp: "source_conflict",
        source: `נדרשת בדיקת התאמה (${specLeak})`,
        isRelevant: true,
      }
    }

    const cleanVal = rawSpec.value?.trim()
    if (!cleanVal) {
      return {
        key: def.key,
        label: def.label,
        value: null,
        stamp: "missing_info",
        source: "חסר מקור יצרן מאומת",
        isRelevant: true,
      }
    }

    return {
      key: def.key,
      label: def.label,
      value: cleanVal,
      stamp: rawSpec.stamp || "verified_manufacturer",
      source: rawSpec.source || "מקור יצרן מאומת",
      isRelevant: true,
    }
  })

  // אימות מדיה תחת חומת אש
  const imgCheck = verifyImageMedia(mergedRecord, forbiddenTokens)
  if (imgCheck.blockedReason) {
    mismatchDetected = true
    contaminationBlocked.push(imgCheck.blockedReason)
  }

  const vidCheck = verifyVideoMedia(mergedRecord, forbiddenTokens)
  if (vidCheck.blockedReason) {
    mismatchDetected = true
    contaminationBlocked.push(vidCheck.blockedReason)
  }

  const specLink = verifyOfficialSpecLink(mergedRecord, forbiddenTokens)

  // אימות מוצרים נדרשים (REQUIRED) - קיימים במילון + מקור מחייב + ללא זליגה
  const requiredProducts: RequiredProductItem[] = []
  for (const reqRef of mergedRecord.requiredSkus || []) {
    const cleanReqSku = normalizeSku(reqRef.sku)
    if (!cleanReqSku || cleanReqSku === cleanSku) continue

    const dictProduct = verifySkuExistsInDictionary(cleanReqSku, params.liveRecords)
    if (!dictProduct) {
      contaminationBlocked.push(`מוצר נדרש ${cleanReqSku} נחסם — אינו קיים במילון_לוגיסט`)
      continue
    }

    const sourceText = reqRef.authoritativeSource?.trim()
    if (!sourceText) {
      contaminationBlocked.push(`מוצר ${cleanReqSku} נחסם מסימון כחובה — חסר מקור מחייב`)
      continue
    }

    const reqLeak = detectCrossContamination(`${dictProduct.officialName} ${reqRef.whyRequired}`, forbiddenTokens)
    if (reqLeak) {
      mismatchDetected = true
      contaminationBlocked.push(`מוצר נדרש ${cleanReqSku} נחסם: ${reqLeak}`)
      continue
    }

    requiredProducts.push({
      sku: dictProduct.sku,
      name: dictProduct.officialName,
      role: "REQUIRED",
      whyRequired: reqRef.whyRequired,
      applicationStage: reqRef.applicationStage,
      requiredConditions: reqRef.requiredConditions,
      authoritativeSource: sourceText,
      dictionaryVerified: true,
      stamp: sourceText.includes("יצרן") || sourceText.includes("תקן") ? "verified_manufacturer" : "verified_dictionary",
    })
  }

  // אימות מוצרים משלימים (COMPLEMENTARY) - קיימים במילון + הצדקה מקצועית + נפרד מ-REQUIRED
  const requiredSkuSet = new Set(requiredProducts.map((r) => r.sku))
  const complementaryProducts: ComplementaryProductItem[] = []
  for (const compRef of mergedRecord.complementarySkus || []) {
    const cleanCompSku = normalizeSku(compRef.sku)
    if (!cleanCompSku || cleanCompSku === cleanSku || requiredSkuSet.has(cleanCompSku)) continue

    const dictProduct = verifySkuExistsInDictionary(cleanCompSku, params.liveRecords)
    if (!dictProduct) {
      contaminationBlocked.push(`מוצר משלים ${cleanCompSku} נחסם — אינו קיים במילון_לוגיסט`)
      continue
    }

    if (!compRef.reasonOneLiner?.trim() || !compRef.whenToOffer?.trim()) {
      contaminationBlocked.push(`מוצר משלים ${cleanCompSku} נחסם — חסרה הצדקה מקצועית ותנאי שימוש`)
      continue
    }

    const compLeak = detectCrossContamination(`${dictProduct.officialName} ${compRef.reasonOneLiner}`, forbiddenTokens)
    if (compLeak) {
      mismatchDetected = true
      contaminationBlocked.push(`מוצר משלים ${cleanCompSku} נחסם: ${compLeak}`)
      continue
    }

    complementaryProducts.push({
      sku: dictProduct.sku,
      name: dictProduct.officialName,
      role: "COMPLEMENTARY",
      reasonOneLiner: compRef.reasonOneLiner,
      whenToOffer: compRef.whenToOffer,
      recommendationType: compRef.recommendationType,
      dictionaryVerified: true,
      stamp: "verified_dictionary",
    })
  }

  // חישוב מדויק של ציון הידע (אך ורק על שדות מאומתים בפועל, שדות N/A אינם פוגעים בציון)
  const dictStamp: ReliabilityStamp = "verified_dictionary"
  const scoreItems: Array<{ label: string; stamp: ReliabilityStamp; hasValue: boolean; reason: string }> = [
    {
      label: "שם רשמי",
      stamp: dictStamp,
      hasValue: Boolean(record.officialName),
      reason: "קיים במילון הלוגיסטי",
    },
    {
      label: "יצרן",
      stamp: mergedRecord.manufacturer ? "verified_manufacturer" : "missing_info",
      hasValue: Boolean(mergedRecord.manufacturer),
      reason: "שם היצרן אינו מופיע או לא אומת במפרט היצרן למק\"ט זה",
    },
    {
      label: "קטגוריה",
      stamp: mergedRecord.category ? dictStamp : "missing_info",
      hasValue: Boolean(mergedRecord.category),
      reason: "חסרה קטגוריה מאומתת במילון",
    },
    {
      label: "אריזה ומשקל",
      stamp: mergedRecord.packagingWeight ? dictStamp : "missing_info",
      hasValue: Boolean(mergedRecord.packagingWeight),
      reason: "חסר פירוט אריזה ומשקל מאומת במילון",
    },
    ...technicalSpecs.map((spec) => ({
      label: spec.label,
      stamp: spec.stamp,
      hasValue: Boolean(spec.value),
      reason: spec.source,
    })),
    {
      label: "תמונת מוצר מאומתת",
      stamp: imgCheck.media.stamp,
      hasValue: imgCheck.media.verified,
      reason: imgCheck.media.checks.mediaSource,
    },
    {
      label: "סרטון הדרכה מאומת",
      stamp: vidCheck.media.stamp,
      hasValue: vidCheck.media.verified,
      reason: vidCheck.media.statusMessage,
    },
    {
      label: "קישור למפרט רשמי",
      stamp: specLink.stamp,
      hasValue: specLink.verified,
      reason: specLink.sourceLabel,
    },
  ]

  const relevantItems = scoreItems.filter((item) => item.stamp !== "not_applicable")
  const notApplicableCount = scoreItems.length - relevantItems.length
  const verifiedItems = relevantItems.filter(
    (item) =>
      (item.stamp === "verified_manufacturer" || item.stamp === "verified_dictionary") &&
      item.hasValue
  )
  const missingFields = relevantItems
    .filter(
      (item) =>
        !(
          (item.stamp === "verified_manufacturer" || item.stamp === "verified_dictionary") &&
          item.hasValue
        )
    )
    .map((item) => ({ label: item.label, reason: item.reason }))

  const scorePercent =
    relevantItems.length > 0 ? Math.round((verifiedItems.length / relevantItems.length) * 100) : 0

  let knowledgeStatus: KnowledgeStatus
  if (mismatchDetected) {
    knowledgeStatus = "נדרשת בדיקת התאמה"
  } else if (scorePercent === 100) {
    knowledgeStatus = "מאומת"
  } else if (verifiedItems.length > 0) {
    knowledgeStatus = "חלקי"
  } else {
    knowledgeStatus = "חסר מקור"
  }

  // הסבר מקצועי תמציתי (2–3 משפטים עובדתיים בלבד, ללא מלל שיווקי וללא ניחושים)
  let shortExplanation = safeShortDesc || ""
  let shortExplanationStamp: ReliabilityStamp = safeShortDesc ? "verified_manufacturer" : "verified_dictionary"
  if (!shortExplanation) {
    const usesVal = technicalSpecs.find((s) => s.key === "usesAndPurpose")?.value
    const subsVal = technicalSpecs.find((s) => s.key === "suitableSubstrates")?.value
    const pkgText = mergedRecord.packagingWeight ? `באריזת ${mergedRecord.packagingWeight}` : "ללא נתון אריזה מאומת"

    if (cleanSku === "9882500") {
      shortExplanation =
        `מוצר זה הוא "${record.officialName}" (מק"ט ${record.sku}) המופיע במילון הלוגיסטי ${pkgText} ומיועד לעבודות טיח במרחבים מוגנים דירתיים (ממ"ד). ` +
        `נכון לעכשיו מפרט היצרן הרשמי, סוגי התשתית המאושרים ונתוני היישום והתקן טרם אומתו במקור היצרן, ולכן יש לבדוק מפרט יצרן עדכני לפני התחייבות לנתוני ביצוע.`
      shortExplanationStamp = "verified_dictionary"
    } else {
      const part1 = `${record.officialName} (מק"ט ${record.sku}) — ${pkgText}${mergedRecord.manufacturer ? ` · יצרן: ${mergedRecord.manufacturer}` : ""}.`
      const part2 = usesVal
        ? `ייעוד מאומת: ${usesVal}.`
        : `ייעוד המוצר המלא טרם אומת מול מפרט היצרן הרשמי.`
      const part3 = subsVal
        ? `תשתיות מתאימות מאומתות: ${subsVal}.`
        : `תנאי תשתית ויישום מחייבים בדיקת דף מפרט יצרן.`
      shortExplanation = `${part1} ${part2} ${part3}`
      shortExplanationStamp = usesVal ? "verified_manufacturer" : "verified_dictionary"
    }
  }

  return {
    role: "BASE",
    sku: record.sku,
    officialName: mismatchDetected ? `נדרשת בדיקת התאמה — מק"ט ${record.sku}` : record.officialName,
    manufacturer: mergedRecord.manufacturer,
    manufacturerStamp: mergedRecord.manufacturer ? "verified_manufacturer" : "missing_info",
    category: mergedRecord.category,
    categoryStamp: mergedRecord.category ? dictStamp : "missing_info",
    packagingWeight: mergedRecord.packagingWeight,
    packagingStamp: mergedRecord.packagingWeight ? dictStamp : "missing_info",
    dictionaryOrigin: record.dictionaryOrigin,
    knowledgeStatus,
    knowledgeScore: {
      scorePercent,
      verifiedCount: verifiedItems.length,
      relevantTotal: relevantItems.length,
      notApplicableCount,
      missingFields,
    },
    identityLock: {
      selectedSku: cleanSku,
      matchedRecordSku: record.sku,
      matchedOfficialName: record.officialName,
      isLockedAndValid: !mismatchDetected,
      mismatchDetected,
      mismatchReason,
      contaminationBlocked,
      verifiedAt,
    },
    shortExplanation,
    shortExplanationStamp,
    technicalSpecs,
    media: {
      image: imgCheck.media,
      video: vidCheck.media,
      officialSpec: specLink,
    },
    requiredProducts,
    complementaryProducts,
    coachingQuestions: buildContextualCoachingQuestions(record.sku, record.officialName),
    auditNotes: [
      `מקור מילון: ${record.dictionaryOrigin === "google_sheets_live" ? `Google Sheets (${LOGISTICS_DICTIONARY_TAB_NAME})` : "מילון עוגן לוגיסטי (ממתין לסנכרון חי)"}`,
      ...contaminationBlocked,
    ],
  }
}
