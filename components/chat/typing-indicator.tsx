"use client"

import { AnimatedOrb } from "./animated-orb"

export function TypingIndicator() {
  return (
    <div className="flex gap-2 sm:gap-2.5 max-w-[90%] sm:max-w-[80%] mr-auto animate-in fade-in slide-in-from-bottom-2 duration-300">
      <div className="shrink-0">
        <img
          src="/assets/noa-profile.png"
          alt="נועה — מדריכת הדלפק"
          className="w-8 h-8 sm:w-9 sm:h-9 rounded-full object-cover object-top border border-stone-200 shadow-2xs"
          referrerPolicy="no-referrer"
        />
      </div>

      {/* Typing dots */}
      <div
        className="px-4 py-3 rounded-2xl rounded-tl-sm bg-white/95 border border-stone-200/90 shadow-2xs"
        role="status"
        aria-label="נועה מקלידה"
      >
        <div className="flex items-center gap-1.5">
          <span className="w-2 h-2 rounded-full bg-stone-400 animate-bounce" style={{ animationDelay: "0ms" }} />
          <span className="w-2 h-2 rounded-full bg-stone-400 animate-bounce" style={{ animationDelay: "150ms" }} />
          <span className="w-2 h-2 rounded-full bg-stone-400 animate-bounce" style={{ animationDelay: "300ms" }} />
        </div>
      </div>
    </div>
  )
}
