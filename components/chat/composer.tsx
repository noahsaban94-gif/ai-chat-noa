"use client"

import type React from "react"

import { useState, useRef, useCallback, type KeyboardEvent, useEffect } from "react"
import {
  Square,
  Mic,
  MicOff,
  Brain,
  Paperclip,
  X,
  Loader2,
  Search,
  MessageSquare,
  Send,
  AudioLines,
  Languages,
} from "lucide-react"
import { Button } from "@/components/ui/button"
import { cn } from "@/lib/utils"
import { extractSkuFromText } from "@/lib/product-data-service"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
  DropdownMenuPortal,
} from "@/components/ui/dropdown-menu"
import Image from "next/image"
import { AnimatedOrb } from "./animated-orb"
import { AudioWaveform } from "./audio-waveform"
import { useVoiceInput, type VoiceLanguage } from "@/hooks/use-voice-input"

export type AIModel = "google/gemini-2.0-flash-001" | "openai/gpt-4o" | "anthropic/claude-sonnet-4"

export const AI_MODELS: { id: AIModel; name: string; icon: string }[] = [
  { id: "google/gemini-2.0-flash-001", name: "Gemini", icon: "/images/google.webp" },
  { id: "openai/gpt-4o", name: "GPT-4o", icon: "/images/gpt.png" },
  { id: "anthropic/claude-sonnet-4", name: "Claude", icon: "/images/claude.svg" },
]

interface ComposerProps {
  onSend: (content: string, imageData?: string) => void
  onStop: () => void
  isStreaming: boolean
  disabled?: boolean
  selectedModel: AIModel
  onModelChange: (model: AIModel) => void
  isSkuSearching?: boolean
  searchingSku?: string | null
  activeWhatsAppRecipient?: { name: string; phone: string } | null
  onClearWhatsAppRecipient?: () => void
  onSendWhatsAppReply?: (phone: string, text: string) => Promise<boolean>
}

