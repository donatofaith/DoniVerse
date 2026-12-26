"use client";

import Link from "next/link";
import { useState } from "react";

import { DONIVERSE_NAME } from "@/lib/brand";
import { supabase } from "@/lib/supabase/client";

// A button, not an automatic action: mail scanners open links and would unsubscribe people by accident.
export default function UnsubscribePage() {
  const [state, setState] = useState<"ask" | "busy" | "done" | "invalid" | "failed">("ask");

  async function unsubscribe() {
    const token = new URLSearchParams(window.location.search).get("token") ?? "";
    if (!/^[0-9a-f-]{36}$/i.test(token)) { setState("invalid"); return; }
    setState("busy");
    const { data, error } = await supabase.rpc("unsubscribe_doniverse_emails", { p_token: token });
    setState(error ? "failed" : data ? "done" : "invalid");
  }

  const text = {
    ask: "You'll stop getting emails about new events and communities. Your account stays as it is.",
    busy: "One moment...",
    done: "Done. You won't get these emails again. You can turn them back on in My Campus.",
    invalid: "This link isn't valid. Sign in and change it in My Campus instead.",
    failed: "That didn't work. Check your connection and try again.",
  }[state];

  return (
    <main className="flex min-h-[100dvh] items-center justify-center px-5 text-[#102017] dark:text-white">
      <section className="w-full max-w-md rounded-[30px] border border-white/60 bg-white/60 p-7 text-center dark:border-white/10 dark:bg-[#0b1410]/80">
        <h1 className="text-2xl font-black">Stop {DONIVERSE_NAME} emails</h1>
        <p role="status" className="mt-3 text-sm leading-6 opacity-70">{text}</p>
        {(state === "ask" || state === "busy" || state === "failed") && (
          <button type="button" onClick={() => void unsubscribe()} disabled={state === "busy"} className="mt-5 min-h-12 w-full rounded-[16px] bg-[#174d31] px-5 text-sm font-black text-white disabled:opacity-60">Unsubscribe</button>
        )}
        <Link href="/" className="mt-4 inline-block text-sm font-bold underline">Open {DONIVERSE_NAME}</Link>
      </section>
    </main>
  );
}
