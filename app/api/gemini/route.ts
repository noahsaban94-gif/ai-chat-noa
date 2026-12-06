import { NextRequest, NextResponse } from "next/server"
import {
  generateGeminiWithRotation,
  hasConfiguredGeminiKeys,
} from "@/lib/gemini-client.server"

export const runtime = "nodejs"
export const dynamic = "force-dynamic"

interface GenerateRequestBody {
  prompt?: string
  model?: string
  systemInstruction?: string
  generationConfig?: {
    temperature?: number
    maxOutputTokens?: number
    topP?: number
    topK?: number
    stopSequences?: string[]
    [key: string]: unknown
  }
}

export async function POST(req: NextRequest) {
  try {
    if (!hasConfiguredGeminiKeys()) {
      return NextResponse.json(
        {
          error:
            "No valid Gemini API keys configured in GEMINI_API_KEYS or GEMINI_API_KEY environment variable.",
        },
        { status: 500 }
      )
    }

    let body: GenerateRequestBody
    try {
      body = await req.json()
    } catch {
      return NextResponse.json(
        { error: "Invalid JSON payload in request body." },
        { status: 400 }
      )
    }

    const { prompt, model: requestedModel, systemInstruction, generationConfig } = body

    if (!prompt || typeof prompt !== "string" || !prompt.trim()) {
      return NextResponse.json(
        { error: "Field 'prompt' is required and must be a non-empty string." },
        { status: 400 }
      )
    }

    try {
      const result = await generateGeminiWithRotation({
        contents: prompt.trim(),
        requestedModel,
        systemInstruction,
        maxOutputTokens:
          typeof generationConfig?.maxOutputTokens === "number"
            ? generationConfig.maxOutputTokens
            : undefined,
        temperature:
          typeof generationConfig?.temperature === "number"
            ? generationConfig.temperature
            : undefined,
        topP:
          typeof generationConfig?.topP === "number"
            ? generationConfig.topP
            : undefined,
        topK:
          typeof generationConfig?.topK === "number"
            ? generationConfig.topK
            : undefined,
        stopSequences: Array.isArray(generationConfig?.stopSequences)
          ? generationConfig.stopSequences
          : undefined,
        lowLatencyThinking: true,
      })

      return NextResponse.json(
        {
          text: result.text,
          modelUsed: result.modelUsed,
          keyIndex: result.keyIndex,
          attempts: result.attempts,
        },
        { status: 200 }
      )
    } catch (err: unknown) {
      const errMsg = err instanceof Error ? err.message : String(err)
      return NextResponse.json(
        {
          error: "All Gemini API keys and fallback models exhausted.",
          details: errMsg.slice(0, 300),
        },
        { status: 429 }
      )
    }
  } catch (fatalError: unknown) {
    const fatalMsg =
      fatalError instanceof Error ? fatalError.message : "Internal server error"
    return NextResponse.json({ error: fatalMsg }, { status: 500 })
  }
}