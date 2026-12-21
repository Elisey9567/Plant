export type TelegramResult = {
  status: "sent" | "failed" | "review";
  detail: string;
  link?: string;
  messageId?: number;
};

const unconfirmed: TelegramResult = {
  status: "review",
  detail: "Telegram не подтвердил отправку. Проверьте публикацию в канале.",
};

export async function sendVideo(
  token: string,
  channel: string,
  video: Blob,
): Promise<TelegramResult> {
  const body = new FormData();
  body.append("chat_id", channel);
  body.append("video", video, "reel.mp4");
  body.append("supports_streaming", "true");

  try {
    const response = await fetch(
      `https://api.telegram.org/bot${token}/sendVideo`,
      { method: "POST", body, redirect: "error" },
    );
    const result = await response.json();
    const messageId = result?.result?.message_id;
    if (
      response.ok &&
      result?.ok === true &&
      Number.isSafeInteger(messageId) &&
      messageId > 0
    ) {
      return {
        status: "sent",
        detail: "Ролик опубликован в Telegram.",
        messageId,
        ...(/^@[a-zA-Z0-9_]+$/.test(channel)
          ? { link: `https://t.me/${channel.slice(1)}/${messageId}` }
          : {}),
      };
    }

    const code = result?.error_code;
    if (
      result?.ok === false &&
      Number.isInteger(code) &&
      code >= 400 &&
      code < 500 &&
      response.status < 500
    ) {
      return {
        status: "failed",
        detail: `Telegram отклонил публикацию (код ${code}).`,
      };
    }
    return unconfirmed;
  } catch {
    // Network errors may include the bot URL and the message may already be live.
    return unconfirmed;
  }
}

export async function checkTelegram(token?: string, channel?: string) {
  const fail = (detail: string) => ({ ok: false, detail });
  if (!token) return fail("Добавьте ключ бота в Convex.");
  if (!channel) return fail("Укажите канал в TELEGRAM_CHAT_ID в Convex.");
  if (!/^\d+:[A-Za-z0-9_-]+$/.test(token))
    return fail("Проверьте формат ключа бота в Convex.");
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 12000);
  async function query(method: "getMe" | "getChatMember", body: object) {
    const response = await fetch(
      `https://api.telegram.org/bot${token}/${method}`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
        redirect: "error",
        signal: controller.signal,
      },
    );
    if (response.status === 401 || response.status === 404)
      return { error: "Telegram отклонил ключ. Проверьте его в Convex." };
    if (method === "getChatMember" && [400, 403].includes(response.status))
      return {
        error: `Нет доступа к ${channel}. Проверьте адрес канала и добавьте бота в администраторы.`,
      };
    if (!response.ok) throw new Error();
    const data = await response.json();
    if (data?.ok !== true || !data.result) throw new Error();
    return { result: data.result };
  }
  try {
    const me = await query("getMe", {});
    if (me.error) return fail(me.error);
    const bot = me.result;
    if (bot.is_bot !== true || !Number.isSafeInteger(bot.id) || !bot.username)
      throw new Error();
    const member = await query("getChatMember", {
      chat_id: channel,
      user_id: bot.id,
    });
    const who = "@" + bot.username;
    if (member.error) return fail(who + " · " + member.error);
    const rights = member.result;
    if (rights.user?.id !== bot.id || !rights.status) throw new Error();
    if (rights.status !== "administrator")
      return fail(
        `Добавьте ${who} в администраторы канала ${channel} с правом публикации.`,
      );
    if (rights.can_post_messages !== true)
      return fail(
        `Разрешите ${who} публиковать сообщения в настройках администраторов ${channel}.`,
      );
    return {
      ok: true,
      detail: `${who} может публиковать сообщения в ${channel}. Настройки публикации не изменились.`,
    };
  } catch {
    return fail(
      "Не удалось получить ответ Telegram. Повторите проверку позже.",
    );
  } finally {
    clearTimeout(timer);
  }
}
