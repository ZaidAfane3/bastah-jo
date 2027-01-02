"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import type { Lang } from "./content";
import { dkBtn } from "./dash/Button";
import { DkIcon } from "./dash/Icon";
import { Switch } from "./dash/Switch";
import { demoActive, demoOffText } from "./demoSandbox";
import { isObj } from "./isObj";
import { useLeaveGuard } from "./leaveGuard";
import { merchantCall, onServer, type Said } from "./merchantApi";
import { pixelIdOf, typedPixelId } from "./metaPixel";
import { PlanLock } from "./PlanLock";
import { isPlanId, type PlanId } from "./plans";
import { SetupShape } from "./DashSkeleton";
import { Skeleton } from "./Skeleton";
import { StatefulButton } from "./StatefulButton";
import { bounceIfSuspended } from "./suspended";
import { useSaid, useSending } from "./useSending";
import { whyRefused } from "./whyRefused";

/* Connect Apps > «بكسل ميتا» / "Meta Pixel" (/apps/meta-pixel, in the app's own page: Apps.tsx; metaPixel.ts):
   the merchant's Pixel ID with where to find it, his own on/off switch, what his store then sends, and what it never does. A plan without it sees the lock; an ID
   saved before stays and can still be removed. Diwan can stop it for every store (platform setting meta_pixel): the page
   says so. The tour shows a made-up ID, and nothing is saved there. */

/* a word of Meta's own pages, by its English name in both languages */
const Name = ({ children }: { children: string }) => <bdi dir="ltr" lang="en">{children}</bdi>;
const EVENTS_MANAGER = "https://business.facebook.com/events_manager2";
function ManagerLink({ lang, children }: { lang: Lang; children: string }) {
  return (
    <a href={EVENTS_MANAGER} target="_blank" rel="noopener" className="font-semibold text-primary underline underline-offset-2">
      {children}
      <span className="sr-only"> {lang === "ar" ? "(تفتح في تبويب جديد)" : "(opens in a new tab)"}</span>
    </a>
  );
}

const policies = (words: string) => (
  <Link href="/pages" className="font-semibold text-primary underline underline-offset-2">
    {words}
  </Link>
);

