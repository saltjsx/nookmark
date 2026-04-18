import {
  AUTH_REFRESH_TIMEOUT_MS,
  getTokenExpiryMs,
  getExtensionAuthUrl,
  getStoredAuth,
  shouldBlockForAuthRefresh,
  shouldBackgroundRefreshAuth,
} from "@/lib/auth"

const AUTH_REFRESH_ALARM = "nookmark-refresh-auth"

chrome.runtime.onInstalled.addListener(() => {
  console.log("Nookmark extension installed")
  void syncAuthRefreshAlarm()
})

let authRefreshPromise: Promise<boolean> | null = null

chrome.runtime.onStartup.addListener(() => {
  void syncAuthRefreshAlarm()
})

chrome.alarms.onAlarm.addListener((alarm) => {
  if (alarm.name !== AUTH_REFRESH_ALARM) return
  void ensureFreshAuth(true)
})

// Listen for messages from the web app to store auth token
chrome.runtime.onMessageExternal.addListener((message, _sender, sendResponse) => {
  if (message.type === "SET_AUTH_TOKEN") {
    chrome.storage.sync.set({
      clerkToken: message.token,
      convexUrl: message.convexUrl,
    })
    void syncAuthRefreshAlarm()
    sendResponse({ success: true })
  }
})

// Also allow setting token via internal messages (e.g. from options page)
chrome.runtime.onMessage.addListener((message, _sender, sendResponse) => {
  if (message.type === "SET_AUTH_TOKEN") {
    chrome.storage.sync.set({
      clerkToken: message.token,
      convexUrl: message.convexUrl,
    })
    void syncAuthRefreshAlarm()
    sendResponse({ success: true })
  }
  if (message.type === "ENSURE_FRESH_AUTH") {
    void ensureFreshAuth(Boolean(message.forceRefresh))
      .then((authenticated) => {
        sendResponse({ authenticated })
      })
      .catch((error) => {
        console.error("Failed to refresh auth", error)
        sendResponse({ authenticated: false })
      })
    return true
  }
  if (message.type === "GET_AUTH_STATUS") {
    getStoredAuth().then((stored) => {
      sendResponse({ authenticated: !shouldBlockForAuthRefresh(stored) })
    })
    return true // keep message channel open for async response
  }
})

void syncAuthRefreshAlarm()

async function ensureFreshAuth(forceRefresh = false) {
  if (!forceRefresh) {
    const stored = await getStoredAuth()
    if (!shouldBlockForAuthRefresh(stored)) {
      if (shouldBackgroundRefreshAuth(stored)) {
        void refreshSoon()
      }
      return true
    }
  }

  if (!authRefreshPromise) {
    authRefreshPromise = refreshAuthInBackground().finally(() => {
      authRefreshPromise = null
    })
  }

  return authRefreshPromise
}

async function refreshSoon() {
  if (authRefreshPromise) return authRefreshPromise
  return ensureFreshAuth(true)
}

async function refreshAuthInBackground() {
  const waiter = createAuthRefreshWaiter()
  let tabId: number | undefined

  try {
    const tab = await chrome.tabs.create({
      url: getExtensionAuthUrl(),
      active: false,
    })
    tabId = tab.id

    return await waiter.promise
  } finally {
    waiter.dispose()

    if (typeof tabId === "number") {
      try {
        await chrome.tabs.remove(tabId)
      } catch {
        // Ignore tab cleanup failures.
      }
    }
  }
}

function createAuthRefreshWaiter() {
  let settled = false
  let timeoutId: ReturnType<typeof setTimeout> | undefined
  let listener: Parameters<typeof chrome.storage.onChanged.addListener>[0] =
    () => {}

  const promise = new Promise<boolean>((resolve) => {
    const finish = (value: boolean) => {
      if (settled) return
      settled = true
      chrome.storage.onChanged.removeListener(listener)
      if (timeoutId) clearTimeout(timeoutId)
      resolve(value)
    }

    listener = (_changes, areaName) => {
      if (areaName !== "sync") return

      void getStoredAuth().then((stored) => {
        if (!shouldBlockForAuthRefresh(stored)) {
          finish(true)
        }
      })
    }

    chrome.storage.onChanged.addListener(listener)

    void getStoredAuth().then((stored) => {
      if (!shouldBlockForAuthRefresh(stored)) {
        finish(true)
        return
      }

      timeoutId = setTimeout(() => finish(false), AUTH_REFRESH_TIMEOUT_MS)
    })
  })

  return {
    promise,
    dispose: () => {
      if (settled) return
      settled = true
      chrome.storage.onChanged.removeListener(listener)
      if (timeoutId) clearTimeout(timeoutId)
    },
  }
}

async function syncAuthRefreshAlarm() {
  const stored = await getStoredAuth()
  const expiresAt = getTokenExpiryMs(stored.clerkToken)

  await chrome.alarms.clear(AUTH_REFRESH_ALARM)

  if (!stored.convexUrl || !expiresAt) return

  const refreshAt = Math.max(Date.now() + 5_000, expiresAt - 45_000)

  await chrome.alarms.create(AUTH_REFRESH_ALARM, {
    when: refreshAt,
  })
}
