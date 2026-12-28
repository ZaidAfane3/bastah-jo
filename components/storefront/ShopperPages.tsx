"use client";

import { useCallback, useEffect, useId, useRef, useState, type CSSProperties, type ReactNode } from "react";
import { useBoxErrors } from "../useSending";
import { CLIQ_SENT, isOrderStatus, statusWord, payWord } from "../orderWords";
import { DatePicker } from "../dash/DatePicker";
import { DkIcon, type DkIconName } from "../dash/Icon";
import { dateText } from "../jordanTime";
import { localMobile, phoneError, typedAnyPhone } from "../phone";
import { latestBirthday } from "../records";
import { payNote, storePayKey, usePublicSettings } from "../platformPublic";
import { PaymentMark } from "../PaymentMethodIcon";
import { lineName } from "../productWords";
import { RETURN_STATE_CUSTOMER } from "../returnsContent";
import { colourName, inLang, KNOWN_CITIES } from "../safeOrder";
import type { NoticeWay } from "../orderNoticeRules";
import { RATING_TEXT_MAX, ratingAfter, type RatingForm } from "./ratingRules";
import type { ReturnPolicy, ReturnRequest as ReturnPage } from "./ReturnRequest";
import type { ShopperOrder as Order } from "@/server/shoppers";
import { AccountLoading, hello, I, loadedPage, MENU, meNow, notThisAccount, post, RED, refreshShopper, setMe, setOut, tabWord, TINT, useShopper, useSignOut, type AccountTab, type Lang } from "./ShopperAccount";
import { useStoreTone } from "./storeTone";
import { useWindowFocus } from "./useWindowFocus";
import { forgetCheckouts } from "./checkoutAttempt";
import { Jod } from "../Jod";
import { SHOPPER_NAME_MAX } from "../limits";
import { W } from "./shopperWords";
import { SignIn } from "./ShopperSignIn";
import { P, card, cardRadius, field, fieldRadius, primaryBtn, primaryStyle } from "./shopperLooks";
import "./shopperOrders.css";

/* The account's pages of ShopperAccount.tsx (AccountView), loaded when a shopper opens one */

/* the return page alone, and its picture box: only for who asks for a return (`compact`: for the wait before it is here) */
const ReturnRequest = loadedPage<Parameters<typeof ReturnPage>[0] & { compact: boolean }>(() => import("./ReturnRequest").then((m) => m.ReturnRequest));

type Rating = NonNullable<Order["rating"]>;
/* the rating as the server saved it (null: none) and the order's status now, when the answer said it */
type Rated = (r: Rating | null, status?: Order["status"]) => void;

/* how it reaches him, for its status and payment words (components/orderWords.ts) */
const wayOf = (o: Order): NoticeWay => (o.noShip ? "none" : o.fulfil);
const payNameOf = (o: Order, lang: Lang) => payWord(o.pay, wayOf(o), lang);
/* a line about an order no longer finished, with the finished status as this order names it */
const doneIn = (line: string, o: Order, lang: Lang) => {
  const done = statusWord("delivered", wayOf(o), lang);
  return line.replace("{done}", lang === "en" ? done.toLowerCase() : done);
};

/** The account's pages, in place of the store's content. `tab`: the page of the address; `onTab` opens another (a new
    address); `onClose` goes back to the store. `prices`: the language the store writes its amounts in. */
