"use client"

import React, { useState, useEffect, useRef } from "react"
import { Video, Eye, EyeOff, Sliders, Upload, Layers } from "lucide-react"
import { toast } from "sonner"
import { Button } from "@/components/ui/button"
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover"

export interface VideoBackgroundConfig {
  enabled: boolean
  selectedVideo: "video1" | "video2" | "custom"
  opacity: number // 0.1 to 0.7
  onlyWhileThinking: boolean
  customVideoUrl: string | null
}

const DEFAULT_CONFIG: VideoBackgroundConfig = {
  enabled: true,
  selectedVideo: "video1",
  opacity: 0.24,
  onlyWhileThinking: false,
  customVideoUrl: null,
}

const STORAGE_KEY = "jarvis_chat_video_bg_config"
const CONFIG_EVENT = "noa-video-bg-config-change"

const PRESET_VIDEOS = [
  {
    id: "video1" as const,
    name: "3D Iridescent Crystals & Orb",
    hebrewName: "קריסטלים אירידיסנטיים ואורב",
    src: "/videos/video-1-iridescent.mp4",
    accent: "from-cyan-400 via-purple-400 to-pink-400",
  },
  {
    id: "video2" as const,
    name: "3D Silk Waves & Neural Flow",
    hebrewName: "גלי משי וזרימה נוירונלית",
    src: "/videos/video-2-silk-waves.mp4",
    accent: "from-slate-400 via-zinc-400 to-stone-400",
  },
]

function useVideoBackgroundConfig() {
  const [config, setConfig] = useState<VideoBackgroundConfig>(DEFAULT_CONFIG)
  const [isLoaded, setIsLoaded] = useState(false)

  useEffect(() => {
    try {
      const stored = localStorage.getItem(STORAGE_KEY)
      if (stored) {
        setConfig((prev) => ({ ...prev, ...JSON.parse(stored) }))
      }
    } catch {
      // Ignore localStorage parse error
    } finally {
      setIsLoaded(true)
    }

    const handleSync = (e: Event) => {
      const detail = (e as CustomEvent<VideoBackgroundConfig>).detail
      if (detail) setConfig(detail)
    }
    window.addEventListener(CONFIG_EVENT, handleSync)
    return () => window.removeEventListener(CONFIG_EVENT, handleSync)
  }, [])

  const updateConfig = (updates: Partial<VideoBackgroundConfig>) => {
    setConfig((prev) => {
      const next = { ...prev, ...updates }
      try {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(next))
      } catch {
        // Ignore quota
      }
      window.dispatchEvent(new CustomEvent(CONFIG_EVENT, { detail: next }))
      return next
    })
  }

  return { config, isLoaded, updateConfig }
}

interface VideoBackgroundProps {
  isStreaming: boolean
  className?: string
}

