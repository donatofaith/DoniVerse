"use client";

import { Mail } from "lucide-react";
import { useEffect, useState } from "react";

import { supabase } from "@/lib/supabase/client";

/** Asks each signed-in student once. Nobody gets these emails without saying yes. */
export default function EmailUpdatesPrompt() {
  const [state, setState] = useState<"hidden" | "ask" | "saving" | "failed">("hidden");

  useEffect(() => {
    let cancelled = false;
    void (async () => {
      const { data } = await supabase.auth.getSession();
      if (!data.session) return;
      const answer = await supabase.rpc("get_doniverse_email_updates");
      if (!cancelled && !answer.error && answer.data === null) setState("ask");
    })();
    return () => { cancelled = true; };
  }, []);

  if (state === "hidden") return null;

  const reply = async (enabled: boolean) => {
    setState("saving");
    const { error } = await supabase.rpc("set_doniverse_email_updates", { p_enabled: enabled });
    setState(error ? "failed" : "hidden");
  };

  return (
    <section aria-labelledby="email-updates" className="relative z-10 mt-5 rounded-[24px] border border-white/65 bg-white/55 p-4 dark:border-white/10 dark:bg-white/[0.06] sm:flex sm:items-center sm:justify-between sm:gap-5">
      <div className="flex gap-3">
        <Mail size={20} className="mt-0.5 shrink-0 text-[#316e48] dark:text-[#a9efc1]" aria-hidden="true" />
        <div>
          <h2 id="email-updates" className="text-sm font-extrabold">Get an email when something new is on?</h2>
          <p role="status" className="mt-1 text-xs leading-5 opacity-60">
            {state === "failed" ? "That didn't save. Check your connection and try again." : "New campus events and communities. You can stop any time."}
          </p>
        </div>
      </div>
      <div className="mt-3 flex shrink-0 gap-2 sm:mt-0">
        <button type="button" disabled={state === "saving"} onClick={() => void reply(false)} className="min-h-11 flex-1 rounded-[14px] border border-black/10 px-4 text-sm font-bold disabled:opacity-60 dark:border-white/15">No thanks</button>
        <button type="button" disabled={state === "saving"} onClick={() => void reply(true)} className="min-h-11 flex-1 rounded-[14px] bg-[#174d31] px-4 text-sm font-black text-white disabled:opacity-60">Yes, email me</button>
      </div>
    </section>
  );
}
