import { COLORS } from "./dom.ts";

export const CARD_STYLE = `${COLORS}
.card { display: flex; flex-direction: column; background: var(--bg); color: var(--fg); border: 1px solid var(--line); border-radius: 12px; box-shadow: 0 8px 28px #0004; overflow: hidden; }
header { display: flex; align-items: center; gap: 4px; padding: 6px 8px; border-bottom: 1px solid var(--line); }
.gap { flex: 1; }
.tab, .close { border: 0; background: none; border-radius: 7px; padding: 4px 12px; }
.tab { font-weight: 600; color: var(--dim); }
.tab[aria-pressed="true"] { background: var(--soft); color: var(--fg); }
.close { font-size: 18px; line-height: 1; padding: 4px 8px; color: var(--dim); }
.ai { color: var(--dim); font-size: 12px; }
select { max-width: 130px; border: 1px solid var(--line); border-radius: 7px; background: var(--bg); padding: 3px 6px; font-size: 12px; }
.body { padding: 10px 12px 12px; overflow-y: auto; overflow-wrap: anywhere; }
p { margin: 0 0 8px; }
.body > :last-child { margin-bottom: 0; }
.dim { color: var(--dim); }
.lemma strong { font-size: 17px; }
.row { display: grid; grid-template-columns: 76px 1fr; gap: 8px; margin-bottom: 6px; }
.label { color: var(--dim); font-size: 12px; line-height: 20px; }
.chip { border: 1px solid var(--line); border-radius: 999px; background: var(--bg); padding: 2px 10px; margin: 0 5px 5px 0; }
.chip[aria-pressed="true"] { background: var(--accent); border-color: var(--accent); color: var(--on-accent); }
.option { display: grid; grid-template-columns: 14px 1fr auto; gap: 6px; align-items: start; margin-bottom: 8px; }
.text { white-space: pre-wrap; }
.mark, .good { color: var(--accent); }
.use { border: 0; border-radius: 7px; background: var(--accent); color: var(--on-accent); padding: 2px 10px; font-weight: 600; }
.issue { color: var(--dim); font-size: 13px; margin-left: 20px; }
.issue strong { color: var(--fg); }
.tones { border-top: 1px solid var(--line); margin: 10px 0 5px; padding-top: 10px; }
.problem p { color: var(--bad); }
.plain { border: 1px solid var(--line); border-radius: 7px; background: var(--soft); padding: 3px 10px; margin-right: 6px; }
.notice { border-top: 1px solid var(--line); background: var(--soft); padding: 8px 12px; font-size: 13px; }
.chip:hover, .plain:hover, .tab:hover, .close:hover { border-color: var(--accent); color: var(--accent); }
.chip[aria-pressed="true"]:hover { color: var(--on-accent); }
`;
