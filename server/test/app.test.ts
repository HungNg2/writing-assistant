import { createHash } from "node:crypto";
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import { createApp, type LogEntry } from "../src/app.ts";
import type { Config } from "../src/config.ts";
import { type AiProvider, ProviderError, type ProviderErrorCode } from "../src/providers.ts";

const TOKEN = "laptop-token";
const PHONE = "phone-token";
const sha256 = (text: string) => createHash("sha256").update(text).digest("hex");
const provider = { id: "gemini", label: "Gemini", kind: "openai" as const, baseUrl: "https://ai.example/", model: "model-x", keyEnv: "K", key: "sk-key" };
const config = (extra: Partial<Config> = {}): Config => ({ providers: [provider], devices: { laptop: sha256(TOKEN) }, dailyLimit: 500, ...extra });

const passage = { before: "VORHER.", target: "Ich warte für dich.", after: "NACHHER." };
const correctBody = { provider: "gemini", passage };
const lookupBody = { ...correctBody, word: "warte", wordStart: 4 };
const answers = {
  corrected: { lang: "de", corrected: "Ich warte auf dich.", issues: [] },
  options: { lang: "de", options: ["Ich warte gern."], toneNoteVi: null },
  word: { lang: "de", lemma: "warten", partOfSpeech: "Verb", article: null, plural: null, definition: "bleiben", meaningVi: "chờ", usage: null, synonyms: [] },
};

let logs: LogEntry[];
let complete: ReturnType<typeof vi.fn<AiProvider["complete"]>>;
const replyWith = (value: unknown) => complete.mockResolvedValue({ value, usage: { input: 3, output: 4 } } as never);
const start = (extra?: Partial<Config>) => createApp(config(extra), new Map([["gemini", { complete } as AiProvider]]), (entry) => logs.push(entry));
const post = (app: ReturnType<typeof start>, action: string, body: unknown, token = TOKEN) =>
  app.request(`/v1/${action}`, {
    method: "POST",
    headers: { authorization: `Bearer ${token}`, "content-type": "application/json" },
    body: typeof body === "string" ? body : JSON.stringify(body),
  });

beforeEach(() => {
  logs = [];
  complete = vi.fn<AiProvider["complete"]>();
  replyWith(answers.corrected);
});
afterEach(() => vi.useRealTimers());

describe("actions", () => {
  test.each([
    ["correct", correctBody, answers.corrected],
    ["rewrite", { ...correctBody, tone: "polite" }, answers.options],
    ["lookup", lookupBody, answers.word],
  ])("%s answers with the result", async (action, body, result) => {
    replyWith(result);
    const response = await post(start(), action, body);
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual(result);
  });
  test("health needs no token", async () => {
    expect((await start().request("/health")).status).toBe(200);
  });
  test("providers gives ids and labels only", async () => {
    const response = await start().request("/v1/providers", { headers: { authorization: `Bearer ${TOKEN}` } });
    expect(await response.json()).toEqual([{ id: "gemini", label: "Gemini" }]);
  });
});

describe("access", () => {
  test.each(["", "Bearer", "Bearer wrong", `Basic ${TOKEN}`, `Bearer ${sha256(TOKEN)}`])("%j is refused before the AI is called", async (authorization) => {
    const app = start();
    for (const [path, method] of [["/v1/providers", "GET"], ["/v1/correct", "POST"]] as const) {
      const response = await app.request(path, { method, headers: { authorization }, ...(method === "POST" && { body: JSON.stringify(correctBody) }) });
      expect(response.status).toBe(401);
      expect(await response.json()).toEqual({ error: "unauthorized" });
    }
    expect(complete).not.toHaveBeenCalled();
  });
  test("removing a device locks out only that device", async () => {
    const both = { laptop: sha256(TOKEN), phone: sha256(PHONE) };
    expect((await post(start({ devices: both }), "correct", correctBody, PHONE)).status).toBe(200);
    const app = start();
    expect((await post(app, "correct", correctBody, PHONE)).status).toBe(401);
    expect((await post(app, "correct", correctBody)).status).toBe(200);
  });
  test("web pages get no CORS permission", async () => {
    const response = await start().request("/v1/correct", { method: "OPTIONS", headers: { origin: "https://evil.example", "access-control-request-method": "POST" } });
    expect(response.headers.get("access-control-allow-origin")).toBeNull();
  });
});

