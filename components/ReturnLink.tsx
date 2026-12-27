"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { sendChange } from "./sendChange";

/* The page a return's emailed link opens (app/return, /return#r=<token>). The link names no store, so it still works
   after the store changes its address: the token (after the "#", so in no server's log) is sent in a request's body, the
   server says which store it is for (app/api/public/return), and the visitor goes on to that store's return page with
   the same token, in the email's language when the link names one (server/returns.ts returnAddress). What this page says
   itself is in Arabic and English. */
const words = {
  wait: { ar: "جارٍ فتح طلب الإرجاع…", en: "Opening your return…" },
  bad: {
    ar: "انتهت مدة هذا الرابط أو أنه غير صحيح. افتح متجر طلبك، واطلب الإرجاع من حسابك أو من صفحة سياسة الإرجاع.",
    en: "This link has expired or isn't right. Open the store you ordered from, and ask for the return from your account or its return policy page.",
  },
  slow: { ar: "محاولات كثيرة. انتظر قليلًا ثم حاول مجددًا.", en: "Too many tries. Wait a while and try again." },
  net: { ar: "تعذّر الاتصال. تحقّق من الإنترنت وحاول مجددًا.", en: "Couldn't connect. Check your internet and try again." },
  again: { ar: "حاول مجددًا", en: "Try again" },
};
type State = "wait" | "bad" | "slow" | "net";

export function ReturnLink() {
  const [state, setState] = useState<State>("wait");
  /* the link opened last: a slower answer about the one before it leads nowhere */
  const asked = useRef(0);
  const go = useCallback(async () => {
    const mine = ++asked.current;
    const said = new URLSearchParams(window.location.hash.slice(1));
    const token = said.get("r") ?? "";
    const lang = said.get("lang") === "en" ? "lang=en&" : "";
    if (!/^[A-Za-z0-9_-]{43}$/.test(token)) return setState("bad");
    setState("wait");
    const r = await sendChange("/api/public/return", "POST", { token }, { fresh: true });
    if (mine !== asked.current) return;
    if (r.data?.result === "ok" && typeof r.data.slug === "string") return window.location.replace(`/${encodeURIComponent(r.data.slug)}?${lang}account=returns#r=${token}`);
    setState(r.status === 404 ? "bad" : r.status === 429 ? "slow" : "net");
  }, []);
  useEffect(() => {
    void go();
    const on = () => void go();
    window.addEventListener("hashchange", on);
    return () => window.removeEventListener("hashchange", on);
  }, [go]);
  const w = words[state];
  return (
    <main className="dash grid min-h-screen grid-cols-[minmax(0,1fr)] place-items-center bg-page px-5 text-fg">
      <div className="grid w-full max-w-[460px] gap-3 rounded-[18px] border border-fg/10 bg-card px-6 py-6 text-center">
        <div role={state === "wait" ? "status" : "alert"} className="grid gap-3">
          <p dir="rtl" lang="ar" className="text-[15px] font-semibold leading-[1.7]">{w.ar}</p>
          <p dir="ltr" lang="en" className="text-[14px] leading-[1.6] text-muted">{w.en}</p>
        </div>
        {(state === "slow" || state === "net") && (
          <button type="button" onClick={() => void go()} className="mt-1 inline-flex min-h-11 items-center justify-self-center rounded-full bg-btn-ink px-5 text-[13px] font-semibold text-white transition hover:bg-btn-ink-hover">
            <span lang="ar">{words.again.ar}</span>
            <span className="mx-1.5 opacity-50">·</span>
            <span lang="en">{words.again.en}</span>
          </button>
        )}
      </div>
    </main>
  );
}
