import { GoogleGenAI } from "@google/genai";
import { NextRequest, NextResponse } from "next/server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * שרשרת מודלי גיבוי מעודכנת (נובמבר 2026)
 * סדר מומלץ: מהיר וזול → חזק יותר
 * כולל מודלי Flash ו-Lite פעילים + Hydrogen כאופציה מתקדמת
 */
const DEFAULT_FALLBACK_MODELS = [
  "gemini-3.1-flash-lite",
  "gemini-3.5-flash-lite",
  "gemini-flash-lite-latest",
  "gemini-3.6-flash",
  "gemini-3.8-flash",
  "gemini-flash-latest",
  "gemini-4-hydrogen",
];

/** מטמון למופעי SDK – מונע אתחולים חוזרים ב-Serverless */
const clientCache = new Map<string, GoogleGenAI>();

function getGenAIClient(apiKey: string): GoogleGenAI {
  let client = clientCache.get(apiKey);
  if (!client) {
    client = new GoogleGenAI({
      apiKey,
      httpOptions: {
        headers: {
          "User-Agent": "aistudio-build",
        },
      },
    });
    clientCache.set(apiKey, client);
  }
  return client;
}

/**
 * חילוץ וטיהור מפתחות API מ-GEMINI_API_KEYS (או GEMINI_API_KEY כגיבוי)
 * - חלוקה לפי פסיקים
 * - ניקוי רווחים + סינון ריקים
 * - הסרת כפילויות
 */
function getApiKeys(): string[] {
  const rawKeys = process.env.GEMINI_API_KEYS || process.env.GEMINI_API_KEY || "";
  const parsedKeys = rawKeys
    .split(",")
    .map((k) => k.trim())
    .filter((k) => k.length > 0);

  return Array.from(new Set(parsedKeys));
}

/** זיהוי שגיאות חיוב / מכסה / עומס שדורשות מעבר למפתח או מודל הבא */
function isRetryableApiError(err: unknown): boolean {
  const msg = err instanceof Error ? err.message : String(err);
  const lower = msg.toLowerCase();

  return (
    msg.includes("402") ||
    msg.includes("429") ||
    msg.includes("503") ||
    msg.includes("RESOURCE_EXHAUSTED") ||
    msg.includes("UNAVAILABLE") ||
    lower.includes("credits are depleted") ||
    lower.includes("prepayment") ||
    lower.includes("quota") ||
    lower.includes("rate limit") ||
    lower.includes("billing") ||
    lower.includes("resource has been exhausted")
  );
}

interface GenerateRequestBody {
  prompt?: string;
  model?: string;
  systemInstruction?: string;
  generationConfig?: {
    temperature?: number;
    maxOutputTokens?: number;
    topP?: number;
    topK?: number;
    stopSequences?: string[];
    [key: string]: unknown;
  };
}

/**
 * POST /api/gemini
 * Endpoint מנוהל לביצוע קריאות ל-Google Gemini API
 * עם רוטציה חכמה בין מפתחות ומודלים (Smart Failover)
 */
