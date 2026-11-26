/**
 * 出站 webhook：把项目里的关键事件（任务建好、任务跑完 / 失败）发给客户自己的端点。
 *
 * 投递走 Svix：签名按 Standard Webhooks 规范（svix-id / svix-timestamp / svix-signature），
 * 重试和投递日志都在 Svix 那边，这里只负责 message.create。
 * 每个机器人在 Svix 里是一个 application（uid = botId），客户在控制台给它加 endpoint、按 eventType 订阅。
 * 密钥只从环境变量读（SVIX_API_KEY），不写进数据目录，也不出现在提示词里。
 */
import { Svix } from "svix";
import { logger } from "../log.js";

const log = logger("webhooks");

/** 事件名：客户端按它订阅（Svix 控制台里也要有同名的事件类型） */
export const WEBHOOK_EVENTS = ["task.created", "task.finished", "task.failed"] as const;
export type WebhookEventType = (typeof WEBHOOK_EVENTS)[number];

export interface WebhookEvent {
  eventType: WebhookEventType;
  /** 事件属于哪个机器人（= Svix 的 application uid） */
  botId: string;
  /** 同一个事件重发时用它去重（Svix 24 小时内按它判重；不能带「.」） */
  eventId?: string;
  /** 发出去的 JSON 正文 */
  payload: Record<string, unknown>;
}

/** 这里用到的 Svix 接口：测试注入假的；真的 Svix 客户端结构上就是它 */
export interface SvixLike {
  application: { getOrCreate(applicationIn: { name: string; uid?: string | null }): Promise<{ id: string }> };
  message: { create(appId: string, messageIn: { eventType: string; payload: unknown; eventId?: string | null }): Promise<{ id: string }> };
}

const envValue = (env: NodeJS.ProcessEnv, name: string) => (env[name] ?? "").trim();

/** SVIX_API_KEY 在 .env.example 里，默认为空 */
export function svixApiKey(env: NodeJS.ProcessEnv = process.env): string {
  return envValue(env, "SVIX_API_KEY");
}

/** 没有 key 时明确报出来，不去猜别的来源 */
export function requireSvixKey(env: NodeJS.ProcessEnv = process.env): string {
  const key = svixApiKey(env);
  if (!key) throw new Error("SVIX_API_KEY is not set (see .env.example)");
  return key;
}

export function createSvixClient(apiKey = requireSvixKey()): Svix {
  return new Svix(apiKey);
}

/**
 * 发一条消息：先 getOrCreate 这个机器人的 application（客户先加 endpoint 也行、后加也行），
 * 再 message.create 交给 Svix 投递；Svix 收下就返回消息 id，之后的重试、投递日志都归它。
 */
export async function sendWebhook(client: SvixLike, event: WebhookEvent): Promise<string> {
  const app = await client.application.getOrCreate({ name: event.botId, uid: event.botId });
  const msg = await client.message.create(app.id, {
    eventType: event.eventType,
    payload: event.payload,
    ...(event.eventId ? { eventId: event.eventId } : {}),
  });
  log.info("webhook sent to svix", { event: event.eventType, bot: event.botId, app: app.id, message: msg.id });
  return msg.id;
}

/**
 * 发了就不等：没配 SVIX_API_KEY 就什么都不做（默认），失败只记日志——
 * webhook 出问题不能影响任务本身。client / env 只给测试注入用。
 */
export function emitWebhook(event: WebhookEvent, opts: { client?: SvixLike; env?: NodeJS.ProcessEnv } = {}): void {
  let client = opts.client;
  if (!client) {
    const key = svixApiKey(opts.env);
    if (!key) return;
    client = createSvixClient(key);
  }
  void sendWebhook(client, event).catch((e: Error) => log.warn("webhook send failed", { event: event.eventType, bot: event.botId, message: e.message.slice(0, 300) }));
}