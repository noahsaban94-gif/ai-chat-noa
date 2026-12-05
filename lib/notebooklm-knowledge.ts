import type { EnrichedTechnicalSpec } from "./dataService"
import type { SheetLogisticsItem } from "./sheet-logistics-dictionary"

export interface NotebookLmProductKnowledge {
  sku: string
  productName: string
  category: string
  manufacturer?: string
  standardNorm?: string
  packageWeightKg?: number | null
  packageVolumeLabel?: string
  coverageKgPerSqm?: number | null
  coverageSqmPerUnit?: number | null
  dilutionRatio?: string
  dryingTime?: string
  substratePrep?: string[]
  applicationSteps?: string[]
  safetyNotes?: string[]
  complementarySkus?: string[]
  repFailurePreventionNotes?: string[]
  repUpsellNotes?: string[]
  customerPitch?: string
  objectionHandling?: string
  sourceFiles?: string[]
}

export const NOTEBOOKLM_KNOWLEDGE_BASE: NotebookLmProductKnowledge[] = [
  {
    sku: "10701",
    productName: "סיקה טופ 107 (SikaTop Seal-107)",
    category: "חומרי איטום צמנטיים",
    manufacturer: "Sika / גילאר",
    standardNorm: "ת״י 1536 לאיטום צמנטי, ת״י 5452 למי שתייה, EN 1504-2",
    packageWeightKg: 25,
    packageVolumeLabel: "ערכה 25 ק״ג (20 ק״ג אבקה + 5 ק״ג נוזל)",
    coverageKgPerSqm: 4.0,
    coverageSqmPerUnit: 6.25,
    dilutionRatio: "יחס ערבוב 4:1 (20 ק״ג אבקה ל-5 ק״ג נוזל פולימרי), ללא הוספת מים",
    dryingTime: "ייבוש למגע 30-60 דקות, בין שכבות 4-6 שעות, הצפה/מילוי מים לאחר 7 ימים",
    substratePrep: [
      "ניקוי התשתית מאבק, שומנים וכל גורם זר",
      "הרטבת התשתית במים במצב לח (SSD) ללא מים עומדים",
    ],
    applicationSteps: [
      "ערבוב מכני איטי של הנוזל והאבקה עד לקבלת עיסה אחידה",
      "יישום שכבה ראשונה בהברשה צולבת במברשת/מאלג'",
      "המתנה של 4-6 שעות ויישום שכבה שנייה בכיוון ניצב",
    ],
    safetyNotes: [
      "החומר מכיל צמנט, חובה לעבוד עם כפפות, משקפי מגן ומסכת נשימה",
      "אין ליישם בטמפרטורה מתחת ל-5°C או מעל 35°C",
    ],
    complementarySkus: [
      "סיקה לטקס SBR לרולקות (מק״ט 10702)",
      "סרט איטום סיקה סיל טייפ F (מק״ט 15700)",
    ],
    repFailurePreventionNotes: [
      "מניעת ייבוש מהיר בשמש ישירה",
      "חובה לבצע רולקות במפגשי קיר-רצפה עם סיקה לטקס SBR לפני מריחת ה-107 כדי למנוע סדקים במפגשים",
    ],
    repUpsellNotes: [
      "הצע תמיד מוסף סיקה לטקס SBR ליציקת רולקות וסרט סיל טייפ F לפינות",
    ],
    customerPitch:
      "מערכת איטום צמנטית דו-רכיבית גמישה המאושרת למי שתייה, אידיאלית למרפסות, חדרים רטובים ומאגרים.",
    objectionHandling:
      "חומרים חד-רכיביים זולים שמערבבים במים אינם מעניקים את הגמישות וההידבקות הכימית של רכיב פולימרי ייעודי שמגיע בערכה.",
    sourceFiles: [
      "דף מידע טכני 01 –7 סיל סיקה - גילאר",
      "שילוט",
      "דף מידע טכני סיל סיקה טופ – 107 - גילאר",
    ],
  },
  {
    sku: "15680",
    productName: "סיקפלקס FC11 לבן תרמיל SIKA",
    category: "איטום והדבקה גמישה",
    manufacturer: "Sika / גילאר",
    standardNorm: "ISO 11600 Class 25 HM, EN 15651-1/4",
    packageWeightKg: null,
    packageVolumeLabel: "תרמיל 300 מ״ל",
    coverageKgPerSqm: null,
    coverageSqmPerUnit: null,
    dilutionRatio: "מוכן לשימוש",
    dryingTime: "היווצרות קרום כ-50 דקות, התקשות בקצב 3 מ״מ ל-24 שעות",
    substratePrep: [
      "ניקוי יסודי של התפר או הסדק מאבק, לכלוך ושומנים",
      "מריחת פריימר Sika Primer-3N בתשתיות סופגות במידת הצורך",
    ],
    applicationSteps: [
      "חיתוך פיית התרמיל לפי רוחב המישק",
      "הזרקת החומר באקדח סיליקון במריחה רציפה ללא בועות אוויר",
      "החלקה במרית או אצבע טבולה במי סבון ניטרליים",
    ],
    safetyNotes: [
      "לעבוד באזור מאוורר",
      "להימנע ממגע בעור ובעיניים לפני ייבוש",
    ],
    complementarySkus: [
      "אקדח סיליקון מקצועי",
      "פריימר לסיקפלקס 3N (מק״ט 15709)",
      "מסקנטייפ Tesa 4435",
    ],
    repFailurePreventionNotes: [
      "על התשתית להיות יבשה ונקייה לחלוטין",
      "במישקים עמוקים חובה להכניס פרופיל גיבוי (קומפריבנד) כדי למנוע הידבקות תלת-צדדית",
    ],
    repUpsellNotes: [
      "הוסף אקדח סיליקון מקצועי ופריימר 3N לתשתיות בטון סופגות",
    ],
    customerPitch:
      "מסטיק פוליאוריטני רב-עוצמה המשלב איטום גמיש והדבקה חזקה במיוחד העמיד במי שתייה ותנאי חוץ.",
    objectionHandling:
      "סיליקון פשוט אינו מתאים לתפרי התפשטות או להדבקה קונסטרוקטיבית ויתנתק תחת תנודות המבנה.",
    sourceFiles: [
      "דף מידע טכני 11FC+ סיקפלקס - גילאר",
      "דף מידע טכני 11FC + סיקפלקס - א.ח.א.ב",
      "שילוט",
    ],
  },
  {
    sku: "15681",
    productName: "סיקפלקס FC11 אפור תרמיל SIK",
    category: "איטום והדבקה גמישה",
    manufacturer: "Sika / גילאר",
    standardNorm: "ISO 11600 Class 25 HM, EN 15651-1/4",
    packageWeightKg: null,
    packageVolumeLabel: "תרמיל 300 מ״ל",
    coverageKgPerSqm: null,
    coverageSqmPerUnit: null,
    dilutionRatio: "מוכן לשימוש",
    dryingTime: "היווצרות קרום כ-50 דקות, התקשות בקצב 3.5 מ״מ ל-24 שעות",
    substratePrep: [
      "ניקוי התפר/הסדק מאבק ושומן",
      "ייבוש המשטח לחלוטין",
    ],
    applicationSteps: [
      "הרכבת התרמיל באקדח הזרקה",
      "הזרקת המסטיק בצורה אחידה לתוך המישק",
      "החלקת הפוגה עם מי סבון",
    ],
    safetyNotes: [
      "התרחקות ממקור אש גלוי בעת יישום",
      "שימוש בכפפות עבודה",
    ],
    complementarySkus: ["אקדח סיליקון מקצועי", "פריימר Sika 3N"],
    repFailurePreventionNotes: [
      "אינו מתאים לתשתיות פוליאתילן, פוליפרופילן וביטומן גלוי",
    ],
    repUpsellNotes: [
      "הצע תרמילי ניקוי ופריימר 3N לעבודות בטון וסדקים חיצוניים",
    ],
    customerPitch:
      "מסטיק פוליאוריתני גמיש ואוטם בגוון אפור בטון, מושלם לסדקים בקירות, פנלים וחיבורים.",
    objectionHandling:
      "הגוון האפור מתמזג לחלוטין עם בטון וטיח וניתן גם לצביעה לאחר ייבוש.",
    sourceFiles: [
      "דף מידע טכני 11FC+ סיקפלקס - גילאר",
      "מילון לוגסטי :",
    ],
  },
  {
    sku: "15685",
    productName: "סיקפלקס FC11 לבן שרוול SIKA",
    category: "איטום והדבקה גמישה",
    manufacturer: "Sika / גילאר",
    standardNorm: "ISO 11600 Class 25 HM, EN 15651-1/4",
    packageWeightKg: null,
    packageVolumeLabel: "שרוול (נקניק) 600 מ״ל",
    coverageKgPerSqm: null,
    coverageSqmPerUnit: null,
    dilutionRatio: "מוכן לשימוש",
    dryingTime: "היווצרות קרום 50 דקות, ייבוש כ-3.5 מ״מ ליממה",
    substratePrep: [
      "הסרת לכלוך, אבק, שומנים וציפויים רופפים מהתפר",
      "ייבוש מלא של המשטחים",
    ],
    applicationSteps: [
      "חיתוך קצה הנקניק והשחלתו באקדח שרוולים ייעודי",
      "הזרקת החומר ברצף לתוך המישק",
      "החלקה ועיבוד הפינה לפני היווצרות קרום",
    ],
    safetyNotes: [
      "שמירה במקום מוצל וקריר",
      "עבודה עם ציוד מגן אישי",
    ],
    complementarySkus: ["אקדח שרוולים 600 מ״ל", "פיות חילוף לשרוול"],
    repFailurePreventionNotes: [
      "חובה להשתמש באקדח נקניקים ייעודי בעל בוכנה מתאימה",
    ],
    repUpsellNotes: [
      "הצע אקדח שרוולים מתאים ופיית חיתוך רחבה לעבודה מהירה",
    ],
    customerPitch:
      "אריזת חיסכון של 600 מ״ל לקבלנים ואנשי מקצוע, המעניקה פי 2 חומר במחיר משתלם בהרבה.",
    objectionHandling:
      "האריזה בשרוול מונעת פחת ופסולת פלסטיק קשיחה ומוזילה את העלות למטר אורך.",
    sourceFiles: ["דף מידע טכני 11FC+ סיקפלקס - גילאר", "שילוט"],
  },
  {
    sku: "15700",
    productName: "Sika SealTape F",
    category: "סרטי איטום וחיבורים",
    manufacturer: "Sika / גילאר",
    standardNorm: "תקן אירופי לאיטום חדרים רטובים",
    packageWeightKg: null,
    packageVolumeLabel: "גליל 10 מטר / 50 מטר (רוחב 120 מ״מ)",
    coverageKgPerSqm: null,
    coverageSqmPerUnit: null,
    dilutionRatio: "מוכן לשימוש",
    dryingTime: "בהתאם לחומר האיטום שבו מופעל (2-4 שעות)",
    substratePrep: [
      "ניקוי הפינה והרולקה מאבק ולכלוך",
      "מריחת שכבה ראשונה של חומר איטום צמנטי/פולימרי",
    ],
    applicationSteps: [
      "הנחת סרט האיטום במפגש קיר-רצפה או קיר-קיר על גבי השכבה הטרייה",
      "הידוק הסרט בעזרת מאלג' אל תוך החומר כדי שאריג העיגון ייספג בחומר האיטום",
      "כיסוי שולי הסרט בשכבת איטום שנייה תוך השארת החלק הגמיש במרכז",
    ],
    safetyNotes: [
      "אחסון בטמפרטורה של 5°C עד 30°C",
      "הגנה מקרינת UV ישירה לפני כיסוי",
    ],
    complementarySkus: [
      "סיקה טופ סיל 107 (מק״ט 10701)",
      "סיקה לסטיק 1K",
      "סיקפלקס 11FC",
    ],
    repFailurePreventionNotes: [
      "אין למרוח חומר קשיח מדי על מרכז הגישור האלסטי, ויש להבטיח חפיפה של 5 ס״מ בין סרטים",
    ],
    repUpsellNotes: [
      "חובה להציע סיל טייפ F לכל רוכש סיקה 107 בחדרים רטובים למניעת סדקים ברולקות",
    ],
    customerPitch:
      "סרט איטום אלסטי מיוחד לפינות ומפגשי קיר-רצפה המבטיח שהאיטום לא יפתח סדק בנקודות התנועה.",
    objectionHandling:
      "רוב הכשלים באיטום חדרים רטובים מתרחשים בפינות ובמפגשים – הסרט מונע את חזרת הקבלן לתיקונים יקרים.",
    sourceFiles: [
      "דף מידע טכני - סיקה סיל טייפ -F - גילאר",
      "from pathlib import Path",
    ],
  },
  {
    sku: "15721",
    productName: 'ווטרפלאג SIKA 5 ק"ג',
    category: "חומרי איטום וסתימה מהירה",
    manufacturer: "Sika / גילאר",
    standardNorm: "EN 1504-3",
    packageWeightKg: 5,
    packageVolumeLabel: "דלי / שק 5 ק״ג",
    coverageKgPerSqm: null,
    coverageSqmPerUnit: null,
    dilutionRatio: "כ-0.2 ליטר מים לכל 1 ק״ג אבקה (לישה קצרה ביד)",
    dryingTime: "התקשות מהירה תוך 2-3 דקות",
    substratePrep: [
      "חציבת הסדק/מוקד פריצת המים בצורת זנב סנונית (חריץ מורחב פנימה)",
      "סילוק חלקים רופפים וניקוי מים עומדים מוגזמים",
    ],
    applicationSteps: [
      "ערבוב כמות קטנה של אבקה ומים ביד (עם כפפה) למשך 30 שניות עד קבלת כדור בצק",
      "הדחקת כדור הווטרפלאג לתוך מוקד פריצת המים בלחץ חזק בעזרת היד/מרית",
      "החזקת הלחץ ברציפות במשך 2-3 דקות עד להתקשות מלאה ועצירה מוחלטת של המים",
    ],
    safetyNotes: [
      "החומר מתחמם בעת ההתקשרות (תגובה אקסותרמית), חובה לעבוד עם כפפות גומי עבות",
      "ערבב רק כמות שניתן ליישם בתוך דקה אחת",
    ],
    complementarySkus: [
      "סיקה טופ סיל 107",
      "כפפות עבודה עבות",
      "איזמל ופטיש חציבה",
    ],
    repFailurePreventionNotes: [
      "אם מנסים לערבב כמות גדולה בדלי החומר יתקשה בדלי לפני היישום! חובה לערבב חופנים קטנים ביד",
    ],
    repUpsellNotes: [
      "הצע תמיד חומר איטום צמנטי כמו סיקה 107 לכיסוי כל השטח לאחר סתימת הפיצוץ/הנזילה",
    ],
    customerPitch:
      "מלט הידראולי מהיר המתפשט ועוצר פריצות מים אקטיביות בלחץ בתוך 3 דקות בלבד!",
    objectionHandling:
      "מלט רגיל או שפכטל יישטפו מיד על ידי זרם המים בלחץ – הווטרפלאג מתפשט וננעל בתוך החור בתוך שניות.",
    sourceFiles: [
      "דף מידע טכני ( Thoro Waterplug ) ווטרפלג סיקה",
      "סיקה ווטרפלג® ( Thoro Waterplug) - גילאר Sika Israel",
    ],
  },
  {
    sku: "9882515",
    productName: 'סיקה לסטיק 560 25 ק"ג SIKA',
    category: "איטום גגות וממברנות נוזליות",
    manufacturer: "Sika / גילאר",
    standardNorm: "היתר תו ירוק, עמיד UV",
    packageWeightKg: 25,
    packageVolumeLabel: "פח / דלי 25 ק״ג",
    coverageKgPerSqm: 2.1,
    coverageSqmPerUnit: 11.9,
    dilutionRatio: "מוכן לשימוש, דילול 10% מים בשכבת יסוד בלבד",
    dryingTime: "ייבוש למגע כ-2-4 שעות, בין שכבות 6-12 שעות, ייבוש מלא 24 שעות",
    substratePrep: [
      "ניקוי הגג מאבק, שמנים, עלים ומים עומדים",
      "מריחת שכבת יסוד מדוללת ב-10% מים על גבי התשתית",
    ],
    applicationSteps: [
      "ערבוב קל של הדלי לפני היישום",
      "מריחת שכבה ראשונה ברולר או מברשת",
      "הנחת רשת שריון פוליאסטר במפגשים/סדקים במידת הצורך",
      "מריחת שכבה שנייה מוצלבת לאחר ייבוש השכבה הראשונה",
    ],
    safetyNotes: [
      "אין ליישם כאשר צפוי גשם ב-24 השעות הקרובות",
      "עבודה בטמפרטורת תשתית של 8°C עד 35°C",
    ],
    complementarySkus: [
      "רשת שריון פוליאסטר / אינטרגלס",
      "רולר צבע ארוך שיער",
      "סיקפלקס 11FC לסדקים",
    ],
    repFailurePreventionNotes: [
      "חובה לוודא שיש שיפועים תקינים בגג – החומר עמיד במים אך אינו מיועד למים עומדים מתמידים ללא ניקוז",
    ],
    repUpsellNotes: [
      "הצע רשת שריון לחיזוק רולקות וסדקים ואקדח סיקפלקס 11FC למילוי סדקים רחבים לפני האיטום",
    ],
    customerPitch:
      "ממברנה פוליאוריטנית-אקרילית מתקדמת בטכנולוגיית CET לאיטום והלבנת גגות, עמידה ב-UV ומורידה טמפרטורה.",
    objectionHandling:
      "בניגוד לחומרי אקריל פשוטים, טכנולוגיית CET הפוליאוריתנית מעניקה אלסטיות גבוהה ועמידות ממושכת בהרבה לשמש הישראלית.",
    sourceFiles: [
      "סיקה לסטיק 560 טיקסו - איטום גגות וחזיתות מבנים | גילאר Sika Israel",
      "הטקסט שהודבק",
    ],
  },
  {
    sku: "9882515_ALT",
    productName: 'סיקה לסטיק 688 פוליאוריטן-ביטומן 25 ק"ג',
    category: "איטום פוליאוריתני-ביטומני",
    manufacturer: "Sika / גילאר",
    standardNorm: "תקן איטום תת-קרקעי וחדרים רטובים",
    packageWeightKg: 25,
    packageVolumeLabel: "פח 25 ק״ג",
    coverageKgPerSqm: 2.0,
    coverageSqmPerUnit: 12.5,
    dilutionRatio: "מוכן לשימוש (ללא דילול)",
    dryingTime: "ייבוש למגע 4-6 שעות, ייבוש מלא 24 שעות",
    substratePrep: [
      "ניקוי יסודי של תשתיות הבטון מאבק ורופפים",
      "יישום פריימר ביטומני במידת הצורך לתשתיות מאובקות",
    ],
    applicationSteps: [
      "ערבוב החומר בדלי בעזרת בוחש מכני",
      "מריחת שכבה ראשונה במברשת, רולר או מאלג'",
      "מריחת שכבה שנייה לאחר ייבוש ראשוני של השכבה הראשונה",
    ],
    safetyNotes: [
      "החומר אינו עמיד בקרני UV ישירות – חובה לכיסוי/חיפוי",
      "הרחק ממקורות חום וניצוצות",
    ],
    complementarySkus: ["פריימר ביטומני", "בד גיאוטכני להגנה", "מאלג' / רולר"],
    repFailurePreventionNotes: [
      "אינו מיועד לחשיפה ישירה לשמש! חובה לכסות בריצוף, מילוי אדמה או שכבת הגנה",
    ],
    repUpsellNotes: [
      "הצע בד גיאוטכני להגנה לפני מילוי סומסום/חול ופריימר ביטומני להכנת התשתית",
    ],
    customerPitch:
      "ממברנת איטום משחתית עוצמתית על בסיס פוליאוריטן-ביטומן לאיטום מוחלט של חדרים רטובים, מרפסות ומרתפים.",
    objectionHandling:
      "השילוב של פוליאוריטן עם ביטומן מעניק אלסטיות יוצאת דופן וגמישות גישור סדקים מעולה מתחת לריצוף.",
    sourceFiles: [
      "פתרונות איטום ובניה מתקדמים - גילאר Sika Israel",
      "מערכות לאיטום והדבקה בחדרים רטובים מקצוענים בוחרים SIKA - גילאר",
    ],
  },
  {
    sku: "24810",
    productName: "בוטילי לבד 10 10 מ.א.",
    category: "סרטי איטום וסרטים בוטיליים",
    manufacturer: "ח. סבן / הרקולס",
    standardNorm: "תקן אירופי לאיטום תפרים",
    packageWeightKg: 1.2,
    packageVolumeLabel: "גליל 10 מטר רץ (רוחב 100 מ״מ)",
    coverageKgPerSqm: null,
    coverageSqmPerUnit: 10.0,
    dilutionRatio: "מוכן לשימוש (הדבקה עצמית קרה)",
    dryingTime: "הידבקות מיידית בלחץ",
    substratePrep: [
      "ניקוי מלא של התשתית מאבק, שומן ולחות",
      "ייבוש המשטח לפני ההדבקה",
    ],
    applicationSteps: [
      "קילוף סרט הגנת הסיליקון מגב הבוטיל",
      "הצמדת הסרט למפגש קיר-רצפה או התפר",
      "הידוק חזק ברולר גומי, ומריחת חומר איטום צמנטי/משחתי על גבי צד הלבד הפעיל",
    ],
    safetyNotes: ["אחסון במקום מוצל מתחת ל-30°C"],
    complementarySkus: [
      "איטום צמנטי אלסטוסיל SE980 / סיקה 107",
      "רולר הידוק גומי",
    ],
    repFailurePreventionNotes: [
      "גב הלבד הלבן מיועד לכך שחומר האיטום/הדבק יידבק אליו באופן מלא – אין להפוך את הסרט!",
    ],
    repUpsellNotes: [
      "הצע רולר הידוק ידני מגומי וחומר איטום צמנטי תואם למריחה על הלבד",
    ],
    customerPitch:
      "סרט איטום בוטילי דביק מעצמו עם גב לבד פליס מיוחד המאפשר למרוח עליו חומר איטום ודבק קרמיקה ישירות.",
    objectionHandling:
      "סרט הדבקה רגיל נפרד מחומרי איטום צמנטיים, בעוד שגב הלבד של הבוטילי הופך לחלק בלתי נפרד ממערכת האיטום.",
    sourceFiles: ["מילון לוגסטי :", "שילוט"],
  },
  {
    sku: "24820",
    productName: "בוטילי אלומ' 10 10 מ.א.",
    category: "סרטי איטום וסרטים בוטיליים",
    manufacturer: "ח. סבן / הרקולס",
    standardNorm: "תקן סרטי איטום בוטיליים עמידי UV",
    packageWeightKg: 1.1,
    packageVolumeLabel: "גליל 10 מטר רץ (רוחב 100 מ״מ)",
    coverageKgPerSqm: null,
    coverageSqmPerUnit: 10.0,
    dilutionRatio: "מוכן לשימוש (הדבקה עצמית קרה)",
    dryingTime: "אטימה מיידית במגע",
    substratePrep: [
      "ניקוי פח, גג, מרזב או רעף מחלודה, אבק ושומנים",
      "מריחת פריימר ביטומני בתשתיות מאובקות מאוד",
    ],
    applicationSteps: [
      "קילוף הנייר המגן מגב הבוטיל",
      "הצמדה מדויקת לאורך הסדק/תפר בפח או ברעף",
      "הידוק חזק ברולר לחץ כדי למנוע בועות אוויר",
    ],
    safetyNotes: [
      "להימנע ממגע ישיר של הבוטיל הדביק עם עיניים או עור חשוף",
      "אחסון בצל",
    ],
    complementarySkus: ["רולר הידוק גומי", "פריימר ביטומני K1"],
    repFailurePreventionNotes: [
      "חובה להדק היטב ברולר – בועות אוויר שנשארות מתחת לאלומיניום יתרחבו בחום השמש ויגרמו לדליפה",
    ],
    repUpsellNotes: [
      "הצע רולר הידוק גומי קטן וסמרטוט ניקוי להכנת הפח/המרזב",
    ],
    customerPitch:
      "סרט איטום בוטילי קל להדבקה עם ציפוי רדיד אלומיניום עמיד UV לאיטום מיידי של גגות פח, מרזבים ורעפים.",
    objectionHandling:
      "אינו דורש הלחמה באש או חימום – מנקים, מקלפים ומדביקים תוך שניות.",
    sourceFiles: ["מילון לוגסטי :", "שילוט"],
  },
  {
    sku: "14980",
    productName: 'אלסטוסיל לבן 25 ק"ג SE980',
    category: "חומרי איטום צמנטיים",
    manufacturer: "תרמוקיר / SAKRET",
    standardNorm: "ת״י 6422, ת״י 5452 למי שתייה, תו ירוק, EPD",
    packageWeightKg: 25,
    packageVolumeLabel: "שק 25 ק״ג",
    coverageKgPerSqm: 3.0,
    coverageSqmPerUnit: 8.33,
    dilutionRatio: "כ-8 ליטר מים לשק 25 ק״ג (תערובת חד-רכיבית מוכנה)",
    dryingTime: "ייבוש בין שכבות 4-6 שעות, ייבוש סופי 3 ימים",
    substratePrep: [
      "ניקוי התשתית מאבק, מלחים ושומנים",
      "הרטבת המשטח במים נקיים לדרגת לח (SSD) לפני המריחה",
    ],
    applicationSteps: [
      "שפיכת 8 ליטר מים לכלי נקי והוספת האבקה באיטיות תוך ערבוב מכני",
      "המתנה של 5 דקות וערבוב קצר נוסף",
      "מריחת שכבה ראשונה במברשת/מאלג', והמתנה לייבוש",
      "מריחת שכבה שנייה בכיוון מוצלב (עובי כולל כ-2 מ״מ)",
    ],
    safetyNotes: [
      "מכיל צמנט - עבודה עם כפפות ומסכת אבק",
      "אחסון במקום יבש ומוצל",
    ],
    complementarySkus: [
      "סרט איטום בוטילי לבד (מק״ט 24810)",
      "פינת איטום SAKRET SE 947",
      "דבק פלסטומר AD 603",
    ],
    repFailurePreventionNotes: [
      "חובה להקפיד על אשפרה בהתזת מים עדינה אם מיושם בתנאי חום ויובש מוגברים",
    ],
    repUpsellNotes: [
      "הצע סרט איטום בוטילי לבד לפינות ודבק אריחים גמיש AD 603 להדבקת האריחים ישירות מעליו",
    ],
    customerPitch:
      "איטום צמנטי גמיש חד-רכיבי בתוספת מים בלבד, מאושר למי שתייה, בריכות שחייה וחדרים רטובים.",
    objectionHandling:
      "חוסך סחיבת ג'ריקנים של נוזל פולימרי – מקבלים את כל הפולימרים היבשים כבר בתוך השק ומוסיפים רק מים בברז.",
    sourceFiles: [
      "תרמוקיר 980 SE (אלסטוסיל)",
      "מוצרי תרמוקיר - Termokir",
      "שילוט",
    ],
  },
  {
    sku: "983-888",
    productName: "פוליגג 450",
    category: "ציפויים אקריליים לאיטום גגות",
    manufacturer: "טמבור",
    standardNorm: "ת״י לאיטום אקרילי אלסטומרי",
    packageWeightKg: 20,
    packageVolumeLabel: "פח / דלי 20 ק״ג",
    coverageKgPerSqm: 2.5,
    coverageSqmPerUnit: 8.0,
    dilutionRatio: "מוכן לשימוש (דילול 10% מים לשכבת יסוד בלבד)",
    dryingTime: "ייבוש למגע 2-4 שעות, בין שכבות 8-12 שעות, ייבוש מלא 24 שעות",
    substratePrep: [
      "ניקוי הגג מאבק, פיח ושמנים",
      "תיקון סדקים רחבים ואיטום רולקות במידת הצורך",
    ],
    applicationSteps: [
      "יישום שכבת יסוד מדוללת ב-10% מים",
      "מריחת שכבה ראשונה של פוליגג 450 ברולר או מברשת",
      "מריחת שכבה שנייה מוצלבת לקבלת עובי איטום מלא ורציף",
    ],
    safetyNotes: [
      "אין ליישם לפני גשם צפוי ב-48 השעות הקרובות",
      "עבודה בתנאי אוורור",
    ],
    complementarySkus: [
      "רשת שריון לגגות",
      "רולר צבע ארוך שיער",
      "מסטאפ / סיקפלקס לסדקים",
    ],
    repFailurePreventionNotes: [
      "אינו מיועד לגגות מוצפים ללא ניקוז! חובה לוודא שיפועים תקינים להרחקת מים",
    ],
    repUpsellNotes: [
      "הצע רשת שריון לחיזוק הגג ומברשת רולר רחבה לעבודה מהירה",
    ],
    customerPitch:
      "ציפוי אקרילי לבן מועשר בסיבי שריון לאיטום והלבנת גגות, המוריד את הטמפרטורה בתוך הבית.",
    objectionHandling:
      "שילוב סיבי השריון בגוף החומר מעניק לו חוזק מכאני מוגבר ומונע סדקים הנגרמים מהתפשטות החום.",
    sourceFiles: ["קטלוג המוצרים - טמבור"],
  },
  {
    sku: "997-019",
    productName: "גום סטאר 140",
    category: "חומרי איטום ביטומניים",
    manufacturer: "טמבור",
    standardNorm: "תקן איטום ביטומני מריחה קרה",
    packageWeightKg: 18,
    packageVolumeLabel: "פח 18 ק״ג",
    coverageKgPerSqm: 3.0,
    coverageSqmPerUnit: 6.0,
    dilutionRatio: "מוכן לשימוש (דילול 10%-15% במים לשכבת יסוד)",
    dryingTime: "ייבוש בין שכבות 6-8 שעות, ייבוש סופי 24-48 שעות",
    substratePrep: [
      "ניקוי יסודי של תשתיות הבטון מאבק, טיח משוחרר ושומן",
      "מריחת פריימר סטאר למשחות ביטומניות",
    ],
    applicationSteps: [
      "מריחת שכבת יסוד מדוללת",
      "מריחת שכבה ראשונה של גום סטאר 140 במגב או מברשת זפת",
      "מריחת שכבה שנייה מוצלבת לאחר ייבוש",
    ],
    safetyNotes: [
      "אינו עמיד בקרני UV - חובה לכיסוי/חיפוי בתוך 14 יום",
      "לשטוף כלים במים מיד בסיום",
    ],
    complementarySkus: [
      "פריימר סטאר למשחות ביטומניות (מק״ט 983-913)",
      "מברשת זפת / מגב",
    ],
    repFailurePreventionNotes: [
      "חובה למרוח פריימר ביטומני מקשר על תשתית בטון מאובקת לפני מריחת המשחה הביטומנית",
    ],
    repUpsellNotes: [
      "הצע פריימר סטאר למשחות ומברשת זפת ייעודית למריחה נוחה",
    ],
    customerPitch:
      "משחה ביטומנית-אלסטומרית במריחה קרה, בעלת גמישות ואטימות מעולה לאיטום קירות מרתף, קורות יסוד וחדרים רטובים.",
    objectionHandling:
      "אינה דורשת חימום או ריתוך באש גלויה – בטוחה ופשוטה ליישום באתר.",
    sourceFiles: ["קטלוג המוצרים - טמבור"],
  },
  {
    sku: "983-72X",
    productName: "הידרוסיל פלקס 100 חד-רכיבי",
    category: "חומרי איטום צמנטיים",
    manufacturer: "טמבור",
    standardNorm: "ת״י 6422 לחומרי איטום צמנטיים",
    packageWeightKg: 20,
    packageVolumeLabel: "שק 20 ק״ג",
    coverageKgPerSqm: 2.0,
    coverageSqmPerUnit: 10.0,
    dilutionRatio: "כ-5-6 ליטר מים לשק 20 ק״ג",
    dryingTime: "ייבוש בין שכבות 3-5 שעות, ייבוש סופי 3 ימים",
    substratePrep: [
      "סילוק חלקים רופפים, אבק ושומן ממערכת הבטון/בלוקים",
      "הרטבת התשתית במים נקיים לדרגת לח",
    ],
    applicationSteps: [
      "ערבוב מכני של האבקה במים עד לקבלת עיסה משחתית אחידה",
      "מריחת שכבה ראשונה במברשת/מאלג' חלק",
      "מריחת שכבה שנייה בכיוון מוצלב לקבלת עובי 2 מ״מ",
    ],
    safetyNotes: ["עבודה עם כפפות ומסכת הגנה מאבק צמנט"],
    complementarySkus: [
      "סרט איטום בוטילי / אלסטי",
      "דבק קרמיקה גמיש 851 C1TES1",
    ],
    repFailurePreventionNotes: [
      "אין ליישם על תשתית יבשה לחלוטין – הרטבת התשתית מונעת ספיגת מים מהירה מהחומר ומבטיחה ייבוש תקין",
    ],
    repUpsellNotes: [
      "הצע דבק קרמיקה גמיש 851 של טמבור להדבקת אריחים ישירות מעל שכבת האיטום",
    ],
    customerPitch:
      "איטום צמנטי חד-רכיבי גמיש במיוחד מבית טמבור לאיטום קירות ורצפות בבטון, טיח ובלוקים.",
    objectionHandling:
      "מעניק כיסוי גמיש ואטום בערבוב מים בלבד, ללא צורך במדידת נוזלים פולימריים יקרים.",
    sourceFiles: ["קטלוג המוצרים - טמבור"],
  },
  {
    sku: "9877681",
    productName: "ביטום פיקס K1 ביטומני פח",
    category: "חומרי איטום ביטומניים",
    manufacturer: "ביטום / כרמית מיסטר פיקס",
    standardNorm: "ת״י לאיטום ביטומני קר",
    packageWeightKg: 18,
    packageVolumeLabel: "פח 18 ק״ג",
    coverageKgPerSqm: 2.5,
    coverageSqmPerUnit: 7.2,
    dilutionRatio: "מוכן לשימוש (ללא דילול)",
    dryingTime: "ייבוש בין שכבות 6-8 שעות, ייבוש מלא 24 שעות",
    substratePrep: [
      "ניקוי התשתית מאבק, שמנים ורופפים",
      "יישום פריימר ביטומני בתשתיות צמנטיות סופגות",
    ],
    applicationSteps: [
      "ערבוב פח הביטום פיקס K1",
      "מריחת שכבה ראשונה במברשת זפת או מגב",
      "מריחת שכבה שנייה מוצלבת לאחר ייבוש הראשונה",
    ],
    safetyNotes: [
      "אין ליישם בחשיפה ישירה לשמש ללא כיסוי",
      "אחסון במקום מוצל",
    ],
    complementarySkus: [
      "פריימר ביטומני",
      "מברשת זפת",
      "שק בלה פינוי פסולת",
    ],
    repFailurePreventionNotes: [
      "אינו עמיד ב-UV – חובה לכסות בריצוף, אדמה או לוחות הגנה בתוך זמן קצר",
    ],
    repUpsellNotes: ["הצע פריימר ביטומני להכנת השטח ומברשת זפת רחבה"],
    customerPitch:
      "מסטיק ביטומני אלסטומרי מוכן למריחה קרה לאיטום יסודות, קורות קשר וקירות מרתף תת-קרקעיים.",
    objectionHandling:
      "נוח ומהיר מאוד ליישום במברשת או מגב, ללא סכנת אש גלויה של יריעות ביטומניות במקומות צפופים.",
    sourceFiles: ["מילון לוגסטי :", "שילוט"],
  },
  {
    sku: "9870875",
    productName: "סיליקון שקוף SE963 SAKRET",
    category: "מסטיקים וסיליקונים לאיטום",
    manufacturer: "תרמוקיר / SAKRET",
    standardNorm: "ISO 11600 F&G-25LM",
    packageWeightKg: 0.4,
    packageVolumeLabel: "תרמיל 310 מ״ל",
    coverageKgPerSqm: null,
    coverageSqmPerUnit: 10.0,
    dilutionRatio: "מוכן לשימוש",
    dryingTime: "זמן היווצרות קרום כ-15 דקות, ייבוש סופי 24-48 שעות",
    substratePrep: [
      "ניקוי המישק מאבק, שומן, סבון ושאריות סיליקון ישן",
      "ייבוש מלא של האזור",
    ],
    applicationSteps: [
      "חיתוך פיית התרמיל בזווית",
      "הזרקת הסיליקון באקדח בצורה רציפה לתוך המישק",
      "החלקה באצבע או שפכטל ייעודי טבול במי סבון ניטרליים",
    ],
    safetyNotes: [
      "אוורור האזור בעת היישום",
      "הרחק מהישג ידם של ילדים",
    ],
    complementarySkus: [
      "אקדח סיליקון מקצועי",
      "מסקנטייפ Tesa 4435",
      "תרסיס ניקוי G200",
    ],
    repFailurePreventionNotes: [
      "חובה לנקות לחלוטין שאריות סבון ושומן – סיליקון לא יידבק למשטח רטוב או שומני!",
    ],
    repUpsellNotes: [
      "הצע אקדח סיליקון איכותי ומסקינג טייפ ליצירת קווים חדים ומדויקים סביב הכיור/אמבטיה",
    ],
    customerPitch:
      "סיליקון סניטרי ניטרלי שקוף בתוספת קטליזטור נגד עובש ופטריות, מיועד לאיטום כיורים, אמבטיות ומקלחונים.",
    objectionHandling:
      "סיליקון חומצי זול מצהיב ומתכסה עובש שחור בתוך חודשים – SE 963 מכיל מונעי פטרת ומחזיק לאורך שנים.",
    sourceFiles: ["מוצרי תרמוקיר - Termokir", "שילוט"],
  },
  {
    sku: "15660_ALT",
    productName: "סיקה סיל C ניטרלי",
    category: "מסטיקים וסיליקונים לאיטום",
    manufacturer: "Sika / גילאר",
    standardNorm: "תקן סיליקון סניטרי ניטרלי",
    packageWeightKg: 0.4,
    packageVolumeLabel: "תרמיל 300 מ״ל",
    coverageKgPerSqm: null,
    coverageSqmPerUnit: 10.0,
    dilutionRatio: "מוכן לשימוש",
    dryingTime: "היווצרות קרום 10-15 דקות, ייבוש סופי 24-48 שעות",
    substratePrep: [
      "סילוק שומנים, לכלוך וסיליקון ישן",
      "ייבוש מלא של הפוגה",
    ],
    applicationSteps: [
      "הזרקת הסיליקון באקדח לחיבור קיר-רצפה או סביב האגן",
      "החלקה במרית סניטרית",
    ],
    safetyNotes: ["אוורור נאות בעת היישום"],
    complementarySkus: ["אקדח סיליקון", "רובה אפוקסית/אקרילית סיקה"],
    repFailurePreventionNotes: [
      "אינו גורם לקורוזיה במתכות או להכתמת שיש ואבן מפני שהוא ניטרלי (ללא חומצה אצטית)",
    ],
    repUpsellNotes: [
      "הצע אקדח סיליקון ומסקינג טייפ להגנה על האריחים בעת ההחלקה",
    ],
    customerPitch:
      "סיליקון ניטרלי מקצועי לשימושים סניטריים, עמיד בפטריות ועובש, מושלם למפגש אריחים, אמבטיות ומקלחונים.",
    objectionHandling: "אינו פולט ריח חומץ חריף ואינו תוקף מתכות או מראות.",
    sourceFiles: [
      "מערכות לאיטום והדבקה בחדרים רטובים מקצוענים בוחרים SIKA - גילאר",
      "דף מידע טכני 01 –7 סיל סיקה - גילאר",
    ],
  },
  {
    sku: "15706",
    productName: "סיקה PRO3 אפור שרוול ML600",
    category: "מסטיקים פוליאוריתניים לתפרים כבדים",
    manufacturer: "Sika / גילאר",
    standardNorm: "ISO 11600 F 25 LM, EN 15651-4 לתפרי רצפות",
    packageWeightKg: 0.8,
    packageVolumeLabel: "שרוול (נקניק) 600 מ״ל",
    coverageKgPerSqm: null,
    coverageSqmPerUnit: 20.0,
    dilutionRatio: "מוכן לשימוש",
    dryingTime: "יוצר קרום ב-60 דקות, התקשות 3.5 מ״מ ליום",
    substratePrep: [
      "חריצת התפר וניקוי מאבק, מים ושמנים",
      "הכנסת פרופיל גיבוי (קומפריבנד) לעומק התפר",
      "מריחת פריימר Sika Primer-3N",
    ],
    applicationSteps: [
      "הזרקה באקדח שרוולים מקצועי במילוי מלא של התפר",
      "החלקה במרית ייעודית",
    ],
    safetyNotes: ["ציוד מגן אישי ואוורור בעת העבודה"],
    complementarySkus: [
      "אקדח שרוולים 600 מ״ל",
      "פריימר Sika 3N",
      "פרופיל גיבוי ספוגי",
    ],
    repFailurePreventionNotes: [
      "חובה להשתמש בפריימר 3N ברצפות בטון החשופות למים/כימיקלים לקבלת הידבקות מלאה",
    ],
    repUpsellNotes: ["הצע פריימר 3N ואקדח נקניקים מקצועי מבוסס בוכנה"],
    customerPitch:
      "מסטיק פוליאוריתני עמיד שחיקה וכימיקלים לאיטום תפרי התפשטות ברצפות תעשייתיות, חניונים ומתקני מים.",
    objectionHandling:
      "מפתח עמידות מכאנית וכימית גבוהה בהרבה ממסטיקים רגילים ואינו נשחק מתנועת מלגזות ורכבים.",
    sourceFiles: ["מילון לוגסטי :", "שילוט"],
  },
  {
    sku: "15699",
    productName: 'מולטיסיל 10 ס"מ SIKA 10מ.א',
    category: "סרטי איטום ביטומניים",
    manufacturer: "Sika / גילאר",
    standardNorm: "תקן אירופי לסרטי איטום בגגות",
    packageWeightKg: 1.2,
    packageVolumeLabel: "גליל 10 מטר (רוחב 10 ס״מ)",
    coverageKgPerSqm: null,
    coverageSqmPerUnit: 10.0,
    dilutionRatio: "מוכן לשימוש (קלף והדבק)",
    dryingTime: "אטימה מיידית במגע",
    substratePrep: [
      "ניקוי התשתית מאבק, חלודה וסילוק חלקים רופפים",
      "מריחת פריימר ביטומני בתשתיות צמנטיות מאובקות",
    ],
    applicationSteps: [
      "קילוף סרט הסיליקון המגן מגב הבוטיל/ביטום",
      "הצמדת הסרט לאורך התפר/הסדק",
      "הידוק חזק ברולר לחץ למניעת בועות",
    ],
    safetyNotes: ["אחסון במקום יבש ומוצל"],
    complementarySkus: ["רולר הידוק גומי", "פריימר ביטומני"],
    repFailurePreventionNotes: [
      "בטמפרטורות קור נמוכות מומלץ לחמם מעט באוויר חם לשיפור ההידבקות המיידית",
    ],
    repUpsellNotes: ["הצע רולר הידוק גומי קטן להדבקה הרמטית ללא בועות"],
    customerPitch:
      "סרט איטום ביטומני בהדבקה עצמית עם ציפוי אלומיניום עמיד UV, לאיטום מהיר של מרזבים, חיבורי פח וסדקים בגג.",
    objectionHandling:
      "פתרון איטום חירום מושלם שאינו דורש מבער אש, מברשות או זמן ייבוש.",
    sourceFiles: ["מילון לוגסטי :", "שילוט"],
  },
  {
    sku: "983-038",
    productName: "פוליגג משוריין",
    category: "ציפויים אקריליים לאיטום גגות",
    manufacturer: "טמבור",
    standardNorm: "ת״י לאיטום אקרילי אלסטומרי משוריין",
    packageWeightKg: 20,
    packageVolumeLabel: "פח / דלי 20 ק״ג",
    coverageKgPerSqm: 2.5,
    coverageSqmPerUnit: 8.0,
    dilutionRatio: "מוכן לשימוש (דילול 10% מים לשכבת יסוד)",
    dryingTime: "ייבוש למגע 2-4 שעות, בין שכבות 8-12 שעות",
    substratePrep: [
      "ניקוי יסודי של הגג מאבק, פיח ושמנים",
      "הורקת מים עומדים וייבוש הגג",
    ],
    applicationSteps: [
      "מריחת שכבת יסוד מדוללת ב-10% מים",
      "מריחת שכבה ראשונה ברולר/מברשת",
      "מריחת שכבה שנייה מוצלבת לאחר ייבוש",
    ],
    safetyNotes: ["אין ליישם ביום גשום או כשיש צפי לגשם ב-48 שעות"],
    complementarySkus: ["רולר ארוך שיער", "סיקפלקס 11FC לסדקים"],
    repFailurePreventionNotes: [
      "חובה להקפיד על עובי שכבות מומלץ (2.5 ק״ג למ״ר סה״כ) לקבלת איטום משוריין אפקטיבי",
    ],
    repUpsellNotes: [
      "הצע רולר צבע מקצועי ומורחב ומסטיק סיקפלקס 11FC לאיטום רולקות וסדקים סביב דודים וקולטים",
    ],
    customerPitch:
      "ציפוי אקרילי לבן משוריין לאיטום והלבנת גגות, המספק הגנה הידראולית גבוהה והורדת טמפרטורת המבנה בקיץ.",
    objectionHandling:
      "שכבת השריון המובנית מעניקה עמידות משופרת בפני סדקים קטנים ופגיעות מכאניות קלות בגג.",
    sourceFiles: ["קטלוג המוצרים - טמבור"],
  },
]

