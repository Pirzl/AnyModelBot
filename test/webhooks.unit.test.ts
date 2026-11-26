import { describe, expect, it, vi } from "vitest";
import { WEBHOOK_EVENTS, createSvixClient, emitWebhook, requireSvixKey, sendWebhook, svixApiKey, type SvixLike } from "../src/webhooks/index.js";

const env = (vars: Record<string, string>) => vars as NodeJS.ProcessEnv;

/** 假的 Svix：记下 application.getOrCreate 和 message.create 收到了什么 */
function fakeSvix(createImpl?: () => Promise<{ id: string }>) {
  const getOrCreate = vi.fn(async (app: { name: string; uid?: string | null }) => ({ id: `app_${app.uid ?? app.name}` }));
  const create = vi.fn(createImpl ?? (async () => ({ id: "msg_1" })));
  const client: SvixLike = { application: { getOrCreate }, message: { create } };
  return { client, getOrCreate, create };
}

describe("outbound webhooks (Svix)", () => {
  it("declares the key events customers subscribe to", () => {
    expect(WEBHOOK_EVENTS).toEqual(["task.created", "task.finished", "task.failed"]);
  });

  it("reads SVIX_API_KEY from the environment and refuses to invent one", () => {
    expect(svixApiKey(env({ SVIX_API_KEY: " key " }))).toBe("key");
    expect(svixApiKey(env({}))).toBe("");
    expect(() => requireSvixKey(env({}))).toThrow(/SVIX_API_KEY is not set/);
  });

  it("creates the Svix client from the key", () => {
    const client = createSvixClient("test-key");
    expect(client.message).toBeDefined();
    expect(client.application).toBeDefined();
  });

  it("sends through message.create under the bot application", async () => {
    const { client, getOrCreate, create } = fakeSvix();
    const id = await sendWebhook(client, { eventType: "task.finished", botId: "b1", eventId: "task-t_1-r_1", payload: { ok: true } });
    expect(getOrCreate).toHaveBeenCalledWith({ name: "b1", uid: "b1" });
    expect(create).toHaveBeenCalledWith("app_b1", { eventType: "task.finished", payload: { ok: true }, eventId: "task-t_1-r_1" });
    expect(id).toBe("msg_1");
  });

  it("does nothing at all without a key", async () => {
    const fetchSpy = vi.spyOn(globalThis, "fetch");
    emitWebhook({ eventType: "task.created", botId: "b1", payload: {} }, { env: env({}) });
    await new Promise((r) => setTimeout(r, 10));
    expect(fetchSpy).not.toHaveBeenCalled();
    fetchSpy.mockRestore();
  });

  it("never throws when Svix fails: the task itself must not notice", async () => {
    const { client, create } = fakeSvix(async () => {
      throw new Error("svix unreachable");
    });
    expect(() => emitWebhook({ eventType: "task.failed", botId: "b1", payload: {} }, { client })).not.toThrow();
    await new Promise((r) => setTimeout(r, 10));
    expect(create).toHaveBeenCalledTimes(1);
  });
});
