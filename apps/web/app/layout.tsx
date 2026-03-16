import type { Metadata } from "next"
import { Geist, Geist_Mono } from "next/font/google"
import { ClerkProvider } from "@clerk/nextjs"

import "@workspace/ui/globals.css"
import { ThemeProvider } from "@/components/theme-provider"
import { ConvexClientProvider } from "@/components/convex-client-provider"
import { ExtensionAuthBridge } from "@/components/extension-auth-bridge"
import { cn } from "@workspace/ui/lib/utils";

export const metadata: Metadata = {
  title: {
    default: "Nookmark",
    template: "%s · Nookmark",
  },
  description: "Your bookmark companion",
  icons: {
    icon: "/favicon.png",
    apple: "/apple-icon.png",
  },
}

const fontSans = Geist({
  subsets: ["latin"],
  variable: "--font-sans",
})

const fontMono = Geist_Mono({
  subsets: ["latin"],
  variable: "--font-mono",
})

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode
}>) {
  return (
    <ClerkProvider>
      <html
        lang="en"
        suppressHydrationWarning
        className={cn("antialiased", fontMono.variable, "font-sans", fontSans.variable)}
      >
        <body>
          <ThemeProvider>
            <ConvexClientProvider>
              <ExtensionAuthBridge />
              {children}
            </ConvexClientProvider>
          </ThemeProvider>
        </body>
      </html>
    </ClerkProvider>
  )
}
