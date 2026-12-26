"use client";

import { Share2 } from "lucide-react";
import { useState } from "react";

export default function ShareButton({ title, text }: { title: string; text: string }) {
  const [copied, setCopied] = useState(false);

  async function share() {
    const url = window.location.href;
    if (navigator.share) {
      try {
        await navigator.share({ title, text, url });
        return;
      } catch (error) {
        if (error instanceof DOMException && error.name === "AbortError") return;
      }
    }
    try {
      await navigator.clipboard.writeText(url);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      window.prompt("Copy this link", url);
    }
  }

  return (
    <button type="button" onClick={() => void share()} className="inline-flex min-h-11 items-center justify-center gap-2 rounded-full border border-white/65 bg-white/52 px-4 text-xs font-black text-[#214f34] dark:border-white/10 dark:bg-white/[0.06] dark:text-white">
      <Share2 size={15} /> {copied ? "Link copied" : "Share"}
    </button>
  );
}
