import {
  internalMutationGeneric,
  internalQueryGeneric,
  type DataModelFromSchemaDefinition,
  type MutationBuilder,
  type QueryBuilder,
  type GenericMutationCtx,
  type GenericQueryCtx,
} from "convex/server";
import { v } from "convex/values";
import schema, { door, outcome } from "./schema";

type Model = DataModelFromSchemaDefinition<typeof schema>;
type Reader = GenericQueryCtx<Model>;
type Writer = GenericMutationCtx<Model>;
const mutation: MutationBuilder<Model, "internal"> = internalMutationGeneric;
const query: QueryBuilder<Model, "internal"> = internalQueryGeneric;
const interval = 30 * 60 * 1000;

async function settings(ctx: Reader, destination: "telegram") {
  return ctx.db
    .query("publishDoors")
    .withIndex("by_door", (q) => q.eq("door", destination))
    .unique();
}

function locks(enabled: boolean) {
  const blocks: string[] = [];
  if (process.env.PUBLISH_SCHEDULE_ENABLED !== "true")
    blocks.push("Расписание выключено");
  if (process.env.PUBLISH_ENABLED !== "true")
    blocks.push("Общая публикация выключена");
  if (!enabled) blocks.push("Telegram выключен в админке");
  if (!process.env.TELEGRAM_BOT_TOKEN?.trim())
    blocks.push("Отсутствует ключ бота");
  const channel = process.env.TELEGRAM_CHAT_ID?.trim() || null;
  if (!channel || !/^@[a-zA-Z0-9_]{5,32}$/.test(channel))
    blocks.push("Проверьте адрес канала Telegram");
  return { enabled, channel, blocks };
}

async function log(
  ctx: Writer,
  destination: "telegram",
  detail: string,
  jobId?: Model["publications"]["document"]["_id"],
) {
  await ctx.db.insert("publishRuns", {
    door: destination,
    at: Date.now(),
    detail,
    jobId,
  });
}

export const dashboard = query({
  args: { door },
  handler: async (ctx, args) => {
    const config = await settings(ctx, args.door);
    const jobs = await ctx.db
      .query("publications")
      .withIndex("by_due", (q) =>
        q.eq("door", args.door).eq("status", "queued"),
      )
      .take(50);
    const latest = await ctx.db.query("publications").order("desc").take(50);
    const runs = await ctx.db
      .query("publishRuns")
      .withIndex("by_door", (q) => q.eq("door", args.door))
      .order("desc")
      .take(20);
    return {
      ...locks(config?.enabled ?? false),
      jobs: [
        ...jobs,
        ...latest.filter(
          (row) => row.door === args.door && row.status !== "queued",
        ),
      ],
      runs,
    };
  },
});

export const setDoor = mutation({
  args: { door, enabled: v.boolean() },
  handler: async (ctx, args) => {
    const config = await settings(ctx, args.door);
    if (config) await ctx.db.patch(config._id, { enabled: args.enabled });
    else await ctx.db.insert("publishDoors", args);
    await log(
      ctx,
      args.door,
      args.enabled
        ? "Telegram включён в админке"
        : "Telegram выключен в админке",
    );
  },
});

export const uploadUrl = mutation({
  args: {},
  handler: async (ctx) => ({ url: await ctx.storage.generateUploadUrl() }),
});

export const enqueue = mutation({
  args: {
    door,
    storageId: v.id("_storage"),
    title: v.string(),
    dueAt: v.number(),
  },
  handler: async (ctx, args) => {
    const title = args.title.trim();
    if (
      !title ||
      title.length > 160 ||
      !Number.isSafeInteger(args.dueAt) ||
      args.dueAt < 0 ||
      args.dueAt > 8640000000000000
    )
      throw new Error("Invalid publication");
    const existing = await ctx.db
      .query("publications")
      .withIndex("by_file", (q) =>
        q.eq("door", args.door).eq("storageId", args.storageId),
      )
      .unique();
    if (existing) {
      if (existing.dueAt !== args.dueAt || existing.title !== title)
        throw new Error("Upload already scheduled");
      return { id: existing._id };
    }
    const file = await ctx.db.system.get("_storage", args.storageId);
    if (
      !file ||
      file.contentType !== "video/mp4" ||
      file.size <= 0 ||
      file.size > 50_000_000
    )
      throw new Error("Invalid MP4");
    return {
      id: await ctx.db.insert("publications", {
        ...args,
        title,
        status: "queued",
      }),
    };
  },
});

export const claim = mutation({
  args: { door },
  handler: async (ctx, args) => {
    const now = Date.now();
    const config = await settings(ctx, args.door);
    const active = await ctx.db
      .query("publications")
      .withIndex("by_due", (q) =>
        q.eq("door", args.door).eq("status", "sending"),
      )
      .first();
    if (active && now - (active.claimedAt ?? now) >= interval) {
      const detail = "Отправка прервана. Сверьте публикацию с каналом";
      await ctx.db.patch(active._id, { status: "review", detail });
      await log(ctx, args.door, detail, active._id);
    }
    const { blocks } = locks(config?.enabled ?? false);
    if (blocks.length || !config) {
      await log(ctx, args.door, blocks.join(". "));
      return null;
    }
    if (
      (active && now - (active.claimedAt ?? now) < interval) ||
      (config.lastClaim !== undefined &&
        Math.floor(config.lastClaim / interval) === Math.floor(now / interval))
    )
      return null;
    const job = await ctx.db
      .query("publications")
      .withIndex("by_due", (q) =>
        q.eq("door", args.door).eq("status", "queued").lte("dueAt", now),
      )
      .first();
    if (!job) {
      await log(ctx, args.door, "Нет роликов к отправке");
      return null;
    }
    await ctx.db.patch(config._id, { lastClaim: now });
    await ctx.db.patch(job._id, { status: "sending", claimedAt: now });
    await log(ctx, args.door, "Начата отправка · " + job.title, job._id);
    return { id: job._id, storageId: job.storageId, claimedAt: now };
  },
});

const ticket = { id: v.id("publications"), claimedAt: v.number() };
export const confirm = mutation({
  args: ticket,
  handler: async (ctx, args) => {
    const job = await ctx.db.get(args.id);
    if (!job || job.status !== "sending" || job.claimedAt !== args.claimedAt)
      return false;
    const config = await settings(ctx, job.door);
    const { blocks } = locks(config?.enabled ?? false);
    if (!blocks.length) return true;
    const detail = blocks.join(". ");
    await ctx.db.patch(job._id, {
      status: "queued",
      claimedAt: undefined,
      detail,
    });
    await log(ctx, job.door, detail, job._id);
    return false;
  },
});

export const finish = mutation({
  args: {
    ...ticket,
    status: outcome,
    detail: v.string(),
    messageId: v.optional(v.number()),
    link: v.optional(v.string()),
  },
  handler: async (ctx, { id, claimedAt, ...result }) => {
    const job = await ctx.db.get(id);
    if (!job || job.status !== "sending" || job.claimedAt !== claimedAt) return;
    await ctx.db.patch(id, {
      ...result,
      sentAt: result.status === "sent" ? Date.now() : undefined,
    });
    await log(ctx, job.door, job.title + " · " + result.detail, id);
  },
});
export const release = mutation({
  args: ticket,
  handler: async (ctx, { id, claimedAt }) => {
    const job = await ctx.db.get(id);
    if (job?.status !== "sending" || job.claimedAt !== claimedAt) return;
    const detail = "Настройки публикации изменились во время отправки";
    await ctx.db.patch(id, { status: "queued", claimedAt: undefined, detail });
    await log(ctx, job.door, detail, id);
  },
});
