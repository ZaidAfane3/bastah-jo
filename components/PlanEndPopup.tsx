"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useLayoutEffect, useRef, useState } from "react";
import { PLAN_ASK, TWO_STEP_ASK } from "./accounts";
import { ClosedSign } from "./ClosedSign";
import { dkBtn } from "./dash/Button";
import { DashModal } from "./DashModal";
import { demoActive, signedInAs } from "./demoSandbox";
import { isStaffPage } from "./diwan/nav";
import { heardAboutPending, onHeardAboutChange } from "./HeardAbout";
import { dateText, storeToday } from "./jordanTime";
import { LastDay } from "./LastDay";
import { Jod } from "./Jod";
import { onServer } from "./merchantApi";
import { onPages, onPopupSlot, popupSlot, popupSlotChanged, watchStarted } from "./popupSlot";
import { pageLocal, pageTab } from "./pageStorage";
import { renewText } from "./PlanCard";
import { planLately } from "./planClient";
import type { MerchantPlan } from "./plans";
import { usePrefs } from "./Prefs";
import { guideOn } from "./welcomeGuideState";
import "./paymentAccepted.css";

/* His plan is about to end (owner, 29 Dec 2026): in its last days (Diwan's warnDays, 3) and on the last one, a pop-up says
   how many are left, that his store closes when they end, and leads to paying; once it ended, that his store is closed. He
   gets it each time he signs in (accounts.ts marks the tab with PLAN_ASK), and once a day (in Jordan) while he stays signed
   in: this browser remembers the day.

   The first time he is told that it ended, the calendar with its last day says that he didn't pay, what to pay and since when
   (2 Jan 2027); from then on, the sign on his store's door. Never the first one when staff refused his last transfer: he did
   send something. This browser remembers the ends it told of, also after he logs out, so a later end is told in full again.

   Not while a transfer he sent is being checked (looked at again on the next page, so it is said if that is refused), never
   on the free start, in the tour, on staff pages, in the designer or on the payment page itself.

   It follows the pop-ups' own order (popupSlot.ts popupSlot): after «كيف سمعت عن بسطة؟» and the 2-step ask, one at a
   time, and never on top of something he started; then it waits for the next page. */

const NOT_ON = ["/design", "/demo", "/settings/plan"];
const TOLD = "bastah-plan-told:";
/* no account in its name: it stays after a log out (forgetAccount.ts), or he would be told in full at each sign-in */
const ENDED = "bastah-plan-ends-told";
const close = { en: "Close", ar: "إغلاق" };
/* the first time only; after it, what the site says everywhere (PlanCard.tsx renewText) */
const first = {
  en: { title: "Your plan ended and you didn't pay, so we closed your store", amount: "Amount due", ended: "Ended on", pay: "Pay now" },
  ar: { title: "انتهت باقتك ولم\u00a0تدفع، فأغلقنا متجرك", amount: "المبلغ المطلوب", ended: "انتهت في", pay: "ادفع الآن" },
};

const read = (from: Pick<Storage, "getItem">, k: string) => {
  try {
    return from.getItem(k);
  } catch {
    return null;
  }
};
const signedInNow = () => read(pageTab, PLAN_ASK) !== null;
const told = () => TOLD + (signedInAs() ?? "");
/* nothing more to say until he signs in again, or tomorrow */
const settle = () => {
  try {
    pageTab.removeItem(PLAN_ASK);
    pageLocal.setItem(told(), storeToday());
  } catch {
    /* storage blocked: said again on another page */
  }
};

/* an account's plan end as a short code: a number, with no email or day in it */
function codeOf(text: string): string {
  let h = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 0x01000193);
  return (h >>> 0).toString(36);
}

/** Whether this is the first time he is told that his plan ended; from then on it is not */
export function firstEnd(p: MerchantPlan): boolean {
  if (p.renewal?.state !== "closed" || !p.paidUntil) return false;
  const code = codeOf(`${signedInAs() ?? ""} ${p.paidUntil}`);
  const before = (read(pageLocal, ENDED) ?? "").split(" ").filter(Boolean);
  const fresh = !before.includes(code);
  try {
    /* the last few: more than one merchant may sign in on this computer */
    if (fresh) pageLocal.setItem(ENDED, [...before, code].slice(-10).join(" "));
  } catch {
    /* storage blocked: told in full again */
  }
  return fresh && !p.refused;
}

