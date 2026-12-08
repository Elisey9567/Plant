import Dispatch from "./dispatch";
import { readFile } from "node:fs/promises";
import Link from "next/link";
import Markdown from "react-markdown";
import { doc } from "../../lib/docs";
export const dynamic = "force-dynamic";
export default async function Admin() {
  const [spec, journal, status] = await Promise.all([
    doc("README"),
    doc("journal"),
    readFile(".check-result.json", "utf8")
      .then(JSON.parse)
      .catch(() => null),
  ]);
  const decisions = [
    ...journal.matchAll(/^## (\d{4}-\d\d-\d\d)[^\n]*?⚖️\s+([^·\n]+) · (.+)$/gm),
  ];
  return (
    <Dispatch>
      <section>
        <nav>
          <Link href="/">Главная</Link> · <a href="/logout">Выйти</a>
        </nav>
        <h1>Панель проекта</h1>
        <h2>Последняя проверка</h2>
        <p>
          {status ? (
            <>
              {status.result} · <time>{status.time}</time>
            </>
          ) : (
            "Проверка ещё не запускалась"
          )}
        </p>
        <h2>Решения</h2>
        <ul data-testid="decisions">
          {decisions.map(([, date, name, title]) => (
            <li key={name}>
              {date} · {name} · {title}
            </li>
          ))}
        </ul>
        <article>
          <Markdown>{spec}</Markdown>
        </article>
        <article>
          <Markdown>{journal}</Markdown>
        </article>
      </section>
    </Dispatch>
  );
}
