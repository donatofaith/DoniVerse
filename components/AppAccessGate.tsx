"use client";

import type { ReactNode } from "react";
import { useEffect, useRef, useState } from "react";
import { GraduationCap } from "lucide-react";
import { usePathname, useRouter } from "next/navigation";
import { DONIVERSE_NAME, DONIVERSE_STORAGE_KEYS, DONIVERSE_TAGLINE } from "@/lib/brand";
import CampusBackdrop from "@/components/CampusBackdrop";
import { supabase } from "@/lib/supabase/client";
import { migrateLegacyStorage } from "@/lib/storage-migrations";

const openRoutes = new Set([
  "/auth",
  "/auth/callback",
  "/onboarding",
  "/reset-password",
  "/unsubscribe",
  "/help",
]);
const immersiveRoutes = new Set(["/auth", "/auth/callback", "/reset-password"]);
const publicContentRoute = /^\/discover\/(event|community)\/[^/]+$/;

let accessCache: { userId: string | null; onboardingCompleted: boolean; checkedAt: number } | null = null;
const ACCESS_CACHE_TTL_MS = 5 * 60 * 1000;

export default function AppAccessGate({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const [ready, setReady] = useState(() => openRoutes.has(pathname) || publicContentRoute.test(pathname));
  const checkedPathRef = useRef<string | null>(null);

  useEffect(() => {
    const { data } = supabase.auth.onAuthStateChange((event) => {
      if (event === "SIGNED_OUT" || event === "SIGNED_IN" || event === "USER_UPDATED") {
        accessCache = null;
        checkedPathRef.current = null;
        if (event === "SIGNED_OUT" && !openRoutes.has(pathname) && !publicContentRoute.test(pathname)) {
          router.replace("/auth");
        }
      }
    });
    return () => data.subscription.unsubscribe();
  }, [pathname, router]);

  useEffect(() => {
    let cancelled = false;

    async function checkAccess() {
      migrateLegacyStorage();

      if (openRoutes.has(pathname) || publicContentRoute.test(pathname)) {
        checkedPathRef.current = pathname;
        if (!cancelled) setReady(true);
        return;
      }

      if (checkedPathRef.current === pathname) return;

      const cached = accessCache && Date.now() - accessCache.checkedAt < ACCESS_CACHE_TTL_MS
        ? accessCache
        : null;
      const { data, error } = cached
        ? { data: { session: null }, error: null }
        : await supabase.auth.getSession();

      if (cancelled) return;

      const session = error ? null : data.session;

      if (cached?.userId) {
        if (!cached.onboardingCompleted) {
          router.replace("/onboarding");
          return;
        }
        checkedPathRef.current = pathname;
        setReady(true);
        return;
      }

      if (cached && !cached.userId) {
        const guest = window.localStorage.getItem(DONIVERSE_STORAGE_KEYS.guestMode) === "1";
        if (guest) {
          checkedPathRef.current = pathname;
          setReady(true);
          return;
        }
      }

      if (session) {
        const { data: profile } = await supabase
          .from("profiles")
          .select("onboarding_completed")
          .eq("id", session.user.id)
          .maybeSingle();

        if (cancelled) return;

        if (!profile?.onboarding_completed) {
          router.replace("/onboarding");
          return;
        }

        accessCache = { userId: session.user.id, onboardingCompleted: true, checkedAt: Date.now() };
        checkedPathRef.current = pathname;
        setReady(true);
        return;
      }

      const currentGuest = window.localStorage.getItem(DONIVERSE_STORAGE_KEYS.guestMode) === "1";

      if (currentGuest) {
        accessCache = { userId: null, onboardingCompleted: false, checkedAt: Date.now() };
        checkedPathRef.current = pathname;
        setReady(true);
        return;
      }

      router.replace("/auth");
    }

    void checkAccess();

    return () => {
      cancelled = true;
    };
  }, [pathname, router]);

  if (!ready) {
    return (
      <main className="flex min-h-[100dvh] items-center justify-center bg-[#f5f5ef] px-6 text-[#132118] dark:bg-[#07100b] dark:text-white">
        <div className="flex flex-col items-center text-center">
          <div className="flex h-14 w-14 items-center justify-center rounded-[18px] bg-[#123f29] text-white shadow-[0_18px_50px_rgba(18,63,41,0.18)] dark:bg-[#91eab0] dark:text-[#082013]">
            <GraduationCap size={25} />
          </div>
          <p className="mt-4 text-xl font-black tracking-[-0.045em]">{DONIVERSE_NAME}</p>
          <p className="mt-1 text-xs text-black/40 dark:text-white/35">{DONIVERSE_TAGLINE}</p>
          <div className="mt-5 h-1.5 w-20 overflow-hidden rounded-full bg-black/[0.06] dark:bg-white/[0.08]">
            <div className="h-full w-1/2 animate-pulse rounded-full bg-[#34744c] dark:bg-[#8ce6ad]" />
          </div>
        </div>
      </main>
    );
  }

  if (immersiveRoutes.has(pathname)) {
    return <>{children}</>;
  }

  return (
    <>
      <CampusBackdrop className="doniverse-campus-background" />
      <div className="doniverse-app-surface">{children}</div>
    </>
  );
}
