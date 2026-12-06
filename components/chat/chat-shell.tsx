"use client"

import { useState, useEffect, useCallback, useRef } from "react"
import Link from "next/link"
import { RotateCcw, Trash2, Sparkles, ShieldAlert, CheckCircle2, Volume2, VolumeX, Boxes, MessageSquare, MoreVertical, GitBranch, ShieldCheck, Headset, MonitorSmartphone } from "lucide-react"
import { MessageList } from "./message-list"
import { Composer, type AIModel } from "./composer"
import { Button } from "@/components/ui/button"
import { VideoBackground, VideoBackgroundSettingsButton } from "./video-background"
import { PWAInstallButton } from "@/components/pwa/pwa-install-button"
import { OfflineIndicator } from "@/components/pwa/offline-indicator"
import { DeviceAuthModal } from "./device-auth-modal"
import { DevicePairingModal } from "./device-pairing-modal"
import { VisualBranchBuilder } from "@/components/branch-builder/VisualBranchBuilder"
import { WhatsAppReplySimulator } from "@/components/branch-builder/WhatsAppReplySimulator"
import { ProductInventoryModal } from "./product-inventory-modal"
import { KioskStaffInboxModal, listenToActiveKioskSessions } from "@/components/kiosk/kiosk-staff-inbox-modal"
import type { KioskLiveSessionSummary } from "@/lib/kiosk-live-chat"
import { useSpeech } from "@/hooks/use-speech"
import { cn } from "@/lib/utils"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import {
  getOrCreateDeviceId,
  getCurrentDeviceSession,
  handleDeviceActivation,
} from "@/lib/device-auth"
import type { DeviceSession } from "@/lib/types/device-auth"
import {
  listenToConversation,
  saveMessage,
  detectDevice,
  ACTIVE_SESSION_ID,
  messageDocumentToUIMessage,
} from "@/lib/conversation-memory"
import { onAuthStateChanged } from "firebase/auth"
import { auth, getAuthHeaders, googleSignIn } from "@/lib/firebase-auth"
import { seedFirestoreConversations } from "@/lib/seed-conversations"
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog"
import { extractSkuFromText } from "@/lib/product-data-service"
import type { MessageStatus } from "./read-receipt-indicator"
import type { CounterKnowledgeBundle } from "@/lib/types/counter-coaching"

// Data model for messages
export interface Message {
  id: string
  role: "user" | "assistant"
  content: string
  createdAt: Date
  imageData?: string
  device?: "pc" | "samsung_mobile" | "whatsapp"
  isNormalizedOrder?: boolean
  isIncomingWhatsApp?: boolean
  status?: MessageStatus
  deliveredAt?: Date | string
  readAt?: Date | string
  counterData?: CounterKnowledgeBundle
}

// localStorage key for persisting messages
const STORAGE_KEY = "chat-messages"
const MODEL_STORAGE_KEY = "chat-selected-model"

// Generates a unique ID for messages
function generateId(): string {
  return `${Date.now()}-${Math.random().toString(36).substring(2, 9)}`
}

