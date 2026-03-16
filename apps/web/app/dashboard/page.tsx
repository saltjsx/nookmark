"use client"

import { useEffect, useState } from "react"
import Image from "next/image"
import { useMutation } from "convex/react"
import { ClerkLoaded, ClerkLoading, UserButton } from "@clerk/nextjs"
import { Button } from "@workspace/ui/components/button"
import { AddBookmarkModal } from "@/components/add-bookmark-modal"
import { ImportCsvModal } from "@/components/import-csv-modal"
import { BookmarkList, type BookmarkListItem } from "@/components/bookmark-list"
import { api } from "@/convex/_generated/api"
import { HugeiconsIcon } from "@hugeicons/react"
import { Search01Icon, Add01Icon } from "@hugeicons/core-free-icons"

export default function DashboardPage() {
  const [modalOpen, setModalOpen] = useState(false)
  const [importOpen, setImportOpen] = useState(false)
  const [searchInput, setSearchInput] = useState("")
  const [optimisticBookmarks, setOptimisticBookmarks] = useState<
    BookmarkListItem[]
  >([])
  const createBookmark = useMutation(api.bookmarks.create)

  useEffect(() => {
    function onKeyDown(e: KeyboardEvent) {
      if (e.key === "n" && !e.metaKey && !e.ctrlKey && !e.altKey) {
        const tag = (e.target as HTMLElement)?.tagName
        if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT") return
        if ((e.target as HTMLElement)?.isContentEditable) return
        e.preventDefault()
        setModalOpen(true)
      }
    }
    window.addEventListener("keydown", onKeyDown)
    return () => window.removeEventListener("keydown", onKeyDown)
  }, [])

  async function handleCreateBookmark({
    url,
    notes,
  }: {
    url: string
    notes?: string
  }) {
    const now = Date.now()
    const optimisticId = `optimistic:${now}:${Math.random().toString(36).slice(2)}`
    const hostname = new URL(url).hostname.replace(/^www\./, "")

    const optimisticBookmark: BookmarkListItem = {
      _id: optimisticId as BookmarkListItem["_id"],
      _creationTime: now,
      userId: "optimistic",
      url,
      title: hostname,
      description: undefined,
      favicon: undefined,
      image: undefined,
      imageUrl: null,
      notes,
      metadataStatus: "pending",
      createdAt: now,
      isOptimistic: true,
    }

    setOptimisticBookmarks((current) => [optimisticBookmark, ...current])

    try {
      await createBookmark({ url, title: hostname, notes })
      window.setTimeout(() => {
        setOptimisticBookmarks((current) =>
          current.filter((bookmark) => bookmark._id !== optimisticId)
        )
      }, 3000)
    } catch (error) {
      setOptimisticBookmarks((current) =>
        current.filter((bookmark) => bookmark._id !== optimisticId)
      )
      throw error
    }
  }

  return (
    <div className="flex min-h-svh flex-col">
      <header className="border-border flex items-center justify-between border-b px-4 py-2.5">
        <div className="flex items-center gap-2">
          <Image src="/nookmark.png" alt="nookmark" width={20} height={20} />
          <span className="text-[13px] font-medium">nookmark</span>
        </div>
        <div className="flex size-8 items-center justify-center">
          <ClerkLoading>
            <div className="bg-muted size-8 animate-pulse rounded-full" />
          </ClerkLoading>
          <ClerkLoaded>
            <UserButton>
              <UserButton.MenuItems>
                <UserButton.Action
                  label="Import CSV"
                  labelIcon={<HugeiconsIcon icon={Add01Icon} size={14} />}
                  onClick={() => setImportOpen(true)}
                />
              </UserButton.MenuItems>
            </UserButton>
          </ClerkLoaded>
        </div>
      </header>

      <div className="mx-auto flex w-full max-w-3xl flex-1 flex-col px-4 py-6">
        <div className="flex items-center gap-2">
          <div className="relative flex-1">
            <HugeiconsIcon
              icon={Search01Icon}
              size={14}
              className="text-muted-foreground absolute left-2.5 top-1/2 -translate-y-1/2"
            />
            <input
              type="text"
              placeholder="Search bookmarks..."
              value={searchInput}
              onChange={(e) => setSearchInput(e.target.value)}
              className="border-input bg-background text-foreground placeholder:text-muted-foreground h-8 w-full rounded-md border py-1.5 pl-8 pr-3 text-[13px] outline-none transition-colors focus:border-foreground/30"
            />
          </div>
          <Button onClick={() => setModalOpen(true)} size="lg">
            <HugeiconsIcon icon={Add01Icon} size={14} />
            Add
          </Button>
        </div>

        <div className="border-border mt-4 overflow-hidden rounded-lg border">
          <BookmarkList
            search={searchInput}
            optimisticBookmarks={optimisticBookmarks}
          />
        </div>
      </div>

      <AddBookmarkModal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        onCreate={handleCreateBookmark}
      />

      <ImportCsvModal
        open={importOpen}
        onClose={() => setImportOpen(false)}
      />
    </div>
  )
}
