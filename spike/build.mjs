import { build } from "esbuild";
import { mkdir, writeFile } from "node:fs/promises";
await mkdir("out/pages", { recursive: true });
const page = (body, js) => `<!doctype html><meta charset="utf-8"><body style="padding:120px 20px;font:18px sans-serif"><form>${body}</form>
<script>window.keys=0;window.submits=0;addEventListener("keydown",e=>{if(!e.isTrusted)window.keys++},true);addEventListener("submit",e=>{e.preventDefault();window.submits++})</script>
${js ? `<script src="${js}"></script>` : `<script>window.modelText=()=>{const b=document.getElementById("box");return b.value??b.textContent}</script>`}`;
await writeFile("out/pages/textarea.html", page(`<textarea id="box" rows="4" cols="40">die Frau, die lacht</textarea>`));
await writeFile("out/pages/contenteditable.html", page(`<div id="box" contenteditable="true">die Frau, <b>die</b> lacht</div>`));
for (const n of ["lexical", "prosemirror"]) {
  await build({ entryPoints: [`pages/${n}.js`], bundle: true, outfile: `out/pages/${n}.bundle.js`, logLevel: "error" });
  await writeFile(`out/pages/${n}.html`, page(n === "lexical" ? `<div id="box" contenteditable="true"></div>` : `<div id="mount"></div>`, `${n}.bundle.js`));
}