export function AccountView({ tab, landed, lang, prices, compact, slug, policy, langSwitch, onTab, onClose }: { tab: AccountTab; /** the address opened on it: the store is at its top already, and this page comes a moment after it */ landed: boolean; lang: Lang; prices: Lang; compact: boolean; /** this store, and its return policy: the return page */ slug: string; policy: ReturnPolicy; /** the store's language button (LangSwitch.tsx), beside each page's way back */ langSwitch?: ReactNode; onTab: (t: AccountTab) => void; onClose: () => void }) {
  const w = W[lang];
  const who = useShopper(true);
  /* signed out (or the session ended): every page but the sign-in shows the sign-in, and goes on to that page after */
  const shown: AccountTab = who.status === "in" ? (tab === "signin" ? "orders" : tab) : "signin";
  const after = tab === "signin" ? "orders" : tab;
  const top = useRef<HTMLDivElement>(null);
  const { state: leaving, run: signOut } = useSignOut(onClose);
  const inPlace = useRef(landed);
  useEffect(() => {
    if (!inPlace.current) {
      top.current?.scrollIntoView({ block: "start" });
      /* the store's header went, with the button he pressed: the keyboard goes on from here */
      if (document.activeElement === document.body) top.current?.focus({ preventScroll: true });
    }
    inPlace.current = false;
  }, [shown]);
  /* another account took his place, or he was signed out, while this page was open (he may be far down it, on a phone):
     back to the top, on the line that says so. What he had typed is gone with his page, never in the next one's form. */
  const note = useRef<HTMLParagraphElement>(null);
  const [at] = useState({ turn: who.turn, ends: who.ends });
  const ended = who.status === "out" && who.ends !== at.ends;
  useEffect(() => {
    if (who.turn === at.turn && who.ends === at.ends) return;
    top.current?.scrollIntoView({ block: "start" });
    note.current?.focus({ preventScroll: true });
  }, [who.turn, who.ends, at]);
  /* on a phone the menu is wider than the screen: it opens on the page he is on, never with that one out of sight */
  const menu = useRef<HTMLElement>(null);
  useEffect(() => {
    const row = menu.current;
    const on = compact && row?.querySelector("[aria-current=page]");
    if (!row || !on) return;
    const [r, o] = [row.getBoundingClientRect(), on.getBoundingClientRect()];
    row.scrollLeft += o.left + o.width / 2 - (r.left + r.width / 2);
  }, [shown, compact]);
  const notice = (text: string) => <p ref={note} tabIndex={-1} role="alert" className="mx-auto mb-6 px-4 py-3 text-sm font-semibold leading-relaxed outline-none ring-1 ring-black/15" style={{ borderRadius: "var(--sf-ri)" }}>{text}</p>;

  if (tab === "returns")
    return (
      <div ref={top} tabIndex={-1} className={`${compact ? "px-4 py-5" : "px-8 py-8"} outline-none`}>
        {who.switched && <div className="mx-auto max-w-2xl">{notice(w.switched)}</div>}
        {/* (an order opened by one account's sign-in never stays for the next; signed out, the form stays his own order's,
            and sending it asks for a new code: ReturnRequest onLost) */}
        <ReturnRequest key={who.turn} slug={slug} lang={lang} prices={prices} compact={compact} policy={policy} langSwitch={langSwitch} onClose={() => onTab("orders")} />
      </div>
    );
  if (who.status === "unknown") return <div ref={top}><AccountLoading lang={lang} compact={compact} /></div>;
  return (
    <div ref={top} tabIndex={-1} className={`${compact ? "px-4 py-5" : "px-8 py-8"} outline-none`}>
      {shown === "signin" ? (
        <>
          {ended && <div className="mx-auto max-w-md">{notice(w.ended)}</div>}
          <SignIn lang={lang} langSwitch={langSwitch} onDone={() => onTab(after)} onClose={onClose} />
        </>
      ) : (
        <div className={compact ? "" : "mx-auto grid max-w-[940px] grid-cols-[200px_minmax(0,1fr)] items-start gap-6"}>
          <div className={`flex items-center justify-between gap-3 ${compact ? "mb-2" : "col-span-2 -mb-4"}`}>
            <button type="button" onClick={onClose} className="inline-flex min-h-11 items-center gap-2 text-sm font-bold text-[var(--sf-accenttext,var(--sf-accent))] hover:underline">
              <span className="rotate-180">{P.chevron}</span>
              {lang === "ar" ? "العودة إلى المتجر" : "Back to the store"}
            </button>
            {langSwitch}
          </div>
          <nav ref={menu} aria-label={w.menu} className={compact ? `-mx-4 mb-6 flex gap-2 overflow-x-auto px-4 pb-1 [scrollbar-width:none]` : `${card} sticky top-6 p-2`} style={compact ? undefined : cardRadius}>
            {!compact && who.name && <p className="flex whitespace-pre px-3 pb-2 pt-2 text-sm font-bold" style={{ fontFamily: "var(--sf-heading)" }}>{hello(w.hello, who.name)}</p>}
            {MENU.map((m) => {
              const on = m.tab === shown;
              return (
                <button
                  key={m.tab}
                  type="button"
                  aria-current={on ? "page" : undefined}
                  onClick={() => {
                    if (who.switched) setMe({ ...meNow(), switched: false });
                    onTab(m.tab);
                  }}
                  className={compact ? `shrink-0 whitespace-nowrap px-4 py-2 text-sm font-semibold ring-1 ring-black/10` : `flex w-full items-center gap-3 px-3 py-2.5 text-start text-sm font-medium transition-colors hover:bg-[color-mix(in_srgb,var(--sf-primary)_8%,white)]`}
                  style={{ borderRadius: compact ? "var(--sf-pill)" : "var(--sf-ri)", ...(on ? { background: compact ? "var(--sf-text)" : TINT, color: compact ? "var(--sf-bg)" : undefined, fontWeight: 700 } : { background: compact ? "white" : undefined }) }}
                >
                  {!compact && <span className="opacity-60">{m.icon}</span>}
                  {tabWord(m.tab, w)}
                </button>
              );
            })}
            {/* (on a phone too: the store's header, whose menu signs out, is not on this page) */}
            {compact ? (
              <button type="button" disabled={leaving === "busy"} onClick={() => void signOut()} className="shrink-0 whitespace-nowrap bg-white px-4 py-2 text-sm font-semibold ring-1 ring-black/10 disabled:opacity-60" style={{ color: RED, borderRadius: "var(--sf-pill)" }}>
                {leaving === "busy" ? w.signingOut : w.signOut}
              </button>
            ) : (
              <>
                <div aria-hidden className="mx-3 my-1 h-px bg-black/[0.06]" />
                <button type="button" disabled={leaving === "busy"} onClick={() => void signOut()} className="flex w-full items-center gap-3 px-3 py-2.5 text-start text-sm font-medium transition-colors hover:bg-black/[0.03] disabled:opacity-60" style={{ color: RED, borderRadius: "var(--sf-ri)" }}>
                  {I.signOut}
                  {leaving === "busy" ? w.signingOut : w.signOut}
                </button>
                {leaving === "failed" && <p role="alert" className="px-3 pb-2 pt-1 text-xs font-semibold" style={{ color: RED }}>{w.signOutFailed}</p>}
              </>
            )}
          </nav>
          <div className="min-w-0">
            {compact && leaving === "failed" && <p role="alert" className="mb-3 text-xs font-semibold" style={{ color: RED }}>{w.signOutFailed}</p>}
            <Together lang={lang} />
            {who.switched && notice(w.switched)}
            {/* each page is one account's: another one signed in opens it again, so nothing typed or shown for one stays for the other */}
            {shown === "orders" || shown === "pending" ? (
              <OrdersPage key={who.account} lang={lang} prices={prices} pending={shown === "pending"} />
            ) : shown === "profile" ? (
              <ProfilePage key={who.account} lang={lang} />
            ) : (
              <SettingsPage key={who.account} lang={lang} onGone={onClose} />
            )}
          </div>
        </div>
      )}
    </div>
  );
}

/* the owner's line: one account across Bastah stores */
function Together({ lang }: { lang: Lang }) {
  return (
    <p className="mb-4 flex items-start gap-2.5 px-3.5 py-2.5 text-[13px] leading-relaxed" style={{ background: TINT, borderRadius: "var(--sf-ri)" }}>
      <span className="mt-0.5 shrink-0 text-[var(--sf-primarytext,var(--sf-primary))]">{P.shield}</span>
      <span>{W[lang].together}</span>
    </p>
  );
}

