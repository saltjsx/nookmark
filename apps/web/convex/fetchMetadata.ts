"use node"

import { v } from "convex/values"
import type { Id } from "./_generated/dataModel"
import { internalAction } from "./_generated/server"
import { internal } from "./_generated/api"

function extractMeta(html: string) {
  const get = (property: string): string | undefined => {
    const regex = new RegExp(
      `<meta[^>]*(?:property|name)=["']${property}["'][^>]*content=["']([^"']*)["']|<meta[^>]*content=["']([^"']*)["'][^>]*(?:property|name)=["']${property}["']`,
      "i"
    )
    const match = html.match(regex)
    return match?.[1] ?? match?.[2] ?? undefined
  }

  const titleTagMatch = html.match(/<title[^>]*>([^<]*)<\/title>/i)

  return {
    title: get("og:title") ?? titleTagMatch?.[1]?.trim() ?? "",
    description: get("og:description") ?? get("description"),
    ogImage: get("og:image"),
  }
}

function extractFavicon(html: string, baseUrl: string): string | undefined {
  const match = html.match(
    /<link[^>]*rel=["'](?:shortcut )?icon["'][^>]*href=["']([^"']*)["']/i
  )
  if (!match?.[1]) return `${new URL(baseUrl).origin}/favicon.ico`
  try {
    return new URL(match[1], baseUrl).href
  } catch {
    return undefined
  }
}

async function fetchImageBlob(url: string) {
  const response = await globalThis.fetch(url, {
    signal: AbortSignal.timeout(10000),
  })
  if (!response.ok) return
  return await response.blob()
}

async function captureScreenshot(url: string) {
  const accessKey = process.env.SCREENSHOTONE_ACCESS_KEY
  if (!accessKey) return

  const endpoint = new URL(
    process.env.SCREENSHOTONE_BASE_URL ?? "https://api.screenshotone.com/take"
  )
  endpoint.searchParams.set("access_key", accessKey)
  endpoint.searchParams.set("url", url)
  endpoint.searchParams.set("format", "png")
  endpoint.searchParams.set("viewport_width", "1200")
  endpoint.searchParams.set("viewport_height", "630")
  endpoint.searchParams.set("image_width", "1200")
  endpoint.searchParams.set("image_height", "630")
  endpoint.searchParams.set("device_scale_factor", "1")
  endpoint.searchParams.set("block_cookie_banners", "true")
  endpoint.searchParams.set("block_chats", "true")
  endpoint.searchParams.set("block_banners_by_heuristics", "true")

  const response = await globalThis.fetch(endpoint, {
    signal: AbortSignal.timeout(20000),
  })

  if (!response.ok) return
  return await response.blob()
}

export const fetch = internalAction({
  args: {
    bookmarkId: v.id("bookmarks"),
    url: v.string(),
  },
  handler: async (ctx, args) => {
    try {
      const controller = new AbortController()
      const timeout = setTimeout(() => controller.abort(), 10000)

      const response = await globalThis.fetch(args.url, {
        signal: controller.signal,
        headers: {
          "User-Agent":
            "Mozilla/5.0 (compatible; Nookmark/1.0; +https://nookmark.app)",
        },
      })
      clearTimeout(timeout)

      const html = await response.text()
      const meta = extractMeta(html)
      const favicon = extractFavicon(html, args.url)

      let imageStorageId: Id<"_storage"> | undefined
      if (meta.ogImage) {
        try {
          const imgUrl = new URL(meta.ogImage, args.url).href
          const blob = await fetchImageBlob(imgUrl)
          if (blob) {
            imageStorageId = await ctx.storage.store(blob)
          }
        } catch {
          // Failed to fetch image, continue without it
        }
      }

      if (!imageStorageId) {
        try {
          const screenshot = await captureScreenshot(args.url)
          if (screenshot) {
            imageStorageId = await ctx.storage.store(screenshot)
          }
        } catch {
          // Failed to capture screenshot, continue without it
        }
      }

      await ctx.runMutation(internal.bookmarks.updateMetadata, {
        bookmarkId: args.bookmarkId,
        title: meta.title || new URL(args.url).hostname,
        description: meta.description,
        favicon,
        image: imageStorageId,
        status: "fetched",
      })
    } catch {
      await ctx.runMutation(internal.bookmarks.updateMetadata, {
        bookmarkId: args.bookmarkId,
        title: new URL(args.url).hostname,
        status: "failed",
      })
    }
  },
})
