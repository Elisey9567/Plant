import { checkTelegram } from "./telegram";
import { httpRouter, httpActionGeneric } from "convex/server";
import { queue } from "./queueApi";

const http = httpRouter();
http.route({
  path: "/publish",
  method: "POST",
  handler: httpActionGeneric(async (ctx, request) => {
    const token = process.env.PUBLISH_ADMIN_TOKEN;
    if (
      !token?.trim() ||
      request.headers.get("authorization") !== "Bearer " + token
    )
      return new Response(null, { status: 401 });
    const args = await request.json().catch(() => null);
    const door = "telegram";
    switch (args?.op) {
      case "uploadUrl":
        return Response.json(await ctx.runMutation(queue.uploadUrl, {}));
      case "enqueue": {
        if (args.door !== door) return new Response(null, { status: 400 });
        const { storageId, title, dueAt } = args;
        try {
          return Response.json(
            await ctx.runMutation(queue.enqueue, {
              door,
              storageId,
              title,
              dueAt,
            }),
          );
        } catch {
          return new Response(null, { status: 400 });
        }
      }
      case "setDoor":
        if (typeof args.enabled !== "boolean")
          return new Response(null, { status: 400 });
        await ctx.runMutation(queue.setDoor, { door, enabled: args.enabled });
        return Response.json(await ctx.runQuery(queue.dashboard, { door }));
      case "checkTelegram":
        return Response.json(
          await checkTelegram(
            process.env.TELEGRAM_BOT_TOKEN?.trim(),
            process.env.TELEGRAM_CHAT_ID?.trim(),
          ),
        );
      case "dashboard":
        return Response.json(await ctx.runQuery(queue.dashboard, { door }));
      default:
        return new Response(null, { status: 400 });
    }
  }),
});
export default http;
