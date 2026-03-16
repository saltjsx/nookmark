"use client"

import { useState, useRef, useCallback } from "react"
import { AnimatePresence, motion } from "framer-motion"
import { Button } from "@workspace/ui/components/button"
import { HugeiconsIcon } from "@hugeicons/react"
import { Cancel01Icon } from "@hugeicons/core-free-icons"

const overlayVariants = {
  hidden: { opacity: 0 },
  visible: { opacity: 1 },
}

const modalVariants = {
  hidden: { opacity: 0, scale: 0.96, y: 8 },
  visible: {
    opacity: 1,
    scale: 1,
    y: 0,
    transition: { type: "spring" as const, duration: 0.3, bounce: 0.1 },
  },
  exit: {
    opacity: 0,
    scale: 0.98,
    y: 4,
    transition: { duration: 0.12 },
  },
}

export function AddBookmarkModal({
  open,
  onClose,
  onCreate,
}: {
  open: boolean
  onClose: () => void
  onCreate: (values: { url: string; notes?: string }) => Promise<void>
}) {
  const [url, setUrl] = useState("")
  const [notes, setNotes] = useState("")
  const [loading, setLoading] = useState(false)
  const inputRef = useRef<HTMLInputElement>(null)

  const handleSubmit = useCallback(
    async (e: React.FormEvent) => {
      e.preventDefault()
      const trimmed = url.trim()
      if (!trimmed) return

      setLoading(true)
      try {
        let finalUrl = trimmed
        if (!/^https?:\/\//i.test(finalUrl)) {
          finalUrl = `https://${finalUrl}`
        }

        const trimmedNotes = notes.trim() || undefined
        await onCreate({ url: finalUrl, notes: trimmedNotes })
        setUrl("")
        setNotes("")
        onClose()
      } catch {
        // URL might be invalid
      } finally {
        setLoading(false)
      }
    },
    [url, notes, onCreate, onClose]
  )

  return (
    <AnimatePresence>
      {open && (
        <div className="fixed inset-0 z-50 flex items-start justify-center pt-[20vh]">
          <motion.div
            className="fixed inset-0 bg-black/40"
            variants={overlayVariants}
            initial="hidden"
            animate="visible"
            exit="hidden"
            transition={{ duration: 0.12 }}
            onClick={onClose}
          />
          <motion.div
            className="bg-background border-border relative z-10 w-full max-w-md overflow-hidden rounded-lg border shadow-lg"
            variants={modalVariants}
            initial="hidden"
            animate="visible"
            exit="exit"
            onAnimationComplete={() => inputRef.current?.focus()}
          >
            <div className="border-border flex items-center justify-between border-b px-4 py-3">
              <span className="text-[13px] font-medium">Add bookmark</span>
              <button
                onClick={onClose}
                className="text-muted-foreground hover:text-foreground transition-colors"
              >
                <HugeiconsIcon icon={Cancel01Icon} size={14} />
              </button>
            </div>
            <form onSubmit={handleSubmit}>
              <div className="flex flex-col gap-3 p-4">
                <div className="flex flex-col gap-1.5">
                  <label htmlFor="bookmark-url" className="text-muted-foreground text-xs">
                    URL
                  </label>
                  <input
                    ref={inputRef}
                    id="bookmark-url"
                    type="text"
                    value={url}
                    onChange={(e) => setUrl(e.target.value)}
                    placeholder="https://..."
                    className="border-input bg-background text-foreground placeholder:text-muted-foreground h-8 w-full rounded-md border px-3 text-[13px] outline-none transition-colors focus:border-foreground/30"
                    autoComplete="off"
                  />
                </div>
                <div className="flex flex-col gap-1.5">
                  <label htmlFor="bookmark-notes" className="text-muted-foreground text-xs">
                    Notes <span className="text-muted-foreground/60">(optional)</span>
                  </label>
                  <textarea
                    id="bookmark-notes"
                    value={notes}
                    onChange={(e) => setNotes(e.target.value)}
                    placeholder="Add a note..."
                    rows={2}
                    className="border-input bg-background text-foreground placeholder:text-muted-foreground w-full resize-none rounded-md border px-3 py-2 text-[13px] outline-none transition-colors focus:border-foreground/30"
                  />
                </div>
              </div>
              <div className="border-border flex justify-end gap-2 border-t px-4 py-3">
                <Button type="button" variant="ghost" onClick={onClose}>
                  Cancel
                </Button>
                <Button type="submit" disabled={!url.trim() || loading}>
                  {loading ? "Adding..." : "Add"}
                </Button>
              </div>
            </form>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  )
}
