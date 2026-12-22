import { describe, expect, test } from "vitest";
import {
  ApiErrorSchema,
  CorrectRequestSchema,
  CorrectResultSchema,
  LookupRequestSchema,
  LookupResultSchema,
  RewriteRequestSchema,
  RewriteResultSchema,
} from "../src/contract.ts";

const req = (passage: { before?: string; target?: string; after?: string }) => ({
  provider: "gemini",
  passage: { before: "", target: "Ich warte.", after: "", ...passage },
});
const lookup = (target: string, word: string, wordStart: number) => ({ ...req({ target }), word, wordStart });
const ok = (schema: { safeParse(v: unknown): { success: boolean } }, value: unknown) => schema.safeParse(value).success;

describe("giới hạn độ dài", () => {
  test("nhận target đúng 2000 ký tự", () => expect(ok(CorrectRequestSchema, req({ target: "a".repeat(2000) }))).toBe(true));
  test("từ chối target dài hơn 2000", () => expect(ok(CorrectRequestSchema, req({ target: "a".repeat(2001) }))).toBe(false));
  test("từ chối target chỉ có dấu cách", () => expect(ok(CorrectRequestSchema, req({ target: " \n" }))).toBe(false));
  test("nhận before + after đúng 2000", () =>
    expect(ok(CorrectRequestSchema, req({ before: "a".repeat(1500), after: "b".repeat(500) }))).toBe(true));
  test("từ chối before + after dài hơn 2000", () =>
    expect(ok(CorrectRequestSchema, req({ before: "a".repeat(1500), after: "b".repeat(501) }))).toBe(false));
});

describe("vị trí của từ", () => {
  test("từ chối wordStart không trỏ đúng vào word", () => expect(ok(LookupRequestSchema, lookup("Ich warte.", "warte", 0))).toBe(false));
  test("chấp nhận wordStart của lần xuất hiện thứ hai", () =>
    expect(ok(LookupRequestSchema, lookup("die Frau, die lacht", "die", 10))).toBe(true));
  test("tính vị trí theo đơn vị UTF-16 khi có emoji", () => expect(ok(LookupRequestSchema, lookup("😀 warte", "warte", 3))).toBe(true));
  test("từ chối word rỗng", () => expect(ok(LookupRequestSchema, lookup("Ich warte.", "", 0))).toBe(false));
});

test("từ chối sắc thái lạ", () => {
  expect(ok(RewriteRequestSchema, { ...req({}), tone: "humanize" })).toBe(true);
  expect(ok(RewriteRequestSchema, { ...req({}), tone: "pirate" })).toBe(false);
});

describe("kết quả từ AI", () => {
  const word = {
    lang: "de", lemma: "warten", partOfSpeech: "Verb", article: null, plural: null,
    definition: "an einem Ort bleiben, bis etwas geschieht", meaningVi: "chờ", usage: "warten auf + Akkusativ",
    synonyms: [{ form: "harre", lemma: "harren" }],
  };
  test("nhận kết quả tra từ đủ trường", () => expect(ok(LookupResultSchema, word)).toBe(true));
  test("từ chối hơn 6 từ đồng nghĩa", () =>
    expect(ok(LookupResultSchema, { ...word, synonyms: Array(7).fill(word.synonyms[0]) })).toBe(false));
  test("từ chối mạo từ lạ", () => expect(ok(LookupResultSchema, { ...word, article: "the" })).toBe(false));
  test("nhận câu không có lỗi", () => expect(ok(CorrectResultSchema, { lang: "de", corrected: "Ich warte.", issues: [] })).toBe(true));
  test("nhận danh sách viết lại rỗng khi ngôn ngữ không hỗ trợ", () =>
    expect(ok(RewriteResultSchema, { lang: "other", options: [], toneNoteVi: null })).toBe(true));
});

test("lỗi chỉ dùng mã đã định nghĩa", () => {
  expect(ok(ApiErrorSchema, { error: "daily_limit" })).toBe(true);
  expect(ok(ApiErrorSchema, { error: "oops" })).toBe(false);
});
