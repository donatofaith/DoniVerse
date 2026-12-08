"use client";

import { CalendarPlus } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";

export default function StudentEventSubmitChip() {
  const pathname = usePathname();

  if (pathname !== "/discover") return null;

  return (
    <Link
      href="/discover/submit-event"
      className="fixed bottom-[calc(92px+env(safe-area-inset-bottom))] right-4 z-[85] flex min-h-12 items-center gap-2 rounded-full border border-white/70 bg-[#174d31]/94 px-4 text-xs font-black text-white shadow-[0_18px_55px_rgba(18,63,41,0.25)] backdrop-blur-sm transition active:scale-[0.97] dark:border-white/10 dark:bg-[#9bedb7] dark:text-[#0b2717] sm:right-6"
      aria-label="Submit a campus event"
    >
      <CalendarPlus size={17} />
      Submit event
    </Link>
  );
}
