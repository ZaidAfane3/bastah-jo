"use client";

import { useCallback, useEffect, useState } from "react";
import type { Lang } from "./content";
import { dkBtn } from "./dash/Button";
import { DkIcon } from "./dash/Icon";
import { Switch } from "./dash/Switch";
import { demoActive, demoOffText } from "./demoSandbox";
import { gaIdOf, gaIdProblem, typedGaId, type GaSaved } from "./googleAnalytics";
import { isObj } from "./isObj";
import { useLeaveGuard } from "./leaveGuard";
import { merchantCall, onServer, type Said } from "./merchantApi";
import { PlanLock } from "./PlanLock";
import { isPlanId, type PlanId } from "./plans";
import { SetupShape } from "./DashSkeleton";
import { Skeleton } from "./Skeleton";
import { StatefulButton } from "./StatefulButton";
import { bounceIfSuspended } from "./suspended";
import { useSaid, useSending } from "./useSending";
import { whyRefused } from "./whyRefused";

/* Google Analytics on its page of «ربط التطبيقات» / "Connect Apps" (owner, 29 Dec 2026; googleAnalytics.ts): the
   merchant's Measurement ID, on or off, where to find it, and what Google gets from his store. A plan without it sees the
   lock; an ID saved before stays, and can still be turned off or removed. The tour shows a made-up ID, and nothing is
   saved there. */

/* a word of Google's own pages, by its English name in both languages */
const Name = ({ children }: { children: string }) => <bdi dir="ltr" lang="en">{children}</bdi>;
function GoogleLink({ lang }: { lang: Lang }) {
  return (
    <a href="https://analytics.google.com/" target="_blank" rel="noopener" className="font-semibold text-primary underline underline-offset-2">
      Google Analytics<span className="sr-only"> {lang === "ar" ? "(يفتح في تبويب جديد)" : "(opens in a new tab)"}</span>
    </a>
  );
}

