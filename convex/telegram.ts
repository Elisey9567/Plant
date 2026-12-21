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
