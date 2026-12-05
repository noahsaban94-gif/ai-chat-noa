"use client"

import { useEffect } from "react"

export function OneSignalInit() {
  useEffect(() => {
    try {
      const hostname = window.location.hostname
      const isAllowedHost = hostname === "ai-chat-noa.vercel.app"

      if (!isAllowedHost) {
        // Clean up any stale OneSignal service workers on preview/dev origins
        if ("serviceWorker" in navigator) {
          navigator.serviceWorker
            .getRegistrations()
            .then((regs) => {
              for (const reg of regs) {
                const scriptUrl = reg.active?.scriptURL || reg.installing?.scriptURL || reg.waiting?.scriptURL || ""
                if (scriptUrl.includes("OneSignalSDKWorker")) {
                  reg.unregister().catch(() => {})
                }
              }
            })
            .catch(() => {})
        }
        return
      }

      const oneSignalAppId = process.env.NEXT_PUBLIC_ONESIGNAL_APP_ID?.trim()
      if (!oneSignalAppId) return

      ;(window as unknown as { OneSignalDeferred?: unknown[] }).OneSignalDeferred =
        (window as unknown as { OneSignalDeferred?: unknown[] }).OneSignalDeferred || []
      const script = document.createElement("script")
      script.src = "https://cdn.onesignal.com/sdks/web/v16/OneSignalSDK.page.js"
      script.defer = true
      document.head.appendChild(script)

      ;(window as unknown as { OneSignalDeferred: Array<(os: { init: (cfg: Record<string, unknown>) => Promise<void> }) => Promise<void>> }).OneSignalDeferred.push(
        async function (OneSignal) {
          try {
            await OneSignal.init({
              appId: oneSignalAppId,
              allowLocalhostAsSecureOrigin: false,
              notifyButton: { enable: false },
            })
          } catch {}
        }
      )
    } catch {}
  }, [])

  return null
}
