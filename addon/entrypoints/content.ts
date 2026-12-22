import { type Field, fieldFrom } from "../lib/field.ts";
import { type Asker, ORIGINS } from "../lib/messages.ts";
import { sentenceAt, type Span, wordAt } from "../lib/passage.ts";
import { openCard } from "../ui/card.ts";
import { openSelectionButton } from "../ui/selection-button.ts";

/** What is on the screen: the card, or the button next to a selection. */
type Shown = { host: HTMLElement; close(): void };

export default defineContentScript({
  matches: ORIGINS,
  main() {
    let shown: Shown | undefined;
    /** Goes up with every press, so that a slow answer to an earlier one cannot cover a newer card. */
    let press = 0;
    const close = () => {
      shown?.close();
      shown = undefined;
    };
    const isInside = (event: Event) => shown !== undefined && event.composedPath().includes(shown.host);

    const showCard = (field: Field, target: Span, word: Span | null, at: { x: number; y: number }) => {
      close();
      shown = openCard({ field, target, word, at, ask, onClose: close });
    };
    const offerSelection = async (field: Field, at: { x: number; y: number }, mine: number) => {
      if (mine !== press) return;
      const text = field.text();
      const target = trim(text, field.selection());
      if (target.start === target.end || !(await isEnabled()) || mine !== press) return;
      close();
      shown = openSelectionButton(at, () => {
        if (field.text() === text) showCard(field, target, null, at);
        else close();
      });
    };

    // Every handler checks isTrusted: a page must not be able to fake a click and send text to the AI.
    addEventListener("dblclick", async (event) => {
      if (!event.isTrusted || isInside(event)) return;
      const field = fieldFrom(event.composedPath()[0] ?? null);
      if (!field) return;
      const mine = press;
      const text = field.text();
      const word = wordAt(text, trim(text, field.selection()).start);
      if (!word || !(await isEnabled()) || mine !== press) return;
      showCard(field, sentenceAt(text, word.start), word, { x: event.clientX, y: event.clientY });
    }, true);

    addEventListener("mouseup", (event) => {
      // A double-click is the handler above.
      if (!event.isTrusted || event.button !== 0 || event.detail === 2 || isInside(event)) return;
      const field = fieldFrom(document.activeElement);
      // The browser clears an old selection only after this event.
      const mine = press;
      if (field) setTimeout(() => void offerSelection(field, { x: event.clientX, y: event.clientY }, mine));
    }, true);

    addEventListener("keyup", (event) => {
      if (!event.isTrusted || event.key.toLowerCase() !== "a" || !(event.ctrlKey || event.metaKey)) return;
      const field = fieldFrom(document.activeElement);
      const box = document.activeElement?.getBoundingClientRect();
      if (field && box) void offerSelection(field, { x: box.left, y: box.top }, press);
    }, true);

    addEventListener("mousedown", (event) => {
      if (isInside(event)) return;
      press++;
      close();
    }, true);
    addEventListener("keydown", (event) => {
      if (event.key !== "Escape" || !shown) return;
      // Esc also closes the chat on some sites.
      event.stopImmediatePropagation();
      event.preventDefault();
      close();
    }, true);
  },
});

const ask: Asker = async (question) => {
  try {
    return await browser.runtime.sendMessage(question);
  } catch {
    // The extension was updated or removed while this page stayed open.
    return { ok: false, error: "reloaded" };
  }
};
const isEnabled = async () => {
  const reply = await ask({ action: "enabled" });
  return !reply.ok || reply.value;
};

/** On Windows a double-click also selects the space after the word. */
function trim(text: string, { start, end }: Span): Span {
  const part = text.slice(start, end);
  const inner = part.trim();
  const from = inner ? start + part.indexOf(inner) : start;
  return { start: from, end: from + inner.length };
}
