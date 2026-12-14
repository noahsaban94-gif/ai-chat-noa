"use client"

import { useState, useEffect, useCallback, useRef, useMemo } from "react"
import Link from "next/link"
import {
  RotateCcw,
  Trash2,
  Sparkles,
  Database,
  ShieldCheck,
  ShieldAlert,
  Lock,
  CheckCircle2,
  Volume2,
  VolumeX,
  ChevronDown,
  Package,
  MonitorSmartphone,
  Inbox,
  MessageCircle,
  GitBranch,
  Video,
  Cloud,
  LayoutGrid,
} from "lucide-react"
import { toast } from "sonner"
import { MessageList } from "./message-list"
import { Composer, type AIModel } from "./composer"
import { Button } from "@/components/ui/button"
import { VideoBackground } from "./video-background"
import { PWAInstallButton } from "@/components/pwa/pwa-install-button"
import { OfflineIndicator } from "@/components/pwa/offline-indicator"
import { DeviceAuthModal } from "./device-auth-modal"
import { DevicePairingModal } from "./device-pairing-modal"
import { SkuLockToolbar } from "./sku-lock-toolbar"
import { AcceptanceTestsDialog } from "./acceptance-tests-dialog"
import { SheetsConnectionDialog } from "./sheets-connection-dialog"
import { useSpeech } from "@/hooks/use-speech"
import { cn } from "@/lib/utils"
import {
  getOrCreateDeviceId,
  getCurrentDeviceSession,
  handleDeviceActivation,
} from "@/lib/device-auth"
import type { DeviceSession } from "@/lib/types/device-auth"
import {
  listenToConversation,
  saveMessage,
  saveEnrichmentAuditLog,
  detectDevice,
  ACTIVE_SESSION_ID,
  messageDocumentToUIMessage,
} from "@/lib/conversation-memory"
import { seedFirestoreConversations } from "@/lib/seed-conversations"
import {
  FirebaseUnauthorizedDomainError,
  getAccessToken,
  googleSignIn,
} from "@/lib/firebase-auth"
import { extractExactSkuFromText, normalizeSku } from "@/lib/product-dictionary"
import { buildLockedProductAdvisorCard } from "@/lib/product-enrichment-engine"
import type {
  DictionaryProductRecord,
  ProductAdvisorCardData,
} from "@/lib/types/product-advisor"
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
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"

// Data model for messages
export interface Message {
  id: string
  role: "user" | "assistant"
  content: string
  createdAt: Date
  imageData?: string
  device?: "pc" | "samsung_mobile" | "whatsapp"
  isNormalizedOrder?: boolean
  selectedSku?: string
  advisorCard?: ProductAdvisorCardData
  orderData?: Record<string, unknown>
}

const STORAGE_KEY = "chat-messages"
const MODEL_STORAGE_KEY = "chat-selected-model"
const SKU_STORAGE_KEY = "noa-advisor-selected-sku"
const DICT_STORAGE_KEY = "noa-advisor-live-dictionary"

function generateId(): string {
  return `${Date.now()}-${Math.random().toString(36).substring(2, 9)}`
}

async function safeReadJsonResponse<T extends Record<string, unknown>>(
  res: Response,
): Promise<{ data: T; rawText: string }> {
  const rawText = await res.text()
  if (!rawText) {
    return { data: {} as T, rawText: "" }
  }
  try {
    return { data: JSON.parse(rawText) as T, rawText }
  } catch {
    const isHtml = rawText.trimStart().startsWith("<")
    let message = rawText
    if (isHtml) {
      message =
        res.status === 403
          ? "הגישה נדחתה זמנית (403) על ידי שרת התצוגה המקדימה/האירוח. נא לרענן את הדף או לפתוח מחדש את התצוגה המקדימה מתוך AI Studio ולנסות שוב."
          : `שגיאת שרת (${res.status}) בעיבוד הבקשה`
    }
    return {
      data: { message } as unknown as T,
      rawText,
    }
  }
}

