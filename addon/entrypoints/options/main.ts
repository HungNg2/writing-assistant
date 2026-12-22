import { isServerUrl, ORIGINS, problemText } from "../../lib/messages.ts";
import { callServer } from "../../lib/server.ts";
import { loadSettings, saveSettings } from "../../lib/settings.ts";

const get = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
const demo = get<HTMLInputElement>("demo");
const serverUrl = get<HTMLInputElement>("serverUrl");
const token = get<HTMLInputElement>("token");
const server = get<HTMLFieldSetElement>("server");
const result = get("result");

const show = (text: string, isGood = false) => {
  result.textContent = text;
  result.className = isGood ? "good" : "bad";
};
const toggleServer = () => (server.disabled = demo.checked);

const settings = await loadSettings();
demo.checked = settings.demo;
serverUrl.value = settings.serverUrl;
token.value = settings.token;
toggleServer();
demo.addEventListener("change", toggleServer);

get("form").addEventListener("submit", async (event) => {
  event.preventDefault();
  // First, because it only works directly after the click. Firefox lets the user take the access away; Chrome says yes at once.
  const mayRun = await browser.permissions.request({ origins: ORIGINS });
  const next = { demo: demo.checked, serverUrl: serverUrl.value.trim(), token: token.value.trim() };
  if (!next.demo && !isServerUrl(next.serverUrl)) return show("Địa chỉ server phải bắt đầu bằng https:// (hoặc http://localhost).");
  if (!next.demo && !next.token) return show("Hãy nhập mã truy cập.");
  await saveSettings(next);
  if (!mayRun) return show("Đã lưu, nhưng addon chưa được phép chạy trên các trang web. Bấm lại và chọn Cho phép.");
  if (next.demo) return show("Đã lưu. Tải lại trang chat rồi bấm đúp vào một từ bạn viết.", true);
  show("Đang kiểm tra…", true);
  const reply = await callServer(next, "providers");
  if (reply.ok) show(`Kết nối được. AI đang có: ${reply.value.map(({ label }) => label).join(", ")}.`, true);
  else show(problemText(reply.error, "AI"));
});
