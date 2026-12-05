// Top-level message listener on initial worker evaluation to satisfy Service Worker spec
self.addEventListener("message", () => {})

try {
  if (self.location && self.location.hostname === "ai-chat-noa.vercel.app") {
    importScripts("https://cdn.onesignal.com/sdks/web/v16/OneSignalSDK.sw.js")
  }
} catch {
  // Gracefully ignore in preview/local environments
}
