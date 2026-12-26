"use client";

import {
  ArrowRight,
  Bookmark,
  BookOpenCheck,
  Clock3,
  Compass,
  GraduationCap,
  MapPin,
  Send,
  Sparkles,
  UsersRound,
  X,
} from "lucide-react";
import Link from "next/link";
import { useEffect, useMemo, useState } from "react";

import { loadRecent, loadSaved, setSaved, type RecentItem, type SavedItem, type SavedKind } from "@/lib/student-storage";
import { supabase } from "@/lib/supabase/client";
import { DONIVERSE_NAME } from "@/lib/brand";

type Submission = {
  kind: SavedKind;
  id: string;
  title: string;
  status: "draft" | "pending" | "approved" | "rejected";
  note: string | null;
  created_at: string;
};

const STATUS_TEXT = { draft: "Draft", pending: "Waiting for review", approved: "Live", rejected: "Not approved" };

export default function MyCampusPage() {
  const [ready, setReady] = useState(false);
  const [signedIn, setSignedIn] = useState(false);
  const [saved, setSavedItems] = useState<SavedItem[]>([]);
  const [recentActivity, setRecentActivity] = useState<RecentItem[]>([]);
  const [submissions, setSubmissions] = useState<Submission[]>([]);
  const [submissionError, setSubmissionError] = useState("");
  const [emailUpdates, setEmailUpdates] = useState<boolean | null>(null);

  useEffect(() => {
    let cancelled = false;

    async function load() {
      const [{ data }, items] = await Promise.all([supabase.auth.getSession(), loadSaved()]);
      if (cancelled) return;
      setRecentActivity(loadRecent());
      setSavedItems(items);
      setSignedIn(Boolean(data.session));

      if (data.session) {
        const [mine, email] = await Promise.all([
          supabase.rpc("list_my_doniverse_submissions"),
          supabase.rpc("get_doniverse_email_updates"),
        ]);
        if (cancelled) return;
        setSubmissions((mine.data ?? []) as Submission[]);
        setSubmissionError(mine.error ? "We couldn't load your submissions. Try again when your connection is stable." : "");
        if (!email.error) setEmailUpdates(email.data as boolean);
      }
      setReady(true);
    }

    void load();
    return () => { cancelled = true; };
  }, []);

  const removeSaved = async (item: SavedItem) => {
    try {
      await setSaved(item, false);
      setSavedItems((current) => current.filter((entry) => entry !== item));
    } catch {
      setSubmissionError("We couldn't remove that. Check your connection and try again.");
    }
  };

  const toggleEmails = async () => {
    const next = !emailUpdates;
    const { error } = await supabase.rpc("set_doniverse_email_updates", { p_enabled: next });
    if (error) setSubmissionError("We couldn't change your email setting. Try again.");
    else setEmailUpdates(next);
  };

  const count = (kind: SavedKind) => saved.filter((item) => item.kind === kind).length;
  const submitted = (kind: SavedKind) => submissions.filter((item) => item.kind === kind).length;
  const savedText = (kind: SavedKind, one: string, many: string, empty: string) =>
    count(kind) ? `${count(kind)} ${count(kind) === 1 ? one : many} saved` : empty;

  const totalSaved = saved.length;
  const totalSubmissions = submissions.length;

  const recentPreview = useMemo(() => recentActivity.slice(0, 3), [recentActivity]);

  return (
    <main className="relative min-h-[100dvh] overflow-x-hidden bg-[#e9efe9] pb-32 text-[#102017] dark:bg-[#050b07] dark:text-white">
      <div className="relative mx-auto w-full max-w-[1100px] px-4 pb-10 pt-[max(18px,env(safe-area-inset-top))] sm:px-6 md:px-8">
        <header className="rounded-[30px] border border-white/65 bg-white/46 p-5 shadow-[0_24px_80px_rgba(16,46,28,0.10)] backdrop-blur-sm dark:border-white/[0.08] dark:bg-white/[0.045] sm:p-7">
          <div className="flex items-start justify-between gap-4">
            <div>
              <div className="inline-flex items-center gap-2 rounded-full border border-white/70 bg-white/55 px-3 py-1.5 text-xs font-black text-[#2f6e48] backdrop-blur-xl dark:border-white/[0.08] dark:bg-white/[0.05] dark:text-[#9ae9b6]">
                <Sparkles size={14} /> Your {DONIVERSE_NAME}
              </div>
              <h1 className="mt-4 text-[34px] font-black leading-none tracking-[-0.055em] sm:text-[48px]">My Campus</h1>
              <p className="mt-3 max-w-xl text-sm leading-6 text-black/50 dark:text-white/48 sm:text-base">
                Everything you save, submit and want to come back to — in one place.
              </p>
            </div>

            <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-[18px] bg-[#174d31] text-white shadow-[0_16px_40px_rgba(23,77,49,0.24)]">
              <GraduationCap size={23} />
            </div>
          </div>

          <div className="mt-6 grid grid-cols-3 gap-2 sm:max-w-md sm:gap-3">
            <Stat label="Saved" value={ready ? totalSaved : "—"} />
            <Stat label="Recent" value={ready ? recentActivity.length : "—"} />
            <Stat label="Submitted" value={ready ? totalSubmissions : "—"} />
          </div>
        </header>

        <section className="mt-5 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          <FeatureCard
            title="Saved places"
            description={savedText("place", "place", "places", "Keep useful campus locations close.")}
            icon={MapPin}
            action="Explore places"
            href="/explore"
          />
          <FeatureCard
            title="Saved events"
            description={savedText("event", "event", "events", "Save events you do not want to miss.")}
            icon={Bookmark}
            action="Discover events"
            href="/discover"
          />
          <FeatureCard
            title="Saved communities"
            description={savedText("community", "community", "communities", "Keep the communities you like here.")}
            icon={UsersRound}
            action="Find communities"
            href="/discover"
          />
        </section>

        {submissionError && (
          <p role="status" className="mt-3 rounded-2xl border border-amber-500/15 bg-amber-400/10 px-4 py-3 text-sm text-amber-900 dark:text-amber-200">
            {submissionError}
          </p>
        )}

        {saved.length > 0 && (
          <section className="mt-5 rounded-[28px] border border-white/60 bg-white/42 p-5 dark:border-white/[0.08] dark:bg-white/[0.04] sm:p-6">
            <h2 className="text-xl font-black tracking-[-0.04em]">Saved</h2>
            <div className="mt-4 grid gap-2 sm:grid-cols-2">
              {saved.map((item) => (
                <div key={`${item.kind}-${item.item_id}`} className="flex min-h-14 items-center gap-2 rounded-[18px] border border-white/60 bg-white/45 pl-4 pr-2 dark:border-white/[0.07] dark:bg-white/[0.035]">
                  <Link href={item.href} className="min-w-0 flex-1 py-2">
                    <p className="truncate text-sm font-black">{item.title}</p>
                    {item.subtitle && <p className="truncate text-xs capitalize text-black/42 dark:text-white/38">{item.subtitle}</p>}
                  </Link>
                  <button type="button" onClick={() => void removeSaved(item)} aria-label={`Remove ${item.title}`} className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-black/40 dark:text-white/40"><X size={16} /></button>
                </div>
              ))}
            </div>
          </section>
        )}

        <section className="mt-5 grid gap-4 lg:grid-cols-[1.08fr_.92fr]">
          <div className="rounded-[28px] border border-white/60 bg-white/42 p-5 shadow-[0_20px_60px_rgba(16,46,28,0.08)] backdrop-blur-sm dark:border-white/[0.08] dark:bg-white/[0.04] sm:p-6">
            <div className="flex items-center justify-between gap-3">
              <div>
                <p className="text-xs font-black uppercase tracking-[0.14em] text-[#397950] dark:text-[#8ce6ad]">Recent activity</p>
                <h2 className="mt-1 text-xl font-black tracking-[-0.04em]">Pick up where you left off</h2>
              </div>
              <Clock3 size={20} className="text-[#397950] dark:text-[#8ce6ad]" />
            </div>

            <div className="mt-4 space-y-2">
              {recentPreview.length > 0 ? (
                recentPreview.map((item) => (
                  <Link
                    key={item.href}
                    href={item.href}
                    className="flex min-h-14 w-full items-center justify-between rounded-[18px] border border-white/60 bg-white/45 px-4 text-left transition active:scale-[0.99] dark:border-white/[0.07] dark:bg-white/[0.035]"
                  >
                    <div className="min-w-0">
                      <p className="truncate text-sm font-black">{item.title}</p>
                      {item.subtitle ? <p className="mt-0.5 truncate text-xs text-black/42 dark:text-white/38">{item.subtitle}</p> : null}
                    </div>
                    <ArrowRight size={16} className="shrink-0 text-black/35 dark:text-white/35" />
                  </Link>
                ))
              ) : (
                <EmptyState icon={Clock3} text="Places and things you revisit will appear here." />
              )}
            </div>
          </div>

          <Link
            href="/journey"
            className="group relative overflow-hidden rounded-[28px] border border-white/60 bg-[#174d31] p-6 text-left text-white shadow-[0_24px_70px_rgba(23,77,49,0.20)] transition active:scale-[0.99] dark:border-white/[0.08]"
          >
            <div className="absolute -right-12 -top-12 h-40 w-40 rounded-full bg-white/10 blur-2xl" aria-hidden="true" />
            <div className="relative z-10 flex h-full min-h-48 flex-col justify-between">
              <div className="flex h-11 w-11 items-center justify-center rounded-[16px] bg-white/12">
                <BookOpenCheck size={21} />
              </div>
              <div className="mt-8">
                <p className="text-xs font-black uppercase tracking-[0.16em] text-white/58">Inside My Campus</p>
                <h2 className="mt-2 text-2xl font-black tracking-[-0.045em]">My Journey</h2>
                <p className="mt-2 max-w-sm text-sm leading-6 text-white/65">Your fresher registration guide is still here whenever you need it.</p>
                <span className="mt-5 inline-flex items-center gap-2 text-sm font-black">Open Journey <ArrowRight size={16} className="transition group-hover:translate-x-1" /></span>
              </div>
            </div>
          </Link>
        </section>

        <section className="mt-5 rounded-[28px] border border-white/60 bg-white/42 p-5 shadow-[0_20px_60px_rgba(16,46,28,0.08)] backdrop-blur-sm dark:border-white/[0.08] dark:bg-white/[0.04] sm:p-6">
          <div className="flex items-center justify-between gap-3">
            <div>
              <p className="text-xs font-black uppercase tracking-[0.14em] text-[#397950] dark:text-[#8ce6ad]">My submissions</p>
              <h2 className="mt-1 text-xl font-black tracking-[-0.04em]">Things you have contributed</h2>
            </div>
            <Send size={20} className="text-[#397950] dark:text-[#8ce6ad]" />
          </div>

          {!signedIn && ready ? (
            <div className="mt-4 rounded-[20px] border border-[#d8e6dc] bg-[#f5faf6]/80 p-4 dark:border-white/[0.07] dark:bg-white/[0.035]">
              <p className="text-sm font-black">Sign in to track submissions</p>
              <p className="mt-1 text-xs leading-5 text-black/45 dark:text-white/42">Guest mode can still use {DONIVERSE_NAME}, but submission history belongs to your account.</p>
              <Link href="/auth" className="mt-3 inline-flex min-h-10 items-center gap-2 rounded-full bg-[#174d31] px-4 text-xs font-black text-white">Sign in <ArrowRight size={14} /></Link>
            </div>
          ) : (
            <div className="mt-4 grid gap-2 sm:grid-cols-3">
              <SubmissionTile icon={MapPin} label="Places" count={submitted("place")} href="/explore/suggest-place" />
              <SubmissionTile icon={Compass} label="Events" count={submitted("event")} href="/discover/submit-event" />
              <SubmissionTile icon={UsersRound} label="Communities" count={submitted("community")} href="/discover/submit-community" />
            </div>
          )}
          {submissions.length > 0 && (
            <ul className="mt-4 space-y-2">
              {submissions.slice(0, 20).map((item) => (
                <li key={`${item.kind}-${item.id}`} className="rounded-[18px] border border-white/60 bg-white/45 px-4 py-3 dark:border-white/[0.07] dark:bg-white/[0.035]">
                  <div className="flex items-center justify-between gap-3">
                    <p className="min-w-0 truncate text-sm font-black">{item.title}</p>
                    <span className={`shrink-0 rounded-full px-2.5 py-1 text-[11px] font-black ${item.status === "approved" ? "bg-emerald-400/15 text-emerald-800 dark:text-emerald-200" : item.status === "rejected" ? "bg-red-400/15 text-red-700 dark:text-red-300" : "bg-amber-400/15 text-amber-800 dark:text-amber-200"}`}>{STATUS_TEXT[item.status]}</span>
                  </div>
                  {item.note && <p className="mt-1.5 text-xs leading-5 text-black/55 dark:text-white/50">Reason: {item.note}</p>}
                </li>
              ))}
            </ul>
          )}
        </section>

        {emailUpdates !== null && (
          <label className="mt-5 flex min-h-16 cursor-pointer items-center justify-between gap-4 rounded-[24px] border border-white/60 bg-white/42 px-5 dark:border-white/[0.08] dark:bg-white/[0.04]">
            <span className="text-sm font-black">Email me about new events and communities</span>
            <input type="checkbox" checked={emailUpdates} onChange={() => void toggleEmails()} className="h-5 w-5 accent-[#34744c]" />
          </label>
        )}
      </div>
    </main>
  );
}

function Stat({ label, value }: { label: string; value: number | string }) {
  return (
    <div className="rounded-[18px] border border-white/60 bg-white/45 px-3 py-3 backdrop-blur-xl dark:border-white/[0.07] dark:bg-white/[0.035]">
      <p className="text-lg font-black tracking-[-0.04em]">{value}</p>
      <p className="mt-0.5 text-[10px] font-bold uppercase tracking-[0.12em] text-black/38 dark:text-white/35">{label}</p>
    </div>
  );
}

function FeatureCard({ title, description, icon: Icon, action, href }: { title: string; description: string; icon: React.ElementType; action: string; href: string }) {
  return (
    <Link href={href} className="group block rounded-[24px] border border-white/60 bg-white/42 p-5 text-left shadow-[0_16px_50px_rgba(16,46,28,0.07)] backdrop-blur-sm transition active:scale-[0.99] dark:border-white/[0.08] dark:bg-white/[0.04]">
      <div className="flex h-10 w-10 items-center justify-center rounded-[14px] bg-[#dceadf] text-[#245c3b] dark:bg-[#8ce6ad]/10 dark:text-[#8ce6ad]"><Icon size={19} /></div>
      <h2 className="mt-5 text-lg font-black tracking-[-0.035em]">{title}</h2>
      <p className="mt-1.5 min-h-10 text-sm leading-5 text-black/47 dark:text-white/43">{description}</p>
      <span className="mt-4 inline-flex items-center gap-2 text-xs font-black text-[#2d6d46] dark:text-[#9ae9b6]">{action} <ArrowRight size={14} className="transition group-hover:translate-x-1" /></span>
    </Link>
  );
}

function EmptyState({ icon: Icon, text }: { icon: React.ElementType; text: string }) {
  return (
    <div className="flex min-h-28 items-center gap-3 rounded-[20px] border border-dashed border-black/10 bg-white/22 px-4 dark:border-white/10 dark:bg-white/[0.02]">
      <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-black/[0.04] text-black/32 dark:bg-white/[0.05] dark:text-white/32"><Icon size={18} /></div>
      <p className="text-sm leading-5 text-black/42 dark:text-white/40">{text}</p>
    </div>
  );
}

function SubmissionTile({ icon: Icon, label, count, href }: { icon: React.ElementType; label: string; count: number; href: string }) {
  return (
    <Link href={href} className="flex min-h-20 items-center gap-3 rounded-[20px] border border-white/60 bg-white/45 px-4 text-left transition active:scale-[0.99] dark:border-white/[0.07] dark:bg-white/[0.035]">
      <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-[13px] bg-[#dceadf] text-[#245c3b] dark:bg-[#8ce6ad]/10 dark:text-[#8ce6ad]"><Icon size={17} /></div>
      <div><p className="text-lg font-black leading-none">{count}</p><p className="mt-1 text-xs font-bold text-black/45 dark:text-white/42">{label}</p></div>
    </Link>
  );
}
