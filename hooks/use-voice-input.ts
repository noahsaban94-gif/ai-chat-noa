"use client"

import { useState, useRef, useCallback, useEffect } from "react"
import { toast } from "sonner"

export type VoiceLanguage = "he-IL" | "ar-IL"

export const VOICE_LANGUAGES: Record<
  VoiceLanguage,
  {
    code: VoiceLanguage
    fallbackCode: string
    shortLabel: string
    label: string
    listeningText: string
    autoSendingText: string
  }
> = {
  "he-IL": {
    code: "he-IL",
    fallbackCode: "he-IL",
    shortLabel: "עב",
    label: "עברית",
    listeningText: "מקשיבה בעברית... דבר בחופשיות",
    autoSendingText: "זוהה סיום דיבור — שולחת הודעה...",
  },
  "ar-IL": {
    code: "ar-IL",
    fallbackCode: "ar-SA",
    shortLabel: "عر",
    label: "العربية",
    listeningText: "أستمع بالعربية... تكلّم بحرية",
    autoSendingText: "تم التقاط الصوت — جاري الإرسال...",
  },
}

const VOICE_LANG_STORAGE_KEY = "noa_voice_lang"
const HANDS_FREE_STORAGE_KEY = "noa_voice_handsfree"

interface SpeechRecognitionAlternativeLike {
  transcript: string
  confidence: number
}

interface SpeechRecognitionResultLike {
  isFinal: boolean
  length: number
  [index: number]: SpeechRecognitionAlternativeLike
}

interface SpeechRecognitionResultListLike {
  length: number
  [index: number]: SpeechRecognitionResultLike
}

interface SpeechRecognitionEventLike extends Event {
  resultIndex: number
  results: SpeechRecognitionResultListLike
}

interface SpeechRecognitionErrorEventLike extends Event {
  error: string
  message?: string
}

interface SpeechRecognitionLike extends EventTarget {
  continuous: boolean
  interimResults: boolean
  maxAlternatives: number
  lang: string
  start: () => void
  stop: () => void
  abort: () => void
  onresult: ((event: SpeechRecognitionEventLike) => void) | null
  onerror: ((event: SpeechRecognitionErrorEventLike) => void) | null
  onend: (() => void) | null
  onsoundstart: (() => void) | null
  onsoundend: (() => void) | null
  onspeechstart: (() => void) | null
  onspeechend: (() => void) | null
}

type SpeechRecognitionConstructor = new () => SpeechRecognitionLike

function getSpeechRecognitionConstructor(): SpeechRecognitionConstructor | null {
  if (typeof window === "undefined") return null
  const w = window as unknown as {
    SpeechRecognition?: SpeechRecognitionConstructor
    webkitSpeechRecognition?: SpeechRecognitionConstructor
  }
  return w.SpeechRecognition || w.webkitSpeechRecognition || null
}

interface UseVoiceInputOptions {
  currentValue: string
  onTranscriptChange: (nextText: string) => void
  onAutoSend?: (finalText: string) => void
  onStartSound?: () => void
}

