import { DONIVERSE_STORAGE_KEYS } from "@/lib/brand";
import { supabase } from "@/lib/supabase/client";

/**
 * Saved items and Journey progress.
 * Signed-in students: kept in their account, with a copy on the device.
 * Guests: kept on the device only.
 */
export type SavedKind = "place" | "event" | "community";
export type SavedItem = { kind: SavedKind; item_id: string; title: string; subtitle: string | null; href: string };
export type RecentItem = { title: string; subtitle: string; href: string };
export type JourneyStatuses = Record<string, "not_started" | "in_progress" | "completed">;

const RECENT_KEY = "doniverse-recent-activity";

function read<T>(key: string, fallback: T): T {
  try {
    const value = window.localStorage.getItem(key);
    return value ? (JSON.parse(value) as T) : fallback;
  } catch {
    return fallback;
  }
}

function write(key: string, value: unknown) {
  try {
    window.localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Storage is full or blocked. Signed-in students still have the account copy.
  }
}

function remove(key: string) {
  try {
    window.localStorage.removeItem(key);
  } catch {
    // Nothing to clear when storage is blocked.
  }
}

async function currentUserId() {
  const { data } = await supabase.auth.getSession();
  return data.session?.user.id ?? null;
}

const savedKey = (userId: string | null) => `doniverse-saved-v1:${userId ?? "guest"}`;
const journeyKey = (userId: string | null) =>
  userId ? `${DONIVERSE_STORAGE_KEYS.fresherJourney}:${userId}` : DONIVERSE_STORAGE_KEYS.fresherJourney;
const sameItem = (a: Pick<SavedItem, "kind" | "item_id">, b: Pick<SavedItem, "kind" | "item_id">) =>
  a.kind === b.kind && a.item_id === b.item_id;

export async function loadSaved(): Promise<SavedItem[]> {
  const userId = await currentUserId();
  const local = read<SavedItem[]>(savedKey(userId), []);
  if (!userId) return local;

  // Things saved as a guest move into the account at the first signed-in visit.
  const guest = read<SavedItem[]>(savedKey(null), []);
  if (guest.length) {
    const { error } = await supabase.from("saved_items").upsert(
      guest.map((item) => ({ ...item, user_id: userId })),
      { onConflict: "user_id,kind,item_id", ignoreDuplicates: true },
    );
    if (!error) remove(savedKey(null));
  }

  const { data, error } = await supabase
    .from("saved_items").select("kind,item_id,title,subtitle,href").order("created_at", { ascending: false });
  if (error) return local;
  write(savedKey(userId), data);
  return data as SavedItem[];
}

export async function setSaved(item: SavedItem, saved: boolean): Promise<void> {
  const userId = await currentUserId();
  if (userId) {
    const { error } = saved
      ? await supabase.from("saved_items").upsert({ ...item, user_id: userId }, { onConflict: "user_id,kind,item_id" })
      : await supabase.from("saved_items").delete().eq("kind", item.kind).eq("item_id", item.item_id);
    if (error) throw error;
  }
  const others = read<SavedItem[]>(savedKey(userId), []).filter((entry) => !sameItem(entry, item));
  write(savedKey(userId), saved ? [item, ...others] : others);
}

export function loadRecent() {
  return read<RecentItem[]>(RECENT_KEY, []);
}

export function recordRecent(item: RecentItem) {
  write(RECENT_KEY, [item, ...loadRecent().filter((entry) => entry.href !== item.href)].slice(0, 12));
}

/** Recent activity is per device, so it is cleared when someone signs out of a shared phone. */
export function clearRecent() {
  remove(RECENT_KEY);
}

export async function loadJourney(): Promise<JourneyStatuses> {
  const userId = await currentUserId();
  const guest = read<JourneyStatuses>(journeyKey(null), {});
  if (!userId) return guest;

  const local = read<JourneyStatuses>(journeyKey(userId), {});
  const { data, error } = await supabase.from("journey_progress").select("statuses").eq("user_id", userId).maybeSingle();
  if (error) return Object.keys(local).length ? local : guest;
  if (data) {
    write(journeyKey(userId), data.statuses);
    return data.statuses as JourneyStatuses;
  }

  // First visit with an account: carry over what this device already had.
  const starting = Object.keys(local).length ? local : guest;
  if (Object.keys(starting).length) {
    if (await saveJourney(starting)) remove(journeyKey(null));
  }
  return starting;
}

/** Returns false when a signed-in student's progress only reached this device. */
export async function saveJourney(statuses: JourneyStatuses): Promise<boolean> {
  const userId = await currentUserId();
  write(journeyKey(userId), statuses);
  if (!userId) return true;
  const { error } = await supabase
    .from("journey_progress")
    .upsert({ user_id: userId, statuses, updated_at: new Date().toISOString() }, { onConflict: "user_id" });
  return !error;
}