describe("bad requests", () => {
  test.each([
    ["broken JSON", "{", 400, "bad_request"],
    ["missing fields", {}, 400, "bad_request"],
    ["blank target", { ...correctBody, passage: { ...passage, target: " " } }, 400, "bad_request"],
    ["unknown AI", { ...correctBody, provider: "nope" }, 400, "unknown_provider"],
    ["long target", { ...correctBody, passage: { ...passage, target: "a".repeat(2001) } }, 413, "too_long"],
    ["long context", { ...correctBody, passage: { ...passage, before: "a".repeat(2000) } }, 413, "too_long"],
    ["huge body", { ...correctBody, extra: "a".repeat(100_000) }, 413, "too_long"],
  ])("%s", async (_, body, status, error) => {
    const response = await post(start({ dailyLimit: 1 }), "correct", body);
    expect(response.status).toBe(status);
    expect(await response.json()).toEqual({ error });
    expect(complete).not.toHaveBeenCalled();
  });
});

describe("limits", () => {
  test("the call after the daily limit is refused until the next day", async () => {
    vi.useFakeTimers({ now: new Date("2026-12-22T12:00:00Z"), toFake: ["Date"] });
    const app = start({ dailyLimit: 2 });
    await post(app, "correct", "{");
    const statuses = [];
    for (let i = 0; i < 3; i++) statuses.push((await post(app, "correct", correctBody)).status);
    expect(statuses).toEqual([200, 200, 429]);
    vi.setSystemTime(new Date("2026-12-23T12:00:00Z"));
    expect((await post(app, "correct", correctBody)).status).toBe(200);
  });
  test("20 seconds is the limit for both tries together", async () => {
    vi.useFakeTimers();
    complete.mockImplementationOnce(async () => {
      await new Promise((done) => setTimeout(done, 15_000));
      throw new ProviderError("bad_output");
    });
    complete.mockImplementationOnce(({ signal }) => new Promise((_, fail) => signal.addEventListener("abort", () => fail(new ProviderError("provider_timeout")))));
    let status = 0;
    const pending = Promise.resolve(post(start(), "correct", correctBody)).then((response) => (status = response.status));
    await vi.advanceTimersByTimeAsync(19_900);
    expect(status).toBe(0);
    await vi.advanceTimersByTimeAsync(200);
    await pending;
    expect(status).toBe(504);
    expect(complete).toHaveBeenCalledTimes(2);
  });
});

describe("failures and logs", () => {
  test.each<[ProviderErrorCode, number]>([
    ["provider_key", 502], ["provider_quota", 502], ["provider_failed", 502], ["bad_output", 502], ["provider_timeout", 504],
  ])("%s is HTTP %i", async (error, status) => {
    complete.mockRejectedValue(new ProviderError(error));
    const response = await post(start(), "correct", correctBody);
    expect(response.status).toBe(status);
    expect(await response.json()).toEqual({ error });
    expect(logs[0]).toMatchObject({ error, inputTokens: 0, outputTokens: 0 });
  });
  test("an unexpected error is hidden from the answer and the log", async () => {
    const print = vi.spyOn(console, "error").mockImplementation(() => {});
    complete.mockRejectedValue(new Error(`boom ${passage.target}`));
    const response = await post(start(), "correct", correctBody);
    expect(response.status).toBe(502);
    expect(await response.json()).toEqual({ error: "provider_failed" });
    expect(JSON.stringify(logs)).not.toContain("boom");
    expect(print).not.toHaveBeenCalled();
  });
  test("a log entry says who, what and how much, never the text or the token", async () => {
    replyWith(answers.word);
    await post(start(), "lookup", lookupBody);
    expect(logs).toEqual([
      { time: expect.any(String), device: "laptop", action: "lookup", provider: "gemini", inputTokens: 3, outputTokens: 4, ms: expect.any(Number) },
    ]);
    const typed = "TIPPFEHLER-PRIVAT";
    await post(start(), "lookup", { ...lookupBody, provider: typed });
    const all = JSON.stringify(logs);
    for (const secret of [passage.before, passage.target, passage.after, "warte", TOKEN, typed]) expect(all).not.toContain(secret);
  });
});
