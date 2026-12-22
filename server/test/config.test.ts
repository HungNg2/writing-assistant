import { expect, test } from "vitest";
import { loadConfig } from "../src/config.ts";

const hash = "a".repeat(64);
const gemini = { id: "gemini", label: "Gemini", kind: "openai", baseUrl: "https://ai.example/v1/", model: "g-1", keyEnv: "GEMINI_API_KEY" };
const claude = { id: "claude", label: "Claude", kind: "claude", model: "c-1", keyEnv: "ANTHROPIC_API_KEY" };
const env = (over: Record<string, string | undefined> = {}) => ({
  PROVIDERS: JSON.stringify([gemini, claude]),
  DEVICES: JSON.stringify({ laptop: hash }),
  GEMINI_API_KEY: "key-g",
  ANTHROPIC_API_KEY: "key-c",
  ...over,
});

test("đọc AI, máy và giới hạn mặc định", () => {
  const config = loadConfig(env());
  expect(config.providers).toEqual([{ ...gemini, key: "key-g" }, { ...claude, key: "key-c" }]);
  expect(config.devices).toEqual({ laptop: hash });
  expect(config.dailyLimit).toBe(500);
});

test("AI thiếu key bị ẩn", () => {
  expect(loadConfig(env({ ANTHROPIC_API_KEY: undefined })).providers.map((p) => p.id)).toEqual(["gemini"]);
  expect(loadConfig(env({ ANTHROPIC_API_KEY: "" })).providers.map((p) => p.id)).toEqual(["gemini"]);
});

test("bỏ xuống dòng thừa quanh key", () => {
  expect(loadConfig(env({ GEMINI_API_KEY: " key-g\n" })).providers[0]?.key).toBe("key-g");
});

test("đọc giới hạn mỗi ngày", () => expect(loadConfig(env({ DAILY_LIMIT: "20" })).dailyLimit).toBe(20));

test.each([
  ["không có AI nào có key", { GEMINI_API_KEY: undefined, ANTHROPIC_API_KEY: undefined }, /GEMINI_API_KEY, ANTHROPIC_API_KEY/],
  ["thiếu PROVIDERS", { PROVIDERS: undefined }, /PROVIDERS/],
  ["PROVIDERS không phải JSON", { PROVIDERS: "[" }, /PROVIDERS/],
  ["hai AI trùng id", { PROVIDERS: JSON.stringify([gemini, gemini]) }, /PROVIDERS/],
  ["AI kiểu openai thiếu baseUrl", { PROVIDERS: JSON.stringify([{ ...gemini, baseUrl: undefined }]) }, /PROVIDERS.*baseUrl/],
  ["baseUrl không mã hóa", { PROVIDERS: JSON.stringify([{ ...gemini, baseUrl: "http://ai.example/" }]) }, /PROVIDERS.*baseUrl/],
  ["thiếu DEVICES", { DEVICES: undefined }, /DEVICES/],
  ["không có máy nào", { DEVICES: "{}" }, /DEVICES/],
  ["DEVICES chứa mã thật thay vì bản băm", { DEVICES: JSON.stringify({ laptop: "my-token" }) }, /DEVICES/],
  ["giới hạn không phải số", { DAILY_LIMIT: "many" }, /DAILY_LIMIT/],
  ["giới hạn bằng 0", { DAILY_LIMIT: "0" }, /DAILY_LIMIT/],
])("dừng khi %s", (_name, over, message) => expect(() => loadConfig(env(over))).toThrow(message));

test("thông báo lỗi không lặp lại giá trị trong cấu hình", () => {
  for (const over of [{ DEVICES: JSON.stringify({ laptop: "sk-leaked" }) }, { PROVIDERS: "sk-leaked" }, { DAILY_LIMIT: "sk-leaked" }]) {
    let message = "";
    try {
      loadConfig(env(over));
    } catch (error) {
      message = String(error);
    }
    expect(message).not.toBe("");
    expect(message).not.toContain("sk-leaked");
  }
});