const copy = {
  en: {
    id: "Your Pixel ID",
    hint: "Numbers only, for example 123456789012345.",
    save: "Save",
    remove: "Remove",
    removing: "Removing…",
    on: "Working in your store.",
    inStore: "Meta Pixel in my store",
    switchedOff: "Off. Your store sends Meta nothing, and your ID stays saved.",
    paused: "Bastah has paused Meta Pixel in all stores for now. Your ID stays saved.",
    kept: "Your ID is saved, but it doesn't work until your plan has Meta Pixel.",
    bad: "This isn't a Pixel ID. Enter its number only: 10 to 20 digits.",
    notPlan: "Your plan doesn't have Meta Pixel now.",
    notSaved: "Couldn't save it. Try again.",
    signIn: "Sign in to save your Pixel ID.",
    where: "Where to find it",
    steps: [
      <>Open <ManagerLink lang="en">Meta Events Manager</ManagerLink> with the Facebook account of your ads.</>,
      <>Open “<Name>Data sources</Name>” and choose your Pixel. Meta may call it a dataset.</>,
      <>Copy the number under its name: that is the Pixel ID, also called the Dataset ID.</>,
      <>Paste it here and press “Save”.</>,
    ],
    sends: "What Meta gets from your store",
    does: ["The pages and products a visitor opens", "Products added to the cart, a checkout started, and an order placed, with the amounts in dinars", "The visitor's browser details and IP address, as any website gets", "In Europe and the UK, nothing until the visitor allows it: they are asked first, in a small cookie notice. Any visitor can turn it off from “Cookie choices” at the bottom of your store"],
    never: "Your store never sends Meta a customer's name, phone, email, address or notes.",
    policy: <>Meta Pixel is for advertising, so your store's privacy policy must say that you use it. Open {policies("Info pages > Policies")}: if your privacy policy is empty, turn on “Use automated policy”, which already says it. If you wrote your own, add it there.</>,
    count: "Some visitors block it or turn it off, so Meta's numbers are lower than your orders here. Your reports in Bastah count them all.",
    lock: "See which of your Facebook and Instagram ads bring visitors and orders.",
    loading: "Loading…",
    failed: "Couldn't load this page. Check your connection and try again.",
    retry: "Try again",
  },
  ar: {
    id: "رقم البكسل",
    hint: "أرقام فقط، مثل 123456789012345.",
    save: "حفظ",
    remove: "إزالة",
    removing: "جارٍ الإزالة…",
    on: "يعمل في متجرك.",
    inStore: "بكسل ميتا في متجري",
    switchedOff: "متوقف. لا يرسل متجرك أي شيء إلى ميتا، ويبقى رقمك محفوظًا.",
    paused: "أوقفت بسطة بكسل ميتا مؤقتًا في كل المتاجر. يبقى رقمك محفوظًا.",
    kept: "رقمك محفوظ، لكنه لا يعمل حتى تشمل باقتك بكسل ميتا.",
    bad: "هذا ليس رقم بكسل. اكتب الرقم وحده: من 10 إلى 20 خانة.",
    notPlan: "باقتك لا تشمل بكسل ميتا الآن.",
    notSaved: "تعذّر الحفظ. حاول مجددًا.",
    signIn: "سجّل الدخول لحفظ رقم البكسل.",
    where: "أين تجده",
    steps: [
      <>افتح <ManagerLink lang="ar">مدير الأحداث في ميتا</ManagerLink> بحساب فيسبوك الذي تدير منه إعلاناتك.</>,
      <>افتح «<Name>Data sources</Name>» واختر البكسل. قد تسمّيه ميتا «<Name>Dataset</Name>».</>,
      <>انسخ الرقم الظاهر تحت اسمه: هذا هو رقم البكسل، ويُسمّى أيضًا «<Name>Dataset ID</Name>».</>,
      <>الصقه هنا واضغط «حفظ».</>,
    ],
    sends: "ما الذي يصل إلى ميتا من متجرك",
    does: ["الصفحات والمنتجات التي يفتحها الزائر", "المنتجات المضافة إلى السلة، وبدء إتمام الطلب، والطلب نفسه، مع المبالغ بالدينار", "بيانات متصفح الزائر وعنوان IP، كما يصل إلى أي موقع", "في أوروبا والمملكة المتحدة لا يصلها أي شيء قبل أن يسمح الزائر بذلك: يُسأل أولًا في إشعار كوكيز صغير. ويستطيع أي زائر إيقافه من «خيارات الكوكيز» أسفل متجرك"],
    never: "لا يرسل متجرك إلى ميتا أبدًا اسم عميل أو رقم هاتفه أو بريده أو عنوانه أو ملاحظاته.",
    policy: <>بكسل ميتا أداة إعلانية، لذلك يجب أن تذكر سياسة الخصوصية في متجرك أنك تستخدمه. افتح {policies("الصفحات التعريفية > السياسات")}: إن كانت سياسة الخصوصية فارغة فشغّل «استخدم السياسة التلقائية»، فهي تذكر ذلك. وإن كتبت سياستك بنفسك فأضفه إليها.</>,
    count: "بعض الزوار يحجبونه أو يوقفونه، لذلك تكون أرقام ميتا أقل من طلباتك هنا. أما تقاريرك في بسطة فتحسبها كلها.",
    lock: "اعرف أيّ إعلاناتك على فيسبوك وإنستغرام تجلب الزوار والطلبات.",
    loading: "جارٍ التحميل…",
    failed: "تعذّر تحميل الصفحة. تحقق من اتصالك وحاول مجددًا.",
    retry: "حاول مجددًا",
  },
};

const API = "/api/meta-pixel";
const TOUR_ID = "123456789012345";
const card = "rounded-[28px] border border-fg/10 bg-card p-5 sm:p-6 animate-[fadeIn_0.5s_cubic-bezier(.22,1,.36,1)_both]";
const head = "flex items-center gap-3 text-[17px] !font-bold";