export function Composer({
  onSend,
  onStop,
  isStreaming,
  disabled,
  selectedModel,
  onModelChange,
  isSkuSearching = false,
  searchingSku = null,
  activeWhatsAppRecipient = null,
  onClearWhatsAppRecipient,
  onSendWhatsAppReply,
}: ComposerProps) {
  const [value, setValue] = useState("")
  const [isAudioFileTranscribing, setIsAudioFileTranscribing] = useState(false)
  const [isSendingWhatsApp, setIsSendingWhatsApp] = useState(false)
  const [uploadedImage, setUploadedImage] = useState<string | null>(null)
  const [showImageBounce, setShowImageBounce] = useState(false)
  const [hasAnimated, setHasAnimated] = useState(false)
  const [localSearching, setLocalSearching] = useState(false)
  const [localSku, setLocalSku] = useState<string | null>(null)

  const textareaRef = useRef<HTMLTextAreaElement>(null)
  const fileInputRef = useRef<HTMLInputElement>(null)

  // SKU detection from current input text
  const previewSku = extractSkuFromText(value)
  const isQueryingSku = Boolean(isSkuSearching || localSearching)
  const activeSku = searchingSku || localSku || previewSku

  useEffect(() => {
    if (!isStreaming && localSearching) {
      const timer = setTimeout(() => {
        setLocalSearching(false)
        setLocalSku(null)
      }, 2500)
      return () => clearTimeout(timer)
    }
  }, [isStreaming, localSearching])

  const adjustTextareaHeight = useCallback(() => {
    const textarea = textareaRef.current
    if (textarea) {
      textarea.style.height = "auto"
      const targetHeight = Math.min(Math.max(textarea.scrollHeight, 44), 140)
      textarea.style.height = `${targetHeight}px`
    }
  }, [])

  useEffect(() => {
    adjustTextareaHeight()
  }, [value, adjustTextareaHeight])

  const handleInput = useCallback(() => {
    adjustTextareaHeight()
  }, [adjustTextareaHeight])

  useEffect(() => {
    // Trigger intro animation after mount
    setHasAnimated(true)
  }, [])

  const playClickSound = useCallback(() => {
    const audio = new Audio("https://hebbkx1anhila5yf.public.blob.vercel-storage.com/click-FM4Xaa1FJj237591TiZw4yL1fIxdOw.mp3")
    audio.volume = 0.5
    audio.play().catch(() => {})
  }, [])

  const playRecordSound = useCallback(() => {
    const audio = new Audio("https://hebbkx1anhila5yf.public.blob.vercel-storage.com/record-CNHOyjcpri6lx5C2sGXncDtFVDwspO.mp3")
    audio.volume = 0.5
    audio.play().catch(() => {})
  }, [])

  const submitMessageText = useCallback(
    async (rawText: string) => {
      const trimmed = rawText.trim()
      if ((!trimmed && !uploadedImage) || isStreaming || disabled) return

      if (activeWhatsAppRecipient && onSendWhatsAppReply) {
        if (!trimmed) return
        setIsSendingWhatsApp(true)
        setValue("")
        setUploadedImage(null)
        if (textareaRef.current) {
          textareaRef.current.style.height = "auto"
        }
        try {
          await onSendWhatsAppReply(activeWhatsAppRecipient.phone, trimmed)
        } finally {
          setIsSendingWhatsApp(false)
        }
        return
      }

      if (extractSkuFromText(trimmed)) {
        setLocalSearching(true)
        setLocalSku(extractSkuFromText(trimmed))
      }

      onSend(rawText || "נועה תציצי בתמונה ", uploadedImage || undefined)
      setValue("")
      setUploadedImage(null)
      if (textareaRef.current) {
        textareaRef.current.style.height = "auto"
      }
    },
    [uploadedImage, isStreaming, disabled, activeWhatsAppRecipient, onSendWhatsAppReply, onSend],
  )

  const {
    language: voiceLanguage,
    languageMeta: voiceLanguageMeta,
    handsFreeEnabled,
    isListening: isRecording,
    isSpeechDetected,
    isTranscribing: isVoiceTranscribing,
    interimText,
    autoSendPending,
    usingFallbackRecorder,
    mediaStream,
    toggleListening,
    stopListening,
    setLanguage: setVoiceLanguage,
    toggleHandsFree,
    cancelAutoSend,
    resetSession: resetVoiceSession,
  } = useVoiceInput({
    currentValue: value,
    onTranscriptChange: (nextText) => {
      setValue(nextText)
      if (textareaRef.current) {
        textareaRef.current.value = nextText
        handleInput()
      }
    },
    onAutoSend: (finalText) => {
      playClickSound()
      void submitMessageText(finalText)
    },
    onStartSound: playRecordSound,
  })

  const isTranscribing = isAudioFileTranscribing || isVoiceTranscribing

  const toggleRecording = useCallback(async () => {
    playClickSound()
    await toggleListening()
  }, [playClickSound, toggleListening])

  // Global Alt+M shortcut for quick hands-free voice toggle
  useEffect(() => {
    const onGlobalKeyDown = (e: globalThis.KeyboardEvent) => {
      if (e.altKey && (e.key === "m" || e.key === "M" || e.key === "צ")) {
        if (isStreaming || disabled || isTranscribing) return
        e.preventDefault()
        void toggleRecording()
      }
    }
    window.addEventListener("keydown", onGlobalKeyDown)
    return () => window.removeEventListener("keydown", onGlobalKeyDown)
  }, [toggleRecording, isStreaming, disabled, isTranscribing])

  const handleSend = useCallback(async () => {
    if ((!value.trim() && !uploadedImage) || isStreaming || disabled) return
    playClickSound()
    resetVoiceSession()
    await submitMessageText(value)
  }, [value, uploadedImage, isStreaming, disabled, playClickSound, resetVoiceSession, submitMessageText])

  const handleKeyDown = useCallback(
    (e: KeyboardEvent<HTMLTextAreaElement>) => {
      if (e.key === "Enter" && !e.shiftKey) {
        e.preventDefault()
        void handleSend()
      }
    },
    [handleSend],
  )

  const handleFileSelect = useCallback(
    async (e: React.ChangeEvent<HTMLInputElement>) => {
      playClickSound()

      const file = e.target.files?.[0]
      if (!file) return

      const isAudio =
        file.type.startsWith("audio/") ||
        /\.(ogg|opus|mp3|wav|m4a|aac|weba)$/i.test(file.name)

      if (file.type.startsWith("image/")) {
        const reader = new FileReader()
        reader.onload = (event) => {
          setUploadedImage(event.target?.result as string)
          setShowImageBounce(true)
          setTimeout(() => setShowImageBounce(false), 400)
        }
        reader.readAsDataURL(file)
      } else if (isAudio) {
        setIsAudioFileTranscribing(true)
        try {
          const formData = new FormData()
          formData.append("audio", file, file.name || "voice-note.ogg")

          const res = await fetch("/api/transcribe", {
            method: "POST",
            body: formData,
          })

          if (res.ok) {
            const data = await res.json()
            if (data.text && data.text.trim()) {
              const prefix = value.trim() ? value.trim() + " " : ""
              const fullText = `${prefix}🎙️ [הודעה קולית / WhatsApp Voice]: "${data.text.trim()}"`
              setValue(fullText)
              if (textareaRef.current) {
                textareaRef.current.value = fullText
                textareaRef.current.focus()
                handleInput()
              }
            }
          }
        } catch (err) {
          console.error("Audio transcription error:", err)
        } finally {
          setIsAudioFileTranscribing(false)
        }
      }
      e.target.value = ""
    },
    [playClickSound, handleInput, value],
  )

  const removeImage = useCallback(() => {
    setUploadedImage(null)
  }, [])

  const currentModel = AI_MODELS.find((m) => m.id === selectedModel) || AI_MODELS[0]

  return (
    <div
      className={cn(
        "relative z-20 shrink-0 w-full border-t border-stone-200/80 bg-white/95 backdrop-blur-md px-3 sm:px-4 pt-2 pb-[max(0.625rem,env(safe-area-inset-bottom))]",
        hasAnimated && "composer-intro",
      )}
      dir="rtl"
    >
      <div className="max-w-3xl mx-auto w-full">
        <div
          id="composer-input-box"
          className={cn(
            "flex flex-col gap-2 p-2.5 sm:p-3 bg-stone-50/80 border border-stone-200/90 rounded-2xl transition-all duration-200 overflow-hidden relative",
            "focus-within:bg-white focus-within:border-emerald-500/60 focus-within:ring-2 focus-within:ring-emerald-500/15",
            isQueryingSku && "ring-2 ring-amber-400/50 border-amber-300/80 sku-searching-glow"
          )}
        >
          {/* Subtle scanning light beam on top border during SKU lookup */}
          {isQueryingSku && (
            <div className="absolute top-0 left-0 right-0 h-1 overflow-hidden rounded-t-2xl bg-amber-500/10 z-20">
              <div className="h-full w-2/5 bg-gradient-to-r from-transparent via-amber-500 to-transparent sku-searching-scanner" />
            </div>
          )}

          {/* Real-time SKU search feedback banner */}
          {isQueryingSku && (
            <div
              className="flex items-center justify-between gap-2 px-3 py-1.5 rounded-xl bg-amber-50 border border-amber-200 text-amber-950 text-xs"
              dir="rtl"
            >
              <div className="flex items-center gap-2 min-w-0">
                <Loader2 className="w-3.5 h-3.5 animate-spin text-amber-600 shrink-0" />
                <span className="font-semibold truncate">
                  {activeSku
                    ? `שולפת נתונים ותמונה למק״ט ${activeSku}...`
                    : "מאתרת נתונים בגיליון מילון_לוגיסטי..."}
                </span>
              </div>
              <span className="hidden sm:inline text-[11px] font-medium text-amber-800 shrink-0">
                מאגר מקומי + גיליון
              </span>
            </div>
          )}

          {/* Preview indicator while typing an SKU */}
          {!isQueryingSku && previewSku && (
            <div
              className="flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-white border border-stone-200 text-stone-600 text-xs w-fit max-w-full"
              dir="rtl"
            >
              <Search className="w-3.5 h-3.5 text-amber-600 shrink-0" />
              <span className="truncate">
                זוהה מק&quot;ט <strong className="text-amber-700 font-mono tabular-nums">{previewSku}</strong>
              </span>
            </div>
          )}

          {/* Active WhatsApp Recipient Banner */}
          {activeWhatsAppRecipient && (
            <div className="flex items-center justify-between px-3 py-1.5 bg-emerald-50 border border-emerald-300 rounded-xl text-xs text-emerald-900" dir="rtl">
              <div className="flex items-center gap-1.5 font-semibold min-w-0">
                <MessageSquare className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                <span className="truncate">
                  מענה לוואטסאפ: {activeWhatsAppRecipient.name}
                </span>
                <span className="font-mono text-emerald-700 text-[11px] font-normal hidden sm:inline">
                  ({activeWhatsAppRecipient.phone})
                </span>
              </div>
              {onClearWhatsAppRecipient && (
                <button
                  type="button"
                  onClick={onClearWhatsAppRecipient}
                  className="min-h-[32px] px-2 text-stone-500 hover:text-stone-800 text-xs font-medium rounded-lg cursor-pointer hover:bg-emerald-100/60 shrink-0"
                >
                  ✕ בטל
                </button>
              )}
            </div>
          )}

          {/* Active Web Speech / Voice Input Live Bar */}
          {(isRecording || isTranscribing) && (
            <div
              className={cn(
                "flex flex-wrap items-center justify-between gap-2 px-3 py-2 rounded-xl border text-xs transition-colors",
                autoSendPending
                  ? "bg-emerald-50 border-emerald-300 text-emerald-950"
                  : isRecording
                    ? "bg-rose-50/90 border-rose-200 text-rose-950"
                    : "bg-purple-50 border-purple-200 text-purple-950",
              )}
              dir="rtl"
              role="status"
              aria-live="polite"
            >
              <div className="flex items-center gap-2 min-w-0 flex-1">
                {isTranscribing ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin text-purple-600 shrink-0" />
                ) : (
                  <span
                    className={cn(
                      "w-2.5 h-2.5 rounded-full shrink-0",
                      autoSendPending
                        ? "bg-emerald-600 animate-pulse"
                        : isSpeechDetected
                          ? "bg-rose-600 animate-ping"
                          : "bg-rose-500 animate-pulse",
                    )}
                  />
                )}
                <div className="min-w-0 flex-1">
                  <div className="font-semibold truncate">
                    {isTranscribing
                      ? "מתמללת שמע..."
                      : autoSendPending
                        ? voiceLanguageMeta.autoSendingText
                        : voiceLanguageMeta.listeningText}
                  </div>
                  {interimText && (
                    <div
                      className="text-[11px] text-stone-700 truncate mt-0.5"
                      dir="auto"
                    >
                      {interimText}
                    </div>
                  )}
                </div>
              </div>

              <div className="flex items-center gap-1.5 shrink-0">
                {autoSendPending && (
                  <button
                    type="button"
                    onClick={cancelAutoSend}
                    className="min-h-[30px] px-2.5 py-1 rounded-lg bg-white border border-emerald-300 text-emerald-900 hover:bg-emerald-100 text-[11px] font-semibold cursor-pointer"
                  >
                    בטל שליחה
                  </button>
                )}
                {isRecording && (
                  <button
                    type="button"
                    onClick={() => void stopListening()}
                    className="min-h-[30px] px-2.5 py-1 rounded-lg bg-white border border-rose-200 text-rose-800 hover:bg-rose-100 text-[11px] font-semibold cursor-pointer"
                  >
                    עצור
                  </button>
                )}
              </div>
            </div>
          )}

          {/* Main Input Row */}
          <div className="flex gap-2 items-end min-w-0">
            {uploadedImage && (
              <div className={cn("relative shrink-0", showImageBounce && "image-bounce")}>
                <div className="w-12 h-12 rounded-xl overflow-hidden border border-stone-200 bg-white">
                  <Image
                    src={uploadedImage || "/placeholder.svg"}
                    alt="תמונה מצורפת"
                    width={48}
                    height={48}
                    className="w-full h-full object-cover"
                  />
                </div>
                <button
                  type="button"
                  onClick={removeImage}
                  className="absolute -top-1.5 -right-1.5 w-6 h-6 bg-stone-800 hover:bg-stone-900 text-white rounded-full flex items-center justify-center transition-colors cursor-pointer"
                  aria-label="הסר תמונה"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
            )}

            <textarea
              ref={textareaRef}
              value={value}
              onChange={(e) => {
                setValue(e.target.value)
                handleInput()
              }}
              onKeyDown={handleKeyDown}
              placeholder={
                activeWhatsAppRecipient
                  ? `הקלד או דבר תשובה לוואטסאפ של ${activeWhatsAppRecipient.name}...`
                  : isQueryingSku
                  ? `מאתרת מק"ט ${activeSku || ""}...`
                  : isRecording
                    ? voiceLanguageMeta.listeningText
                    : isTranscribing
                      ? "מתמללת הקלטה..."
                      : "תאר או דבר: מה הלקוח מבקש או איזו בעיה הציג..."
              }
              disabled={isStreaming || disabled}
              rows={1}
              dir="auto"
              className={cn(
                "flex-1 min-w-0 resize-none bg-transparent px-2 py-2 text-base sm:text-[15px] text-stone-900 placeholder:text-stone-400 text-right leading-relaxed",
                "focus:outline-none disabled:opacity-50 disabled:cursor-not-allowed",
                "min-h-[44px] max-h-[140px] overflow-y-auto",
                isQueryingSku && "bg-amber-50/30 rounded-xl",
                activeWhatsAppRecipient && "bg-emerald-50/30 rounded-xl"
              )}
              aria-label="תיאור סיטואציה או הודעה לנועה"
            />

            {isRecording && usingFallbackRecorder && (
              <div className="shrink-0 w-20 sm:w-24 self-center">
                <AudioWaveform isRecording={isRecording} stream={mediaStream} />
              </div>
            )}

            {isRecording && !usingFallbackRecorder && (
              <div
                className="shrink-0 flex items-center gap-[3px] h-8 px-1.5 self-center"
                aria-hidden="true"
              >
                {[0, 1, 2, 3, 4].map((bar) => (
                  <span
                    key={bar}
                    className={cn(
                      "w-1 rounded-full transition-all duration-150",
                      isSpeechDetected
                        ? "bg-rose-500 animate-pulse"
                        : "bg-stone-300",
                    )}
                    style={{
                      height: isSpeechDetected
                        ? `${12 + ((bar * 7) % 14)}px`
                        : "8px",
                      animationDelay: `${bar * 90}ms`,
                    }}
                  />
                ))}
              </div>
            )}

            {activeWhatsAppRecipient ? (
              <button
                type="button"
                onClick={handleSend}
                disabled={!value.trim() || disabled || isSendingWhatsApp}
                className={cn(
                  "min-h-[44px] px-3.5 rounded-xl flex items-center gap-1.5 font-semibold text-xs transition-all shrink-0",
                  !value.trim() || disabled || isSendingWhatsApp
                    ? "bg-stone-200 text-stone-400 cursor-not-allowed"
                    : "bg-emerald-600 hover:bg-emerald-700 text-white cursor-pointer active:scale-95"
                )}
                title={`שלח לוואטסאפ של ${activeWhatsAppRecipient.name}`}
                aria-label="שלח לוואטסאפ"
              >
                {isSendingWhatsApp ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    <span>שולח...</span>
                  </>
                ) : (
                  <>
                    <Send className="w-4 h-4 rotate-180" />
                    <span>שלח</span>
                  </>
                )}
              </button>
            ) : isStreaming ? (
              <button
                type="button"
                onClick={() => {
                  playClickSound()
                  onStop()
                }}
                className="relative min-h-[44px] min-w-[44px] shrink-0 transition-transform rounded-xl flex items-center justify-center cursor-pointer hover:scale-105 bg-red-50 border border-red-200"
                aria-label="עצור תגובה"
              >
                <AnimatedOrb size={32} variant="red" />
                <Square
                  className="w-3.5 h-3.5 absolute text-red-700"
                  fill="currentColor"
                  aria-hidden="true"
                />
              </button>
            ) : (
              <button
                type="button"
                onClick={handleSend}
                disabled={(!value.trim() && !uploadedImage) || disabled}
                className={cn(
                  "min-h-[44px] min-w-[44px] shrink-0 transition-all rounded-xl flex items-center justify-center",
                  (!value.trim() && !uploadedImage) || disabled
                    ? "bg-stone-200 text-stone-400 cursor-not-allowed"
                    : "bg-emerald-600 hover:bg-emerald-700 text-white cursor-pointer active:scale-95 shadow-xs",
                )}
                aria-label="שלח הודעה"
              >
                <Send className="w-4 h-4 rotate-180" />
              </button>
            )}
          </div>

          {/* Bottom Utility Toolbar (aligned cleanly, 44px touch targets) */}
          <div className="flex flex-wrap items-center justify-between gap-1.5 pt-1 border-t border-stone-200/70">
            <div className="flex flex-wrap items-center gap-1.5">
              <input
                ref={fileInputRef}
                type="file"
                accept="image/*,audio/*,.ogg,.opus,.m4a,.mp3,.wav,.aac,.weba"
                onChange={handleFileSelect}
                className="hidden"
                aria-label="צרף תמונה או הקלטה"
              />

              <Button
                type="button"
                onClick={toggleRecording}
                disabled={isStreaming || disabled || isTranscribing}
                size="icon"
                variant="ghost"
                className={cn(
                  "min-h-[40px] min-w-[40px] sm:min-h-[36px] sm:min-w-[36px] shrink-0 transition-colors rounded-xl cursor-pointer",
                  isRecording
                    ? "bg-red-500 hover:bg-red-600 text-white"
                    : isTranscribing
                      ? "bg-purple-100 text-purple-700"
                      : "bg-white hover:bg-stone-100 text-stone-700 border border-stone-200/80",
                )}
                aria-label={
                  isRecording
                    ? `עצור דיבור (${voiceLanguageMeta.label})`
                    : isTranscribing
                      ? "מתמללת שמע..."
                      : `הפעל דיבור לטקסט (${voiceLanguageMeta.label})`
                }
                aria-pressed={isRecording}
                title={
                  isRecording
                    ? "לחץ לעצירת מיקרופון (Alt+M)"
                    : `הכתבה קולית ב${voiceLanguageMeta.label} (Alt+M)`
                }
              >
                {isRecording ? (
                  <MicOff className="w-4 h-4" />
                ) : isTranscribing ? (
                  <Loader2 className="w-4 h-4 animate-spin text-purple-600" />
                ) : (
                  <Mic className="w-4 h-4" />
                )}
              </Button>

              {/* Hebrew / Arabic Speech Language Selector */}
              <div
                className="inline-flex items-center rounded-xl bg-white border border-stone-200/80 p-0.5 shrink-0"
                role="group"
                aria-label="שפת זיהוי דיבור"
              >
                <Languages className="w-3.5 h-3.5 text-stone-400 mx-1 hidden sm:block shrink-0" aria-hidden="true" />
                {(["he-IL", "ar-IL"] as VoiceLanguage[]).map((langCode) => {
                  const isActive = voiceLanguage === langCode
                  const label = langCode === "he-IL" ? "עב" : "عر"
                  const fullLabel = langCode === "he-IL" ? "עברית" : "العربية"
                  return (
                    <button
                      key={langCode}
                      type="button"
                      onClick={() => {
                        playClickSound()
                        setVoiceLanguage(langCode)
                      }}
                      disabled={isStreaming || disabled}
                      className={cn(
                        "min-h-[34px] sm:min-h-[30px] px-2 rounded-lg text-xs font-semibold transition-colors cursor-pointer",
                        isActive
                          ? "bg-emerald-600 text-white shadow-2xs"
                          : "text-stone-600 hover:bg-stone-100",
                      )}
                      aria-pressed={isActive}
                      aria-label={`שפת דיבור: ${fullLabel}`}
                      title={`שפת דיבור: ${fullLabel}`}
                    >
                      {label}
                    </button>
                  )
                })}
              </div>

              {/* Hands-Free Auto-Send Toggle */}
              <button
                type="button"
                onClick={() => {
                  playClickSound()
                  toggleHandsFree()
                }}
                disabled={isStreaming || disabled}
                className={cn(
                  "inline-flex items-center gap-1 min-h-[40px] sm:min-h-[36px] px-2.5 rounded-xl border text-xs font-medium transition-colors cursor-pointer shrink-0",
                  handsFreeEnabled
                    ? "bg-emerald-50 border-emerald-300 text-emerald-800 hover:bg-emerald-100"
                    : "bg-white border-stone-200/80 text-stone-600 hover:bg-stone-100",
                )}
                aria-pressed={handsFreeEnabled}
                aria-label="מצב ללא ידיים — שליחה אוטומטית בסיום דיבור"
                title={
                  handsFreeEnabled
                    ? "מצב ללא ידיים פעיל: הודעה תישלח אוטומטית בסיום הדיבור"
                    : "הפעל מצב ללא ידיים לשליחה אוטומטית בסיום דיבור"
                }
              >
                <AudioLines className={cn("w-3.5 h-3.5 shrink-0", handsFreeEnabled ? "text-emerald-700" : "text-stone-500")} />
                <span>ללא ידיים</span>
              </button>

              <Button
                type="button"
                onClick={() => {
                  playClickSound()
                  fileInputRef.current?.click()
                }}
                disabled={isStreaming || disabled}
                size="icon"
                variant="ghost"
                className="min-h-[40px] min-w-[40px] sm:min-h-[36px] sm:min-w-[36px] shrink-0 bg-white hover:bg-stone-100 text-stone-700 border border-stone-200/80 rounded-xl cursor-pointer"
                aria-label="צרף תמונה או הודעה קולית"
                title="צרף תמונה או הודעה קולית"
              >
                <Paperclip className="w-4 h-4" />
              </Button>

              <DropdownMenu dir="rtl">
                <DropdownMenuTrigger asChild>
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    disabled={isStreaming || disabled}
                    className="min-h-[40px] sm:min-h-[36px] px-2.5 shrink-0 bg-white hover:bg-stone-100 text-stone-700 border border-stone-200/80 rounded-xl gap-1.5 text-xs font-medium cursor-pointer"
                    aria-label="בחר מודל AI"
                    onClick={playClickSound}
                  >
                    <Brain className="w-4 h-4 text-stone-600" />
                    <span>{currentModel.name}</span>
                  </Button>
                </DropdownMenuTrigger>
                <DropdownMenuPortal>
                  <DropdownMenuContent
                    align="start"
                    side="top"
                    sideOffset={8}
                    className="w-44 p-1.5 rounded-2xl z-[9999] [direction:rtl]"
                  >
                    {AI_MODELS.map((model) => (
                      <DropdownMenuItem
                        key={model.id}
                        onClick={() => {
                          playClickSound()
                          onModelChange(model.id)
                        }}
                        className={cn(
                          "min-h-[40px] flex items-center cursor-pointer gap-2.5 rounded-xl",
                          selectedModel === model.id && "bg-stone-100 font-semibold",
                        )}
                      >
                        <Image
                          src={model.icon || "/placeholder.svg"}
                          alt={model.name}
                          width={18}
                          height={18}
                          className="rounded-sm object-contain w-4 h-4"
                        />
                        <span className="text-sm">{model.name}</span>
                      </DropdownMenuItem>
                    ))}
                  </DropdownMenuContent>
                </DropdownMenuPortal>
              </DropdownMenu>
            </div>

            <span className="text-[11px] text-stone-400 hidden sm:inline">
              Enter לשליחה · Shift+Enter לשורה חדשה
            </span>
          </div>
        </div>
      </div>
    </div>
  )
}
