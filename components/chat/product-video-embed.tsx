"use client"

import React from "react"
import { Video, ExternalLink, CheckCircle2 } from "lucide-react"
import { cn } from "@/lib/utils"

interface ProductVideoEmbedProps {
  url: string
  title?: string
  className?: string
}

export function extractGoogleDriveFileId(url: string): string | null {
  if (!url) return null
  const match =
    url.match(/drive\.google\.com\/file\/d\/([a-zA-Z0-9_-]+)/i) ||
    url.match(/drive\.google\.com\/(?:open|uc)\?(?:.*&)?id=([a-zA-Z0-9_-]+)/i)
  return match?.[1] || null
}

export function ProductVideoEmbed({ url, title, className }: ProductVideoEmbedProps) {
  const cleanUrl = url.trim()
  const driveId = extractGoogleDriveFileId(cleanUrl)
  const isDirectVideo = /\.(mp4|webm|mov|m4v|ogg)(?:[?#].*)?$/i.test(cleanUrl)

  return (
    <div
      className={cn(
        "my-3 w-full max-w-2xl rounded-2xl border border-stone-200 bg-stone-900 overflow-hidden shadow-xs transition-all",
        className
      )}
      dir="rtl"
    >
      {/* Top Header Bar */}
      <div className="flex items-center justify-between px-3.5 py-2 bg-stone-950/90 border-b border-stone-800 text-stone-200">
        <div className="flex items-center gap-2 min-w-0">
          <div className="w-6 h-6 rounded-md bg-emerald-600/90 flex items-center justify-center text-white shrink-0 shadow-2xs">
            <Video className="w-3.5 h-3.5" />
          </div>
          <span className="text-xs font-semibold text-stone-100 truncate">
            {title || "סרטון מוצר והדרכה | מילון לוגיסטי ח. סבן"}
          </span>
        </div>

        <a
          href={cleanUrl}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex items-center gap-1 text-[11px] text-stone-400 hover:text-white transition-colors shrink-0 bg-stone-800/80 hover:bg-stone-800 px-2 py-0.5 rounded-full"
          title="פתח סרטון בחלון חדש"
        >
          <span>פתח סרטון</span>
          <ExternalLink className="w-3 h-3" />
        </a>
      </div>

      {/* Player Container */}
      <div className="relative w-full aspect-video bg-black flex items-center justify-center">
        {driveId ? (
          <iframe
            src={`https://drive.google.com/file/d/${driveId}/preview`}
            title={title || "Google Drive product video"}
            className="w-full h-full border-0"
            allow="autoplay; fullscreen"
            allowFullScreen
          />
        ) : isDirectVideo ? (
          <video
            src={cleanUrl}
            controls
            playsInline
            preload="metadata"
            className="w-full h-full object-contain bg-black"
          />
        ) : (
          <iframe
            src={cleanUrl}
            title={title || "Product video"}
            className="w-full h-full border-0"
            allowFullScreen
          />
        )}
      </div>

      <div className="px-3.5 py-1.5 bg-stone-950/90 border-t border-stone-800/80 flex items-center justify-between text-[11px] text-emerald-400">
        <span className="flex items-center gap-1.5">
          <CheckCircle2 className="w-3 h-3 text-emerald-400" />
          <span>מקושר לגיליון מילון_לוגיסטי</span>
        </span>
      </div>
    </div>
  )
}