/* `on`: his own switch; `live`: Diwan has it on for the stores */
type SavedPixel = { id: string; on: boolean };
type Ready = { is: "ready"; allowed: boolean; from: PlanId | null; live: boolean } & SavedPixel;
export type PixelState = { is: "loading" } | { is: "failed"; said: Said } | Ready;
/** GET /api/meta-pixel, as the page shows it */
export function pixelState(r: Said): PixelState {
  if (r?.status !== 200 || !isObj(r.data) || r.data.result !== "ok") return { is: "failed", said: r };
  return { is: "ready", allowed: r.data.allowed === true, from: isPlanId(r.data.from) ? r.data.from : null, id: pixelIdOf(r.data.id) ?? "", on: r.data.on !== false, live: r.data.live !== false };
}

/** His saved Pixel, read when the page opens. `keep`: what a save on the page changed, so all of the page says the same. */
export function usePixelSettings(): { state: PixelState; retry: () => void; keep: (saved: SavedPixel) => void } {
  const [state, setState] = useState<PixelState>({ is: "loading" });
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    if (!onServer()) return setState({ is: "ready", allowed: true, from: null, id: demoActive() ? TOUR_ID : "", on: true, live: true });
    let alive = true;
    setState({ is: "loading" });
    void merchantCall(API, "GET").then((r) => {
      if (!alive) return;
      if (r?.status === 401) void bounceIfSuspended();
      setState(pixelState(r));
    });
    return () => {
      alive = false;
    };
  }, [attempt]);
  return {
    state,
    retry: useCallback(() => setAttempt((n) => n + 1), []),
    keep: useCallback((saved: SavedPixel) => setState((s) => (s.is === "ready" ? { ...s, ...saved } : s)), []),
  };
}

/** The form and what Meta gets, in each state */
export function MetaPixelForm({ lang, state, onRetry, onSaved }: { lang: Lang; state: PixelState; onRetry: () => void; onSaved: (saved: SavedPixel) => void }) {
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
      <div role="status" className="grid gap-[18px]">
        <span className="sr-only">{c.loading}</span>
        {["h-[104px]", "h-40"].map((h, i) => (
          <div key={h} className={card}>
            <Skeleton className={`h-5 w-48 max-w-full ${i ? "" : "max-md:hidden"}`} />
            <Skeleton className={`mt-5 w-full ${h} ${i ? "" : "max-md:hidden"}`} />
            {i === 0 && (
              <div className="md:hidden">
                <SetupShape />
              </div>
            )}
          </div>
        ))}
      </div>
    );
  return (
    <div className="grid grid-cols-[minmax(0,1fr)] gap-[18px]">
      {!state.allowed && <PlanLock lang={lang} feature="metaPixel" plan={state.from} text={c.lock} />}
      {(state.allowed || state.id) && <PixelForm lang={lang} state={state} onSaved={onSaved} />}
      <section className={`${card} [animation-delay:60ms]`}>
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
        <p className="mt-3 text-sm leading-relaxed">{c.policy}</p>
        <p className="mt-4 flex items-start gap-2.5 rounded-[14px] bg-soft px-3.5 py-3 text-[12.5px] leading-relaxed text-muted">
          <DkIcon name="info" size={20} className="mt-0.5" />
          {c.count}
        </p>
      </section>
    </div>
  );
}

