import { browser } from "wxt/browser";
import { DEFAULT_SETTINGS, type Settings } from "./messages.ts";

export function loadSettings(): Promise<Settings> {
  return browser.storage.local.get<Settings>(DEFAULT_SETTINGS);
}
export const saveSettings = (change: Partial<Settings>): Promise<void> => browser.storage.local.set(change);
