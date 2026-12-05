import type { CounterProductCard } from "./types/counter-coaching"
import type { EnrichedTechnicalSpec } from "./dataService"

export interface CoverageProfile {
  id: string
  label: string
  /** Consumption in kg per m² per coat, OR coverage in m² per unit */
  mode: "kg_per_sqm" | "sqm_per_unit" | "units_per_sqm"
  ratePerCoat: number
  defaultPackageKg?: number
  defaultCoats: number
  recommendedWastePercent: number
  unitLabel: string
  standardNorm?: string
  applicationNote: string
  marketingPoints: string[]
  repUpsellTips: string[]
  repFailurePreventionTips: string[]
  isStandardTradeEstimate: boolean
}

export interface ComplementaryCalculationItem {
  product: CounterProductCard
  recommendedUnits: number
  unitWeightKg: number
  totalWeightKg: number
  rationale: string
}

export interface KioskCalculationResult {
  areaSqm: number
  coats: number
  wastePercent: number
  profile: CoverageProfile
  primaryUnits: number
  primaryUnitWeightKg: number
  primaryTotalWeightKg: number
  systemTotalWeightKg: number
  netRequirementLabel: string
  totalPackageMeasureLabel: string
  complementary: ComplementaryCalculationItem[]
}

export interface KioskOrderItem {
  sku: string
  name: string
  category: string
  unit: string
  quantity: number
  weightKg?: number | null
  netPriceBeforeVat?: number | null
  netPrice?: number | null
  listPrice?: number | null
  techUrl?: string
  calculatedForSqm?: number
  note?: string
}

/**
 * חישוב משקל יחידה משוער לק״ג (לצורכי הובלות, מנוף ופריקה)
 */
