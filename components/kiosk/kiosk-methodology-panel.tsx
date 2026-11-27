"use client"

import React from "react"
import { BookOpen, Calculator, CheckCircle2, Database, Layers, RefreshCw } from "lucide-react"

const METHODOLOGY_LAYERS = [
  {
    step: "01",
    title: "מקור אמת יחיד למלאי ולטכנולוגיה (Single Source of Truth)",
    icon: Database,
    description:
      "כל מק״ט, מחיר, משקל, תמונה, סרטון וקישור מפרט יצרן מנוהל ישירות בטבלה מרכזית אחת (מילון_לוגיסטי) — כך שאין פער בין הקטלוג, הקיוסק, נציג הדלפק ומערכת ההזמנות.",
    bullets: [
      "איחוד שדות סלנג ומילות מפתח של קבלנים עם השם הרשמי בקומקס.",
      "הצמדת techUrl מאומת של היצרן ומניעת המצאת נתונים שאינם קיימים.",
    ],
  },
  {
    step: "02",
    title: "טקסונומיה של בעיה -> מערכת מוצרים מלאה",
    icon: Layers,
    description:
      "לא בונים מאגר ידע לפי שמות מוצרים בלבד, אלא לפי תרחישי עבודה בשטח (איטום גג לפני החורף, הדבקת פורצלן בחדרים רטובים, מחיצת גבס) כדי להבטיח פתרון מערכתי שלם.",
    bullets: [
      "קישור אוטומטי ממוצר ראשי למוצרים משלימים הכרחיים (פריימר, רשת, ברגים, רובה).",
      "מניעת כשלי ביצוע והחזרות סחורה הודות להתאמה מוקדמת של מערכת שלמה.",
    ],
  },
  {
    step: "03",
    title: "מנוע כמויות דטרמיניסטי למ״ר + תוספת פחת",
    icon: Calculator,
    description:
      "המרת מפרט צריכה יצרני (ק״ג למ״ר או מ״ר ליחידה) לחישוב מיידי לפי שטח העבודה, מספר השכבות ומקדם פחת תקני — הן למוצר הראשי והן למשלימים.",
    bullets: [
      "חישוב ברור של אריזות ושקים שלמים לעגלה ללא ניחושים בדלפק.",
      "שקיפות מלאה ללקוח הקצה בין צריכה נטו לפחת עבודה.",
    ],
  },
  {
    step: "04",
    title: "כרטיס תוצר 4-שלבי: יישום, בטיחות, שיווק והמחשה",
    icon: BookOpen,
    description:
      "כל פריט ידע מתורגם לשפה פרקטית עבור נציג השירות והלקוח: שלבי עבודה ממוספרים, מגבלות טמפרטורה/בטיחות, תועלות שיווקיות בערך-מול-עלות וסרטון הדרכה מוטמע.",
    bullets: [
      "ניסוח תועלת ללקוח (למה מערכת איכותית חוסכת תיקון חוזר) לטיפול בהתנגדות מחיר.",
      "הדרכה אחידה של עובדים חדשים בדלפק תוך דקות.",
    ],
  },
  {
    step: "05",
    title: "סגירת מעגל דיגיטלית מול הדלפק (WhatsApp + קיוסק + מומחה)",
    icon: RefreshCw,
    description:
      "הלקוח מפיק רשימה עם מק״טים מחושבים ושולח ישירות לוואטסאפ או סורק QR, ואם עולה שאלה מורכבת — עובר בזמן אמת ליועץ הטכני עם כל ההקשר והשטח.",
    bullets: [
      "מספר פנייה (Ticket) מקצר זמני המתנה בתור ומעביר לדלפק הזמנה מוכנה להקלדה.",
      "כל שאלת קצה מהקיוסק והדלפק הופכת לשיפור מתמיד במאגר הידע.",
    ],
  },
]

export function KioskMethodologyPanel() {
  return (
    <div className="space-y-6" dir="rtl">
      <div className="bg-white border border-stone-200 rounded-2xl p-6 space-y-2">
        <h2 className="text-xl font-bold text-stone-900">
          המתודולוגיה המקצועית להקמת מאגר ידע טכני ושיווקי בח. סבן חומרי בניין
        </h2>
        <p className="text-sm text-stone-600 leading-relaxed max-w-3xl">
          מודל 5 השכבות שמחבר בין הידע ההנדסי של היצרנים, מילון המלאי החי, חישובי כמויות למ״ר ותהליך המכירה בדלפק ובעמדות הקיוסק בסניפים.
        </p>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {METHODOLOGY_LAYERS.map((layer) => {
          const Icon = layer.icon
          return (
            <section
              key={layer.step}
              className="bg-white border border-stone-200 rounded-2xl p-5 space-y-3 flex flex-col justify-between"
            >
              <div className="space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2.5">
                    <div className="w-9 h-9 rounded-xl bg-stone-100 border border-stone-200 flex items-center justify-center text-emerald-700">
                      <Icon className="w-4 h-4" />
                    </div>
                    <h3 className="text-sm sm:text-base font-bold text-stone-900">
                      {layer.title}
                    </h3>
                  </div>
                  <span className="font-mono text-xs font-bold text-stone-400 tabular-nums">
                    {layer.step}
                  </span>
                </div>

                <p className="text-xs sm:text-sm text-stone-600 leading-relaxed">
                  {layer.description}
                </p>
              </div>

              <ul className="space-y-1.5 pt-2 border-t border-stone-100">
                {layer.bullets.map((b, i) => (
                  <li key={i} className="flex items-start gap-2 text-xs text-stone-700">
                    <CheckCircle2 className="w-3.5 h-3.5 text-emerald-700 shrink-0 mt-0.5" />
                    <span>{b}</span>
                  </li>
                ))}
              </ul>
            </section>
          )
        })}
      </div>
    </div>
  )
}
