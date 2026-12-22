import { chromium } from "playwright";
import { createServer } from "node:http";
import { cp, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
const server = createServer(async (q, r) => {
  try { const b = await readFile("out/pages" + q.url); r.setHeader("content-type", q.url.endsWith(".js") ? "text/javascript" : "text/html"); r.end(b); } catch { r.statusCode = 404; r.end(); }
}).listen(0, "127.0.0.1");
await new Promise((r) => server.once("listening", r));
// The real addon in its isolated world; only the test copy may run on 127.0.0.1.
const dir = await mkdtemp(join(tmpdir(), "spike-"));
await cp("addon", join(dir, "ext"), { recursive: true });
const manifest = JSON.parse(await readFile("addon/manifest.json", "utf8"));
manifest.content_scripts[0].matches = ["http://127.0.0.1/*"];
await writeFile(join(dir, "ext/manifest.json"), JSON.stringify(manifest));
const browser = await chromium.launchPersistentContext(join(dir, "profile"), {
  channel: "chromium", args: [`--disable-extensions-except=${join(dir, "ext")}`, `--load-extension=${join(dir, "ext")}`],
});
const START = "die Frau, die lacht", WANT = "die Frau, [OK] lacht";
const rows = [];
for (const name of ["textarea", "contenteditable", "lexical", "prosemirror"]) for (const way of ["A", "B"]) {
  const page = await browser.newPage();
  await page.goto(`http://127.0.0.1:${server.address().port}/${name}.html`);
  const pos = await page.evaluate((isTa) => {
    const b = document.getElementById("box");
    if (isTa) { // measure with a mirror: textareas have no text rects
      const c = document.createElement("canvas").getContext("2d"); c.font = getComputedStyle(b).font;
      const r = b.getBoundingClientRect(); return { x: r.x + 3 + c.measureText("die Frau, d").width, y: r.y + 10 };
    }
    const n = b.querySelector("b,strong").getBoundingClientRect(); return { x: n.x + n.width / 2, y: n.y + n.height / 2 };
  }, name === "textarea");
  if (process.env.WINDOWS) await page.evaluate(() => window.addEventListener("mouseup", (e) => {
    if (e.detail !== 2) return;
    const b = document.getElementById("box");
    if (b.value !== undefined) b.setSelectionRange(b.selectionStart, 14);
    else getSelection().modify("extend", "forward", "character");
  }));
  await page.mouse.dblclick(pos.x, pos.y);
  await page.locator(`#spike-replace button[data-way=${way}]`).click();
  await page.locator("#spike-replace [data-done]").waitFor();
  const said = await page.locator("#spike-replace [data-done]").textContent();
  const model = await page.evaluate(() => window.modelText());
  await page.keyboard.press("Control+z"); await page.waitForTimeout(200);
  const undone = await page.evaluate(() => window.modelText());
  const { keys, submits } = await page.evaluate(() => ({ keys, submits }));
  rows.push({ page: name, way, popup: said, model, modelOk: model === WANT, undoOk: model === WANT ? undone === START : "-", keys, submits });
  await page.close();
}
console.table(rows);
await browser.close(); server.close(); await rm(dir, { recursive: true });
