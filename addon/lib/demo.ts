import type { Answers, Ask, Reply } from "./messages.ts";

type Served = Extract<Ask, { action: "lookup" | "correct" | "rewrite" }>;

/**
 * Samples for trying the card and the "Thay" button without a server, a key or a network call.
 * They are marked, so nobody takes them for real corrections.
 */
export function demoAnswer(ask: Served): Reply<Answers[Served["action"]]> {
  const { target } = ask.body.passage;
  const lang = "de" as const;
  switch (ask.action) {
    case "lookup":
      return { ok: true, value: {
        lang, lemma: ask.body.word, partOfSpeech: "dữ liệu mẫu", article: null, plural: null,
        definition: "Hier steht später die Erklärung.", meaningVi: "Nghĩa tiếng Việt sẽ hiện ở đây", usage: null,
        synonyms: [{ form: `[${ask.body.word}]`, lemma: ask.body.word }, { form: "[MẪU]", lemma: "MẪU" }],
      } };
    case "correct":
      return { ok: true, value: { lang, corrected: `${target} [đã sửa]`, issues: [{ from: "…", to: "[đã sửa]", reasonVi: "đây là dữ liệu mẫu, không phải lỗi thật" }] } };
    case "rewrite":
      return { ok: true, value: { lang, options: [`${target} [${ask.body.tone} 1]`, `${target} [${ask.body.tone} 2]`], toneNoteVi: null } };
  }
}
