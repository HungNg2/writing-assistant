import { fileURLToPath } from "node:url";
import { build } from "esbuild";
import { type Browser, chromium, type Page } from "playwright";
import { afterAll, beforeAll, describe, expect, test as base, vi } from "vitest";
import type { Kind, TestPage } from "./pages/editors.ts";

declare const page: TestPage;

// On a busy computer a single click in one of many tabs has taken 3 seconds.
vi.setConfig({ testTimeout: 20_000 });

const KINDS: Kind[] = ["textarea", "contenteditable", "lexical", "prosemirror"];
const TEXT = "die Frau, die lacht\nzweite Zeile";

let browser: Browser;
let script: string;
beforeAll(async () => {
  const entry = fileURLToPath(new URL("pages/editors.ts", import.meta.url));
  const [built, launched] = await Promise.all([
    build({ entryPoints: [entry], bundle: true, write: false, format: "iife", logLevel: "error" }),
    chromium.launch(),
  ]);
  script = built.outputFiles[0]?.text ?? "";
  browser = launched;
});
afterAll(() => browser?.close());
// Most of a test is waiting for the page, so the tests run side by side, each in its own tab.
const test = base.extend<{ tab: Page }>({
  // oxlint-disable-next-line no-empty-pattern -- vitest reads the needed fixtures from this pattern
  tab: async ({}, use) => {
    const context = await browser.newContext();
    const tab = await context.newPage();
    await tab.setContent('<!doctype html><body style="font:18px sans-serif"><form></form>');
    await tab.addScriptTag({ content: script });
    await use(tab);
    await context.close();
  },
});

/** Not expect.poll, which does not work in tests that run side by side. */
const WAIT = { timeout: 8000 };
const open = (tab: Page, kind: Kind) => tab.evaluate((k) => page.open(k), kind);
const text = (tab: Page) => tab.evaluate(() => page.field?.text());
const model = (tab: Page) => tab.evaluate(() => page.editor?.model());
const replace = (tab: Page, start: number, end: number, expected: string, next: string) =>
  tab.evaluate(([s, e, was, now]) => page.field?.replace({ start: s, end: e }, was, now), [start, end, expected, next] as const);

describe.concurrent.each(KINDS)("%s", (kind) => {
  test("reads the lines and the bold part", async ({ tab }) => {
    await open(tab, kind);
    expect(await text(tab)).toBe(TEXT);
  });
  test("replaces the second 'die', sends nothing, and Ctrl+Z brings the text back", async ({ tab }) => {
    await open(tab, kind);
    expect(await replace(tab, 10, 13, "die", "jene")).toBe("replaced");
    expect(await model(tab)).toBe("die Frau, jene lacht\nzweite Zeile");
    expect(await tab.evaluate(() => [page.keys, page.submits])).toEqual([0, 0]);
    await tab.keyboard.press("Control+z");
    await vi.waitFor(async () => expect(await model(tab)).toBe(TEXT), WAIT);
  });
  test("replaces a whole sentence that has a bold part, and one on the second line", async ({ tab }) => {
    await open(tab, kind);
    expect(await replace(tab, 0, 19, "die Frau, die lacht", "Sie lacht. 🙂")).toBe("replaced");
    expect(await replace(tab, 14, 26, "zweite Zeile", "Ende")).toBe("replaced");
    expect(await model(tab)).toBe("Sie lacht. 🙂\nEnde");
  });
  test("a text that changed meanwhile is left alone", async ({ tab }) => {
    await open(tab, kind);
    expect(await replace(tab, 10, 13, "das", "jene")).toBe("changed");
    expect(await model(tab)).toBe(TEXT);
  });
  test("an emptied box stays empty", async ({ tab }) => {
    await open(tab, kind);
    await tab.evaluate(() => page.editor?.box.focus());
    await tab.keyboard.press("Control+a");
    await tab.keyboard.press("Delete");
    expect(await replace(tab, 10, 13, "die", "jene")).toBe("changed");
    expect((await text(tab))?.trim()).toBe("");
  });
  test("reads the selection", async ({ tab }) => {
    await open(tab, kind);
    await tab.evaluate(() => page.editor?.box.focus());
    await tab.keyboard.press("Control+Home");
    for (let i = 0; i < 10; i++) await tab.keyboard.press("ArrowRight");
    for (let i = 0; i < 4; i++) await tab.keyboard.press("Shift+ArrowRight");
    expect(await tab.evaluate(() => page.field?.selection())).toEqual({ start: 10, end: 14 });
    await tab.keyboard.press("Control+a");
    expect(await tab.evaluate(() => page.field?.selection())).toEqual({ start: 0, end: TEXT.length });
  });
});