/* ---------------- his orders, in every Bastah store ---------------- */

/* how an order's sheet looks at its status: purple on its way, green once finished, silver when it came to nothing. The
   icon always has the status' name beside it. */
function statusLook(status: Order["status"], way: NoticeWay): { tone: "" | " is-done" | " is-off"; icon: ReactNode } {
  const icon = (name: DkIconName) => <DkIcon name={name} size={22} plain />;
  switch (status) {
    case "processing":
      return { tone: "", icon: I.orders };
    case "shipping":
      /* (nothing to deliver: its name is still "Preparing") */
      return { tone: "", icon: way === "pickup" ? icon("store") : way === "none" ? I.orders : icon("truck") };
    case "delivered":
      return { tone: " is-done", icon: icon(way === "delivery" ? "done" : "check") };
    case "cancelled":
      return { tone: " is-off", icon: icon("alert") };
    case "refunded":
      return { tone: " is-off", icon: icon("back") };
    default:
      return { tone: "", icon: icon("clock") };
  }
}

/* a product's picture, or a soft tile when it has none */
const Photo = ({ src }: { src?: string }) =>
  src ? (
    // eslint-disable-next-line @next/next/no-img-element
    <img src={src} alt="" loading="lazy" className="sho-photo" />
  ) : (
    <span aria-hidden className="sho-photo">{I.orders}</span>
  );

const dateIn = (ms: number, lang: Lang) => dateText(ms, lang, "weekdayDay");

/* Each order is a white card on a sheet that says where it is now (owner's OS1 design, 27 Dec 2026: shopperOrders.css);
   pressing it opens it in place, one at a time. */
