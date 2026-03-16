import { defineSchema, defineTable } from "convex/server"
import { v } from "convex/values"

export default defineSchema({
  bookmarks: defineTable({
    userId: v.string(),
    url: v.string(),
    title: v.string(),
    description: v.optional(v.string()),
    favicon: v.optional(v.string()),
    image: v.optional(v.id("_storage")),
    notes: v.optional(v.string()),
    metadataStatus: v.union(
      v.literal("pending"),
      v.literal("fetched"),
      v.literal("failed")
    ),
    createdAt: v.number(),
  })
    .index("by_user", ["userId"])
    .index("by_user_created", ["userId", "createdAt"])
    .searchIndex("search_bookmarks", {
      searchField: "title",
      filterFields: ["userId"],
    }),
})
