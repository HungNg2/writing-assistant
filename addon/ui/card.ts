import type { CorrectResult, LookupResult, RewriteResult, Tone } from "@writing-assistant/shared";
import { MAX_TARGET } from "@writing-assistant/shared/limits";
import type { Field } from "../lib/field.ts";
import { type Answers, type Asker, type Problem, problemText, type Reply } from "../lib/messages.ts";
import { passageFor, type Span } from "../lib/passage.ts";
import { CARD_STYLE } from "./card-style.ts";
import { h, openHost } from "./dom.ts";

export type CardOptions = {
  field: Field;
  /** The sentence or the selected text. */
  target: Span;
  /** The clicked word inside `target`. Null for a selection: then there is no "Từ" tab. */
  word: Span | null;
  at: { x: number; y: number };
  ask: Asker;
  onClose: () => void;
};

const TONES: [Tone, string][] = [["natural", "Tự nhiên"], ["polite", "Lịch sự"], ["casual", "Thân mật"], ["concise", "Ngắn gọn"], ["humanize", "Humanize"]];
const ONLY_DE_EN = "Chỉ hỗ trợ tiếng Đức và tiếng Anh.";

/** Undefined: not asked yet. */
type Loaded<T> = Reply<T> | "loading" | undefined;

export function openCard({ field, target, word, at, ask, onClose }: CardOptions): { host: HTMLElement; close(): void } {
  const { host, root } = openHost(CARD_STYLE);
  const card = h("div", { class: "card" });
  card.setAttribute("role", "dialog");
  card.setAttribute("aria-label", "Trợ lý viết");
  root.append(card);
  placeAt(host, card, at);

  const text = field.text();
  const passage = passageFor(text, target);

  let tab: "word" | "sentence" = word ? "word" : "sentence";
  let providers: Answers["providers"] | undefined;
  let lookup: Loaded<LookupResult>;
  let correct: Loaded<CorrectResult>;
  let tone: Tone | undefined;
  let rewrites: Partial<Record<Tone, Loaded<RewriteResult>>> = {};
  let copyOnly = false;
  let notice = "";
  let busy = false;
  /** Goes up when another AI is chosen, so that late answers of the old one are dropped. */
  let round = 0;

  // Drawing the card anew between press and release would replace the button and lose the click.
  let isPressed = false;
  let isStale = false;
  card.addEventListener("mousedown", (event) => {
    // A menu may keep the release to itself.
    if (event.target instanceof HTMLSelectElement) return;
    isPressed = true;
    const release = () => {
      isPressed = false;
      if (isStale) render();
    };
    // The click comes directly after this event.
    addEventListener("mouseup", () => setTimeout(release), { once: true, capture: true });
  });

  const aiName = () => providers?.list.find(({ id }) => id === providers?.chosen)?.label ?? "AI";

  async function load<T>(request: () => Promise<Reply<T>>, store: (state: Loaded<T>) => void) {
    const mine = round;
    store("loading");
    render();
    const reply: Reply<T> = passage.target.length > MAX_TARGET ? { ok: false, error: "too_long" } : await request();
    if (mine !== round || !host.isConnected) return;
    store(reply);
    render();
    // The first attempt may have failed before the list of AIs could be read.
    if (!providers && reply.ok) void loadProviders();
  }
  const loadWord = (span: Span) =>
    load(
      () => ask({ action: "lookup", body: { passage, word: text.slice(span.start, span.end), wordStart: span.start - target.start } }),
      (state) => (lookup = state),
    );
  const loadCorrection = () => load(() => ask({ action: "correct", body: { passage } }), (state) => (correct = state));
  const loadTone = (wanted: Tone) =>
    load(() => ask({ action: "rewrite", body: { passage, tone: wanted } }), (state) => (rewrites[wanted] = state));

  /** Asks for what is on the screen and not there yet. */
  function loadTab() {
    if (tab === "word" && word && !lookup) void loadWord(word);
    else if (tab === "sentence" && !correct) void loadCorrection();
    else render();
  }
  async function loadProviders() {
    const reply = await ask({ action: "providers" });
    if (!reply.ok || !host.isConnected) return;
    providers = reply.value;
    render();
  }
  async function choose(provider: string) {
    if (!providers) return;
    providers.chosen = provider;
    round++;
    lookup = correct = tone = undefined;
    rewrites = {};
    await ask({ action: "choose", provider });
    loadTab();
  }

  async function use(span: Span, next: string) {
    if (busy) return;
    notice = "";
    if (copyOnly) {
      notice = await navigator.clipboard.writeText(next).then(() => "Đã chép.", () => "Trình duyệt không cho chép.");
      return render();
    }
    busy = true;
    const result = await field.replace(span, text.slice(span.start, span.end), next);
    busy = false;
    if (!host.isConnected) return;
    if (result === "replaced") return onClose();
    if (result === "unsupported") {
      copyOnly = true;
      notice = "Trang này không cho thay chữ. Bấm Chép rồi tự dán vào.";
    } else {
      notice = "Câu đã thay đổi. Đóng thẻ rồi bấm lại vào chữ. Nếu chữ trong ô bị sai, bấm Ctrl+Z.";
    }
    render();
  }

  function render() {
    if (!host.isConnected) return;
    if (isPressed) {
      isStale = true;
      return;
    }
    isStale = false;
    const tabButton = (name: typeof tab, label: string) =>
      h("button", { class: "tab", pressed: tab === name, onclick: () => { tab = name; notice = ""; loadTab(); } }, label);
    card.replaceChildren(
      h("header", {}, word && tabButton("word", "Từ"), tabButton("sentence", "Câu"), h("span", { class: "gap" }), providerMenu(), h("button", { class: "close", title: "Đóng", onclick: onClose }, "×")),
      h("div", { class: "body" }, ...(tab === "word" && word ? wordView(word) : sentenceView())),
      notice ? h("div", { class: "notice" }, notice) : "",
    );
  }

  function providerMenu() {
    if (!providers) return null;
    const { list, chosen } = providers;
    if (list.length === 1 && list[0]?.id === chosen) return h("span", { class: "ai" }, list[0].label);
    const menu = h("select", { title: "Chọn AI" });
    // Without this, an AI that is gone from the server would look like the first one on the list.
    if (!list.some(({ id }) => id === chosen)) menu.append(new Option("Chọn AI", "", true, true));
    for (const { id, label } of list) menu.append(new Option(label, id, false, id === chosen));
    menu.addEventListener("change", () => void choose(menu.value));
    return menu;
  }

  const problem = (error: Problem, retry: () => void) =>
    h("div", { class: "problem" },
      h("p", {}, problemText(error, aiName())),
      error === "not_configured" || error === "unauthorized"
        ? h("button", { class: "plain", onclick: () => void ask({ action: "options" }) }, "Mở cài đặt")
        : null,
      error === "too_long" || error === "reloaded" ? null : h("button", { class: "plain", onclick: retry }, "Thử lại"),
    );
  /** One text that can take the place of `target`. */
  const option = (next: string, mark: string) =>
    h("div", { class: "option" },
      h("span", { class: "mark" }, mark),
      h("span", { class: "text" }, next),
      h("button", { class: "use", onclick: () => void use(target, next) }, copyOnly ? "Chép" : "Thay"),
    );

  function wordView(span: Span): Node[] {
    if (!lookup || lookup === "loading") return [waiting()];
    if (!lookup.ok) return [problem(lookup.error, () => void loadWord(span))];
    const { value } = lookup;
    if (value.lang === "other") return [h("p", {}, ONLY_DE_EN)];
    const facts = [value.partOfSpeech, value.plural && `số nhiều: ${value.plural}`].filter(Boolean).join(" · ");
    return [
      h("p", { class: "lemma" }, h("strong", {}, [value.article, value.lemma].filter(Boolean).join(" ")), facts && h("span", { class: "dim" }, ` · ${facts}`)),
      row(value.lang.toUpperCase(), value.definition),
      row("VI", value.meaningVi),
      ...(value.usage ? [row("Dùng với", value.usage)] : []),
      ...(value.synonyms.length > 0
        ? [row("Đồng nghĩa", ...value.synonyms.map(({ form, lemma }) =>
            h("button", { class: "chip", title: `${copyOnly ? "Chép" : "Thay bằng"} "${form}"${form === lemma ? "" : ` (${lemma})`}`, onclick: () => void use(span, form) }, form)))]
        : []),
    ];
  }

  function sentenceView(): Node[] {
    if (correct && correct !== "loading" && correct.ok && correct.value.lang === "other") return [h("p", {}, ONLY_DE_EN)];
    return [
      ...correctionView(),
      h("div", { class: "tones" }, ...TONES.map(([id, label]) =>
        h("button", { class: "chip", pressed: tone === id, onclick: () => {
          tone = id;
          notice = "";
          if (rewrites[id]) render();
          else void loadTone(id);
        } }, label))),
      ...(tone ? toneView(tone) : []),
    ];
  }
  function correctionView(): Node[] {
    if (!correct || correct === "loading") return [waiting()];
    if (!correct.ok) return [problem(correct.error, () => void loadCorrection())];
    const { corrected, issues } = correct.value;
    if (corrected === passage.target) return [h("p", { class: "good" }, "✔ Không thấy lỗi")];
    return [
      option(corrected, "✔"),
      ...issues.map(({ from, to, reasonVi }) => h("p", { class: "issue" }, h("s", {}, from), " → ", h("strong", {}, to), `: ${reasonVi}`)),
    ];
  }
  function toneView(chosen: Tone): Node[] {
    const state = rewrites[chosen];
    if (!state || state === "loading") return [waiting()];
    if (!state.ok) return [problem(state.error, () => void loadTone(chosen))];
    if (state.value.lang === "other") return [h("p", {}, ONLY_DE_EN)];
    return [
      ...state.value.options.map((next) => option(next, "•")),
      ...(state.value.toneNoteVi ? [h("p", { class: "issue" }, `Lưu ý: ${state.value.toneNoteVi}`)] : []),
    ];
  }

  void loadProviders();
  loadTab();
  return {
    host,
    close: () => host.remove(),
  };
}

const waiting = () => h("p", { class: "dim" }, "Đang hỏi AI…");
const row = (label: string, ...content: (Node | string)[]) => h("div", { class: "row" }, h("span", { class: "label" }, label), h("div", {}, ...content));

const WIDTH = 360;
const MARGIN = 8;

/** Below the click if there is room, else above it. The card then grows away from the text. */
function placeAt(host: HTMLElement, card: HTMLElement, { x, y }: { x: number; y: number }) {
  const width = Math.min(WIDTH, innerWidth - 2 * MARGIN);
  card.style.width = `${width}px`;
  host.style.left = `${Math.max(MARGIN, Math.min(x - 40, innerWidth - width - MARGIN))}px`;
  const below = innerHeight - y - 18 - MARGIN;
  const above = y - 18 - MARGIN;
  if (below >= 340 || below >= above) {
    host.style.top = `${y + 18}px`;
    card.style.maxHeight = `${Math.max(120, below)}px`;
  } else {
    host.style.bottom = `${innerHeight - y + 18}px`;
    card.style.maxHeight = `${Math.max(120, above)}px`;
  }
}
