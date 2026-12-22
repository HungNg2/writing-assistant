import { loadSettings, saveSettings } from "../../lib/settings.ts";

const enabled = document.getElementById("enabled") as HTMLInputElement;
const [tab] = await browser.tabs.query({ active: true, currentWindow: true });
const url = URL.parse(tab?.url ?? "");
const site = url && /^https?:$/.test(url.protocol) ? url.hostname : "";

(document.getElementById("site") as HTMLElement).textContent = site || "trang này";
enabled.disabled = site === "";
enabled.checked = site !== "" && !(await loadSettings()).disabledSites.includes(site);
enabled.addEventListener("change", async () => {
  const others = (await loadSettings()).disabledSites.filter((name) => name !== site);
  await saveSettings({ disabledSites: enabled.checked ? others : [...others, site] });
});
document.getElementById("options")?.addEventListener("click", async () => {
  await browser.runtime.openOptionsPage();
  close();
});
