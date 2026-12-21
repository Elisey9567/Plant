import { afterEach, expect, it, vi } from "vitest";
import { checkTelegram, sendVideo } from "../convex/telegram";

const channel = "@HOW_TO_TRAIN_YOUR_LANGUAGE";
const token = "test-token";
const video = new Blob(["sample"], { type: "video/mp4" });

afterEach(() => {
  vi.unstubAllGlobals();
});

it("posts one MP4 as multipart and returns the confirmed message permalink", async () => {
  const request = vi
    .fn<typeof fetch>()
    .mockResolvedValue(Response.json({ ok: true, result: { message_id: 17 } }));
  vi.stubGlobal("fetch", request);

  expect(await sendVideo(token, channel, video)).toMatchObject({
    status: "sent",
    messageId: 17,
    link: "https://t.me/HOW_TO_TRAIN_YOUR_LANGUAGE/17",
  });
  expect(request).toHaveBeenCalledOnce();
  const [url, options] = request.mock.calls[0];
  expect(url).toBe(`https://api.telegram.org/bot${token}/sendVideo`);
  expect(options).toMatchObject({ method: "POST", redirect: "error" });
  const body = options?.body as FormData;
  expect(body.get("chat_id")).toBe(channel);
  expect(body.get("supports_streaming")).toBe("true");
  expect(body.has("caption")).toBe(false);
  const file = body.get("video") as File;
  expect(file.type).toBe("video/mp4");
  expect(await file.text()).toBe(await video.text());
});

it("records an explicit rejection without echoing Telegram's description", async () => {
  vi.stubGlobal(
    "fetch",
    vi
      .fn()
      .mockResolvedValue(
        Response.json(
          { ok: false, error_code: 403, description: token },
          { status: 403 },
        ),
      ),
  );
  const result = await sendVideo(token, channel, video);
  expect(result.status).toBe("failed");
  expect(result.detail).toContain("403");
  expect(result.detail).not.toContain(token);
});

it.each([
  ["a connection error", () => Promise.reject(new Error("URL " + token))],
  ["an unreadable reply", () => Promise.resolve(new Response("bad gateway"))],
  [
    "an invalid message id",
    () =>
      Promise.resolve(Response.json({ ok: true, result: { message_id: 0 } })),
  ],
  [
    "a server failure",
    () =>
      Promise.resolve(
        Response.json({ ok: false, error_code: 502 }, { status: 502 }),
      ),
  ],
] as const)("requires review after %s without retrying", async (_, reply) => {
  const request = vi.fn(reply);
  vi.stubGlobal("fetch", request);
  const result = await sendVideo(token, channel, video);
  expect(result.status).toBe("review");
  expect(JSON.stringify(result)).not.toContain(token);
  expect(request).toHaveBeenCalledOnce();
});

const fake = "123:test";
it.each([
  ["administrator", true, true],
  ["administrator", false, false],
  ["member", true, false],
  ["left", false, false],
] as const)(
  "checks %s with post permission %s without sending anything",
  async (status, can_post_messages, ok) => {
    const bot = { id: 123, is_bot: true, username: "demo_bot" };
    const call = vi
      .fn<typeof fetch>()
      .mockResolvedValueOnce(Response.json({ ok: true, result: bot }))
      .mockResolvedValueOnce(
        Response.json({
          ok: true,
          result: { user: bot, status, can_post_messages },
        }),
      );
    vi.stubGlobal("fetch", call);
    const result = await checkTelegram(fake, channel);
    expect(result.ok).toBe(ok);
    expect(result.detail).toContain("@demo_bot");
    expect(
      call.mock.calls.map(([url]) => String(url).split("/").pop()),
    ).toEqual(["getMe", "getChatMember"]);
    expect(JSON.parse(String(call.mock.calls[1][1]?.body))).toEqual({
      chat_id: channel,
      user_id: 123,
    });
  },
);
it("never forwards secrets or probes with missing configuration", async () => {
  const call = vi
    .fn()
    .mockRejectedValueOnce(new Error(fake))
    .mockResolvedValueOnce(new Response(fake, { status: 401 }));
  vi.stubGlobal("fetch", call);
  expect((await checkTelegram(undefined, channel)).ok).toBe(false);
  expect((await checkTelegram(fake, undefined)).ok).toBe(false);
  expect(call).not.toHaveBeenCalled();
  for (let i = 0; i < 2; i++) {
    const result = await checkTelegram(fake, channel);
    expect(result.ok).toBe(false);
    expect(result.detail).not.toContain(fake);
  }
  expect(call).toHaveBeenCalledTimes(2);
});
