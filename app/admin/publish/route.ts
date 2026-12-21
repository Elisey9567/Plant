import { NextRequest, NextResponse } from "next/server";
import { protect } from "../../../lib/auth";

function failure(status: number, error: string) {
  return NextResponse.json({ error }, { status });
}

export async function POST(request: NextRequest) {
  const auth = protect(request);
  if (!auth.ok) return auth;
  const origin = request.headers.get("origin");
  if (origin && origin !== request.nextUrl.origin)
    return failure(403, "Запрос с другого сайта отклонён.");
  if (request.headers.get("content-type")?.split(";")[0] !== "application/json")
    return failure(415, "Ожидается JSON.");
  const token = process.env.PUBLISH_ADMIN_TOKEN;
  const cloud = process.env.NEXT_PUBLIC_CONVEX_URL;
  const site =
    process.env.CONVEX_SITE_URL ||
    cloud?.replace(/\.convex\.cloud\/?$/, ".convex.site");
  if (!site || !token?.trim())
    return failure(
      503,
      "Подключите Convex и задайте PUBLISH_ADMIN_TOKEN для очереди.",
    );
  try {
    const result = await fetch(new URL("/publish", site), {
      method: "POST",
      redirect: "error",
      cache: "no-store",
      headers: {
        Authorization: "Bearer " + token,
        "Content-Type": "application/json",
      },
      body: await request.text(),
    });
    if (result.status === 400)
      return failure(400, "Проверьте параметры ролика и время публикации.");
    if (!result.ok) throw new Error();
    return NextResponse.json(await result.json());
  } catch {
    return failure(
      503,
      "Очередь недоступна. Проверьте подключение и настройки Convex.",
    );
  }
}
