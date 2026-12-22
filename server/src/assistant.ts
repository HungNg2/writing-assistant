import {
  type CorrectRequest,
  type CorrectResult,
  CorrectResultSchema,
  type LookupRequest,
  type LookupResult,
  LookupResultSchema,
  MAX_SYNONYMS,
  type RewriteRequest,
  type RewriteResult,
  RewriteResultSchema,
} from "@writing-assistant/shared";
import { z } from "zod";
import { CORRECT, LOOKUP, lookupMessage, passageMessage, rewritePrompt } from "./prompts.ts";
import { type AiProvider, type AiReply, type AiRequest, ProviderError } from "./providers.ts";

export type Outcome<T> = AiReply<T>;

const MAX_OPTIONS = 3;

/** One synonym too many is cut off below. It is not worth a second call. */
const LooseLookupSchema = LookupResultSchema.extend({ synonyms: z.array(z.object({ form: z.string(), lemma: z.string() })) });

export function correct(ai: AiProvider, { passage }: CorrectRequest, signal: AbortSignal): Promise<Outcome<CorrectResult>> {
  const { target } = passage;
  return ask(ai, { system: CORRECT, user: passageMessage(passage), schema: CorrectResultSchema, signal }, (value) => {
    if (value.lang === "other") return { lang: "other", corrected: "", issues: [] };
    const corrected = fit(value.corrected, target);
    if (isBlank(corrected)) throw new ProviderError("bad_output");
    return { lang: value.lang, corrected, issues: corrected === target ? [] : value.issues };
  });
}

export function rewrite(ai: AiProvider, { passage, tone }: RewriteRequest, signal: AbortSignal): Promise<Outcome<RewriteResult>> {
  const { target } = passage;
  return ask(ai, { system: rewritePrompt(tone), user: passageMessage(passage), schema: RewriteResultSchema, signal }, (value) => {
    if (value.lang === "other") return { lang: "other", options: [], toneNoteVi: null };
    const fitted = value.options.map((option) => fit(option, target)).filter((option) => !isBlank(option) && option !== target);
    const options = [...new Set(fitted)].slice(0, MAX_OPTIONS);
    if (options.length === 0) throw new ProviderError("bad_output");
    return { lang: value.lang, options, toneNoteVi: value.toneNoteVi?.trim() || null };
  });
}

export function lookup(ai: AiProvider, request: LookupRequest, signal: AbortSignal): Promise<Outcome<LookupResult>> {
  return ask(ai, { system: LOOKUP, user: lookupMessage(request), schema: LooseLookupSchema, signal }, (value) => {
    if (value.lang === "other") return { ...value, synonyms: [] };
    if ([value.lemma, value.definition, value.meaningVi].some(isBlank)) throw new ProviderError("bad_output");
    const byForm = new Map(value.synonyms.map(({ form, lemma }) => [fit(form, request.word), { form: fit(form, request.word), lemma }]));
    const synonyms = [...byForm.values()].filter(({ form }) => !isBlank(form) && form !== request.word);
    return { ...value, synonyms: synonyms.slice(0, MAX_SYNONYMS) };
  });
}

/** Bad output gets one more try. Other failures would only fail again, or cost the time that is left. */
async function ask<T>(ai: AiProvider, request: AiRequest<T>, clean: (value: T) => T): Promise<Outcome<T>> {
  const attempt = async () => {
    const reply = await ai.complete(request);
    return { value: clean(reply.value), usage: reply.usage };
  };
  try {
    return await attempt();
  } catch (error) {
    if (error instanceof ProviderError && error.code === "bad_output") return attempt();
    throw error;
  }
}

const isBlank = (text: string) => text.trim() === "";

/**
 * Makes an AI's text safe to put in place of `target`: a new line break could send a chat message
 * or split a line, and AIs tend to drop the spaces around the text.
 */
function fit(text: string, target: string): string {
  const inner = target.trim();
  const oneLine = !/[\r\n\u2028\u2029]/.test(inner);
  const body = oneLine ? text.trim().replace(/\s*[\r\n\u2028\u2029]\s*/g, " ") : text.trim().replace(/\r\n?/g, "\n");
  const start = target.indexOf(inner);
  return body && target.slice(0, start) + body + target.slice(start + inner.length);
}
