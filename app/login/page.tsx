import { nextPath } from "../../lib/auth";
export default async function Login({
  searchParams,
}: {
  searchParams: Promise<{ next?: string; error?: string }>;
}) {
  const params = await searchParams;
  if (!process.env.ADMIN_PASSWORD)
    return <main>closed: set ADMIN_PASSWORD</main>;
  return (
    <main>
      <h1>Вход в панель проекта</h1>
      <form action="/login/session" method="post">
        <input type="hidden" name="next" value={nextPath(params.next)} />
        <label>
          Пароль{" "}
          <input
            type="password"
            name="password"
            required
            autoComplete="current-password"
          />
        </label>
        <button>Войти</button>
      </form>
      {params.error && <p role="alert">Неверный пароль</p>}
    </main>
  );
}