function PixelForm({ lang, state, onSaved }: { lang: Lang; state: Ready; onSaved: (saved: SavedPixel) => void }) {
  const c = copy[lang];
  /* what the server has, what is in the box, and the switch as he just moved it, until the answer comes */
  const saved = state.id;
  const [draft, setDraft] = useState(state.id);
  const [moved, setMoved] = useState<boolean | null>(null);
  const on = moved ?? state.on;
  const [problem, setProblem] = useSaid(draft, lang);
  const saving = useSending();
  const removing = useSending();
  const flipping = useSending();
  const tour = demoActive();
  const off = tour || !onServer();
  const changed = draft !== saved;
  useLeaveGuard(!off && changed, saving.state === "loading");

  const put = async (form: typeof saving, id: string) => {
    const r = await form.send(() => merchantCall(API, "PUT", { id }));
    if (r === undefined) return;
    if (r?.status === 200 && r.data.result === "ok") {
      took(r);
      /* what he typed while it was on its way stays */
      return setDraft((d) => (id && d !== id ? d : id));
    }
    refused(r);
  };
  /* as the server has it now: another tab may have changed it too */
  const took = (r: NonNullable<Said>) => {
    onSaved({ id: pixelIdOf(r.data.id) ?? "", on: r.data.on !== false });
    setProblem("");
  };
  const refused = (r: Said) => {
    if (r?.status === 401) void bounceIfSuspended();
    const why = r?.data.result;
    setProblem((l) => why === "invalid" ? copy[l].bad : why === "plan" ? copy[l].notPlan : whyRefused(l, r) || copy[l].notSaved);
  };
  /* the switch moves at once, and back when it wasn't saved */
  const flip = async (next: boolean) => {
    if (off || busy) return;
    setMoved(next);
    const r = await flipping.send(() => merchantCall(API, "PUT", { on: next }));
    setMoved(null);
    if (r?.status === 200 && r.data.result === "ok") return took(r);
    /* undefined: the same press twice, nothing was sent */
    if (r !== undefined) refused(r);
  };
  const busy = [saving, removing, flipping].some((x) => x.state === "loading");
  const save = () => {
    if (off || !changed || busy) return;
    if (!pixelIdOf(draft)) return setProblem((l) => copy[l].bad);
    void put(saving, draft);
  };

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
          <label htmlFor="pixel-id">{c.id}</label>
        </h2>
        <div className="mt-4 flex flex-wrap items-start gap-3">
          <input
            id="pixel-id"
            dir="ltr"
            inputMode="numeric"
            autoComplete="off"
            spellCheck={false}
            value={draft}
            disabled={off || !state.allowed}
            onChange={(e) => setDraft(typedPixelId(e.target.value))}
            aria-invalid={!!problem}
            aria-describedby="pixel-note"
            className={`h-[46px] min-w-0 flex-1 basis-[220px] rounded-xl border bg-card px-3.5 font-mono text-[15px] outline-none transition focus:border-fg focus:ring-[3px] focus:ring-fg/10 disabled:bg-soft disabled:text-muted ${problem ? "!border-rose-600" : "border-control"}`}
          />
          {state.allowed && (
            <StatefulButton type="submit" state={saving.state} disabled={off || !changed || !draft} title={tour ? demoOffText(lang) : undefined} className={dkBtn("ink", "md", "min-h-[46px] disabled:cursor-not-allowed disabled:opacity-40")}>
              {c.save}
            </StatefulButton>
          )}
          {saved && (
            <button type="button" disabled={off} aria-disabled={removing.busy || undefined} onClick={() => !busy && void put(removing, "")} className={dkBtn("bad", "md", "min-h-[46px] disabled:cursor-not-allowed disabled:opacity-40")}>
              {removing.state === "loading" ? c.removing : c.remove}
            </button>
          )}
        </div>
        <div id="pixel-note" role="status" className="mt-2 text-[13px] leading-relaxed">
          {problem ? (
            <p className="font-semibold text-rose-600">{problem}</p>
          ) : saved && !changed ? (
            <p className={`font-semibold ${state.allowed && state.live && on ? "text-dk-good" : "text-muted"}`}>{!state.allowed ? c.kept : !state.live ? c.paused : on ? c.on : c.switchedOff}</p>
          ) : (
            <p className="text-muted">{c.hint}</p>
          )}
          {!saved && !state.live && <p className="mt-1 font-semibold text-muted">{c.paused}</p>}
          {tour ? <p className="mt-1 text-muted">{demoOffText(lang)}</p> : off && <p className="mt-1 text-muted">{c.signIn}</p>}
        </div>
      </form>
      {saved && state.allowed && (
        <div className="mt-4 flex items-center justify-between gap-4 border-t border-fg/10 pt-4">
          <span id="pixel-switch" className="text-sm font-semibold">{c.inStore}</span>
          <Switch checked={on} disabled={off} onCheckedChange={(v) => void flip(v)} aria-labelledby="pixel-switch" aria-describedby="pixel-note" />
        </div>
      )}
      {state.allowed && (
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
