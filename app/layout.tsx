import type React from "react"
import type { Metadata, Viewport } from "next"
import { SonnerToaster } from "@/components/ui/sonner-toaster"
import { OneSignalInit } from "@/components/onesignal-init"
import { ServiceWorkerRegister } from "@/components/pwa/sw-register"
import "./globals.css"

export const metadata: Metadata = {
  title: "נועה — מדריכת הדלפק החכמה | ח. סבן חומרי בניין",
  description: "מערכת פנימית חכמה לנציגי הדלפק והלוגיסטיקה של ח. סבן חומרי בניין (1994) בע״מ",
  applicationName: "נועה AI",
  openGraph: {
    title: "נועה — מדריכת הדלפק החכמה | ח. סבן חומרי בניין",
    description: "מערכת פנימית חכמה לנציגי הדלפק והלוגיסטיקה של ח. סבן חומרי בניין (1994) בע״מ",
  },
  appleWebApp: {
    capable: true,
    statusBarStyle: "default",
    title: "נועה AI",
  },
  formatDetection: {
    telephone: false,
  },
  icons: {
    icon: [
      {
        url: "/icon-light-32x32.png",
        media: "(prefers-color-scheme: light)",
      },
      {
        url: "/icon-dark-32x32.png",
        media: "(prefers-color-scheme: dark)",
      },
      {
        url: "/icon-192.png",
        sizes: "192x192",
        type: "image/png",
      },
      {
        url: "/icon-512.png",
        sizes: "512x512",
        type: "image/png",
      },
      {
        url: "/icon.svg",
        type: "image/svg+xml",
      },
    ],
    apple: [
      {
        url: "/apple-touch-icon.png",
        sizes: "180x180",
        type: "image/png",
      },
      {
        url: "/apple-icon.png",
      },
    ],
  },
  verification: {
    google: "628FdW8QNF-wHQVGmWN_2AGzUGE9z7CPeDpoWfvc2HU",
  },
  other: {
    "google-site-verification": "628FdW8QNF-wHQVGmWN_2AGzUGE9z7CPeDpoWfvc2HU",
  },
}

export const viewport: Viewport = {
  themeColor: "#ffffff",
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
}

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode
}>) {
  return (
    <html lang="he" dir="rtl">
      <head>
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="anonymous" />
        <link
          rel="stylesheet"
          href="https://fonts.googleapis.com/css2?family=Heebo:wght@400;500;600;700&family=JetBrains+Mono:wght@400;500;600&display=swap"
        />
      </head>
      <body className="font-sans antialiased bg-stone-50 text-stone-900 overflow-hidden selection:bg-emerald-100 selection:text-emerald-950">
        <ServiceWorkerRegister />
        <OneSignalInit />
        {children}
        <SonnerToaster />
      </body>
    </html>
  )
}
