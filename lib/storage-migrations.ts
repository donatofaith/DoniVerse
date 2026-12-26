import { DONIVERSE_STORAGE_KEYS } from "@/lib/brand";

const legacyStorageKeys: { legacy: string; current: string }[] = [
  { legacy: "futago-guest-mode", current: DONIVERSE_STORAGE_KEYS.guestMode },
  { legacy: "futago-fresher-journey-v1", current: DONIVERSE_STORAGE_KEYS.fresherJourney },
];

export function migrateLegacyStorage() {
  try {
    if (window.localStorage.getItem(DONIVERSE_STORAGE_KEYS.legacyMigrationComplete) === "1") return;

    for (const { legacy, current } of legacyStorageKeys) {
      const oldValue = window.localStorage.getItem(legacy);
      if (oldValue === null) continue;

      if (window.localStorage.getItem(current) === null) {
        window.localStorage.setItem(current, oldValue);
      }
      window.localStorage.removeItem(legacy);
    }

    window.localStorage.setItem(DONIVERSE_STORAGE_KEYS.legacyMigrationComplete, "1");
  } catch {
    // Keep legacy values intact if browser storage is temporarily unavailable.
  }
}
