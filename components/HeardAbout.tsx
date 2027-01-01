"use client";

import { usePathname } from "next/navigation";
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { flushSync } from "react-dom";
import { BastahLogo } from "./BastahLogo";
import { useMsg } from "./message";
import { brandName } from "./content";
import type { HeardChoice } from "./diwan/platformSettings";
import { LIMITS } from "./diwan/platformSettings";
import { isStaffPage } from "./diwan/nav";
import { signedInAs } from "./demoSandbox";
import { merchantCall, onServer } from "./merchantApi";
import { onPages, popupSlot, popupSlotChanged, watchStarted } from "./popupSlot";
import { pageLocal, pageTab, type PageStorage } from "./pageStorage";
import { PopStyle, usePopupKeys } from "./popupOver";
import { usePrefs } from "./Prefs";
import { StatefulButton } from "./StatefulButton";
import { useSending } from "./useSending";
import { guideOn } from "./welcomeGuideState";
import { whyRefused } from "./whyRefused";
import { DkIcon } from "./dash/Icon";
import { Arrow } from "./siteIcon";
import "./heardAbout.css";

/* «كيف سمعت عن بسطة؟» / "How did you hear about Bastah?" (owner, 15 Dec 2026): a small pop-up a new merchant gets once,
   the first time he is signed in, with a few picture cards (one tap answers; «أخرى» / "Other" opens a line for his own
   words first) and «تخطي» / "Skip" (heardAbout.css; the cards: owner, 31 Dec 2026). Answered or skipped, it
   is never asked again: the server keeps it on the account (app/api/account/heard-about, accounts.heard_about). The
   choices are in the code (platformSettings.ts HEARD_CHOICES; «أخرى» / "Other" is always there); accounts made before it are never asked.

   The order after signing in: this one first, then the 2-step sign-in ask (TwoStepPrompt.tsx waits while
   heardAboutPending() says so, and tries again on onHeardAboutChange), then the store setup steps. Bastah's pop-ups and
   the rejected-document one wait too: this one takes the tab's pop-up place (popupSlot.ts popupSlot) as the page
   opens, while it asks the server.

   When it shows: as a page opens (the dashboard's bar draws it on every merchant page, /onboarding included), only if
   nothing was started there meanwhile and the page is calm (popupSlot.ts watchStarted / pageIsCalm, the rule every
   pop-up follows) and the server answered within LATE; otherwise on the next page that opens (the answer is kept for
   this tab, so then it shows at once). Never in the designer, the platform tour, staff (Diwan) pages or a store's public
   pages. Signed in on Bastah's server only. Esc is "Skip". */

const words = {
  en: {
    title: (brand: string) => `How did you hear about ${brand}?`,
    sub: "Pick one. It helps us reach more store owners like you.",
    other: "Other",
    otherLabel: "Where did you hear about us? (optional)",
    otherHint: "e.g. a YouTube video",
    send: "Send",
    skip: "Skip",
    failed: "Your answer wasn't saved. Try again.",
    chat: ["Where did you make your store?", "On Bastah. Try it!"],
  },
  ar: {
    title: (brand: string) => `كيف سمعت عن ${brand}؟`,
    sub: "اختر إجابة واحدة، فهذا يساعدنا على الوصول إلى أصحاب متاجر مثلك.",
    other: "أخرى",
    otherLabel: "أين سمعت عنّا؟ (اختياري)",
    otherHint: "مثال: فيديو على يوتيوب",
    send: "إرسال",
    skip: "تخطي",
    failed: "لم تُحفظ إجابتك. حاول مجددًا.",
    chat: ["وين عملت متجرك؟", "على بسطة، جرّبها!"],
  },
};

/* the server's answer later than this after the page opened: it shows on the next page instead of late */
const LATE = 6000;
/* pages it never shows on: the designer and the platform tour */
const NOT_ON = ["/design", "/demo"];

/* this browser knows the account answered, skipped or was never to be asked: the server is not asked again ("bastah-"
   keys are never synced) */
const DONE = "bastah-heard-done:";
/* this tab asks no more for this account: the server could not be reached or keep a skip (asked
   again in a new tab or sign-in; a log out forgets it, components/forgetAccount.ts) */
