"use client"

import { useState, useRef, useEffect, useCallback } from "react"
import { createPortal } from "react-dom"
import { motion, AnimatePresence } from "framer-motion"
import { useMutation } from "convex/react"
import { api } from "@/convex/_generated/api"
import type { Id } from "@/convex/_generated/dataModel"
import { HugeiconsIcon } from "@hugeicons/react"
import { Delete02Icon, MoreVerticalIcon, NoteIcon, LinkSquare02Icon } from "@hugeicons/core-free-icons"

interface BookmarkCardProps {
  id: Id<"bookmarks"> | string
  url: string
  title: string
  description?: string
  notes?: string
  favicon?: string
  imageUrl?: string | null
  metadataStatus: "pending" | "fetched" | "failed"
  createdAt: number
  isOptimistic?: boolean
}

function timeAgo(ts: number) {
  const diff = Date.now() - ts
  const mins = Math.floor(diff / 60000)
  if (mins < 1) return "just now"
  if (mins < 60) return `${mins}m ago`
  const hours = Math.floor(mins / 60)
  if (hours < 24) return `${hours}h ago`
  const days = Math.floor(hours / 24)
  if (days < 30) return `${days}d ago`
  const months = Math.floor(days / 30)
  return `${months}mo ago`
}

export function BookmarkCard({
  id,
  url,
  title,
  description,
  notes: notesProp,
  favicon,
  imageUrl,
  metadataStatus,
  createdAt,
  isOptimistic = false,
}: BookmarkCardProps) {
  const [showMenu, setShowMenu] = useState(false)
  const [showNotes, setShowNotes] = useState(false)
  const [isRemoving, setIsRemoving] = useState(false)
  const [notesValue, setNotesValue] = useState(notesProp ?? "")
  // Optimistic notes: tracks what we last saved locally, undefined = use prop
  const [optimisticNotes, setOptimisticNotes] = useState<string | undefined>(undefined)
  const notesValueRef = useRef(notesValue)
  const textareaRef = useRef<HTMLTextAreaElement>(null)
  const menuButtonRef = useRef<HTMLButtonElement>(null)
  const menuRef = useRef<HTMLDivElement>(null)
  const remove = useMutation(api.bookmarks.remove)
  const update = useMutation(api.bookmarks.update)
  const lastSaved = useRef(notesProp ?? "")
  const [menuPos, setMenuPos] = useState<{ top: number; left: number; fromButton?: boolean } | null>(null)

  // The effective notes value used for display (optimistic takes priority)
  const notes = optimisticNotes !== undefined ? (optimisticNotes || undefined) : notesProp

  useEffect(() => {
    // When Convex syncs, clear the optimistic override
    setOptimisticNotes(undefined)
    setNotesValue(notesProp ?? "")
    notesValueRef.current = notesProp ?? ""
    lastSaved.current = notesProp ?? ""
  }, [notesProp])

  useEffect(() => {
    notesValueRef.current = notesValue
  }, [notesValue])

  useEffect(() => {
    if (!showMenu) return
    function onClick(e: MouseEvent) {
      if (menuRef.current && !menuRef.current.contains(e.target as Node) &&
          menuButtonRef.current && !menuButtonRef.current.contains(e.target as Node)) {
        setShowMenu(false)
      }
    }
    document.addEventListener("mousedown", onClick)
    return () => document.removeEventListener("mousedown", onClick)
  }, [showMenu])

  const autoResize = useCallback((el: HTMLTextAreaElement | null) => {
    if (!el) return
    el.style.height = "0"
    el.style.height = `${el.scrollHeight}px`
  }, [])

  const saveNotes = useCallback(() => {
    if (isOptimistic) return
    const trimmed = notesValueRef.current.trim()
    const lastTrimmed = lastSaved.current.trim()
    if (trimmed !== lastTrimmed) {
      lastSaved.current = trimmed
      // Set optimistic state immediately
      setOptimisticNotes(trimmed)
      update({ id: id as Id<"bookmarks">, notes: trimmed })
    }
  }, [id, isOptimistic, update])

  const toggleNotes = useCallback(() => {
    setShowNotes((prev) => {
      if (prev) {
        saveNotes()
      }
      return !prev
    })
  }, [saveNotes])

  const isPending = metadataStatus === "pending"

  const openMenuAt = useCallback((x: number, y: number, fromButton = false) => {
    const spaceBelow = window.innerHeight - y
    setMenuPos({
      top: spaceBelow < 120 ? y - 4 : y + 4,
      left: x,
      fromButton,
    })
    setShowMenu(true)
  }, [])

  const handleMenuToggle = useCallback(() => {
    if (!showMenu && menuButtonRef.current) {
      const rect = menuButtonRef.current.getBoundingClientRect()
      openMenuAt(rect.right, rect.bottom, true)
    } else {
      setShowMenu(false)
    }
  }, [showMenu, openMenuAt])

  const handleContextMenu = useCallback((e: React.MouseEvent) => {
    if (isPending || isOptimistic) return
    // Don't override right-click on links or textareas
    const target = e.target as HTMLElement
    if (target.closest("a") || target.closest("textarea")) return
    e.preventDefault()
    openMenuAt(e.clientX, e.clientY)
  }, [isPending, isOptimistic, openMenuAt])

  const domain = (() => {
    try {
      return new URL(url).hostname.replace(/^www\./, "")
    } catch {
      return url
    }
  })()

  if (isRemoving) {
    return null
  }

  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0, transition: { duration: 0.1 } }}
      transition={{ duration: 0.2 }}
      className="group bg-background"
    >
      <div className="flex items-center gap-3 px-4 py-3" onContextMenu={handleContextMenu}>
        {/* OG image thumbnail or favicon */}
        <div className="flex shrink-0 items-center">
          {isPending ? (
            <div className="bg-muted size-10 animate-pulse rounded-md" />
          ) : imageUrl ? (
            <a href={url} target="_blank" rel="noopener noreferrer" className="block">
              <div className="bg-muted size-10 overflow-hidden rounded-md">
                <img
                  src={imageUrl}
                  alt=""
                  className="h-full w-full object-cover"
                />
              </div>
            </a>
          ) : favicon ? (
            <div className="bg-muted flex size-10 items-center justify-center rounded-md">
              <img
                src={favicon}
                alt=""
                className="size-4 rounded-sm"
                onError={(e) => {
                  const target = e.target as HTMLImageElement
                  target.style.display = "none"
                }}
              />
            </div>
          ) : (
            <div className="bg-muted flex size-10 items-center justify-center rounded-md">
              <HugeiconsIcon icon={LinkSquare02Icon} size={14} className="text-muted-foreground" />
            </div>
          )}
        </div>

        {/* Content */}
        <div className="flex min-w-0 flex-1 flex-col gap-0.5">
          {isPending ? (
            <>
              <div className="bg-muted h-3.5 w-48 animate-pulse rounded" />
              <div className="bg-muted h-3 w-32 animate-pulse rounded" />
            </>
          ) : (
            <>
              <a
                href={url}
                target="_blank"
                rel="noopener noreferrer"
                className="group/link flex items-center gap-1.5"
              >
                <span className="truncate text-[13px] font-medium group-hover/link:underline">
                  {title}
                </span>
              </a>
              <div className="text-muted-foreground flex items-center gap-1.5 text-xs">
                {favicon && (
                  <img
                    src={favicon}
                    alt=""
                    className="size-3 rounded-sm"
                    onError={(e) => {
                      ;(e.target as HTMLImageElement).style.display = "none"
                    }}
                  />
                )}
                <span className="truncate">{domain}</span>
                {description && (
                  <>
                    <span className="text-border">·</span>
                    <span className="truncate">{description}</span>
                  </>
                )}
              </div>
            </>
          )}
        </div>

        {/* Notes indicator */}
        {(notes || showNotes) && !isPending && (
          <button
            onClick={toggleNotes}
            className="text-muted-foreground hover:text-foreground shrink-0 transition-colors"
            title="View notes"
          >
            <HugeiconsIcon icon={NoteIcon} size={14} />
          </button>
        )}

        {/* Timestamp */}
        {!isPending && (
          <span className="text-muted-foreground hidden shrink-0 text-xs sm:block">
            {timeAgo(createdAt)}
          </span>
        )}

        {/* Menu */}
        {!isPending && (
          <div className="shrink-0">
            <button
              ref={menuButtonRef}
              onClick={handleMenuToggle}
              className="text-muted-foreground hover:text-foreground rounded-md p-1 opacity-0 transition-all hover:bg-muted group-hover:opacity-100"
            >
              <HugeiconsIcon icon={MoreVerticalIcon} size={14} />
            </button>
            {showMenu && menuPos && createPortal(
              <div
                ref={menuRef}
                className="bg-popover border-border fixed z-50 min-w-[120px] rounded-md border p-1 shadow-md"
                style={{
                  top: menuPos.top,
                  left: menuPos.left,
                  transform: menuPos.fromButton ? "translateX(-100%)" : undefined,
                }}
              >
                {!notes && (
                  <button
                    className="hover:bg-muted flex w-full items-center gap-2 rounded-sm px-2 py-1.5 text-left text-xs"
                    onClick={() => {
                      setShowNotes(true)
                      setShowMenu(false)
                    }}
                  >
                    <HugeiconsIcon icon={NoteIcon} size={12} />
                    Add note
                  </button>
                )}
                <button
                  className="text-destructive hover:bg-muted flex w-full items-center gap-2 rounded-sm px-2 py-1.5 text-left text-xs"
                  onClick={async () => {
                    setIsRemoving(true)
                    setShowMenu(false)

                    try {
                      await remove({ id: id as Id<"bookmarks"> })
                    } catch {
                      setIsRemoving(false)
                    }
                  }}
                >
                  <HugeiconsIcon icon={Delete02Icon} size={12} />
                  Delete
                </button>
              </div>,
              document.body
            )}
          </div>
        )}
      </div>

      <AnimatePresence initial={false}>
        {/* Expanded notes editor */}
        {!isPending && showNotes && (
          <motion.div
            key="notes-editor"
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: "auto", opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            transition={{ duration: 0.15, ease: "easeInOut" }}
            className="overflow-hidden"
          >
            <div className="flex gap-3 px-4 pb-3">
              {/* Spacer to align with content column (matches thumbnail width) */}
              <div className="w-10 shrink-0" />
              <div className="border-muted-foreground/20 flex-1 border-l pl-3">
                <textarea
                  ref={(el) => {
                    (textareaRef as React.MutableRefObject<HTMLTextAreaElement | null>).current = el
                    autoResize(el)
                    if (el && !notes) el.focus()
                  }}
                  value={notesValue}
                  onChange={(e) => {
                    setNotesValue(e.target.value)
                    autoResize(e.target)
                  }}
                  onBlur={saveNotes}
                  placeholder="Write a note..."
                  rows={1}
                  className="bg-transparent text-muted-foreground placeholder:text-muted-foreground/50 w-full resize-none text-xs leading-relaxed outline-none"
                />
              </div>
            </div>
          </motion.div>
        )}

        {/* Collapsed notes preview */}
        {!isPending && notes && !showNotes && (
          <motion.div
            key="notes-preview"
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: "auto", opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            transition={{ duration: 0.15, ease: "easeInOut" }}
            className="overflow-hidden"
          >
            <div
              className="flex cursor-pointer gap-3 px-4 pb-3"
              onClick={() => setShowNotes(true)}
            >
              <div className="w-10 shrink-0" />
              <div className="border-muted-foreground/20 flex-1 border-l pl-3">
                <p className="text-muted-foreground line-clamp-1 text-xs">{notes}</p>
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </motion.div>
  )
}
