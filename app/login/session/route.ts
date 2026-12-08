import { NextRequest, NextResponse } from "next/server";
import { closed, equal, nextPath, session } from "../../../lib/auth";
export async function POST(q: NextRequest) {
  const p = process.env.ADMIN_PASSWORD;
  if (!p) return closed();
  const data = await q.formData(),
    next = nextPath(data.get("next"));
  if (!equal(String(data.get("password") || ""), p)) {
    const url = new URL("/login", q.url);
    url.searchParams.set("next", next);
    url.searchParams.set("error", "1");
    return NextResponse.redirect(url, 303);
  }
  const r = NextResponse.redirect(new URL(next, q.url), 303);
  session(r, q, p);
  return r;
}
