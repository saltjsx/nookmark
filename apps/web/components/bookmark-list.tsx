"use client"

import {
  useDeferredValue,
  useEffect,
  useMemo,
  useRef,
} from "react"
import { useConvexAuth, usePaginatedQuery } from "convex/react"
import { AnimatePresence } from "framer-motion"
import { api } from "@/convex/_generated/api"
import type { Doc } from "@/convex/_generated/dataModel"
import { BookmarkCard } from "./bookmark-card"
import { HugeiconsIcon } from "@hugeicons/react"
import { Bookmark02Icon } from "@hugeicons/core-free-icons"

const INITIAL_LOAD_COUNT = 50

export type BookmarkListItem = Doc<"bookmarks"> & {
  imageUrl?: string | null
  isOptimistic?: boolean
}

function matchesSearch(bookmark: BookmarkListItem, query: string) {
  const haystack = [
    bookmark.title,
    bookmark.description,
    bookmark.notes,
    bookmark.url,
  ]
    .filter(Boolean)
    .join(" ")
    .toLowerCase()

  return haystack.includes(query)
}

export function BookmarkList({
  search,
  optimisticBookmarks = [],
}: {
  search: string
  optimisticBookmarks?: BookmarkListItem[]
}) {
  const { isLoading: isConvexAuthLoading } = useConvexAuth()
  const loadMoreTriggerRef = useRef<HTMLDivElement | null>(null)
  const deferredSearch = useDeferredValue(search.trim().toLowerCase())
  const { results, status, loadMore } = usePaginatedQuery(
    api.bookmarks.listPaginated,
    {},
    { initialNumItems: INITIAL_LOAD_COUNT }
  )

  const bookmarks = useMemo(() => {
    const liveBookmarks = results as BookmarkListItem[]
    const liveUrls = new Set(liveBookmarks.map((bookmark) => bookmark.url))
    const visibleOptimisticBookmarks = optimisticBookmarks.filter(
      (bookmark) => !liveUrls.has(bookmark.url)
    )
    const mergedBookmarks = [...visibleOptimisticBookmarks, ...liveBookmarks]

    if (!deferredSearch) return mergedBookmarks

    return mergedBookmarks.filter((bookmark) =>
      matchesSearch(bookmark, deferredSearch)
    )
  }, [
    deferredSearch,
    optimisticBookmarks,
    results,
  ])

  useEffect(() => {
    if (status !== "CanLoadMore" || deferredSearch) return

    const node = loadMoreTriggerRef.current
    if (!node) return

    const observer = new IntersectionObserver(
      (entries) => {
        if (!entries[0]?.isIntersecting) return
        loadMore(INITIAL_LOAD_COUNT)
      },
      { rootMargin: "300px 0px" }
    )

    observer.observe(node)
    return () => observer.disconnect()
  }, [deferredSearch, loadMore, status])

  useEffect(() => {
    if (!deferredSearch || bookmarks.length > 0 || status !== "CanLoadMore") return
    loadMore(INITIAL_LOAD_COUNT)
  }, [bookmarks.length, deferredSearch, loadMore, status])

  const isLoading = isConvexAuthLoading || status === "LoadingFirstPage"
  const isSearchingMore =
    Boolean(deferredSearch) &&
    bookmarks.length === 0 &&
    status === "LoadingMore"

  if (isLoading || isSearchingMore) {
    return (
      <div className="divide-border divide-y">
        {Array.from({ length: 5 }).map((_, i) => (
          <div key={i} className="flex items-center gap-3 px-4 py-3">
            <div className="bg-muted size-10 animate-pulse rounded-md" />
            <div className="flex flex-1 flex-col gap-1.5">
              <div className="bg-muted h-3.5 w-48 animate-pulse rounded" />
              <div className="bg-muted h-3 w-32 animate-pulse rounded" />
            </div>
            <div className="bg-muted h-3 w-20 animate-pulse rounded" />
          </div>
        ))}
      </div>
    )
  }

  if (bookmarks.length === 0) {
    return (
      <div className="text-muted-foreground flex flex-col items-center justify-center gap-2 py-16 text-[13px]">
        <HugeiconsIcon icon={Bookmark02Icon} size={20} className="text-muted-foreground/50" />
        {search ? "No bookmarks found." : "No bookmarks yet."}
      </div>
    )
  }

  return (
    <>
      <div className="divide-border divide-y">
        <AnimatePresence mode="popLayout">
          {bookmarks.map((bookmark) => (
            <BookmarkCard
              key={bookmark._id}
              id={bookmark._id}
              url={bookmark.url}
              title={bookmark.title}
              description={bookmark.description}
              notes={bookmark.notes}
              favicon={bookmark.favicon}
              imageUrl={bookmark.imageUrl}
              metadataStatus={bookmark.metadataStatus}
              createdAt={bookmark.createdAt}
              isOptimistic={bookmark.isOptimistic}
            />
          ))}
        </AnimatePresence>
      </div>
      {status === "CanLoadMore" ? (
        <div ref={loadMoreTriggerRef} aria-hidden="true" className="h-8" />
      ) : null}
    </>
  )
}
