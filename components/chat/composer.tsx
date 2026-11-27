"use client"

import type React from "react"

import { useState, useRef, useCallback, type KeyboardEvent, useEffect } from "react"
import { Square, Mic, MicOff, Brain, Paperclip, X, Loader2, Search, MessageSquare, Send } from "lucide-react"
import { toast } from "sonner"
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
  const [isRecording, setIsRecording] = useState(false)
  const [isTranscribing, setIsTranscribing] = useState(false)
  const [isSendingWhatsApp, setIsSendingWhatsApp] = useState(false)
  const [uploadedImage, setUploadedImage] = useState<string | null>(null)
  const [showImageBounce, setShowImageBounce] = useState(false)
  const [hasAnimated, setHasAnimated] = useState(false)
  const [mediaStream, setMediaStream] = useState<MediaStream | null>(null)
  const [localSearching, setLocalSearching] = useState(false)
  const [localSku, setLocalSku] = useState<string | null>(null)

  const textareaRef = useRef<HTMLTextAreaElement>(null)
  const fileInputRef = useRef<HTMLInputElement>(null)
  const recognitionRef = useRef<any>(null)
  const isRecordingRef = useRef(false)
  const mediaRecorderRef = useRef<MediaRecorder | null>(null)
  const audioChunksRef = useRef<Blob[]>([])
  const speechRecognitionTextRef = useRef("")
  const baseTextRef = useRef("")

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

  const initRecognition = useCallback(() => {
    if (typeof window === "undefined") return null
    const SpeechRecognition =
      (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition
    if (!SpeechRecognition) return null

    try {
      const recognition = new SpeechRecognition()
      recognition.continuous = true
      recognition.interimResults = true
      recognition.lang = "he-IL"

      recognition.onresult = (event: any) => {
        let interimText = ""
        let newFinalText = ""

        for (let i = 0; i < event.results.length; i++) {
          const res = event.results[i]
          if (res.isFinal) {
            newFinalText += res[0].transcript + " "
          } else {
            interimText += res[0].transcript
          }
        }

        const fullSpeech = (newFinalText + interimText).trim()
        if (fullSpeech) {
          speechRecognitionTextRef.current = fullSpeech
          const prefix = baseTextRef.current ? baseTextRef.current.trim() + " " : ""
          const combined = prefix + fullSpeech
          setValue(combined)
          if (textareaRef.current) {
            textareaRef.current.value = combined
            handleInput()
          }
        }
      }

      recognition.onerror = (event: any) => {
        console.warn("Speech recognition notice:", event.error)
        if (event.error === "no-speech") return
        if (event.error === "not-allowed" || event.error === "service-not-allowed") {
          // Do not crash - media recorder fallback will take over seamlessly
          try {
            recognition.stop()
          } catch {}
        }
      }

      recognition.onend = () => {
        if (isRecordingRef.current && recognitionRef.current) {
          try {
            recognitionRef.current.start()
          } catch {
            // Already active or stopped
          }
        }
      }

      return recognition
    } catch (e) {
      console.warn("Failed to create SpeechRecognition:", e)
      return null
    }
  }, [handleInput])

  useEffect(() => {
    recognitionRef.current = initRecognition()

    return () => {
      if (recognitionRef.current) {
        try {
          recognitionRef.current.stop()
        } catch {}
      }
    }
  }, [initRecognition])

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

  const stopActiveRecording = useCallback(async () => {
    isRecordingRef.current = false
    setIsRecording(false)

    if (recognitionRef.current) {
      try {
        recognitionRef.current.stop()
      } catch {}
    }

    const recorder = mediaRecorderRef.current
    if (recorder && recorder.state !== "inactive") {
      try {
        recorder.requestData()
      } catch {}

      recorder.onstop = async () => {
        // Stop audio tracks after recorder finished
        if (mediaStream) {
          mediaStream.getTracks().forEach((track) => track.stop())
          setMediaStream(null)
        }

        // If Web Speech already captured text, keep it!
        if (speechRecognitionTextRef.current.trim().length > 0) {
          return
        }

        const audioBlob = new Blob(audioChunksRef.current, {
          type: recorder.mimeType || "audio/webm",
        })

        if (audioBlob.size > 200) {
          setIsTranscribing(true)
          try {
            const formData = new FormData()
            formData.append("audio", audioBlob, "recording.webm")

            const res = await fetch("/api/transcribe", {
              method: "POST",
              body: formData,
            })

            if (res.ok) {
              const data = await res.json()
              if (data.text && data.text.trim()) {
                const prefix = baseTextRef.current ? baseTextRef.current.trim() + " " : ""
                const fullText = prefix + data.text.trim()
                setValue(fullText)
                if (textareaRef.current) {
                  textareaRef.current.value = fullText
                  textareaRef.current.focus()
                  handleInput()
                }
              }
            }
          } catch (err) {
            console.error("AI Transcription error:", err)
          } finally {
            setIsTranscribing(false)
          }
        }
      }

      try {
        recorder.stop()
      } catch (err) {
        console.warn("Error stopping recorder:", err)
      }
    } else {
      if (mediaStream) {
        mediaStream.getTracks().forEach((track) => track.stop())
        setMediaStream(null)
      }
    }
  }, [mediaStream, handleInput])

  const toggleRecording = useCallback(async () => {
    playClickSound()

    if (isRecording) {
      await stopActiveRecording()
    } else {
      playRecordSound()
      baseTextRef.current = value
      speechRecognitionTextRef.current = ""
      audioChunksRef.current = []

      try {
        const stream = await navigator.mediaDevices.getUserMedia({ audio: true })
        setMediaStream(stream)
        isRecordingRef.current = true
        setIsRecording(true)

        // Setup MediaRecorder for universal AI transcription fallback
        try {
          let mimeType = ""
          if (typeof MediaRecorder !== "undefined") {
            if (MediaRecorder.isTypeSupported("audio/webm;codecs=opus")) {
              mimeType = "audio/webm;codecs=opus"
            } else if (MediaRecorder.isTypeSupported("audio/webm")) {
              mimeType = "audio/webm"
            } else if (MediaRecorder.isTypeSupported("audio/mp4")) {
              mimeType = "audio/mp4"
            }
          }
          const recorder = mimeType ? new MediaRecorder(stream, { mimeType }) : new MediaRecorder(stream)
          recorder.ondataavailable = (e) => {
            if (e.data && e.data.size > 0) {
              audioChunksRef.current.push(e.data)
            }
          }
          recorder.start(100)
          mediaRecorderRef.current = recorder
        } catch (e) {
          console.warn("MediaRecorder start notice:", e)
        }

        // Start Web Speech Recognition
        if (!recognitionRef.current) {
          recognitionRef.current = initRecognition()
        }
        if (recognitionRef.current) {
          try {
            recognitionRef.current.start()
          } catch (e) {
            console.warn("Recognition start notice:", e)
          }
        }
      } catch (err) {
        console.error("Microphone permission error:", err)
        toast.error("נא לאשר גישה למיקרופון בהגדרות הדפדפן כדי להקליט הודעות")
        setIsRecording(false)
        isRecordingRef.current = false
      }
    }
  }, [isRecording, value, playClickSound, playRecordSound, stopActiveRecording, initRecognition])

  const handleSend = useCallback(async () => {
    if ((!value.trim() && !uploadedImage) || isStreaming || disabled) return
    playClickSound()

    // במצב מענה ישיר לוואטסאפ של לקוח
    if (activeWhatsAppRecipient && onSendWhatsAppReply) {
      const textToSend = value.trim()
      if (!textToSend) return
      setIsSendingWhatsApp(true)
      setValue("")
      setUploadedImage(null)
      baseTextRef.current = ""
      speechRecognitionTextRef.current = ""
      if (textareaRef.current) {
        textareaRef.current.style.height = "auto"
      }
      try {
        await onSendWhatsAppReply(activeWhatsAppRecipient.phone, textToSend)
      } finally {
        setIsSendingWhatsApp(false)
      }
      return
    }

    if (previewSku) {
      setLocalSearching(true)
      setLocalSku(previewSku)
    }

    if (isRecording && recognitionRef.current) {
      recognitionRef.current.stop()
      setIsRecording(false)
    }
    onSend(value || "נועה תציצ בתמונה ", uploadedImage || undefined)
    setValue("")
    setUploadedImage(null)
    baseTextRef.current = ""
    speechRecognitionTextRef.current = ""
    if (textareaRef.current) {
      textareaRef.current.style.height = "auto"
    }
  }, [value, uploadedImage, isStreaming, disabled, onSend, isRecording, playClickSound, previewSku, activeWhatsAppRecipient, onSendWhatsAppReply])

  const handleKeyDown = useCallback(
    (e: KeyboardEvent<HTMLTextAreaElement>) => {
      if (e.key === "Enter" && !e.shiftKey) {
        e.preventDefault()
        handleSend()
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
        setIsTranscribing(true)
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
              const prefix = baseTextRef.current ? baseTextRef.current.trim() + " " : ""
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
          setIsTranscribing(false)
        }
      }
      e.target.value = ""
    },
    [playClickSound, handleInput],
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
                  ? `הקלד תשובה לוואטסאפ של ${activeWhatsAppRecipient.name}...`
                  : isQueryingSku
                  ? `מאתרת מק"ט ${activeSku || ""}...`
                  : isRecording
                    ? "מקשיבה לך... (דבר בחופשיות)"
                    : isTranscribing
                      ? "מתמללת הקלטה..."
                      : "תאר מה הלקוח מבקש או איזו בעיה הציג..."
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

            {isRecording && (
              <div className="shrink-0 w-20 sm:w-24 self-center">
                <AudioWaveform isRecording={isRecording} stream={mediaStream} />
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
          <div className="flex items-center justify-between gap-2 pt-1 border-t border-stone-200/70">
            <div className="flex items-center gap-1.5">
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
                aria-label={isRecording ? "עצור הקלטה" : isTranscribing ? "מתמללת שמע..." : "הקלט הודעה קולית"}
                title={isRecording ? "לחץ לסיום הקלטה" : "הקלט הודעה קולית"}
              >
                {isRecording ? (
                  <MicOff className="w-4 h-4" />
                ) : isTranscribing ? (
                  <Loader2 className="w-4 h-4 animate-spin text-purple-600" />
                ) : (
                  <Mic className="w-4 h-4" />
                )}
              </Button>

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
