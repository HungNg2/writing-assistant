import { createServer, type IncomingHttpHeaders, type Server } from "node:http";
import type { AddressInfo } from "node:net";
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import { z } from "zod";
import { createProvider, ProviderError } from "../src/providers.ts";

type Reply = { status?: number; body: unknown } | "hang";
type Kind = "openai" | "claude";

const KEY = "sk-secret-key";
const TEXT = "Ich habe gestern Anna getroffen";
const schema = z.object({ corrected: z.string() });

let server: Server;
let reply: Reply;
let seen: { url: string; headers: IncomingHttpHeaders; body: any }[];

beforeEach(async () => {
  seen = [];
  server = createServer(async (req, res) => {
    let raw = "";
    for await (const chunk of req) raw += chunk;
    seen.push({ url: req.url ?? "", headers: req.headers, body: JSON.parse(raw) });
    if (reply === "hang") return;
    res.writeHead(reply.status ?? 200, { "content-type": "application/json" });
    res.end(JSON.stringify(reply.body));
  });
  await new Promise<void>((done) => server.listen(0, "127.0.0.1", done));
});

afterEach(() => {
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
  server.closeAllConnections();
  server.close();
});

const answer = (kind: Kind, text: string, stop?: string): Reply => ({
  body:
    kind === "openai"
      ? {
          id: "1", object: "chat.completion", created: 1, model: "m",
          choices: [{ index: 0, finish_reason: stop ?? "stop", message: { role: "assistant", content: text } }],
          usage: { prompt_tokens: 11, completion_tokens: 7, total_tokens: 18 },
        }
      : {
          id: "1", type: "message", role: "assistant", model: "m", stop_reason: stop ?? "end_turn", stop_sequence: null,
          content: [{ type: "thinking", thinking: "", signature: "s" }, { type: "text", text }],
          usage: { input_tokens: 11, output_tokens: 7 },
        },
});

const run = (kind: Kind, signal = AbortSignal.timeout(5000)) => {
  const baseUrl = `http://127.0.0.1:${(server.address() as AddressInfo).port}/`;
  const provider = createProvider({ id: "x", label: "X", kind, baseUrl, model: "model-1", keyEnv: "X_KEY", key: KEY });
  return provider.complete({ system: "Correct the text.", user: TEXT, schema, signal });
};
const failure = async (promise: Promise<unknown>): Promise<ProviderError> => {
  const error = await promise.then(() => undefined, (e: unknown) => e);
  expect(error).toBeInstanceOf(ProviderError);
  return error as ProviderError;
};

describe.each<Kind>(["openai", "claude"])("bộ kết nối %s", (kind) => {
  test("trả về kết quả và số token", async () => {
    reply = answer(kind, '{"corrected":"ok"}');
    expect(await run(kind)).toEqual({ value: { corrected: "ok" }, usage: { input: 11, output: 7 } });
  });

  test("gửi đúng model, key, lời nhắc và schema", async () => {
    reply = answer(kind, '{"corrected":"ok"}');
    await run(kind);
    const { headers, body } = seen[0]!;
    expect(headers.authorization).toBe(`Bearer ${KEY}`);
    expect(body.model).toBe("model-1");
    const sent = JSON.stringify(body);
    for (const part of ["Correct the text.", TEXT, "corrected"]) expect(sent).toContain(part);
    if (kind === "openai") {
      expect(body.response_format).toEqual({ type: "json_object" });
      expect(body.messages[0].content).toContain("JSON"); // DeepSeek requires the word
    } else expect(body.output_config).toMatchObject({ effort: "low", format: { type: "json_schema" } });
  });

  test.each([
    [401, "provider_key"],
    [403, "provider_key"],
    [402, "provider_quota"],
    [429, "provider_quota"],
    [400, "provider_failed"],
    [404, "provider_failed"],
    [500, "provider_failed"],
  ])("HTTP %i thành %s, chỉ gọi một lần", async (status, code) => {
    reply = { status, body: { error: { type: "x", message: "nope" } } };
    expect((await failure(run(kind))).code).toBe(code);
    expect(seen).toHaveLength(1);
  });

  test("signal bị hủy thành provider_timeout", async () => {
    reply = "hang";
    expect((await failure(run(kind, AbortSignal.timeout(50)))).code).toBe("provider_timeout");
  });

  test("không kết nối được thành provider_failed", async () => {
    const pending = createProvider({ id: "x", label: "X", kind, baseUrl: "http://127.0.0.1:1/", model: "m", keyEnv: "X_KEY", key: KEY });
    const call = pending.complete({ system: "s", user: TEXT, schema, signal: AbortSignal.timeout(5000) });
    expect((await failure(call)).code).toBe("provider_failed");
  });

  test.each([
    ["không phải JSON", "Hallo"],
    ["sai schema", '{"text":"ok"}'],
    ["rỗng", ""],
  ])("kết quả %s thành bad_output", async (_name, text) => {
    reply = answer(kind, text);
    expect((await failure(run(kind))).code).toBe("bad_output");
  });

  test("kết quả bị cắt giữa chừng thành bad_output, dù phần nhận được đúng schema", async () => {
    reply = answer(kind, '{"corrected":"ok"}', kind === "openai" ? "length" : "max_tokens");
    expect((await failure(run(kind))).code).toBe("bad_output");
  });

  test("AI từ chối thành provider_failed", async () => {
    reply = answer(kind, '{"corrected":"ok"}', kind === "openai" ? "content_filter" : "refusal");
    expect((await failure(run(kind))).code).toBe("provider_failed");
  });

  test("lỗi không chứa key hay nội dung gửi đi", async () => {
    const replies: Reply[] = [{ status: 400, body: { error: { message: `bad: ${TEXT} ${KEY}` } } }, answer(kind, `{"text":"${TEXT}"}`)];
    for (const r of replies) {
      reply = r;
      const error = await failure(run(kind));
      const everything = [error.message, error.stack, JSON.stringify(error), String(error.cause)].join("\n");
      expect(everything).not.toContain(TEXT);
      expect(everything).not.toContain(KEY);
    }
  });

  test("không in nội dung ra log kể cả khi bật log của SDK", async () => {
    vi.stubEnv("OPENAI_LOG", "debug");
    vi.stubEnv("ANTHROPIC_LOG", "debug");
    const spies = (["debug", "info", "log", "warn", "error"] as const).map((m) => vi.spyOn(console, m).mockImplementation(() => {}));
    reply = answer(kind, '{"corrected":"ok"}');
    await run(kind);
    for (const spy of spies) expect(spy).not.toHaveBeenCalled();
  });
});

test("Gemini báo key sai bằng HTTP 400 trong một mảng", async () => {
  // Copied from a real reply of generativelanguage.googleapis.com on 2026-12-22.
  reply = { status: 400, body: [{ error: { code: 400, message: "Please pass a valid API key", status: "INVALID_ARGUMENT" } }] };
  expect((await failure(run("openai"))).code).toBe("provider_key");
});

test("Claude không tạo được đúng schema thành bad_output", async () => {
  reply = answer("claude", "", "schema_enforcement_failed");
  expect((await failure(run("claude"))).code).toBe("bad_output");
});