export function ChatShell() {
  const [messages, setMessages] = useState<Message[]>([])
  const [isStreaming, setIsStreaming] = useState(false)
  const isStreamingRef = useRef(isStreaming)
  useEffect(() => {
    isStreamingRef.current = isStreaming
  }, [isStreaming])

  const [isFirestoreConnected, setIsFirestoreConnected] = useState(false)
  const [isSeeding, setIsSeeding] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [abortController, setAbortController] = useState<AbortController | null>(null)
  const [selectedModel, setSelectedModel] = useState<AIModel>("google/gemini-2.0-flash-001")
  const [isLoaded, setIsLoaded] = useState(false)
  const [isClearConfirmOpen, setIsClearConfirmOpen] = useState(false)
  const [activeView, setActiveView] = useState<"chat" | "branch_builder">("chat")
  const [isWhatsAppSimulatorOpen, setIsWhatsAppSimulatorOpen] = useState(false)
  const [isInventoryOpen, setIsInventoryOpen] = useState(false)
  const [isKioskInboxOpen, setIsKioskInboxOpen] = useState(false)
  const [kioskSessions, setKioskSessions] = useState<KioskLiveSessionSummary[]>([])

  // 🔒 Device Binding & Hardware Session State
  const [currentSession, setCurrentSession] = useState<DeviceSession | null>(null)
  const [isAuthModalOpen, setIsAuthModalOpen] = useState(false)
  const [authBanner, setAuthBanner] = useState<{ message: string; type: "success" | "error" } | null>(null)
  const [pairingModalData, setPairingModalData] = useState<{
    isOpen: boolean
    userId: string
    userName: string
    phone: string
    pendingMessage?: { content: string; imageData?: string }
  } | null>(null)

  // Speech engine for Noa (Hebrew female voice)
  const {
    speakingMessageId,
    isLoading: isLoadingSpeech,
    autoSpeakEnabled,
    speak,
    stop: stopSpeech,
    toggleAutoSpeak,
  } = useSpeech()

  // Real-time SKU lookup visual feedback state
  const [isSkuSearching, setIsSkuSearching] = useState(false)
  const [searchingSku, setSearchingSku] = useState<string | null>(null)

  // Track streaming finish to trigger auto-speak if enabled
  const wasStreamingRef = useRef(false)
  useEffect(() => {
    if (wasStreamingRef.current && !isStreaming && autoSpeakEnabled) {
      const lastMessage = messages[messages.length - 1]
      if (lastMessage && lastMessage.role === "assistant" && lastMessage.content) {
        speak(lastMessage.id, lastMessage.content)
      }
    }
    wasStreamingRef.current = isStreaming
  }, [isStreaming, autoSpeakEnabled, messages, speak])

  // Initialize and verify device binding & check activation token in URL (?token=...)
  useEffect(() => {
    // 1. Check local device session
    const session = getCurrentDeviceSession()
    if (session) {
      setCurrentSession(session)
    }

    // 2. Check for token in URL (?token=act_...)
    if (typeof window !== "undefined") {
      const urlParams = new URLSearchParams(window.location.search)
      const token = urlParams.get("token")
      if (token) {
        handleDeviceActivation(token).then((res) => {
          if (res.success && res.user) {
            setCurrentSession(res.user)
            setAuthBanner({
              message: `מכשיר זה אומת וננעל בהצלחה עבור ${res.user.name} (${res.user.role})!`,
              type: "success",
            })
            window.history.replaceState({}, document.title, window.location.pathname)
          } else {
            setAuthBanner({
              message: res.error || "קישור הפעלה זה אינו תקף או שכבר נוצל במכשיר אחר.",
              type: "error",
            })
          }
        })
      }
    }
  }, [])

  const hasBootstrappedResponseCacheRef = useRef(false)

  // Listen to Firebase Auth state & Cloud Firestore in real time for cross-device memory
  useEffect(() => {
    let unsubscribeFirestore: (() => void) | undefined

    const startConversationListener = () => {
      if (unsubscribeFirestore) {
        unsubscribeFirestore()
        unsubscribeFirestore = undefined
      }
      try {
        unsubscribeFirestore = listenToConversation(
          ACTIVE_SESSION_ID,
          (firestoreDocs) => {
            if (firestoreDocs && firestoreDocs.length > 0) {
              setIsFirestoreConnected(true)
              if (!isStreamingRef.current) {
                const uiMsgs: Message[] = firestoreDocs.map((doc) => messageDocumentToUIMessage(doc))
                setMessages(uiMsgs)
              }
            } else if (auth.currentUser) {
              seedFirestoreConversations(false)
                .then((res) => {
                  if (res.success) {
                    setIsFirestoreConnected(true)
                  }
                })
                .catch(() => {})
            }
          },
          50,
          () => {
            setIsFirestoreConnected(false)
          }
        )
      } catch {
        setIsFirestoreConnected(false)
      }
    }

    startConversationListener()

    const unsubscribeAuth = onAuthStateChanged(auth, async (user) => {
      if (user) {
        startConversationListener()
        if (!hasBootstrappedResponseCacheRef.current) {
          hasBootstrappedResponseCacheRef.current = true
          seedFirestoreConversations(false).catch(() => {})
          const headers = await getAuthHeaders()
          fetch("/api/qa-cache", {
            method: "POST",
            headers: {
              "Content-Type": "application/json",
              ...headers,
            },
            body: JSON.stringify({ action: "seed" }),
          }).catch(() => {})
        }
      }
    })

    return () => {
      if (unsubscribeFirestore) unsubscribeFirestore()
      unsubscribeAuth()
    }
  }, [])

  // Listen to live customer specialist chat requests coming from branch /kiosk stations
  useEffect(() => {
    const unsubscribe = listenToActiveKioskSessions((sessions) => {
      setKioskSessions(sessions)
    })
    return () => unsubscribe()
  }, [])

  // Load messages from localStorage on mount as backup
  useEffect(() => {
    try {
      const stored = localStorage.getItem(STORAGE_KEY)
      if (stored && messages.length === 0) {
        const parsed = JSON.parse(stored)
        const messagesWithDates = parsed.map((msg: Message) => ({
          ...msg,
          createdAt: new Date(msg.createdAt),
          deliveredAt: msg.deliveredAt ? new Date(msg.deliveredAt) : undefined,
          readAt: msg.readAt ? new Date(msg.readAt) : undefined,
          status: msg.status || "read",
        }))
        setMessages(messagesWithDates)
      }
      const savedModel = localStorage.getItem(MODEL_STORAGE_KEY) as AIModel | null
      if (savedModel) {
        setSelectedModel(savedModel)
      }
    } catch (e) {
      console.error("Failed to load from localStorage:", e)
    } finally {
      setIsLoaded(true)
    }
  }, [messages.length])

  // Persist messages to localStorage whenever they change
  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(messages))
    } catch (e) {
      console.error("Failed to save messages to localStorage:", e)
    }
  }, [messages])

  const handleModelChange = useCallback((model: AIModel) => {
    setSelectedModel(model)
    localStorage.setItem(MODEL_STORAGE_KEY, model)
  }, [])

  const handleSeedConversation = useCallback(async () => {
    setIsSeeding(true)
    try {
      if (!auth.currentUser) {
        await googleSignIn()
      }
      const res = await seedFirestoreConversations(true)
      const headers = await getAuthHeaders()
      await fetch("/api/qa-cache", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          ...headers,
        },
        body: JSON.stringify({ action: "seed", force: true }),
      }).catch(() => {})
      if (res.success) {
        setIsFirestoreConnected(true)
        setAuthBanner({
          message: "סנכרון השיחה וקולקציית response_cache הושלם בהצלחה בענן Firestore!",
          type: "success",
        })
      } else {
        setAuthBanner({
          message: res.message,
          type: "error",
        })
      }
    } catch (err) {
      console.error("Failed to seed conversation in Firestore:", err)
      setAuthBanner({
        message: "נדרשת התחברות לחשבון Google לצורך כתיבה ל-Firestore.",
        type: "error",
      })
    } finally {
      setIsSeeding(false)
    }
  }, [])

  // Send a message to the AI
  const sendMessage = useCallback(
    async (content: string, imageData?: string) => {
      if ((!content.trim() && !imageData) || isStreaming) return

      stopSpeech()
      setError(null)

      const userMessageId = generateId()
      const userMessage: Message = {
        id: userMessageId,
        role: "user",
        content: content.trim() || "נועה תציצ בתמונה ",
        createdAt: new Date(),
        imageData,
        device: detectDevice(),
        status: "sending",
      }

      const assistantMessage: Message = {
        id: generateId(),
        role: "assistant",
        content: "",
        createdAt: new Date(),
      }

      // Check if this user query triggers a SKU lookup
      const detectedSku = extractSkuFromText(content)
      const isSkuQuery = Boolean(
        detectedSku ||
        /(?:מק["״]?ט|מקט|sku|תמונת מוצר|תמונה של|מילון לוגיסטי)/i.test(content)
      )

      if (isSkuQuery) {
        setIsSkuSearching(true)
        setSearchingSku(detectedSku)
      }

      const newMessages = [...messages, userMessage, assistantMessage]
      setMessages(newMessages)
      setIsStreaming(true)

      // Automated Read Receipt Progression:
      // 1. After 250ms -> "sent" (single check)
      // 2. After 900ms -> "delivered" (double grey check)
      setTimeout(() => {
        setMessages((prev) =>
          prev.map((m) =>
            m.id === userMessageId && m.status === "sending" ? { ...m, status: "sent" } : m
          )
        )
      }, 250)

      setTimeout(() => {
        setMessages((prev) =>
          prev.map((m) =>
            m.id === userMessageId && (m.status === "sending" || m.status === "sent")
              ? { ...m, status: "delivered", deliveredAt: new Date() }
              : m
          )
        )
      }, 900)

      // שמירת הודעת המשתמש ב-Cloud Firestore
      saveMessage(ACTIVE_SESSION_ID, "user", userMessage.content, detectDevice(), false, undefined, undefined, "read").catch((err) =>
        console.warn("Could not save user message to Firestore:", err)
      )

      const controller = new AbortController()
      setAbortController(controller)

      try {
        const now = new Date()
        const clientDate = now.toLocaleDateString("he-IL", {
          weekday: "long",
          year: "numeric",
          month: "long",
          day: "numeric",
        })
        const clientTime = now.toLocaleTimeString("he-IL", {
          hour: "2-digit",
          minute: "2-digit",
        })

        const deviceId = getOrCreateDeviceId()
        const targetUserId = currentSession?.userId || "user_rami_masarweh"
        const authHeaders = await getAuthHeaders()

        const response = await fetch("/api/chat", {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            ...authHeaders,
          },
          body: JSON.stringify({
            messages: [...messages, userMessage].map((m) => ({
              role: m.role,
              content: m.content,
              imageData: m.imageData,
            })),
            model: selectedModel,
            currentDate: `יום ${clientDate}`,
            currentTime: clientTime,
            userId: targetUserId,
            deviceId,
          }),
          signal: controller.signal,
        })

        if (!response.ok) {
          let errData: {
            error?: string
            requiresPairing?: boolean
            message?: string
            userId?: string
            userName?: string
            phone?: string
          } = {}

          try {
            // Read stream only once to prevent "body stream already read" TypeError
            const rawBody = await response.text()
            try {
              errData = JSON.parse(rawBody)
            } catch {
              errData = { message: rawBody }
            }
          } catch {
            errData = { message: `שגיאת תקשורת (${response.status})` }
          }

          // Unpack nested JSON error message if present (e.g. from upstream Gemini API)
          let finalErrorMessage = errData.message || errData.error || `שגיאת אימות / תקשורת (${response.status})`
          if (typeof finalErrorMessage === "string" && finalErrorMessage.startsWith("{")) {
            try {
              const parsed = JSON.parse(finalErrorMessage)
              if (parsed?.error?.message) {
                finalErrorMessage = parsed.error.message
              }
            } catch {}
          }
          if (
            typeof finalErrorMessage === "string" &&
            (finalErrorMessage.includes("503") ||
              finalErrorMessage.includes("UNAVAILABLE") ||
              finalErrorMessage.includes("high demand"))
          ) {
            finalErrorMessage = "עומס רגעי בענן המודלים. המערכת שומרת על הנתונים שלך, אנא לחץ שוב 'שלח'."
          }

          // במידה ונדרש אימות מכשיר נוסף (OTP / Device Pairing)
          if (errData.requiresPairing || errData.error === "UNAUTHORIZED_DEVICE") {
            setMessages((prev) => prev.filter((msg) => msg.id !== assistantMessage.id))
            setIsStreaming(false)
            setAbortController(null)

            setPairingModalData({
              isOpen: true,
              userId: errData.userId || targetUserId,
              userName: errData.userName || currentSession?.name || "ראמי מסארוה",
              phone: errData.phone || currentSession?.phone || "050-8860896",
              pendingMessage: { content, imageData },
            })
            return
          }

          throw new Error(finalErrorMessage)
        }

        const responseIntent = response.headers.get("X-Noa-Intent")
        let resolvedCounterData: CounterKnowledgeBundle | undefined

        const counterPromise =
          responseIntent === "counter_sales_training"
            ? fetch("/api/counter-knowledge", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({
                  messages: [...messages, userMessage].map((m) => ({
                    role: m.role,
                    content: m.content,
                  })),
                }),
                signal: controller.signal,
              })
                .then((r) => (r.ok ? r.json() : null))
                .then((data) => {
                  if (data?.counterData) {
                    resolvedCounterData = data.counterData as CounterKnowledgeBundle
                    setMessages((prev) =>
                      prev.map((msg) =>
                        msg.id === assistantMessage.id
                          ? { ...msg, counterData: resolvedCounterData }
                          : msg
                      )
                    )
                  }
                })
                .catch(() => {})
            : Promise.resolve()

        const reader = response.body?.getReader()
        const decoder = new TextDecoder()

        if (!reader) {
          throw new Error("No response body")
        }

        let accumulatedContent = ""

        while (true) {
          const { done, value } = await reader.read()

          if (done) break

          // First incoming chunk indicates data source query has responded & recipient has read
          setIsSkuSearching(false)

          const chunk = decoder.decode(value, { stream: true })
          accumulatedContent += chunk

          setMessages((prev) =>
            prev.map((msg) => {
              if (msg.id === assistantMessage.id) {
                return {
                  ...msg,
                  content: accumulatedContent,
                  ...(resolvedCounterData ? { counterData: resolvedCounterData } : {}),
                }
              }
              if (msg.id === userMessageId && msg.status !== "read") {
                return { ...msg, status: "read", readAt: new Date() }
              }
              return msg
            }),
          )
        }

        await counterPromise

        // שמירת תשובת נועה ב-Cloud Firestore לסנכרון מלא
        if (accumulatedContent.trim()) {
          saveMessage(
            ACTIVE_SESSION_ID,
            "model",
            accumulatedContent,
            "pc",
            false,
            resolvedCounterData ? { counterData: resolvedCounterData } : undefined
          ).catch((err) =>
            console.warn("Could not save assistant message to Firestore:", err)
          )
        }
      } catch (e) {
        if (e instanceof Error && e.name === "AbortError") {
          setMessages((prev) =>
            prev.map((msg) =>
              msg.id === assistantMessage.id ? { ...msg, content: msg.content || "[Cancelled]" } : msg,
            ),
          )
        } else {
          console.error("Error sending message:", e)
          setError(e instanceof Error ? e.message : "An error occurred")
          setMessages((prev) => prev.filter((msg) => msg.id !== assistantMessage.id))
        }
      } finally {
        setIsStreaming(false)
        setIsSkuSearching(false)
        setSearchingSku(null)
        setAbortController(null)
      }
    },
    [messages, isStreaming, selectedModel],
  )

  const retry = useCallback(() => {
    if (messages.length === 0) return
    const lastUserMessage = [...messages].reverse().find((m) => m.role === "user")
    if (lastUserMessage) {
      const index = messages.findIndex((m) => m.id === lastUserMessage.id)
      setMessages(messages.slice(0, index))
      setError(null)
      setTimeout(() => sendMessage(lastUserMessage.content, lastUserMessage.imageData), 100)
    }
  }, [messages, sendMessage])

  const stopStreaming = useCallback(() => {
    setIsSkuSearching(false)
    setSearchingSku(null)
    if (abortController) {
      abortController.abort()
    }
  }, [abortController])

  const clearChat = useCallback(() => {
    if (abortController) {
      abortController.abort()
      setAbortController(null)
    }
    setIsStreaming(false)
    setMessages([])
    setError(null)
    try {
      localStorage.removeItem(STORAGE_KEY)
    } catch (e) {
      console.error("Failed to clear localStorage:", e)
    }
    setIsClearConfirmOpen(false)
  }, [abortController])

  const handleStartNewSession = useCallback(() => {
    if (messages.length > 0) {
      setIsClearConfirmOpen(true)
    } else {
      clearChat()
    }
  }, [messages.length, clearChat])

  if (activeView === "branch_builder") {
    return (
      <VisualBranchBuilder
        onBackToChat={() => setActiveView("chat")}
        userName={currentSession ? currentSession.name : "ראמי מסארוה"}
      />
    )
  }

  return (
    <div
      className="relative h-dvh w-full max-w-[100vw] overflow-hidden flex flex-col bg-stone-50"
      dir="rtl"
    >
      {/* Ambient Video Background Layer */}
      <VideoBackground isStreaming={isStreaming} />

      {/* Compact Mobile-First Top App Bar (<= 56px + safe area top) */}
      <header
        id="chat-header-bar"
        className="relative z-20 shrink-0 w-full border-b border-stone-200/80 bg-white/92 backdrop-blur-md pt-[env(safe-area-inset-top)]"
      >
        <div className="max-w-5xl mx-auto h-14 px-3 sm:px-5 flex items-center justify-between gap-2">
          {/* Brand Lockup (1 clean horizontal row, zero pill clutter) */}
          <div className="flex items-center gap-2.5 min-w-0">
            <img
              src="/assets/noa-profile.png"
              alt="נועה — מדריכת הדלפק החכמה | ח. סבן"
              className="w-9 h-9 rounded-full object-cover object-top border border-stone-200 shadow-2xs shrink-0"
              referrerPolicy="no-referrer"
            />
            <div className="min-w-0 leading-tight">
              <div className="flex items-center gap-1.5">
                <span className="text-sm sm:text-[15px] font-bold text-stone-900 truncate">
                  נועה · מדריכת הדלפק
                </span>
              </div>
              <p className="text-[11px] text-stone-500 truncate">
                ח. סבן חומרי בניין · {currentSession ? currentSession.name : "ראמי מסארוה"}
              </p>
            </div>
          </div>

          {/* Actions Toolbar */}
          <div id="chat-header-actions" className="flex items-center gap-1.5 shrink-0">
            <PWAInstallButton />

            {/* Quick Inventory Button (Visible on all viewports, 44px touch target on mobile) */}
            <Button
              id="product-inventory-toggle-button"
              onClick={() => setIsInventoryOpen(true)}
              variant="ghost"
              size="sm"
              className="min-h-[44px] min-w-[44px] md:min-h-[36px] md:min-w-0 px-2.5 md:px-3 rounded-xl bg-sky-50 hover:bg-sky-100 text-sky-900 border border-sky-200/80 font-semibold text-xs flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
              title="מאגר מלאי מוצרים (מילון_לוגיסטי)"
              aria-label="מאגר מלאי מוצרים"
            >
              <Boxes className="w-4 h-4 text-sky-700 shrink-0" />
              <span className="hidden md:inline">מאגר מלאי</span>
            </Button>

            {/* Desktop Secondary Actions */}
            <div className="hidden md:flex items-center gap-1.5">
              <Link
                href="/kiosk"
                className="min-h-[36px] px-3 rounded-xl bg-stone-100 hover:bg-stone-200/80 text-stone-900 border border-stone-200/80 font-semibold text-xs flex items-center gap-1.5 transition-colors"
                title="פתח את עמדת הקיוסק הטכנית ללקוחות הסניף"
              >
                <MonitorSmartphone className="w-4 h-4 text-emerald-700 shrink-0" />
                <span>קיוסק</span>
              </Link>

              <Button
                id="kiosk-inbox-toggle-button"
                onClick={() => setIsKioskInboxOpen(true)}
                variant="ghost"
                size="sm"
                className="min-h-[36px] px-3 rounded-xl bg-white hover:bg-stone-100 text-stone-900 border border-stone-200/80 font-semibold text-xs flex items-center gap-1.5 transition-colors cursor-pointer"
                title="מענה בזמן אמת ללקוחות עמדת הקיוסק"
              >
                <Headset className="w-4 h-4 text-emerald-700 shrink-0" />
                <span>פניות קיוסק</span>
                {kioskSessions.filter((s) => s.status === "waiting_specialist").length > 0 && (
                  <span className="font-mono tabular-nums text-[11px] bg-emerald-700 text-white px-1.5 py-0.5 rounded-md">
                    {kioskSessions.filter((s) => s.status === "waiting_specialist").length}
                  </span>
                )}
              </Button>

              <Button
                id="whatsapp-simulator-toggle-button"
                onClick={() => setIsWhatsAppSimulatorOpen(true)}
                variant="ghost"
                size="sm"
                className="min-h-[36px] px-3 rounded-xl bg-emerald-50 hover:bg-emerald-100 text-emerald-900 border border-emerald-200/80 font-semibold text-xs flex items-center gap-1.5 transition-colors cursor-pointer"
                title="סימולטור מענה וואטסאפ ללקוחות"
                aria-label="מענה וואטסאפ ללקוחות"
              >
                <MessageSquare className="w-4 h-4 text-emerald-700 shrink-0" />
                <span>וואטסאפ</span>
              </Button>

              <Button
                id="branch-builder-toggle-button"
                onClick={() => setActiveView("branch_builder")}
                variant="ghost"
                size="sm"
                className="min-h-[36px] px-3 rounded-xl bg-stone-100 hover:bg-stone-200/80 text-stone-800 border border-stone-200/80 font-semibold text-xs flex items-center gap-1.5 transition-colors cursor-pointer"
                title="בונה הענפים הלוגיסטי"
                aria-label="בונה ענפים"
              >
                <GitBranch className="w-4 h-4 text-purple-700 shrink-0" />
                <span>בונה ענפים</span>
              </Button>

              <Button
                id="voice-auto-speak-toggle"
                onClick={toggleAutoSpeak}
                variant="ghost"
                size="sm"
                className={cn(
                  "min-h-[36px] px-3 rounded-xl font-semibold text-xs flex items-center gap-1.5 transition-colors cursor-pointer border",
                  autoSpeakEnabled
                    ? "bg-emerald-50 hover:bg-emerald-100 text-emerald-800 border-emerald-200"
                    : "bg-stone-100 hover:bg-stone-200/80 text-stone-700 border-stone-200/80",
                )}
                title={autoSpeakEnabled ? "קול אוטומטי פעיל" : "הקראה לפי דרישה"}
                aria-label={autoSpeakEnabled ? "השתקת קול נועה" : "הפעלת קול נועה"}
              >
                {autoSpeakEnabled ? (
                  <Volume2 className="w-4 h-4 text-emerald-700 shrink-0" />
                ) : (
                  <VolumeX className="w-4 h-4 text-stone-500 shrink-0" />
                )}
                <span>{autoSpeakEnabled ? "קול פעיל" : "קול"}</span>
              </Button>

              <VideoBackgroundSettingsButton isStreaming={isStreaming} />

              <Button
                id="device-auth-toggle-button"
                onClick={() => setIsAuthModalOpen(true)}
                variant="ghost"
                size="sm"
                className="min-h-[36px] px-3 rounded-xl bg-stone-100 hover:bg-stone-200/80 text-stone-800 font-semibold text-xs flex items-center gap-1.5 transition-colors cursor-pointer border border-stone-200/80"
                aria-label="נעילת מכשיר וסנכרון ענן"
                title="נעילת מכשיר וסנכרון ענן"
              >
                <ShieldCheck className="w-4 h-4 text-emerald-700 shrink-0" />
                <span>חיבור ענן</span>
              </Button>

              <Button
                id="clear-history-button"
                onClick={handleStartNewSession}
                variant="ghost"
                size="sm"
                className="min-h-[36px] px-3 rounded-xl bg-stone-100 hover:bg-stone-200/80 text-stone-800 font-semibold text-xs flex items-center gap-1.5 transition-colors cursor-pointer border border-stone-200/80"
                aria-label="התחל שיחה חדשה"
                title="התחל שיחה חדשה"
              >
                <RotateCcw className="w-4 h-4 text-stone-600 shrink-0" />
                <span>שיחה חדשה</span>
              </Button>
            </div>

            {/* Mobile Overflow Menu (keeps header uncrowded & <= 56px) */}
            <div className="md:hidden">
              <DropdownMenu dir="rtl">
                <DropdownMenuTrigger asChild>
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    className="min-h-[44px] min-w-[44px] rounded-xl bg-stone-100 hover:bg-stone-200 text-stone-700 border border-stone-200/80 cursor-pointer"
                    aria-label="תפריט פעולות"
                  >
                    <MoreVertical className="w-5 h-5" />
                  </Button>
                </DropdownMenuTrigger>
                <DropdownMenuContent
                  align="end"
                  sideOffset={8}
                  className="w-56 rounded-2xl p-1.5 bg-white border border-stone-200 shadow-xl z-50 [direction:rtl]"
                >
                  <DropdownMenuItem
                    onClick={handleStartNewSession}
                    className="min-h-[44px] rounded-xl gap-2.5 text-sm font-medium text-stone-800 cursor-pointer"
                  >
                    <RotateCcw className="w-4 h-4 text-stone-600" />
                    <span>שיחה חדשה</span>
                  </DropdownMenuItem>
                  <DropdownMenuItem
                    asChild
                    className="min-h-[44px] rounded-xl gap-2.5 text-sm font-medium text-stone-900 cursor-pointer"
                  >
                    <Link href="/kiosk">
                      <MonitorSmartphone className="w-4 h-4 text-emerald-700" />
                      <span>עמדת קיוסק טכנית</span>
                    </Link>
                  </DropdownMenuItem>
                  <DropdownMenuItem
                    onClick={() => setIsKioskInboxOpen(true)}
                    className="min-h-[44px] rounded-xl gap-2.5 text-sm font-medium text-stone-900 cursor-pointer"
                  >
                    <Headset className="w-4 h-4 text-emerald-700" />
                    <span>פניות מומחה מהקיוסק ({kioskSessions.length})</span>
                  </DropdownMenuItem>
                  <DropdownMenuItem
                    onClick={() => setIsWhatsAppSimulatorOpen(true)}
                    className="min-h-[44px] rounded-xl gap-2.5 text-sm font-medium text-emerald-800 cursor-pointer"
                  >
                    <MessageSquare className="w-4 h-4 text-emerald-600" />
                    <span>מענה וואטסאפ ללקוחות</span>
                  </DropdownMenuItem>
                  <DropdownMenuItem
                    onClick={() => setActiveView("branch_builder")}
                    className="min-h-[44px] rounded-xl gap-2.5 text-sm font-medium text-stone-800 cursor-pointer"
                  >
                    <GitBranch className="w-4 h-4 text-purple-600" />
                    <span>בונה ענפים לוגיסטי</span>
                  </DropdownMenuItem>
                  <DropdownMenuItem
                    onClick={toggleAutoSpeak}
                    className="min-h-[44px] rounded-xl gap-2.5 text-sm font-medium text-stone-800 cursor-pointer"
                  >
                    {autoSpeakEnabled ? (
                      <Volume2 className="w-4 h-4 text-emerald-600" />
                    ) : (
                      <VolumeX className="w-4 h-4 text-stone-500" />
                    )}
                    <span>{autoSpeakEnabled ? "השתק הקראה אוטומטית" : "הפעל הקראה אוטומטית"}</span>
                  </DropdownMenuItem>
                  <DropdownMenuSeparator />
                  <DropdownMenuItem
                    onClick={() => setIsAuthModalOpen(true)}
                    className="min-h-[44px] rounded-xl gap-2.5 text-sm font-medium text-stone-700 cursor-pointer"
                  >
                    <ShieldCheck className="w-4 h-4 text-emerald-600" />
                    <span>סטטוס מכשיר וסנכרון</span>
                  </DropdownMenuItem>
                  <DropdownMenuItem
                    onClick={handleSeedConversation}
                    disabled={isSeeding}
                    className="min-h-[44px] rounded-xl gap-2.5 text-sm font-medium text-stone-700 cursor-pointer"
                  >
                    <Sparkles className="w-4 h-4 text-amber-600" />
                    <span>{isSeeding ? "מרענן הקשר..." : "סנכרן הקשר שיחה"}</span>
                  </DropdownMenuItem>
                </DropdownMenuContent>
              </DropdownMenu>
            </div>
          </div>
        </div>
      </header>

      {/* Non-overlapping Security/Auth Alert Banner */}
      {authBanner && (
        <div
          className={cn(
            "relative z-20 shrink-0 mx-3 sm:mx-auto sm:max-w-3xl sm:w-full mt-2 px-3 py-2.5 rounded-xl border flex items-center justify-between gap-2 text-xs font-medium",
            authBanner.type === "success"
              ? "bg-emerald-50 border-emerald-200 text-emerald-900"
              : "bg-red-50 border-red-200 text-red-900"
          )}
        >
          <div className="flex items-center gap-2 min-w-0">
            {authBanner.type === "success" ? (
              <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
            ) : (
              <ShieldAlert className="w-4 h-4 text-red-600 shrink-0" />
            )}
            <span className="truncate">{authBanner.message}</span>
          </div>
          <button
            type="button"
            onClick={() => setAuthBanner(null)}
            className="min-h-[32px] min-w-[32px] flex items-center justify-center text-stone-500 hover:text-stone-800 rounded-lg cursor-pointer shrink-0"
            aria-label="סגור התראה"
          >
            ✕
          </button>
        </div>
      )}

      {/* Scrollable Chat Viewport */}
      <main className="relative z-10 flex-1 min-h-0 w-full flex flex-col">
        <MessageList
          messages={messages}
          isStreaming={isStreaming}
          error={error}
          onRetry={retry}
          isLoaded={isLoaded}
          onSendMessage={sendMessage}
          speakingMessageId={speakingMessageId}
          isLoadingSpeech={isLoadingSpeech}
          onToggleSpeech={speak}
        />
      </main>

      {/* Bottom Safe-Area Docked Composer */}
      <Composer
        onSend={sendMessage}
        onStop={() => {
          stopSpeech()
          stopStreaming()
        }}
        isStreaming={isStreaming}
        disabled={!!error}
        selectedModel={selectedModel}
        onModelChange={handleModelChange}
        isSkuSearching={isSkuSearching}
        searchingSku={searchingSku}
      />

      <OfflineIndicator />

      {/* Confirmation Dialog for Clearing Chat and Starting New Session */}
      <AlertDialog open={isClearConfirmOpen} onOpenChange={setIsClearConfirmOpen}>
        <AlertDialogContent
          id="clear-chat-dialog"
          className="max-w-md bg-white border border-stone-200 shadow-2xl rounded-2xl p-6"
          dir="rtl"
        >
          <AlertDialogHeader className="text-right space-y-2">
            <AlertDialogTitle className="text-base sm:text-lg font-bold text-stone-900 flex items-center gap-2">
              <RotateCcw className="w-5 h-5 text-amber-600 shrink-0" />
              <span>להתחיל שיחה חדשה?</span>
            </AlertDialogTitle>
            <AlertDialogDescription className="text-stone-600 text-sm leading-relaxed text-right">
              פעולה זו תמחק את כל היסטוריית ההודעות בשיחה הנוכחית עם נועה, ותפתח סשן עבודה חדש ונקי.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter className="flex-row-reverse justify-start gap-2.5 mt-5 sm:space-x-0">
            <AlertDialogAction
              id="confirm-clear-history-button"
              onClick={clearChat}
              className="bg-red-600 hover:bg-red-700 active:bg-red-800 text-white rounded-xl text-xs font-semibold px-4 py-2.5 flex items-center gap-1.5 transition-colors cursor-pointer shadow-xs"
            >
              <Trash2 className="w-3.5 h-3.5" />
              <span>כן, נקה והתחל שיחה חדשה</span>
            </AlertDialogAction>
            <AlertDialogCancel
              id="cancel-clear-history-button"
              className="rounded-xl text-xs font-medium px-4 py-2.5 border-stone-200 hover:bg-stone-100 text-stone-700 cursor-pointer"
            >
              ביטול
            </AlertDialogCancel>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {/* Device Authentication and Hardware Binding Modal */}
      <DeviceAuthModal
        isOpen={isAuthModalOpen}
        onClose={() => setIsAuthModalOpen(false)}
        currentSession={currentSession}
        onSessionUpdated={(newSession) => {
          setCurrentSession(newSession)
          setAuthBanner({
            message: `המכשיר סונכרן וננעל בהצלחה עבור ${newSession.name} (${newSession.role})!`,
            type: "success",
          })
        }}
        onRequestPairing={() => {
          setIsAuthModalOpen(false)
          setPairingModalData({
            isOpen: true,
            userId: currentSession?.userId || "user_rami_masarweh",
            userName: currentSession?.name || "ראמי מסארוה",
            phone: currentSession?.phone || "050-8860896",
          })
        }}
      />

      {/* Device Pairing (OTP) Modal for additional devices (e.g. PC + Samsung) */}
      {pairingModalData && (
        <DevicePairingModal
          isOpen={pairingModalData.isOpen}
          onClose={() => setPairingModalData(null)}
          userId={pairingModalData.userId}
          userName={pairingModalData.userName}
          phone={pairingModalData.phone}
          onPairingSuccess={(newSession) => {
            setCurrentSession(newSession)
            setAuthBanner({
              message: `מכשיר נוסף (${newSession.deviceModel}) אומת ואושר בהצלחה עבור ${newSession.name}!`,
              type: "success",
            })
            const pending = pairingModalData.pendingMessage
            setPairingModalData(null)

            // המשך השיחה בצורה חלקה ללא צורך בהקלדה מחדש
            if (pending) {
              setTimeout(() => {
                sendMessage(pending.content, pending.imageData)
              }, 400)
            }
          }}
        />
      )}

      {/* WhatsApp Customer Response Simulator (4 Core Branches) */}
      <WhatsAppReplySimulator
        isOpen={isWhatsAppSimulatorOpen}
        onClose={() => setIsWhatsAppSimulatorOpen(false)}
        onFlyToBranch={() => {
          setIsWhatsAppSimulatorOpen(false)
          setActiveView("branch_builder")
        }}
      />

      {/* Live Inventory Browser (מילון_לוגיסטי) */}
      <ProductInventoryModal
        isOpen={isInventoryOpen}
        onClose={() => setIsInventoryOpen(false)}
        onSendProductToChat={(promptText) => {
          sendMessage(promptText)
        }}
      />

      {/* Live Kiosk Customer Specialist Inbox */}
      <KioskStaffInboxModal
        isOpen={isKioskInboxOpen}
        onClose={() => setIsKioskInboxOpen(false)}
        staffName={currentSession ? currentSession.name : "ראמי מסארוה"}
        sessions={kioskSessions}
      />
    </div>
  )
}