describe.concurrent("reading", () => {
  test.for<[string, string, string]>([
    ["br", "<div contenteditable>eins<br>zwei</div>", "eins\nzwei"],
    ["p and an empty line", "<div contenteditable><p>eins</p><p><br></p><p>zwei</p></div>", "eins\n\nzwei"],
    ["emoji images", '<div contenteditable>Hallo <img alt="🙂"> du</div>', "Hallo 🙂 du"],
    ["non-breaking spaces and source line breaks", "<div contenteditable>eins&nbsp;zwei\ndrei</div>", "eins zwei drei"],
  ])("%s", async ([, html, expected], { tab }) => {
    await tab.evaluate((h) => page.openHtml(h), html);
    expect((await text(tab))?.replace(/\n+$/, "")).toBe(expected);
  });
  test("an emoji image is replaced together with its sentence", async ({ tab }) => {
    await tab.evaluate(() => page.openHtml('<div contenteditable>Halo <img alt="🙂"></div>'));
    expect(await replace(tab, 0, 7, "Halo 🙂", "Hallo 🙂")).toBe("replaced");
    expect(await text(tab)).toBe("Hallo 🙂");
  });
});

describe.concurrent("boxes that are left alone", () => {
  test.for([
    "<input type=password>", "<input type=email>", "<input autocomplete=cc-number>", '<input autocomplete="billing cc-name">',
    "<input autocomplete=one-time-code>", "<input autocomplete=current-password>", "<input readonly>", "<textarea disabled></textarea>",
    "<div>text</div>", "<button>x</button>",
  ])("%s", async (html, { tab }) => {
    await tab.evaluate((h) => page.openHtml(h), html);
    expect(await tab.evaluate(() => page.field)).toBeNull();
  });
  test.for(["<input>", "<input type=search>", "<textarea></textarea>", "<div contenteditable=plaintext-only></div>"])("but not %s", async (html, { tab }) => {
    await tab.evaluate((h) => page.openHtml(h), html);
    expect(await tab.evaluate(() => page.field !== null)).toBe(true);
  });
  test("a click inside a rich box finds the whole box", async ({ tab }) => {
    await open(tab, "contenteditable");
    expect(await tab.evaluate(() => page.fieldFrom(document.querySelector("b"))?.text())).toBe(TEXT);
  });
});

describe.concurrent("boxes that refuse the text", () => {
  test.for<[string, () => void]>([
    ["puts the old text back", () => {
      const box = document.querySelector("[contenteditable]") as HTMLElement;
      const old = box.innerHTML;
      new MutationObserver(() => { if (box.innerHTML !== old) box.innerHTML = old; }).observe(box, { subtree: true, childList: true, characterData: true });
    }],
    ["puts it back a moment later", () => {
      const box = document.querySelector("[contenteditable]") as HTMLElement;
      const old = box.innerHTML;
      box.addEventListener("input", () => setTimeout(() => (box.innerHTML = old), 150));
    }],
  ])("%s", async ([, refuse], { tab }) => {
    await open(tab, "contenteditable");
    await tab.evaluate(refuse);
    expect(await replace(tab, 10, 13, "die", "jene")).toBe("unsupported");
    expect(await text(tab)).toBe(TEXT);
  });
  test("a text that is too long for the box is not cut off", async ({ tab }) => {
    await tab.evaluate(() => page.openHtml("<input maxlength=5 value=Hallo>"));
    expect(await replace(tab, 0, 5, "Hallo", "Guten Tag")).toBe("unsupported");
    expect(await text(tab)).toBe("Hallo");
  });
  test("a box that left the page counts as changed", async ({ tab }) => {
    await open(tab, "textarea");
    await tab.evaluate(() => page.editor?.box.remove());
    expect(await replace(tab, 10, 13, "die", "jene")).toBe("changed");
  });
});
