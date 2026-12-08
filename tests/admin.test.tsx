import { existsSync } from "node:fs";
import { expect, it } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import { NextRequest } from "next/server";
import { proxy } from "../proxy";
import Admin from "../app/admin/page";
if (existsSync(".env.local")) process.loadEnvFile(".env.local");
it("redirects anonymous visitors and lists the founding decision after Basic authentication", async () => {
  const url = "http://localhost/admin",
    redirect = proxy(new NextRequest(url));
  expect(redirect.status).toBe(307);
  const login = new URL(redirect.headers.get("location")!);
  expect([login.pathname, login.searchParams.get("next")]).toEqual([
    "/login",
    "/admin",
  ]);
  const password = process.env.ADMIN_PASSWORD;
  expect(Boolean(password)).toBe(true);
  const allowed = proxy(
    new NextRequest(url, {
      headers: {
        authorization:
          "Basic " + Buffer.from("admin:" + password).toString("base64"),
      },
    }),
  );
  expect(allowed.headers.get("x-middleware-next")).toBe("1");
  const list = /<ul data-testid="decisions">([\s\S]*?)<\/ul>/.exec(
    renderToStaticMarkup(await Admin()),
  );
  expect(list?.[1]).toContain("adopt-spec-driven-company");
});