const copy = {
  en: {
    id: "Your Measurement ID",
    hint: "It starts with G-, for example G-AB12CD34EF.",
    save: "Save",
    remove: "Remove",
    removing: "Removing…",
    work: "Google Analytics in your store",
    on: "Working in your store.",
    off: "Off. Nothing goes to Google Analytics.",
    kept: "Your ID is saved, but it doesn't work until your plan has Google Analytics.",
    paused: "Google Analytics is paused in all Bastah stores for now. Your ID stays saved.",
    code: "This looks like code. Paste only the ID that starts with G-.",
    other: "This is another Google number. The one you need starts with G-.",
    bad: "This isn't a Measurement ID. It starts with G-, followed by letters and numbers.",
    notPlan: "Your plan doesn't have Google Analytics now.",
    notSaved: "Couldn't save it. Try again.",
    signIn: "Sign in to save your ID.",
    where: "Where to find it",
    steps: [
      <>Open <GoogleLink lang="en" /> and sign in. If you have no account there, it's free to make one.</>,
      <>Press “<Name>Admin</Name>”, then “<Name>Data streams</Name>”, and choose your website. If there is none, add one of the type “<Name>Web</Name>” with your store&apos;s link.</>,
      <>Copy the “<Name>Measurement ID</Name>”. It starts with G-.</>,
      <>Paste it here and press “Save”.</>,
    ],
    sends: "What Google Analytics gets from your store",
    does: [
      "The pages and products a visitor opens, how long they stay, and where they came from",
      "Products added to the cart, a checkout started, and each order once: its number, products and amounts in dinars",
      "The visitor's browser details and IP address, as any website gets",
      "Visitors in Europe and the UK are asked first, in a small cookie notice. Any visitor can turn it off at the bottom of your store",
    ],
    never: "Your store never sends Google a customer's name, phone, email, address or notes.",
    count: "Some visitors block or refuse it, so Google sees fewer visits and orders than you really had. It counts an order when it is placed, without delivery, even if it is cancelled later. Your reports in Bastah count a sale once it is delivered or paid, so the two will differ.",
    privacy: "If you wrote your own privacy policy page, say in it that your store uses Google Analytics and its cookies.",
    lock: "See where your store's visitors come from and what they open.",
    loading: "Loading…",
    failed: "Couldn't load your settings. Check your connection and try again.",
    retry: "Try again",
  },
  ar: {
    id: "معرّف القياس",
    hint: "يبدأ بـ ‎G-‎، مثل ‎G-AB12CD34EF‎.",
    save: "حفظ",
    remove: "إزالة",
    removing: "جارٍ الإزالة…",
    work: "Google Analytics في متجرك",
    on: "يعمل في متجرك.",
    off: "متوقف. لا يصل إلى Google Analytics أي شيء.",
    kept: "معرّفك محفوظ، لكنه لا يعمل حتى تشمل باقتك Google Analytics.",
    paused: "‏Google Analytics متوقف مؤقتًا في كل متاجر بسطة. ويبقى معرّفك محفوظًا.",
    code: "يبدو أن هذا كود. الصق المعرّف وحده، وهو يبدأ بـ ‎G-‎.",
    other: "هذا رقم آخر من Google. المعرّف المطلوب يبدأ بـ ‎G-‎.",
    bad: "هذا ليس معرّف قياس. يبدأ المعرّف بـ ‎G-‎ وبعده حروف إنجليزية وأرقام.",
    notPlan: "باقتك لا تشمل Google Analytics الآن.",
    notSaved: "تعذّر الحفظ. حاول مجددًا.",
    signIn: "سجّل الدخول لحفظ معرّفك.",
    where: "أين تجده",
    steps: [
      <>افتح <GoogleLink lang="ar" /> وسجّل الدخول. إن لم يكن لديك حساب فيه، فإنشاؤه مجاني.</>,
      <>اضغط «<Name>Admin</Name>» ثم «<Name>Data streams</Name>» واختر موقعك. إن لم تجد شيئًا، فأضف واحدًا من نوع «<Name>Web</Name>» برابط متجرك.</>,
      <>انسخ «<Name>Measurement ID</Name>». وهو يبدأ بـ <Name>G-</Name>.</>,
      <>الصقه هنا واضغط «حفظ».</>,
    ],
    sends: "ما الذي يصل إلى Google Analytics من متجرك",
    does: [
      "الصفحات والمنتجات التي يفتحها الزائر، ومدة بقائه، ومن أين جاء",
      "المنتجات المضافة إلى السلة، وبدء إتمام الطلب، وكل طلب مرة واحدة: رقمه ومنتجاته ومبالغه بالدينار",
      "بيانات متصفح الزائر وعنوان IP، كما يصل إلى أي موقع",
      "يُسأل الزوار في أوروبا والمملكة المتحدة أولًا، في إشعار كوكيز صغير. ويستطيع أي زائر إيقافه من أسفل متجرك",
    ],
    never: "لا يرسل متجرك إلى Google أبدًا اسم عميل أو رقم هاتفه أو بريده أو عنوانه أو ملاحظاته.",
    count: "بعض الزوار يحجبونه أو يرفضونه، لذلك ترى Google زيارات وطلبات أقل مما لديك فعلًا. وهي تحسب الطلب عند إرساله، دون التوصيل، حتى لو أُلغي لاحقًا. أما تقاريرك في بسطة فتحسب البيع بعد التوصيل أو الدفع، لذلك يختلف الرقمان.",
    privacy: "إن كتبت صفحة سياسة الخصوصية بنفسك، فاذكر فيها أن متجرك يستخدم Google Analytics وملفات تعريف الارتباط الخاصة به.",
    lock: "اعرف من أين يأتي زوار متجرك وماذا يفتحون.",
    loading: "جارٍ التحميل…",
    failed: "تعذّر تحميل إعداداتك. تحقق من اتصالك وحاول مجددًا.",
    retry: "حاول مجددًا",
  },
};

const API = "/api/google-analytics";
const TOUR: GaSaved = { id: "G-AB12CD34EF", on: true };

export type AnalyticsReady = { is: "ready"; allowed: boolean; from: PlanId | null; /* Diwan's switch */ offered: boolean } & GaSaved;
export type AnalyticsState = { is: "loading" } | { is: "failed"; said: Said } | AnalyticsReady;
/** GET /api/google-analytics, as the pages show it */
export function analyticsState(r: Said): AnalyticsState {
  if (r?.status !== 200 || !isObj(r.data) || r.data.result !== "ok") return { is: "failed", said: r };
  const id = gaIdOf(r.data.id) ?? "";
  return { is: "ready", allowed: r.data.allowed === true, from: isPlanId(r.data.from) ? r.data.from : null, offered: r.data.offered !== false, id, on: !!id && r.data.on === true };
}
/** Whether it works in his store now */
export const analyticsWorks = (s: AnalyticsState): boolean => s.is === "ready" && s.on && s.allowed && s.offered;

