"use client";

import { useEffect, useRef, useState, type FormEvent, type ReactNode } from "react";
import { CLAUDE_ICON, SHOW_CLAUDE_ICON } from "../claudeConnect";
import { appAddress, onThisComputer } from "../claudeConnections";
import { DkIcon, type DkIconName } from "../dash/Icon";
import { usePageTitle } from "../pageTitle";
import { LangSwitch } from "../Prefs";
import { Skeleton } from "../Skeleton";
import { DiwanLogo } from "./DiwanLogo";
import { NoteFold } from "./NoteFold";
import { OwnPasswordField, passwordAgainWords } from "./passwordAgain";
import { saveFail, saveFailWords } from "./saveFail";
import { PAPER } from "./Shell";
import { STAFF_CLAUDE_DAYS, STAFF_CLAUDE_PAGE, type StaffConnectRequest } from "./staffClaude";
import { Btn, send, useApi, useT } from "./ui";

/* The page where a staff member lets Claude read Diwan (app/diwan/allow), in two short steps as Google asks (owner,
   1 Jan 2027): first who asks, for which account, what it reads and where access goes, with Cancel and Allow; then «أكّد أنك
   أنت», their own password. Only the second step sends an Allow. Signed out, they sign in first and come back here
   (useApi). Their answer goes to the server, which gives Claude's address to go on to. */

const API = "/api/diwan/claude/request";
/** Who is signed in: their own name and email, from the same sign-in the request needs */
type Me = { staff: { name: string; email: string } };

