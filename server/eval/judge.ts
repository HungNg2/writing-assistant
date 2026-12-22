import {
  type CorrectResult,
  CorrectRequestSchema,
  type LookupResult,
  LookupRequestSchema,
  type RewriteResult,
  RewriteRequestSchema,
  ToneSchema,
} from "@writing-assistant/shared";
import { z } from "zod";

const TextsSchema = z.array(z.union([z.string(), z.array(z.string()).min(1)])).default([]);
export const CasesSchema = z.array(
  z.strictObject({
    id: z.string(),
    action: z.enum(["lookup", "correct", "rewrite"]),
    before: z.string().default(""),
    target: z.string(),
    after: z.string().default(""),
    /** For a lookup. Its first place in `target` counts. */
    word: z.string().optional(),
    tone: ToneSchema.optional(),
    lang: z.enum(["de", "en", "other"]).optional(),
    /** The target is right as it is. */
    unchanged: z.boolean().default(false),
    /** Every entry has to be there. In a list inside the list, one is enough. */
    mustContain: TextsSchema,
    mustNotContain: z.array(z.string()).default([]),
    /** Without its context nobody could know the answer, so that run does not count. */
    needsContext: z.boolean().default(false),
  }),
);
export type Case = z.infer<typeof CasesSchema>[number];
type Result = LookupResult | CorrectResult | RewriteResult;

export const hasContext = (one: Case) => one.before !== "" || one.after !== "";
export const withoutContext = (one: Case): Case => ({ ...one, before: "", after: "" });

export function toRequest({ action, before, target, after, word = "", tone }: Case, provider: string) {
  const request = { provider, passage: { before, target, after } };
  if (action === "lookup") return { action, body: LookupRequestSchema.parse({ ...request, word, wordStart: target.indexOf(word) }) } as const;
  if (action === "rewrite") return { action, body: RewriteRequestSchema.parse({ ...request, tone }) } as const;
  return { action, body: CorrectRequestSchema.parse(request) } as const;
}

/** What is wrong with a result. Empty: it passed. */
export function judge(one: Case, result: Result): string[] {
  if (result.lang === "other" || one.lang === "other") return result.lang === one.lang ? [] : [`language: ${result.lang}`];
  if (one.unchanged && "corrected" in result) return result.corrected === one.target ? [] : ["changed"];
  const problems = textsOf(result).flatMap((text) => [
    ...one.mustContain.map((entry) => [entry].flat()).filter((group) => !group.some((part) => has(text, part))).map((group) => `missing: ${group.join(" | ")}`),
    ...one.mustNotContain.filter((part) => has(text, part)).map((part) => `unwanted: ${part}`),
  ]);
  return [...new Set(problems)];
}

function textsOf(result: Result): string[] {
  if ("corrected" in result) return [result.corrected];
  if ("options" in result) return result.options;
  return [[result.article, result.lemma, result.plural, result.meaningVi].join(" ; ")];
}

/** "du" is in "Kommst du?" but not in "durch". */
function has(text: string, part: string): boolean {
  const escaped = part.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const edge = /[\p{L}\d]/u;
  return new RegExp(`${edge.test(part[0] ?? "") ? "(?<![\\p{L}\\d])" : ""}${escaped}${edge.test(part.at(-1) ?? "") ? "(?![\\p{L}\\d])" : ""}`, "u").test(text);
}

export type Run = { ai: string; context: boolean; ok: boolean; ms: number; input: number; output: number };
/** US dollars for a million tokens in and out. */
export type Prices = Record<string, [number, number]>;

export function summarize(runs: Run[], prices: Prices) {
  return Object.values(Object.groupBy(runs, ({ ai, context }) => `${ai} ${context}`)).map((group = []) => {
    const { ai = "", context = true } = group[0] ?? {};
    const times = group.map(({ ms }) => ms).toSorted((a, b) => a - b);
    const price = prices[ai];
    const cost = price && group.reduce((sum, { input, output }) => sum + input * price[0] + output * price[1], 0) / 1e6;
    return {
      ai,
      context,
      passed: group.filter(({ ok }) => ok).length,
      total: group.length,
      medianMs: times[Math.floor(times.length / 2)] ?? 0,
      slowestMs: times.at(-1) ?? 0,
      costPer1000: cost === undefined ? null : (cost / group.length) * 1000,
    };
  });
}
