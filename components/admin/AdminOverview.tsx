"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";

import { supabase } from "@/lib/supabase/client";

type Broadcast = { id: string; title: string; status: "sending" | "sent" | "failed"; recipients_count: number; error_message: string | null; created_at: string; can_retry: boolean };
type Activity = { id: number; actor_email: string | null; action: string; subject_kind: string; subject_title: string | null; created_at: string };
type Queue = { label: string; href: string; count: number | null; oldest: string | null };

const QUEUES = [
  { label: "Events", table: "events", href: "/admin/events" },
  { label: "Communities", table: "communities", href: "/admin/communities" },
  { label: "Places", table: "place_suggestions", href: "/admin/place-suggestions" },
] as const;

const CARD = "mt-5 rounded-[28px] border border-white/60 bg-white/42 p-5 dark:border-white/10 dark:bg-[#0b1410]/58 sm:p-6";
const when = (value: string) => new Date(value).toLocaleString("en-NG", { day: "numeric", month: "short", hour: "numeric", minute: "2-digit" });

function waiting(value: string) {
  const days = Math.floor((Date.now() - new Date(value).getTime()) / 86_400_000);
  return days < 1 ? "Oldest came in today" : `Oldest has waited ${days} day${days === 1 ? "" : "s"}`;
}

export default function AdminOverview() {
  const [queues, setQueues] = useState<Queue[]>(QUEUES.map(({ label, href }) => ({ label, href, count: null, oldest: null })));
  const [broadcasts, setBroadcasts] = useState<Broadcast[]>([]);
  const [activity, setActivity] = useState<Activity[]>([]);
  const [error, setError] = useState("");
  const [retrying, setRetrying] = useState("");

  const load = useCallback(async () => {
    const [counts, sent, log] = await Promise.all([
      Promise.all(QUEUES.map(({ table }) => supabase.from(table).select("created_at", { count: "exact" }).eq("status", "pending").order("created_at").limit(1))),
      supabase.rpc("list_doniverse_broadcasts"),
      supabase.rpc("list_doniverse_activity", { p_limit: 12 }),
    ]);
    setQueues(QUEUES.map(({ label, href }, index) => ({
      label, href,
      count: counts[index].error ? null : counts[index].count ?? 0,
      oldest: counts[index].data?.[0]?.created_at ? waiting(counts[index].data[0].created_at) : null,
    })));
    setBroadcasts((sent.data ?? []) as Broadcast[]);
    setActivity((log.data ?? []) as Activity[]);
    if (counts.some((result) => result.error) || sent.error || log.error) {
      setError("Some of this page couldn't load. If it keeps happening, run supabase/launch-v1.sql.");
    }
  }, []);

  useEffect(() => {
    const timer = window.setTimeout(() => void load(), 0);
    return () => window.clearTimeout(timer);
  }, [load]);

  const retry = async (broadcast: Broadcast) => {
    if (!window.confirm(`Send the email about “${broadcast.title}” to the students who didn't get it?`)) return;
    setRetrying(broadcast.id);
    setError("");
    const { error: retryError } = await supabase.rpc("retry_doniverse_broadcast", { p_id: broadcast.id });
    if (retryError) setError(retryError.message);
    setRetrying("");
    window.setTimeout(() => void load(), 2500);
  };

  return (
    <>
      <section aria-label="Waiting for review" className="mt-5 grid grid-cols-3 gap-2 sm:gap-3">
        {queues.map((queue) => (
          <Link key={queue.label} href={queue.href} className={`rounded-[22px] border p-4 ${queue.count ? "border-amber-500/30 bg-amber-300/20" : "border-white/60 bg-white/42 dark:border-white/10 dark:bg-[#0b1410]/58"}`}>
            <p className="text-3xl font-black">{queue.count ?? "–"}</p>
            <p className="text-sm font-black">{queue.label}</p>
            <p className="mt-1 text-xs leading-4 opacity-60">{queue.oldest ?? (queue.count === 0 ? "Nothing waiting" : "To review")}</p>
          </Link>
        ))}
      </section>

      {error && <p role="alert" className="mt-4 rounded-[18px] border border-red-400/20 bg-red-400/10 px-4 py-3 text-sm font-semibold text-red-700 dark:text-red-300">{error}</p>}

      {broadcasts.length > 0 && (
        <section className={CARD}>
          <h2 className="text-lg font-black">Emails to students</h2>
          <ul className="mt-3 divide-y divide-black/5 dark:divide-white/10">
            {broadcasts.map((item) => (
              <li key={item.id} className="flex items-center justify-between gap-3 py-3">
                <div className="min-w-0">
                  <p className="truncate text-sm font-bold">{item.title}</p>
                  <p className="text-xs opacity-60">{item.status === "sent" ? `Sent to ${item.recipients_count}` : item.can_retry ? "Didn't finish sending" : "Sending"} · {when(item.created_at)}</p>
                  {item.can_retry && item.error_message && <p className="mt-1 line-clamp-2 text-xs text-red-700 dark:text-red-300">{item.error_message}</p>}
                </div>
                {item.can_retry && <button type="button" onClick={() => void retry(item)} disabled={retrying === item.id} className="min-h-11 shrink-0 rounded-[14px] bg-[#174d31] px-4 text-xs font-black text-white disabled:opacity-60">{retrying === item.id ? "Sending..." : "Send again"}</button>}
              </li>
            ))}
          </ul>
        </section>
      )}

      {activity.length > 0 && (
        <section className={CARD}>
          <h2 className="text-lg font-black">Recent admin activity</h2>
          <ul className="mt-3 space-y-2 text-sm">
            {activity.map((item) => (
              <li key={item.id} className="flex flex-wrap justify-between gap-x-3">
                <span className="min-w-0 break-words"><strong>{item.actor_email?.split("@")[0] ?? "Former admin"}</strong> {item.action} {item.subject_kind} <strong>{item.subject_title}</strong></span>
                <span className="text-xs opacity-50">{when(item.created_at)}</span>
              </li>
            ))}
          </ul>
        </section>
      )}
    </>
  );
}
