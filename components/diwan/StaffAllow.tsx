"use client";

import { useEffect, useRef, useState } from "react";
import { appAddress, onThisComputer } from "../claudeConnections";
import { usePageTitle } from "../pageTitle";
import { LangSwitch } from "../Prefs";
import { Skeleton } from "../Skeleton";
import { DiwanLogo } from "./DiwanLogo";
import { OwnPasswordField, passwordAgainWords } from "./passwordAgain";
import { saveFail, saveFailWords } from "./saveFail";
import { PAPER } from "./Shell";
import { STAFF_CLAUDE_DAYS, STAFF_CLAUDE_PAGE, type StaffConnectRequest } from "./staffClaude";
import { Btn, send, useApi, useDiwanMsg, useT } from "./ui";

/* The page where a staff member lets Claude read Diwan (app/diwan/allow): which app, what it reads and never gets, until
   when, then their own password, Allow and Cancel. Signed out, they sign in first and come back here (useApi). Their answer
   goes to the server, which gives Claude's address to go on to. */

const API = "/api/diwan/claude/request";

export function StaffAllow() {
  const t = useT();
  /* null until the address is read; "": it has no request */
  const [id, setId] = useState<string | null>(null);
  useEffect(() => {
    const q = new URLSearchParams(window.location.search);
    setId(q.has("error") ? "" : (q.get("request") ?? ""));
  }, []);
  const s = useApi<StaffConnectRequest>(id ? `${API}?id=${encodeURIComponent(id)}` : null);
  /* what the answer said of the request itself: it is over, or the switch was turned off meanwhile */
  const [over, setOver] = useState<"expired" | "off" | null>(null);
  usePageTitle(`Diwan | ${t("Connect Claude", "ربط Claude")}`);

  /* back from Claude with the browser's Back: the request may be used by now */
  const again = useRef(s.reload);
  again.current = s.reload;
  useEffect(() => {
    const back = (e: PageTransitionEvent) => e.persisted && again.current();
    window.addEventListener("pageshow", back);
    return () => window.removeEventListener("pageshow", back);
  }, []);

  const is = id === "" ? "expired" : (over ?? s.error);
  return (
    <div className={`min-h-screen text-fg ${PAPER}`}>
      <header className="flex justify-end gap-2 px-4 pt-4">
        <LangSwitch iconOnly />
      </header>
      <main data-lang-fade className="mx-auto w-full max-w-md px-4 pb-16 pt-6 sm:pt-10">
        <div className="mb-8 flex flex-col items-center text-center">
          <DiwanLogo stacked symbol />
        </div>
        <div className="rounded-2xl bg-card p-6 shadow-[0_1px_2px_rgb(var(--dark)/0.04),0_12px_32px_-16px_rgb(var(--dark)/0.18)] ring-1 ring-fg/[0.08] sm:p-7">
          {is === "expired" ? (
            <Over
              title={t("This request is no longer valid", "لم يعد هذا الطلب صالحًا")}
              body={t("If you already pressed Allow, Claude is connected: you will find it on Diwan's page for Claude. If not, go back to Claude and start connecting again.", "إذا ضغطت «السماح» من قبل فقد ارتبط Claude، وستجده في صفحة «Diwan في Claude». وإلا فارجع إلى Claude وابدأ الربط من جديد.")}
            />
          ) : is === "off" ? (
            <Over
              title={t("Diwan in Claude is switched off", "«Diwan في Claude» متوقف")}
              body={t("It is turned on in Platform settings. Then go back to Claude and start connecting again.", "يُفعَّل من «إعدادات المنصة». بعدها ارجع إلى Claude وابدأ الربط من جديد.")}
            />
          ) : is ? (
            <div role="alert">
              <p className="text-sm leading-relaxed text-muted">{t("Couldn't open the request. Try again.", "تعذّر فتح الطلب. حاول مجددًا.")}</p>
              <Btn className="mt-5" kind="ghost" onClick={s.reload}>{t("Try again", "حاول مجددًا")}</Btn>
            </div>
          ) : s.data && id ? (
            <Ask id={id} asked={s.data} onOver={setOver} />
          ) : (
            <div role="status">
              <span className="sr-only">{t("Opening the request…", "جارٍ فتح الطلب…")}</span>
              <Skeleton className="h-6 w-3/4" />
              <Skeleton className="mt-5 h-40 w-full" />
              <Skeleton className="mt-5 h-11 w-full" />
            </div>
          )}
        </div>
      </main>
    </div>
  );
}

function Over({ title, body }: { title: string; body: string }) {
  const t = useT();
  return (
    <div role="alert">
      <h1 className="text-xl font-bold leading-snug">{title}</h1>
      <p className="mt-2 text-sm leading-relaxed text-muted">{body}</p>
      <a href={STAFF_CLAUDE_PAGE} className="mt-5 inline-block text-sm font-semibold text-primary underline underline-offset-2">{t("Open Diwan", "افتح Diwan")}</a>
    </div>
  );
}

