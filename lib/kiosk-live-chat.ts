import {
  collection,
  doc,
  addDoc,
  setDoc,
  query,
  orderBy,
  limit as firestoreLimit,
  serverTimestamp,
  onSnapshot,
  type Timestamp,
  type Unsubscribe,
} from "firebase/firestore"
import { db } from "./firebase-auth"

export type KioskSenderRole = "customer" | "specialist"

export interface KioskChatMessage {
  id: string
  senderRole: KioskSenderRole
  senderName: string
  text: string
  createdAt: Date
  productSku?: string
  productName?: string
  areaSqm?: number
}

export interface KioskLiveSessionSummary {
  sessionId: string
  ticketCode: string
  customerName: string
  customerPhone?: string
  activeProductSku?: string
  activeProductName?: string
  lastMessageText: string
  lastSenderRole: KioskSenderRole
  status: "waiting_specialist" | "active" | "resolved"
  updatedAt: Date
}

function toJsDate(ts: unknown): Date {
  if (!ts) return new Date()
  if (typeof (ts as { toDate?: () => Date }).toDate === "function") {
    return (ts as { toDate: () => Date }).toDate()
  }
  if (ts instanceof Date) return ts
  return new Date()
}

export async function sendKioskLiveMessage(params: {
  sessionId: string
  ticketCode: string
  senderRole: KioskSenderRole
  senderName: string
  text: string
  customerName?: string
  customerPhone?: string
  productSku?: string
  productName?: string
  areaSqm?: number
}): Promise<string> {
  const fallbackId = `kmsg_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`
  if (!db) return fallbackId

  try {
    const sessionRef = doc(db, "kiosk_sessions", params.sessionId)
    const messagesRef = collection(sessionRef, "messages")
    const now = serverTimestamp()

    const msgRef = await addDoc(messagesRef, {
      senderRole: params.senderRole,
      senderName: params.senderName,
      text: params.text,
      timestamp: now,
      ...(params.productSku ? { productSku: params.productSku } : {}),
      ...(params.productName ? { productName: params.productName } : {}),
      ...(params.areaSqm ? { areaSqm: params.areaSqm } : {}),
    })

    await setDoc(
      sessionRef,
      {
        sessionId: params.sessionId,
        ticketCode: params.ticketCode,
        customerName: params.customerName || "לקוח קיוסק",
        ...(params.customerPhone ? { customerPhone: params.customerPhone } : {}),
        ...(params.productSku ? { activeProductSku: params.productSku } : {}),
        ...(params.productName ? { activeProductName: params.productName } : {}),
        lastMessageText: params.text,
        lastSenderRole: params.senderRole,
        status: params.senderRole === "customer" ? "waiting_specialist" : "active",
        updatedAt: now,
      },
      { merge: true }
    )

    return msgRef.id
  } catch (err) {
    console.warn("[KioskLiveChat] Failed to persist message to Firestore:", err)
    return fallbackId
  }
}

export function listenToKioskSessionMessages(
  sessionId: string,
  callback: (messages: KioskChatMessage[]) => void,
  onError?: (err: Error) => void
): Unsubscribe {
  if (!db || !sessionId) return () => {}

  try {
    const messagesRef = collection(db, "kiosk_sessions", sessionId, "messages")
    const q = query(messagesRef, orderBy("timestamp", "asc"), firestoreLimit(60))

    return onSnapshot(
      q,
      (snapshot) => {
        const list: KioskChatMessage[] = []
        snapshot.forEach((snap) => {
          const data = snap.data() as {
            senderRole?: KioskSenderRole
            senderName?: string
            text?: string
            timestamp?: Timestamp
            productSku?: string
            productName?: string
            areaSqm?: number
          }
          list.push({
            id: snap.id,
            senderRole: data.senderRole === "specialist" ? "specialist" : "customer",
            senderName: data.senderName || (data.senderRole === "specialist" ? "מומחה ח. סבן" : "לקוח"),
            text: data.text || "",
            createdAt: toJsDate(data.timestamp),
            productSku: data.productSku,
            productName: data.productName,
            areaSqm: data.areaSqm,
          })
        })
        callback(list)
      },
      (err) => {
        onError?.(err)
      }
    )
  } catch (err) {
    onError?.(err instanceof Error ? err : new Error(String(err)))
    return () => {}
  }
}

export function listenToActiveKioskSessions(
  callback: (sessions: KioskLiveSessionSummary[]) => void
): Unsubscribe {
  if (!db) return () => {}

  try {
    const sessionsRef = collection(db, "kiosk_sessions")
    const q = query(sessionsRef, orderBy("updatedAt", "desc"), firestoreLimit(15))

    return onSnapshot(
      q,
      (snapshot) => {
        const sessions: KioskLiveSessionSummary[] = []
        snapshot.forEach((snap) => {
          const d = snap.data() as Record<string, unknown>
          sessions.push({
            sessionId: snap.id,
            ticketCode: String(d.ticketCode || snap.id.slice(-4).toUpperCase()),
            customerName: String(d.customerName || "לקוח קיוסק"),
            customerPhone: d.customerPhone ? String(d.customerPhone) : undefined,
            activeProductSku: d.activeProductSku ? String(d.activeProductSku) : undefined,
            activeProductName: d.activeProductName ? String(d.activeProductName) : undefined,
            lastMessageText: String(d.lastMessageText || ""),
            lastSenderRole: d.lastSenderRole === "specialist" ? "specialist" : "customer",
            status:
              d.status === "resolved" || d.status === "active"
                ? d.status
                : "waiting_specialist",
            updatedAt: toJsDate(d.updatedAt),
          })
        })
        callback(sessions)
      },
      (err) => {
        const code = (err as { code?: string })?.code
        if (code === "permission-denied") {
          callback([])
          return
        }
        console.warn("[KioskLiveChat] Failed listening to active kiosk sessions:", err.message)
      }
    )
  } catch {
    return () => {}
  }
}
