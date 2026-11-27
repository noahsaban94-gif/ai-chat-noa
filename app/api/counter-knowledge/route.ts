import { NextResponse } from "next/server"
import { classifyChatIntent } from "@/lib/intent-classifier"
import { retrieveVerifiedCounterKnowledge } from "@/lib/product-knowledge.server"

export async function POST(req: Request) {
  try {
    const body = await req.json().catch(() => ({}))
    const messages = Array.isArray(body?.messages) ? body.messages : []

    const latestUserMessage =
      [...messages].reverse().find((m: { role?: string; content?: string }) => m.role === "user")
        ?.content || ""

    if (!latestUserMessage.trim()) {
      return NextResponse.json({ counterData: null }, { status: 200 })
    }

    const intentClassification = classifyChatIntent(latestUserMessage, messages)
    if (intentClassification.intent !== "counter_sales_training") {
      return NextResponse.json({
        intent: intentClassification.intent,
        subIntent: intentClassification.subIntent,
        counterData: null,
      })
    }

    const recentUserTurns = messages
      .filter((m: { role?: string; content?: string }) => m.role === "user")
      .slice(0, -1)
      .map((m: { content?: string }) => m.content || "")

    const counterData = await retrieveVerifiedCounterKnowledge(
      latestUserMessage,
      recentUserTurns,
      intentClassification.intent
    )
    counterData.subIntent = intentClassification.subIntent

    return NextResponse.json({
      intent: intentClassification.intent,
      subIntent: intentClassification.subIntent,
      counterData,
    })
  } catch (err) {
    console.error("Counter knowledge API error:", err)
    return NextResponse.json({ counterData: null }, { status: 200 })
  }
}
