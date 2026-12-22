import { z } from "zod";

const isSafeUrl = (value: string) => {
  const url = URL.parse(value);
  return url !== null && (url.protocol === "https:" || url.hostname === "localhost" || url.hostname === "127.0.0.1");
};
const BaseUrlSchema = z.string().refine(isSafeUrl, "must be an https URL");

const common = {
  id: z.string().min(1),
  label: z.string().min(1),
  model: z.string().min(1),
  /** Name of the environment variable that holds the API key. */
  keyEnv: z.string().min(1),
};
const ProviderConfigSchema = z.discriminatedUnion("kind", [
  /** Any API that speaks the OpenAI chat completions format, for example Gemini and DeepSeek. */
  z.object({ ...common, kind: z.literal("openai"), baseUrl: BaseUrlSchema }),
  z.object({ ...common, kind: z.literal("claude"), baseUrl: BaseUrlSchema.optional() }),
]);
export type ProviderConfig = z.infer<typeof ProviderConfigSchema>;

const ProvidersSchema = z
  .array(ProviderConfigSchema)
  .min(1)
  .refine((list) => new Set(list.map((p) => p.id)).size === list.length, "ids must be unique");

/** Device name to the SHA-256 of its access token. */
const DevicesSchema = z
  .record(z.string(), z.string().regex(/^[0-9a-f]{64}$/, "must be a SHA-256 in lowercase hex"))
  .refine((devices) => Object.keys(devices).length > 0, "must name at least one device");

export type Config = {
  providers: (ProviderConfig & { key: string })[];
  devices: Record<string, string>;
  dailyLimit: number;
};

/** Errors name the variable and the field, never the value: a value may be a misplaced key. */
function readJson<T>(name: string, raw: string | undefined, schema: z.ZodType<T>): T {
  if (!raw) throw new Error(`${name} is not set`);
  let value: unknown;
  try {
    value = JSON.parse(raw);
  } catch {
    throw new Error(`${name} is not valid JSON`);
  }
  const result = schema.safeParse(value);
  if (result.success) return result.data;
  const issue = result.error.issues[0];
  throw new Error(`${name} is invalid at "${issue?.path.join(".")}": ${issue?.message}`);
}

export function loadConfig(env: Record<string, string | undefined>): Config {
  const configured = readJson("PROVIDERS", env.PROVIDERS, ProvidersSchema);
  const providers = configured.flatMap((provider) => {
    const key = env[provider.keyEnv]?.trim();
    return key ? [{ ...provider, key }] : [];
  });
  if (providers.length === 0) {
    throw new Error(`No AI has a key. Set at least one of: ${configured.map((p) => p.keyEnv).join(", ")}`);
  }

  const dailyLimit = Number(env.DAILY_LIMIT ?? 500);
  if (!Number.isInteger(dailyLimit) || dailyLimit < 1) throw new Error("DAILY_LIMIT must be a whole number above 0");

  return { providers, devices: readJson("DEVICES", env.DEVICES, DevicesSchema), dailyLimit };
}
