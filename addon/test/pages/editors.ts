// Runs in the test page: four kinds of text box with the same two lines, and the code under test.
import { createEmptyHistoryState, registerHistory } from "@lexical/history";
import { registerRichText } from "@lexical/rich-text";
import { $createParagraphNode, $createTextNode, $getRoot, createEditor } from "lexical";
import { baseKeymap } from "prosemirror-commands";
import { history, undo } from "prosemirror-history";
import { keymap } from "prosemirror-keymap";
import { schema } from "prosemirror-schema-basic";
import { EditorState } from "prosemirror-state";
import { EditorView } from "prosemirror-view";
import { type Field, fieldFrom } from "../../lib/field.ts";

export type Kind = "textarea" | "contenteditable" | "lexical" | "prosemirror";

type Editor = { box: HTMLElement; /** What the editor itself holds, not what the screen shows. */ model: () => string };

const editors: Record<Kind, (mount: HTMLElement) => Editor> = {
  textarea(mount) {
    mount.innerHTML = "<textarea rows=4 cols=40></textarea>";
    const box = mount.firstElementChild as HTMLTextAreaElement;
    box.value = "die Frau, die lacht\nzweite Zeile";
    return { box, model: () => box.value };
  },
  contenteditable(mount) {
    mount.innerHTML = "<div contenteditable=true><div>die Frau, <b>die</b> lacht</div><div>zweite Zeile</div></div>";
    const box = mount.firstElementChild as HTMLElement;
    return { box, model: () => box.innerText };
  },
  lexical(mount) {
    mount.innerHTML = "<div contenteditable=true></div>";
    const box = mount.firstElementChild as HTMLElement;
    const editor = createEditor({ onError: (error) => { throw error; } });
    editor.setRootElement(box);
    registerRichText(editor);
    editor.update(fillLexical, { discrete: true });
    registerHistory(editor, createEmptyHistoryState(), 300);
    return { box, model: () => editor.getEditorState().read(() => $getRoot().getChildren().map((node) => node.getTextContent()).join("\n")) };
  },
  prosemirror(mount) {
    const doc = schema.node("doc", null, [
      schema.node("paragraph", null, [schema.text("die Frau, "), schema.text("die", [schema.mark("strong")]), schema.text(" lacht")]),
      schema.node("paragraph", null, [schema.text("zweite Zeile")]),
    ]);
    const plugins = [history(), keymap({ "Mod-z": undo }), keymap(baseKeymap)];
    const view = new EditorView(mount, { state: EditorState.create({ doc, plugins }) });
    return { box: view.dom, model: () => view.state.doc.textBetween(0, view.state.doc.content.size, "\n") };
  },
};

function fillLexical() {
  const first = $createParagraphNode();
  first.append($createTextNode("die Frau, "), $createTextNode("die").toggleFormat("bold"), $createTextNode(" lacht"));
  const second = $createParagraphNode();
  second.append($createTextNode("zweite Zeile"));
  $getRoot().clear().append(first, second);
}

const page = {
  editor: undefined as Editor | undefined,
  field: null as Field | null,
  keys: 0,
  submits: 0,
  fieldFrom,
  open(kind: Kind) {
    page.editor = editors[kind](document.querySelector("form") as HTMLFormElement);
    page.field = fieldFrom(page.editor.box);
  },
  /** Puts `html` in the form and takes the first element as the box. */
  openHtml(html: string) {
    const form = document.querySelector("form") as HTMLFormElement;
    form.innerHTML = html;
    page.field = fieldFrom(form.firstElementChild);
  },
};
export type TestPage = typeof page;
Object.assign(window, { page });
addEventListener("keydown", (event) => { if (!event.isTrusted) page.keys++; }, true);
addEventListener("submit", (event) => { event.preventDefault(); page.submits++; });