function OrdersPage({ lang, prices, pending }: { lang: Lang; prices: Lang; pending: boolean }) {
  const w = W[lang];
  const [orders, setOrders] = useState<Order[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [open, setOpen] = useState<string | null>(null);
  /* the ones opened so far: their details stay when closed, so a review being written is not lost */
  const [seen, setSeen] = useState<ReadonlySet<string>>(new Set());
  const load = useCallback(async () => {
    setFailed(false);
    try {
      const r = await fetch("/api/shopper/orders", { cache: "no-store", credentials: "same-origin", headers: { accept: "application/json" } });
      if (r.status === 401) return void refreshShopper(true);
      const j = (await r.json()) as { result?: string; account?: unknown; orders?: Order[] };
      if (j.result !== "ok" || !Array.isArray(j.orders)) throw new Error("bad");
      if (await notThisAccount(j.account)) throw new Error("other account");
      setOrders(j.orders);
    } catch {
      setFailed(true);
    }
  }, []);
  useEffect(() => {
    void load();
  }, [load]);
  const list = (orders ?? []).filter((o) => !pending || o.awaitingPayment);
  const money = (n: number) => (
    <Jod n={n} lang={prices} className="sho-money" />
  );
  return (
    <section aria-labelledby="shopper-orders-h">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
        <h1 id="shopper-orders-h" className="text-xl font-extrabold text-[var(--sf-title,var(--sf-text))]" style={{ fontFamily: "var(--sf-heading)" }}>{pending ? w.pending : w.orders}</h1>
        {/* the filter: «الكل» only (a delivered order is rated from its details: RateOrder) */}
        {!pending && <span aria-current="true" className="rounded-full bg-dk-ink px-3.5 py-1 text-xs font-bold text-white">{w.all}</span>}
      </div>
      {failed ? (
        <div className={`${card} px-6 py-10 text-center`} style={cardRadius}>
          <p className="text-sm font-semibold">{w.loadFailed}</p>
          <button type="button" onClick={() => void load()} className="mt-3 text-sm font-bold text-[var(--sf-primarytext,var(--sf-primary))] hover:underline">{w.retry}</button>
        </div>
      ) : orders === null ? (
        <p role="status" className="py-10 text-center text-sm opacity-60">{w.loading}</p>
      ) : list.length === 0 ? (
        /* the app's empty state (components/dash/EmptyState.tsx), drawn in the store's own colours: a big card, an icon,
           a title and a line */
        <div className={`${card} flex flex-col items-center px-6 py-14 text-center`} style={cardRadius}>
          <span className="mb-3 grid h-14 w-14 place-items-center rounded-full text-[var(--sf-primarytext,var(--sf-primary))]" style={{ background: TINT }}>{pending ? I.pending : I.orders}</span>
          <p className="text-base font-bold">{pending ? w.noPending : w.noOrders}</p>
          <p className="mt-1 max-w-sm text-sm opacity-65">{pending ? w.noPendingHint : w.noOrdersHint}</p>
        </div>
      ) : (
        <div className="sho-box">
          <ul>
            {list.map((o, i) => {
              const isOpen = open === o.key;
              const way = wayOf(o);
              const look = statusLook(o.status, way);
              const unpaid = o.awaitingPayment && !pending;
              const id = (what: string) => `order-${o.key}-${what}`;
              return (
                <li key={o.key} className={`sho${look.tone}`} style={{ "--i": Math.min(i, 8) } as CSSProperties}>
                  <div className="sho-sheet">
                    <span aria-hidden className="sho-icon">{look.icon}</span>
                    <span id={id("status")}>{statusWord(isOrderStatus(o.status) ? o.status : "pending", way, lang)}</span>
                    {unpaid && <span id={id("pay")} className="sho-tag is-unpaid">{w.awaiting}</span>}
                  </div>
                  <div className="sho-card">
                    <h2>
                      <button
                        type="button"
                        aria-expanded={isOpen}
                        aria-controls={id("more")}
                        aria-labelledby={`${id("number")} ${id("status")} ${unpaid ? `${id("pay")} ` : ""}${id("total")}`}
                        onClick={() => {
                          setOpen(isOpen ? null : o.key);
                          if (!seen.has(o.key)) setSeen(new Set(seen).add(o.key));
                        }}
                        className={`sho-row${o.items.length > 2 ? " has-more" : ""}`}
                      >
                        <span className="sho-photos">
                          {o.items.slice(0, 2).map((it, k) => <Photo key={k} src={it.image} />)}
                          {o.items.length > 2 && <span className="sho-photo is-more"><bdi dir="ltr">+{o.items.length - 2}</bdi></span>}
                        </span>
                        <span className="sho-what">
                          <bdi id={id("number")} dir="ltr" className="sho-number">#{o.number}</bdi>
                          <span className="sho-meta">
                            <span><bdi>{o.store.name}</bdi></span>
                            <span aria-hidden className="sho-dot"> · </span>
                            <span>{dateIn(o.created, lang)}</span>
                          </span>
                        </span>
                        <span id={id("total")} className="sho-total">{money(o.total)}</span>
                        <DkIcon name="chev" size={22} plain className="sho-arrow" />
                      </button>
                    </h2>
                    {pending && <HowToPay o={o} lang={lang} />}
                    <div id={id("more")} role="region" aria-label={w.details} className={`sho-fold${isOpen ? " is-open" : ""}`}>
                      <div>
                        {seen.has(o.key) && <OrderDetails o={o} lang={lang} money={money} onRated={(rating, status) => setOrders((l) => l?.map((x) => (x.key === o.key ? { ...x, rating: rating ?? undefined, ...(status ? { status } : {}) } : x)) ?? l)} />}
                      </div>
                    </div>
                  </div>
                </li>
              );
            })}
          </ul>
        </div>
      )}
    </section>
  );
}

/* how to pay an order waiting for his payment: Diwan's note for that way to pay, else the line every store's checkout
   shows (components/storefront/Cart.tsx) */
export function HowToPay({ o, lang }: { o: Order; lang: Lang }) {
  const w = W[lang];
  const { pay } = o;
  const platform = usePublicSettings();
  const note = payNote(platform, storePayKey(pay), lang) || (pay === "card" ? w.cardHow : CLIQ_SENT[lang]);
  return (
    <div className="px-5 pb-4">
      <div className="sho-soft flex flex-wrap items-start gap-x-3 gap-y-1 text-sm">
        <span className="shrink-0 font-bold">{w.howToPay}: <PaymentMark method={pay} name={payNameOf(o, lang)} /></span>
        <span dir="auto" className="opacity-80">{note}</span>
      </div>
    </div>
  );
}

export function OrderDetails({ o, lang, money, onRated }: { o: Order; lang: Lang; money: (n: number) => ReactNode; onRated: Rated }) {
  const w = W[lang];
  /* (asked for only while it is delivered: a rating's answer may have said it no longer is) */
  const ret = o.returns === "ask" && o.status !== "delivered" ? undefined : o.returns;
  /* the rating form was here and the server said the order is no longer delivered, with no rating of his kept (never
     rated, or just deleted): the form goes and a note says why in its place, never nothing */
  const [rateClosed, setRateClosed] = useState(false);
  const rated: Rated = (rating, status) => {
    onRated(rating, status);
    if (!rating && status && status !== "delivered") setRateClosed(true);
  };
  const row = (k: string, v: ReactNode) => (
    <div>
      <dt>{k}</dt>
      <dd>{v}</dd>
    </div>
  );
  const place = o.noShip ? null : o.fulfil === "pickup" ? w.pickup : o.city ? w.deliverTo.replace("{city}", inLang(o.city, KNOWN_CITIES, lang)) : w.deliverHome;
  return (
    <div className="sho-body">
      <div className="flex flex-wrap items-center justify-between gap-x-4">
        <h3>{w.details}</h3>
        {o.store.slug && (
          <a href={`/${encodeURIComponent(o.store.slug)}`} className="sho-visit">
            <span>{w.visit} «<bdi>{o.store.name}</bdi>»</span>
            {P.chevron}
          </a>
        )}
      </div>
      <ul className="sho-products">
        {o.items.map((it, i) => (
          <li key={i}>
            <Photo src={it.image} />
            <span className="min-w-0 flex-1">
              <b className="line-clamp-2"><bdi>{lineName(it, lang)}</bdi></b>
              <small>
                {w.qty}: {it.qty}
                {it.size ? ` · ${w.size}: ${it.size}` : ""}
                {it.colour ? ` · ${w.colour}: ${colourName(it.colour, lang)}` : ""}
              </small>
              <span className="font-semibold">{money(it.price * it.qty)}</span>
            </span>
          </li>
        ))}
      </ul>
      <dl className="sho-sums">
        {row(w.subtotal, money(o.subtotal))}
        {o.discount > 0 && row(w.discount, money(-o.discount))}
        {/* the same words as the checkout and the emailed receipt */}
        {o.fulfil === "delivery" && !o.noShip && row(w.delivery, o.delivery > 0 ? money(o.delivery) : o.feeOpen ? w.feeByStore : w.free)}
        <div className="is-total">
          <dt>{o.feeOpen ? w.beforeDelivery : w.grand}</dt>
          <dd>{money(o.total)}</dd>
        </div>
      </dl>
      <div className="sho-facts">
        <span className="inline-flex flex-wrap items-center gap-x-2 gap-y-1">
          <span className="sho-quiet">{w.payWith}: </span>
          <b><PaymentMark method={o.pay} name={payNameOf(o, lang)} /></b>
          {o.paid ? <span className="sho-tag is-paid">{w.paid}</span> : null}
        </span>
        {place && <span className="inline-flex items-center gap-2 font-semibold"><DkIcon name={o.fulfil === "pickup" ? "store" : "delivery"} plain className="sho-accent" />{place}</span>}
        {ret && ret !== "ask" && (
          <span>
            <span className="sho-quiet">{w.returned}: </span>
            <b>{RETURN_STATE_CUSTOMER[ret.status][lang]}{ret.amount !== undefined && <> {money(ret.amount)}</>}</b>
          </span>
        )}
        {ret && o.store.slug && (
          <a href={`/${encodeURIComponent(o.store.slug)}?account=returns#o=${o.number}`} className="sho-line-btn">
            {ret === "ask" ? w.askReturn : w.seeReturn}
          </a>
        )}
      </div>
      {o.nextCode && (
        <div className="sho-soft mb-4 text-sm">
          <p className="font-bold">
            {w.nextCode} <bdi dir="ltr" className="select-all">{o.nextCode.code}</bdi>
          </p>
          <p className="mt-0.5 text-xs opacity-80">{w.nextCodeUntil.replace("{date}", dateText(o.nextCode.ends, lang, "day"))}</p>
        </div>
      )}
      {/* rated once it was delivered: his rating stays his to delete whatever the order's status now */}
      {o.status === "delivered" || o.rating ? (
        <RateOrder o={o} lang={lang} onRated={rated} />
      ) : (
        rateClosed && (
          <div className="sho-review">
            <h3>{w.rate}</h3>
            <p role="status" className="sho-quiet">{doneIn(w.rateClosed, o, lang)}</p>
          </div>
        )
      )}
    </div>
  );
}

/* «قيّم طلبك» / "Rate your order": a delivered order's stars and his words. Only the stars show until he presses one; the
   rest of the form opens under them. He can change it later; it is sent to POST /api/shopper/rating. He can delete it too,
   and once the order is no longer delivered (refunded, cancelled) his stars and words stay as they are and deleting is all
   that is left. Whether the store's page may show it (`show`, server/storeRatings.ts) is not asked here any more (owner,
   27 Dec 2026): a kept rating keeps its own answer, a new one is sent as not allowed. */
function RateOrder({ o, lang, onRated }: { o: Order; lang: Lang; onRated: Rated }) {
  const w = W[lang];
  const uid = useId();
  const [stars, setStars] = useState(o.rating?.stars ?? 0);
  /* the stars under the mouse, and the one just pressed (it grows a little) */
  const [over, setOver] = useState(0);
  const [picked, setPicked] = useState(0);
  const [text, setText] = useState(o.rating?.text ?? "");
  const [show, setShow] = useState(o.rating?.show ?? false);
  /* the form as it is now, for an answer that comes later: what he changed meanwhile stays (ratingRules.ts ratingAfter) */
  const now = useRef<RatingForm>({ stars, text, show });
  now.current = { stars, text, show };
  const [state, setState] = useState<"idle" | "sending" | "sent" | "deleting">("idle");
  const [problem, setProblem] = useState("");
  /* no longer delivered: only deleting it */
  const notNow = o.status !== "delivered";
  /* The server's answer (server/storeRatings.ts RateAnswer): the order's status now and its rating as saved, put on the
     order in his list, so the page follows what was really kept (an order refunded since the page opened: only `show`
     was saved, or nothing when he never rated it, and the form then closes). Answers whether what he sent is what was
     saved, and whether he changed the form since (`sent`: as it was then). */
  const settle = (json: Record<string, unknown> | null, sent: RatingForm): { kept: boolean; changed: boolean } => {
    const st = isOrderStatus(json?.status) ? json.status : undefined;
    const r = json?.rating && typeof json.rating === "object" ? (json.rating as Record<string, unknown>) : null;
    const saved: Rating | null = r && typeof r.stars === "number" && typeof r.text === "string" ? { stars: r.stars, text: r.text, show: r.show === true } : null;
    onRated(saved, st);
    const { form, changed } = ratingAfter(sent, now.current, saved, (st ?? o.status) === "delivered");
    setStars(form.stars);
    setText(form.text);
    setShow(form.show);
    return { kept: json?.result === "ok" || (json?.result === "shown-only" && !!saved && saved.stars === sent.stars && saved.text === sent.text.trim()), changed };
  };
  const send = async () => {
    if (!stars) return setProblem(w.rateNoStars);
    setProblem("");
    setState("sending");
    try {
      const sent = now.current;
      const r = await post("/api/shopper/rating", { account: meNow().account, key: o.key, stars: sent.stars, text: sent.text.trim(), show: sent.show });
      if (r.status === 401) return void refreshShopper(true);
      if (r.json?.result === "other-account") await refreshShopper();
      const known = r.json?.result === "ok" || r.json?.result === "shown-only" || r.json?.result === "not-delivered";
      if (!known) throw new Error("refused");
      const { kept, changed } = settle(r.json, sent);
      /* changed while it was on its way: the button offers to send that too */
      if (kept) setState(changed ? "idle" : "sent");
      else {
        /* his stars or words were not kept (the order is no longer delivered): said, never "sent". The form now shows
           what was kept, read-only, with nothing more to send */
        setState("idle");
        setProblem(doneIn(w.rateKept, o, lang));
      }
    } catch {
      setState("idle");
      setProblem(w.rateFailed);
    }
  };
  const remove = async () => {
    setProblem("");
    setState("deleting");
    try {
      const sent = now.current;
      const r = await post("/api/shopper/rating", { account: meNow().account, key: o.key, remove: true });
      if (r.status === 401) return void refreshShopper(true);
      if (r.json?.result === "other-account") await refreshShopper();
      if (r.status !== 200) throw new Error("refused");
      setState("idle");
      settle(r.json && { ...r.json, rating: null }, sent);
    } catch {
      setState("idle");
      setProblem(w.rateDeleteFailed);
    }
  };
  /* a change after it was sent offers to send again */
  const edit = <T,>(set: (v: T) => void) => (v: T) => {
    set(v);
    setProblem("");
    if (state === "sent") setState("idle");
  };
  return (
    <section className="sho-review" aria-labelledby={`${uid}-h`}>
      <div className="sho-review-top">
        <div className="min-w-0 flex-1 basis-[12rem]">
          <h3 id={`${uid}-h`}>{w.rate}</h3>
          <p className="sho-quiet">{notNow ? doneIn(w.rateNotNow, o, lang) : w.rateHint}</p>
        </div>
        <fieldset disabled={notNow} className="sho-stars" onPointerLeave={() => setOver(0)}>
          <legend className="sr-only">{w.rate}</legend>
          {[1, 2, 3, 4, 5].map((n) => (
            <label key={n} className={`${n <= (over || stars) ? "is-on" : ""}${n === picked && n === stars ? " is-picked" : ""}`} onPointerEnter={(e) => e.pointerType === "mouse" && !notNow && setOver(n)}>
              <input
                type="radio"
                name={`${uid}-stars`}
                value={n}
                checked={stars === n}
                aria-label={w.rateStars.replace("{n}", String(n))}
                onChange={() => {
                  setPicked(n);
                  edit(setStars)(n);
                }}
              />
              {/* the same star as the store's reviews block (sections.tsx Reviews) */}
              <svg viewBox="0 0 24 24" aria-hidden><path d="m12 3 2.600 5.400 5.900.8-4.300 4.100 1 5.800L12 16.300 6.800 19.100l1-5.800L3.500 9.200l5.900-.8L12 3Z" /></svg>
            </label>
          ))}
        </fieldset>
      </div>
      <div className={`sho-fold${stars > 0 ? " is-open" : ""}`}>
        <div>
          <div className="sho-review-form">
            <label htmlFor={`${uid}-t`} className="block font-bold">{w.rateText}</label>
            <textarea id={`${uid}-t`} dir="auto" rows={3} maxLength={RATING_TEXT_MAX} value={text} readOnly={notNow} onChange={(e) => edit(setText)(e.target.value)} />
            <div className="mt-4 flex flex-wrap items-center gap-x-4 gap-y-2">
              {!notNow && (
                <button type="button" disabled={state === "sending" || state === "deleting"} onClick={() => void send()} className="sho-main-btn">
                  {state === "sending" ? w.rateSending : state === "sent" ? `✓ ${w.rateSent}` : o.rating ? w.rateUpdate : w.rateSend}
                </button>
              )}
              {o.rating && (
                <button type="button" disabled={state === "sending" || state === "deleting"} onClick={() => void remove()} className="min-h-11 px-1 text-sm font-bold underline-offset-4 hover:underline disabled:opacity-50" style={{ color: RED }}>
                  {state === "deleting" ? w.removing : w.rateDelete}
                </button>
              )}
              {problem && <p role="alert" className="text-sm font-semibold" style={{ color: RED }}>{problem}</p>}
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}

/* ---------------- «حسابي» ---------------- */

type Profile = { name: string; firstName: string; lastName: string; phone: string; email: string; birthday: string; gender: "m" | "f" | ""; promo: boolean };

/* the mobile with its 0, as he writes it and as the box's own error tells him to */
const asWritten = (p: Profile): Profile => ({ ...p, phone: localMobile(p.phone) });

/* `account`: the tag of the account these details are of, sent back with every change of them */
function useProfile() {
  const [p, setP] = useState<Profile | null>(null);
  const [account, setAccount] = useState("");
  const [failed, setFailed] = useState(false);
  const load = useCallback(async () => {
    setFailed(false);
    try {
      const r = await fetch("/api/shopper/profile", { cache: "no-store", credentials: "same-origin", headers: { accept: "application/json" } });
      if (r.status === 401) return void refreshShopper(true);
      const j = (await r.json()) as { result?: string; account?: unknown; profile?: Profile };
      if (j.result !== "ok" || !j.profile) throw new Error("bad");
      if (await notThisAccount(j.account)) throw new Error("other account");
      setAccount(meNow().account);
      setP(asWritten(j.profile));
    } catch {
      setFailed(true);
    }
  }, []);
  useEffect(() => {
    void load();
  }, [load]);
  return { p, setP, account, failed, load };
}

/* his details before they are here: on their way, or not read (with "try again") */
function NoProfile({ lang, failed, onRetry }: { lang: Lang; failed: boolean; onRetry: () => void }) {
  const w = W[lang];
  if (!failed) return <p role="status" className="py-10 text-center text-sm opacity-60">{w.loading}</p>;
  return (
    <div className={`${card} px-6 py-10 text-center`} style={cardRadius}>
      <p className="text-sm font-semibold">{w.net}</p>
      <button type="button" onClick={onRetry} className="mt-3 text-sm font-bold text-[var(--sf-primarytext,var(--sf-primary))] hover:underline">{w.retry}</button>
    </div>
  );
}

function ProfilePage({ lang }: { lang: Lang }) {
  const w = W[lang];
  const { p, setP, account, failed, load } = useProfile();
  /* the form as it is now, for a save's answer: what he typed while it was saving stays */
  const pNow = useRef<Profile | null>(null);
  pNow.current = p;
  const [errors, setErrors] = useBoxErrors<{ firstName?: string; phone?: string; birthday?: string }>({ firstName: p?.firstName, phone: p?.phone, birthday: p?.birthday });
  const [state, setState] = useState<"idle" | "saving" | "saved" | "failed">("idle");
  const box = useRef<HTMLFormElement>(null);
  const tone = useStoreTone(box, !!p);
  if (failed || !p) return <NoProfile lang={lang} failed={failed} onRetry={() => void load()} />;
  const edit = (k: keyof Profile, v: string) => {
    setP({ ...p, [k]: v });
    if (state !== "saving") setState("idle");
  };
  const save = async () => {
    setState("saving");
    const sent = p;
    try {
      const r = await post("/api/shopper/profile", { account, firstName: p.firstName, lastName: p.lastName, phone: p.phone, birthday: p.birthday, gender: p.gender });
      if (r.json?.result === "ok") {
        /* a change typed while it was saving stays, and the button offers Save again; otherwise the saved values show */
        const changed = JSON.stringify(pNow.current) !== JSON.stringify(sent);
        if (r.json.profile && !changed) setP(asWritten(r.json.profile as Profile));
        setErrors({});
        setState(changed ? "idle" : "saved");
        void refreshShopper();
      } else if (r.status === 401) void refreshShopper(true);
      else if (r.json?.result === "invalid" && Array.isArray(r.json.fields)) {
        /* (a box he corrected while it was saving is not the one refused) */
        const bad = (r.json.fields as (keyof Profile)[]).filter((k) => pNow.current?.[k] === sent[k]);
        setErrors({ ...(bad.includes("firstName") ? { firstName: w.errFirst } : {}), ...(bad.includes("phone") ? { phone: phoneError[lang] } : {}), ...(bad.includes("birthday") ? { birthday: w.errBirthday } : {}) });
        setState("idle");
      } else {
        /* another shopper is signed in now: nothing was saved, and the page opens again as that person's */
        if (r.json?.result === "other-account") await refreshShopper();
        setState("failed");
      }
    } catch {
      setState("failed");
    }
  };
  const err = (k: keyof typeof errors) => (errors[k] ? <p role="alert" className="mt-1.5 text-xs font-semibold" style={{ color: RED }}>{errors[k]}</p> : null);
  const label = "mb-1.5 block text-sm font-bold";
  return (
    <section aria-labelledby="shopper-profile-h">
      <h1 id="shopper-profile-h" className="mb-3 text-xl font-extrabold text-[var(--sf-title,var(--sf-text))]" style={{ fontFamily: "var(--sf-heading)" }}>{w.account}</h1>
      <form
        ref={box}
        noValidate
        onSubmit={(e) => {
          e.preventDefault();
          if (state !== "saving") void save();
        }}
        className={`${card} grid gap-4 p-5 sm:p-6`}
        style={cardRadius}
      >
        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label htmlFor="sh-first" className={label}>{w.firstName}</label>
            <input id="sh-first" dir="auto" autoComplete="given-name" maxLength={SHOPPER_NAME_MAX} value={p.firstName} onChange={(e) => edit("firstName", e.target.value)} aria-invalid={!!errors.firstName || undefined} className={field} style={fieldRadius} />
            {err("firstName")}
          </div>
          <div>
            <label htmlFor="sh-last" className={label}>{w.lastName}</label>
            <input id="sh-last" dir="auto" autoComplete="family-name" maxLength={SHOPPER_NAME_MAX} value={p.lastName} onChange={(e) => edit("lastName", e.target.value)} className={field} style={fieldRadius} />
          </div>
        </div>
        <div>
          <label htmlFor="sh-email" className={label}>{w.email}</label>
          <input id="sh-email" dir="ltr" readOnly disabled value={p.email} aria-describedby="sh-email-note" className={`${field} text-start`} style={fieldRadius} />
          <p id="sh-email-note" className="mt-1.5 text-xs opacity-60">{w.emailNote}</p>
        </div>
        <div>
          <label htmlFor="sh-phone" className={label}>{w.phone}</label>
          <input id="sh-phone" dir="ltr" type="tel" inputMode="tel" autoComplete="tel" placeholder="07X XXX XXXX" value={p.phone} onChange={(e) => edit("phone", typedAnyPhone(e.target.value))} aria-invalid={!!errors.phone || undefined} className={`${field} text-start`} style={fieldRadius} />
          {err("phone")}
        </div>
        {/* the tone here too: the field's open / focus ring reads --primary */}
        <div style={tone}>
          <label htmlFor="sh-birthday" className={label}>{w.birthday}</label>
          <DatePicker
            id="sh-birthday"
            value={p.birthday}
            onChange={(v) => edit("birthday", v)}
            mode="birth"
            lang={lang}
            min="1900-01-01"
            max={latestBirthday()}
            aria-invalid={!!errors.birthday || undefined}
            tone={tone}
            className="!h-12 !rounded-[var(--sf-ri)] !border-black/20 !text-[15px] !text-[var(--sf-text)] [font-family:inherit] focus-visible:!border-[var(--sf-primary)] focus-visible:!shadow-[0_0_0_3px_color-mix(in_srgb,var(--sf-primary)_30%,transparent)]"
          />
          {err("birthday")}
        </div>
        <fieldset>
          <legend className={label}>{w.gender}</legend>
          <div className="flex gap-3">
            {(["m", "f"] as const).map((g) => {
              const on = p.gender === g;
              return (
                <button
                  key={g}
                  type="button"
                  aria-pressed={on}
                  onClick={() => edit("gender", on ? "" : g)}
                  className="h-11 min-w-[96px] px-5 text-[15px] font-semibold transition"
                  style={{ borderRadius: "var(--sf-ri)", border: `1.5px solid ${on ? "var(--sf-primary)" : "rgba(0,0,0,0.2)"}`, background: on ? TINT : "white", fontWeight: on ? 700 : 500 }}
                >
                  {g === "m" ? w.male : w.female}
                </button>
              );
            })}
          </div>
        </fieldset>
        <div className="flex flex-wrap items-center gap-4 pt-1">
          {/* (aria-disabled, not disabled: that would drop the keyboard's place; onSubmit lets one save run at a time) */}
          <button type="submit" aria-disabled={state === "saving"} className={`${primaryBtn} min-w-[160px] aria-disabled:opacity-60`} style={primaryStyle}>
            {state === "saving" ? w.saving : state === "saved" ? `✓ ${w.saved}` : w.save}
          </button>
          {state === "failed" && <p role="alert" className="text-sm font-semibold" style={{ color: RED }}>{w.errSave}</p>}
          <span aria-live="polite" className="sr-only">{state === "saved" ? w.saved : ""}</span>
        </div>
      </form>
    </section>
  );
}

/* ---------------- «الإعدادات» ---------------- */

function SettingsPage({ lang, onGone }: { lang: Lang; onGone: () => void }) {
  const w = W[lang];
  const { p, setP, account, failed, load } = useProfile();
  const [busy, setBusy] = useState(false);
  const [ask, setAsk] = useState(false);
  const [removing, setRemoving] = useState(false);
  const [problem, setProblem] = useState("");
  if (failed || !p) return <NoProfile lang={lang} failed={failed} onRetry={() => void load()} />;
  const toggle = async () => {
    if (busy) return;
    const want = !p.promo;
    setBusy(true);
    setProblem("");
    setP({ ...p, promo: want });
    try {
      const r = await post("/api/shopper/promo", { account, on: want });
      if (r.json?.result !== "ok") {
        setP({ ...p, promo: !want });
        setProblem(r.status === 401 ? "" : r.status === 0 ? w.net : w.errSave);
        if (r.status === 401) void refreshShopper(true);
        if (r.json?.result === "other-account") await refreshShopper();
      }
    } finally {
      setBusy(false);
    }
  };
  const remove = async () => {
    setRemoving(true);
    setProblem("");
    try {
      const r = await post("/api/shopper/delete", { account, confirm: "delete" });
      if (r.json?.result === "ok") {
        setOut();
        forgetCheckouts();
        setAsk(false);
        onGone();
        return;
      }
      /* signed out meanwhile (his session ended, or an earlier press deleted it and its answer got lost): the sign-in
         shows, as on the other pages */
      if (r.status === 401) {
        forgetCheckouts();
        setAsk(false);
        void refreshShopper(true);
        return;
      }
      if (r.json?.result === "other-account") {
        /* another shopper is signed in now: nothing was deleted */
        setAsk(false);
        await refreshShopper();
      }
      setProblem(r.status === 0 ? w.net : w.errSave);
    } finally {
      setRemoving(false);
    }
  };
  const rowCls = "flex items-center gap-4 px-5 py-4";
  return (
    <section aria-labelledby="shopper-settings-h">
      <h1 id="shopper-settings-h" className="mb-3 text-xl font-extrabold text-[var(--sf-title,var(--sf-text))]" style={{ fontFamily: "var(--sf-heading)" }}>{w.settings}</h1>
      <div className={`${card} divide-y divide-black/[0.06]`} style={cardRadius}>
        <div className={rowCls}>
          <span className="shrink-0 opacity-75">{P.megaphone}</span>
          <div className="min-w-0 flex-1">
            <p id="sh-promo" className="font-bold">{w.promo}</p>
            <p id="sh-promo-text" className="mt-0.5 text-xs opacity-65">{w.promoText}</p>
          </div>
          {/* a switch: the store's colour when on, a white knob */}
          <button
            type="button"
            role="switch"
            aria-checked={p.promo}
            aria-labelledby="sh-promo"
            aria-describedby="sh-promo-text"
            aria-disabled={busy || undefined}
            onClick={() => void toggle()}
            className="relative h-7 w-12 shrink-0 rounded-full transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--sf-primary)]"
            style={{ background: p.promo ? "var(--sf-primary)" : "rgba(0,0,0,0.22)" }}
          >
            <span className={`absolute top-1 h-5 w-5 rounded-full bg-white shadow transition-all ${p.promo ? "start-6" : "start-1"}`} />
          </button>
        </div>
        {/* (the button goes under the words when the row is too narrow for both: a phone) */}
        <div className={`${rowCls} flex-wrap`}>
          <span className="shrink-0 opacity-75">{P.userX}</span>
          <div className="min-w-0 flex-1 basis-[11rem]">
            <p className="font-bold">{w.remove}</p>
            <p className="mt-0.5 text-xs leading-relaxed opacity-65">{w.removeText}</p>
          </div>
          <button type="button" onClick={() => setAsk(true)} className="ms-auto h-10 shrink-0 px-5 text-sm font-bold transition hover:bg-red-50" style={{ color: RED, border: `1.5px solid ${RED}`, borderRadius: "var(--sf-pill)" }}>
            {w.remove}
          </button>
        </div>
      </div>
      {problem && <p role="alert" className="mt-3 text-sm font-semibold" style={{ color: RED }}>{problem}</p>}
      {ask && <ConfirmRemove lang={lang} busy={removing} onYes={() => void remove()} onNo={() => setAsk(false)} />}
    </section>
  );
}

export function ConfirmRemove({ lang, busy, onYes, onNo }: { lang: Lang; busy: boolean; onYes: () => void; onNo: () => void }) {
  const w = W[lang];
  const box = useRef<HTMLDivElement>(null);
  const no = useRef<HTMLButtonElement>(null);
  /* while the account is being deleted nothing closes it: Cancel would not stop that, and its answer is seen */
  useWindowFocus(true, box, busy ? () => {} : onNo, { first: no });
  return (
    <div ref={box} tabIndex={-1} className="fixed inset-0 z-[80] grid place-items-center p-4 outline-none" role="alertdialog" aria-modal="true" aria-labelledby="sh-rm-h" aria-describedby="sh-rm-t">
      <button type="button" aria-label={w.cancel} tabIndex={-1} disabled={busy} onClick={onNo} className="absolute inset-0 bg-black/40" />
      <div className="relative w-full max-w-md bg-white p-6 text-[var(--sf-text)] shadow-2xl" style={cardRadius}>
        <h2 id="sh-rm-h" className="text-lg font-extrabold" style={{ fontFamily: "var(--sf-heading)" }}>{w.removeAsk}</h2>
        <p id="sh-rm-t" className="mt-2 text-sm leading-relaxed opacity-75">{w.removeText} {w.removeSure}</p>
        <div className="mt-6 flex flex-wrap justify-end gap-3">
          <button ref={no} type="button" disabled={busy} onClick={onNo} className="h-11 px-5 text-sm font-bold ring-1 ring-black/15 disabled:opacity-60" style={{ borderRadius: "var(--sf-pill)" }}>{w.cancel}</button>
          <button type="button" disabled={busy} onClick={onYes} className="h-11 px-5 text-sm font-bold text-white disabled:opacity-60" style={{ background: RED, borderRadius: "var(--sf-pill)" }}>
            {busy ? w.removing : w.removeYes}
          </button>
        </div>
      </div>
    </div>
  );
}