export function resolveUnitWeightKg(
  product: CounterProductCard,
  overrideWeightKg?: number
): number {
  if (overrideWeightKg && overrideWeightKg > 0) return overrideWeightKg
  if (product.weightKg && product.weightKg > 0) return product.weightKg
  const name = product.name.toLowerCase()
  const matchKg = name.match(/(\d+(?:\.\d+)?)\s*ק["״]?ג/)
  if (matchKg?.[1]) return Number(matchKg[1]) || 25
  const matchLiter = name.match(/(\d+(?:\.\d+)?)\s*(?:ל|ליטר)/)
  if (matchLiter?.[1]) return Number(matchLiter[1]) || 18
  if (/שק|דבק|מלט|טיח|בטון/.test(name)) return 25
  if (/לוח גבס/.test(name)) return 24
  if (/פח|דלי|צבע/.test(name)) return 18
  return 10
}

/**
 * התאמת מקדם צריכה הנדסי דטרמיניסטי למוצר לפי שם, קטגוריה, משקל ומפרט מועשר
 */
export function resolveCoverageProfile(
  product: CounterProductCard,
  enrichedSpec?: EnrichedTechnicalSpec | null
): CoverageProfile {
  const haystack = `${product.name} ${product.category} ${product.technicalInfo || ""}`.toLowerCase()
  const pkgKg = resolveUnitWeightKg(product, enrichedSpec?.packageWeightKg)

  let base: CoverageProfile

  if (/107|סיקה\s*טופ|איטום צמנטי|דו.?רכיב/.test(haystack)) {
    base = {
      id: "cementitious-waterproofing",
      label: "איטום צמנטי דו-רכיבי",
      mode: "kg_per_sqm",
      ratePerCoat: 1.5,
      defaultPackageKg: pkgKg || 25,
      defaultCoats: 2,
      recommendedWastePercent: 10,
      unitLabel: product.unit || "סט",
      standardNorm: "EN 14891 / ת״י 4004",
      applicationNote: "צריכה מומלצת כ-1.5 ק״ג למ״ר לשכבה (כ-3 ק״ג/מ״ר בשתי שכבות צולבות).",
      marketingPoints: [
        "יוצר שכבת הגנה גמישה ורציפה המונעת חדירת מים תחת ריצוף ובחדרים רטובים.",
        "היצמדות גבוהה לבטון ולבלוקים, עמיד בלחץ מים חיובי ושלילי.",
      ],
      repUpsellTips: [
        "הצע ללקוח רשת אינטרגלס לחיזוק רולקות וחיבורי רצפה-קיר + מסטיק 11FC לתפרים.",
        "בחדרים רטובים הדגש חובת דבק גמיש (C2TE-S1) מעל שכבת האיטום.",
      ],
      repFailurePreventionTips: [
        "חובה להרטיב את התשתית לרוויה (SSD) ללא מים עומדים לפני המריחה.",
        "אין לדלג על יישום 2 שכבות צולבות בזווית 90 מעלות ועל אשפרה של 3 ימים.",
      ],
      isStandardTradeEstimate: true,
    }
  } else if (/פוליגג|איטום גג|אקרילי|ביטומנ|איטום|זפת/.test(haystack)) {
    base = {
      id: "roof-waterproofing",
      label: "ציפוי איטום לגגות ומרפסות",
      mode: "kg_per_sqm",
      ratePerCoat: 1.25,
      defaultPackageKg: pkgKg || 18,
      defaultCoats: 2,
      recommendedWastePercent: 10,
      unitLabel: product.unit || "פח",
      standardNorm: "ת״י 4518",
      applicationNote: "צריכה ממוצעת כ-1.25 ק״ג למ״ר לשכבה (סה״כ כ-2.5 ק״ג/מ״ר בשתי שכבות).",
      marketingPoints: [
        "מגן על הגג מפני נזילות חורף וקרינת שמש חזקה ומפחית התחממות בקיץ.",
        "מערכת שלמה עם פריימר ורשת שריון מונעת סדקים והתקלפויות.",
      ],
      repUpsellTips: [
        "וודא מכירת פריימר מקשר + רשת אינטרגלס לקיבוע אזורי חפיפה ומרזבים.",
      ],
      repFailurePreventionTips: [
        "אין ליישם לפני גשם צפוי תוך 48 שעות או על גבי שלוליות מים עומדים.",
        "שכבה דקה מדי תיסדק בשמש — הקפד על 2.5 ק״ג/מ״ר לפחות.",
      ],
      isStandardTradeEstimate: true,
    }
  } else if (/דבק קרמיקה|דבק פורצלן|מיסטר פיקס|109|114|c2te|אריח/.test(haystack)) {
    base = {
      id: "tile-adhesive",
      label: "דבק צמנטי לאריחי קרמיקה ופורצלן",
      mode: "kg_per_sqm",
      ratePerCoat: 4.5,
      defaultPackageKg: pkgKg || 25,
      defaultCoats: 1,
      recommendedWastePercent: 8,
      unitLabel: product.unit || "שק",
      standardNorm: "ת״י 4004 · C2TE-S1",
      applicationNote: "כ-4.5 ק״ג למ״ר במאלג׳ 10 מ״מ (בשיטת מריחה כפולה לאריחים גדולים).",
      marketingPoints: [
        "הדבקה תקנית לאריחי גרניט פורצלן במניעת התנתקות ושקיעה.",
        "זמן פתוח נוח לעבודה מדויקת בפנים ובחוץ.",
      ],
      repUpsellTips: [
        "באריחים 60×120 או גדולים יותר שדרג לדבק גמיש S1 והוסף קליפסים/ספייסרים + רובה אקרילית/אפוקסית.",
      ],
      repFailurePreventionTips: [
        "באריחים מעל 60 ס״מ חובה מריחה כפולה (Butter & Float) על התשתית ועל גב האריח.",
        "הקפד על מרווח פוגה של 3 מ״מ לפחות וכיסוי דבק של 95%+.",
      ],
      isStandardTradeEstimate: true,
    }
  } else if (/לוח גבס|גבס ירוק|גבס לבן|112260|111200|אורבונד/.test(haystack)) {
    const isShortBoard = /200|2\.0/.test(product.name)
    const boardArea = isShortBoard ? 2.4 : 3.12
    base = {
      id: "gypsum-board",
      label: `לוח גבס (${boardArea} מ״ר ללוח)`,
      mode: "sqm_per_unit",
      ratePerCoat: boardArea,
      defaultCoats: 1,
      recommendedWastePercent: 10,
      unitLabel: product.unit || "לוח",
      standardNorm: "ת״י 1490",
      applicationNote: `שטח כיסוי ללוח תקני 1.20 מ׳ רוחב: כ-${boardArea} מ״ר (חיפוי דו-צדדי דורש 2 שכבות).`,
      marketingPoints: [
        "התקנה מהירה ונקייה עם גימור חלק מוכן לצבע או לחיפוי.",
        "לוח ירוק עמיד בלחות מיועד לחדרי רחצה ומטבחים למניעת עובש והתנפחות.",
      ],
      repUpsellTips: [
        "צרף ניצבים ומסלולים (50/70), ברגי גבס 25 מ״מ, סרט שריון, שפכטל ירוק וצמר סלעים לבידוד אקוסטי.",
      ],
      repFailurePreventionTips: [
        "חובה להשאיר מרווח 10–15 מ״מ מהרצפה למניעת שאיבת רטיבות קפילרית.",
        "בחדרים רטובים התקן ניצבים כל 40 ס״מ (ולא 60 ס״מ) ובצע איטום צמנטי באזורי התזת מים.",
      ],
      isStandardTradeEstimate: true,
    }
  } else if (/טיח|הרבצה|תרמי|תרמוקיר|מיישר/.test(haystack)) {
    base = {
      id: "plaster-system",
      label: "טיח ומיישר צמנטי",
      mode: "kg_per_sqm",
      ratePerCoat: 14,
      defaultPackageKg: pkgKg || 25,
      defaultCoats: 1,
      recommendedWastePercent: 10,
      unitLabel: product.unit || "שק",
      standardNorm: "ת״י 1920",
      applicationNote: "צריכה ממוצעת כ-14 ק״ג למ״ר בעובי 1 ס״מ (שק 25 ק״ג מכסה כ-1.8 מ״ר).",
      marketingPoints: [
        "משפר את הבידוד התרמי והאקוסטי של הקירות החיצוניים.",
        "מייצר תשתית ישרה וחזקה לקליטת שכבת הגמר והצבע.",
      ],
      repUpsellTips: [
        "השלם את המערכת עם שכבת הרבצה צמנטית 720, סרגלי מתכת (מאיקים) ורשת אינטרגלס.",
      ],
      repFailurePreventionTips: [
        "חובה לבצע אשפרה במים במשך 3 ימים על שכבת ההרבצה למניעת הינתקות.",
      ],
      isStandardTradeEstimate: true,
    }
  } else if (/רובה|מילוי מישקים/.test(haystack)) {
    base = {
      id: "tile-grout",
      label: "רובה למילוי מישקים",
      mode: "kg_per_sqm",
      ratePerCoat: 0.45,
      defaultPackageKg: pkgKg || 5,
      defaultCoats: 1,
      recommendedWastePercent: 10,
      unitLabel: product.unit || "ק״ג",
      standardNorm: "EN 13888 CG2WA",
      applicationNote: "צריכה ממוצעת כ-0.45 ק״ג למ״ר במרווחי 3 מ״מ (תלוי בגודל האריח).",
      marketingPoints: [
        "אוטמת את המרווחים בין האריחים ומונעת חדירת מים ולכלוך לתשתית.",
      ],
      repUpsellTips: ["התאם גוון לריצוף והוסף ספוג ניקוי יעודי ומסיר שאריות רובה."],
      repFailurePreventionTips: ["המתן לפחות 24 שעות לאחר ההדבקה לפני יישום הרובה."],
      isStandardTradeEstimate: true,
    }
  } else if (/צבע|סופרקריל|אקריל|בונדרול|פריימר|סיד|שפכטל/.test(haystack)) {
    const isPrimer = /בונדרול|פריימר|יסוד/.test(haystack)
    base = {
      id: "paint-primer",
      label: isPrimer ? "חומר יסוד ומקשר" : "צבע / החלקה לקירות",
      mode: "kg_per_sqm",
      ratePerCoat: isPrimer ? 0.14 : 0.18,
      defaultPackageKg: pkgKg || 18,
      defaultCoats: isPrimer ? 1 : 2,
      recommendedWastePercent: 10,
      unitLabel: product.unit || "פח",
      standardNorm: "ת״י 1945",
      applicationNote: isPrimer
        ? "כ-0.14 ק״ג/ליטר למ״ר בשכבת יסוד אחת לחיזוק התשתית."
        : "כ-0.18 ק״ג/ליטר למ״ר לשכבה (מומלץ ליישם 2 שכבות לכיסוי מלא).",
      marketingPoints: [
        "יישום שכבת יסוד מונע קילופים ומקטין את צריכת הצבע הסופי.",
        "עמידות גבוהה לניגוב ולתנאי חוץ ופנים לאורך שנים.",
      ],
      repUpsellTips: ["הוסף בונדרול סופר כמקשר, רולר מיקרופייבר, מסקינגטייפ ושפכטל לתיקונים."],
      repFailurePreventionTips: ["אין לצבוע על שפכטל טרי ללא שכבת בונדרול — הצבע עלול להתקלף."],
      isStandardTradeEstimate: true,
    }
  } else if (/רשת.*ברזל|רשת מרותכת|זיון/.test(haystack)) {
    base = {
      id: "welded-mesh",
      label: "רשת זיון מרותכת",
      mode: "sqm_per_unit",
      ratePerCoat: 12,
      defaultCoats: 1,
      recommendedWastePercent: 15,
      unitLabel: product.unit || "יחידה",
      standardNorm: "ת״י 4466",
      applicationNote: "רשת תקנית מכסה כ-12 מ״ר ברוטו; חובה להוסיף כ-15% לחפיפות של שתי עיניים.",
      marketingPoints: [
        "מונע סדיקת בטון ומבטיח חוזק מבני עקבי ביציקות רצפה ומשטחים.",
      ],
      repUpsellTips: ["צרף קוביות מרווח (ספייסרים לבטון), חוט שרוף לקשירה וכיפות בטיחות."],
      repFailurePreventionTips: ["הנחת רשת ישירות על הקרקע ללא קוביות מרווח תגרום לחלודה וסדיקה."],
      isStandardTradeEstimate: true,
    }
  } else if (/מלט|בטון|צמנט|חול|סומסום|טיט/.test(haystack)) {
    base = {
      id: "concrete-mortar",
      label: "מלט / תערובת צמנטית",
      mode: "kg_per_sqm",
      ratePerCoat: 20,
      defaultPackageKg: pkgKg || 25,
      defaultCoats: 1,
      recommendedWastePercent: 10,
      unitLabel: product.unit || "שק",
      standardNorm: "ת״י 1",
      applicationNote: "צריכה ממוצעת כ-20 ק״ג למ״ר לעובי 1 ס״מ (שק 25 ק״ג = כ-1.25 מ״ר בעובי 1 ס״מ).",
      marketingPoints: [
        "תערובת יציבה ואחידה לעבודות ריצוף, יציקה והדבקה באתר.",
      ],
      repUpsellTips: ["צרף מוסף לטקס (בי ג׳י בונד) לחיזוק ההדבקה ולאיטום משופר."],
      repFailurePreventionTips: ["שמור על יחס מים מבוקר — עודף מים מחליש משמעותית את חוזק הבטון."],
      isStandardTradeEstimate: true,
    }
  } else {
    base = {
      id: "general-unit",
      label: "חישוב יחידות סטנדרטי",
      mode: "sqm_per_unit",
      ratePerCoat: pkgKg >= 20 ? 4 : 6,
      defaultCoats: 1,
      recommendedWastePercent: 10,
      unitLabel: product.unit || "יח׳",
      applicationNote:
        "הערכה כללית בלבד — מומלץ להשלים מפרט יצרן מהרשת או לאמת מול נציג הדלפק.",
      marketingPoints: ["פריט מלאי מאומת במילון הלוגיסטי של סבן חומרי בניין."],
      repUpsellTips: ["בדוק מוצרים משלימים רלוונטיים בקטגוריה להגעה למערכת שלמה."],
      repFailurePreventionTips: ["הקפד על הוראות הכנת תשתית וזמני ייבוש של היצרן."],
      isStandardTradeEstimate: true,
    }
  }

  // Override with AI-grounded or Rep-approved consumption specs when present!
  if (enrichedSpec) {
    if (enrichedSpec.coverageKgPerSqm && enrichedSpec.coverageKgPerSqm > 0) {
      base = {
        ...base,
        mode: "kg_per_sqm",
        ratePerCoat: enrichedSpec.coverageKgPerSqm,
        defaultPackageKg: pkgKg,
        isStandardTradeEstimate: false,
      }
    } else if (enrichedSpec.coverageSqmPerUnit && enrichedSpec.coverageSqmPerUnit > 0) {
      base = {
        ...base,
        mode: "sqm_per_unit",
        ratePerCoat: enrichedSpec.coverageSqmPerUnit,
        isStandardTradeEstimate: false,
      }
    }
    if (enrichedSpec.standardNorm) {
      base.standardNorm = enrichedSpec.standardNorm
    }
    if (enrichedSpec.repUpsellNotes?.length) {
      base.repUpsellTips = enrichedSpec.repUpsellNotes
    }
    if (enrichedSpec.repFailurePreventionNotes?.length) {
      base.repFailurePreventionTips = enrichedSpec.repFailurePreventionNotes
    }
  }

  return base
}

/**
 * חישוב כמויות אוטומטי למוצר הראשי ולמוצרים משלימים + משקל כולל להובלות
 */
export function calculateKioskQuantities(
  product: CounterProductCard,
  areaSqm: number,
  coats: number,
  wastePercent: number,
  complementaryProducts: CounterProductCard[] = [],
  enrichedSpec?: EnrichedTechnicalSpec | null
): KioskCalculationResult {
  const safeArea = Math.max(1, Math.min(10000, Number.isFinite(areaSqm) ? areaSqm : 10))
  const safeCoats = Math.max(1, Math.min(5, Math.round(coats || 1)))
  const safeWaste = Math.max(0, Math.min(35, Number.isFinite(wastePercent) ? wastePercent : 10))
  const wasteFactor = 1 + safeWaste / 100

  const profile = resolveCoverageProfile(product, enrichedSpec)
  const primaryUnitWeightKg = resolveUnitWeightKg(product, enrichedSpec?.packageWeightKg)
  let primaryUnits = 1
  let netRequirementLabel = ""
  let totalPackageMeasureLabel = ""

  if (profile.mode === "kg_per_sqm") {
    const totalKg = safeArea * safeCoats * profile.ratePerCoat * wasteFactor
    const pkgKg = profile.defaultPackageKg || primaryUnitWeightKg || 25
    primaryUnits = Math.max(1, Math.ceil(totalKg / pkgKg))
    netRequirementLabel = `${Math.ceil(totalKg)} ק״ג חומר נטו (כולל ${safeWaste}% פחת)`
    totalPackageMeasureLabel = `${primaryUnits} × ${pkgKg} ק״ג = ${(primaryUnits * pkgKg).toLocaleString("he-IL")} ק״ג`
  } else if (profile.mode === "sqm_per_unit") {
    const effectiveCoverage = profile.ratePerCoat
    const rawUnits = (safeArea * safeCoats * wasteFactor) / Math.max(0.25, effectiveCoverage)
    primaryUnits = Math.max(1, Math.ceil(rawUnits))
    netRequirementLabel = `${(safeArea * safeCoats * wasteFactor).toFixed(1)} מ״ר לכיסוי (כולל ${safeWaste}% פחת)`
    totalPackageMeasureLabel = `${primaryUnits} ${profile.unitLabel} (כיסוי כ-${(primaryUnits * effectiveCoverage).toFixed(1)} מ״ר)`
  } else {
    primaryUnits = Math.max(1, Math.ceil(safeArea * safeCoats * profile.ratePerCoat * wasteFactor))
    netRequirementLabel = `${primaryUnits} יחידות נדרשות`
    totalPackageMeasureLabel = `${primaryUnits} ${profile.unitLabel}`
  }

  const primaryTotalWeightKg = Math.round(primaryUnits * primaryUnitWeightKg * 10) / 10

  // חישוב אוטומטי של כמויות ומשקל למוצרים המשלימים
  const complementary: ComplementaryCalculationItem[] = complementaryProducts.map((cp) => {
    const cpName = `${cp.name} ${cp.category}`.toLowerCase()
    const cpUnitWeight = resolveUnitWeightKg(cp)
    let qty = 1
    let rationale = "התאמה לשטח העבודה"

    if (/פריימר|בונדרול|יסוד/.test(cpName)) {
      qty = Math.max(1, Math.ceil((safeArea * 0.15 * wasteFactor) / Math.max(1, cpUnitWeight)))
      rationale = `שכבת יסוד ל-${safeArea} מ״ר (~0.15 ק״ג/מ״ר)`
    } else if (/רשת|סרט שריון|אינטרגלס|פיבה/.test(cpName)) {
      qty = Math.max(1, Math.ceil((safeArea * 1.1) / 50))
      rationale = `חיזוק תפרים ופינות עבור ${safeArea} מ״ר`
    } else if (/רובה/.test(cpName)) {
      const pkg = cp.weightKg && cp.weightKg > 0 ? cp.weightKg : 5
      qty = Math.max(1, Math.ceil((safeArea * 0.45 * wasteFactor) / pkg))
      rationale = `מילוי פוגות ל-${safeArea} מ״ר (~0.45 ק״ג/מ״ר)`
    } else if (/ספייסר|מרווח/.test(cpName)) {
      qty = Math.max(1, Math.ceil((safeArea * 14) / 250))
      rationale = `כ-14 ספייסרים למ״ר (${safeArea} מ״ר)`
    } else if (/ניצב|מסלול|פרופיל/.test(cpName)) {
      qty = Math.max(1, Math.ceil((safeArea * 1.15 * wasteFactor) / 3))
      rationale = `פרופילים למחיצה של ${safeArea} מ״ר (יח׳ 3 מ׳)`
    } else if (/בורג|ברגי גבס/.test(cpName)) {
      qty = Math.max(1, Math.ceil((safeArea * 16) / 500))
      rationale = `כ-16 ברגים למ״ר (אריזות 500 יח׳)`
    } else if (/שפכטל|יוניפלוט|אמריקאי/.test(cpName)) {
      qty = Math.max(1, Math.ceil((safeArea * 0.5 * wasteFactor) / Math.max(5, cpUnitWeight)))
      rationale = `החלקת חיבורים ל-${safeArea} מ״ר`
    } else if (/סיקה|מסטיק|11fc/.test(cpName)) {
      qty = Math.max(1, Math.ceil(safeArea / 12))
      rationale = `איטום תפרי היקף (~תרמיל לכל 12 מ״ר)`
    } else {
      const cpProfile = resolveCoverageProfile(cp)
      if (cpProfile.mode === "kg_per_sqm") {
        qty = Math.max(1, Math.ceil((safeArea * cpProfile.ratePerCoat * wasteFactor) / Math.max(1, cpUnitWeight)))
      } else {
        qty = Math.max(1, Math.ceil(safeArea / 15))
      }
      rationale = `השלמה מחושבת ל-${safeArea} מ״ר`
    }

    const totalWeightKg = Math.round(qty * cpUnitWeight * 10) / 10

    return {
      product: cp,
      recommendedUnits: qty,
      unitWeightKg: cpUnitWeight,
      totalWeightKg,
      rationale,
    }
  })

  const systemTotalWeightKg =
    Math.round(
      (primaryTotalWeightKg + complementary.reduce((acc, c) => acc + c.totalWeightKg, 0)) * 10
    ) / 10

  return {
    areaSqm: safeArea,
    coats: safeCoats,
    wastePercent: safeWaste,
    profile,
    primaryUnits,
    primaryUnitWeightKg,
    primaryTotalWeightKg,
    systemTotalWeightKg,
    netRequirementLabel,
    totalPackageMeasureLabel,
    complementary,
  }
}

export function generateKioskTicketCode(): string {
  const num = Math.floor(1000 + Math.random() * 9000)
  return `K-${num}`
}

export function computeOrderTotalWeightKg(items: KioskOrderItem[]): number {
  const total = items.reduce((sum, item) => {
    const unitW = item.weightKg && item.weightKg > 0 ? item.weightKg : 10
    return sum + unitW * item.quantity
  }, 0)
  return Math.round(total * 10) / 10
}

/**
 * יצירת הודעת וואטסאפ מעוצבת וברורה לשיתוף מהיר מהקיוסק עם שם מוצר, מק״ט, אריזות ומשקל כולל
 */
export function formatKioskWhatsAppSummary(params: {
  ticketCode: string
  customerName?: string
  items: KioskOrderItem[]
  includeTechSpecs?: boolean
}): string {
  const { ticketCode, customerName, items, includeTechSpecs = true } = params
  const nowStr = new Date().toLocaleString("he-IL", {
    day: "2-digit",
    month: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
  })

  const totalWeightKg = computeOrderTotalWeightKg(items)

  const lines: string[] = [
    `🏗️ *הצעת כמויות - סבן חומרי בניין*`,
    `🎫 מספר פנייה לדלפק: *${ticketCode}*`,
    ...(customerName?.trim() ? [`👤 לקוח: *${customerName.trim()}*`] : []),
    `🕒 הופק בתאריך: ${nowStr}`,
    `────────────────────`,
  ]

  let estimatedSubtotal = 0
  let hasPricedItems = false

  items.forEach((item, index) => {
    const unitPrice = item.netPriceBeforeVat ?? item.netPrice ?? item.listPrice ?? null
    if (unitPrice != null && unitPrice > 0) {
      hasPricedItems = true
      estimatedSubtotal += unitPrice * item.quantity
    }
    const itemWeight = Math.round(((item.weightKg ?? 10) * item.quantity) * 10) / 10

    lines.push(`${index + 1}. *${item.name}*`)
    lines.push(
      `   מק״ט: \`${item.sku}\` | כמות: *${item.quantity} ${item.unit || "אריזות"}* (~${itemWeight.toLocaleString("he-IL")} ק״ג)`
    )
    if (item.calculatedForSqm) {
      lines.push(`   חושב עבור שטח עבודה: ${item.calculatedForSqm} מ״ר${item.note ? ` (${item.note})` : ""}`)
    }
    if (unitPrice != null && unitPrice > 0) {
      lines.push(`   מחיר יח׳ משוער (לפני מע״מ): ₪${unitPrice.toLocaleString("he-IL")}`)
    }
    if (includeTechSpecs && item.techUrl) {
      lines.push(`   מפרט טכני: ${item.techUrl}`)
    }
  })

  lines.push(`────────────────────`)
  lines.push(`⚖️ *משקל כולל של ההזמנה להובלה: ${totalWeightKg.toLocaleString("he-IL")} ק״ג*`)
  if (hasPricedItems) {
    lines.push(`💰 *סיכום ביניים משוער (לפני מע״מ): ₪${estimatedSubtotal.toLocaleString("he-IL")}*`)
  }
  lines.push(`📍 גשו לדלפק המכירה עם מספר הפנייה *${ticketCode}* לביצוע הזמנה מהירה.`)
  lines.push(`חצר המכר כפר ברא | שעות פעילות: א׳–ה׳ 06:00–17:00, ו׳ עד 13:00`)

  return lines.join("\n")
}
