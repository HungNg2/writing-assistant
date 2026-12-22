import type { Passage } from "@writing-assistant/shared";
import { MAX_CONTEXT } from "@writing-assistant/shared/limits";

/** UTF-16 offsets, like the DOM uses. */
export type Span = { start: number; end: number };

const words = new Intl.Segmenter("de", { granularity: "word" });
const sentences = new Intl.Segmenter("de", { granularity: "sentence" });

/** The word at `offset`. Compounds with hyphens count as one word. */
export function wordAt(text: string, offset: number): Span | null {
  const parts = words.segment(text);
  const hit = parts.containing(offset);
  if (!hit?.isWordLike) return null;
  let start = hit.index;
  let end = start + hit.segment.length;
  while (text[start - 1] === "-") {
    const left = start > 1 ? parts.containing(start - 2) : undefined;
    if (!left?.isWordLike) break;
    start = left.index;
  }
  while (text[end] === "-") {
    const right = parts.containing(end + 1);
    if (!right?.isWordLike) break;
    end = right.index + right.segment.length;
  }
  return { start, end };
}

/** The sentence at `offset`, without the spaces around it. A sentence never crosses a line. */
export function sentenceAt(text: string, offset: number): Span {
  const start = lineStart(text, offset);
  const pieces = split(text.slice(start, lineEnd(text, offset)));
  let from = start;
  let piece = pieces.shift() ?? "";
  // With the caret at the end of the line, the last sentence counts.
  while (pieces.length > 0 && offset >= from + piece.length) {
    from += piece.length;
    piece = pieces.shift() ?? "";
  }
  const inner = piece.trim();
  const lead = inner ? piece.indexOf(inner) : 0;
  return { start: from + lead, end: from + lead + inner.length };
}

/** `target` with its paragraph and the ones directly before and after it, cut between sentences. */
export function passageFor(text: string, target: Span): Passage {
  const head = lineStart(text, target.start);
  const tail = lineEnd(text, target.end);
  const previous = text.slice(0, head).split("\n").findLast(isFilled);
  const next = text.slice(tail).split("\n").find(isFilled);
  const before = (previous === undefined ? "" : `${previous}\n`) + text.slice(head, target.start);
  const after = text.slice(target.end, tail) + (next === undefined ? "" : `\n${next}`);
  return { ...nearest(before, after), target: text.slice(target.start, target.end) };
}

/** Adds whole sentences, the nearest first and one side after the other, while they fit. */
function nearest(before: string, after: string): { before: string; after: string } {
  if (before.length + after.length <= MAX_CONTEXT) return { before, after };
  const left = splitLines(before).toReversed();
  const right = splitLines(after);
  const kept = { before: "", after: "" };
  let [leftOpen, rightOpen] = [true, true];
  const fits = (piece: string | undefined): piece is string =>
    piece !== undefined && kept.before.length + kept.after.length + piece.length <= MAX_CONTEXT;
  for (let i = 0; leftOpen || rightOpen; i++) {
    const [l, r] = [left[i], right[i]];
    if (leftOpen && fits(l)) kept.before = l + kept.before;
    else leftOpen = false;
    if (rightOpen && fits(r)) kept.after += r;
    else rightOpen = false;
  }
  return kept;
}

const isFilled = (line: string) => line.trim() !== "";
const lineStart = (text: string, offset: number) => (offset === 0 ? 0 : text.lastIndexOf("\n", offset - 1) + 1);
const lineEnd = (text: string, offset: number) => {
  const end = text.indexOf("\n", offset);
  return end === -1 ? text.length : end;
};
/** The pieces joined together give the text back. */
const splitLines = (text: string) => text.split(/(?<=\n)/).flatMap(split);

// Intl.Segmenter also ends a sentence after these when a capital letter follows.
const ABBREVIATION =
  /(?<![\p{L}\d])(?:z|z\.\s?B|d\.\s?h|u\.\s?a|v\.\s?a|i\.\s?d|i\.\s?d\.\s?R|bzw|ca|Dr|Prof|Nr|Hr|Mr|Mrs|Ms|vgl|inkl|e\.g|i\.e)\.\s*$/iu;
const ORDINAL = /(?<![\p{L}\d])\d{1,2}\.\s*$/u;
const BEFORE_ORDINAL = /(?<!\p{L})(?:am|im|vom|zum|zur|beim|ab|bis|seit|de[rmns]|die|das|jede[rmns]?|mein\w*|dein\w*|unser\w*)\s+\d{1,2}\.\s*$/iu;
const MONTH = /^(?:Jan|Feb|März|Apr|Mai|Jun|Jul|Aug|Sep|Okt|Nov|Dez)/;

function split(line: string): string[] {
  const pieces: string[] = [];
  for (const { segment } of sentences.segment(line)) {
    const last = pieces.at(-1);
    if (last !== undefined && continues(last, segment)) pieces[pieces.length - 1] = last + segment;
    else pieces.push(segment);
  }
  return pieces;
}

const continues = (last: string, next: string) =>
  ABBREVIATION.test(last) || (ORDINAL.test(last) && (MONTH.test(next) || BEFORE_ORDINAL.test(last)));
