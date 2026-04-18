import { useState, useEffect, useCallback, useRef } from "react"
import {
  getStoredAuth,
  isAuthErrorMessage,
  shouldBackgroundRefreshAuth,
  shouldBlockForAuthRefresh,
} from "@/lib/auth"

type State =
  | { phase: "saving" }
  | { phase: "saved"; bookmarkId: string }
  | { phase: "note"; bookmarkId: string }
  | { phase: "error"; message: string }
  | { phase: "undone" }
  | { phase: "not-authed" }

const CONVEX_URL = "__CONVEX_URL__" // replaced at build time or set via storage
const APP_URL =
  import.meta.env.VITE_NOOKMARK_APP_URL || "https://nookmark.saltjsx.dev"

export function App() {
  const [state, setState] = useState<State>({ phase: "saving" })
  const [note, setNote] = useState("")
  const [savingNote, setSavingNote] = useState(false)
  const convexUrlRef = useRef(CONVEX_URL)
  const tokenRef = useRef<string | null>(null)

  const callMutation = useCallback(
    async (name: string, args: Record<string, unknown>) => {
      const res = await fetch(`${convexUrlRef.current}/api/mutation`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          ...(tokenRef.current
            ? { Authorization: `Bearer ${tokenRef.current}` }
            : {}),
        },
        body: JSON.stringify({ path: name, args, format: "json" }),
      })
      if (!res.ok) {
        const text = await res.text()
        throw new Error(text || res.statusText)
      }
      const data = await res.json()
      if (data.status === "error") {
        throw new Error(data.errorMessage || "Mutation failed")
      }
      return data.value
    },
    []
  )

  const syncStoredAuth = useCallback(async () => {
    const stored = await getStoredAuth()

    if (stored.convexUrl) convexUrlRef.current = stored.convexUrl
    tokenRef.current = stored.clerkToken

    return stored
  }, [])

  const ensureFreshAuth = useCallback(
    async (forceRefresh = false) => {
      const stored = await syncStoredAuth()

      if (!forceRefresh && !shouldBlockForAuthRefresh(stored)) {
        if (shouldBackgroundRefreshAuth(stored)) {
          void chrome.runtime.sendMessage({
            type: "ENSURE_FRESH_AUTH",
            forceRefresh: true,
          })
        }
        return true
      }

      const response = await chrome.runtime.sendMessage({
        type: "ENSURE_FRESH_AUTH",
        forceRefresh,
      })

      if (!response?.authenticated) {
        tokenRef.current = null
        return false
      }

      const refreshed = await syncStoredAuth()
      return !shouldBlockForAuthRefresh(refreshed)
    },
    [syncStoredAuth]
  )

  const callMutationWithAuth = useCallback(
    async (name: string, args: Record<string, unknown>) => {
      const authenticated = await ensureFreshAuth()
      if (!authenticated) {
        throw new Error("Not authenticated")
      }

      try {
        return await callMutation(name, args)
      } catch (error) {
        const message =
          error instanceof Error ? error.message : "Mutation failed"

        if (!isAuthErrorMessage(message)) {
          throw error
        }

        const refreshed = await ensureFreshAuth(true)
        if (!refreshed) {
          throw new Error("Not authenticated")
        }

        return callMutation(name, args)
      }
    },
    [callMutation, ensureFreshAuth]
  )

  useEffect(() => {
    async function init() {
      // Get current tab info
      const [tab] = await chrome.tabs.query({
        active: true,
        currentWindow: true,
      })
      if (!tab?.url) {
        setState({ phase: "error", message: "No active tab found" })
        return
      }

      try {
        const bookmarkId = await callMutationWithAuth("bookmarks:create", {
          url: tab.url,
          title: tab.title || new URL(tab.url).hostname,
        })
        setState({ phase: "saved", bookmarkId })
      } catch (err) {
        const msg = err instanceof Error ? err.message : "Failed to save"
        if (isAuthErrorMessage(msg)) {
          tokenRef.current = null
          await chrome.storage.sync.remove("clerkToken")
          setState({ phase: "not-authed" })
        } else {
          setState({ phase: "error", message: msg })
        }
      }
    }

    init()
  }, [callMutationWithAuth])

  const handleUndo = async () => {
    if (state.phase !== "saved" && state.phase !== "note") return
    try {
      await callMutationWithAuth("bookmarks:remove", { id: state.bookmarkId })
      setState({ phase: "undone" })
    } catch {
      // ignore undo errors
    }
  }

  const handleSaveNote = async () => {
    if ((state.phase !== "note" && state.phase !== "saved") || !note.trim())
      return
    setSavingNote(true)
    try {
      await callMutationWithAuth("bookmarks:update", {
        id: state.bookmarkId,
        notes: note.trim(),
      })
      setState({ phase: "saved", bookmarkId: state.bookmarkId })
      setSavingNote(false)
    } catch {
      setSavingNote(false)
    }
  }

  return (
    <div className="flex w-[320px] flex-col items-center justify-center overflow-hidden bg-background text-foreground">
      <div className="flex w-full flex-col items-center px-6 py-8">
        {/* Logo */}
        <img
          src="/nookmark.png"
          alt="Nookmark"
          className="mb-5 h-10 w-10 select-none"
          draggable={false}
        />

        {state.phase === "saving" && <SavingView />}
        {state.phase === "saved" && (
          <SavedView
            onAddNote={() =>
              setState({ phase: "note", bookmarkId: state.bookmarkId })
            }
            onUndo={handleUndo}
          />
        )}
        {state.phase === "note" && (
          <NoteView
            note={note}
            setNote={setNote}
            saving={savingNote}
            onSave={handleSaveNote}
            onCancel={() =>
              setState({ phase: "saved", bookmarkId: state.bookmarkId })
            }
            onUndo={handleUndo}
          />
        )}
        {state.phase === "error" && <ErrorView message={state.message} />}
        {state.phase === "undone" && <UndoneView />}
        {state.phase === "not-authed" && <NotAuthedView />}
      </div>
    </div>
  )
}

