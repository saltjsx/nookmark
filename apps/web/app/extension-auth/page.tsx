"use client"

import { useCallback, useEffect, useState } from "react"
import Link from "next/link"
import { useAuth } from "@clerk/nextjs"
import { buttonVariants } from "@workspace/ui/components/button"
import { cn } from "@workspace/ui/lib/utils"

type ConnectState = "checking" | "waiting" | "syncing" | "connected"

export default function ExtensionAuthPage() {
  const { getToken, isSignedIn } = useAuth()
  const [state, setState] = useState<ConnectState>("checking")
  const [extensionDetected, setExtensionDetected] = useState(false)

  const syncToken = useCallback(async () => {
    const detected = document.documentElement.hasAttribute(
      "data-nookmark-extension"
    )
    setExtensionDetected(detected)

    if (!detected) {
      setState("waiting")
      return false
    }

    const token = await getToken({ template: "convex" })
    if (!token) {
      setState("checking")
      return false
    }

    window.postMessage(
      {
        type: "nookmark-auth",
        token,
        convexUrl: process.env.NEXT_PUBLIC_CONVEX_URL,
      },
      "*"
    )
    setState("syncing")
    return true
  }, [getToken])

  useEffect(() => {
    if (!isSignedIn) return

    const handleMessage = (event: MessageEvent) => {
      if (event.source !== window) return
      if (event.data?.type === "nookmark-auth-complete") {
        setState("connected")
      }
    }

    const observer = new MutationObserver(() => {
      void syncToken()
    })

    window.addEventListener("message", handleMessage)
    observer.observe(document.documentElement, { attributes: true })
    const frame = window.requestAnimationFrame(() => {
      void syncToken()
    })

    const interval = window.setInterval(() => {
      if (document.documentElement.hasAttribute("data-nookmark-extension")) {
        void syncToken()
      }
    }, 2_000)

    return () => {
      window.removeEventListener("message", handleMessage)
      observer.disconnect()
      window.cancelAnimationFrame(frame)
      window.clearInterval(interval)
    }
  }, [isSignedIn, syncToken])

  return (
    <main className="flex min-h-svh items-center justify-center p-6">
      <div className="border-border bg-background flex w-full max-w-md flex-col gap-4 rounded-2xl border p-6 shadow-sm">
        <div className="flex flex-col gap-2">
          <p className="text-muted-foreground text-xs uppercase tracking-[0.24em]">
            Extension Auth
          </p>
          <h1 className="text-xl font-medium tracking-tight">
            Connect Nookmark to your browser
          </h1>
          <p className="text-muted-foreground text-sm leading-relaxed">
            Keep this tab open for a moment while Nookmark securely passes a
            fresh session token into the extension.
          </p>
        </div>

        <div className="bg-muted/50 rounded-xl p-4">
          <p className="text-sm font-medium">{statusTitle(state)}</p>
          <p className="text-muted-foreground mt-1 text-sm">
            {statusBody(state, extensionDetected)}
          </p>
        </div>

        <div className="flex flex-col gap-2">
          {state === "connected" ? (
            <Link href="/dashboard" className={buttonVariants({ size: "lg" })}>
              Back to dashboard
            </Link>
          ) : (
            <button
              type="button"
              onClick={() => void syncToken()}
              className={cn(buttonVariants({ size: "lg" }))}
            >
              Try again
            </button>
          )}
          <p className="text-muted-foreground text-xs leading-relaxed">
            Once you see the connected message here, reopen the extension and it
            should save bookmarks normally.
          </p>
        </div>
      </div>
    </main>
  )
}

function statusTitle(state: ConnectState) {
  switch (state) {
    case "waiting":
      return "Waiting for the extension to check in"
    case "syncing":
      return "Sending your session to the extension"
    case "connected":
      return "Extension connected"
    default:
      return "Checking your session"
  }
}

function statusBody(state: ConnectState, extensionDetected: boolean) {
  switch (state) {
    case "waiting":
      return extensionDetected
        ? "The extension is nearby, but it has not requested a session yet. Reopen the popup and try again."
        : "Open the Nookmark extension from your toolbar, then return here if needed."
    case "syncing":
      return "This page is sending a fresh auth token directly to the extension."
    case "connected":
      return "You can close this tab and use the extension right away."
    default:
      return "Verifying your sign-in and waiting for the extension handshake."
  }
}
