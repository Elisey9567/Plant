"use client";

import { useCallback, useEffect, useState, type FormEvent } from "react";
import "./publication.css";

const statusNames = {
  queued: "В очереди",
  sending: "Отправляется",
  sent: "Опубликован",
  review: "Сверить с каналом",
  failed: "Ошибка",
};

type Dashboard = {
  enabled: boolean;
  channel: string | null;
  blocks: string[];
  jobs: {
    _id: string;
    title: string;
    dueAt: number;
    status: keyof typeof statusNames;
    detail?: string;
    link?: string;
  }[];
  runs: { _id: string; at: number; detail: string }[];
};

const dateFormat = new Intl.DateTimeFormat("ru-RU", {
  dateStyle: "short",
  timeStyle: "short",
});

async function request<T>(
  op: string,
  fields: Record<string, unknown> = {},
): Promise<T> {
  const response = await fetch("/admin/publish", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ op, ...fields }),
  });
  if (response.status === 401)
    throw new Error("Сеанс истёк. Войдите в админку снова.");
  const data = await response.json();
  if (!response.ok) throw new Error(data.error || "Ошибка сервера публикации.");
  return data;
}

async function upload(file: File): Promise<string> {
  if (
    !file.name.toLowerCase().endsWith(".mp4") ||
    !file.size ||
    file.size > 50_000_000
  )
    throw new Error("Выберите непустой MP4 до 50 МБ.");
  const { url } = await request<{ url: string }>("uploadUrl");
  const response = await fetch(url, {
    method: "POST",
    headers: { "Content-Type": "video/mp4" },
    body: file,
  });
  if (!response.ok) throw new Error("Не удалось загрузить файл в хранилище.");
  const { storageId } = await response.json();
  if (!storageId) throw new Error("Хранилище не подтвердило загрузку.");
  return storageId;
}

function getDashboard() {
  return request<Dashboard>("dashboard");
}

export default function Publication() {
  const [data, setData] = useState<Dashboard>();
  const [busy, setBusy] = useState(true);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [checking, setChecking] = useState(false);
  const [storageId, setStorageId] = useState("");

  const run = useCallback(async (task: () => Promise<Dashboard>) => {
    setError("");
    setNotice("");
    setBusy(true);
    try {
      setData(await task());
    } catch (e) {
      setError(
        e instanceof Error &&
          !(e instanceof TypeError || e instanceof SyntaxError)
          ? e.message
          : "Нет связи с очередью. Повторите попытку.",
      );
    } finally {
      setBusy(false);
    }
  }, []);

  useEffect(() => {
    const timer = window.setTimeout(() => run(getDashboard), 0);
    return () => window.clearTimeout(timer);
  }, [run]);

  async function checkConnection() {
    setChecking(true);
    setBusy(true);
    setNotice("");
    setError("");
    try {
      const result = await request<{ ok: boolean; detail: string }>(
        "checkTelegram",
      );
      if (result.ok) setNotice(result.detail);
      else setError(result.detail);
    } catch (e) {
      setError(
        e instanceof Error &&
          !(e instanceof TypeError || e instanceof SyntaxError)
          ? e.message
          : "Нет связи с сервером. Повторите проверку.",
      );
    } finally {
      setChecking(false);
      setBusy(false);
    }
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const values = new FormData(form);
    const file = values.get("file");
    const title = String(values.get("title")).trim();
    const dueAt = new Date(String(values.get("dueAt"))).getTime();
    if (!(file instanceof File) || !title || !Number.isFinite(dueAt)) {
      setError("Проверьте название, файл и время публикации.");
      return;
    }
    void run(async () => {
      const id = storageId || (await upload(file));
      setStorageId(id);
      await request("enqueue", {
        storageId: id,
        title,
        dueAt,
        door: "telegram",
      });
      setStorageId("");
      form.reset();
      setNotice("Ролик добавлен в очередь.");
      return getDashboard();
    });
  }

  return (
    <div className="publication" aria-busy={busy}>
      <section className="box">
        <div className="boxhead">
          <h2>Telegram{data?.channel && " · " + data.channel}</h2>
          <label className="pub-switch">
            <input
              type="checkbox"
              role="switch"
              aria-label="Публикация в Telegram"
              disabled={busy || !data}
              checked={data?.enabled ?? false}
              onChange={(event) => {
                const enabled = event.target.checked;
                setData(undefined);
                void run(() => request<Dashboard>("setDoor", { enabled }));
              }}
            />
            {data ? (data.enabled ? "Включено" : "Выключено") : "Нет данных"}
          </label>
        </div>
        <div className="pub-summary">
          <span>Раз в 30 минут · один ролик за запуск</span>
          <button
            type="button"
            disabled={busy || !data}
            onClick={checkConnection}
          >
            {checking ? "Проверяем…" : "Проверить подключение"}
          </button>
          <button
            type="button"
            disabled={busy}
            onClick={() => run(getDashboard)}
          >
            Обновить
          </button>
        </div>
        {data && data.blocks.length > 0 && (
          <ul className="pub-blocks">
            {data.blocks.map((block) => (
              <li key={block}>{block}</li>
            ))}
          </ul>
        )}
        {busy && !data && (
          <p className="empty" role="status">
            Загружаем очередь…
          </p>
        )}
        {notice && (
          <p className="empty" role="status">
            {notice}
          </p>
        )}
        {error && (
          <p className="empty s2" role="alert">
            {error}
          </p>
        )}
      </section>
      <section className="box">
        <div className="boxhead">
          <h2>Добавить ролик</h2>
          <span>Местное время</span>
        </div>
        <form onSubmit={submit}>
          <fieldset disabled={busy || !data} className="pub-form">
            <label>
              Файл MP4 до 50 МБ
              <input
                name="file"
                type="file"
                accept="video/mp4,.mp4"
                required
                onChange={() => setStorageId("")}
              />
            </label>
            <label>
              Название ролика
              <input name="title" type="text" required maxLength={120} />
            </label>
            <label>
              Опубликовать не раньше
              <input name="dueAt" type="datetime-local" required />
            </label>
            <button type="submit" className="approval">
              {storageId ? "Повторить постановку" : "В очередь"}
            </button>
          </fieldset>
        </form>
      </section>
      {data && (
        <>
          <section className="box">
            <div className="boxhead">
              <h2>Ролики</h2>
            </div>
            {data.jobs.length === 0 && (
              <p className="empty">В очереди пока нет роликов.</p>
            )}
            {data.jobs.map((job) => (
              <div className="pub-row" key={job._id}>
                <time>{dateFormat.format(job.dueAt)}</time>
                <div>
                  <b>{job.title}</b>
                  {job.detail && <div>{job.detail}</div>}
                </div>
                {job.link ? (
                  <a href={job.link} target="_blank" rel="noreferrer">
                    Опубликован ↗
                  </a>
                ) : (
                  <strong
                    className={
                      job.status === "review" || job.status === "failed"
                        ? "s2"
                        : "s1"
                    }
                  >
                    {statusNames[job.status]}
                  </strong>
                )}
              </div>
            ))}
          </section>
          <section className="box">
            <div className="boxhead">
              <h2>Журнал запусков</h2>
            </div>
            {data.runs.length === 0 && (
              <p className="empty">Запусков пока нет.</p>
            )}
            {data.runs.map((run) => (
              <div className="pub-row" key={run._id}>
                <time>{dateFormat.format(run.at)}</time>
                <div>{run.detail}</div>
              </div>
            ))}
          </section>
        </>
      )}
    </div>
  );
}
