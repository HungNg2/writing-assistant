import type { Span } from "./passage.ts";

export type ReplaceResult = "replaced" | "changed" | "unsupported";

/** The text box in use. Offsets count UTF-16 units of `text()`. */
export interface Field {
  text(): string;
  selection(): Span;
  /** Puts `next` in place of `span`, but only if `expected` still stands there. */
  replace(span: Span, expected: string, next: string): Promise<ReplaceResult>;
}

type TextInput = HTMLTextAreaElement | HTMLInputElement;

/** The box around `target`, or null if this extension must not touch it. */
export function fieldFrom(target: EventTarget | null): Field | null {
  if (location.hostname === "docs.google.com") return null;
  if (target instanceof HTMLTextAreaElement || target instanceof HTMLInputElement) return isAllowed(target) ? inputField(target) : null;
  let node: Node | null = target instanceof Node ? target : null;
  while (node && !(node instanceof HTMLElement)) node = node.parentNode;
  if (!node?.isContentEditable) return null;
  let root: HTMLElement = node;
  while (root.parentElement?.isContentEditable) root = root.parentElement;
  return richField(root);
}

function isAllowed(input: TextInput): boolean {
  if (input.readOnly || input.disabled) return false;
  if (input instanceof HTMLInputElement && !["text", "search"].includes(input.type)) return false;
  // A password box that shows its text has type "text".
  return !/(?:^|\s)(?:cc-|one-time-code)|password/i.test(input.getAttribute("autocomplete") ?? "");
}

function inputField(input: TextInput): Field {
  const text = () => input.value;
  return {
    text,
    selection: () => ({ start: input.selectionStart ?? 0, end: input.selectionEnd ?? 0 }),
    async replace(span, expected, next) {
      const length = text().length - expected.length + next.length;
      if (input.maxLength >= 0 && length > input.maxLength) return "unsupported";
      const select = () => {
        input.focus();
        input.setSelectionRange(span.start, span.end);
      };
      return replaceWith([insertText], { element: input, text, select }, span, expected, next);
    },
  };
}

function richField(root: HTMLElement): Field {
  const text = () => read(root).text;
  return {
    text,
    selection() {
      const selection = getSelection();
      const { pieces } = read(root);
      if (!selection?.rangeCount) return { start: 0, end: 0 };
      const range = selection.getRangeAt(0);
      const start = offsetOf(pieces, range.startContainer, range.startOffset, "start");
      return { start, end: Math.max(start, offsetOf(pieces, range.endContainer, range.endOffset, "end")) };
    },
    replace(span, expected, next) {
      const select = () => {
        root.focus();
        // Built from offsets each time: an editor may have replaced its nodes meanwhile.
        const range = rangeOf(read(root).pieces, span);
        if (range) getSelection()?.setBaseAndExtent(range.startContainer, range.startOffset, range.endContainer, range.endOffset);
      };
      return replaceWith([insertText, paste], { element: root, text, select }, span, expected, next);
    },
  };
}

type Box = { element: HTMLElement; text: () => string; select: () => void };
type Way = (element: HTMLElement, next: string) => void;

/** Neither way sends a key event, so neither can trigger "send on Enter". */
const insertText: Way = (element, next) => {
  // When the old text fills a whole node, as a bold word does, Firefox drops the space after it, unless
  // spaces count. Nothing is drawn in between, so nobody sees the change of style.
  const style = element.getAttribute("style");
  if (!(element instanceof HTMLTextAreaElement || element instanceof HTMLInputElement)) element.style.whiteSpace = "pre-wrap";
  document.execCommand("insertText", false, next);
  if (style === null) element.removeAttribute("style");
  else element.setAttribute("style", style);
};
const paste: Way = (element, next) => {
  // In Firefox a page can only read objects that were made in its own world.
  // Its content scripts have a global of their own, so this has to be "window", not "globalThis".
  const page = (window as { wrappedJSObject?: typeof globalThis }).wrappedJSObject ?? globalThis;
  const data = new page.DataTransfer();
  data.setData("text/plain", next);
  const init = { bubbles: true, cancelable: true, clipboardData: data };
  const pageInit = "cloneInto" in globalThis ? Object.assign(new page.Object(), init) : init;
  element.dispatchEvent(new page.ClipboardEvent("paste", pageInit));
};

