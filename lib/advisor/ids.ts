/**
 * מזהים יציבים ללקוח ולשיחה – נתיב CX בלבד.
 * אף פעם לא משתמשים ב-ACTIVE_SESSION_ID של הדלפק.
 */

const CUSTOMER_KEY = "noa_cx_customer_v1"
const ANON_KEY = "noa_cx_anonymous_v1"

function randomId(prefix: string): string {
  const core =
    typeof crypto !== "undefined" && "randomUUID" in crypto
      ? crypto.randomUUID().replace(/-/g, "")
      : `${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 12)}`
  return `${prefix}_${core}`
}

/** מזהה אנונימי יציב במכשיר (לא נשלח כמזהה שיחה יחיד לכולם) */
export function getOrCreateAnonymousId(): string {
  if (typeof window === "undefined") return randomId("anon_ssr")
  try {
    const existing = window.localStorage.getItem(ANON_KEY)
    if (existing && existing.startsWith("anon_")) return existing
    const id = randomId("anon")
    window.localStorage.setItem(ANON_KEY, id)
    return id
  } catch {
    return randomId("anon_mem")
  }
}

/** מזהה לקוח CX – נפרד לכל מכשיר/פרופיל מקומי */
export function getOrCreateCustomerId(): string {
  if (typeof window === "undefined") return randomId("cust_ssr")
  try {
    const existing = window.localStorage.getItem(CUSTOMER_KEY)
    if (existing && existing.startsWith("cust_")) return existing
    const id = randomId("cust")
    window.localStorage.setItem(CUSTOMER_KEY, id)
    return id
  } catch {
    return randomId("cust_mem")
  }
}

/** שיחה חדשה – תמיד ייחודית, עם קידומת cx_ */
export function createConversationId(): string {
  return randomId("cx")
}

export function isCxConversationId(id: string): boolean {
  return id.startsWith("cx_")
}

export function isStaffSessionId(id: string): boolean {
  return id === "user_0508860896_active" || /^user_.+_active$/.test(id)
}

/** מונע כתיבה בטעות לשיחת הדלפק */
export function assertCxConversationId(id: string): void {
  if (isStaffSessionId(id)) {
    throw new Error("Refusing to use staff ACTIVE_SESSION_ID for customer CX conversations")
  }
  if (!isCxConversationId(id)) {
    throw new Error(`Invalid CX conversation id (expected cx_*): ${id}`)
  }
}
