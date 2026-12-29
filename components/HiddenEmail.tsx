"use client";

import { useState } from "react";
import { merchantCall } from "./merchantApi";
import type { Lang } from "./content";
import { maskEmail } from "./safeEmail";
import { toast } from "./dash/Toast";

/** Asks Bastah for one customer's whole email (app/api/customer-email), or null (said in a toast) */
export async function customerEmail(lang: Lang, from: "order" | "cart" | "message", id: string): Promise<string | null> {
  const r = await merchantCall("/api/customer-email", "POST", { from, id });
  if (r?.status === 200 && typeof r.data?.email === "string") return r.data.email;
  toast({
    key: "customer-email",
    tone: "bad",
    title:
      r?.data?.result === "slow-down"
        ? lang === "ar" ? "عرضت عناوين كثيرة في وقت قصير. حاول مجددًا بعد قليل." : "You opened many addresses in a short time. Try again in a while."
        : lang === "ar" ? "تعذّر عرض البريد. حاول مجددًا." : "The email couldn't be shown. Try again.",
  });
  return null;
}

/** An email as Bastah shows every email (owner, 29 Dec 2026): hidden, "saa***@gmail.com" (safeEmail.ts maskEmail); pressing
    it shows the whole address, pressing again hides it. `email`: the address, or its hidden form when the page has only
    that; `ask`: gets the whole address then (customerEmail). With nothing to show (the tour, a page before signing in)
    it is plain text. Give it the order's or message's `key`: what was shown for one is never shown for the next. */
export function HiddenEmail({ lang, email, ask, className = "" }: { lang: Lang; email: string; ask?: () => Promise<string | null>; className?: string }) {
  const [full, setFull] = useState("");
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const hidden = maskEmail(email);
  const known = email.includes("*") ? full : email;
  if (!hidden) return null;
  if (!known && !ask) return <bdi dir="ltr" className={className}>{hidden}</bdi>;
  const press = async (e: React.MouseEvent) => {
    /* a row that opens something of its own stays as it is */
    e.stopPropagation();
    e.preventDefault();
    if (open || known) return setOpen(!open);
    setBusy(true);
    const got = await ask!();
    setBusy(false);
    if (!got) return;
    setFull(got);
    setOpen(true);
  };
  const label = open ? (lang === "ar" ? "إخفاء البريد" : "Hide the email") : lang === "ar" ? "إظهار البريد كاملًا" : "Show the full email";
  return (
    <button
      type="button"
      dir="ltr"
      aria-expanded={open}
      aria-busy={busy}
      title={label}
      onClick={(e) => void press(e)}
      className={`relative min-w-0 max-w-full cursor-pointer rounded text-start underline decoration-dotted decoration-1 underline-offset-4 transition hover:text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary ${open ? "select-text whitespace-normal break-all" : "truncate"} ${busy ? "opacity-60" : ""} ${className}`}
    >
      {open ? known : hidden}
      <span className="sr-only"> ({label})</span>
    </button>
  );
}
