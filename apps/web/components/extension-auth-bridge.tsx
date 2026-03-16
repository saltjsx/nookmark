"use client"

import { useEffect, useCallback } from "react"
import { useAuth } from "@clerk/nextjs"

export function ExtensionAuthBridge() {
  const { getToken, isSignedIn } = useAuth()

  const syncToken = useCallback(async () => {
    const token = await getToken({ template: "convex" })
    if (token) {
      window.postMessage(
        {
          type: "nookmark-auth",
          token,
          convexUrl: process.env.NEXT_PUBLIC_CONVEX_URL,
        },
        "*"
      )
    }
  }, [getToken])

  useEffect(() => {
    if (!isSignedIn) return

    // The content script may load before or after this component.
    // Use a MutationObserver to detect when the extension sets its attribute,
    // then sync immediately. Also sync right away in case it's already set.
    const trySync = () => {
      if (
        document.documentElement.hasAttribute("data-nookmark-extension")
      ) {
        syncToken()
        return true
      }
      return false
    }

    if (trySync()) {
      // Already present — just set up the refresh interval
      const interval = setInterval(syncToken, 60_000)
      return () => clearInterval(interval)
    }

    // Wait for the content script to set the attribute
    const observer = new MutationObserver(() => {
      if (trySync()) {
        observer.disconnect()
      }
    })
    observer.observe(document.documentElement, { attributes: true })

    const interval = setInterval(syncToken, 60_000)
    return () => {
      observer.disconnect()
      clearInterval(interval)
    }
  }, [isSignedIn, syncToken])

  return null
}