/** A page opened: calls `show` with his plan when it is time to say that it ends or ended, holding the tab's pop-up place
    from then on (the caller frees it). Returns the way to stop. */
export function waitToTell(path: string, show: (p: MerchantPlan) => void): () => void {
  if (!onServer() || demoActive() || isStaffPage(path, window.location.search) || onPages(path, NOT_ON)) return () => {};
  if (!signedInNow() && read(pageLocal, told()) === storeToday()) return () => {};
  let over = false;
  let plan: MerchantPlan | null = null;
  const watch = watchStarted();
  const look = () => {
    if (over || !plan || popupSlot.open || popupSlot.doc || heardAboutPending() || read(pageTab, TWO_STEP_ASK) !== null || guideOn()) return;
    stop();
    if (watch.busy()) return;
    popupSlot.open = true;
    settle();
    show(plan);
  };
  const stops = [onHeardAboutChange(look), onPopupSlot(look), watch.stop];
  const stop = () => {
    over = true;
    stops.forEach((f) => f());
  };
  void planLately().then((p) => {
    if (over || !p) return;
    if (p.renewal && !p.checking) {
      plan = p;
      return look();
    }
    stop();
    if (!p.renewal) settle();
  });
  return stop;
}

export function PlanEndPopup() {
  const { lang } = usePrefs();
  const path = usePathname() ?? "";
  const [plan, setPlan] = useState<MerchantPlan | null>(null);
  const [isFirst, setFirst] = useState(false);
  const holds = useRef(false);
  const free = () => {
    if (!holds.current) return;
    holds.current = popupSlot.open = false;
  };
  useLayoutEffect(() => {
    const stop = waitToTell(path, (p) => {
      holds.current = true;
      setFirst(firstEnd(p));
      setPlan(p);
    });
    return () => {
      stop();
      free();
      setPlan(null);
    };
  }, [path]);
  if (!plan) return null;
  const done = () => {
    setPlan(null);
    free();
    popupSlotChanged();
  };
  return <PlanEndBox lang={lang} plan={plan} first={isFirst} onClose={done} />;
}

export function PlanEndBox({ lang, plan, first: isFirst = false, onClose }: { lang: "en" | "ar"; plan: MerchantPlan; first?: boolean; onClose: () => void }) {
  const said = renewText(plan, lang);
  if (!said) return null;
  const w = first[lang];
  const ended = isFirst && plan.renewal?.state === "closed" ? plan.paidUntil : null;
  const title = ended ? w.title : said.title;
  const button = (
    <Link href={said.href} onClick={onClose} data-autofocus={plan.renewal?.state === "ending" ? true : undefined} className={dkBtn("ink")}>
      {ended ? w.pay : said.button}
    </Link>
  );
  /* his store is closed: the last day on the calendar the first time, then the sign on its door. In the last days it is still open, so no sign */
  if (plan.renewal?.state !== "ending")
    return (
      <div data-bastah-popup data-plan-end>
        <DashModal bare className={`paid paid--check paid--closed ${ended ? "paid--first" : ""}`} title={title} onClose={onClose} labelId="plan-end-title" closeLabel={close[lang]}>
          {ended ? <LastDay lang={lang} day={ended} /> : <ClosedSign lang={lang} />}
          <div className="paid__body">
            <h2 id="plan-end-title" tabIndex={-1} data-autofocus>{title}</h2>
            <p className="paid__say">{said.text}</p>
            {ended && (
              <dl className="paid__big">
                <div>
                  <dt>{w.amount}</dt>
                  <dd><Jod n={plan.price} lang={lang} curAs="span" numAs="span" numClass="tabular-nums" /></dd>
                </div>
                <div>
                  <dt>{w.ended}</dt>
                  <dd>{dateText(ended, lang, "day")}</dd>
                </div>
              </dl>
            )}
            <div className="paid__acts">{button}</div>
          </div>
        </DashModal>
      </div>
    );
  return (
    <div data-bastah-popup data-plan-end>
      <DashModal
        title={said.title}
        onClose={onClose}
        labelId="plan-end-title"
        closeLabel={close[lang]}
        footer={button}
      >
        <p className="text-sm leading-relaxed text-muted">{said.text}</p>
      </DashModal>
    </div>
  );
}
