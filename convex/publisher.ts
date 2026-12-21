"use node";

import { internalActionGeneric } from "convex/server";
import { queue } from "./queueApi";
import { sendVideo } from "./telegram";

export const tick = internalActionGeneric({
  args: {},
  handler: async (ctx) => {
    const job = await ctx.runMutation(queue.claim, { door: "telegram" });
    if (!job) return;
    const { id, claimedAt, storageId } = job;
    const ticket = { id, claimedAt };
    const video = await ctx.storage.get(storageId).catch(() => null);
    if (!video) {
      await ctx.runMutation(queue.finish, {
        ...ticket,
        status: "failed",
        detail: "Не удалось прочитать видео из хранилища",
      });
      return;
    }
    // Upload retrieval can take time. Re-read all switches immediately before sending.
    if (!(await ctx.runMutation(queue.confirm, ticket))) return;
    const token = process.env.TELEGRAM_BOT_TOKEN?.trim();
    const channel = process.env.TELEGRAM_CHAT_ID?.trim();
    if (
      !token ||
      !channel ||
      process.env.PUBLISH_SCHEDULE_ENABLED !== "true" ||
      process.env.PUBLISH_ENABLED !== "true"
    ) {
      await ctx.runMutation(queue.release, ticket);
      return;
    }
    const result = await sendVideo(token, channel, video);
    await ctx.runMutation(queue.finish, { ...ticket, ...result });
  },
});
