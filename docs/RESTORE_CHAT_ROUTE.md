# שחזור מלא של route.ts + מטמון Gemini

ענף: `fix/restore-full-chat-route`

## רקע
`app/api/chat/route.ts` נדרס בטעות. ב-main יש stub זמני (503).
`lib/response-cache.ts` ו-`firestore.rules` כבר תקינים ב-main.

## שחזור (מקומי — חובה)

```bash
git fetch origin
git checkout fix/restore-full-chat-route

# שחזור הקובץ המלא מקומיט תקין
git checkout 51e242d6bfd86c0c0ed06d7bafdd4276b488f7a3 -- app/api/chat/route.ts
```

### הוספת מטמון (אחרי השחזור)

1. Import אחרי learned-memory:
```ts
import {
  lookupResponseCache,
  storeResponseCache,
} from "@/lib/response-cache"
```

2. לפני `let responseStream = null`:
```ts
    try {
      const cacheResult = await lookupResponseCache(latestUserMessage)
      if (cacheResult.hit && cacheResult.answer) {
        return new Response(cacheResult.answer, {
          headers: {
            "Content-Type": "text/plain; charset=utf-8",
            "Cache-Control": "no-cache, no-transform",
            "X-Noa-Cache": "HIT",
            "X-Noa-Cache-Key": cacheResult.cacheKey,
            "X-Noa-Intent": intentClassification.intent,
            "X-Noa-Sub-Intent": intentClassification.subIntent,
          },
        })
      }
    } catch (cacheErr) {
      console.warn("[response-cache] lookup error:", cacheErr)
    }
```

3. לפני OneSignal (אחרי fullGeneratedText):
```ts
        if (fullGeneratedText.trim()) {
          storeResponseCache({
            query: latestUserMessage,
            answer: fullGeneratedText,
            intent: intentClassification.intent,
            modelUsed: "gemini-stream",
          }).catch(() => {})
        }
```

## Commit + Push + PR

```bash
git add app/api/chat/route.ts
git commit -m "fix: restore full chat route + response_cache integration"
git push -u origin fix/restore-full-chat-route
```

PR: https://github.com/noahsaban94-gif/ai-chat-noa/compare/main...fix/restore-full-chat-route

## אימות
- Build עובר
- `/api/chat` מחזיר תשובות (לא 503)
- Header `X-Noa-Cache: HIT` בשאלות חוזרות
