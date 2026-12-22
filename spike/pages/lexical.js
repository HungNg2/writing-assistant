import { createEditor, $getRoot, $createParagraphNode, $createTextNode } from "lexical";
import { registerRichText } from "@lexical/rich-text";
import { registerHistory, createEmptyHistoryState } from "@lexical/history";
const editor = createEditor({ namespace: "t", onError: (e) => { throw e; } });
editor.setRootElement(document.getElementById("box"));
registerRichText(editor);
editor.update(() => {
  const p = $createParagraphNode();
  p.append($createTextNode("die Frau, "), $createTextNode("die").toggleFormat("bold"), $createTextNode(" lacht"));
  $getRoot().clear().append(p);
}, { discrete: true });
registerHistory(editor, createEmptyHistoryState(), 300);
window.modelText = () => editor.getEditorState().read(() => $getRoot().getTextContent());
