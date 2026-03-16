// Content script that runs on the Nookmark web app.
// Uses window.postMessage (works across isolated worlds) to receive auth tokens.

window.addEventListener("message", (event) => {
  if (event.source !== window) return
  if (event.data?.type !== "nookmark-auth") return

  const { token, convexUrl } = event.data
  if (token && convexUrl) {
    chrome.storage.sync
      .set({ clerkToken: token, convexUrl })
      .then(() => {
        window.postMessage({ type: "nookmark-auth-complete" }, "*")
      })
  }
})

// Signal to the web app that the extension is installed via a DOM attribute
// (content scripts share the DOM with the page)
document.documentElement.setAttribute("data-nookmark-extension", "true")
