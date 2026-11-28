/**
 * EMERGENCY STUB — full route was corrupted by a failed remote push.
 * Restore the full file ASAP from commit 51e242d6bfd86c0c0ed06d7bafdd4276b488f7a3
 *
 *   git checkout 51e242d6bfd86c0c0ed06d7bafdd4276b488f7a3 -- app/api/chat/route.ts
 *   git add app/api/chat/route.ts && git commit -m "fix: restore full chat route" && git push
 *
 * After restore, re-apply response-cache integration (see lib/response-cache.ts).
 */
import { NextResponse } from "next/server"

export const runtime = "nodejs"
export const maxDuration = 60

export async function POST() {
  return NextResponse.json(
    {
      error:
        "Chat API temporarily offline: route.ts needs full restore from commit 51e242d6. See repo README or previous working deploy.",
      restore_commit: "51e242d6bfd86c0c0ed06d7bafdd4276b488f7a3",
      path: "app/api/chat/route.ts",
    },
    { status: 503 }
  )
}
