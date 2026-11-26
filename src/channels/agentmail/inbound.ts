/**
 * AgentMail 收到的信：WebSocket 事件是 camelCase，webhook 的 JSON 是 snake_case。
 * 这里统一成一种形状，发信、回信、交给机器人处理的地方都不用管是从哪条路来的。
 */
export interface AgentMailInbound {
  /** 事件 id（重投时不变，用来去重） */
  eventId: string;
  /** 收到的那个收件箱 */
  inboxId: string;
  /** 这封信的 id：回信时用它，对方看到的是同一串邮件 */
  messageId: string;
  threadId: string;
  from: string;
  subject: string;
  /** 正文；带引用历史的原文没有单独的字段，机器人自己判断 */
  text: string;
  /** 回的是哪一封（对方回信时才有） */
  inReplyTo?: string;
}

const str = (v: unknown): string => (typeof v === "string" ? v : typeof v === "number" ? String(v) : "");

function pick(o: Record<string, unknown>, ...keys: string[]): unknown {
  for (const k of keys) {
    const v = o[k];
    if (v !== undefined && v !== null) return v;
  }
  return undefined;
}

/** 一封信 → 归一化。缺 inboxId 或 messageId 的不算（回不了信，也没法去重） */
export function inboundFromMessage(message: Record<string, unknown> | undefined, eventId = ""): AgentMailInbound | undefined {
  if (!message) return undefined;
  const inboxId = str(pick(message, "inboxId", "inbox_id"));
  const messageId = str(pick(message, "messageId", "message_id"));
  if (!inboxId || !messageId) return undefined;
  const from = pick(message, "from", "from_");
  const inReplyTo = str(pick(message, "inReplyTo", "in_reply_to"));
  return {
    eventId,
    inboxId,
    messageId,
    threadId: str(pick(message, "threadId", "thread_id")),
    from: Array.isArray(from) ? str(from[0]) : str(from),
    subject: str(pick(message, "subject")),
    text: str(pick(message, "extractedText", "extracted_text")) || str(pick(message, "text")) || str(pick(message, "preview")),
    ...(inReplyTo ? { inReplyTo } : {}),
  };
}

/** 收到信的事件名：WebSocket 的订阅和 webhook 的 event_type 都用它 */
export const AGENTMAIL_RECEIVED_EVENT = "message.received";

/** 事件是不是「收到了信」（webhook 和 WebSocket 的字段名不同，事件名一样） */
export function isReceivedEvent(eventType: string): boolean {
  return eventType === AGENTMAIL_RECEIVED_EVENT;
}