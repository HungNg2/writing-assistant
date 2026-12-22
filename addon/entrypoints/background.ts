import type { ProviderInfo } from "@writing-assistant/shared";
import { demoAnswer } from "../lib/demo.ts";
import type { Answers, Ask, Reply, Settings } from "../lib/messages.ts";
import { callServer } from "../lib/server.ts";
import { loadSettings, saveSettings } from "../lib/settings.ts";

const DEMO: ProviderInfo = { id: "demo", label: "Dữ liệu mẫu" };

/** The AI for a user who never chose one, by server, so that not every click asks for the list first. */
const firstProvider = new Map<string, string>();

export default defineBackground(() => {
  // Chrome lets content scripts read storage.local unless told otherwise. Firefox has no such switch yet.
  void browser.storage.local.setAccessLevel?.({ accessLevel: "TRUSTED_CONTEXTS" });

  browser.runtime.onInstalled.addListener(({ reason }) => {
    if (reason === "install") void browser.runtime.openOptionsPage();
  });
  browser.runtime.onMessage.addListener((ask: Ask, sender, respond) => {
    void answer(ask, sender.url).then(respond);
    return true;
  });
});

async function answer(ask: Ask, page = ""): Promise<Reply<Answers[Ask["action"]]>> {
  const settings = await loadSettings();
  switch (ask.action) {
    case "enabled":
      return { ok: true, value: !settings.disabledSites.includes(URL.parse(page)?.hostname ?? "") };
    case "options":
      await browser.runtime.openOptionsPage();
      return { ok: true, value: null };
    case "choose":
      if (!settings.demo) await saveSettings({ provider: ask.provider });
      return { ok: true, value: null };
    case "providers":
      return providers(settings);
    default: {
      if (settings.demo) return demoAnswer(ask);
      let provider = settings.provider ?? firstProvider.get(settings.serverUrl);
      if (!provider) {
        const found = await providers(settings);
        if (!found.ok) return found;
        provider = found.value.chosen;
      }
      return callServer(settings, ask.action, { ...ask.body, provider });
    }
  }
}

async function providers(settings: Settings): Promise<Reply<Answers["providers"]>> {
  if (settings.demo) return { ok: true, value: { list: [DEMO], chosen: DEMO.id } };
  const reply = await callServer(settings, "providers");
  if (!reply.ok) return reply;
  const first = reply.value[0]?.id ?? "";
  firstProvider.set(settings.serverUrl, first);
  return { ok: true, value: { list: reply.value, chosen: settings.provider ?? first } };
}
