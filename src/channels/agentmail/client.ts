/**
 * AgentMail：这个机器人自己的邮箱。建收件箱、发信、在同一串邮件里回信，以及用 WebSocket 收信（不用公网地址）。
 * 凭据只从环境变量读（AGENTMAIL_API_KEY），不写进数据目录，也不出现在提示词里。
 */
import { AgentMailClient } from "agentmail";
import { logger } from "../../log.js";
import { AGENTMAIL_RECEIVED_EVENT, isReceivedEvent, inboundFromMessage, type AgentMailInbound } from "./inbound.js";

const log = logger("agentmail");

/**
 * 收件箱的 clientId：AgentMail 对同一个 clientId 总是返回同一个收件箱，所以每次启动直接 ensure 就行，
 * 不用另外把 inbox id 存起来。换了机器人、想换一个地址时才改这里。
 */
export const AGENTMAIL_INBOX_CLIENT_ID = "anymodelbot-inbox-v1";
/** 这个邮箱对外显示的名字 */
export const AGENTMAIL_DISPLAY_NAME = "anymodel bot";

export interface AgentMailConfig {
  apiKey: string;
  /** 只在收 webhook 时用；用 WebSocket 收信时不需要 */
  webhookSecret: string;
}

const envValue = (env: NodeJS.ProcessEnv, name: string) => (env[name] ?? "").trim();

/** AgentMail 的凭据：两个变量都在 .env.example 里，默认为空 */
export function agentMailConfig(env: NodeJS.ProcessEnv = process.env): AgentMailConfig {
  return { apiKey: envValue(env, "AGENTMAIL_API_KEY"), webhookSecret: envValue(env, "AGENTMAIL_WEBHOOK_SECRET") };
}

/** 没有 API Key 时明确报出来，不去猜别的来源 */
export function requireAgentMailKey(env: NodeJS.ProcessEnv = process.env): string {
  const key = agentMailConfig(env).apiKey;
  if (!key) throw new Error("AGENTMAIL_API_KEY is not set (see .env.example)");
  return key;
}

export function createAgentMailClient(apiKey = requireAgentMailKey()): AgentMailClient {
  return new AgentMailClient({ apiKey });
}

export interface AgentMailInbox {
  /** 发信、回信、订阅收信都用它（形如 xxx@agentmail.to） */
  inboxId: string;
  email: string;
}

/** 拿到这个机器人自己的收件箱；第一次会建出来，之后再调返回同一个 */
export async function ensureInbox(
  client: AgentMailClient,
  o: { username?: string; displayName?: string; clientId?: string } = {},
): Promise<AgentMailInbox> {
  const inbox = await client.inboxes.create({
    clientId: o.clientId ?? AGENTMAIL_INBOX_CLIENT_ID,
    displayName: o.displayName ?? AGENTMAIL_DISPLAY_NAME,
    ...(o.username ? { username: o.username } : {}),
  });
  log.info("agentmail inbox ready", { inbox: inbox.inboxId });
  return { inboxId: inbox.inboxId, email: inbox.email };
}

export interface OutgoingEmail {
  inboxId: string;
  to: string | string[];
  subject: string;
  text: string;
  html?: string;
}

export interface SentEmail {
  messageId: string;
  threadId: string;
}

/** 从这个收件箱发一封信 */
export async function sendEmail(client: AgentMailClient, mail: OutgoingEmail): Promise<SentEmail> {
  const res = await client.inboxes.messages.send(mail.inboxId, {
    to: mail.to,
    subject: mail.subject,
    text: mail.text,
    ...(mail.html ? { html: mail.html } : {}),
  });
  log.info("agentmail message sent", { inbox: mail.inboxId, message: res.messageId });
  return { messageId: res.messageId, threadId: res.threadId };
}

/** 在原信的那串邮件里回信：收信后这样回，对方在自己的会话里看到它 */
export async function replyToEmail(client: AgentMailClient, inboxId: string, messageId: string, text: string, html?: string): Promise<SentEmail> {
  const res = await client.inboxes.messages.reply(inboxId, messageId, { text, ...(html ? { html } : {}) });
  log.info("agentmail reply sent", { inbox: inboxId, message: res.messageId });
  return { messageId: res.messageId, threadId: res.threadId };
}

export interface ReplyListener {
  /** 收到一封信（别人发来的，不是这个收件箱自己发的） */
  onReply(inbound: AgentMailInbound): void;
  onState?(state: "connected" | "closed" | "error", detail?: string): void;
  onError?(error: Error): void;
}

/**
 * 用 WebSocket 收信：不用公网地址，连上后订阅这个收件箱的 message.received。SDK 自己会重连。
 * 返回的函数用来关掉连接（进程退出前调）。
 */
export async function listenForReplies(client: AgentMailClient, inboxId: string, listener: ReplyListener): Promise<() => void> {
  const socket = await client.websockets.connect();
  // AgentMail 至少投递一次：同一个 eventId 再来一次就跳过（SDK 重连后可能重放）
  const seen = new Set<string>();
  socket.on("open", () => {
    socket.sendSubscribe({ type: "subscribe", inboxIds: [inboxId], eventTypes: [AGENTMAIL_RECEIVED_EVENT] });
    listener.onState?.("connected");
  });
  socket.on("message", (event) => {
    // 先是 subscribed（订阅确认），之后才是事件；别的类型（自己发出的信送达之类）不在这里处理
    if (event.type !== "event" || !isReceivedEvent(event.eventType)) return;
    const received = event as unknown as { eventId?: string; message?: Record<string, unknown> };
    if (received.eventId && seen.has(received.eventId)) return;
    const inbound = inboundFromMessage(received.message, received.eventId);
    if (!inbound) return;
    if (received.eventId) {
      seen.add(received.eventId);
      if (seen.size > 500) seen.delete(seen.values().next().value!);
    }
    listener.onReply(inbound);
  });
  socket.on("close", () => listener.onState?.("closed"));
  socket.on("error", (error) => {
    listener.onState?.("error", error.message);
    listener.onError?.(error);
  });
  return () => socket.close();
}