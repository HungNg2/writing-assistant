import { execFileSync } from "node:child_process";
import { mkdtemp, rm } from "node:fs/promises";
import { createServer, type IncomingHttpHeaders, type Server } from "node:http";
import type { AddressInfo } from "node:net";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { build as bundle } from "esbuild";
import { Builder, Button, Key, Origin, type WebElement } from "selenium-webdriver";
import firefox from "selenium-webdriver/firefox.js";
import { afterAll, beforeAll, beforeEach, describe, expect, test, vi } from "vitest";
import { build } from "wxt";
import type { Kind, TestPage } from "./pages/editors.ts";

// The real extension in real Firefox. Runs only where FIREFOX_BIN and GECKODRIVER_BIN are set: see docs/quy-trinh.md.
const { FIREFOX_BIN = "", GECKODRIVER_BIN = "" } = process.env;

declare const page: TestPage;

const TEXT = "die Frau, die lacht\nzweite Zeile";
const MEANING = {
  lang: "de", lemma: "die", partOfSpeech: "Artikel", article: null, plural: null, definition: "Artikel",
  meaningVi: "từ server", usage: null, synonyms: [{ form: "jene", lemma: "jener" }],
};
const WAIT = { timeout: 4000, interval: 50 };

describe.skipIf(!FIREFOX_BIN || !GECKODRIVER_BIN)("Firefox", () => {
  let driver: firefox.Driver;
  let server: Server;
  let origin: string;
  let dir: string;
  let settingsTab: string;
  let pageTab: string;
  const calls: { headers: IncomingHttpHeaders; body: string }[] = [];

  beforeAll(async () => {
    dir = await mkdtemp(join(tmpdir(), "firefox-e2e-"));
    const root = fileURLToPath(new URL("..", import.meta.url));
    const [script] = await Promise.all([
      bundle({ entryPoints: [join(root, "test/pages/editors.ts")], bundle: true, write: false, format: "iife", logLevel: "error" }),
      build({ root, browser: "firefox", manifestVersion: 3, mode: "test", outDir: dir }),
    ]);
    execFileSync("zip", ["-qr", join(dir, "addon.xpi"), "."], { cwd: join(dir, "firefox-mv3-test") });

    server = createServer(async (request, response) => {
      const url = request.url ?? "";
      const send = (type: string, body: string) => response.setHeader("content-type", `${type}; charset=utf-8`).end(body);
      if (url === "/editors.js") return send("text/javascript", script.outputFiles[0]?.text ?? "");
      if (url.startsWith("/v1/")) {
        let body = "";
        for await (const chunk of request) body += chunk;
        calls.push({ headers: request.headers, body });
        return send("application/json", JSON.stringify(url === "/v1/providers" ? [{ id: "g", label: "Gemini" }] : MEANING));
      }
      if (url === "/strict") response.setHeader("content-security-policy", "default-src 'none'; script-src 'self'; style-src 'self'");
      send("text/html", "<!doctype html><body><br><br><form></form><script src=/editors.js></script>");
    });
    await new Promise<void>((done) => server.listen(0, "127.0.0.1", done));
    origin = `http://localhost:${(server.address() as AddressInfo).port}`;

    const options = new firefox.Options().setBinary(FIREFOX_BIN).addArguments("-headless");
    // Without this flag the driver may not open an extension's own pages.
    const service = new firefox.ServiceBuilder(GECKODRIVER_BIN).addArguments("--allow-system-access");
    driver = (await new Builder().forBrowser("firefox").setFirefoxOptions(options).setFirefoxService(service).build()) as firefox.Driver;
    await driver.manage().window().setRect({ width: 900, height: 800 });
    await driver.installAddon(join(dir, "addon.xpi"), true);
    // The settings open by themselves after the first install.
    await vi.waitFor(async () => {
      for (const tab of await driver.getAllWindowHandles()) {
        await driver.switchTo().window(tab);
        if ((await driver.getCurrentUrl()).endsWith("/options.html")) return (settingsTab = tab);
      }
      throw new Error("no settings page");
    }, { timeout: 10_000 });
    await driver.switchTo().newWindow("tab");
    pageTab = await driver.getWindowHandle();
  }, 60_000);
  afterAll(async () => {
    await driver?.quit();
    server?.closeAllConnections();
    server?.close();
    if (dir) await rm(dir, { recursive: true, force: true });
  });
  beforeEach(() => driver.switchTo().window(pageTab));

  async function setUp(fill: { demo: true } | { url: string; token: string }): Promise<string> {
    await driver.switchTo().window(settingsTab);
    const demo = driver.findElement({ id: "demo" });
    if ((await demo.isSelected()) !== "demo" in fill) await demo.click();
    if ("url" in fill) {
      await driver.findElement({ id: "serverUrl" }).sendKeys(fill.url);
      await driver.findElement({ id: "token" }).sendKeys(fill.token);
    }
    await driver.findElement({ css: "button" }).click();
    const result = await vi.waitFor(async () => {
      const text = await driver.findElement({ id: "result" }).getText();
      expect(text).not.toMatch(/^(Đang.*|)$/);
      return text;
    }, WAIT);
    await driver.switchTo().window(pageTab);
    return result;
  }
  const open = async (path: string, kind: Kind) => {
    await driver.get(origin + path);
    await driver.executeScript((k: Kind) => page.open(k), kind);
  };
  /** Double-clicks the second "die". */
  async function clickWord() {
    const [x = 0, y = 0] = await driver.executeScript<number[]>(() => {
      const box = page.editor?.box as HTMLElement;
      if (box instanceof HTMLTextAreaElement) {
        const context = document.createElement("canvas").getContext("2d") as CanvasRenderingContext2D;
        context.font = getComputedStyle(box).font;
        const { x: left, y: top } = box.getBoundingClientRect();
        return [left + 4 + context.measureText("die Frau, d").width, top + 12];
      }
      const walker = document.createTreeWalker(box, NodeFilter.SHOW_TEXT);
      const range = document.createRange();
      for (let node = walker.nextNode(), start = 0; node; start += (node as Text).length, node = walker.nextNode()) {
        if (start + (node as Text).length <= 11) continue;
        range.setStart(node, 11 - start);
        range.setEnd(node, 12 - start);
        break;
      }
      const { x: left, y: top, width, height } = range.getBoundingClientRect();
      return [left + width / 2, top + height / 2];
    });
    const mouse = driver.actions({ async: true });
    await mouse.move({ x: Math.round(x), y: Math.round(y), origin: Origin.VIEWPORT, duration: 0 }).press(Button.LEFT).release(Button.LEFT).press(Button.LEFT).release(Button.LEFT).perform();
  }
  const card = () => driver.executeScript<WebElement | null>(() => document.documentElement.lastElementChild?.shadowRoot?.querySelector(".card") ?? null);
  /** Looks again when the card was drawn anew in between. */
  const press = (label: string) =>
    vi.waitFor(async () => {
      for (const button of (await (await card())?.findElements({ css: "button" })) ?? []) {
        if ((await button.getText()) === label) return button.click();
      }
      throw new Error(`no button "${label}"`);
    }, WAIT);
  const model = async () => (await driver.executeScript<string>(() => page.editor?.model())).replace(/\n$/, "");
  const becomes = (text: string) => vi.waitFor(async () => expect(await model()).toBe(text), WAIT);
  const undo = () => driver.actions().keyDown(Key.CONTROL).sendKeys("z").keyUp(Key.CONTROL).perform();

  test("the settings take the sample mode", async () => {
    expect(await setUp({ demo: true })).toContain("Đã lưu");
  });
  test.each<Kind>(["textarea", "contenteditable", "lexical", "prosemirror"])("%s: a word and a sentence are replaced and undone", async (kind) => {
    await open("/", kind);
    await clickWord();
    await press("[die]");
    await becomes(TEXT.replace(", die", ", [die]"));
    // The card closes once the page has kept the text.
    await vi.waitFor(async () => expect(await card()).toBeNull(), WAIT);
    await undo();
    await becomes(TEXT);
    await clickWord();
    await press("Câu");
    await press("Thay");
    await becomes(TEXT.replace("lacht", "lacht [đã sửa]"));
    await vi.waitFor(async () => expect(await card()).toBeNull(), WAIT);
    await undo();
    await becomes(TEXT);
    expect(await driver.executeScript(() => [page.keys, page.submits])).toEqual([0, 0]);
  }, 15_000);
  test("the card keeps its looks on a page with a strict content security policy", async () => {
    await open("/strict", "contenteditable");
    await clickWord();
    await vi.waitFor(async () => expect(await card()).not.toBeNull(), WAIT);
    const display = await driver.executeScript(() => getComputedStyle(document.documentElement.lastElementChild?.shadowRoot?.querySelector(".card") as Element).display);
    expect(display).toBe("flex");
  });
  test("the sample mode calls no server; after that the answers come from the server", async () => {
    expect(calls).toEqual([]);
    expect(await setUp({ url: origin, token: "token-1" })).toBe("Kết nối được. AI đang có: Gemini.");
    await open("/", "lexical");
    await clickWord();
    await press("jene");
    await becomes(TEXT.replace(", die", ", jene"));
    const lookup = calls.find(({ body }) => body);
    expect(lookup?.headers.authorization).toBe("Bearer token-1");
    expect(lookup?.headers.referer).toBeUndefined();
    expect(JSON.parse(lookup?.body ?? "")).toEqual({
      provider: "g", word: "die", wordStart: 10, passage: { before: "", target: "die Frau, die lacht", after: "\nzweite Zeile" },
    });
  });
});
