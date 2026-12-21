"use client";
import { useEffect, useState, type ReactNode } from "react";
import Publication from "./publication";
import "./dispatch.css";
const goals = {
  VK: "https://vk.ru/followthe_white_rabbit",
  Instagram:
    "https://www.instagram.com/looking_for_the_harmony?utm_source=ig_web_button_share_sheet&knvt=ZDNlZDc0MzIxNw==",
};
const formats = ["До / после", "Разбор", "Эксперимент"];
const examples = [
  ["10:00", "Один промпт вместо пяти вкладок", "Один промпт", "Разбор"],
  ["12:30", "Лендинг из голосовой заметки", "Из голоса в сайт", "До / после"],
  ["15:00", "Сколько задач закроет один агент?", "Один агент", "Эксперимент"],
  ["18:30", "Собираю приложение за минуту", "За минуту", "Эксперимент"],
  ["20:00", "Три ошибки в первом промпте", "Три ошибки", "Разбор"],
  ["21:30", "От скетча до рабочего экрана", "До / после", "До / после"],
];
type Goal = keyof typeof goals | "";
type Item = { target: Goal; ready: boolean };
const defaults: Item[] = examples.map((_, i) => ({
  target: i === 3 ? "" : i % 2 ? "VK" : "Instagram",
  ready: i !== 3,
}));
const status = (i: number, item: Item) =>
  i < 3 ? "Вышел" : item.ready ? "Готов" : "На проверке";