/** What is saved, for the Connect Apps cards and the form */
export function useGoogleAnalytics() {
  const [state, setState] = useState<AnalyticsState>({ is: "loading" });
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    if (!onServer()) return setState({ is: "ready", allowed: true, from: null, offered: true, ...(demoActive() ? TOUR : { id: "", on: false }) });
    let alive = true;
    setState({ is: "loading" });
    void merchantCall(API, "GET").then((r) => {
      if (!alive) return;
      if (r?.status === 401) void bounceIfSuspended();
      setState(analyticsState(r));
    });
    return () => {
      alive = false;
    };
  }, [attempt]);
  const retry = useCallback(() => setAttempt((n) => n + 1), []);
  const onSaved = useCallback((saved: GaSaved) => setState((s) => (s.is === "ready" ? { ...s, ...saved } : s)), []);
  return { state, retry, onSaved };
}

const card = "rounded-[28px] border border-fg/10 bg-card p-5 sm:p-6 animate-[fadeIn_0.5s_cubic-bezier(.22,1,.36,1)_both]";
const head = "flex items-center gap-3 text-[17px] !font-bold";

export function GoogleAnalyticsForm({ lang, state, onRetry, onSaved }: { lang: Lang; state: AnalyticsState; onRetry: () => void; onSaved: (saved: GaSaved) => void }) {
  const c = copy[lang];
  if (state.is === "failed")
    return (
      <section role="alert" className={`${card} flex flex-wrap items-center justify-between gap-3 text-sm`}>
        <span className="min-w-0 text-muted">{whyRefused(lang, state.said) || c.failed}</span>
        <button type="button" onClick={onRetry} className="min-h-11 rounded-xl px-4 py-2 font-semibold text-primary ring-1 ring-primary/30 hover:bg-primary/5">
          {c.retry}
        </button>
      </section>
    );
  if (state.is === "loading")
    return (
      <div role="status" className={card}>
        <span className="sr-only">{c.loading}</span>
        <Skeleton className="h-5 w-48 max-w-full max-md:hidden" />
        <Skeleton className="mt-5 h-[104px] w-full max-md:hidden" />
        <div className="md:hidden">
          <SetupShape />
        </div>
      </div>
    );
  return (
    <div className="grid grid-cols-[minmax(0,1fr)] gap-[18px]">
      {!state.allowed && <PlanLock lang={lang} feature="googleAnalytics" plan={state.from} text={c.lock} />}
      {!state.offered && (
        <p role="note" className={`${card} flex items-start gap-2.5 text-sm font-semibold leading-relaxed`}>
          <DkIcon name="info" size={20} className="mt-0.5" />
          {c.paused}
        </p>
      )}
      {((state.allowed && state.offered) || state.id) && <IdForm lang={lang} state={state} onSaved={onSaved} />}
      <section className={card}>
        <h2 className={`${head} mb-4`}>
          <DkIcon name="eye" size={22} />
          {c.sends}
        </h2>
        <ul className="grid gap-2.5 text-sm leading-relaxed">
          {c.does.map((x) => (
            <li key={x} className="flex items-start gap-2.5">
              <span aria-hidden className="mt-[9px] h-1.5 w-1.5 flex-none rounded-full bg-primary" />
              {x}
            </li>
          ))}
        </ul>
        <p className="mt-4 text-sm font-semibold leading-relaxed">{c.never}</p>
        <div className="mt-4 flex items-start gap-2.5 rounded-[14px] bg-soft px-3.5 py-3 text-[12.5px] leading-relaxed text-muted">
          <DkIcon name="info" size={20} className="mt-0.5" />
          <div className="grid gap-1.5">
            <p>{c.count}</p>
            <p>{c.privacy}</p>
          </div>
        </div>
      </section>
    </div>
  );
}

