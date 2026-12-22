import type { ApiError, ProviderInfo } from "@writing-assistant/shared";
import { type Answers, isServerUrl, type Reply, type Settings } from "./messages.ts";

type Results = Pick<Answers, "lookup" | "correct" | "rewrite"> & { providers: ProviderInfo[] };

/** The server gives up after 20 seconds. The rest is for a server that has to start first. */
const TIME_LIMIT_MS = 30_000;

/** Calls the owner's server. Without a `body` it is a GET. */
export async function callServer<A extends keyof Results>(
  { serverUrl, token }: Pick<Settings, "serverUrl" | "token">,
  action: A,
  body?: object,
): Promise<Reply<Results[A]>> {
  if (!isServerUrl(serverUrl) || !token) return { ok: false, error: "not_configured" };
  try {
    const response = await fetch(`${serverUrl.replace(/\/+$/, "")}/v1/${action}`, {
      method: body ? "POST" : "GET",
      headers: { authorization: `Bearer ${token}`, ...(body && { "content-type": "application/json" }) },
      ...(body && { body: JSON.stringify(body) }),
      credentials: "omit",
      cache: "no-store",
      redirect: "error",
      referrerPolicy: "no-referrer",
      signal: AbortSignal.timeout(TIME_LIMIT_MS),
    });
    const data: unknown = await response.json();
    if (response.ok && isResult(action, data)) return { ok: true, value: data as Results[A] };
    const error = (data as Partial<ApiError> | null)?.error;
    if (!response.ok && typeof error === "string") return { ok: false, error };
  } catch {
    // Not reachable or too slow. Never log the error: it may hold the address or the text.
  }
  return { ok: false, error: "offline" };
}

/** Our server has checked its answer already. This only notices that something else answered. */
const isResult = (action: keyof Results, data: unknown) =>
  action === "providers"
    ? Array.isArray(data) && data.length > 0 && data.every((ai) => typeof ai?.id === "string" && typeof ai.label === "string")
    : typeof (data as { lang?: unknown } | null)?.lang === "string";