function SavingView() {
  return (
    <div className="flex animate-in flex-col items-center gap-4 duration-300 fade-in">
      <div className="relative flex h-12 w-12 items-center justify-center">
        <div className="absolute inset-0 rounded-full border-2 border-muted" />
        <div className="absolute inset-0 animate-spin rounded-full border-2 border-t-foreground" />
      </div>
      <p className="text-sm text-muted-foreground">Saving bookmark...</p>
    </div>
  )
}

function SavedView({
  onAddNote,
  onUndo,
}: {
  onAddNote: () => void
  onUndo: () => void
}) {
  const [show, setShow] = useState(false)

  useEffect(() => {
    const t = requestAnimationFrame(() => setShow(true))
    return () => cancelAnimationFrame(t)
  }, [])

  return (
    <div
      className="flex w-full flex-col items-center gap-5 transition-all duration-500 ease-out"
      style={{
        opacity: show ? 1 : 0,
        filter: show ? "blur(0px)" : "blur(8px)",
        transform: show ? "scale(1)" : "scale(0.95)",
      }}
    >
      {/* Checkmark circle */}
      <div className="flex h-12 w-12 items-center justify-center rounded-full bg-foreground">
        <svg
          className="h-6 w-6 text-background"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="2.5"
          strokeLinecap="round"
          strokeLinejoin="round"
          style={{
            strokeDasharray: 24,
            strokeDashoffset: show ? 0 : 24,
            transition: "stroke-dashoffset 0.4s ease-out 0.2s",
          }}
        >
          <polyline points="6 12 10 16 18 8" />
        </svg>
      </div>

      <p className="text-sm font-medium">Bookmark saved</p>

      {/* Actions */}
      <div className="flex w-full gap-2">
        <button
          onClick={onAddNote}
          className="h-9 flex-1 cursor-pointer rounded-md bg-foreground px-3 text-sm font-medium text-background transition-opacity hover:opacity-90"
        >
          Add note
        </button>
        <button
          onClick={onUndo}
          className="h-9 flex-1 cursor-pointer rounded-md border border-border px-3 text-sm font-medium text-foreground transition-colors hover:bg-accent"
        >
          Undo
        </button>
      </div>
    </div>
  )
}

