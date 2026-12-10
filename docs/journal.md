# Journal

Decisions and why. Append-only, newest entries first. A decision gets a stable name after the ⚖️ sign and three fields: decided, rejected, owner's words. Thinking that is not a decision goes in as a plain entry with a date and the author.

## 2026-12-11 00:09 · Codex · ⚖️ production-statuses · Четыре статуса производства

**Decided.** Статусов производства четыре — идея, сборка, очередь, вышло.

**Rejected.** Пятый статус «черновик».

**Owner's words.** «Запиши в docs/journal.md решение по форме из AGENTS.md: статусов производства четыре — идея, сборка, очередь, вышло.»

## 2026-12-08 · Codex · ⚖️ release-dispatch · Очередь выпусков открывается первой

**Decided.** Стартовый экран — очередь, цели перехода — профили Instagram и VK. Журнал доступен из меню.

**Rejected.** Технический журнал как стартовый экран отвлекает от управления выпусками.

**Owner's words.** «Стартовый экран делай по рауту /admin».

## 2026-12-08 13:04 · Codex · ⚖️ convex-local-first · Подключение базы остаётся за владельцем

**Decided.** Установлены клиент Convex и пустая схема. Без URL приложение работает локально. Когда понадобится база, владелец запускает `npx convex dev` в папке main и входит в свой аккаунт.

**Rejected.** Автоматический вход и облачное развёртывание при первой настройке. Выбор аккаунта и предоставление доступа делает владелец.

**Owner's words.** "Do not run the Convex login: it creates a cloud deployment on the human's account, and that is an access decision."

## 2026-12-08 13:00 · Codex · ⚖️ adopt-spec-driven-company · The truth lives in docs, agents execute, status is visible

**Decided.** This project runs as a Spec-Driven Company. Rules live in `AGENTS.md`. The truth lives in `docs/`: this journal for decisions, `README.md` for the one-page summary, one file per zone for how things work. Agents work in branches, write the spec before the code, run the check before every commit, and stop at money, keys, personal data and anything published outside.

**Rejected.** Keeping the truth in chat history and in people's heads. It does not survive a new agent session or a new person.

**Owner's words.** "Answer in the language of this prompt."