/** Pages can undo a change a moment later, so each way counts only if the text is still there after a wait. */
async function replaceWith(ways: Way[], box: Box, span: Span, expected: string, next: string): Promise<ReplaceResult> {
  const old = box.text();
  const isOld = () => box.element.isConnected && box.text() === old;
  if (!isOld() || old.slice(span.start, span.end) !== expected) return "changed";
  const wanted = old.slice(0, span.start) + next + old.slice(span.end);
  for (const way of ways) {
    box.select();
    await sleep(SELECTION_MS);
    if (!isOld()) return "changed";
    way(box.element, next);
    await sleep(SETTLE_MS);
    if (sameText(box.text(), wanted)) return "replaced";
    if (!isOld()) return "changed";
  }
  return "unsupported";
}

/** Editors copy the selection into their own state a moment later. */
const SELECTION_MS = 50;
const SETTLE_MS = 300;
const sleep = (ms: number) => new Promise((done) => setTimeout(done, ms));
/** Editors differ in how many line breaks they put between two paragraphs. */
const sameText = (a: string, b: string) => normalize(a) === normalize(b);
const normalize = (text: string) => text.replace(/\s*\n\s*/g, "\n").trim();

/** A text node, or an image that stands for an emoji. */
type Piece = { node: Text | HTMLImageElement; start: number; end: number };

function read(root: HTMLElement): { text: string; pieces: Piece[] } {
  const pieces: Piece[] = [];
  let text = "";
  const add = (node: Piece["node"], content: string) => {
    pieces.push({ node, start: text.length, end: text.length + content.length });
    text += content;
  };
  const newLine = () => {
    if (text !== "" && !text.endsWith("\n")) text += "\n";
  };
  const visit = (parent: Node) => {
    for (const node of parent.childNodes) {
      if (node instanceof Text) {
        const keepsBreaks = node.parentElement && /pre|break-spaces/.test(getComputedStyle(node.parentElement).whiteSpace);
        const content = node.data.replace(/\u00a0/g, " ");
        if (content) add(node, keepsBreaks ? content : content.replace(/\n/g, " "));
      } else if (node instanceof HTMLImageElement) {
        if (node.alt) add(node, node.alt);
      } else if (node instanceof HTMLBRElement) {
        text += "\n";
      } else if (node instanceof HTMLElement) {
        const isBlock = !/^(?:inline|contents|none)/.test(getComputedStyle(node).display);
        if (isBlock) newLine();
        visit(node);
        if (isBlock) newLine();
      }
    }
  };
  visit(root);
  return { text: text.replace(/\n$/, ""), pieces };
}

function offsetOf(pieces: Piece[], node: Node, offset: number, side: "start" | "end"): number {
  const inside = pieces.find((piece) => piece.node === node);
  if (inside) return inside.start + offset;
  const point = document.createRange();
  point.setStart(node, offset);
  // comparePoint is -1 for places before the point.
  const isBefore = ({ node: piece }: Piece) => point.comparePoint(piece.parentNode as Node, [...(piece.parentNode as Node).childNodes].indexOf(piece)) < 0;
  if (side === "end") return pieces.findLast(isBefore)?.end ?? 0;
  return pieces.find((piece) => !isBefore(piece))?.start ?? pieces.at(-1)?.end ?? 0;
}

function rangeOf(pieces: Piece[], span: Span): Range | null {
  const first = pieces.find((piece) => span.start < piece.end);
  const last = pieces.findLast((piece) => span.end > piece.start);
  if (!first || !last) return null;
  const range = document.createRange();
  if (first.node instanceof Text) range.setStart(first.node, Math.max(0, span.start - first.start));
  else range.setStartBefore(first.node);
  if (last.node instanceof Text) range.setEnd(last.node, Math.min(last.node.length, span.end - last.start));
  else range.setEndAfter(last.node);
  return range;
}
