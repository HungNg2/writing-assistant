import { COLORS, h, openHost } from "./dom.ts";

const STYLE = `${COLORS}
button { border: 1px solid var(--line); border-radius: 8px; background: var(--bg); color: var(--accent); padding: 5px 10px; font-weight: 600; box-shadow: 0 3px 12px #0003; }
`;

/** Nothing is sent until this button is pressed. */
export function openSelectionButton(at: { x: number; y: number }, onclick: () => void): { host: HTMLElement; close(): void } {
  const { host, root } = openHost(STYLE);
  root.append(h("button", { onclick }, "Sửa câu"));
  const { width, height } = host.getBoundingClientRect();
  host.style.left = `${Math.max(8, Math.min(at.x + 8, innerWidth - width - 8))}px`;
  host.style.top = `${at.y - height - 10 >= 8 ? at.y - height - 10 : at.y + 18}px`;
  return { host, close: () => host.remove() };
}
