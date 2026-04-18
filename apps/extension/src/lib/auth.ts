const APP_URL =
  import.meta.env.VITE_NOOKMARK_APP_URL || "https://nookmark.saltjsx.dev"

export const AUTH_REFRESH_TIMEOUT_MS = 15_000

const TOKEN_BACKGROUND_REFRESH_WINDOW_MS = 45_000
const TOKEN_MIN_VALIDITY_MS = 10_000

export type StoredAuth = {
  clerkToken: string | null
  convexUrl: string | null
}

export async function getStoredAuth(): Promise<StoredAuth> {
  const stored = await chrome.storage.sync.get(["clerkToken", "convexUrl"])

  return {
    clerkToken:
      typeof stored.clerkToken === "string" ? stored.clerkToken : null,
    convexUrl: typeof stored.convexUrl === "string" ? stored.convexUrl : null,
  }
}

export function getExtensionAuthUrl() {
  return `${APP_URL.replace(/\/$/, "")}/extension-auth`
}

export function getTokenExpiryMs(token: string | null) {
  if (!token) return null

  try {
    const [, payload] = token.split(".")
    if (!payload) return null
    const normalizedPayload = payload.replace(/-/g, "+").replace(/_/g, "/")
    const paddedPayload = normalizedPayload.padEnd(
      Math.ceil(normalizedPayload.length / 4) * 4,
      "="
    )

    const decoded = JSON.parse(atob(paddedPayload)) as { exp?: number }

    return typeof decoded.exp === "number" ? decoded.exp * 1_000 : null
  } catch {
    return null
  }
}

export function isTokenUsable(token: string | null, now = Date.now()) {
  const expiresAt = getTokenExpiryMs(token)

  if (!expiresAt) return false

  return expiresAt - now > TOKEN_MIN_VALIDITY_MS
}

export function shouldBlockForAuthRefresh(auth: StoredAuth, now = Date.now()) {
  return !auth.convexUrl || !isTokenUsable(auth.clerkToken, now)
}

export function shouldBackgroundRefreshAuth(
  auth: StoredAuth,
  now = Date.now()
) {
  if (!auth.convexUrl) return true

  const expiresAt = getTokenExpiryMs(auth.clerkToken)
  if (!expiresAt) return true

  return expiresAt - now <= TOKEN_BACKGROUND_REFRESH_WINDOW_MS
}

export function isAuthErrorMessage(message: string) {
  const normalized = message.toLowerCase()

  return (
    normalized.includes("unauthenticated") ||
    normalized.includes("not authenticated") ||
    normalized.includes("oidc token claim") ||
    normalized.includes("token hasn't expired") ||
    normalized.includes("token has expired")
  )
}
