import { createServer, type Server } from "node:http";
import { mkdtemp, rm } from "node:fs/promises";
import type { AddressInfo } from "node:net";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { getRequestListener } from "@hono/node-server";
import { type BrowserContext, chromium, type Locator, type Page } from "playwright";
import { afterAll, beforeAll, describe, expect, test as base, vi } from "vitest";
import { build } from "wxt";
import { createApp, hashToken } from "../../server/src/app.ts";
import { type AiProvider, ProviderError, type ProviderErrorCode } from "../../server/src/providers.ts";

// The real extension in Chromium against the real server code. Only the AI is made up: it goes by the target.
// On a busy computer a single click in one of many tabs has taken 3 seconds.
vi.setConfig({ testTimeout: 20_000 });

const TOKEN = "e2e-token";
const word = (extra: object = {}) => ({
  lang: "de", lemma: "warten", partOfSpeech: "Verb", article: null, plural: null, definition: "bleiben, bis jemand kommt",
  meaningVi: "chờ, đợi", usage: "auf + Akkusativ", synonyms: [{ form: "harre", lemma: "harren" }], ...extra,
});
const calls: { ai: string; user: { target: string; word?: string; marked?: string }; raw: string }[] = [];
const seen: { headers: string; body: string }[] = [];
const waitFor = new Map<string, () => void>();

const fakeAi = (ai: string): AiProvider => ({
  async complete({ user, schema }) {
    const data = JSON.parse(user) as (typeof calls)[number]["user"];
    calls.push({ ai, user: data, raw: user });
    const { target } = data;
    if (target.startsWith("Langsam")) await new Promise<void>((done) => waitFor.set(target, done));
    const failure = /^Fehler (\w+)/.exec(target)?.[1];
    if (failure && ai === "one") throw new ProviderError(failure as ProviderErrorCode);
    const other = target.startsWith("Xin");
    const evil = target.startsWith("Evil") ? '<img src=x onerror="document.title=1">' : "";
    const answers = [
      data.word
        ? word({ definition: evil || `Wort: ${data.word}`, ...(other && { lang: "other" }) })
        : { lang: other ? "other" : "de", corrected: target.replace(" für ", " auf ") + evil, issues: [{ from: "für", to: "auf", reasonVi: "warten đi với auf" }] },
      { lang: "de", options: [`${target} Danke.`, `Bitte: ${target}`], toneNoteVi: "Đoạn trên dùng du." },
    ];
    const value = answers.map((answer) => schema.safeParse(answer)).find((parsed) => parsed.success)?.data;
    return { value: value as never, usage: { input: 1, output: 1 } };
  },
});

const providers = [["one", "Eins"], ["two", "Zwei"]].map(([id = "", label = ""]) => ({ id, label, kind: "openai" as const, baseUrl: "https://x.example/", model: "m", keyEnv: "K", key: "k" }));
const api = createApp(
  { providers, devices: { test: hashToken(TOKEN) }, dailyLimit: 1000 },
  new Map(providers.map(({ id }) => [id, fakeAi(id)])),
  () => {},
);

let server: Server;
let origin: string;
let context: BrowserContext;
let dir: string;
let extension: string;

beforeAll(async () => {
  const listener = getRequestListener(async (request) => {
    seen.push({ headers: JSON.stringify([...request.headers]), body: await request.clone().text() });
    return api.fetch(request);
  });
  server = createServer((request, response) => {
    if (request.url?.startsWith("/v1/")) return listener(request, response);
    response.setHeader("content-type", "text/html; charset=utf-8");
    if (request.url === "/strict") response.setHeader("content-security-policy", "default-src 'none'");
    response.end('<!doctype html><title>SEITENTITEL</title><body style="font:18px sans-serif;padding:200px 40px"><p>FREMDE NACHRICHT</p><form></form>');
  });
  await new Promise<void>((done) => server.listen(0, "127.0.0.1", done));
  origin = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  dir = await mkdtemp(join(tmpdir(), "addon-e2e-"));
  const root = fileURLToPath(new URL("..", import.meta.url));
  await build({ root, browser: "chrome", mode: "test", outDir: join(dir, "out") });
  const built = join(dir, "out", "chrome-mv3-test");
  context = await chromium.launchPersistentContext(join(dir, "profile"), {
    channel: "chromium",
    args: [`--disable-extensions-except=${built}`, `--load-extension=${built}`],
  });
  const worker = context.serviceWorkers()[0] ?? (await context.waitForEvent("serviceworker"));
  extension = `chrome-extension://${new URL(worker.url()).host}`;
  // The first install opens the settings, and may take over a tab that a test has just opened.
  await vi.waitFor(() => expect(context.pages().some((page) => page.url().startsWith(extension))).toBe(true), { timeout: 10_000 });
}, 60_000);
afterAll(async () => {
  await context?.close();
  server?.closeAllConnections();
  server?.close();
  if (dir) await rm(dir, { recursive: true, force: true });
});

