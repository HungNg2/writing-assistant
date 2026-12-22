import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { expect, test } from "vitest";
import { hashToken } from "../src/app.ts";

const script = fileURLToPath(new URL("../scripts/new-device.ts", import.meta.url));
const run = (...args: string[]) => execFileSync(process.execPath, [script, ...args], { encoding: "utf8", stdio: "pipe" });
const read = (output: string) => ({
  token: /^Token: (\S+)$/m.exec(output)?.[1] ?? "",
  devices: JSON.parse(/^DEVICES=(.+)$/m.exec(output)?.[1] ?? "{}") as Record<string, string>,
});

test("prints a token and the hash that the server checks it against", () => {
  const { token, devices } = read(run("laptop"));
  expect(token).toMatch(/^[\w-]{43}$/);
  expect(devices).toEqual({ laptop: hashToken(token) });
});
test("every run gives another token", () => {
  expect(read(run("a")).token).not.toBe(read(run("a")).token);
});
test("needs a name", () => {
  expect(() => run()).toThrow(/Usage/);
});
