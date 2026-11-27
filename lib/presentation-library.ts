/**
 * lib/presentation-library.ts
 *
 * מאגר מצגות מקצועיות ומסמכי הדרכה מאושרים עבור נציגי הדלפק של ח. סבן.
 * מבוסס אך ורק על הדרכות המערכת המאומתות ועל קישורי מפרטי יצרן (techUrl) הקיימים בפועל במילון.
 * אין המצאה של כתובות URL חיצוניות או מפרטים שאינם קיימים במאגר.
 */

import { TRAINING_PRODUCTS } from "./training-videos"
import type { SheetLogisticsItem } from "./sheet-logistics-dictionary"
import type { CounterPresentationCard } from "./types/counter-coaching"

interface InternalDeckDefinition {
  id: string
  title: string
  category: string
  summary: string
  matchRegex: RegExp
  trainingProductIds: string[]
}

const INTERNAL_COUNTER_DECKS: InternalDeckDefinition[] = [
  {
    id: "deck-drywall-wet-rooms",
    title: "מערכת בנייה יבשה וחדרים רטובים — מדריך דלפק מלא",
    category: "גבס ובנייה יבשה",
    summary: "התאמת לוחות גבס (לבן/ירוק), פרופילים, הגבהה למניעת רטיבות ושכבת איטום נדרשת.",
    matchRegex: /גבס|קיר גבס|מחיצ|חדר רטוב|מקלח|אמבט|112260|111200|112200|ניצב|מסלול|אורבונד/i,
    trainingProductIds: ["plasterboard-green-moisture-resistant-260", "drywall-partition-assembly"],
  },
  {
    id: "deck-waterproofing-sika",
    title: "איטום צמנטי ותפרי התפשטות — שיקולי בחירת מערכת",
    category: "איטום",
    summary: "תהליך אבחון רטיבות/נזילות, יישום איטום צמנטי דו-רכיבי (SikaTop 107) ואיטום תפרים ב-11FC+.",
    matchRegex: /איטום|נזיל|רטיבות|גג|מרפסת|סיקה|sika|107|11fc|מסטיק|תפרים/i,
    trainingProductIds: ["sika-top-seal-107", "sikaflex-11fc"],
  },
  {
    id: "deck-tiling-plaster",
    title: "הדבקת ריצוף ופורצלן + מערכות טיח תרמי ומיישר",
    category: "דבקים, ריצוף וטיח",
    summary: "בחירת דבק לפי סוג תשתית וגודל אריח, מריחה כפולה, ומערכת טיח רב-שכבתית.",
    matchRegex: /דבק|קרמיקה|פורצלן|אריח|ריצוף|109|114|מיסטר פיקס|טיח|תרמי|הרבצה|15109/i,
    trainingProductIds: ["tile-adhesive-fix-109", "thermal-plaster-application"],
  },
  {
    id: "deck-concrete-rebar",
    title: "מלט, בטון מוכן, אגרגטים והנחת ברזל ליציקות",
    category: "בטון, מלט וברזל",
    summary: "הבחנה בין שקי 25 ק״ג לבלות אגרגטים, כללי פקדונות (60002/60060) והנחת רשתות זיון.",
    matchRegex: /מלט|בטון|צמנט|יציקה|רשת|ברזל|חול|סומסום|טיט|חצץ|10002|10011|11501|11511/i,
    trainingProductIds: ["rebar-concrete-mesh"],
  },
]

/**
 * שולף מצגות הדרכה ודפי מפרט מאושרים הרלוונטיים לתרחיש הנוכחי בלבד
 */
export function findMatchingPresentations(
  queryText: string,
  matchedSheetItems: SheetLogisticsItem[] = []
): CounterPresentationCard[] {
  const results: CounterPresentationCard[] = []
  const searchSpace = `${queryText} ${matchedSheetItems.map((i) => `${i.name} ${i.category}`).join(" ")}`

  for (const deck of INTERNAL_COUNTER_DECKS) {
    if (deck.matchRegex.test(searchSpace)) {
      const linkedTraining = TRAINING_PRODUCTS.filter((p) => deck.trainingProductIds.includes(p.id))
      const slides = linkedTraining.map((t) => ({
        heading: t.name,
        bullets: [...t.keyTechnicalSteps, ...(t.safetyNotes ? [`בטיחות ודגשים: ${t.safetyNotes.join(" · ")}`] : [])],
      }))

      if (slides.length > 0) {
        results.push({
          id: deck.id,
          title: deck.title,
          category: deck.category,
          summary: deck.summary,
          sourceType: "internal_deck",
          slides,
        })
      }
    }
  }

  const seenUrls = new Set<string>()
  for (const item of matchedSheetItems) {
    if (!item.techUrl || seenUrls.has(item.techUrl)) continue
    seenUrls.add(item.techUrl)

    const isPdf = /\.pdf(?:\?|$)/i.test(item.techUrl)
    results.push({
      id: `spec-doc-${item.sku}`,
      title: isPdf ? `מפרט טכני רשמי (PDF): ${item.name}` : `דף מוצר ומערכת יצרן: ${item.name}`,
      category: item.category || "מפרט יצרן",
      summary: item.technicalInfo || `קישור מאומת מתוך המילון הלוגיסטי עבור מק״ט ${item.sku}.`,
      sourceType: "manufacturer_spec",
      externalUrl: item.techUrl,
    })
  }

  return results.slice(0, 4)
}