export function VideoBackground({ isStreaming, className = "" }: VideoBackgroundProps) {
  const { config, isLoaded } = useVideoBackgroundConfig()
  const videoRef = useRef<HTMLVideoElement>(null)

  const currentVideoSrc =
    config.selectedVideo === "custom" && config.customVideoUrl
      ? config.customVideoUrl
      : config.selectedVideo === "video2"
        ? PRESET_VIDEOS[1].src
        : PRESET_VIDEOS[0].src

  useEffect(() => {
    const video = videoRef.current
    if (!video) return

    if (isStreaming) {
      video.playbackRate = 1.15
      video.play().catch(() => {})
    } else {
      video.playbackRate = 0.95
      if (config.onlyWhileThinking) {
        video.pause()
      } else {
        video.play().catch(() => {})
      }
    }
  }, [isStreaming, config.onlyWhileThinking])

  const targetOpacity = !config.enabled
    ? 0
    : config.onlyWhileThinking
      ? isStreaming
        ? config.opacity + 0.16
        : 0
      : isStreaming
        ? Math.min(0.6, config.opacity + 0.14)
        : config.opacity

  return (
    <div
      id="chat-video-background-layer"
      className={`absolute inset-0 pointer-events-none overflow-hidden transition-opacity duration-700 ease-in-out z-0 ${className}`}
      style={{
        opacity: isLoaded ? targetOpacity : 0,
      }}
      aria-hidden="true"
    >
      <video
        ref={videoRef}
        key={currentVideoSrc}
        src={currentVideoSrc}
        autoPlay
        loop
        muted
        playsInline
        className={`w-full h-full object-cover transition-transform duration-1000 ease-out ${
          isStreaming ? "scale-105 filter saturate-125" : "scale-100"
        }`}
        style={{
          mixBlendMode: "multiply",
        }}
      />

      <div
        className="absolute inset-0 pointer-events-none"
        style={{
          background:
            "radial-gradient(ellipse at center, transparent 40%, rgba(250, 250, 249, 0.5) 80%, rgba(250, 250, 249, 0.94) 100%)",
        }}
      />

      <div className="absolute inset-x-0 top-0 h-28 bg-gradient-to-b from-stone-50 via-stone-50/75 to-transparent pointer-events-none" />
      <div className="absolute inset-x-0 bottom-0 h-32 bg-gradient-to-t from-stone-50 via-stone-50/85 to-transparent pointer-events-none" />
    </div>
  )
}