function IdForm({ lang, state, onSaved }: { lang: Lang; state: AnalyticsReady; onSaved: (saved: GaSaved) => void }) {
  const c = copy[lang];
  /* what he types stays as he typed it (capitals by its look alone), or the caret would jump to the end; `draft` is the ID it stands for */
  const [typed, setDraft] = useState(state.id);
  const draft = typedGaId(typed);
  const [problem, setProblem] = useSaid([draft, state.on], lang);
  const saving = useSending();
  const removing = useSending();
  const flipping = useSending();
  const tour = demoActive();
  const off = tour || !onServer();
  /* he may turn it on, or change it: his plan and Diwan's switch allow it */
  const may = state.allowed && state.offered;
  const changed = draft !== state.id;
  const busy = [saving, removing, flipping].some((f) => f.state === "loading");
  useLeaveGuard(!off && changed, saving.state === "loading");

  const put = async (form: typeof saving, next: GaSaved) => {
    const r = await form.send(() => merchantCall(API, "PUT", next));
    if (r === undefined) return;
    if (r?.status === 200 && r.data.result === "ok") {
      setProblem("");
      /* what he typed while it was on its way stays */
      if (form !== flipping) setDraft((d) => (next.id && typedGaId(d) !== next.id ? d : next.id));
      return onSaved(next);
    }
    if (r?.status === 401) void bounceIfSuspended();
    const why = r?.data.result;
    setProblem((l) => why === "invalid" ? copy[l].bad : why === "plan" ? copy[l].notPlan : why === "off" ? copy[l].paused : whyRefused(l, r) || copy[l].notSaved);
  };
  const save = () => {
    if (off || !changed || busy) return;
    const wrong = gaIdProblem(draft);
    if (wrong) return setProblem((l) => copy[l][wrong]);
    /* a new ID works at once; one he changes stays on or off as it was */
    void put(saving, { id: draft, on: state.id ? state.on : true });
  };
  const status = !state.allowed ? c.kept : !state.offered ? "" : state.on ? c.on : c.off;

  return (
    <section className={card}>
      <form
        noValidate
        data-demo-quiet={tour ? "" : undefined}
        onSubmit={(e) => {
          e.preventDefault();
          save();
        }}
      >
        <h2 className={head}>
          <DkIcon name="code" size={22} />
          <label htmlFor="ga-id">{c.id}</label>
        </h2>
        <div className="mt-4 flex flex-wrap items-start gap-3">
          <input
            id="ga-id"
            dir="ltr"
            autoComplete="off"
            autoCapitalize="characters"
            spellCheck={false}
            value={typed}
            disabled={off || !may}
            onChange={(e) => setDraft(e.target.value)}
            onBlur={() => setDraft(draft)}
            aria-invalid={!!problem}
            aria-describedby="ga-note"
            className={`h-[46px] min-w-0 flex-1 basis-[220px] rounded-xl border bg-card px-3.5 font-mono text-[15px] uppercase outline-none transition focus:border-fg focus:ring-[3px] focus:ring-fg/10 disabled:bg-soft disabled:text-muted ${problem ? "!border-rose-600" : "border-control"}`}
          />
          {may && (
            <StatefulButton type="submit" state={saving.state} disabled={off || !changed || !draft} title={tour ? demoOffText(lang) : undefined} className={dkBtn("ink", "md", "min-h-[46px] disabled:cursor-not-allowed disabled:opacity-40")}>
              {c.save}
            </StatefulButton>
          )}
          {state.id && (
            <button type="button" disabled={off} aria-disabled={busy || undefined} onClick={() => !busy && void put(removing, { id: "", on: false })} className={dkBtn("bad", "md", "min-h-[46px] disabled:cursor-not-allowed disabled:opacity-40")}>
              {removing.state === "loading" ? c.removing : c.remove}
            </button>
          )}
        </div>
        <div id="ga-note" role="status" className="mt-2 text-[13px] leading-relaxed">
          {problem ? <p className="font-semibold text-rose-600">{problem}</p> : (!state.id || changed) && <p className="text-muted">{c.hint}</p>}
          {tour ? <p className="mt-1 text-muted">{demoOffText(lang)}</p> : off && <p className="mt-1 text-muted">{c.signIn}</p>}
        </div>
      </form>
      {state.id && (
        <div className="mt-4 flex items-center justify-between gap-4 rounded-[14px] bg-soft px-4 py-3">
          <div className="min-w-0">
            <p id="ga-on" className="text-sm font-bold">{c.work}</p>
            {status && <p className="mt-0.5 text-[13px] leading-relaxed text-muted">{status}</p>}
          </div>
          {/* turning it off is never refused; turning it on needs his plan and Diwan's switch */}
          <Switch checked={state.on} disabled={off || (!may && !state.on)} onCheckedChange={(on) => !busy && void put(flipping, { id: state.id, on })} aria-labelledby="ga-on" />
        </div>
      )}
      {may && (
        <>
          <h3 className="mt-6 text-[15px] font-bold">{c.where}</h3>
          <ol className="mt-3 grid gap-3">
            {c.steps.map((step, i) => (
              <li key={i} className="flex items-start gap-3 text-sm leading-relaxed">
                <span aria-hidden className="grid h-6 w-6 flex-none place-items-center rounded-full bg-dk-tint text-[12px] font-bold text-dk-brand-ink">{i + 1}</span>
                <span className="min-w-0">{step}</span>
              </li>
            ))}
          </ol>
        </>
      )}
    </section>
  );
}
