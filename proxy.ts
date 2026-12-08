import { protect } from "./lib/auth";
export const proxy = protect;
export const config = { matcher: ["/admin/:path*"] };
