"use client";

import { Loader2 } from "lucide-react";
import { useEffect, useRef, useState } from "react";

export type ReviewRequest = { id: string; title: string; decision: "approve" | "reject" | "email" };

const REASONS = ["Missing details", "Already listed", "Not a FUTA event or community", "Image isn't suitable", "Couldn't confirm it"];

/** Every publish, rejection or student email goes through here, so none of them happens by accident. */
export default function ReviewDialog({ request, busy, onCancel, onConfirm }: {
  request: ReviewRequest;
  busy: boolean;
  onCancel: () => void;
  onConfirm: (options: { note: string; notify: boolean }) => void;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const [note, setNote] = useState("");
  const [notify, setNotify] = useState(request.decision === "email");
  const { decision, title } = request;

  useEffect(() => { ref.current?.showModal(); }, []);

  return (
    <dialog
      ref={ref}
      onCancel={(event) => { event.preventDefault(); if (!busy) onCancel(); }}
      aria-labelledby="review-title"
      className="m-auto w-[min(460px,calc(100vw-32px))] rounded-[28px] border border-white/60 bg-[#f6f8f4] p-6 text-[#102017] shadow-2xl backdrop:bg-black/45 dark:border-white/10 dark:bg-[#0a130e] dark:text-white"
    >
      <h2 id="review-title" className="text-xl font-black tracking-[-0.03em]">
        {decision === "approve" ? "Publish this?" : decision === "reject" ? "Reject this?" : "Email every student?"}
      </h2>
      <p className="mt-1 text-sm font-semibold opacity-60">{title}</p>

      {decision === "approve" && (
        <label className="mt-5 flex cursor-pointer items-start gap-3 rounded-[18px] border border-black/10 p-4 dark:border-white/10">
          <input type="checkbox" checked={notify} onChange={(event) => setNotify(event.target.checked)} className="mt-0.5 h-5 w-5 accent-[#34744c]" />
          <span>
            <span className="block text-sm font-black">Also email students</span>
            <span className="mt-0.5 block text-xs leading-5 opacity-60">Goes to everyone with a confirmed account who hasn&apos;t unsubscribed. It can&apos;t be undone.</span>
          </span>
        </label>
      )}
      {decision === "email" && <p className="mt-4 text-sm leading-6">This goes to everyone with a confirmed account who hasn&apos;t unsubscribed. It can&apos;t be undone.</p>}
      {decision === "reject" && (
        <div className="mt-5">
          <label className="block text-sm font-black" htmlFor="review-note">Reason (the student sees this)</label>
          <textarea id="review-note" rows={3} maxLength={500} value={note} onChange={(event) => setNote(event.target.value)} className="field-input mt-2 w-full py-3" placeholder="Tell them what to fix" />
          <div className="mt-2 flex flex-wrap gap-2">
            {REASONS.map((reason) => (
              <button key={reason} type="button" onClick={() => setNote(reason)} className="min-h-9 rounded-full border border-black/10 px-3 text-xs font-bold dark:border-white/15">{reason}</button>
            ))}
          </div>
        </div>
      )}

      <div className="mt-6 flex gap-2">
        <button type="button" onClick={onCancel} disabled={busy} className="min-h-12 flex-1 rounded-[16px] border border-black/10 text-sm font-black dark:border-white/15">Cancel</button>
        <button type="button" onClick={() => onConfirm({ note: note.trim(), notify })} disabled={busy} className={`flex min-h-12 flex-1 items-center justify-center gap-2 rounded-[16px] text-sm font-black text-white disabled:opacity-60 ${decision === "reject" ? "bg-red-700" : "bg-[#174d31]"}`}>
          {busy && <Loader2 size={16} className="animate-spin" />}
          {decision === "reject" ? "Reject" : decision === "email" ? "Send email" : notify ? "Publish and email" : "Publish"}
        </button>
      </div>
    </dialog>
  );
}