export function VideoBackgroundSettingsButton({ isStreaming = false }: { isStreaming?: boolean }) {
  const { config, updateConfig } = useVideoBackgroundConfig()
  const fileInputRef = useRef<HTMLInputElement>(null)

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    if (!file) return

    if (!file.type.startsWith("video/")) {
      toast.error("נא להעלות קובץ וידאו תקין (MP4, WebM)")
      return
    }

    const objectUrl = URL.createObjectURL(file)
    updateConfig({
      customVideoUrl: objectUrl,
      selectedVideo: "custom",
      enabled: true,
    })
  }

  return (
    <Popover>
      <PopoverTrigger asChild>
        <Button
          id="video-background-settings-button"
          variant="ghost"
          size="sm"
          className={`min-h-[40px] sm:min-h-[36px] px-2.5 rounded-xl text-xs font-medium flex items-center gap-1.5 transition-colors cursor-pointer border ${
            config.enabled
              ? isStreaming
                ? "bg-purple-50 text-purple-800 border-purple-200"
                : "bg-stone-100 hover:bg-stone-200 text-stone-700 border-stone-200/80"
              : "bg-white hover:bg-stone-100 text-stone-500 border-stone-200/80"
          }`}
          title="הגדרות רקע וידאו"
          aria-label="הגדרות רקע וידאו"
        >
          <Video className="w-4 h-4 shrink-0" />
          <span className="hidden lg:inline">רקע</span>
        </Button>
      </PopoverTrigger>

      <PopoverContent
        id="video-background-settings-popover"
        align="end"
        className="w-[min(20rem,calc(100vw-2rem))] p-4 bg-white/95 backdrop-blur-md rounded-2xl shadow-xl border border-stone-200 text-right font-sans z-50"
        dir="rtl"
      >
        <div className="flex items-center justify-between pb-3 border-b border-stone-100">
          <div className="flex items-center gap-2">
            <Video className="w-4 h-4 text-purple-600" />
            <h4 className="font-semibold text-sm text-stone-800">רקע וידאו</h4>
          </div>
          <Button
            variant="ghost"
            size="sm"
            onClick={() => updateConfig({ enabled: !config.enabled })}
            className="min-h-[36px] px-2.5 text-xs rounded-lg text-stone-600 hover:bg-stone-100 cursor-pointer"
          >
            {config.enabled ? (
              <span className="flex items-center gap-1 text-emerald-700 font-medium">
                <Eye className="w-3.5 h-3.5" /> פעיל
              </span>
            ) : (
              <span className="flex items-center gap-1 text-stone-400">
                <EyeOff className="w-3.5 h-3.5" /> כבוי
              </span>
            )}
          </Button>
        </div>

        <div className="mt-3 space-y-2">
          <label className="text-xs font-medium text-stone-500 block">בחר סרטון רקע:</label>
          <div className="grid grid-cols-1 gap-2">
            {PRESET_VIDEOS.map((vid) => (
              <button
                key={vid.id}
                type="button"
                onClick={() => updateConfig({ selectedVideo: vid.id, enabled: true })}
                className={`flex items-center justify-between min-h-[42px] px-3 py-2 rounded-xl border text-right transition-all text-xs cursor-pointer ${
                  config.selectedVideo === vid.id
                    ? "border-purple-500 bg-purple-50/70 text-purple-950 font-semibold"
                    : "border-stone-200 hover:border-stone-300 bg-stone-50/50 text-stone-700"
                }`}
              >
                <div className="flex items-center gap-2">
                  <div className={`w-3 h-3 rounded-full bg-gradient-to-tr ${vid.accent}`} />
                  <span>{vid.hebrewName}</span>
                </div>
                {config.selectedVideo === vid.id && (
                  <span className="text-[11px] font-semibold text-purple-700">נבחר</span>
                )}
              </button>
            ))}

            {config.customVideoUrl && (
              <button
                type="button"
                onClick={() => updateConfig({ selectedVideo: "custom", enabled: true })}
                className={`flex items-center justify-between min-h-[42px] px-3 py-2 rounded-xl border text-right transition-all text-xs cursor-pointer ${
                  config.selectedVideo === "custom"
                    ? "border-purple-500 bg-purple-50/70 text-purple-950 font-semibold"
                    : "border-stone-200 hover:border-stone-300 bg-stone-50/50 text-stone-700"
                }`}
              >
                <div className="flex items-center gap-2">
                  <Layers className="w-3.5 h-3.5 text-stone-500" />
                  <span>וידאו אישי שהועלה</span>
                </div>
                {config.selectedVideo === "custom" && (
                  <span className="text-[11px] font-semibold text-purple-700">נבחר</span>
                )}
              </button>
            )}
          </div>

          <input
            ref={fileInputRef}
            type="file"
            accept="video/*"
            onChange={handleFileUpload}
            className="hidden"
          />
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => fileInputRef.current?.click()}
            className="w-full mt-1.5 min-h-[40px] text-xs border-dashed border-stone-300 text-stone-600 hover:text-stone-900 rounded-xl cursor-pointer"
          >
            <Upload className="w-3.5 h-3.5 ml-1.5 text-stone-400" />
            העלה קובץ וידאו (MP4)
          </Button>
        </div>

        <div className="mt-4 pt-3 border-t border-stone-100 space-y-2">
          <div className="flex items-center justify-between bg-stone-50 px-3 py-2.5 rounded-xl text-xs">
            <span className="text-stone-700">הצג רק בזמן חשיבת AI</span>
            <input
              type="checkbox"
              id="only-thinking-toggle"
              checked={config.onlyWhileThinking}
              onChange={(e) => updateConfig({ onlyWhileThinking: e.target.checked })}
              className="rounded text-purple-600 focus:ring-purple-500 h-4 w-4 cursor-pointer"
            />
          </div>
        </div>

        <div className="mt-4 pt-3 border-t border-stone-100 space-y-1.5">
          <div className="flex items-center justify-between text-xs">
            <span className="font-medium text-stone-500">שקיפות רקע ({Math.round(config.opacity * 100)}%)</span>
            <Sliders className="w-3.5 h-3.5 text-stone-400" />
          </div>
          <input
            type="range"
            min="0.1"
            max="0.6"
            step="0.05"
            value={config.opacity}
            onChange={(e) => updateConfig({ opacity: Number.parseFloat(e.target.value) })}
            className="w-full accent-purple-600 h-2 bg-stone-200 rounded-lg cursor-pointer"
          />
        </div>
      </PopoverContent>
    </Popover>
  )
}