const CHECKED = "bastah-heard-checked:";
/* the same, for when the browser's storage is blocked */
const settledHere = new Set<string>();

const read = (store: PageStorage, key: string) => {
  try {
    return store.getItem(key) === "1";
  } catch {
    return false;
  }
};
const write = (store: PageStorage, key: string) => {
  try {
    store.setItem(key, "1");
  } catch {
    /* storage blocked: settledHere keeps it for this page */
  }
};

/* the server said to ask: its choices, kept for this tab so a later page shows it at once */
type Ask = { choices: HeardChoice[] };
let known: { who: string; ask: Ask } | null = null;

const waiting = new Set<() => void>();
/** Calls `f` when the question is settled for this tab (answered, skipped, or nothing to ask): the 2-step sign-in ask
    (TwoStepPrompt.tsx) waits for it. Returns the way to stop. */
export function onHeardAboutChange(f: () => void): () => void {
  waiting.add(f);
  return () => void waiting.delete(f);
}

/** Whether "How did you hear about Bastah?" may still be asked in this tab: the 2-step sign-in ask waits while it is.
    False for a signed-out page, the platform tour, staff pages, and once it is answered, skipped or not to be asked. */
export function heardAboutPending(): boolean {
  if (typeof window === "undefined" || !onServer()) return false;
  if (isStaffPage(window.location.pathname, window.location.search)) return false;
  const who = signedInAs() ?? "";
  return !settledHere.has(who) && !read(pageLocal, DONE + who) && !read(pageTab, CHECKED + who);
}

/** Settled for this account: `done` for good (this browser remembers it), else for this tab. The ones waiting are told
    at once and drawn before the tab's pop-up place is handed on, so the 2-step ask comes next, before any other pop-up */
function settle(done: boolean) {
  const who = signedInAs() ?? "";
  if (settledHere.has(who)) return;
  settledHere.add(who);
  if (known?.who === who) known = null;
  write(done ? pageLocal : pageTab, (done ? DONE : CHECKED) + who);
  flushSync(() => {
    for (const f of [...waiting]) f();
  });
}

/* a chosen card stays green at least this long before the next step opens */
const CHOSEN_MS = 450;

/* The other companies' logos (from free icon sets, see the README's logo table) and Google's page, in public/brands. A
   file that can't be loaded leaves its words (a logo) or a plain white area (Google) in its place. */
const LOGOS = [
  { name: "Instagram", file: "/brands/instagram.svg" },
  { name: "TikTok", file: "/brands/tiktok.svg" },
  { name: "Facebook", file: "/brands/facebook.svg" },
  { name: "Snapchat", file: "/brands/snapchat.svg" },
];
const GOOGLE = { en: "/brands/google-en.webp", ar: "/brands/google-ar.webp" };

/** One of those files, or `children` until it has loaded (never a broken picture) */
function BrandFile({ file, children }: { file: string; children?: React.ReactNode }) {
  const [loaded, setLoaded] = useState(false);
  return (
    <>
      {!loaded && children}
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={file} alt="" hidden={!loaded} onLoad={() => setLoaded(true)} />
    </>
  );
}

/* the picture on each card, by its answer's id */
function CardPicture({ id, lang }: { id: string; lang: "en" | "ar" }) {
  if (id === "social")
    return (
      <span className="hear__logos">
        {LOGOS.map((l) => (
          <span key={l.name}>
            <BrandFile file={l.file}>
              <em dir="ltr">{l.name}</em>
            </BrandFile>
          </span>
        ))}
      </span>
    );
  if (id === "google")
    return (
      <span className="hear__google">
        <BrandFile key={lang} file={GOOGLE[lang]}>
          <span className="hear__blank" />
        </BrandFile>
      </span>
    );
  if (id === "friend")
    return (
      <span className="hear__chat">
        {words[lang].chat.map((line) => (
          <span key={line} dir={lang === "ar" ? "rtl" : "ltr"}>
            {line}
          </span>
        ))}
      </span>
    );
  return (
    <span className="hear__dots">
      <i />
      <i />
      <i />
    </span>
  );
}

