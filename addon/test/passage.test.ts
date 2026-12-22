import { MAX_CONTEXT, PassageSchema } from "@writing-assistant/shared";
import { describe, expect, test } from "vitest";
import { passageFor, sentenceAt, type Span, wordAt } from "../lib/passage.ts";

const slice = (text: string, span: Span | null) => span && text.slice(span.start, span.end);
/** The sentence around the first place where `at` occurs. */
const sentence = (text: string, at: string) => slice(text, sentenceAt(text, text.indexOf(at)));
const spanOf = (text: string, part: string): Span => ({ start: text.indexOf(part), end: text.indexOf(part) + part.length });
const many = (name: string) => Array.from({ length: 100 }, (_, i) => `Satz ${name} nummer ${i} ist hier ziemlich lang.`).join(" ");

describe("wordAt", () => {
  test("finds the occurrence that was clicked", () => {
    expect(wordAt("die Frau, die lacht", 11)).toEqual({ start: 10, end: 13 });
  });
  test.each([
    ["👨‍👩‍👧 Schöne Grüße", "chöne", "Schöne"],
    ["I don't know", "on't", "don't"],
    ["Schick mir eine E-Mail-Adresse, bitte", "Mail", "E-Mail-Adresse"],
    ["Vor- und Nachteile", "Vor", "Vor"],
    ["Hallo – Welt", "Welt", "Welt"],
  ])("in %j", (text, at, word) => {
    expect(slice(text, wordAt(text, text.indexOf(at)))).toBe(word);
  });
  test.each([["Hallo , Welt", 6], ["Hallo Welt", 5], ["", 0], ["Hallo", 5], ["🙂", 0]])("no word in %j at %i", (text, offset) => {
    expect(wordAt(text, offset)).toBeNull();
  });
});

describe("sentenceAt", () => {
  test.each([
    ["Ich komme z. B. am 3. Mai. Bis dann!", "komme", "Ich komme z. B. am 3. Mai."],
    ["Ich komme z. B. am 3. Mai. Bis dann!", "Bis", "Bis dann!"],
    ["Er mag z.B. Berlin. Ich nicht.", "mag", "Er mag z.B. Berlin."],
    ["Frag Dr. Müller oder Prof. Dr. Klein. Danke!", "Klein", "Frag Dr. Müller oder Prof. Dr. Klein."],
    ["Es war im 2. Weltkrieg. Schlimm.", "war", "Es war im 2. Weltkrieg."],
    ["Bring fruit, e.g. Apples. Thanks.", "fruit", "Bring fruit, e.g. Apples."],
    ["Ich bin 30. Und du?", "bin", "Ich bin 30."],
    ["So do I. Then we go.", "do", "So do I."],
    ["Hallo!! Wie geht's? 🙂 Gut", "geht", "Wie geht's?"],
    ["ohne punkt und komma\nzweite zeile", "punkt", "ohne punkt und komma"],
    ["erste zeile\n  zweite zeile  ", "zweite", "zweite zeile"],
  ])("in %j at %j", (text, at, expected) => {
    expect(sentence(text, at)).toBe(expected);
  });
  test("the end of the text belongs to the last sentence", () => {
    expect(slice("Eins. Zwei", sentenceAt("Eins. Zwei", 10))).toBe("Zwei");
  });
  test("an empty line or box has no sentence", () => {
    expect(sentenceAt("", 0)).toEqual({ start: 0, end: 0 });
    expect(slice("a\n\nb", sentenceAt("a\n\nb", 2))).toBe("");
  });
});

describe("passageFor", () => {
  const text = "Weit weg.\n\nDavor eins. Davor zwei.\n\nLinks. Ziel hier. Rechts.\nDanach.\nZu weit.";

  test("takes the paragraph and the ones next to it, skipping blank lines", () => {
    expect(passageFor(text, spanOf(text, "Ziel hier."))).toEqual({
      before: "Davor eins. Davor zwei.\nLinks. ",
      target: "Ziel hier.",
      after: " Rechts.\nDanach.",
    });
  });
  test("works at both ends of the text and across paragraphs", () => {
    expect(passageFor("Nur das.", { start: 0, end: 8 })).toEqual({ before: "", target: "Nur das.", after: "" });
    const two = "A.\nB.\nC.\nD.\nE.";
    expect(passageFor(two, spanOf(two, "B.\nC."))).toEqual({ before: "A.\n", target: "B.\nC.", after: "\nD." });
  });
  test("long context keeps the nearest whole sentences on both sides", () => {
    const long = `${many("links")} Ziel. ${many("rechts")}`;
    const passage = passageFor(long, spanOf(long, "Ziel."));
    const size = passage.before.length + passage.after.length;
    expect(size).toBeLessThanOrEqual(MAX_CONTEXT);
    expect(size).toBeGreaterThan(MAX_CONTEXT - 120);
    expect(passage.before).toMatch(/^Satz links .* 99 ist hier ziemlich lang\. $/);
    expect(passage.after).toMatch(/^ ?Satz rechts nummer 0 .* lang\. ?$/);
    expect(PassageSchema.safeParse(passage).success).toBe(true);
  });
  test("one side that does not fit leaves the room to the other", () => {
    const long = `${"wort ".repeat(500)}ende. Ziel. Kurz.`;
    expect(passageFor(long, spanOf(long, "Ziel."))).toEqual({ before: "", target: "Ziel.", after: " Kurz." });
  });
});