export function StaffAllow() {
  const t = useT();
  /* null until the address is read; "": it has no request */
  const [id, setId] = useState<string | null>(null);
  useEffect(() => {
    const q = new URLSearchParams(window.location.search);
    setId(q.has("error") ? "" : (q.get("request") ?? ""));
  }, []);
  const s = useApi<StaffConnectRequest>(id ? `${API}?id=${encodeURIComponent(id)}` : null);
  const me = useApi<Me>(id ? "/api/diwan/auth/me" : null);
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
    <div className={`grid min-h-screen place-items-center px-4 py-4 text-fg [--icon-tint:rgb(var(--lavender))] sm:py-8 ${PAPER}`}>
      <main data-lang-fade className="w-full min-w-0 max-w-[460px] rounded-[24px] bg-card shadow-[0_1px_2px_rgb(var(--dark)/0.04),0_12px_32px_-16px_rgb(var(--dark)/0.18)] ring-1 ring-fg/[0.08]">
        <header className="flex items-center justify-between gap-3 border-b border-fg/10 px-5 py-2 sm:px-8">
          <p className="flex min-w-0 items-center gap-2.5 text-sm font-medium">
            <span aria-hidden="true"><DiwanLogo symbol /></span>
            {t("Connect to Diwan", "الربط مع Diwan")}
          </p>
          <LangSwitch iconOnly />
        </header>
        <div className="p-5 sm:px-8 sm:py-7">
          {is === "expired" ? (
            <Over
              title={t("This request is no longer valid", "لم يعد هذا الطلب صالحًا")}
              body={t("If you already confirmed with your password, look for Claude on Diwan's page for it. If it isn't there, go back to Claude and start connecting again.", "إذا أكّدت بكلمة مرورك من قبل، فابحث عن Claude في صفحة «Diwan في Claude». وإن لم تجده، فارجع إلى Claude وابدأ الربط من جديد.")}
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
          ) : s.data && id && !(me.loading && !me.data) ? (
            <Ask id={id} asked={s.data} who={me.data?.staff ?? null} onOver={setOver} />
          ) : (
            <div role="status">
              <span className="sr-only">{t("Opening the request…", "جارٍ فتح الطلب…")}</span>
              <Skeleton className="mx-auto h-12 w-12" />
              <Skeleton className="mx-auto mt-3 h-7 w-3/4" />
              <Skeleton className="mx-auto mt-3 h-10 w-40 !rounded-full" />
              <Skeleton className="mt-5 h-44 w-full" />
              <Skeleton className="mt-5 h-16 w-full" />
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

type Person = Me["staff"];

/** The top of both steps: the title, and the account it is about */
function Top({ title, who, icon = false }: { title: ReactNode; who: Person | null; icon?: boolean }) {
  const t = useT();
  const name = who && (who.name.trim() || who.email);
  return (
    <div className="flex flex-col items-center text-center">
      {icon && SHOW_CLAUDE_ICON && (
        // eslint-disable-next-line @next/next/no-img-element -- Anthropic's file, shown exactly as it is
        <img src={CLAUDE_ICON} alt="" width={48} height={48} className="mb-3 h-12 w-12 object-contain" />
      )}
      <h1 tabIndex={-1} className="max-w-full break-words text-[22px] font-bold leading-snug tracking-tight outline-none sm:text-2xl">{title}</h1>
      {name && (
        <p className="mt-3 flex max-w-full items-center gap-2 rounded-full border border-fg/15 py-1 pe-3.5 ps-1 text-sm">
          <span aria-hidden="true" className="grid h-7 w-7 flex-none place-items-center rounded-full bg-royal text-xs font-semibold text-white">{[...name][0].toUpperCase()}</span>
          <span className="sr-only">{t("Your account: ", "حسابك: ")}</span>
          <bdi className="min-w-0 truncate">{name}</bdi>
        </p>
      )}
    </div>
  );
}

export function Ask({ id, asked, who, onOver }: { id: string; asked: StaffConnectRequest; who: Person | null; onOver: (is: "expired" | "off") => void }) {
  const t = useT();
  const [step, setStep] = useState<"tell" | "confirm">("tell");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState<"allow" | "cancel" | null>(null);
  const [err, setErr] = useState("");
  const form = useRef<HTMLFormElement>(null);

  /* the keyboard goes where the step starts: the password, or back on the first step its title. Not when the page opens. */
  const moved = useRef(false);
  useEffect(() => {
    if (!moved.current) return;
    form.current?.querySelector<HTMLElement>(step === "confirm" ? "input" : "h1")?.focus();
    /* the second half of a double press lands on what the new step put there: it must not take the keyboard away */
    const stay = (e: MouseEvent) => e.preventDefault();
    window.addEventListener("mousedown", stay, true);
    const end = () => window.removeEventListener("mousedown", stay, true);
    const timer = setTimeout(end, 500);
    return () => {
      clearTimeout(timer);
      end();
    };
  }, [step]);
  const go = (to: "tell" | "confirm") => {
    moved.current = true;
    setPassword("");
    setErr("");
    setStep(to);
  };

  const answer = async (allow: boolean) => {
    if (busy) return;
    if (allow && !password) return setErr(t("Type your own password to allow.", "اكتب كلمة مرورك للسماح."));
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
    setErr(passwordAgainWords(t, r.data) ?? saveFailWords(t, saveFail(r)));
    form.current?.querySelector("input")?.focus();
  };

  const app = <bdi>{asked.app}</bdi>;
  const problem = err && <p role="alert" className="mt-3 text-sm font-semibold text-red-700">{err}</p>;
  const buttons = "mt-5 flex flex-wrap gap-3";
  const button = "min-h-11 flex-1 basis-[110px]";
  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (step === "tell") go("confirm");
    else void answer(true);
  };

  if (step === "confirm")
    return (
      <form ref={form} onSubmit={submit}>
        <Top title={t("Verify it's you", "أكّد أنك أنت")} who={who} />
        <p className="mb-5 mt-4 text-center text-sm leading-relaxed text-muted">{t("To let ", "لتسمح لـ ")}{app}{t(" read Diwan, type your password.", " بقراءة Diwan، اكتب كلمة مرورك.")}</p>
        <OwnPasswordField t={t} value={password} onChange={(v) => { setPassword(v); setErr(""); }} />
        {problem}
        <div className={buttons}>
          <Btn key="back" type="button" kind="ghost" className={button} disabled={!!busy} onClick={() => go("tell")}>{t("Back", "رجوع")}</Btn>
          <Btn key="allow" type="submit" className={button} disabled={!!busy}>{busy === "allow" ? t("Allowing…", "جارٍ السماح…") : t("Allow", "السماح")}</Btn>
        </div>
      </form>
    );

  const reads: [DkIconName, string][] = [
    ["store", t("Stores: name, link, plan, status and counts. When you ask about a store's merchant, also their name, email and mobile.", "المتاجر: الاسم والرابط والباقة والحالة والأعداد. وعند السؤال عن تاجر متجر: اسمه وبريده وجواله أيضًا.")],
    ["card", t("Total sales, and what merchants paid Bastah.", "مجموع المبيعات، وما دفعه التجار لبسطة.")],
    ["chat", t("Ticket subjects, and what waits for the team.", "مواضيع التذاكر، وما ينتظر الفريق.")],
  ];
  return (
    <form ref={form} onSubmit={submit}>
      <Top icon title={<>{t("", "يريد ")}{app}{t(" wants to read Diwan", " قراءة Diwan")}</>} who={who} />
      <ul className="mt-5 divide-y divide-fg/10 border-y border-fg/10">
        {reads.map(([icon, line]) => (
          <li key={icon} className="flex items-start gap-3.5 py-3 text-sm leading-relaxed">
            <DkIcon name={icon} size={22} />
            <span className="min-w-0">{line}</span>
          </li>
        ))}
      </ul>
      <NoteFold title={t("What Claude can't see, and what we keep", "ما لا يراه Claude، وما نحفظه")}>
        <p>{t("Claude never gets customers' names, emails, mobiles or addresses, a merchant's address, the messages inside tickets, receipts, CliQ details or passwords.", "لا تصل إلى Claude أبدًا أسماء العملاء وبريدهم وجوالاتهم وعناوينهم، وعنوان التاجر، والرسائل داخل التذاكر، والإيصالات، وبيانات كليك، وكلمات المرور.")}</p>
        <p className="mt-2">{t("Store names and ticket subjects show as merchants wrote them. Emails and phone numbers in them are hidden where we can spot them, but a person's name typed there can reach Claude.", "تظهر أسماء المتاجر ومواضيع التذاكر كما كتبها التجار. نُخفي ما نتعرّف عليه فيها من بريد وأرقام هواتف، لكن اسم شخص كُتب هناك قد يصل إلى Claude.")}</p>
        <p className="mt-2">{t("We keep who allowed it, when, and on which browser, system and country.", "نحفظ من سمح به ومتى، والمتصفح والنظام والبلد الذي سُمح به منه.")}</p>
      </NoteFold>
      <p className="text-[13px] leading-relaxed text-muted">
        {t(`It only reads, for ${STAFF_CLAUDE_DAYS} days. Every question is logged, and you can disconnect it in Diwan at any time.`, `يقرأ فقط، لمدة ${STAFF_CLAUDE_DAYS} يومًا. يُسجَّل كل سؤال، ويمكنك فصله من Diwan في أي وقت.`)}
      </p>
      <p id="allow-goes" className="mt-3 text-[13px] font-medium leading-relaxed">
        {t("Allow only if you started this yourself just now. Access goes to ", "اسمح فقط إذا بدأت الربط بنفسك الآن. يذهب إذن القراءة إلى ")}<bdi dir="ltr" className="inline-block max-w-full font-bold [overflow-wrap:anywhere]">{asked.host}</bdi>.
      </p>
      {onThisComputer(asked.host) && (
        <p id="allow-here" className="mt-3 rounded-xl bg-amber-500/15 px-4 py-2.5 text-[13px] font-medium leading-relaxed text-amber-900">
          {t("This is a program on this computer. Allow only if you just started connecting from Claude Code.", "هذا برنامج على هذا الكمبيوتر. اسمح له فقط إذا بدأت الربط للتو من Claude Code.")}
        </p>
      )}
      {problem}
      <div className={buttons}>
        <Btn key="cancel" type="button" kind="ghost" className={button} disabled={!!busy} onClick={() => void answer(false)}>{busy === "cancel" ? t("Cancelling…", "جارٍ الإلغاء…") : t("Cancel", "إلغاء")}</Btn>
        <Btn key="next" type="submit" className={button} disabled={!!busy} aria-describedby="allow-goes allow-here">{t("Allow", "السماح")}</Btn>
      </div>
    </form>
  );
}