const SKU_ALIASES: Record<string, string> = {
  "sika-107-set": "10701",
  "sika-11fc-grey": "15681",
  "15660": "15660_alt",
}

const TOKEN_NORMALIZE_RE = /["״׳?!.,:;()/\\-]+/g

function tokenizeQuery(text: string): string[] {
  return text
    .toLowerCase()
    .replace(TOKEN_NORMALIZE_RE, " ")
    .split(/\s+/)
    .map((t) => t.trim())
    .filter((t) => t.length >= 2 || /^\d+$/.test(t))
}

export function findNotebookLmKnowledgeBySkuOrName(
  sku?: string,
  productName?: string
): NotebookLmProductKnowledge | null {
  const cleanSku = (sku || "").trim().toLowerCase()
  const mappedAlias = cleanSku ? SKU_ALIASES[cleanSku] : undefined

  if (cleanSku) {
    const exact = NOTEBOOKLM_KNOWLEDGE_BASE.find(
      (entry) =>
        entry.sku.toLowerCase() === cleanSku ||
        (mappedAlias && entry.sku.toLowerCase() === mappedAlias)
    )
    if (exact) return exact
  }

  const cleanName = (productName || "").trim().toLowerCase()
  if (cleanName) {
    const nameTokens = tokenizeQuery(cleanName)
    let best: { entry: NotebookLmProductKnowledge; score: number } | null = null
    for (const entry of NOTEBOOKLM_KNOWLEDGE_BASE) {
      const hay = `${entry.productName} ${entry.manufacturer || ""}`.toLowerCase()
      let score = 0
      if (hay.includes(cleanName) || cleanName.includes(entry.productName.toLowerCase())) {
        score += 100
      }
      for (const tok of nameTokens) {
        if (hay.includes(tok)) {
          score += /^\d+$/.test(tok) ? 35 : 15
        }
      }
      if (score >= 45 && (!best || score > best.score)) {
        best = { entry, score }
      }
    }
    if (best) return best.entry
  }

  return null
}

export function searchNotebookLmKnowledge(
  query: string,
  limit = 4
): NotebookLmProductKnowledge[] {
  const cleanQuery = (query || "").trim().toLowerCase()
  if (!cleanQuery) return []

  const tokens = tokenizeQuery(cleanQuery)
  if (tokens.length === 0) return []

  const scored: Array<{ entry: NotebookLmProductKnowledge; score: number }> = []

  for (const entry of NOTEBOOKLM_KNOWLEDGE_BASE) {
    const skuLow = entry.sku.toLowerCase()
    const nameLow = entry.productName.toLowerCase()
    const haystack = [
      entry.sku,
      entry.productName,
      entry.category,
      entry.manufacturer || "",
      entry.standardNorm || "",
      entry.customerPitch || "",
      entry.objectionHandling || "",
      ...(entry.complementarySkus || []),
      ...(entry.repFailurePreventionNotes || []),
      ...(entry.repUpsellNotes || []),
    ]
      .join(" ")
      .toLowerCase()

    let score = 0
    if (skuLow === cleanQuery || cleanQuery.includes(skuLow)) score += 120
    if (nameLow.includes(cleanQuery)) score += 90

    for (const tok of tokens) {
      if (skuLow === tok) score += 100
      else if (nameLow.includes(tok)) score += /^\d+$/.test(tok) ? 45 : 30
      else if (haystack.includes(tok)) score += 12
    }

    if (score >= 24) {
      scored.push({ entry, score })
    }
  }

  return scored
    .sort((a, b) => b.score - a.score)
    .slice(0, limit)
    .map((x) => x.entry)
}

export function toEnrichedTechnicalSpec(
  entry: NotebookLmProductKnowledge,
  overrideSku?: string,
  overrideName?: string
): EnrichedTechnicalSpec {
  const repUpsellNotes = [...(entry.repUpsellNotes || [])]
  if (entry.complementarySkus && entry.complementarySkus.length > 0) {
    repUpsellNotes.push(`מוצרים משלימים מומלצים: ${entry.complementarySkus.join(" · ")}`)
  }
  if (entry.customerPitch) {
    repUpsellNotes.push(`משפט מכירה ללקוח: ${entry.customerPitch}`)
  }

  const repFailurePreventionNotes = [...(entry.repFailurePreventionNotes || [])]
  if (entry.objectionHandling) {
    repFailurePreventionNotes.push(`מענה להתנגדות מחיר/חלופה: ${entry.objectionHandling}`)
  }

  return {
    sku: overrideSku || entry.sku,
    productName: overrideName || entry.productName,
    manufacturer: entry.manufacturer,
    standardNorm: entry.standardNorm,
    packageWeightKg: entry.packageWeightKg ?? undefined,
    packageVolumeLabel: entry.packageVolumeLabel,
    coverageKgPerSqm: entry.coverageKgPerSqm ?? undefined,
    coverageSqmPerUnit: entry.coverageSqmPerUnit ?? undefined,
    dilutionRatio: entry.dilutionRatio,
    dryingTime: entry.dryingTime,
    substratePrep: entry.substratePrep,
    applicationSteps: entry.applicationSteps,
    safetyNotes: entry.safetyNotes,
    repUpsellNotes,
    repFailurePreventionNotes,
    source: "fast_cache",
    approvedByRep: true,
    approvedByName: "מאגר הידע המאומת של סבן (NotebookLM)",
    updatedAt: new Date().toISOString(),
  }
}

export function notebookLmToLogisticsItem(
  entry: NotebookLmProductKnowledge
): SheetLogisticsItem {
  const keywords = [
    entry.sku,
    entry.productName,
    entry.category,
    entry.manufacturer || "",
    entry.standardNorm || "",
    entry.customerPitch || "",
    ...(entry.complementarySkus || []),
  ]
    .filter(Boolean)
    .join(" ")

  const techParts = [
    entry.customerPitch,
    entry.coverageKgPerSqm ? `צריכה: ${entry.coverageKgPerSqm} ק״ג/מ״ר` : null,
    entry.coverageSqmPerUnit ? `כיסוי ליחידה: ${entry.coverageSqmPerUnit} מ״ר` : null,
    entry.dilutionRatio ? `יחס ערבוב/דילול: ${entry.dilutionRatio}` : null,
    entry.dryingTime ? `זמני ייבוש: ${entry.dryingTime}` : null,
  ].filter(Boolean)

  return {
    sku: entry.sku,
    name: entry.productName,
    category: entry.category,
    unit: entry.packageVolumeLabel || "יח׳",
    keywords,
    deposits: "ללא",
    weightKg: entry.packageWeightKg ?? null,
    warehouse: "סניף כפר ברא",
    driver: "חצר המכר",
    listPrice: null,
    discountPercent: null,
    netPrice: null,
    netPriceBeforeVat: null,
    technicalInfo: techParts.join(" · "),
  }
}
