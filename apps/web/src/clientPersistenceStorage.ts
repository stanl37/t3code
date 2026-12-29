import { ClientSettingsSchema, type ClientSettings } from "@t3tools/contracts/settings";

import { getLocalStorageItem, setLocalStorageItem } from "./hooks/useLocalStorage";

const CLIENT_SETTINGS_STORAGE_KEY = "t3code:client-settings:v1";

function hasWindow(): boolean {
  return typeof window !== "undefined";
}

export function readBrowserClientSettings(): ClientSettings | null {
  if (!hasWindow()) {
    return null;
  }

  return getLocalStorageItem(CLIENT_SETTINGS_STORAGE_KEY, ClientSettingsSchema);
}

export function writeBrowserClientSettings(settings: ClientSettings): void {
  if (!hasWindow()) {
    return;
  }

  setLocalStorageItem(CLIENT_SETTINGS_STORAGE_KEY, settings, ClientSettingsSchema);
}

// The desktop app keeps settings in a file, whose writes fire no storage event in its other windows.
const desktopSettingsChannel =
  typeof BroadcastChannel === "undefined"
    ? undefined
    : new BroadcastChannel(CLIENT_SETTINGS_STORAGE_KEY);

export function announceDesktopClientSettingsWrite(): void {
  // oxlint-disable-next-line unicorn/require-post-message-target-origin -- BroadcastChannel is scoped to the origin
  desktopSettingsChannel?.postMessage(null);
}

/**
 * Reports writes from other tabs and windows only. A null storage key means storage was cleared.
 */
export function subscribeOtherWindowClientSettingsWrites(onChange: () => void): () => void {
  if (!hasWindow()) {
    return () => undefined;
  }
  const handleStorage = (event: StorageEvent) => {
    if (event.key === CLIENT_SETTINGS_STORAGE_KEY || event.key === null) {
      onChange();
    }
  };
  const target = window;
  target.addEventListener("storage", handleStorage);
  desktopSettingsChannel?.addEventListener("message", onChange);
  return () => {
    target.removeEventListener("storage", handleStorage);
    desktopSettingsChannel?.removeEventListener("message", onChange);
  };
}
