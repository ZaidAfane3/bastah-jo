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
import { storeToday } from "./jordanTime";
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

   Not while a transfer he sent is being checked (looked at again on the next page, so it is said if that is refused), never
   on the free start, in the tour, on staff pages, in the designer or on the payment page itself.

   It follows the pop-ups' own order (popupSlot.ts popupSlot): after «كيف سمعت عن بسطة؟» and the 2-step ask, one at a
   time, and never on top of something he started; then it waits for the next page. */

const NOT_ON = ["/design", "/demo", "/settings/plan"];
const TOLD = "bastah-plan-told:";
const close = { en: "Close", ar: "إغلاق" };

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
  const holds = useRef(false);
  const free = () => {
    if (!holds.current) return;
    holds.current = popupSlot.open = false;
  };
  useLayoutEffect(() => {
    const stop = waitToTell(path, (p) => {
      holds.current = true;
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
  return <PlanEndBox lang={lang} plan={plan} onClose={done} />;
}

export function PlanEndBox({ lang, plan, onClose }: { lang: "en" | "ar"; plan: MerchantPlan; onClose: () => void }) {
  const said = renewText(plan, lang);
  if (!said) return null;
  const button = (
    <Link href={said.href} onClick={onClose} data-autofocus={plan.renewal?.state === "ending" ? true : undefined} className={dkBtn("ink")}>
      {said.button}
    </Link>
  );
  /* his store is closed: the sign on its door. In the last days it is still open, so no sign */
  if (plan.renewal?.state !== "ending")
    return (
      <div data-bastah-popup data-plan-end>
        <DashModal bare className="paid paid--check paid--closed" title={said.title} onClose={onClose} labelId="plan-end-title" closeLabel={close[lang]}>
          <ClosedSign lang={lang} />
          <div className="paid__body">
            <h2 id="plan-end-title" tabIndex={-1} data-autofocus>{said.title}</h2>
            <p className="paid__say">{said.text}</p>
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
