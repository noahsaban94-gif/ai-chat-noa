# טאב Google Sheets: `התאמה_מקצועית`

מקור האמת להתאמת מוצרי איטום לנועה CX.  
**לא** מחליף את `מילון_לוגיסטי` (מחיר, מחסן, נהג).

## כותרות מומלצות (שורה 1)

| עמודה | דוגמה | הערה |
|---|---|---|
| SKU | מק״ט ח. סבן האמיתי | חובה |
| שם_מוצר | SikaTop Seal-107 | חובה |
| מותג | Sika / טמבור / נירלט / תרמוקיר | רק מותגים מאושרים |
| קטגוריה | איטום צמנטי | |
| תחום_שימוש | waterproofing | |
| אזור_יישום | basement,wet_room | טוקנים מופרדים בפסיק |
| סוג_תשתית | concrete,blocks | |
| בעיה | leak,negative_pressure | |
| תנאי_חשיפה | covered,negative_pressure | |
| מגבלות | לא על אריח קיים… | טקסט חופשי מהמפרט |
| מוצרים_משלימים | SKU1,SKU2 | |
| קישור_מפרט | https://… | רק קישור אמיתי |
| קישור_סרטון | | אופציונלי |
| קישור_תמונה | | אופציונלי – בלי placeholder |
| מקור | PDS Sika 2024 | |
| תאריך_אימות | 2026-03-01 | |

## טוקנים ל-matcher

**אזור:** `roof`, `balcony`, `wet_room`, `basement`, `pool`, `joints`, `foundation`  
**תשתית:** `concrete`, `old_bitumen`, `existing_tile`, `blocks`, `plaster`, `metal`  
**חשיפה:** `uv_drained`, `uv_standing`, `covered`, `negative_pressure`, `buried`, `chemical`

## חיבור טכני (מתוכנן)

1. מילוי הטאב בגיליון הקיים של ח. סבן.  
2. טעינה דרך המנגנון הקיים (`gviz` / Apps Script / `lib/google-sheets.ts` בשרת בלבד).  
3. `ingestSheetMatrix()` ב־`lib/advisor/catalog-adapter.ts`.  
4. Cache ב-Firestore עם `fetchedAt` (לא קטלוג עצמאי שמחליף את הגיליון).  
5. `product-matcher` צורך רק שורות שעברו `isAllowedBrand`.

## כללים

- אין להמציא SKU, מחיר או מפרט.  
- מוצר בלי מקור מאומת לא מוצג כהמלצה.  
- תמונה חסרה → מציגים מפרט/טקסט, לא תמונת דמה.