export async function POST(req: NextRequest) {
  try {
    // 1. בדיקת מפתחות סביבה
    const apiKeys = getApiKeys();
    if (apiKeys.length === 0) {
      return NextResponse.json(
        {
          error:
            "No valid Gemini API keys configured in GEMINI_API_KEYS environment variable.",
        },
        { status: 500 }
      );
    }

    // 2. פירסור ואימות קלט
    let body: GenerateRequestBody;
    try {
      body = await req.json();
    } catch {
      return NextResponse.json(
        { error: "Invalid JSON payload in request body." },
        { status: 400 }
      );
    }

    const {
      prompt,
      model: requestedModel,
      systemInstruction,
      generationConfig,
    } = body;

    if (!prompt || typeof prompt !== "string" || !prompt.trim()) {
      return NextResponse.json(
        { error: "Field 'prompt' is required and must be a non-empty string." },
        { status: 400 }
      );
    }

    // 3. בניית שרשרת מודלים (המודל המבוקש ראשון + גיבויים ללא כפילויות)
    const primaryModel =
      requestedModel && typeof requestedModel === "string" && requestedModel.trim()
        ? requestedModel.trim()
        : "gemini-3.1-flash-lite";

    const modelsToTry = [
      primaryModel,
      ...DEFAULT_FALLBACK_MODELS.filter((m) => m !== primaryModel),
    ];

    // 4. בניית קונפיגורציה
    const config: Record<string, unknown> = {};

    if (
      systemInstruction &&
      typeof systemInstruction === "string" &&
      systemInstruction.trim()
    ) {
      config.systemInstruction = systemInstruction.trim();
    }

    if (generationConfig && typeof generationConfig === "object") {
      if (typeof generationConfig.temperature === "number") {
        config.temperature = generationConfig.temperature;
      }
      if (typeof generationConfig.maxOutputTokens === "number") {
        config.maxOutputTokens = generationConfig.maxOutputTokens;
      }
      if (typeof generationConfig.topP === "number") {
        config.topP = generationConfig.topP;
      }
      if (typeof generationConfig.topK === "number") {
        config.topK = generationConfig.topK;
      }
      if (Array.isArray(generationConfig.stopSequences)) {
        config.stopSequences = generationConfig.stopSequences;
      }
    }

    // 5. אלגוריתם רוטציה חכמה דו-שלבי
    // שכבה א' – נקודת פתיחה אקראית לחלוקת עומס
    const randomStartKeyIndex = Math.floor(Math.random() * apiKeys.length);

    let totalAttempts = 0;
    const errorLog: Array<{
      attempt: number;
      model: string;
      keyIndex: number;
      error: string;
    }> = [];

    // שכבה ב' – רוטציית מודלים
    for (const currentModel of modelsToTry) {
      // שכבה א' – רוטציית מפתחות
      for (let i = 0; i < apiKeys.length; i++) {
        const keyIndex = (randomStartKeyIndex + i) % apiKeys.length;
        const currentKey = apiKeys[keyIndex];
        totalAttempts++;

        try {
          const ai = getGenAIClient(currentKey);

          const response = await ai.models.generateContent({
            model: currentModel,
            contents: prompt.trim(),
            config,
          });

          const responseText = response.text ?? "";

          // הצלחה
          return NextResponse.json(
            {
              text: responseText,
              modelUsed: currentModel,
              keyIndex,
              attempts: totalAttempts,
            },
            { status: 200 }
          );
        } catch (err: unknown) {
          const errMsg = err instanceof Error ? err.message : String(err);

          errorLog.push({
            attempt: totalAttempts,
            model: currentModel,
            keyIndex,
            error: errMsg.slice(0, 300),
          });

          // שגיאת חיוב / מכסה / עומס → מעבר מיידי למפתח הבא
          if (isRetryableApiError(err)) {
            console.warn(
              `[gemini] key#${keyIndex} model=${currentModel} retryable error → next key`,
              errMsg.slice(0, 120)
            );
            continue;
          }

          // שגיאה אחרת (למשל מודל לא קיים) → נסה מפתח הבא בכל זאת, ואז מודל הבא
          console.warn(
            `[gemini] key#${keyIndex} model=${currentModel} non-retryable:`,
            errMsg.slice(0, 120)
          );
          continue;
        }
      }
      // כל המפתחות נכשלו על המודל הנוכחי → מודל הבא
    }

    // 6. כישלון מוחלט
    const hasBillingError = errorLog.some(
      (e) =>
        e.error.includes("402") ||
        e.error.toLowerCase().includes("credits are depleted") ||
        e.error.toLowerCase().includes("prepayment")
    );

    return NextResponse.json(
      {
        error: hasBillingError
          ? "All Gemini API keys have depleted prepayment credits. Please top up at https://ai.studio/projects"
          : "All Gemini API keys and fallback models exhausted.",
        attempts: totalAttempts,
        details: errorLog.slice(0, 12),
      },
      { status: hasBillingError ? 402 : 429 }
    );
  } catch (fatalError: unknown) {
    const fatalMsg =
      fatalError instanceof Error ? fatalError.message : "Internal server error";
    return NextResponse.json({ error: fatalMsg }, { status: 500 });
  }
}
