import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { convexTest } from "convex-test";
import { makeFunctionReference } from "convex/server";
import schema from "../convex/schema";
import { queue } from "../convex/queueApi";
import { NextRequest } from "next/server";
import { POST } from "../app/admin/publish/route";

function setup() {
  return convexTest(schema, {
    // The test loader uses this virtual entry to locate the functions root.
    "./_generated/api.ts": () => import("../convex/queueApi"),
    "./publishQueue.ts": () => import("../convex/publishQueue"),
    "./publisher.ts": () => import("../convex/publisher"),
    "./http.ts": () => import("../convex/http"),
  });
}
const tick = makeFunctionReference<"action">("publisher:tick");
const door = "telegram" as const;
const mockSend = vi.fn();
beforeEach(() => {
  vi.stubEnv("PUBLISH_SCHEDULE_ENABLED", "true");
  vi.stubEnv("PUBLISH_ENABLED", "true");
  vi.stubEnv("TELEGRAM_BOT_TOKEN", "test-bot");
  vi.stubEnv("TELEGRAM_CHAT_ID", "@HOW_TO_TRAIN_YOUR_LANGUAGE");
  vi.stubEnv("PUBLISH_ADMIN_TOKEN", "test-admin");
  vi.stubGlobal(
    "fetch",
    mockSend
      .mockReset()
      .mockImplementation(() =>
        Response.json({ ok: true, result: { message_id: 123 } }),
      ),
  );
});
afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

async function add(t: ReturnType<typeof setup>, title: string, dueAt: number) {
  const storageId = await t.run((ctx) =>
    ctx.storage.store(new Blob(["video"], { type: "video/mp4" })),
  );
  const args = { title, storageId, dueAt, door };
  const row = await t.mutation(queue.enqueue, args);
  expect(await t.mutation(queue.enqueue, args)).toEqual(row);
  return row.id;
}
it.each([
  ["PUBLISH_SCHEDULE_ENABLED", "Расписание"],
  ["PUBLISH_ENABLED", "Общая публикация"],
  ["door", "Telegram выключен"],
  ["TELEGRAM_BOT_TOKEN", "ключ бота"],
  ["TELEGRAM_CHAT_ID", "адрес канала"],
])("blocks %s, logs the cause and preserves the job", async (key, reason) => {
  const t = setup();
  await add(t, "ролик", 1);
  if (key !== "door") await t.mutation(queue.setDoor, { door, enabled: true });
  vi.stubEnv(key, "");
  await t.action(tick, {});
  const dashboard = await t.query(queue.dashboard, { door });
  expect(dashboard.jobs.map((j) => j.status)).toEqual(["queued"]);
  expect(dashboard.runs.some((run) => run.detail.includes(reason))).toBe(true);
  expect(mockSend).not.toHaveBeenCalled();
});
it("sends only the earliest due video once even when two ticks race", async () => {
  const t = setup();
  await t.mutation(queue.setDoor, { door, enabled: true });
  await add(t, "позже", 200);
  await add(t, "будущее", Date.now() + 3600000);
  const first = await add(t, "первый", 100);
  await Promise.all([t.action(tick, {}), t.action(tick, {})]);
  expect(mockSend).toHaveBeenCalledTimes(1);
  expect(await t.run((ctx) => ctx.db.get(first))).toMatchObject({
    status: "sent",
    messageId: 123,
  });
  expect(
    (await t.query(queue.dashboard, { door })).jobs.filter(
      (j) => j.status === "queued",
    ),
  ).toHaveLength(2);
});
it("checks again after storage retrieval and releases a blocked claim", async () => {
  const t = setup();
  await t.mutation(queue.setDoor, { door, enabled: true });
  const id = await add(t, "изменение", 0);
  const job = await t.mutation(queue.claim, { door });
  await t.mutation(queue.setDoor, { door, enabled: false });
  expect(
    await t.mutation(queue.confirm, { id, claimedAt: job!.claimedAt }),
  ).toBe(false);
  expect((await t.run((ctx) => ctx.db.get(id)))?.status).toBe("queued");
});
it("waits for the scheduled time and holds unconfirmed sends for review", async () => {
  const t = setup();
  await t.mutation(queue.setDoor, { door, enabled: true });
  await add(t, "потом", Date.now() + 3600000);
  await t.action(tick, {});
  expect(mockSend).not.toHaveBeenCalled();
  const id = await add(t, "сейчас", 0);
  mockSend.mockRejectedValueOnce(new Error("network"));
  await t.action(tick, {});
  expect((await t.run((ctx) => ctx.db.get(id)))?.status).toBe("review");
});
it("authenticates both hops and never accepts a cross-site switch", async () => {
  const t = setup();
  const body = JSON.stringify({ op: "setDoor", enabled: true });
  expect((await t.fetch("/publish", { method: "POST", body })).status).toBe(
    401,
  );
  const response = await t.fetch("/publish", {
    method: "POST",
    body,
    headers: { authorization: "Bearer test-admin" },
  });
  expect(await response.json()).toMatchObject({ enabled: true });
  vi.stubEnv("ADMIN_PASSWORD", "test");
  const request = (headers: Record<string, string>) =>
    new NextRequest("https://plant.example/admin/publish", {
      method: "POST",
      headers,
      body,
    });
  expect((await POST(request({}))).status).toBe(401);
  const authorization = "Basic " + Buffer.from("admin:test").toString("base64");
  expect(
    (await POST(request({ authorization, origin: "https://other.example" })))
      .status,
  ).toBe(403);
});
it("takes an authenticated upload from Next through the Convex HTTP endpoint", async () => {
  const t = setup();
  vi.stubEnv("ADMIN_PASSWORD", "test");
  vi.stubEnv("NEXT_PUBLIC_CONVEX_URL", "https://plant-test.convex.cloud");
  vi.stubEnv("CONVEX_SITE_URL", "");
  vi.stubGlobal("fetch", async (url: URL, init: RequestInit) => {
    expect(url.href).toBe("https://plant-test.convex.site/publish");
    return t.fetch(url.pathname, init);
  });
  async function post(data: Record<string, unknown>) {
    return POST(
      new NextRequest("https://plant.example/admin/publish", {
        method: "POST",
        headers: {
          origin: "https://plant.example",
          "content-type": "application/json",
          authorization:
            "Basic " + Buffer.from("admin:test").toString("base64"),
        },
        body: JSON.stringify(data),
      }),
    );
  }
  const storageId = await t.run((ctx) =>
    ctx.storage.store(new Blob(["movie"], { type: "video/mp4" })),
  );
  const body = { op: "enqueue", title: "Урок", dueAt: 100, door, storageId };
  expect((await post({ ...body, door: "unsupported" })).status).toBe(400);
  expect((await post(body)).status).toBe(200);
  const dashboard = await (await post({ op: "dashboard" })).json();
  expect(dashboard.enabled).toBe(false);
  expect(dashboard.jobs).toMatchObject([
    { title: "Урок", status: "queued", dueAt: 100 },
  ]);
  expect(JSON.stringify(dashboard)).not.toContain("test-bot");
});
