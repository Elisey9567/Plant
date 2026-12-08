import Link from "next/link";
import { doc } from "../lib/docs";
export default async function Home() {
  const [heading, description] = (await doc("README"))
    .trim()
    .split(/\r?\n\s*\r?\n/);
  return (
    <main>
      <h1>{heading.replace(/^# /, "")}</h1>
      <p>{description}</p>
      <Link href="/admin">Панель проекта</Link>
    </main>
  );
}
