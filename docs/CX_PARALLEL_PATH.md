# נתיב מקביל CX – מה נוסף (ללא מגע ב-/chat)

תאריך: 2026-12-07

## עיקרון

- `/chat` + `ChatShell` + `ACTIVE_SESSION_ID` **לא שונו**.
- לקוח קצה: `/advisor`.
- מזהי שיחה תמיד `cx_*`.

## קבצים חדשים

```
app/advisor/page.tsx
components/advisor/advisor-shell.tsx
lib/advisor/types.ts
lib/advisor/ids.ts
lib/advisor/storage.ts
lib/advisor/firestore-cx.ts
lib/advisor/match-catalog-schema.ts
lib/advisor/catalog-adapter.ts
lib/advisor/session-service.ts
lib/advisor/state-machine.ts
lib/advisor/question-bank.ts
lib/advisor/parse.ts
lib/advisor/i18n.ts
lib/advisor/voice.ts
docs/MATCH_SHEET_TAB.md
docs/CX_PARALLEL_PATH.md
```

## Firestore

Collections בשימוש (כתיבה רק עם `consentStatus === cloud_allowed`):

| Collection | מפתח | הערה |
|---|---|---|
| `customers` | customerId | DNA + consent |
| `conversations` | cx_* | שדה `cx: true`, `userRole: customer` |
| `conversations/.../messages` | auto | role ממופה גם ל-model לתאימות |
| `customer_memory` | fact id | מוכן, עדיין לא UI מלא |
| `shopping_carts` | cartId | מוכן, עדיין לא UI מלא |

אם Rules חוסמים – localStorage + תור `noa_cx_sync_queue_v1`.

## שלבים שנותרו

D matcher + state-machine · E DNA/cart UI · F handoff · G/H PWA+responsive · I sound · חיבור Sheets אמיתי.
