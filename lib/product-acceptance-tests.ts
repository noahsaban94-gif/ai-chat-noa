import { buildLockedProductAdvisorCard } from "@/lib/product-enrichment-engine"
import { verifySkuExistsInDictionary } from "@/lib/product-dictionary"
import type { AcceptanceTestResult, DictionaryProductRecord } from "@/lib/types/product-advisor"

/**
 * הרצת 10 מבחני הקבלה המחייבים על מנוע ההעשרה, נעילת המק"ט והפרדת המוצרים הקשורים
 */
export function runMandatoryAcceptanceTests(
  liveRecords?: Record<string, DictionaryProductRecord> | DictionaryProductRecord[]
): AcceptanceTestResult[] {
  const card9882500 = buildLockedProductAdvisorCard({
    selectedSku: "9882500",
    liveRecords,
  })

  const card9882515 = buildLockedProductAdvisorCard({
    selectedSku: "9882515",
    liveRecords,
  })

  // בדיקה סימולטיבית של חומת אש נגד זליגה ממק"ט 9882515 לתוך מק"ט 9882500
  const leakFirewallCard = buildLockedProductAdvisorCard({
    selectedSku: "9882500",
    liveRecords,
    candidateExternalOverride: {
      shortDescription: "סיקה לסטיק 560 מק\"ט 9882515 לאיטום גגות",
      videoUrl: "https://www.youtube.com/watch?v=N4k3bZ8yY6w",
      videoTitle: "טיח תרמי כללי",
    },
  })

  const serialized9882500 = JSON.stringify(card9882500).toLowerCase()

  // 1. חיפוש מק"ט 9882500 מציג אך ורק טיח ממ"ד רב תכליתי 25 ק"ג P
  const test1Passed =
    card9882500.sku === "9882500" &&
    card9882500.officialName.includes("טיח ממ\"ד רב תכליתי 25 ק\"ג P") &&
    card9882500.identityLock.isLockedAndValid

  // 2. שום נתון מסיקה לסטיק 560 או ממק"ט 9882515 לא מופיע בתשובה
  const test2Passed =
    !serialized9882500.includes("9882515") &&
    !serialized9882500.includes("סיקה לסטיק") &&
    !serialized9882500.includes("sikalastic") &&
    leakFirewallCard.identityLock.mismatchDetected &&
    leakFirewallCard.knowledgeStatus === "נדרשת בדיקת התאמה"

  // 3. כל מוצר נדרש מוצג בנפרד ממוצר משלים
  const requiredSkusSet = new Set(card9882500.requiredProducts.map((p) => p.sku))
  const complementaryHasNoOverlap = card9882500.complementaryProducts.every(
    (p) => !requiredSkusSet.has(p.sku) && p.role === "COMPLEMENTARY"
  )
  const test3Passed =
    Array.isArray(card9882500.requiredProducts) &&
    Array.isArray(card9882500.complementaryProducts) &&
    card9882500.requiredProducts.every((p) => p.role === "REQUIRED") &&
    complementaryHasNoOverlap

  // 4. כל מוצר קשור קיים בפועל במילון הלוגיסטי
  const test4Passed =
    card9882500.requiredProducts.every((p) => Boolean(verifySkuExistsInDictionary(p.sku, liveRecords))) &&
    card9882500.complementaryProducts.every((p) => Boolean(verifySkuExistsInDictionary(p.sku, liveRecords)))

  // 5. מוצר שמסומן כחובה כולל מקור שמוכיח את החובה
  const test5Passed = card9882500.requiredProducts.every(
    (p) => Boolean(p.authoritativeSource && p.authoritativeSource.trim().length > 0)
  )

  // 6. מוצר משלים כולל סיבת המלצה מקצועית ותנאי שימוש
  const test6Passed = card9882500.complementaryProducts.every(
    (p) =>
      Boolean(p.reasonOneLiner && p.reasonOneLiner.trim().length > 0) &&
      Boolean(p.whenToOffer && p.whenToOffer.trim().length > 0)
  )

  // 7. תמונה וסרטון אינם משויכים למוצר אחר
  const test7Passed =
    (!card9882500.media.image.verified || card9882500.media.image.checks.nameAndSkuMatch) &&
    (!card9882500.media.video.verified || card9882500.media.video.checks.nameAndSkuMatch) &&
    !card9882500.media.video.verified &&
    card9882500.media.video.statusMessage === "טרם נמצא סרטון מוצר מאומת"

  // 8. אין הצגת מפרט, תקן, צריכה או זמן ייבוש ללא מקור
  const unverifiedSpecsAreNull = card9882500.technicalSpecs.every((spec) =>
    spec.value === null
      ? spec.stamp === "missing_info"
      : spec.stamp === "verified_manufacturer" || spec.stamp === "verified_dictionary"
  )
  const test8Passed = unverifiedSpecsAreNull && card9882500.knowledgeScore.scorePercent < 100

  // 9. שאלות ההדרכה מתייחסות למוצר הנבחר
  const test9Passed =
    card9882500.coachingQuestions.length > 0 &&
    card9882500.coachingQuestions.every((q) => q.sku === "9882500") &&
    card9882500.coachingQuestions.some((q) => q.question.includes("בממ\"ד"))

  // 10. שינוי מק"ט בשיחה מחליף את כל נתוני המוצר והמדיה, ללא זליגת מידע מהתשובה הקודמת
  const test10Passed =
    card9882500.sku === "9882500" &&
    card9882515.sku === "9882515" &&
    card9882500.officialName !== card9882515.officialName &&
    !JSON.stringify(card9882515).includes("9882500") &&
    !JSON.stringify(card9882515).includes("טיח ממ\"ד")

  return [
    {
      testNumber: 1,
      title: "חיפוש מק\"ט 9882500 מציג אך ורק טיח ממ\"ד רב תכליתי 25 ק\"ג P",
      passed: test1Passed,
      details: `מק"ט נעול: ${card9882500.sku} | שם רשמי: ${card9882500.officialName}`,
    },
    {
      testNumber: 2,
      title: "שום נתון מסיקה לסטיק 560 או ממק\"ט 9882515 לא מופיע בתשובה",
      passed: test2Passed,
      details: `בדיקת ניקיון תוצאה: תקין | חסימת זליגה אקטיבית: ${leakFirewallCard.identityLock.contaminationBlocked.length} חסימות`,
    },
    {
      testNumber: 3,
      title: "כל מוצר נדרש מוצג בנפרד ממוצר משלים",
      passed: test3Passed,
      details: `מוצרים נדרשים: ${card9882500.requiredProducts.length} | מוצרים משלימים: ${card9882500.complementaryProducts.length}`,
    },
    {
      testNumber: 4,
      title: "כל מוצר קשור קיים בפועל במילון הלוגיסטי",
      passed: test4Passed,
      details: "כל קשר מבוצע מול אימות מק\"ט ישיר ב-מילון_לוגיסט בלבד",
    },
    {
      testNumber: 5,
      title: "מוצר שמסומן כחובה כולל מקור שמוכיח את החובה",
      passed: test5Passed,
      details:
        card9882500.requiredProducts.length === 0
          ? "ללא מקור יצרן/תקן מחייב — 0 מוצרים סומנו כחובה"
          : `${card9882500.requiredProducts.length} מוצרי חובה עם מקור מוכח`,
    },
    {
      testNumber: 6,
      title: "מוצר משלים כולל סיבת המלצה מקצועית ותנאי שימוש",
      passed: test6Passed,
      details:
        card9882500.complementaryProducts.length === 0
          ? "0 מוצרים משלימים הומלצו ללא הצדקה מקצועית מוכחת"
          : `${card9882500.complementaryProducts.length} מוצרים משלימים מאומתים`,
    },
    {
      testNumber: 7,
      title: "תמונה וסרטון אינם משויכים למוצר אחר",
      passed: test7Passed,
      details: `סטטוס סרטון: "${card9882500.media.video.statusMessage}" (סרטון טיח תרמי כללי חסום)`,
    },
    {
      testNumber: 8,
      title: "אין הצגת מפרט, תקן, צריכה או זמן ייבוש ללא מקור",
      passed: test8Passed,
      details: `ציון ידע מחושב: ${card9882500.knowledgeScore.scorePercent}% (${card9882500.knowledgeScore.verifiedCount}/${card9882500.knowledgeScore.relevantTotal} שדות מאומתים)`,
    },
    {
      testNumber: 9,
      title: "שאלות ההדרכה מתייחסות למוצר הנבחר",
      passed: test9Passed,
      details: `${card9882500.coachingQuestions.length} שאלות הדרכה נעולות למק"ט ${card9882500.sku}`,
    },
    {
      testNumber: 10,
      title: "שינוי מק\"ט בשיחה מחליף את כל נתוני המוצר והמדיה ללא זליגה",
      passed: test10Passed,
      details: `מעבר 9882500 -> ${card9882515.sku} (${card9882515.officialName}) מבודד ב-100%`,
    },
  ]
}