const test = base.extend<{ tab: Page }>({
  // oxlint-disable-next-line no-empty-pattern -- vitest reads the needed fixtures from this pattern
  tab: async ({}, use) => {
    const tab = await context.newPage();
    await tab.goto(origin);
    await use(tab);
    await tab.close();
  },
});

async function setUp(tab: Page, fill: { demo?: boolean; url?: string; token?: string }) {
  await tab.goto(`${extension}/options.html`);
  await tab.getByLabel("Dùng thử").setChecked(fill.demo ?? false);
  if (!fill.demo) {
    await tab.getByLabel("Địa chỉ server").fill(fill.url ?? origin);
    await tab.getByLabel("Mã truy cập").fill(fill.token ?? TOKEN);
  }
  await tab.getByRole("button").click();
  await vi.waitFor(async () => expect(await tab.locator("#result").textContent()).not.toMatch(/^(Đang.*|)$/), WAIT);
  const result = await tab.locator("#result").textContent();
  await tab.goto(origin);
  return result;
}
const card = (tab: Page) => tab.getByRole("dialog", { name: "Trợ lý viết" });
/** Fills a rich text box and double-clicks the first word. */
async function clickWord(tab: Page, text: string): Promise<Locator> {
  await tab.evaluate((content) => {
    const form = document.querySelector("form") as HTMLFormElement;
    form.innerHTML = "<div contenteditable=true></div>";
    (form.firstElementChild as HTMLElement).textContent = content;
  }, text);
  const box = tab.locator("[contenteditable]");
  await box.dblclick({ position: { x: 12, y: 10 } });
  return box;
}
/** Not expect.poll, which does not work in tests that run side by side. */
const WAIT = { timeout: 8000 };
const callsFor = (part: string) => calls.filter(({ user }) => user.target.includes(part));
const until = (locator: Locator) => locator.waitFor({ timeout: 8000 });

describe("before it is set up", () => {
  test("the card says what is missing and calls nothing", async ({ tab }) => {
    await clickWord(tab, "Neu hier.");
    await until(card(tab).getByText("Chưa cài địa chỉ server"));
    expect(seen).toEqual([]);
  });
  test("samples work without any server", async ({ tab }) => {
    expect(await setUp(tab, { demo: true })).toContain("Đã lưu");
    const box = await clickWord(tab, "Probe hier.");
    await until(card(tab).getByText("Nghĩa tiếng Việt sẽ hiện ở đây"));
    await card(tab).getByRole("button", { name: "[Probe]" }).click();
    await vi.waitFor(async () => expect(await box.textContent()).toBe("[Probe] hier."), WAIT);
    expect(seen).toEqual([]);
  });
  test("settings refuse an unsafe address and report a wrong token", async ({ tab }) => {
    expect(await setUp(tab, { url: "http://example.com" })).toContain("https://");
    expect(await setUp(tab, { token: "wrong" })).toContain("Mã truy cập không đúng");
    expect(await setUp(tab, {})).toBe("Kết nối được. AI đang có: Eins, Zwei.");
  });
});

