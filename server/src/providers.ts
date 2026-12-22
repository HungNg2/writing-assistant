import Anthropic from "@anthropic-ai/sdk";
import { zodOutputFormat } from "@anthropic-ai/sdk/helpers/zod";
import type { ErrorCode } from "@writing-assistant/shared";
import OpenAI from "openai";
import { z } from "zod";
import type { ProviderConfig } from "./config.ts";

export type ProviderErrorCode = Extract<ErrorCode, `provider_${string}` | "bad_output">;

/** Carries only a code: SDK errors can quote the request, so they must not be kept as a cause. */
export class ProviderError extends Error {
  readonly code: ProviderErrorCode;
  constructor(code: ProviderErrorCode) {
    super(code);
    this.name = "ProviderError";
    this.code = code;
  }
}

export type AiRequest<T> = { system: string; user: string; schema: z.ZodType<T>; signal: AbortSignal };
export type AiReply<T> = { value: T; usage: { input: number; output: number } };
export interface AiProvider {
  complete<T>(request: AiRequest<T>): Promise<AiReply<T>>;
}

/** Claude's thinking counts towards this too. The caller's signal is what bounds the time. */
const CLAUDE_MAX_TOKENS = 16_000;

// Retries belong to the caller, which knows how much time is left.
// The SDKs log whole requests when OPENAI_LOG or ANTHROPIC_LOG is set, hence logLevel "off".
const sdkOptions = { maxRetries: 0, logLevel: "off" } as const;

export function createProvider(config: ProviderConfig & { key: string }): AiProvider {
  return config.kind === "claude" ? createClaude(config) : createOpenAi(config);
}

function createOpenAi(config: ProviderConfig & { key: string }): AiProvider {
  const client = new OpenAI({
    ...sdkOptions,
    apiKey: config.key,
    baseURL: config.baseUrl,
    organization: null,
    project: null,
    fetch: fetchWithKeyErrors,
  });
  return {
    async complete({ system, user, schema, signal }) {
      const completion = await guard(signal, () =>
        client.chat.completions.create(
          {
            model: config.model,
            response_format: { type: "json_object" },
            messages: [
              { role: "system", content: `${system}\n\nAnswer with one JSON object that matches this JSON Schema:\n${JSON.stringify(z.toJSONSchema(schema))}` },
              { role: "user", content: user },
            ],
          },
          { signal },
        ),
      );
      const choice = completion.choices?.[0];
      if (choice?.finish_reason === "content_filter" || choice?.message.refusal) throw new ProviderError("provider_failed");
      if (choice?.finish_reason !== "stop") throw new ProviderError("bad_output");
      return {
        value: parse(choice.message.content ?? "", schema),
        usage: { input: completion.usage?.prompt_tokens ?? 0, output: completion.usage?.completion_tokens ?? 0 },
      };
    },
  };
}

function createClaude(config: ProviderConfig & { key: string }): AiProvider {
  const client = new Anthropic({
    ...sdkOptions,
    apiKey: config.key,
    authToken: null,
    baseURL: config.baseUrl ?? "https://api.anthropic.com",
  });
  return {
    async complete({ system, user, schema, signal }) {
      // Not messages.parse(): it throws on cut-off JSON before stop_reason can be read.
      const message = await guard(signal, () =>
        client.messages.create(
          {
            model: config.model,
            max_tokens: CLAUDE_MAX_TOKENS,
            system,
            messages: [{ role: "user", content: user }],
            output_config: { effort: "low", format: zodOutputFormat(schema) },
          },
          { signal },
        ),
      );
      if (message.stop_reason === "refusal") throw new ProviderError("provider_failed");
      if (message.stop_reason !== "end_turn") throw new ProviderError("bad_output");
      return {
        value: parse(message.content.findLast((block) => block.type === "text")?.text ?? "", schema),
        usage: { input: message.usage.input_tokens, output: message.usage.output_tokens },
      };
    },
  };
}

function parse<T>(text: string, schema: z.ZodType<T>): T {
  let value: unknown;
  try {
    value = JSON.parse(text);
  } catch {
    throw new ProviderError("bad_output");
  }
  const result = schema.safeParse(value);
  if (!result.success) throw new ProviderError("bad_output");
  return result.data;
}

async function guard<T>(signal: AbortSignal, call: () => Promise<T>): Promise<T> {
  try {
    return await call();
  } catch (error) {
    if (signal.aborted) throw new ProviderError("provider_timeout");
    const status = error instanceof OpenAI.APIError || error instanceof Anthropic.APIError ? error.status : undefined;
    if (status === 401 || status === 403) throw new ProviderError("provider_key");
    if (status === 402 || status === 429) throw new ProviderError("provider_quota");
    throw new ProviderError("provider_failed");
  }
}

/**
 * Gemini answers a wrong key with 400 and wraps the error in an array, which the SDK drops.
 * Turn it into the 401 that every other API sends.
 */
const fetchWithKeyErrors: typeof fetch = async (input, init) => {
  const response = await fetch(input, init);
  if (response.status !== 400) return response;
  const body = await response.text();
  const isKeyError = /^\s*\[/.test(body) && /\bAPI key\b/i.test(body);
  return new Response(body, { status: isKeyError ? 401 : 400, headers: response.headers });
};