function Ask({ id, asked, onOver }: { id: string; asked: StaffConnectRequest; onOver: (is: "expired" | "off") => void }) {
  const t = useT();
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState<"allow" | "cancel" | null>(null);
  const [err, setErr] = useDiwanMsg();

  const answer = async (allow: boolean) => {
    if (busy) return;
    if (allow && !password) return setErr((t) => t("Type your own password to allow.", "اكتب كلمة مرورك للسماح."));
    setBusy(allow ? "allow" : "cancel");
    setErr("");
    const r = await send(API, "POST", allow ? { id, allow, myPassword: password } : { id, allow });
    if (r.ok) {
      const to = appAddress(r.data?.to);
      /* the buttons stay pressed until Claude's page takes this one's place */
      return to ? window.location.assign(to) : onOver("expired");
    }
    setBusy(null);
    const said = r.data?.result;
    if (said === "expired" || said === "off") return onOver(said);
    setPassword("");
    setErr((t) => passwordAgainWords(t, r.data) ?? saveFailWords(t, saveFail(r)));
  };

  const list = "mt-2 grid list-disc gap-1.5 ps-5 text-[13px] leading-relaxed";
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        void answer(true);
      }}
    >
      <h1 className="text-xl font-bold leading-snug tracking-tight">
        {t("Let ", "السماح لـ ")}<bdi>{asked.app}</bdi>{t(" read Diwan?", " بقراءة Diwan؟")}
      </h1>
      <p className="mt-2 text-sm leading-relaxed text-muted">
        {t("Allow only if you started this yourself, just now. If someone sent you here, press Cancel.", "اسمح فقط إذا بدأت الربط بنفسك الآن. إن أرسلك أحد إلى هنا فاضغط «إلغاء».")}
      </p>

      <h2 className="mt-5 text-sm font-semibold">{t("It will read:", "سيقرأ:")}</h2>
      <ul className={list}>
        <li>{t("How many stores there are, and each store's name, link, plan, status and counts.", "عدد المتاجر، واسم كل متجر ورابطه وباقته وحالته وأعداده.")}</li>
        <li>{t("The total sales of all stores, and what merchants paid Bastah.", "مجموع مبيعات كل المتاجر، وما دفعه التجار لبسطة.")}</li>
        <li>{t("What waits for the team, and tickets by subject and status.", "ما ينتظر الفريق، والتذاكر بموضوعها وحالتها.")}</li>
      </ul>
      <div className="mt-4 rounded-2xl bg-soft px-4 py-3.5">
        <h2 className="text-sm font-semibold">{t("It never gets:", "لا يصله أبدًا:")}</h2>
        <ul className={list}>
          <li>{t("The name, email, mobile and address in a merchant's account.", "الاسم والبريد والجوال والعنوان المسجّلة في حساب التاجر.")}</li>
          <li>{t("A store's customer list, or the names on its orders.", "قائمة عملاء المتجر، أو أسماء أصحاب الطلبات.")}</li>
          <li>{t("The messages inside tickets, receipts, CliQ details or passwords.", "الرسائل داخل التذاكر، والإيصالات، وبيانات كليك، وكلمات المرور.")}</li>
        </ul>
      </div>
      <p className="mt-4 text-[13px] leading-relaxed">
        <b className="font-semibold">{t("Store names and ticket subjects are shown as merchants wrote them.", "تظهر أسماء المتاجر ومواضيع التذاكر كما كتبها التجار.")}</b>{" "}
        {t("Emails and phone numbers in them are hidden where we can spot them, but a person's name typed there can reach Claude.", "نُخفي ما نتعرّف عليه فيها من بريد وأرقام هواتف، لكن اسم شخص كُتب هناك قد يصل إلى Claude.")}
      </p>
      <p className="mt-4 text-[13px] leading-relaxed">
        <b className="font-semibold">{t("It only reads. It can't change anything.", "يقرأ فقط، ولا يستطيع تغيير أي شيء.")}</b>{" "}
        {t(`It lasts ${STAFF_CLAUDE_DAYS} days, and you can disconnect it at any time in Diwan. Every question is written in the staff log.`, `يدوم ${STAFF_CLAUDE_DAYS} يومًا، ويمكنك فصله في أي وقت من Diwan. ويُكتب كل سؤال في سجل الفريق.`)}
      </p>

      {onThisComputer(asked.host) && (
        <p className="mt-4 rounded-xl bg-amber-500/15 px-4 py-2.5 text-sm font-medium leading-relaxed text-amber-900">
          {t("This is a program on this computer. Allow only if you just started connecting from Claude Code.", "هذا برنامج على هذا الكمبيوتر. اسمح له فقط إذا بدأت الربط للتو من Claude Code.")}
        </p>
      )}
      <p className="mt-4 text-[13px] leading-relaxed text-muted">
        {t("Access goes to ", "يذهب إذن القراءة إلى ")}<bdi dir="ltr" className="break-all font-semibold text-fg">{asked.host}</bdi>.
      </p>

      <div className="mt-5">
        <OwnPasswordField t={t} value={password} onChange={(v) => { setPassword(v); setErr(""); }} />
      </div>
      {err && <p role="alert" className="mt-3 text-sm font-semibold text-red-700">{err}</p>}
      <div className="mt-5 flex flex-wrap gap-3">
        <Btn type="button" kind="ghost" className="min-h-11 flex-1 basis-[120px]" disabled={!!busy} onClick={() => void answer(false)}>
          {busy === "cancel" ? t("Cancelling…", "جارٍ الإلغاء…") : t("Cancel", "إلغاء")}
        </Btn>
        <Btn type="submit" className="min-h-11 flex-1 basis-[120px]" disabled={!!busy}>
          {busy === "allow" ? t("Allowing…", "جارٍ السماح…") : t("Allow", "السماح")}
        </Btn>
      </div>
    </form>
  );
}