const tabs = [
  "Выпуски",
  "Форматы и референсы",
  "Что повторить",
  "Журнал",
  "Публикация",
];
function Cover({ i, playing = false }: { i: number; playing?: boolean }) {
  return (
    <div
      aria-hidden="true"
      className={"cover theme" + i + (playing ? " playing" : "")}
    >
      <div className="stripes" />
      <span>{examples[i][2]}</span>
    </div>
  );
}
export default function Dispatch({ children }: { children: ReactNode }) {
  const [tab, setTab] = useState(0),
    [filter, setFilter] = useState("Все"),
    [index, setIndex] = useState(3),
    [items, setItems] = useState(defaults),
    [query, setQuery] = useState(""),
    [playing, setPlaying] = useState(false),
    [format, setFormat] = useState(""),
    [storageError, setStorageError] = useState(false);
  useEffect(() => {
    function restore() {
      try {
        const data = JSON.parse(
          localStorage.getItem("plant-dispatch-v1") || "null",
        );
        if (
          Array.isArray(data) &&
          data.length === defaults.length &&
          data.every(
            (x) =>
              x &&
              ["", "VK", "Instagram"].includes(x.target) &&
              typeof x.ready === "boolean",
          )
        )
          setItems(data);
      } catch {}
    }
    const timer = window.setTimeout(restore, 0);
    window.addEventListener("storage", restore);
    return () => {
      window.clearTimeout(timer);
      window.removeEventListener("storage", restore);
    };
  }, []);
  useEffect(() => {
    if (playing) {
      const timer = setTimeout(() => setPlaying(false), 3000);
      return () => clearTimeout(timer);
    }
  }, [playing]);
  function update(change: Partial<Item>) {
    const data = items.map((x, i) => (i === index ? { ...x, ...change } : x));
    setItems(data);
    try {
      localStorage.setItem("plant-dispatch-v1", JSON.stringify(data));
      setStorageError(false);
    } catch {
      setStorageError(true);
    }
  }
  function select(i: number) {
    setIndex(i);
    setPlaying(false);
  }
  function showFormat(f: string) {
    setFormat(f);
    setFilter("Все");
    setQuery("");
    setTab(0);
  }
  const selected = examples[index],
    item = items[index],
    goal = item.target;
  const visible = examples
    .map((_, i) => i)
    .filter(
      (i) =>
        (filter === "Все" || status(i, items[i]) === filter) &&
        (!format || examples[i][3] === format) &&
        examples[i][1].toLowerCase().includes(query.toLowerCase()),
    );
  return (
    <div className="factory">
      <header className="mast">
        <b>
          <em>▥</em> ЗАВОД
        </b>
        <span>Диспетчер выпусков</span>
        <a href="/logout">Выйти ↗</a>
      </header>
      <div className="shell">
        <aside className="rail">
          <small>РАБОЧЕЕ МЕСТО</small>
          {tabs.map((name, n) => (
            <button
              key={name}
              aria-current={tab === n ? "page" : undefined}
              onClick={() => setTab(n)}
            >
              <strong>{["▤", "▦", "↗", "≡", "➤"][n]}</strong>
              {name}
            </button>
          ))}
          <div className="accounts">
            <small>ЦЕЛИ ПЕРЕХОДА</small>
            {Object.entries(goals).map(([name, url]) => (
              <a href={url} key={name} target="_blank" rel="noreferrer">
                {name} ↗
              </a>
            ))}
          </div>
        </aside>
        <main className="desk">
          <div className="headline">
            <div>
              <small>ПРОИЗВОДСТВО / {tabs[tab].toUpperCase()}</small>
              <h1>
                {
                  [
                    "Выпуски на сегодня",
                    "Форматы и референсы",
                    "Что повторить",
                    "Журнал проекта",
                    "Очередь публикации",
                  ][tab]
                }
              </h1>
            </div>
            {tab !== 4 && <span className="mode">Демо · локально</span>}
          </div>
          {tab === 0 && (
            <>
              <div className="metrics">
                {[
                  ["Все", "В очереди"],
                  ["Вышел", "Вышли"],
                  ["Готов", "Готовы"],
                  ["На проверке", "Нужно решение"],
                ].map(([key, label]) => (
                  <button
                    key={key}
                    aria-pressed={filter === key}
                    onClick={() => {
                      setFilter(key);
                      setFormat("");
                    }}
                  >
                    <small>{label}</small>
                    <b>
                      {items
                        .filter((x, i) => key === "Все" || status(i, x) === key)
                        .length.toString()
                        .padStart(2, "0")}
                    </b>
                  </button>
                ))}
              </div>
              <div className="workspace">
                <section className="box">
                  <div className="boxhead">
                    <h2>Очередь выпусков</h2>
                    <span>Instagram Reels</span>
                  </div>
                  <div className="tools">
                    <input
                      type="search"
                      aria-label="Поиск по названию"
                      placeholder="Поиск по названию…"
                      value={query}
                      onChange={(e) => setQuery(e.target.value)}
                    />
                    {format && (
                      <button onClick={() => setFormat("")}>{format} ×</button>
                    )}
                  </div>
                  <div className="rows">
                    <div className="columns rowlabels">
                      <span>Время</span>
                      <span>Ролик / площадка</span>
                      <span>Цель</span>
                      <span>Ответственный</span>
                      <span>Статус</span>
                    </div>
                    {visible.map((i) => (
                      <button
                        key={i}
                        className={
                          "columns release " + (i === index ? "selected" : "")
                        }
                        onClick={() => select(i)}
                        aria-pressed={i === index}
                      >
                        <time>{examples[i][0]}</time>
                        <span className="story">
                          <Cover i={i} />
                          <span>
                            <b>{examples[i][1]}</b>
                            <small>Instagram Reels</small>
                          </span>
                        </span>
                        <span>{items[i].target || "Выбрать"}</span>
                        <span className="assignee">Не назначен</span>
                        <span
                          className={
                            "state s" + (i < 3 ? 0 : items[i].ready ? 1 : 2)
                          }
                        >
                          {status(i, items[i])}
                        </span>
                      </button>
                    ))}
                    {!visible.length && (
                      <p className="empty">Выпусков по этому фильтру нет.</p>
                    )}
                  </div>
                </section>
                <section className="box detail">
                  <div className="boxhead">
                    <h2>Карточка выпуска</h2>
                    <time>{selected[0]}</time>
                  </div>
                  <div className="inside">
                    <div className="preview">
                      <Cover key={index} i={index} playing={playing} />
                      <button onClick={() => setPlaying(!playing)}>
                        {playing ? "■ Стоп" : "▶ Первые 3 секунды"}
                      </button>
                    </div>
                    <h3>{selected[1]}</h3>
                    <dl>
                      <dt>Формат</dt>
                      <dd>{selected[3]}</dd>
                      <dt>Площадка</dt>
                      <dd>Instagram Reels</dd>
                      <dt>Цель</dt>
                      <dd>
                        {index < 3 ? (
                          goal
                        ) : (
                          <select
                            aria-label="Цель перехода"
                            value={goal}
                            onChange={(e) =>
                              update({
                                target: e.target.value as Goal,
                                ready: false,
                              })
                            }
                          >
                            <option value="">Выбрать профиль</option>
                            {Object.keys(goals).map((k) => (
                              <option key={k}>{k}</option>
                            ))}
                          </select>
                        )}
                      </dd>
                    </dl>
                    {goal && (
                      <a href={goals[goal]} target="_blank" rel="noreferrer">
                        Открыть профиль ↗
                      </a>
                    )}
                    {index >= 3 && (
                      <button
                        className="approval"
                        disabled={!goal}
                        onClick={() => update({ ready: !item.ready })}
                      >
                        {item.ready
                          ? "Вернуть на проверку"
                          : "Одобрить на " + selected[0]}
                      </button>
                    )}
                    {index < 3 && (
                      <p>Демонстрационный выпуск · метрики отсутствуют.</p>
                    )}
                    {storageError && (
                      <p role="alert">
                        Изменения доступны только до перезагрузки.
                      </p>
                    )}
                  </div>
                </section>
              </div>
            </>
          )}
          {(tab === 1 || tab === 2) && (
            <section className="box">
              <div className="boxhead">
                <h2>
                  {tab === 1 ? "Библиотека форматов" : "Сравнение форматов"}
                </h2>
              </div>
              {formats.map((f) => (
                <div className="format" key={f}>
                  <Cover i={examples.findIndex((e) => e[3] === f)} />
                  <div>
                    <h3>{f}</h3>
                    <p>
                      {tab === 1
                        ? "Референсы ещё не добавлены"
                        : "Охват и пересылки пока не измерены"}
                    </p>
                  </div>
                  <button onClick={() => showFormat(f)}>
                    Выпуски ({examples.filter((e) => e[3] === f).length}) →
                  </button>
                </div>
              ))}
            </section>
          )}
          {tab === 4 && <Publication />}
          <div hidden={tab !== 3} className="journal box">
            {children}
          </div>
        </main>
      </div>
    </div>
  );
}
