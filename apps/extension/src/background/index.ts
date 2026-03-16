chrome.runtime.onInstalled.addListener(() => {
  console.log("Nookmark extension installed")
})

// Listen for messages from the web app to store auth token
chrome.runtime.onMessageExternal.addListener((message, _sender, sendResponse) => {
  if (message.type === "SET_AUTH_TOKEN") {
    chrome.storage.sync.set({
      clerkToken: message.token,
      convexUrl: message.convexUrl,
    })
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
    sendResponse({ success: true })
  }
  if (message.type === "GET_AUTH_STATUS") {
    chrome.storage.sync.get(["clerkToken", "convexUrl"]).then((stored) => {
      sendResponse({ authenticated: !!stored.clerkToken })
    })
    return true // keep message channel open for async response
  }
})