function NoteView({
  note,
  setNote,
  saving,
  onSave,
  onCancel,
  onUndo,
}: {
  note: string
  setNote: (v: string) => void
  saving: boolean
  onSave: () => void
  onCancel: () => void
  onUndo: () => void
}) {
  const textareaRef = useRef<HTMLTextAreaElement>(null)

  useEffect(() => {
    textareaRef.current?.focus()
  }, [])

  return (
    <div className="flex w-full animate-in flex-col gap-3 duration-200 fade-in slide-in-from-bottom-2">
      <textarea
        ref={textareaRef}
        value={note}
        onChange={(e) => setNote(e.target.value)}
        placeholder="Add a note..."
        rows={3}
        className="w-full resize-none rounded-md border border-border bg-background px-3 py-2 text-sm placeholder:text-muted-foreground focus:ring-1 focus:ring-ring focus:outline-none"
        onKeyDown={(e) => {
          if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) onSave()
        }}
      />
      <div className="flex gap-2">
        <button
          onClick={onSave}
          disabled={saving || !note.trim()}
          className="h-9 flex-1 cursor-pointer rounded-md bg-foreground px-3 text-sm font-medium text-background transition-opacity hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-50"
        >
          {saving ? "Saving..." : "Save note"}
        </button>
        <button
          onClick={onCancel}
          className="h-9 cursor-pointer rounded-md border border-border px-3 text-sm font-medium text-foreground transition-colors hover:bg-accent"
        >
          Skip
        </button>
      </div>
      <button
        onClick={onUndo}
        className="cursor-pointer self-center text-xs text-muted-foreground transition-colors hover:text-foreground"
      >
        Undo bookmark
      </button>
    </div>
  )
}

function ErrorView({ message }: { message: string }) {
  return (
    <div className="flex animate-in flex-col items-center gap-3 duration-300 fade-in">
      <div className="flex h-12 w-12 items-center justify-center rounded-full bg-destructive/10">
        <svg
          className="h-6 w-6 text-destructive"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
          strokeLinecap="round"
          strokeLinejoin="round"
        >
          <line x1="18" y1="6" x2="6" y2="18" />
          <line x1="6" y1="6" x2="18" y2="18" />
        </svg>
      </div>
      <p className="max-w-[240px] text-center text-sm text-muted-foreground">
        {message}
      </p>
    </div>
  )
}

function UndoneView() {
  return (
    <div className="flex animate-in flex-col items-center gap-3 duration-300 fade-in">
      <div className="flex h-12 w-12 items-center justify-center rounded-full bg-muted">
        <svg
          className="h-5 w-5 text-muted-foreground"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
          strokeLinecap="round"
          strokeLinejoin="round"
        >
          <polyline points="1 4 1 10 7 10" />
          <path d="M3.51 15a9 9 0 1 0 2.13-9.36L1 10" />
        </svg>
      </div>
      <p className="text-sm text-muted-foreground">Bookmark removed</p>
    </div>
  )
}

function NotAuthedView() {
  const handleSignIn = () => {
    chrome.tabs.create({ url: `${APP_URL}/extension-auth` })
    window.close()
  }

  return (
    <div className="flex animate-in flex-col items-center gap-3 duration-300 fade-in">
      <div className="flex h-12 w-12 items-center justify-center rounded-full bg-muted">
        <svg
          className="h-5 w-5 text-muted-foreground"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
          strokeLinecap="round"
          strokeLinejoin="round"
        >
          <rect x="3" y="11" width="18" height="11" rx="2" ry="2" />
          <path d="M7 11V7a5 5 0 0 1 10 0v4" />
        </svg>
      </div>
      <p className="text-center text-sm text-muted-foreground">
        Connect the extension to Nookmark
      </p>
      <button
        onClick={handleSignIn}
        className="h-9 cursor-pointer rounded-md bg-foreground px-4 text-sm font-medium text-background transition-opacity hover:opacity-90"
      >
        Connect extension
      </button>
      <p className="max-w-[240px] text-center text-xs text-muted-foreground/60">
        We&apos;ll open a secure Nookmark page that sends a fresh session
        directly to the extension.
      </p>
    </div>
  )
}
