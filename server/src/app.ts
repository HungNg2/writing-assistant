import { createHash, timingSafeEqual } from "node:crypto";
import {
  type ApiError,
  CorrectRequestSchema,
  type ErrorCode,
  LookupRequestSchema,
  MAX_CONTEXT,
  MAX_TARGET,
  type ProviderInfo,
  RewriteRequestSchema,
} from "@writing-assistant/shared";
import { type Context, Hono } from "hono";
import { bodyLimit } from "hono/body-limit";
import type { z } from "zod";
import { correct, lookup, type Outcome, rewrite } from "./assistant.ts";
import type { Config } from "./config.ts";
import { type AiProvider, ProviderError } from "./providers.ts";

/** Never holds text the user wrote, nor the access token. */
export type LogEntry = {
  time: string;
  device: string;
  action: string;
  provider: string;
  inputTokens: number;
  outputTokens: number;
  ms: number;
  error?: ErrorCode;
};

const TIME_LIMIT_MS = 20_000;
/** More than the longest valid request can take up. */
const MAX_BODY_BYTES = 64 * 1024;

const STATUS = {
  bad_request: 400,
  unknown_provider: 400,
  unauthorized: 401,
  too_long: 413,
  daily_limit: 429,
  provider_key: 502,
  provider_quota: 502,
  provider_failed: 502,
  bad_output: 502,
  provider_timeout: 504,
} as const satisfies Record<ErrorCode, number>;

type Env = { Variables: { device: string } };

export function createApp(config: Config, providers: Map<string, AiProvider>, log: (entry: LogEntry) => void): Hono<Env> {
  const app = new Hono<Env>();
  const underDailyLimit = dailyCounter(config.dailyLimit);

  app.get("/health", (c) => c.text("ok"));

  app.use("/v1/*", async (c, next) => {
    const device = findDevice(config.devices, c.req.header("authorization"));
    if (!device) return fail(c, "unauthorized");
    c.set("device", device);
    return next();
  });
  app.use("/v1/*", bodyLimit({ maxSize: MAX_BODY_BYTES, onError: (c) => fail(c, "too_long") }));

  app.get("/v1/providers", (c) => c.json(config.providers.map(({ id, label }): ProviderInfo => ({ id, label }))));

  function action<R extends { provider: string }, T extends object>(
    name: string,
    schema: z.ZodType<R>,
    run: (ai: AiProvider, request: R, signal: AbortSignal) => Promise<Outcome<T>>,
  ) {
    app.post(`/v1/${name}`, async (c) => {
      const body: unknown = await c.req.json().catch(() => undefined);
      if (isTooLong(body)) return fail(c, "too_long");
      const parsed = schema.safeParse(body);
      if (!parsed.success) return fail(c, "bad_request");
      const request = parsed.data;
      const ai = providers.get(request.provider);
      if (!ai) return fail(c, "unknown_provider");
      if (!underDailyLimit()) return fail(c, "daily_limit");

      const started = Date.now();
      const write = (usage: { input: number; output: number }, error?: ErrorCode) =>
        log({
          time: new Date(started).toISOString(),
          device: c.get("device"),
          action: name,
          provider: request.provider,
          inputTokens: usage.input,
          outputTokens: usage.output,
          ms: Date.now() - started,
          ...(error && { error }),
        });
      const abort = new AbortController();
      const timer = setTimeout(() => abort.abort(), TIME_LIMIT_MS);
      try {
        const { value, usage } = await run(ai, request, abort.signal);
        write(usage);
        return c.json(value);
      } catch (error) {
        // The message of an unexpected error may quote the text, so only a code gets out.
        const code = error instanceof ProviderError ? error.code : "provider_failed";
        write({ input: 0, output: 0 }, code);
        return fail(c, code);
      } finally {
        clearTimeout(timer);
      }
    });
  }
  action("lookup", LookupRequestSchema, lookup);
  action("correct", CorrectRequestSchema, correct);
  action("rewrite", RewriteRequestSchema, rewrite);

  return app;
}

const fail = (c: Context, error: ErrorCode) => c.json({ error } satisfies ApiError, STATUS[error]);

export const hashToken = (token: string): string => createHash("sha256").update(token).digest("hex");

function findDevice(devices: Record<string, string>, authorization = ""): string | undefined {
  const token = /^Bearer (\S+)$/.exec(authorization)?.[1];
  if (!token) return undefined;
  const hash = Buffer.from(hashToken(token), "hex");
  return Object.keys(devices).find((name) => timingSafeEqual(hash, Buffer.from(devices[name] ?? "", "hex")));
}

/** Kept in memory, so it starts again at 0 with the server. The budget set at each AI company is the hard limit. */
function dailyCounter(limit: number): () => boolean {
  let day = "";
  let count = 0;
  return () => {
    const today = new Date().toISOString().slice(0, 10);
    if (today !== day) [day, count] = [today, 0];
    if (count >= limit) return false;
    count++;
    return true;
  };
}

function isTooLong(body: unknown): boolean {
  const passage = (body as { passage?: Record<string, unknown> } | null | undefined)?.passage;
  const size = (field: string) => {
    const value = passage?.[field];
    return typeof value === "string" ? value.length : 0;
  };
  return size("target") > MAX_TARGET || size("before") + size("after") > MAX_CONTEXT;
}
