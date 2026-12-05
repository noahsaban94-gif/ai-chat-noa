import crypto from "crypto"
import { NextResponse } from "next/server"
import firebaseConfig from "../firebase-applet-config.json"

export interface ApiAuthIdentity {
  type: "secret" | "firebase"
  uid?: string
  email?: string
  envName?: string
}

export type ApiAuthCheckResult =
  | { authorized: true; identity: ApiAuthIdentity }
  | { authorized: false; response: NextResponse }

function safeSecretEqual(a: string, b: string): boolean {
  const digestA = crypto.createHash("sha256").update(a, "utf8").digest()
  const digestB = crypto.createHash("sha256").update(b, "utf8").digest()
  return crypto.timingSafeEqual(digestA, digestB)
}

function extractPresentedCredentials(req: Request): {
  bearerToken: string | null
  headerSecret: string | null
} {
  const authHeader = req.headers.get("authorization") || req.headers.get("Authorization")
  let bearerToken: string | null = null
  if (authHeader && /^Bearer\s+/i.test(authHeader)) {
    const raw = authHeader.replace(/^Bearer\s+/i, "").trim()
    if (raw) bearerToken = raw
  }

  const headerSecret =
    req.headers.get("x-api-secret")?.trim() ||
    req.headers.get("x-admin-secret")?.trim() ||
    req.headers.get("x-webhook-secret")?.trim() ||
    null

  return { bearerToken, headerSecret }
}

function verifyAgainstEnvSecrets(
  candidate: string,
  envNames: string[]
): ApiAuthIdentity | null {
  for (const envName of envNames) {
    const expected = process.env[envName]?.trim()
    if (expected && safeSecretEqual(candidate, expected)) {
      return { type: "secret", envName }
    }
  }
  return null
}

async function verifyFirebaseIdToken(idToken: string): Promise<ApiAuthIdentity | null> {
  const apiKey = firebaseConfig?.apiKey
  if (!apiKey || idToken.split(".").length !== 3) {
    return null
  }

  try {
    const controller = new AbortController()
    const timeout = setTimeout(() => controller.abort(), 5000)

    const res = await fetch(
      `https://identitytoolkit.googleapis.com/v1/accounts:lookup?key=${encodeURIComponent(apiKey)}`,
      {
        method: "POST",
        signal: controller.signal,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ idToken }),
      }
    )
    clearTimeout(timeout)

    if (!res.ok) return null
    const data = (await res.json().catch(() => null)) as {
      users?: Array<{ localId?: string; email?: string }>
    } | null
    const user = data?.users?.[0]
    if (!user?.localId) return null

    return {
      type: "firebase",
      uid: user.localId,
      email: user.email,
    }
  } catch {
    return null
  }
}

/**
 * Enforces server-side authentication on sensitive API routes.
 * Accepts either a configured server secret (via Authorization: Bearer / x-api-secret)
 * or a verified Firebase Auth ID token (via Authorization: Bearer <idToken>).
 * Fails closed with 401 when credentials are missing and 403 when invalid.
 */
export async function requireApiAuth(
  req: Request,
  options: { allowWebhookSecret?: boolean } = {}
): Promise<ApiAuthCheckResult> {
  const { bearerToken, headerSecret } = extractPresentedCredentials(req)

  if (!bearerToken && !headerSecret) {
    return {
      authorized: false,
      response: NextResponse.json(
        {
          success: false,
          error: "Unauthorized: Missing valid Authorization header or API secret",
        },
        { status: 401 }
      ),
    }
  }

  const secretEnvNames = ["SABAN_ADMIN_API_SECRET", "API_ADMIN_SECRET"]
  if (options.allowWebhookSecret) {
    secretEnvNames.push("SABAN_WHATSAPP_WEBHOOK_SECRET")
  }

  if (headerSecret) {
    const secretMatch = verifyAgainstEnvSecrets(headerSecret, secretEnvNames)
    if (secretMatch) {
      return { authorized: true, identity: secretMatch }
    }
  }

  if (bearerToken) {
    const secretMatch = verifyAgainstEnvSecrets(bearerToken, secretEnvNames)
    if (secretMatch) {
      return { authorized: true, identity: secretMatch }
    }

    const firebaseIdentity = await verifyFirebaseIdToken(bearerToken)
    if (firebaseIdentity) {
      return { authorized: true, identity: firebaseIdentity }
    }
  }

  return {
    authorized: false,
    response: NextResponse.json(
      {
        success: false,
        error: "Forbidden: Invalid or expired authentication credentials",
      },
      { status: 403 }
    ),
  }
}
