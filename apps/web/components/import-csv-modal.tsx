"use client"

import { useState, useRef, useCallback } from "react"
import { AnimatePresence, motion } from "framer-motion"
import { Button } from "@workspace/ui/components/button"
import { HugeiconsIcon } from "@hugeicons/react"
import { Cancel01Icon } from "@hugeicons/core-free-icons"
import { useMutation } from "convex/react"
import { api } from "@/convex/_generated/api"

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

function parseCSV(text: string): string[][] {
  const rows: string[][] = []
  let current = ""
  let inQuotes = false
  let row: string[] = []

  for (let i = 0; i < text.length; i++) {
    const char = text[i]
    if (inQuotes) {
      if (char === '"' && text[i + 1] === '"') {
        current += '"'
        i++
      } else if (char === '"') {
        inQuotes = false
      } else {
        current += char
      }
    } else {
      if (char === '"') {
        inQuotes = true
      } else if (char === ",") {
        row.push(current.trim())
        current = ""
      } else if (char === "\n" || (char === "\r" && text[i + 1] === "\n")) {
        row.push(current.trim())
        current = ""
        if (row.some((cell) => cell !== "")) rows.push(row)
        row = []
        if (char === "\r") i++
      } else {
        current += char
      }
    }
  }
  row.push(current.trim())
  if (row.some((cell) => cell !== "")) rows.push(row)

  return rows
}

function findUrlColumnIndex(headers: string[]): number {
  const urlPatterns = ["url", "link", "href", "website", "address", "uri"]
  const lowerHeaders = headers.map((h) => h.toLowerCase().replace(/[^a-z]/g, ""))
  for (const pattern of urlPatterns) {
    const idx = lowerHeaders.findIndex((h) => h.includes(pattern))
    if (idx !== -1) return idx
  }
  return -1
}

function isValidUrl(str: string): boolean {
  try {
    const url = new URL(str.startsWith("http") ? str : `https://${str}`)
    return url.hostname.includes(".")
  } catch {
    return false
  }
}

export function ImportCsvModal({
  open,
  onClose,
}: {
  open: boolean
  onClose: () => void
}) {
  const [file, setFile] = useState<File | null>(null)
  const [urls, setUrls] = useState<string[]>([])
  const [error, setError] = useState("")
  const [importing, setImporting] = useState(false)
  const [result, setResult] = useState<number | null>(null)
  const [dragging, setDragging] = useState(false)
  const fileRef = useRef<HTMLInputElement>(null)
  const bulkCreate = useMutation(api.bookmarks.bulkCreate)

  const reset = useCallback(() => {
    setFile(null)
    setUrls([])
    setError("")
    setImporting(false)
    setResult(null)
    if (fileRef.current) fileRef.current.value = ""
  }, [])

  const handleClose = useCallback(() => {
    reset()
    onClose()
  }, [reset, onClose])

  const handleFile = useCallback(async (f: File) => {
    setError("")
    setResult(null)
    setFile(f)

    const text = await f.text()
    const rows = parseCSV(text)
    if (rows.length < 2) {
      setError("CSV file appears empty or has no data rows.")
      return
    }

    const headers = rows[0]!
    let colIdx = findUrlColumnIndex(headers)

    // If no header match, try to auto-detect by finding a column with URLs
    if (colIdx === -1) {
      for (let c = 0; c < headers.length; c++) {
        const sample = rows.slice(1, 6).map((r) => r[c] || "")
        if (sample.filter(isValidUrl).length >= sample.length * 0.5) {
          colIdx = c
          break
        }
      }
    }

    if (colIdx === -1) {
      setError("Could not find a URL or link column in this CSV.")
      return
    }

    const extracted = rows
      .slice(1)
      .map((row) => {
        let val = (row[colIdx] || "").trim()
        if (val && !/^https?:\/\//i.test(val)) val = `https://${val}`
        return val
      })
      .filter(isValidUrl)

    const unique = [...new Set(extracted)]
    if (unique.length === 0) {
      setError("No valid URLs found in the CSV.")
      return
    }

    setUrls(unique)
  }, [])

  const handleImport = useCallback(async () => {
    if (urls.length === 0) return
    setImporting(true)
    setError("")
    try {
      const created = await bulkCreate({ urls })
      setResult(created)
    } catch {
      setError("Failed to import bookmarks. Please try again.")
    } finally {
      setImporting(false)
    }
  }, [urls, bulkCreate])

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
            onClick={handleClose}
          />
          <motion.div
            className="bg-background border-border relative z-10 w-full max-w-md overflow-hidden rounded-lg border shadow-lg"
            variants={modalVariants}
            initial="hidden"
            animate="visible"
            exit="exit"
          >
            <div className="border-border flex items-center justify-between border-b px-4 py-3">
              <span className="text-[13px] font-medium">Import from CSV</span>
              <button
                onClick={handleClose}
                className="text-muted-foreground hover:text-foreground transition-colors"
              >
                <HugeiconsIcon icon={Cancel01Icon} size={14} />
              </button>
            </div>

            <div className="flex flex-col gap-3 p-4">
              <p className="text-muted-foreground text-xs">
                Upload a CSV file with a URL or link column. All valid URLs will be imported as bookmarks.
              </p>

              <label
                htmlFor="csv-upload"
                className={`flex cursor-pointer flex-col items-center gap-1.5 rounded-md border border-dashed px-4 py-6 transition-colors ${
                  dragging
                    ? "border-foreground/50 bg-foreground/5"
                    : "border-input hover:border-foreground/30"
                }`}
                onDragOver={(e) => {
                  e.preventDefault()
                  setDragging(true)
                }}
                onDragLeave={() => setDragging(false)}
                onDrop={(e) => {
                  e.preventDefault()
                  setDragging(false)
                  const f = e.dataTransfer.files[0]
                  if (f) handleFile(f)
                }}
              >
                <span className="text-muted-foreground text-xs">
                  {file ? file.name : "Drop a CSV file here or click to select"}
                </span>
                <input
                  ref={fileRef}
                  id="csv-upload"
                  type="file"
                  accept=".csv,text/csv"
                  className="hidden"
                  onChange={(e) => {
                    const f = e.target.files?.[0]
                    if (f) handleFile(f)
                  }}
                />
              </label>

              {error && (
                <p className="text-destructive text-xs">{error}</p>
              )}

              {urls.length > 0 && result === null && (
                <p className="text-muted-foreground text-xs">
                  Found <span className="text-foreground font-medium">{urls.length}</span> URL{urls.length !== 1 ? "s" : ""} to import.
                </p>
              )}

              {result !== null && (
                <p className="text-xs text-green-600 dark:text-green-400">
                  Successfully imported {result} bookmark{result !== 1 ? "s" : ""}.
                </p>
              )}
            </div>

            <div className="border-border flex justify-end gap-2 border-t px-4 py-3">
              <Button type="button" variant="ghost" onClick={handleClose}>
                {result !== null ? "Done" : "Cancel"}
              </Button>
              {result === null && (
                <Button
                  onClick={handleImport}
                  disabled={urls.length === 0 || importing}
                >
                  {importing ? "Importing..." : "Import"}
                </Button>
              )}
            </div>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  )
}
