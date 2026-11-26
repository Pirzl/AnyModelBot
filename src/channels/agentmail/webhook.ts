/**
 * AgentMail 的 webhook：走 Svix 投递，三个头 svix-id / svix-timestamp / svix-signature，
 * 签名密钥就是控制台里的 webhook secret（whsec_ 开头，存在 AGENTMAIL_WEBHOOK_SECRET）。
 * 验签要用请求的原始 body：解析成 JSON 再验会失败。
 */
import { Webhook } from "svix";
import { agentMailConfig } from "./client.js";
import { inboundFromMessage, isReceivedEvent, type AgentMailInbound } from "./inbound.js";

export interface AgentMailWebhook {
  /** 重投时不变：按它去重 */
  eventId: string;
  eventType: string;
  /** message.received 才有；其他事件只给出类型 */
  reply?: AgentMailInbound;
}

export interface WebhookRequest {
  /** 原始请求体（字符串或 Buffer，未解析） */
  payload: string | Buffer;
  /** 请求头，名字不区分大小写 */
  headers: Record<string, string | string[] | undefined>;
  /** 不给时用环境里的 AGENTMAIL_WEBHOOK_SECRET */
  secret?: string;
}

/**
 * 验证并解析一个 AgentMail webhook。验不过抛错（调用方回 400，不要处理里面的信）；
 * 验过了就可以按 eventType 处理，message.received 的 reply 已经归一化好，直接回信即可。
 */
export function verifyAgentMailWebhook(req: WebhookRequest): AgentMailWebhook {
  const secret = (req.secret ?? agentMailConfig().webhookSecret).trim();
  if (!secret) throw new Error("AGENTMAIL_WEBHOOK_SECRET is not set (see .env.example)");
  const headers: Record<string, string> = {};
  for (const [name, value] of Object.entries(req.headers)) if (typeof value === "string") headers[name.toLowerCase()] = value;
  // svix 的 verify 只验签（头不对时抛 WebhookVerificationError），返回过了再自己解析原始 body
  new Webhook(secret).verify(req.payload, headers);
  const raw = typeof req.payload === "string" ? req.payload : req.payload.toString("utf8");
  const event = JSON.parse(raw) as Record<string, unknown>;
  const eventType = String(event.event_type ?? event.eventType ?? "");
  const eventId = String(event.event_id ?? event.eventId ?? "");
  const reply = isReceivedEvent(eventType) ? inboundFromMessage(event.message as Record<string, unknown> | undefined, eventId) : undefined;
  return { eventId, eventType, ...(reply ? { reply } : {}) };
}