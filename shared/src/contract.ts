import { z } from "zod";
import { MAX_CONTEXT, MAX_SYNONYMS, MAX_TARGET } from "./limits.ts";

export { MAX_CONTEXT, MAX_SYNONYMS, MAX_TARGET };

export const ToneSchema = z.enum(["natural", "polite", "casual", "concise", "humanize"]);
export type Tone = z.infer<typeof ToneSchema>;

/** `target` is the text to work on. `before` and `after` only help the AI to understand it. */
export const PassageSchema = z
  .object({
    before: z.string(),
    target: z
      .string()
      .max(MAX_TARGET)
      .refine((s) => s.trim() !== "", "target is blank"),
    after: z.string(),
  })
  .refine((p) => p.before.length + p.after.length <= MAX_CONTEXT, "context is too long");
export type Passage = z.infer<typeof PassageSchema>;

const provider = z.string().min(1);

export const LookupRequestSchema = z
  .object({
    provider,
    passage: PassageSchema,
    word: z.string().min(1),
    /** UTF-16 offset of `word` in `passage.target`: the same word can occur twice. */
    wordStart: z.int().min(0),
  })
  .refine((r) => r.passage.target.startsWith(r.word, r.wordStart), "wordStart does not point at word");
export type LookupRequest = z.infer<typeof LookupRequestSchema>;

export const CorrectRequestSchema = z.object({ provider, passage: PassageSchema });
export type CorrectRequest = z.infer<typeof CorrectRequestSchema>;

export const RewriteRequestSchema = z.object({ provider, passage: PassageSchema, tone: ToneSchema });
export type RewriteRequest = z.infer<typeof RewriteRequestSchema>;

const LangSchema = z.enum(["de", "en", "other"]);

export const LookupResultSchema = z.object({
  lang: LangSchema,
  lemma: z.string(),
  partOfSpeech: z.string(),
  article: z.enum(["der", "die", "das"]).nullable(),
  plural: z.string().nullable(),
  definition: z.string(),
  meaningVi: z.string(),
  usage: z.string().nullable(),
  /** `form` is inflected so that it can replace the word in the sentence. */
  synonyms: z.array(z.object({ form: z.string(), lemma: z.string() })).max(MAX_SYNONYMS),
});
export type LookupResult = z.infer<typeof LookupResultSchema>;

export const CorrectResultSchema = z.object({
  lang: LangSchema,
  corrected: z.string(),
  issues: z.array(z.object({ from: z.string(), to: z.string(), reasonVi: z.string() })),
});
export type CorrectResult = z.infer<typeof CorrectResultSchema>;

export const RewriteResultSchema = z.object({
  lang: LangSchema,
  options: z.array(z.string()),
  toneNoteVi: z.string().nullable(),
});
export type RewriteResult = z.infer<typeof RewriteResultSchema>;

export const ErrorCodeSchema = z.enum([
  "unauthorized",
  "bad_request",
  "too_long",
  "daily_limit",
  "unknown_provider",
  "provider_key",
  "provider_quota",
  "provider_timeout",
  "provider_failed",
  "bad_output",
]);
export type ErrorCode = z.infer<typeof ErrorCodeSchema>;

export const ApiErrorSchema = z.object({ error: ErrorCodeSchema });
export type ApiError = z.infer<typeof ApiErrorSchema>;

export const ProviderInfoSchema = z.object({ id: z.string(), label: z.string() });
export type ProviderInfo = z.infer<typeof ProviderInfoSchema>;
