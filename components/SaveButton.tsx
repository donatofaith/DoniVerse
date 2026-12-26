"use client";

import { Bookmark, BookmarkCheck } from "lucide-react";
import { useEffect, useState } from "react";

import { loadSaved, setSaved, type SavedItem } from "@/lib/student-storage";

export default function SaveButton({ item }: { item: SavedItem }) {
  const [saved, setSavedState] = useState(false);
  const [busy, setBusy] = useState(true);
  const [failed, setFailed] = useState(false);
  const { kind, item_id: itemId } = item;

  useEffect(() => {
    let cancelled = false;
    void loadSaved().then((items) => {
      if (cancelled) return;
      setSavedState(items.some((entry) => entry.kind === kind && entry.item_id === itemId));
      setBusy(false);
    });
    return () => { cancelled = true; };
  }, [kind, itemId]);

  async function toggle() {
    const next = !saved;
    setBusy(true);
    setFailed(false);
    try {
      await setSaved(item, next);
      setSavedState(next);
    } catch {
      setFailed(true);
    } finally {
      setBusy(false);
    }
  }

  const Icon = saved ? BookmarkCheck : Bookmark;
  return (
    <button
      type="button"
      onClick={() => void toggle()}
      disabled={busy}
      aria-pressed={saved}
      className="inline-flex min-h-11 items-center justify-center gap-2 rounded-full border border-white/65 bg-white/52 px-4 text-xs font-black text-[#214f34] disabled:opacity-60 dark:border-white/10 dark:bg-white/[0.06] dark:text-white"
    >
      <Icon size={15} /> {failed ? "Try again" : saved ? "Saved" : "Save"}
    </button>
  );
}
