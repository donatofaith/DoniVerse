"use client";

import { useEffect, useState } from "react";
import { ShieldCheck } from "lucide-react";
import Link from "next/link";

import { supabase } from "@/lib/supabase/client";

export default function AdminAccessChip() {
  const [hasAdminAccess, setHasAdminAccess] = useState(false);

  useEffect(() => {
    let request = 0;
    let timer: number | undefined;

    const { data: { subscription } } = supabase.auth.onAuthStateChange((_event, session) => {
      const currentRequest = ++request;
      window.clearTimeout(timer);
      setHasAdminAccess(false);

      const userId = session?.user.id;
      if (!userId) return;

      // Run the membership lookup after the auth callback releases its lock.
      timer = window.setTimeout(async () => {
        const { data, error } = await supabase
          .from("admin_users")
          .select("role")
          .eq("user_id", userId)
          .maybeSingle();

        if (currentRequest === request) {
          setHasAdminAccess(!error && (data?.role === "admin" || data?.role === "super_admin"));
        }
      }, 0);
    });

    return () => {
      request++;
      window.clearTimeout(timer);
      subscription.unsubscribe();
    };
  }, []);

  if (!hasAdminAccess) return null;

  return (
    <Link
      href="/admin"
      className="mt-5 inline-flex min-h-11 items-center gap-2 rounded-full border border-white/70 bg-white/60 px-4 text-sm font-extrabold text-[#245c3a] shadow-sm dark:border-white/12 dark:bg-[#0b1410]/72 dark:text-[#a9efc1]"
    >
      <ShieldCheck size={17} aria-hidden="true" />
      Admin dashboard
    </Link>
  );
}
