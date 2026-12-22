import { describe, expect, test } from "vitest";
import { type Case, CasesSchema, judge, summarize, toRequest, withoutContext } from "../eval/judge.ts";
import cases from "../eval/cases.json" with { type: "json" };

const make = (extra: Partial<Case> = {}): Case => CasesSchema.parse([{ id: "x", action: "correct", target: "Halo Welt", ...extra }])[0] as Case;
const corrected = (text: string, lang: "de" | "other" = "de") => ({ lang, corrected: text, issues: [] });

describe("the committed cases", () => {
  const parsed = CasesSchema.parse(cases);
  test("have their own ids and make valid requests, also without context", () => {
    expect(new Set(parsed.map(({ id }) => id)).size).toBe(parsed.length);
    for (const one of parsed) for (const each of [one, withoutContext(one)]) expect(() => toRequest(each, "ai")).not.toThrow();
  });
  test("cannot pass by giving the text back, unless that is right", () => {
    for (const one of parsed.filter(({ action, unchanged }) => action === "correct" && !unchanged)) {
      expect([one.id, judge(one, corrected(one.target))]).not.toEqual([one.id, []]);
    }
  });
});

describe("judge", () => {
  test("wants every listed text, or one of a group", () => {
    const one = make({ mustContain: ["Hallo", ["Welt", "Erde"]] });
    expect(judge(one, corrected("Hallo Erde"))).toEqual([]);
    expect(judge(one, corrected("Hallo"))).toEqual(["missing: Welt | Erde"]);
  });
  test("compares whole words", () => {
    expect(judge(make({ mustNotContain: ["du"] }), corrected("durch"))).toEqual([]);
    expect(judge(make({ mustNotContain: ["du"] }), corrected("Kommst du?"))).toEqual(["unwanted: du"]);
    expect(judge(make({ mustContain: ["war"] }), corrected("Es wartet"))).toEqual(["missing: war"]);
  });
  test("checks the language and an unchanged text", () => {
    expect(judge(make({ lang: "other" }), corrected("", "other"))).toEqual([]);
    expect(judge(make(), corrected("", "other"))).toEqual(["language: other"]);
    expect(judge(make({ unchanged: true }), corrected("Hallo Welt"))).toEqual(["changed"]);
  });
  test("looks at every version of a rewrite", () => {
    const one = make({ action: "rewrite", tone: "polite", mustContain: ["Sie"] });
    expect(judge(one, { lang: "de", options: ["Kommen Sie?", "Kommst du?"], toneNoteVi: null })).toEqual(["missing: Sie"]);
  });
});

const run = (ms: number, ok: boolean, context = true) => ({ ai: "a", context, ok, ms, input: 1000, output: 500 });
test("the summary counts, takes the middle time and adds up the cost", () => {
  expect(summarize([run(100, true), run(900, false), run(300, true), run(200, false, false)], { a: [1, 2] })).toEqual([
    { ai: "a", context: true, passed: 2, total: 3, medianMs: 300, slowestMs: 900, costPer1000: 2 },
    { ai: "a", context: false, passed: 0, total: 1, medianMs: 200, slowestMs: 200, costPer1000: 2 },
  ]);
  expect(summarize([run(100, true)], {})[0]?.costPer1000).toBeNull();
});
