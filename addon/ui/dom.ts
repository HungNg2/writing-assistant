type Child = Node | string | null | undefined | false;

/** Text always goes in as text, so nothing an AI answers can become an element. */
export function h<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  props: { class?: string; title?: string; disabled?: boolean; pressed?: boolean; onclick?: () => void } = {},
  ...children: Child[]
): HTMLElementTagNameMap[K] {
  const element = document.createElement(tag);
  if (props.class) element.className = props.class;
  if (props.title) element.title = props.title;
  if (props.disabled) element.setAttribute("disabled", "");
  if (props.pressed !== undefined) element.setAttribute("aria-pressed", String(props.pressed));
  if (props.onclick) element.addEventListener("click", props.onclick);
  element.append(...children.filter((child) => child !== null && child !== undefined && child !== false));
  return element;
}

/** An element on top of the page that keeps its styles, its clicks and its keys to itself. */
export function openHost(style: string): { host: HTMLElement; root: ShadowRoot } {
  const host = document.createElement("div");
  // Inline, because "all" here also beats the :host rule of the style sheet.
  host.style.cssText = "all:initial;font:14px/1.45 system-ui,sans-serif;color-scheme:light dark;position:fixed;z-index:2147483647";
  // Closed, so that a page cannot press "Thay" or a tone by itself. Tests need to look inside.
  const root = host.attachShadow({ mode: import.meta.env.MODE === "test" ? "open" : "closed" });
  // Not a <style> element: Firefox blocks those on pages with a strict content security policy.
  const sheet = new CSSStyleSheet();
  sheet.replaceSync(style);
  root.adoptedStyleSheets = [sheet];
  // Pressing a button must not take the focus and the selection away from the text box.
  root.addEventListener("mousedown", (event) => {
    if (!(event.target instanceof HTMLSelectElement)) event.preventDefault();
  });
  for (const type of ["mousedown", "mouseup", "click", "dblclick", "pointerdown", "pointerup", "keydown", "keyup", "keypress", "input", "change"]) {
    host.addEventListener(type, (event) => event.stopPropagation());
  }
  document.documentElement.append(host);
  return { host, root };
}

export const COLORS = `
:host { --bg:#fff; --fg:#1b1f24; --dim:#5c6670; --line:#d9dee3; --soft:#f1f4f7; --accent:#0b63c5; --on-accent:#fff; --bad:#b3261e; }
@media (prefers-color-scheme: dark) {
  :host { --bg:#1f2328; --fg:#e8ebee; --dim:#a2abb4; --line:#3a4149; --soft:#2b3138; --accent:#7db4f5; --on-accent:#10161d; --bad:#ff9d94; }
}
* { box-sizing: border-box; }
button, select { font: inherit; color: inherit; cursor: pointer; }
button:focus-visible, select:focus-visible { outline: 2px solid var(--accent); outline-offset: 1px; }
`;
