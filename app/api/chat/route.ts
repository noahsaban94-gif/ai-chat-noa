/**
 * EMERGENCY STUB on branch fix/restore-full-chat-route
 *
 * Full restore (run locally):
 *   git checkout 51e242d6bfd86c0c0ed06d7bafdd4276b488f7a3 -- app/api/chat/route.ts
 *   # then apply response-cache blocks from docs/RESTORE_CHAT_ROUTE.md  
 *   git add app/api/chat/route.ts && git commit && git push
 *
 * See docs/RESTORE_CHAT_ROUTE.md
 */
import { NextResponse } from "next/server"

export const runtime = "nodejs"
export const maxDuration = 60

export async function POST() {
  return NextResponse.json(
    {
      error:
        "Chat API: restore full route.ts from commit 51e242d6 on this branch, then open PR to main.",
      branch: "fix/restore-full-chat-route",
      restore_commit: "51e242d6bfd86c0c0ed06d7bafdd4276b488f7a3",
      docs: "docs/RESTORE_CHAT_ROUTE.md",
    },
    { status: 503 }
  )
}
