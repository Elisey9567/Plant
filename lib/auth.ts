import { createHmac, createHash, timingSafeEqual } from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
const day = 86400000;
export const cookie = "plant_session";
const hash = (v: string) => createHash("sha256").update(v).digest();
export const equal = (a: string, b: string) =>
  timingSafeEqual(hash(a), hash(b));
const sign = (v: string, p: string) =>
  createHmac("sha256", p).update(v).digest("hex");
export function session(r: NextResponse, q: NextRequest, p: string) {
  const expires = new Date(Date.now() + 90 * day),
    stamp = String(expires.getTime());
  r.cookies.set(cookie, stamp + "." + sign(stamp, p), {
    httpOnly: true,
    secure: !["localhost", "127.0.0.1", "[::1]"].includes(q.nextUrl.hostname),
    sameSite: "lax",
    path: "/",
    expires,
  });
}
export const closed = () =>
  new NextResponse("closed: set ADMIN_PASSWORD", { status: 503 });
export function nextPath(v: unknown) {
  return typeof v === "string" &&
    /^\/admin(?:[/?]|$)/.test(v) &&
    !/[\\\r\n]/.test(v)
    ? v
    : "/admin";
}
export function protect(q: NextRequest) {
  const p = process.env.ADMIN_PASSWORD;
  if (!p) return closed();
  const basic = /^Basic (\S+)$/i.exec(q.headers.get("authorization") || "");
  if (basic) {
    const raw = Buffer.from(basic[1], "base64").toString(),
      i = raw.indexOf(":");
    if (i >= 0 && equal(raw.slice(i + 1), p)) return NextResponse.next();
  }
  const token = /^(\d{13})\.([0-9a-f]{64})$/.exec(
    q.cookies.get(cookie)?.value || "",
  );
  if (token && +token[1] > Date.now() && equal(token[2], sign(token[1], p))) {
    const r = NextResponse.next();
    if (+token[1] - Date.now() <= 30 * day) session(r, q, p);
    return r;
  }
  if (q.method !== "GET") return new NextResponse(null, { status: 401 });
  const url = new URL("/login", q.url);
  url.searchParams.set("next", q.nextUrl.pathname + q.nextUrl.search);
  return NextResponse.redirect(url);
}