export function ChatShell() {
  const [messages, setMessages] = useState<Message[]>([])
  const messagesRef = useRef<Message[]>(messages)
  useEffect(() => {
    messagesRef.current = messages
  }, [messages])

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

  // 🔒 Product Identity Lock & Live Google Sheets Dictionary State
  const [selectedSku, setSelectedSku] = useState<string | null>(null)
  const [liveDictionaryRecords, setLiveDictionaryRecords] = useState<
    Record<string, DictionaryProductRecord>
  >({})
  const liveDictionaryRef = useRef<Record<string, DictionaryProductRecord>>({})
  useEffect(() => {
    liveDictionaryRef.current = liveDictionaryRecords
  }, [liveDictionaryRecords])

  const [sheetsStatus, setSheetsStatus] = useState<{
    connected: boolean
    title?: string
    count?: number
    error?: string
  } | null>(null)
  const [isSyncingSheets, setIsSyncingSheets] = useState(false)
  const [isAcceptanceTestsOpen, setIsAcceptanceTestsOpen] = useState(false)
  const [isVideoSettingsOpen, setIsVideoSettingsOpen] = useState(false)
  const [sheetsDialogOpen, setSheetsDialogOpen] = useState(false)
  const [unauthorizedDomainInfo, setUnauthorizedDomainInfo] = useState<{
    hostname: string
    projectId: string
    consoleUrl: string
  } | null>(null)

  // Device Binding & Hardware Session State
  const [currentSession, setCurrentSession] = useState<DeviceSession | null>(null)
  const [isAuthModalOpen, setIsAuthModalOpen] = useState(false)
  const [authBanner, setAuthBanner] = useState<{
    message: string
    type: "success" | "error"
  } | null>(null)
  const [pairingModalData, setPairingModalData] = useState<{
    isOpen: boolean
    userId: string
    userName: string
    phone: string
    pendingMessage?: { content: string; imageData?: string; explicitSku?: string }
  } | null>(null)

  const activeCard = useMemo(() => {
    if (!selectedSku) return null
    return buildLockedProductAdvisorCard({
      selectedSku,
      liveRecords: liveDictionaryRecords,
    })
  }, [selectedSku, liveDictionaryRecords])

  // Speech engine for Noa (Hebrew female voice)
  const {
    speakingMessageId,
    isLoading: isLoadingSpeech,
    autoSpeakEnabled,
    speak,
    stop: stopSpeech,
    toggleAutoSpeak,
  } = useSpeech()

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

  // Initialize device binding & check activation token in URL (?token=...)
  useEffect(() => {
    const session = getCurrentDeviceSession()
    if (session) {
      setCurrentSession(session)
    }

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

  // Listen to Cloud Firestore in real time
  useEffect(() => {
    let unsubscribe: (() => void) | undefined
    try {
      unsubscribe = listenToConversation(ACTIVE_SESSION_ID, (firestoreDocs) => {
        if (firestoreDocs && firestoreDocs.length > 0) {
          setIsFirestoreConnected(true)
          if (!isStreamingRef.current) {
            const uiMsgs: Message[] = firestoreDocs.map((doc) => {
              const base = messageDocumentToUIMessage(doc)
              const hasCard = Boolean(doc.orderData?.hasAdvisorCard)
              if (base.role === "assistant" && hasCard && base.selectedSku) {
                return {
                  ...base,
                  advisorCard: buildLockedProductAdvisorCard({
                    selectedSku: base.selectedSku,
                    liveRecords: liveDictionaryRef.current,
                  }),
                }
              }
              return base
            })
            setMessages(uiMsgs)
          }
        } else {
          seedFirestoreConversations(false)
            .then((res) => {
              if (res.success) {
                setIsFirestoreConnected(true)
              }
            })
            .catch((err) => console.warn("Auto-seed error:", err))
        }
      })
    } catch (e) {
      console.warn("Firestore listener not connected, falling back to local storage:", e)
    }

    return () => {
      if (unsubscribe) unsubscribe()
    }
  }, [])

  // Load persisted messages, model, SKU lock, and synced dictionary from localStorage on mount
  useEffect(() => {
    try {
      const savedDict = localStorage.getItem(DICT_STORAGE_KEY)
      let parsedDict: Record<string, DictionaryProductRecord> = {}
      if (savedDict) {
        parsedDict = JSON.parse(savedDict) as Record<string, DictionaryProductRecord>
        setLiveDictionaryRecords(parsedDict)
        const count = Object.keys(parsedDict).length
        if (count > 0) {
          setSheetsStatus({ connected: true, count })
        }
      }

      const savedSku = localStorage.getItem(SKU_STORAGE_KEY)
      if (savedSku) {
        setSelectedSku(savedSku)
      }

      const stored = localStorage.getItem(STORAGE_KEY)
      if (stored && messagesRef.current.length === 0) {
        const parsed = JSON.parse(stored) as Message[]
        const messagesWithDates = parsed.map((msg) => ({
          ...msg,
          createdAt: new Date(msg.createdAt),
          advisorCard:
            msg.role === "assistant" && msg.selectedSku && msg.advisorCard
              ? buildLockedProductAdvisorCard({
                  selectedSku: msg.selectedSku,
                  liveRecords: parsedDict,
                })
              : msg.advisorCard,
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
  }, [])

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
      const res = await seedFirestoreConversations(true)
      if (res.success) {
        setIsFirestoreConnected(true)
      }
    } catch (err) {
      console.error("Failed to seed conversation in Firestore:", err)
    } finally {
      setIsSeeding(false)
    }
  }, [])

  // Lock & display a specific product strictly by exact SKU
  const handleSelectSku = useCallback(
    (rawSku: string) => {
      const normalized = normalizeSku(rawSku)
      if (!normalized) return

      stopSpeech()
      setError(null)

      const card = buildLockedProductAdvisorCard({
        selectedSku: normalized,
        liveRecords: liveDictionaryRef.current,
      })

      setSelectedSku(card.sku)
      try {
        localStorage.setItem(SKU_STORAGE_KEY, card.sku)
      } catch {}

      const isMismatch = card.knowledgeStatus === "נדרשת בדיקת התאמה"
      const summaryText = isMismatch
        ? `נדרשת בדיקת התאמה עבור מק"ט ${card.sku}: ${card.identityLock.mismatchReason || "המק\"ט לא תואם לרשומה מאומתת במילון הלוגיסטי."}`
        : `זהות המוצר ננעלה למק"ט ${card.sku} (${card.officialName}). כל נתון מוצג לפי מקור מאומת בלבד — שדות ללא מקור יצרן מסומנים בהתאם. באפשרותך לבחור שאלת הדרכה ממוקדת מהכרטיס או לשאול שאלה נוספת.`

      const userMsg: Message = {
        id: generateId(),
        role: "user",
        content: `בדיקת מק"ט ${card.sku}`,
        createdAt: new Date(),
        selectedSku: card.sku,
      }

      const assistantMsg: Message = {
        id: generateId(),
        role: "assistant",
        content: summaryText,
        createdAt: new Date(),
        selectedSku: card.sku,
        advisorCard: card,
        orderData: {
          selectedSku: card.sku,
          hasAdvisorCard: true,
          knowledgeStatus: card.knowledgeStatus,
          knowledgeScore: card.knowledgeScore.scorePercent,
        },
      }

      setMessages((prev) => [...prev, userMsg, assistantMsg])

      const device = detectDevice()
      saveMessage(ACTIVE_SESSION_ID, "user", userMsg.content, device, false, {
        selectedSku: card.sku,
      }).catch((err) => console.warn("Could not save SKU lookup user message:", err))

      saveMessage(ACTIVE_SESSION_ID, "model", summaryText, device, false, {
        selectedSku: card.sku,
        hasAdvisorCard: true,
        knowledgeStatus: card.knowledgeStatus,
        knowledgeScore: card.knowledgeScore.scorePercent,
      }).catch((err) => console.warn("Could not save SKU lookup assistant message:", err))

      saveEnrichmentAuditLog({
        sku: card.sku,
        officialName: card.officialName,
        action: isMismatch ? "mismatch_blocked" : "lookup",
        knowledgeScore: card.knowledgeScore.scorePercent,
        knowledgeStatus: card.knowledgeStatus,
        dictionaryOrigin: card.dictionaryOrigin,
        missingFieldLabels: card.knowledgeScore.missingFields.map((f) => f.label),
        userId: currentSession?.userId,
      }).catch(() => {})
    },
    [currentSession?.userId, stopSpeech],
  )

  const handleClearSku = useCallback(() => {
    setSelectedSku(null)
    try {
      localStorage.removeItem(SKU_STORAGE_KEY)
    } catch {}
    toast.info('נעילת המק"ט שוחררה — מעבר לייעוץ כללי')
  }, [])

  const applySyncedProducts = useCallback(
    (products: DictionaryProductRecord[], spreadsheetTitle?: string) => {
      const mapped: Record<string, DictionaryProductRecord> = {}
      for (const item of products) {
        const key = normalizeSku(item.sku)
        if (key) {
          mapped[key] = item
        }
      }

      setLiveDictionaryRecords(mapped)
      try {
        localStorage.setItem(DICT_STORAGE_KEY, JSON.stringify(mapped))
      } catch {}

      setSheetsStatus({
        connected: true,
        title: spreadsheetTitle,
        count: products.length,
      })

      setMessages((prev) =>
        prev.map((m) =>
          m.advisorCard && m.selectedSku
            ? {
                ...m,
                advisorCard: buildLockedProductAdvisorCard({
                  selectedSku: m.selectedSku,
                  liveRecords: mapped,
                }),
              }
            : m,
        ),
      )

      saveEnrichmentAuditLog({
        sku: selectedSku || "ALL",
        officialName: spreadsheetTitle || "מילון_לוגיסט",
        action: "sheets_synced",
        knowledgeScore: 100,
        knowledgeStatus: "מאומת",
        dictionaryOrigin: "google_sheets_live",
        missingFieldLabels: [],
        userId: currentSession?.userId,
      }).catch(() => {})

      toast.success(
        `טאב מילון_לוגיסט סונכרן בהצלחה (${products.length} רשומות${
          spreadsheetTitle ? ` · ${spreadsheetTitle}` : ""
        })`,
      )
    },
    [currentSession?.userId, selectedSku],
  )

  const handleSyncGoogleSheets = useCallback(async () => {
    setIsSyncingSheets(true)
    try {
      let token = await getAccessToken()
      if (!token) {
        const authResult = await googleSignIn()
        token = authResult?.accessToken || null
      }

      if (!token) {
        throw new Error('נדרש אישור גישה ל-Google Sheets לקריאת טאב "מילון_לוגיסט".')
      }

      const res = await fetch("/api/products", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ action: "sync_sheets" }),
      })

      const { data } = await safeReadJsonResponse<{
        error?: string
        message?: string
        products?: DictionaryProductRecord[]
        spreadsheetTitle?: string
      }>(res)
      if (!res.ok) {
        throw new Error(data.error || data.message || "שגיאה בסנכרון טאב מילון_לוגיסט")
      }

      applySyncedProducts(
        (data.products || []) as DictionaryProductRecord[],
        data.spreadsheetTitle,
      )
      setSheetsDialogOpen(false)
      setUnauthorizedDomainInfo(null)
    } catch (err: unknown) {
      if (
        err instanceof FirebaseUnauthorizedDomainError ||
        (err instanceof Error && err.message.includes("auth/unauthorized-domain"))
      ) {
        const info =
          err instanceof FirebaseUnauthorizedDomainError
            ? {
                hostname: err.hostname,
                projectId: err.projectId,
                consoleUrl: err.consoleUrl,
              }
            : {
                hostname: typeof window !== "undefined" ? window.location.hostname : "",
                projectId: "gen-lang-client-0128713331",
                consoleUrl:
                  "https://console.firebase.google.com/project/gen-lang-client-0128713331/authentication/settings",
              }
        setUnauthorizedDomainInfo(info)
        setSheetsDialogOpen(true)
        setSheetsStatus({
          connected: false,
          error: `הדומיין ${info.hostname} ממתין לאישור ב-Firebase Auth`,
        })
      } else {
        const msg = err instanceof Error ? err.message : "שגיאה בחיבור ל-Google Sheets"
        setSheetsStatus({ connected: false, error: msg })
        toast.error(msg)
      }
    } finally {
      setIsSyncingSheets(false)
    }
  }, [applySyncedProducts])

  const handleSyncPublicSheet = useCallback(
    async (spreadsheetUrlOrId: string): Promise<boolean> => {
      setIsSyncingSheets(true)
      try {
        const res = await fetch("/api/products", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            action: "sync_public_sheet",
            spreadsheetUrlOrId,
          }),
        })
        const { data } = await safeReadJsonResponse<{
          error?: string
          message?: string
          products?: DictionaryProductRecord[]
          spreadsheetTitle?: string
        }>(res)
        if (!res.ok) {
          throw new Error(data.error || data.message || "שגיאה בקריאת הגיליון")
        }
        applySyncedProducts(
          (data.products || []) as DictionaryProductRecord[],
          data.spreadsheetTitle,
        )
        return true
      } catch (err: unknown) {
        const msg = err instanceof Error ? err.message : "שגיאה בקריאת הגיליון"
        toast.error(msg)
        return false
      } finally {
        setIsSyncingSheets(false)
      }
    },
    [applySyncedProducts],
  )

  // Send a message to the AI (with optional explicit SKU lock)
  const sendMessage = useCallback(
    async (content: string, imageData?: string, explicitSku?: string) => {
      if ((!content.trim() && !imageData) || isStreaming) return

      stopSpeech()
      setError(null)

      const detectedSku = extractExactSkuFromText(content, liveDictionaryRef.current)
      const effectiveSku = explicitSku
        ? normalizeSku(explicitSku)
        : detectedSku || selectedSku || undefined

      const switchingSku = Boolean(effectiveSku && effectiveSku !== selectedSku)
      if (switchingSku && effectiveSku) {
        setSelectedSku(effectiveSku)
        try {
          localStorage.setItem(SKU_STORAGE_KEY, effectiveSku)
        } catch {}
      }

      // Attach a Product Advisor Card immediately when a new SKU is detected/locked in the prompt
      const shouldAttachCard = Boolean(effectiveSku && (switchingSku || detectedSku))
      const generatedCard =
        shouldAttachCard && effectiveSku
          ? buildLockedProductAdvisorCard({
              selectedSku: effectiveSku,
              liveRecords: liveDictionaryRef.current,
            })
          : undefined

      const userMessage: Message = {
        id: generateId(),
        role: "user",
        content: content.trim() || "נועה תציץ בתמונה",
        createdAt: new Date(),
        imageData,
        selectedSku: effectiveSku,
      }

      const assistantMessage: Message = {
        id: generateId(),
        role: "assistant",
        content: "",
        createdAt: new Date(),
        selectedSku: effectiveSku,
        advisorCard: generatedCard,
        orderData: effectiveSku
          ? {
              selectedSku: effectiveSku,
              hasAdvisorCard: Boolean(generatedCard),
            }
          : undefined,
      }

      const newMessages = [...messages, userMessage, assistantMessage]
      setMessages(newMessages)
      setIsStreaming(true)

      const device = detectDevice()
      saveMessage(
        ACTIVE_SESSION_ID,
        "user",
        userMessage.content,
        device,
        false,
        effectiveSku ? { selectedSku: effectiveSku } : undefined,
      ).catch((err) => console.warn("Could not save user message to Firestore:", err))

      if (generatedCard) {
        saveEnrichmentAuditLog({
          sku: generatedCard.sku,
          officialName: generatedCard.officialName,
          action:
            generatedCard.knowledgeStatus === "נדרשת בדיקת התאמה"
              ? "mismatch_blocked"
              : "lookup",
          knowledgeScore: generatedCard.knowledgeScore.scorePercent,
          knowledgeStatus: generatedCard.knowledgeStatus,
          dictionaryOrigin: generatedCard.dictionaryOrigin,
          missingFieldLabels: generatedCard.knowledgeScore.missingFields.map((f) => f.label),
          userId: currentSession?.userId,
        }).catch(() => {})
      }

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

        const response = await fetch("/api/chat", {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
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
            selectedSku: effectiveSku || null,
            liveDictionaryRecords: Object.values(liveDictionaryRef.current),
          }),
          signal: controller.signal,
        })

        if (!response.ok) {
          const { data: errData } = await safeReadJsonResponse<{
            error?: string
            requiresPairing?: boolean
            message?: string
            userId?: string
            userName?: string
            phone?: string
          }>(response)

          if (errData.requiresPairing || errData.error === "UNAUTHORIZED_DEVICE") {
            setMessages((prev) => prev.filter((msg) => msg.id !== assistantMessage.id))
            setIsStreaming(false)
            setAbortController(null)

            setPairingModalData({
              isOpen: true,
              userId: errData.userId || targetUserId,
              userName: errData.userName || currentSession?.name || "ראמי מסארוה",
              phone: errData.phone || currentSession?.phone || "050-8860896",
              pendingMessage: { content, imageData, explicitSku: effectiveSku },
            })
            return
          }

          throw new Error(errData.message || errData.error || `שגיאת אימות / תקשורת (${response.status})`)
        }

        const reader = response.body?.getReader()
        const decoder = new TextDecoder()

        if (!reader) {
          throw new Error("No response body")
        }

        let accumulatedContent = ""

        while (true) {
          const { done, value } = await reader.read()
          if (done) break

          const chunk = decoder.decode(value, { stream: true })
          accumulatedContent += chunk

          setMessages((prev) =>
            prev.map((msg) =>
              msg.id === assistantMessage.id ? { ...msg, content: accumulatedContent } : msg,
            ),
          )
        }

        if (accumulatedContent.trim()) {
          saveMessage(
            ACTIVE_SESSION_ID,
            "model",
            accumulatedContent,
            device,
            false,
            effectiveSku
              ? {
                  selectedSku: effectiveSku,
                  hasAdvisorCard: Boolean(generatedCard),
                }
              : undefined,
          ).catch((err) => console.warn("Could not save assistant message to Firestore:", err))
        }
      } catch (e) {
        if (e instanceof Error && e.name === "AbortError") {
          setMessages((prev) =>
            prev.map((msg) =>
              msg.id === assistantMessage.id
                ? { ...msg, content: msg.content || "[בוטל]" }
                : msg,
            ),
          )
        } else {
          console.error("Error sending message:", e)
          setError(e instanceof Error ? e.message : "An error occurred")
          setMessages((prev) => prev.filter((msg) => msg.id !== assistantMessage.id))
        }
      } finally {
        setIsStreaming(false)
        setAbortController(null)
      }
    },
    [messages, isStreaming, selectedModel, selectedSku, currentSession, stopSpeech],
  )

  const retry = useCallback(() => {
    if (messages.length === 0) return
    const lastUserMessage = [...messages].reverse().find((m) => m.role === "user")
    if (lastUserMessage) {
      const index = messages.findIndex((m) => m.id === lastUserMessage.id)
      setMessages(messages.slice(0, index))
      setError(null)
      setTimeout(
        () =>
          sendMessage(
            lastUserMessage.content,
            lastUserMessage.imageData,
            lastUserMessage.selectedSku,
          ),
        100,
      )
    }
  }, [messages, sendMessage])

  const stopStreaming = useCallback(() => {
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
    setSelectedSku(null)
    setError(null)
    try {
      localStorage.removeItem(STORAGE_KEY)
      localStorage.removeItem(SKU_STORAGE_KEY)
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

  return (
    <div
      className="relative flex flex-col h-dvh bg-stone-50 overflow-hidden"
      dir="rtl"
    >
      {/* Background Video Layer & Controlled Dialog */}
      <VideoBackground
        isStreaming={isStreaming}
        settingsOpen={isVideoSettingsOpen}
        onSettingsOpenChange={setIsVideoSettingsOpen}
      />

      {/* Top Header Bar */}
      <header
        id="chat-header-bar"
        className="relative z-20 shrink-0 w-full bg-white/95 backdrop-blur-sm border-b border-stone-200 px-3 sm:px-6 py-2.5"
        dir="rtl"
      >
        <div className="max-w-5xl mx-auto flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <img
              src="/assets/noa-profile.png"
              alt="נועה AI - ח. סבן"
              className="w-7 h-7 rounded-full object-cover object-top border border-stone-300 shrink-0"
              referrerPolicy="no-referrer"
            />
            <span className="text-sm font-bold text-stone-900 shrink-0">נועה AI</span>
            <span className="text-stone-300 text-xs hidden sm:inline">·</span>
            <span className="text-xs font-medium text-stone-600 hidden md:inline truncate">
              ח. סבן חומרי בניין (1994) בע״מ
            </span>
            <span className="text-stone-300 text-xs hidden sm:inline">·</span>
            <span className="text-xs font-semibold text-teal-800 truncate">
              {currentSession ? currentSession.name : "ראמי מסארוה"}
            </span>

            {/* Hidden technical metadata preserved for DOM compatibility */}
            <span className="hidden">
              <Lock className="w-2.5 h-2.5 text-emerald-600" />
              <span>{currentSession ? currentSession.role : "מנהל תפעול"}</span>
            </span>
            {isFirestoreConnected && (
              <span id="firestore-status-badge" className="hidden">
                <Database className="w-2.5 h-2.5 text-emerald-600" />
                <span>ענן מסונכרן</span>
              </span>
            )}
          </div>

          <div id="chat-header-actions" className="flex items-center gap-1.5 shrink-0">
            <Button
              id="device-security-button"
              onClick={() => setIsAuthModalOpen(true)}
              variant="outline"
              size="sm"
              className="hidden"
              aria-label="בקרת נעילת מכשיר והרשאות צוות"
            >
              <ShieldCheck className="w-3.5 h-3.5 text-emerald-400" />
              <span>נעילת מכשיר</span>
            </Button>

            <Button
              id="seed-firestore-button"
              onClick={handleSeedConversation}
              disabled={isSeeding}
              variant="outline"
              size="sm"
              className="hidden"
              aria-label="הזרק נתוני שיחה ורענן הקשר ב-Cloud Firestore"
            >
              <Sparkles className="w-3.5 h-3.5 text-amber-600" />
              <span>{isSeeding ? "מזריק..." : "הזרק הקשר"}</span>
            </Button>

            <PWAInstallButton />

            {/* Downward Dropdown Menu containing all navigation & utility buttons */}
            <DropdownMenu dir="rtl">
              <DropdownMenuTrigger asChild>
                <Button
                  id="header-tools-dropdown-trigger"
                  variant="outline"
                  size="sm"
                  className="h-8 px-3 rounded-lg bg-stone-100 hover:bg-stone-200 text-stone-800 font-semibold text-xs flex items-center gap-1.5 transition-colors cursor-pointer border border-stone-200"
                  aria-label="פתח תפריט כלים וניווט"
                >
                  <LayoutGrid className="w-3.5 h-3.5 text-teal-700 shrink-0" />
                  <span>כלים ותפריט</span>
                  <ChevronDown className="w-3.5 h-3.5 text-stone-500 shrink-0" />
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent
                align="end"
                side="bottom"
                sideOffset={8}
                className="w-56 bg-white border border-stone-200 rounded-xl shadow-lg p-1.5 text-right z-50"
              >
                <DropdownMenuLabel className="text-[11px] font-semibold text-stone-400 px-2 py-1">
                  מודולים ומערכות
                </DropdownMenuLabel>

                <DropdownMenuItem asChild className="cursor-pointer rounded-lg text-xs font-medium text-stone-800 py-2">
                  <Link href="/inventory" className="flex items-center gap-2.5 w-full">
                    <Package className="w-4 h-4 text-teal-700 shrink-0" />
                    <span>מאגר מלאי</span>
                  </Link>
                </DropdownMenuItem>

                <DropdownMenuItem asChild className="cursor-pointer rounded-lg text-xs font-medium text-stone-800 py-2">
                  <Link href="/kiosk" className="flex items-center gap-2.5 w-full">
                    <MonitorSmartphone className="w-4 h-4 text-stone-600 shrink-0" />
                    <span>קיוסק</span>
                  </Link>
                </DropdownMenuItem>

                <DropdownMenuItem asChild className="cursor-pointer rounded-lg text-xs font-medium text-stone-800 py-2">
                  <Link href="/kiosk/inquiries" className="flex items-center gap-2.5 w-full">
                    <Inbox className="w-4 h-4 text-stone-600 shrink-0" />
                    <span>פניות קיוסק</span>
                  </Link>
                </DropdownMenuItem>

                <DropdownMenuItem asChild className="cursor-pointer rounded-lg text-xs font-medium text-stone-800 py-2">
                  <Link href="/whatsapp" className="flex items-center gap-2.5 w-full">
                    <MessageCircle className="w-4 h-4 text-emerald-600 shrink-0" />
                    <span>וואטסאפ</span>
                  </Link>
                </DropdownMenuItem>

                <DropdownMenuItem asChild className="cursor-pointer rounded-lg text-xs font-medium text-stone-800 py-2">
                  <Link href="/branch-builder" className="flex items-center gap-2.5 w-full">
                    <GitBranch className="w-4 h-4 text-stone-600 shrink-0" />
                    <span>בונה ענפים</span>
                  </Link>
                </DropdownMenuItem>

                <DropdownMenuSeparator className="my-1 bg-stone-100" />
                <DropdownMenuLabel className="text-[11px] font-semibold text-stone-400 px-2 py-1">
                  בקרות וצ&apos;אט
                </DropdownMenuLabel>

                <DropdownMenuItem
                  id="voice-auto-speak-toggle"
                  onSelect={toggleAutoSpeak}
                  className="cursor-pointer rounded-lg text-xs font-medium text-stone-800 py-2 flex items-center justify-between"
                >
                  <span className="flex items-center gap-2.5">
                    {autoSpeakEnabled ? (
                      <Volume2 className="w-4 h-4 text-emerald-600 shrink-0" />
                    ) : (
                      <VolumeX className="w-4 h-4 text-stone-400 shrink-0" />
                    )}
                    <span>קול</span>
                  </span>
                  <span
                    className={cn(
                      "text-[11px] font-semibold",
                      autoSpeakEnabled ? "text-emerald-700" : "text-stone-400",
                    )}
                  >
                    {autoSpeakEnabled ? "פעיל" : "כבוי"}
                  </span>
                </DropdownMenuItem>

                <DropdownMenuItem
                  id="background-settings-menu-item"
                  onSelect={() => setIsVideoSettingsOpen(true)}
                  className="cursor-pointer rounded-lg text-xs font-medium text-stone-800 py-2 flex items-center gap-2.5"
                >
                  <Video className="w-4 h-4 text-stone-600 shrink-0" />
                  <span>רקע</span>
                </DropdownMenuItem>

                <DropdownMenuItem
                  id="cloud-connection-menu-item"
                  onSelect={() => setSheetsDialogOpen(true)}
                  className="cursor-pointer rounded-lg text-xs font-medium text-stone-800 py-2 flex items-center justify-between"
                >
                  <span className="flex items-center gap-2.5">
                    <Cloud
                      className={cn(
                        "w-4 h-4 shrink-0",
                        sheetsStatus?.connected || isFirestoreConnected
                          ? "text-emerald-600"
                          : "text-stone-600",
                      )}
                    />
                    <span>חיבור ענן</span>
                  </span>
                  <span
                    className={cn(
                      "text-[11px] font-semibold",
                      sheetsStatus?.connected || isFirestoreConnected
                        ? "text-emerald-700"
                        : "text-stone-400",
                    )}
                  >
                    {sheetsStatus?.connected
                      ? "מסונכרן"
                      : isFirestoreConnected
                        ? "פעיל"
                        : "הגדרות"}
                  </span>
                </DropdownMenuItem>

                <DropdownMenuSeparator className="my-1 bg-stone-100" />

                <DropdownMenuItem
                  id="clear-history-button"
                  onSelect={handleStartNewSession}
                  className="cursor-pointer rounded-lg text-xs font-semibold text-red-700 focus:text-red-800 focus:bg-red-50 py-2 flex items-center gap-2.5"
                >
                  <RotateCcw className="w-4 h-4 text-red-600 shrink-0" />
                  <span>שיחה חדשה</span>
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          </div>
        </div>
      </header>

      {/* SKU Lock, Logistics Dictionary Sync & Acceptance Tests Toolbar */}
      <SkuLockToolbar
        selectedSku={selectedSku}
        activeCard={activeCard}
        onSelectSku={handleSelectSku}
        onClearSku={handleClearSku}
        onSyncGoogleSheets={handleSyncGoogleSheets}
        isSyncingSheets={isSyncingSheets}
        sheetsStatus={sheetsStatus}
        onOpenAcceptanceTests={() => setIsAcceptanceTestsOpen(true)}
      />

      {/* Floating Auth & Security Alert Banner */}
      {authBanner && (
        <div
          className={cn(
            "relative z-30 mx-4 mt-2 p-2.5 rounded-lg border flex items-center justify-between gap-2 text-xs font-medium max-w-5xl self-center w-[calc(100%-2rem)]",
            authBanner.type === "success"
              ? "bg-emerald-50 border-emerald-200 text-emerald-900"
              : "bg-red-50 border-red-200 text-red-900",
          )}
          dir="rtl"
        >
          <div className="flex items-center gap-2">
            {authBanner.type === "success" ? (
              <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
            ) : (
              <ShieldAlert className="w-4 h-4 text-red-600 shrink-0" />
            )}
            <span>{authBanner.message}</span>
          </div>
          <button
            onClick={() => setAuthBanner(null)}
            className="text-stone-500 hover:text-stone-800 text-xs px-2 py-0.5 rounded cursor-pointer"
          >
            ✕
          </button>
        </div>
      )}

      {/* Main Scrollable Message Area */}
      <main className="relative z-10 flex-1 min-h-0 w-full">
        <MessageList
          messages={messages}
          isStreaming={isStreaming}
          error={error}
          onRetry={retry}
          isLoaded={isLoaded}
          onSendMessage={sendMessage}
          onSelectSku={handleSelectSku}
          speakingMessageId={speakingMessageId}
          isLoadingSpeech={isLoadingSpeech}
          onToggleSpeech={speak}
        />
      </main>

      {/* Fixed Bottom Composer */}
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
        lockedSku={selectedSku}
        lockedProductName={activeCard?.officialName}
      />

      <OfflineIndicator />

      {/* 10 Mandatory Acceptance Tests Dialog */}
      <AcceptanceTestsDialog
        isOpen={isAcceptanceTestsOpen}
        onClose={() => setIsAcceptanceTestsOpen(false)}
        liveRecords={liveDictionaryRecords}
      />

      {/* Google Sheets Connection & Unauthorized Domain Helper Dialog */}
      <SheetsConnectionDialog
        isOpen={sheetsDialogOpen}
        onClose={() => setSheetsDialogOpen(false)}
        unauthorizedDomainInfo={unauthorizedDomainInfo}
        onRetryOAuth={handleSyncGoogleSheets}
        onSyncPublicSheet={handleSyncPublicSheet}
        isSyncing={isSyncingSheets}
      />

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

      {/* Device Pairing (OTP) Modal */}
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

            if (pending) {
              setTimeout(() => {
                sendMessage(pending.content, pending.imageData, pending.explicitSku)
              }, 400)
            }
          }}
        />
      )}
    </div>
  )
}
