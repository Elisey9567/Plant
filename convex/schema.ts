import { defineSchema, defineTable } from "convex/server";
import { v } from "convex/values";

export const door = v.literal("telegram");
export const outcome = v.union(
  v.literal("sent"),
  v.literal("failed"),
  v.literal("review"),
);
export default defineSchema({
  publications: defineTable({
    door,
    storageId: v.id("_storage"),
    title: v.string(),
    dueAt: v.number(),
    status: v.union(v.literal("queued"), v.literal("sending"), outcome),
    claimedAt: v.optional(v.number()),
    detail: v.optional(v.string()),
    messageId: v.optional(v.number()),
    link: v.optional(v.string()),
    sentAt: v.optional(v.number()),
  })
    .index("by_due", ["door", "status", "dueAt"])
    .index("by_file", ["door", "storageId"]),
  publishDoors: defineTable({
    door,
    enabled: v.boolean(),
    lastClaim: v.optional(v.number()),
  }).index("by_door", ["door"]),
  publishRuns: defineTable({
    door,
    at: v.number(),
    detail: v.string(),
    jobId: v.optional(v.id("publications")),
  }).index("by_door", ["door", "at"]),
});