describe.concurrent("set up", () => {
  test("a double-click shows the meaning, and nothing was asked before it", async ({ tab }) => {
    await clickWord(tab, "warte Bedeutung.");
    await until(card(tab).getByText("chờ, đợi"));
    expect(await card(tab).textContent()).toContain("auf + Akkusativ");
    expect(callsFor("Bedeutung").map(({ user }) => user.marked)).toEqual(["[[warte]] Bedeutung."]);
  });
  test("only text of the box is sent: no address, no title, no other text on the page", async ({ tab }) => {
    await clickWord(tab, "Privat ist privat.");
    await until(card(tab).getByText("Wort: Privat"));
    const { headers, body } = seen.find((request) => request.body.includes("Privat ist")) ?? { headers: "", body: "" };
    expect(Object.keys(JSON.parse(body)).toSorted()).toEqual(["passage", "provider", "word", "wordStart"]);
    expect(body).not.toMatch(/FREMDE|SEITENTITEL|127\.0\.0\.1/);
    expect(headers).not.toMatch(/referer/i);
  });
  test("the sentence tab corrects, and 'Thay' puts the text in and closes the card", async ({ tab }) => {
    const box = await clickWord(tab, "Ich warte für dich. Bis dann!");
    await card(tab).getByRole("button", { name: "Câu", exact: true }).click();
    await until(card(tab).getByText("warten đi với auf"));
    await card(tab).getByRole("button", { name: "Thay", exact: true }).click();
    await vi.waitFor(async () => expect(await box.textContent()).toBe("Ich warte auf dich. Bis dann!"), WAIT);
    await card(tab).waitFor({ state: "detached" });
  });
  test("each tone asks once and shows the note", async ({ tab }) => {
    await clickWord(tab, "Ton ist wichtig.");
    await card(tab).getByRole("button", { name: "Câu", exact: true }).click();
    await until(card(tab).getByText("Không thấy lỗi"));
    for (const name of ["Lịch sự", "Thân mật", "Lịch sự"]) {
      await card(tab).getByRole("button", { name }).click();
      await until(card(tab).getByText("Đoạn trên dùng du."));
    }
    // One lookup, one correction, two tones.
    expect(callsFor("Ton ist")).toHaveLength(4);
  });
  test("a selection offers the button first and asks only after a click on it", async ({ tab }) => {
    const box = await clickWord(tab, "Zwei Worte markiert.");
    await until(card(tab).getByText("Wort: Zwei"));
    await tab.keyboard.press("Escape");
    await box.press("Control+a");
    await until(tab.getByRole("button", { name: "Sửa câu" }));
    expect(callsFor("Worte")).toHaveLength(1);
    await tab.getByRole("button", { name: "Sửa câu" }).click();
    await until(card(tab).getByText("Không thấy lỗi"));
    expect(await card(tab).getByRole("button", { name: "Từ", exact: true }).count()).toBe(0);
  });
  test("a message sent while waiting is not written back", async ({ tab }) => {
    const box = await clickWord(tab, "Gesendet für dich.");
    await card(tab).getByRole("button", { name: "Câu", exact: true }).click();
    await until(card(tab).getByText("warten đi với auf"));
    await box.evaluate((element) => (element.textContent = ""));
    await card(tab).getByRole("button", { name: "Thay", exact: true }).click();
    await until(card(tab).getByText("Câu đã thay đổi"));
    expect(await box.textContent()).toBe("");
  });
  test("a page that refuses the text gets 'Chép'", async ({ tab }) => {
    await context.grantPermissions(["clipboard-read", "clipboard-write"], { origin });
    const box = await clickWord(tab, "Stur für immer.");
    await box.evaluate((element) => element.addEventListener("input", () => (element.textContent = "Stur für immer.")));
    await card(tab).getByRole("button", { name: "Câu", exact: true }).click();
    await card(tab).getByRole("button", { name: "Thay", exact: true }).click();
    await card(tab).getByRole("button", { name: "Chép", exact: true }).click();
    await until(card(tab).getByText("Đã chép."));
    expect(await tab.evaluate(() => navigator.clipboard.readText())).toBe("Stur auf immer.");
    expect(await box.textContent()).toBe("Stur für immer.");
  });
  test("a late answer does not show up on the next card", async ({ tab }) => {
    await clickWord(tab, "Langsam eins.");
    await vi.waitFor(() => expect(waitFor.has("Langsam eins.")).toBe(true), WAIT);
    await clickWord(tab, "Danach zwei.");
    await until(card(tab).getByText("Wort: Danach"));
    waitFor.get("Langsam eins.")?.();
    await tab.waitForTimeout(300);
    expect(await card(tab).count()).toBe(1);
    expect(await card(tab).textContent()).toContain("Wort: Danach");
  });
  test("an answer that arrives while a button is held down does not swallow the click", async ({ tab }) => {
    await clickWord(tab, "Langsam für mich.");
    await vi.waitFor(() => expect(waitFor.has("Langsam für mich.")).toBe(true), WAIT);
    await card(tab).getByRole("button", { name: "Câu", exact: true }).hover();
    await tab.mouse.down();
    waitFor.get("Langsam für mich.")?.();
    await tab.waitForTimeout(300);
    await tab.mouse.up();
    await vi.waitFor(() => expect(callsFor("Langsam für mich.")).toHaveLength(2), WAIT);
  });
  test("another language is named, not guessed", async ({ tab }) => {
    await clickWord(tab, "Xin chào.");
    await until(card(tab).getByText("Chỉ hỗ trợ tiếng Đức và tiếng Anh"));
  });
  test("HTML from an AI stays text", async ({ tab }) => {
    await clickWord(tab, "Evil ist das.");
    await until(card(tab).getByText("<img src=x"));
    expect(await card(tab).locator("img").count()).toBe(0);
    expect(await tab.title()).toBe("SEITENTITEL");
  });
  test("an error names the AI, offers a retry, and never asks another AI by itself", async ({ tab }) => {
    await clickWord(tab, "Fehler provider_quota hier.");
    await until(card(tab).getByText("Eins đã hết hạn mức. Thử AI khác."));
    await card(tab).getByRole("button", { name: "Thử lại" }).click();
    await vi.waitFor(() => expect(callsFor("provider_quota").map(({ ai }) => ai)).toEqual(["one", "one"]), WAIT);
    expect(await card(tab).getByRole("combobox").locator("option").allTextContents()).toEqual(["Eins", "Zwei"]);
  });
  test("a page cannot fake the click or read the settings", async ({ tab }) => {
    await tab.evaluate(() => {
      (document.querySelector("form") as HTMLFormElement).innerHTML = "<textarea>Falsch geklickt.</textarea>";
      const box = document.querySelector("textarea") as HTMLTextAreaElement;
      box.focus();
      box.setSelectionRange(0, 6);
      box.dispatchEvent(new MouseEvent("dblclick", { bubbles: true, composed: true }));
    });
    await tab.waitForTimeout(300);
    expect(await card(tab).count()).toBe(0);
    expect(callsFor("Falsch")).toEqual([]);
    expect(await tab.evaluate(() => typeof (globalThis as { chrome?: { storage?: unknown } }).chrome?.storage)).toBe("undefined");
  });
  test("Esc closes the card and does not reach the page", async ({ tab }) => {
    await tab.evaluate(() => document.addEventListener("keydown", (event) => { if (event.key === "Escape") document.title = "CHAT ZU"; }, true));
    await clickWord(tab, "Escape bitte.");
    await until(card(tab).getByText("Wort: Escape"));
    await tab.keyboard.press("Escape");
    expect(await card(tab).count()).toBe(0);
    expect(await tab.title()).toBe("SEITENTITEL");
  });
  test("the card keeps its looks on a page with a strict content security policy", async ({ tab }) => {
    await tab.goto(`${origin}/strict`);
    await clickWord(tab, "Streng ist es.");
    await until(card(tab).getByText("Wort: Streng"));
    expect(await card(tab).evaluate((element) => getComputedStyle(element).display)).toBe("flex");
  });
  test("the card stays inside a small window", async ({ tab }) => {
    await tab.setViewportSize({ width: 420, height: 420 });
    await clickWord(tab, "Klein ist es.");
    await until(card(tab).getByText("Wort: Klein"));
    const box = await card(tab).boundingBox();
    expect(box && box.x >= 0 && box.y >= 0 && box.x + box.width <= 420 && box.y + box.height <= 420).toBe(true);
  });
});

describe("settings that hold for every page", () => {
  test("another AI is used after it was chosen, also on the next card", async ({ tab }) => {
    await clickWord(tab, "Fehler provider_key wechselt.");
    await until(card(tab).getByText("Eins từ chối API key"));
    await card(tab).getByRole("combobox").selectOption("Zwei");
    await until(card(tab).getByText("Wort: Fehler"));
    await clickWord(tab, "Nochmal bitte.");
    await until(card(tab).getByText("Wort: Nochmal"));
    expect(callsFor("Nochmal").map(({ ai }) => ai)).toEqual(["two"]);
  });
  test("a site that is switched off stays quiet", async ({ tab }) => {
    const [worker] = context.serviceWorkers();
    const store = (sites: string[]) => worker?.evaluate((disabledSites) => (globalThis as any).chrome.storage.local.set({ disabledSites }), sites);
    await store(["127.0.0.1"]);
    await clickWord(tab, "Still hier.");
    await tab.waitForTimeout(300);
    expect(await card(tab).count()).toBe(0);
    expect(callsFor("Still")).toEqual([]);
    await store([]);
  });
});
