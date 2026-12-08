import { NextRequest, NextResponse } from "next/server";
import { cookie } from "../../lib/auth";
export function GET(q: NextRequest) {
  const r = NextResponse.redirect(new URL("/", q.url));
  r.cookies.delete(cookie);
  return r;
}
