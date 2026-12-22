// THROWAWAY (issue #1): double-click a word in a text box, then try two ways to
// replace it. Nothing leaves the page: there is no network call in this file.
(() => {
  const MARK = "[OK]";
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  let host;

  const isField = (el) => el instanceof HTMLTextAreaElement || (el instanceof HTMLInputElement && ["text", "search"].includes(el.type));

  // On Windows a double-click also selects the space after the word.
  const trimmed = (t) => {
    const word = t.text.slice(t.start, t.end);
    return { ...t, start: t.start + word.length - word.trimStart().length, end: t.end - (word.length - word.trimEnd().length) };
  };

  function capture(event) {
    const el = event.composedPath()[0];
    if (isField(el)) return trimmed({ el, start: el.selectionStart, end: el.selectionEnd, text: el.value });
    let root = el instanceof Element ? el : el.parentElement;
    if (!root?.isContentEditable) return null;
    while (root.parentElement?.isContentEditable) root = root.parentElement;
    const range = getSelection().getRangeAt(0);
    const before = document.createRange();
    before.selectNodeContents(root);
    before.setEnd(range.startContainer, range.startOffset);
    const start = before.toString().length;
    return trimmed({ el: root, start, end: start + range.toString().length, text: root.textContent });
  }

  const read = (t) => (isField(t.el) ? t.el.value : t.el.textContent);

  function select(t) {
    t.el.focus();
    if (isField(t.el)) return t.el.setSelectionRange(t.start, t.end);
    // Rebuilt from offsets: an editor may have replaced its text nodes meanwhile.
    const range = document.createRange();
    const walker = document.createTreeWalker(t.el, NodeFilter.SHOW_TEXT);
    let pos = 0, started = false;
    for (let n = walker.nextNode(); n; n = walker.nextNode()) {
      const next = pos + n.length;
      if (!started && t.start < next) { range.setStart(n, t.start - pos); started = true; }
      if (started && t.end <= next) { range.setEnd(n, t.end - pos); break; }
      pos = next;
    }
    const sel = getSelection();
    sel.removeAllRanges();
    sel.addRange(range);
  }

  const ways = {
    A: () => document.execCommand("insertText", false, MARK),
    B: (t) => {
      // In Firefox the page can only read objects made in its own world.
      const page = window.wrappedJSObject ?? window;
      const data = new page.DataTransfer();
      data.setData("text/plain", MARK);
      const init = { bubbles: true, cancelable: true, clipboardData: data };
      const pageInit = typeof cloneInto === "function" ? Object.assign(new page.Object(), init) : init;
      t.el.dispatchEvent(new page.ClipboardEvent("paste", pageInit));
    },
  };

  async function attempt(name, t) {
    if (read(t) !== t.text) return "ô đã đổi, không thay";
    select(t);
    await sleep(50); // editors copy the DOM selection into their model asynchronously
    try { ways[name](t); } catch (e) { return `lỗi: ${e.message}`; }
    await sleep(300);
    const now = read(t);
    if (now === t.text.slice(0, t.start) + MARK + t.text.slice(t.end)) return "GIỮ ĐƯỢC";
    return now === t.text ? "bị trả lại hoặc không có tác dụng" : "SAI NỘI DUNG";
  }

  function show(t, x, y) {
    host?.remove();
    host = document.createElement("div");
    host.id = "spike-replace";
    host.style.cssText = `position:fixed;z-index:2147483647;left:${Math.min(x, innerWidth - 330)}px;top:${Math.max(8, y - 90)}px`;
    const box = document.createElement("div");
    box.style.cssText = "font:14px sans-serif;background:#fff;color:#111;border:1px solid #888;border-radius:8px;padding:8px;width:300px";
    const out = document.createElement("div");
    out.textContent = `Từ: ${t.text.slice(t.start, t.end)}`;
    for (const name of ["A", "B"]) {
      const b = document.createElement("button");
      b.textContent = `Cách ${name}`;
      b.style.cssText = "margin:0 6px 6px 0;padding:6px 10px";
      b.dataset.way = name;
      b.onclick = async () => { out.textContent = `Cách ${name}: ${await attempt(name, t)}`; out.dataset.done = name; };
      box.append(b);
    }
    // Keep the caret in the text box when the popup is clicked.
    host.addEventListener("mousedown", (e) => e.preventDefault());
    box.append(out);
    host.attachShadow({ mode: "open" }).append(box);
    document.documentElement.append(host);
  }

  addEventListener("dblclick", (e) => {
    if (host && e.composedPath().includes(host)) return;
    const t = capture(e);
    if (t && t.end > t.start) show(t, e.clientX, e.clientY);
  }, true);
  addEventListener("keydown", (e) => { if (e.key === "Escape") host?.remove(); }, true);
})();
