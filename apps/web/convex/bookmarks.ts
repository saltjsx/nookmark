import { paginationOptsValidator } from "convex/server"
import { v } from "convex/values"
import { internalMutation, mutation, query } from "./_generated/server"
import { internal } from "./_generated/api"

export const list = query({
  args: {},
  handler: async (ctx) => {
    const identity = await ctx.auth.getUserIdentity()
    if (!identity) return []

    const bookmarks = await ctx.db
      .query("bookmarks")
      .withIndex("by_user_created", (q) => q.eq("userId", identity.subject))
      .order("desc")
      .collect()

    return Promise.all(
      bookmarks.map(async (bookmark) => ({
        ...bookmark,
        imageUrl: bookmark.image
          ? await ctx.storage.getUrl(bookmark.image)
          : null,
      }))
    )
  },
})

export const listPaginated = query({
  args: { paginationOpts: paginationOptsValidator },
  handler: async (ctx, args) => {
    const identity = await ctx.auth.getUserIdentity()
    if (!identity) {
      return {
        page: [],
        isDone: true,
        continueCursor: "",
      }
    }

    const bookmarks = await ctx.db
      .query("bookmarks")
      .withIndex("by_user_created", (q) => q.eq("userId", identity.subject))
      .order("desc")
      .paginate(args.paginationOpts)

    return {
      ...bookmarks,
      page: await Promise.all(
        bookmarks.page.map(async (bookmark) => ({
          ...bookmark,
          imageUrl: bookmark.image
            ? await ctx.storage.getUrl(bookmark.image)
            : null,
        }))
      ),
    }
  },
})

export const search = query({
  args: { query: v.string() },
  handler: async (ctx, args) => {
    const identity = await ctx.auth.getUserIdentity()
    if (!identity) return []

    const bookmarks = await ctx.db
      .query("bookmarks")
      .withSearchIndex("search_bookmarks", (q) =>
        q.search("title", args.query).eq("userId", identity.subject)
      )
      .collect()

    return Promise.all(
      bookmarks.map(async (bookmark) => ({
        ...bookmark,
        imageUrl: bookmark.image
          ? await ctx.storage.getUrl(bookmark.image)
          : null,
      }))
    )
  },
})

export const create = mutation({
  args: {
    url: v.string(),
    title: v.string(),
    notes: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const identity = await ctx.auth.getUserIdentity()
    if (!identity) throw new Error("Not authenticated")

    const bookmarkId = await ctx.db.insert("bookmarks", {
      userId: identity.subject,
      url: args.url,
      title: args.title,
      notes: args.notes,
      metadataStatus: "pending",
      createdAt: Date.now(),
    })

    await ctx.scheduler.runAfter(0, internal.fetchMetadata.fetch, {
      bookmarkId,
      url: args.url,
    })

    return bookmarkId
  },
})

export const update = mutation({
  args: {
    id: v.id("bookmarks"),
    title: v.optional(v.string()),
    description: v.optional(v.string()),
    notes: v.optional(v.string()),
    image: v.optional(v.id("_storage")),
  },
  handler: async (ctx, args) => {
    const identity = await ctx.auth.getUserIdentity()
    if (!identity) throw new Error("Not authenticated")

    const bookmark = await ctx.db.get(args.id)
    if (!bookmark || bookmark.userId !== identity.subject) {
      throw new Error("Not found")
    }

    const updates: Record<string, unknown> = {}
    if (args.title !== undefined) updates.title = args.title
    if (args.description !== undefined) updates.description = args.description
    if (args.notes !== undefined) updates.notes = args.notes || undefined
    if (args.image !== undefined) {
      if (bookmark.image) {
        await ctx.storage.delete(bookmark.image)
      }
      updates.image = args.image
    }

    await ctx.db.patch(args.id, updates)
  },
})

export const remove = mutation({
  args: { id: v.id("bookmarks") },
  handler: async (ctx, args) => {
    const identity = await ctx.auth.getUserIdentity()
    if (!identity) throw new Error("Not authenticated")

    const bookmark = await ctx.db.get(args.id)
    if (!bookmark || bookmark.userId !== identity.subject) {
      throw new Error("Not found")
    }

    if (bookmark.image) {
      await ctx.storage.delete(bookmark.image)
    }

    await ctx.db.delete(args.id)
  },
})

export const bulkCreate = mutation({
  args: {
    urls: v.array(v.string()),
  },
  handler: async (ctx, args) => {
    const identity = await ctx.auth.getUserIdentity()
    if (!identity) throw new Error("Not authenticated")

    const now = Date.now()
    let created = 0

    for (const url of args.urls) {
      try {
        const hostname = new URL(url).hostname.replace(/^www\./, "")
        const bookmarkId = await ctx.db.insert("bookmarks", {
          userId: identity.subject,
          url,
          title: hostname,
          metadataStatus: "pending",
          createdAt: now + created,
        })
        await ctx.scheduler.runAfter(0, internal.fetchMetadata.fetch, {
          bookmarkId,
          url,
        })
        created++
      } catch {
        // skip invalid URLs
      }
    }

    return created
  },
})

export const generateUploadUrl: any = mutation({
  handler: async (ctx) => {
    const identity = await ctx.auth.getUserIdentity()
    if (!identity) throw new Error("Not authenticated")
    return await ctx.storage.generateUploadUrl()
  },
})

export const updateMetadata = internalMutation({
  args: {
    bookmarkId: v.id("bookmarks"),
    title: v.string(),
    description: v.optional(v.string()),
    favicon: v.optional(v.string()),
    image: v.optional(v.id("_storage")),
    status: v.union(v.literal("fetched"), v.literal("failed")),
  },
  handler: async (ctx, args) => {
    const bookmark = await ctx.db.get(args.bookmarkId)
    if (!bookmark) return

    await ctx.db.patch(args.bookmarkId, {
      title: args.title,
      description: args.description,
      favicon: args.favicon,
      image: args.image,
      metadataStatus: args.status,
    })
  },
})