export function useVoiceInput({
  currentValue,
  onTranscriptChange,
  onAutoSend,
  onStartSound,
}: UseVoiceInputOptions) {
  const [language, setLanguageState] = useState<VoiceLanguage>("he-IL")
  const [handsFreeEnabled, setHandsFreeEnabledState] = useState(false)
  const [isListening, setIsListening] = useState(false)
  const [isSpeechDetected, setIsSpeechDetected] = useState(false)
  const [isTranscribing, setIsTranscribing] = useState(false)
  const [interimText, setInterimText] = useState("")
  const [autoSendPending, setAutoSendPending] = useState(false)
  const [usingFallbackRecorder, setUsingFallbackRecorder] = useState(false)
  const [mediaStream, setMediaStream] = useState<MediaStream | null>(null)
  const [isWebSpeechSupported, setIsWebSpeechSupported] = useState(true)

  const recognitionRef = useRef<SpeechRecognitionLike | null>(null)
  const isListeningRef = useRef(false)
  const languageRef = useRef<VoiceLanguage>("he-IL")
  const triedFallbackLocaleRef = useRef(false)
  const handsFreeRef = useRef(false)

  const baseTextRef = useRef("")
  const committedTextRef = useRef("")
  const sessionFinalRef = useRef("")
  const restartTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null)
  const autoSendTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null)

  const mediaRecorderRef = useRef<MediaRecorder | null>(null)
  const audioChunksRef = useRef<Blob[]>([])
  const mediaStreamRef = useRef<MediaStream | null>(null)

  const onTranscriptChangeRef = useRef(onTranscriptChange)
  const onAutoSendRef = useRef(onAutoSend)
  const currentValueRef = useRef(currentValue)

  useEffect(() => {
    onTranscriptChangeRef.current = onTranscriptChange
  }, [onTranscriptChange])

  useEffect(() => {
    onAutoSendRef.current = onAutoSend
  }, [onAutoSend])

  useEffect(() => {
    currentValueRef.current = currentValue
  }, [currentValue])

  useEffect(() => {
    setIsWebSpeechSupported(Boolean(getSpeechRecognitionConstructor()))
    try {
      const savedLang = localStorage.getItem(VOICE_LANG_STORAGE_KEY)
      if (savedLang === "he-IL" || savedLang === "ar-IL") {
        setLanguageState(savedLang)
        languageRef.current = savedLang
      }
      const savedHandsFree = localStorage.getItem(HANDS_FREE_STORAGE_KEY)
      if (savedHandsFree === "true") {
        setHandsFreeEnabledState(true)
        handsFreeRef.current = true
      }
    } catch {
      // Ignore storage access restrictions
    }
  }, [])

  const clearTimers = useCallback(() => {
    if (restartTimerRef.current) {
      clearTimeout(restartTimerRef.current)
      restartTimerRef.current = null
    }
    if (autoSendTimerRef.current) {
      clearTimeout(autoSendTimerRef.current)
      autoSendTimerRef.current = null
    }
    setAutoSendPending(false)
  }, [])

  const cancelAutoSend = useCallback(() => {
    if (autoSendTimerRef.current) {
      clearTimeout(autoSendTimerRef.current)
      autoSendTimerRef.current = null
    }
    setAutoSendPending(false)
  }, [])

  const buildCombinedText = useCallback((finalChunk: string, interimChunk: string) => {
    const parts = [
      baseTextRef.current.trim(),
      committedTextRef.current.trim(),
      finalChunk.trim(),
      interimChunk.trim(),
    ].filter(Boolean)
    return parts.join(" ")
  }, [])

  const stopFallbackStream = useCallback(() => {
    if (mediaStreamRef.current) {
      mediaStreamRef.current.getTracks().forEach((track) => track.stop())
      mediaStreamRef.current = null
      setMediaStream(null)
    }
  }, [])

  const stopListening = useCallback(async () => {
    isListeningRef.current = false
    setIsListening(false)
    setIsSpeechDetected(false)
    setInterimText("")
    clearTimers()

    if (recognitionRef.current) {
      const rec = recognitionRef.current
      recognitionRef.current = null
      try {
        rec.onend = null
        rec.onresult = null
        rec.onerror = null
        rec.stop()
      } catch {
        try {
          rec.abort()
        } catch {}
      }
    }

    const recorder = mediaRecorderRef.current
    if (recorder && recorder.state !== "inactive") {
      try {
        recorder.requestData()
      } catch {}

      await new Promise<void>((resolve) => {
        recorder.onstop = async () => {
          stopFallbackStream()
          const hasWebSpeechText =
            committedTextRef.current.trim().length > 0 ||
            sessionFinalRef.current.trim().length > 0

          if (hasWebSpeechText) {
            mediaRecorderRef.current = null
            resolve()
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
                  onTranscriptChangeRef.current(fullText)
                  if (handsFreeRef.current && onAutoSendRef.current) {
                    onAutoSendRef.current(fullText)
                  }
                }
              }
            } catch (err) {
              console.error("AI Transcription fallback error:", err)
              toast.error("לא ניתן היה לתמלל את ההקלטה")
            } finally {
              setIsTranscribing(false)
            }
          }

          mediaRecorderRef.current = null
          resolve()
        }

        try {
          recorder.stop()
        } catch {
          stopFallbackStream()
          mediaRecorderRef.current = null
          resolve()
        }
      })
    } else {
      stopFallbackStream()
    }

    setUsingFallbackRecorder(false)
  }, [clearTimers, stopFallbackStream])

  const startFallbackRecorder = useCallback(async () => {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true })
      mediaStreamRef.current = stream
      setMediaStream(stream)
      setUsingFallbackRecorder(true)
      isListeningRef.current = true
      setIsListening(true)
      audioChunksRef.current = []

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

      const recorder = mimeType
        ? new MediaRecorder(stream, { mimeType })
        : new MediaRecorder(stream)

      recorder.ondataavailable = (e) => {
        if (e.data && e.data.size > 0) {
          audioChunksRef.current.push(e.data)
        }
      }
      recorder.start(150)
      mediaRecorderRef.current = recorder
    } catch (err) {
      console.error("Microphone permission error:", err)
      toast.error("נא לאשר גישה למיקרופון בהגדרות הדפדפן כדי להקליט הודעות")
      isListeningRef.current = false
      setIsListening(false)
      setUsingFallbackRecorder(false)
      stopFallbackStream()
    }
  }, [stopFallbackStream])

  const scheduleAutoSend = useCallback(
    (finalCombinedText: string) => {
      cancelAutoSend()
      if (!handsFreeRef.current || !onAutoSendRef.current || !finalCombinedText.trim()) return

      setAutoSendPending(true)
      autoSendTimerRef.current = setTimeout(() => {
        autoSendTimerRef.current = null
        setAutoSendPending(false)
        const textToSend = finalCombinedText.trim()
        if (!textToSend) return

        // Stop mic cleanly before sending so onend never restarts listening
        isListeningRef.current = false
        setIsListening(false)
        setIsSpeechDetected(false)
        setInterimText("")
        clearTimers()

        if (recognitionRef.current) {
          const rec = recognitionRef.current
          recognitionRef.current = null
          try {
            rec.onend = null
            rec.onresult = null
            rec.onerror = null
            rec.stop()
          } catch {}
        }

        baseTextRef.current = ""
        committedTextRef.current = ""
        sessionFinalRef.current = ""
        onAutoSendRef.current?.(textToSend)
      }, 1800)
    },
    [cancelAutoSend, clearTimers],
  )

  const startWebSpeechSession = useCallback(
    (langOverride?: string) => {
      const SpeechRecognitionCtor = getSpeechRecognitionConstructor()
      if (!SpeechRecognitionCtor) return false

      try {
        const recognition = new SpeechRecognitionCtor()
        recognition.continuous = true
        recognition.interimResults = true
        recognition.maxAlternatives = 1
        recognition.lang = langOverride || languageRef.current

        recognition.onsoundstart = () => {
          setIsSpeechDetected(true)
        }
        recognition.onspeechstart = () => {
          setIsSpeechDetected(true)
          cancelAutoSend()
        }
        recognition.onspeechend = () => {
          setIsSpeechDetected(false)
        }
        recognition.onsoundend = () => {
          setIsSpeechDetected(false)
        }

        recognition.onresult = (event: SpeechRecognitionEventLike) => {
          let sessionFinal = ""
          let sessionInterim = ""

          for (let i = 0; i < event.results.length; i++) {
            const result = event.results[i]
            const transcript = result[0]?.transcript || ""
            if (result.isFinal) {
              sessionFinal += transcript + " "
            } else {
              sessionInterim += transcript
            }
          }

          sessionFinalRef.current = sessionFinal.trim()
          const trimmedInterim = sessionInterim.trim()
          setInterimText(trimmedInterim)

          const combined = buildCombinedText(sessionFinalRef.current, trimmedInterim)
          if (combined) {
            onTranscriptChangeRef.current(combined)
          }

          if (trimmedInterim) {
            cancelAutoSend()
          } else if (sessionFinalRef.current && handsFreeRef.current) {
            scheduleAutoSend(combined)
          }
        }

        recognition.onerror = (event: SpeechRecognitionErrorEventLike) => {
          const code = event.error

          if (code === "no-speech" || code === "aborted") {
            return
          }

          if (
            code === "language-not-supported" &&
            !triedFallbackLocaleRef.current &&
            languageRef.current === "ar-IL"
          ) {
            triedFallbackLocaleRef.current = true
            try {
              recognition.onend = null
              recognition.stop()
            } catch {}
            startWebSpeechSession(VOICE_LANGUAGES["ar-IL"].fallbackCode)
            return
          }

          if (code === "not-allowed" || code === "service-not-allowed") {
            if (code === "not-allowed") {
              toast.error("נא לאשר גישה למיקרופון בהגדרות הדפדפן")
              isListeningRef.current = false
              setIsListening(false)
              setIsSpeechDetected(false)
              clearTimers()
              return
            }
            // Fall back to MediaRecorder + /api/transcribe when browser speech service is disabled
            try {
              recognition.onend = null
              recognition.stop()
            } catch {}
            recognitionRef.current = null
            startFallbackRecorder()
            return
          }

          if (code === "audio-capture" || code === "network") {
            try {
              recognition.onend = null
              recognition.stop()
            } catch {}
            recognitionRef.current = null
            startFallbackRecorder()
          }
        }

        recognition.onend = () => {
          if (sessionFinalRef.current.trim()) {
            committedTextRef.current = [
              committedTextRef.current.trim(),
              sessionFinalRef.current.trim(),
            ]
              .filter(Boolean)
              .join(" ")
            sessionFinalRef.current = ""
          }
          setInterimText("")
          setIsSpeechDetected(false)

          if (isListeningRef.current) {
            restartTimerRef.current = setTimeout(() => {
              if (!isListeningRef.current) return
              const nextLocale =
                triedFallbackLocaleRef.current && languageRef.current === "ar-IL"
                  ? VOICE_LANGUAGES["ar-IL"].fallbackCode
                  : languageRef.current
              startWebSpeechSession(nextLocale)
            }, 120)
          }
        }

        recognitionRef.current = recognition
        recognition.start()
        return true
      } catch (err) {
        console.warn("Web Speech API start error:", err)
        return false
      }
    },
    [buildCombinedText, cancelAutoSend, clearTimers, scheduleAutoSend, startFallbackRecorder],
  )

  const startListening = useCallback(async () => {
    if (isListeningRef.current) return

    onStartSound?.()
    baseTextRef.current = currentValueRef.current
    committedTextRef.current = ""
    sessionFinalRef.current = ""
    triedFallbackLocaleRef.current = false
    setInterimText("")
    clearTimers()

    const ctor = getSpeechRecognitionConstructor()
    if (ctor) {
      isListeningRef.current = true
      setIsListening(true)
      setUsingFallbackRecorder(false)

      const started = startWebSpeechSession(languageRef.current)
      if (!started) {
        await startFallbackRecorder()
      }
    } else {
      await startFallbackRecorder()
    }
  }, [clearTimers, onStartSound, startFallbackRecorder, startWebSpeechSession])

  const toggleListening = useCallback(async () => {
    if (isListeningRef.current) {
      await stopListening()
    } else {
      await startListening()
    }
  }, [startListening, stopListening])

  const setLanguage = useCallback(
    (nextLang: VoiceLanguage) => {
      setLanguageState(nextLang)
      languageRef.current = nextLang
      triedFallbackLocaleRef.current = false
      try {
        localStorage.setItem(VOICE_LANG_STORAGE_KEY, nextLang)
      } catch {}

      // Seamlessly switch language mid-session if currently listening with Web Speech API
      if (isListeningRef.current && recognitionRef.current && !usingFallbackRecorder) {
        if (sessionFinalRef.current.trim()) {
          committedTextRef.current = [
            committedTextRef.current.trim(),
            sessionFinalRef.current.trim(),
          ]
            .filter(Boolean)
            .join(" ")
          sessionFinalRef.current = ""
        }
        const prev = recognitionRef.current
        recognitionRef.current = null
        try {
          prev.onend = null
          prev.onresult = null
          prev.onerror = null
          prev.stop()
        } catch {}

        restartTimerRef.current = setTimeout(() => {
          if (isListeningRef.current) {
            startWebSpeechSession(nextLang)
          }
        }, 140)
      }
    },
    [startWebSpeechSession, usingFallbackRecorder],
  )

  const toggleLanguage = useCallback(() => {
    setLanguage(languageRef.current === "he-IL" ? "ar-IL" : "he-IL")
  }, [setLanguage])

  const setHandsFreeEnabled = useCallback(
    (enabled: boolean) => {
      setHandsFreeEnabledState(enabled)
      handsFreeRef.current = enabled
      if (!enabled) {
        cancelAutoSend()
      }
      try {
        localStorage.setItem(HANDS_FREE_STORAGE_KEY, String(enabled))
      } catch {}
    },
    [cancelAutoSend],
  )

  const toggleHandsFree = useCallback(() => {
    setHandsFreeEnabled(!handsFreeRef.current)
  }, [setHandsFreeEnabled])

  const resetSession = useCallback(() => {
    isListeningRef.current = false
    setIsListening(false)
    setIsSpeechDetected(false)
    setInterimText("")
    clearTimers()
    baseTextRef.current = ""
    committedTextRef.current = ""
    sessionFinalRef.current = ""

    if (recognitionRef.current) {
      const rec = recognitionRef.current
      recognitionRef.current = null
      try {
        rec.onend = null
        rec.onresult = null
        rec.onerror = null
        rec.stop()
      } catch {}
    }

    if (mediaRecorderRef.current && mediaRecorderRef.current.state !== "inactive") {
      try {
        mediaRecorderRef.current.onstop = null
        mediaRecorderRef.current.stop()
      } catch {}
      mediaRecorderRef.current = null
    }

    stopFallbackStream()
    setUsingFallbackRecorder(false)
  }, [clearTimers, stopFallbackStream])

  useEffect(() => {
    return () => {
      resetSession()
    }
  }, [resetSession])

  return {
    language,
    languageMeta: VOICE_LANGUAGES[language],
    handsFreeEnabled,
    isListening,
    isSpeechDetected,
    isTranscribing,
    interimText,
    autoSendPending,
    usingFallbackRecorder,
    mediaStream,
    isWebSpeechSupported,
    startListening,
    stopListening,
    toggleListening,
    setLanguage,
    toggleLanguage,
    setHandsFreeEnabled,
    toggleHandsFree,
    cancelAutoSend,
    resetSession,
  }
}