export function HeardAbout() {
  const { lang } = usePrefs();
  const w = words[lang];
  const [ask, setAsk] = useState<Ask | null>(null);
  /* the choice being sent (its buttons wait), "other" while his own words are open, and a save that failed */
  const [picked, setPicked] = useState<string | null>(null);
  const [otherOpen, setOtherOpen] = useState(false);
  const [note, setNote] = useState("");
  const [failed, setFailed] = useMsg(lang);
  /* the cards press themselves in turn once, as it opens, until he points at one (heardAbout.css) */
  const [hint, setHint] = useState(true);
  const box = useRef<HTMLDivElement>(null);
  /* whether this one holds the tab's pop-up place (read when the page goes away, after the state may have moved on) */
  const holds = useRef({ on: false });
  const pathname = usePathname();
  /* one answer at a time: Esc or «تخطي» while an answer is on its way sends nothing more */
  const form = useSending(pathname);
  const sending = form.busy ? picked : null;
  const here = useRef(pathname);
  useEffect(() => {
    here.current = pathname;
  }, [pathname]);

  /* a layout effect: the pop-up place is taken before the other pop-ups' turn, as the page opens */
  useLayoutEffect(() => {
    const path = pathname || window.location.pathname;
    /* (the welcome guide is open: asked on a page that opens after it) */
    if (!heardAboutPending() || onPages(path, NOT_ON) || popupSlot.open || guideOn()) return;
    const who = signedInAs() ?? "";
    popupSlot.open = true;
    const h = holds.current;
    h.on = true;
    let gone = false;
    const opened = Date.now();
    /* anything the merchant starts on this page before it shows (the same rule for every pop-up) */
    const watch = watchStarted();
    const show = (a: Ask) => {
      if (gone) return;
      const busy = watch.busy();
      watch.stop();
      /* busy, late, or the app moved on: the next page that opens shows it (the place stays taken on this page, so no
         other pop-up drops on a merchant who is busy here either) */
      if (busy || Date.now() - opened > LATE || here.current !== path || window.location.pathname !== path) return;
      setAsk(a);
    };
    if (known?.who === who) show(known.ask);
    else {
      void merchantCall("/api/account/heard-about", "GET").then((r) => {
        if (gone) return;
        if (r?.status === 200 && r.data.ask === true && Array.isArray(r.data.choices)) {
          known = { who, ask: { choices: r.data.choices as HeardChoice[] } };
          return show(known.ask);
        }
        watch.stop();
        /* nothing to ask: for good (answered, skipped, an older account), or for this tab (signed out,
           the server unreachable). As close() does: the place is freed first, then settled (the 2-step ask takes the
           place now, on this first page), then handed on to the others */
        const held = h.on;
        h.on = false;
        if (held) popupSlot.open = false;
        settle(r?.status === 200 && r.data.done === true);
        if (held) popupSlotChanged();
      });
    }
    return () => {
      gone = true;
      watch.stop();
      /* leaving the page frees the tab for the next one */
      if (h.on) popupSlot.open = false;
      h.on = false;
      setAsk(null);
    };
  }, [pathname]);

  /* closed: settled first (the 2-step ask takes the place now), then the place is handed on to the others */
  const close = (done: boolean) => {
    setAsk(null);
    holds.current.on = false;
    popupSlot.open = false;
    settle(done);
    popupSlotChanged();
  };

  const answer = async (choice: string) => {
    const from = here.current;
    const r = await form.send(async () => {
      setPicked(choice);
      setFailed("");
      setHint(false);
      const [said] = await Promise.all([
        merchantCall("/api/account/heard-about", "POST", { choice, ...(choice === "other" && note.trim() ? { note: note.trim() } : {}) }),
        choice !== "skip" && new Promise((shown) => setTimeout(shown, CHOSEN_MS)),
      ]);
      /* he opened another page meanwhile: kept all the same, so it is not asked there. The place is freed only when this
         one holds it there: another pop-up may have it by now */
      if (said?.status === 200 && here.current !== from) {
        if (holds.current.on) close(true);
        else settle(true);
      }
      return said;
    });
    if (r === undefined) return;
    if (r?.status === 200) return close(true);
    /* refused, or signed out: nothing more to ask in this tab */
    if (r && (r.status === 403 || r.status === 401)) return close(false);
    /* a skip the server could not keep (offline, busy, too many requests): it goes all the same, for this tab only, and
       is asked again at the next sign-in, so it never stays over the page. An answer stays open, to try again */
    if (choice === "skip") return close(false);
    setFailed((l) => whyRefused(l, r) || words[l].failed);
  };

  /* while it is open: Esc is "Skip", Tab stays inside it, the page under it does not scroll, and the focus comes back */
  usePopupKeys(box, ask, (e) => {
    e.preventDefault();
    void answer("skip");
  });

  /* the focus starts on the page itself, not on its first card, which would look chosen */
  useEffect(() => {
    if (ask) box.current?.focus({ preventScroll: true });
  }, [ask]);

  if (!ask) return null;
  const all = [...ask.choices.map((c) => ({ id: c.id, label: lang === "ar" ? c.ar : c.en })), { id: "other", label: w.other }];
  const press = (id: string) => {
    if (sending) return;
    setHint(false);
    setOtherOpen(id === "other");
    if (id !== "other") void answer(id);
  };
  const look = (id: string) => (sending === id ? "is-on" : id === "other" && otherOpen ? "is-open" : "");
  return (
    /* the whole page, not a pop-up (owner, 16 Dec 2026) */
    <div data-bastah-popup data-heard-about className="fixed inset-0 z-[100] overflow-y-auto overflow-x-hidden bg-card">
      <div className="hear__top">
        <BastahLogo height={44} />
      </div>
      <div
        ref={box}
        role="dialog"
        aria-modal="true"
        aria-labelledby="heard-about-title"
        aria-describedby="heard-about-sub"
        tabIndex={-1}
        onKeyDown={(e) => {
          /* back from the page itself: to its last button, not out to the page under it */
          if (e.key !== "Tab" || !e.shiftKey || e.target !== e.currentTarget) return;
          e.preventDefault();
          e.currentTarget.querySelector<HTMLElement>(".hear__skip")?.focus();
        }}
        className="hear dk-pop"
      >
        <h1 id="heard-about-title">{w.title(brandName(lang))}</h1>
        <p id="heard-about-sub" className="hear__sub">
          {w.sub}
        </p>
        <div className={`hear__list ${hint ? "is-hint" : ""} ${sending && sending !== "skip" ? "is-done" : ""}`} onPointerOver={() => setHint(false)}>
          {all.map((c) => (
            <button key={c.id} type="button" data-value={c.id} onClick={() => press(c.id)} className={`hear__card ${look(c.id)}`}>
              <span className="hear__pic" aria-hidden="true">
                <CardPicture id={c.id} lang={lang} />
              </span>
              <span className="hear__row">
                <span>{c.label}</span>
                <span className="hear__go" aria-hidden="true">
                  <Arrow flip={false} />
                  <DkIcon name="check" plain />
                </span>
              </span>
            </button>
          ))}
        </div>
        {otherOpen && (
          <form
            className="hear__other"
            onSubmit={(e) => {
              e.preventDefault();
              void answer("other");
            }}
          >
            <label htmlFor="heard-about-note">{w.otherLabel}</label>
            <div>
              <input
                id="heard-about-note"
                autoFocus
                value={note}
                readOnly={!!sending}
                maxLength={LIMITS.heardNote}
                placeholder={w.otherHint}
                onChange={(e) => (setNote(e.target.value), setFailed(""))}
              />
              <StatefulButton type="submit" state={picked === "other" ? form.state : "idle"} className="hear__send">
                {w.send}
              </StatefulButton>
            </div>
          </form>
        )}
        {failed && (
          <p role="alert" className="mt-6 text-base text-red-600">
            {failed}
          </p>
        )}
        <button type="button" disabled={!!sending} onClick={() => void answer("skip")} className="hear__skip">
          {w.skip}
        </button>
      </div>
      <PopStyle />
    </div>
  );
}
