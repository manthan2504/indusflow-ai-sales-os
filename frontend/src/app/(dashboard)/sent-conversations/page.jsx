"use client";

import { useEffect, useState } from "react";
import { toast } from "sonner";
import { useRfqInbox } from "@/hooks/use-rfq-inbox";

export default function SentConversationsPage() {
  const inbox = useRfqInbox();
  const [rows, setRows] = useState([]);

  useEffect(() => {
    void (async () => {
      try {
        setRows(await inbox.sentReplies());
      } catch (err) {
        toast.error(err?.message ?? "Failed to load sent conversations");
      }
    })();
  }, []);

  return (
    <section className="space-y-4">
      <div className="panel p-5">
        <h1 className="text-xl font-semibold">Sent Conversations</h1>
        <p className="mt-1 text-sm text-[var(--text-secondary)]">Replies sent from RFQ Inbox through Zoho Mail.</p>
      </div>
      <div className="space-y-3">
        {rows.map((item) => (
          <article key={item.id} className="panel p-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="font-medium">{item.thread_subject || item.subject}</p>
              <span className="text-xs text-emerald-300">Sent: {item.sent_at ? new Date(item.sent_at).toLocaleString() : "-"}</span>
            </div>
            <p className="mt-1 text-xs text-[var(--text-secondary)]">{item.company_name || "Unknown company"} | To: {item.recipient_email}</p>
            <p className="mt-2 text-sm text-[var(--text-secondary)]">Subject: {item.subject}</p>
            <p className="mt-2 whitespace-pre-wrap rounded-md bg-white/5 p-3 text-sm text-[var(--text-secondary)]">{item.body}</p>
          </article>
        ))}
        {!rows.length ? <div className="panel p-5 text-sm text-[var(--text-secondary)]">No sent conversation yet.</div> : null}
      </div>
    </section>
  );
}
