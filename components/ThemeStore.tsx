"use client";

import Link from "next/link";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { useRouter, useSearchParams } from "next/navigation";
import { useEffect, useId, useRef, useState } from "react";
import { brandName } from "./content";
import { useMsg } from "./message";
import { DashboardBar } from "./DashboardBar";
import { usePrefs } from "./Prefs";
import { PreviewWindow } from "./ThemePopup";
import { ThemePreview } from "./ThemePreview";
import { ThemeCardShape } from "./ThemeSkeletons";
import { themeWords } from "./themesContent";
import { Glyph, KL, TwoTone } from "./themeIcons";
import { btnGhost, btnInk, buyBtn, EASE, line, ownedBtn, pillFeatured, pillSoft, roundBtn, shadowLg, shine, SPRING, ThemesHead } from "./themeLook";
import { refreshCatalog, useCatalog } from "./catalog";
import { usePublicSettings } from "./platformPublic";
import { themeCheckout, type ThemeRequest } from "./themePay";
import { ThemePay, ThemePayNotice, THEME_PAY_LEAVE, themePayWords, useThemePay, waitingTheme, type ThemePaying } from "./ThemePayPanel";
import { change, useKind } from "./store/memory";
import { buyTheme, catalogKnown, findTheme, isFeatured, themeFromAddress, themeReleasedAt, isFreeTheme, storeThemes, themeArrived, type ThemeInfo } from "./themes";
import { useReceipt } from "./TransferReceipt";
import { applyFilters, countOf, filtersFrom, NO_FILTERS, pickedCount, PRICE_KEYS, writeFilters, type FilterItem, type ThemeFilters } from "./themeFilters";
import { Drawer } from "./dash/Drawer";
import { DkIcon } from "./dash/Icon";
import { EmptyState } from "./dash/EmptyState";
import { usePageTitle } from "./pageTitle";
import { DESIGNER_PATH } from "./designerPath";
import { openDesigner } from "./openDesigner";
import { putThemeOn, THEME_UNDOS } from "./themeUse";
import { dropUndos } from "./undo";
import { onServer, type Said } from "./merchantApi";
import { notKept } from "./store/words";
import { loadSetup } from "./setup";
import { storeUrl } from "./siteAddress";
import { jodText } from "./moneyText";
import { useLeaveGuard } from "./leaveGuard";
import { whyRefused } from "./whyRefused";

/** A theme's price: "39 JOD" / «39 د.أ». A free theme says so. */
const priceText = (n: number, lang: "en" | "ar", free: string) => (n === 0 ? free : jodText(Number(n), lang));

/* The theme store: a side column with the price filter (on a phone, a Filters button opens it in a drawer; on a wide
   screen a small panel button folds it away and the themes take its room), and the themes beside it as short cards
   (picture, name, price, the main button), with a results line and a Sort drop-down above them, like the Shopify Theme
   Store (owner, 18 Dec 2026). A card's picture or eye opens the preview window, which carries its description and what
   is inside. The filter and sort live in the address (components/themeFilters.ts), so Back and reload keep them. */
export function ThemeStore() {
  const { lang } = usePrefs();
  const w = themeWords[lang];
  const fw = w.filters;
  const reduced = useReducedMotion() ?? false;
  const { value: state, state: known } = useKind("themes");
  const [buying, setBuying] = useState<ThemeInfo | null>(null);
  const [previewing, setPreviewing] = useState<ThemeInfo | null>(null);
  /* the theme being bought as the store's list has it now (its price and name follow Diwan while the checkout is open);
     once the server answered "price-changed", its price is the server's, even if the list could not be asked again */
  const [serverPriced, setServerPriced] = useState(false);
  const listed = buying ? findTheme(buying.id) ?? buying : null;
  const buyingNow = listed && buying ? (serverPriced ? { ...listed, price: buying.price } : listed) : null;
  /* the list Bastah's staff run from Diwan (what is in the store, its order and prices), and the free designs */
  useCatalog();
  usePublicSettings();
  /* his CliQ transfer for a paid theme, waiting for staff or answered (ThemePayPanel.tsx) */
  const pay = useThemePay();
  const c = themePayWords(lang);
  const request = pay.state.is === "ready" ? pay.state.info.request : null;
  const waits = waitingTheme(pay);

  usePageTitle(`${brandName(lang)} | ${w.store.title}`);
  /* the undo of "Use it now" goes when the page closes */
  useEffect(() => () => dropUndos(THEME_UNDOS), []);
  /* The themes are drawn once this browser has the theme store's list (its saved copy, or the server's answer), so the page
     never shows a theme staff took out, or an old price, for a moment, and its first draw is the server's (the server can't
     know the list in this browser). With no answer at all (no server), the code's own list is shown. */
  const [mounted, setMounted] = useState(false);
  const [settled, setSettled] = useState(false);
  useEffect(() => {
    setMounted(true);
    void refreshCatalog().then(() => setSettled(true));
  }, []);
  const ready = settled || (mounted && catalogKnown());

  /* the filter and the sort, read from the address when the page opens and when Back or Forward moves in it; a change is
     written back into the address in place (no new history step for each tick) */
  const [filters, setFilters] = useState<ThemeFilters>(NO_FILTERS);
  useEffect(() => {
    const read = () => setFilters(filtersFrom(new URLSearchParams(window.location.search)));
    read();
    window.addEventListener("popstate", read);
    return () => window.removeEventListener("popstate", read);
  }, []);
  const setAndKeep = (f: ThemeFilters) => {
    setFilters(f);
    const q = writeFilters(new URLSearchParams(window.location.search), f).toString();
    window.history.replaceState(window.history.state, "", `${window.location.pathname}${q ? `?${q}` : ""}`);
  };
  const clear = () => setAndKeep({ ...NO_FILTERS, sort: filters.sort });
  const [drawer, setDrawer] = useState(false);
  /* the side column folded away on a wide screen: kept for his account, and shown as he pressed it at once */
  const folded = useKind("themeFilters");
  const [pressed, setPressed] = useState<boolean | null>(null);
  const hidden = pressed ?? folded.value.hidden;
  /* motion only once it is known, so a folded column never slides shut on opening */
  const [hideKnown, setHideKnown] = useState(false);
  useEffect(() => {
    if (folded.state !== "ready") return;
    const r = requestAnimationFrame(() => setHideKnown(true));
    return () => cancelAnimationFrame(r);
  }, [folded.state]);
  const toggleColumn = () => {
    const next = !hidden;
    setPressed(next);
    /* not kept: the choice lasts until the page is left */
    void change("themeFilters", { ...folded.value, hidden: !next }, { ...folded.value, hidden: next });
  };

  /* every theme in the store with what the filter and sort ask about it; a free design (Mada) is every merchant's already */
  const all = ready
    ? storeThemes().map((t) => {
        const free = isFreeTheme(t.id);
        return { theme: t, free, price: t.price, owned: free || state.owned.some((o) => o.id === t.id), releasedAt: themeReleasedAt(t.id) };
      })
    : [];
  const shown = applyFilters(all, filters);
  const picked = pickedCount(filters);

  /* Opened from the designer on one theme (?theme=lamma): that theme is brought into view and marked for a moment */
  const [focus, setFocus] = useState("");
  useEffect(() => {
    if (!ready) return;
    const id = themeFromAddress(new URLSearchParams(window.location.search).get("theme"));
    if (!id) return;
    setFocus(id);
    const t1 = window.setTimeout(() => document.getElementById(`theme-${id}`)?.scrollIntoView({ behavior: "smooth", block: "start" }), 250);
    const t2 = window.setTimeout(() => setFocus(""), 4000);
    return () => {
      window.clearTimeout(t1);
      window.clearTimeout(t2);
    };
  }, [ready]);

  const buy = (t: ThemeInfo) => {
    setServerPriced(false);
    setBuying(t);
  };
  /* the server's price is not the one shown: the list is asked again so every card shows it, and the checkout stays open
     at the server's price */
  const reprice = async (id: string, price: number) => {
    await refreshCatalog(true);
    const now = findTheme(id);
    if (!now) return;
    setBuying({ ...now, price });
    setServerPriced(true);
  };
  /* Opened on a theme's checkout (?theme=lamma&pay=1: the bell and the email about a transfer that was not confirmed); the
     mark leaves the address, so a reload does not open it again. Opened from the bell on this same page too: the address
     is followed, and changed with no state of the browser's own, or Next would not hear that the mark left it */
  useSearchParams();
  useEffect(() => {
    if (!ready || known !== "ready" || pay.state.is === "loading") return;
    const url = new URL(window.location.href);
    if (!url.searchParams.has("pay")) return;
    url.searchParams.delete("pay");
    window.history.replaceState(null, "", url);
    const row = all.find((x) => x.theme.id === themeFromAddress(url.searchParams.get("theme")));
    if (row && !row.owned && row.price > 0) buy(row.theme);
  });
  /* a card's one button: bought (or free) themes lead to My themes (the pale button with an arrow that steps forward on
     hover), the others to the checkout (the Lavender button with a bag that hops on hover; the price is on the picture's
     tag). Both catch a soft light sweeping across once on hover. */
  const action = (t: ThemeInfo, owned: boolean, cls: string, withPrice = false) =>
    owned ? (
      <Link href={`/themes/mine#theme-${t.id}`} className={`${ownedBtn} ${cls}`}>
        <span aria-hidden className={shine} />
        {w.store.goMine}
        <ArrowIcon />
      </Link>
    ) : waits?.theme === t.id ? (
      <button type="button" onClick={() => buy(t)} aria-label={`${c.see}: ${t.name[lang]}`} className={`${ownedBtn} ${cls}`}>
        <span aria-hidden className={shine} />
        {c.see}
        <ArrowIcon />
      </button>
    ) : (
      <button type="button" onClick={() => buy(t)} aria-label={`${t.price > 0 ? w.store.buy : w.checkout.getFree}: ${t.name[lang]}`} className={`${buyBtn} ${cls}`}>
        <span aria-hidden className={shine} />
        <BagIcon />
        {t.price > 0 ? w.store.buy : w.checkout.getFree}
        {withPrice && t.price > 0 && (
          <>
            {" · "}
            <span dir="auto" className="[unicode-bidi:isolate]">{priceText(t.price, lang, w.store.free)}</span>
          </>
        )}
      </button>
    );
  const previewRow = previewing ? all.find((x) => x.theme.id === previewing.id) : undefined;

  const filterColumn = <FilterColumn items={all} filters={filters} onChange={setAndKeep} onClear={clear} />;

  return (
    <div className="dash min-h-screen bg-page">
      <DashboardBar active="store" subtabs={[w.store.title]} activeSub={0} />

      <main data-lang-fade className="mx-auto max-w-[1280px] px-5 py-8 md:px-10">
        <ThemesHead icon="roller" chip={w.store.title} title={w.store.head} lang={lang} />
        {ready && (
          <ThemePayNotice
            lang={lang}
            request={request}
            listed={all.some((x) => x.theme.id === request?.theme && !x.owned)}
            onOpen={() => {
              const t = findTheme(request?.theme);
              if (t) buy(t);
            }}
          />
        )}

        {/* the filter at the side (the right in Arabic), the themes beside it */}
        {/* the filter column sits on the far side, away from the dashboard's menu (owner, 18 Dec 2026) */}
        <div className="lg:flex lg:flex-row-reverse lg:items-start">
          <motion.aside
            aria-label={fw.title}
            aria-hidden={hidden || undefined}
            inert={hidden || undefined}
            className="hidden shrink-0 overflow-hidden lg:block"
            initial={false}
            animate={{ width: hidden ? 0 : 248, marginInlineStart: hidden ? 0 : 36, opacity: hidden ? 0 : 1 }}
            /* the width changes at once and only the column fades: a width growing over 0.45 s resized every card on each frame,
               so the themes' pictures kept zooming (owner, 19 Dec 2026); the cards slide to their new places instead */
            transition={reduced || !hideKnown ? { duration: 0 } : { duration: 0.3, ease: EASE, width: { duration: 0 }, marginInlineStart: { duration: 0 } }}
          >
            <div className="w-[248px]">{ready ? filterColumn : <div aria-hidden className="skeleton h-[180px] rounded-[20px]" />}</div>
          </motion.aside>

          <section aria-label={w.store.title} className="min-w-0 flex-1">
            {/* the filter's button (the count is under the cards; no sort: owner, 18 Dec 2026), on a wide screen at the end of
                the row, the side the filter column folds out on (owner, 19 Dec 2026) */}
            <div className="mb-5 flex flex-wrap items-center gap-x-3 gap-y-3 lg:justify-end">
              {/* a wide screen: the panel button folds the column away and back */}
              <button type="button" onClick={toggleColumn} aria-expanded={!hidden} aria-label={hidden ? fw.show : fw.hide} title={hidden ? fw.show : fw.hide} className={`relative hidden h-10 w-10 shrink-0 place-items-center rounded-[14px] border text-fg transition duration-300 hover:-translate-y-px hover:border-brand-2 hover:bg-dk-tint hover:shadow-[0_8px_18px_-10px_rgb(var(--lavender))] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary motion-reduce:transition-none motion-reduce:hover:translate-y-0 lg:grid ${hidden ? "border-dk-line bg-card" : "border-brand-2 bg-dk-tint"}`}>
                <PanelIcon open={!hidden} reduced={reduced} />
                {hidden && picked > 0 && <span aria-hidden className="absolute -end-1 -top-1 grid h-[18px] min-w-[18px] place-items-center rounded-full bg-ink px-1 text-[10.5px] font-bold text-onink">{picked}</span>}
              </button>
              {/* a phone or tablet: the Filters button opens the drawer */}
              <button type="button" onClick={() => setDrawer(true)} className={`${btnGhost} px-4 py-2.5 text-sm lg:hidden`}>
                <DkIcon name="funnel" size={20} />
                {fw.open}
                {picked > 0 && <span className="grid h-5 min-w-5 place-items-center rounded-full bg-ink px-1.5 text-[11.5px] font-bold text-onink">{picked}</span>}
              </button>
            </div>

            {/* the themes in the store now (Diwan: live) that pass the filter, in the chosen order: two a row on a phone,
                then as many 300px-wide cards as fit (bigger: owner, 18 Dec 2026) (three beside the filter, four when it is folded away) */}
            <div className="grid grid-cols-2 gap-x-3 gap-y-6 sm:gap-x-8 sm:gap-y-10 sm:[grid-template-columns:repeat(auto-fill,minmax(300px,1fr))]">
              {/* (on a phone in the cards' own shape, the one its loading screen shows) */}
              {!ready && [0, 1, 2, 3].map((i) => <ThemeCardShape key={i} />)}
              {!ready && [0, 1, 2].map((i) => <div key={i} aria-hidden className={`skeleton h-[300px] rounded-[22px] border max-md:hidden ${line}`} />)}
              <AnimatePresence mode="popLayout" initial={false}>
                {shown.map(({ theme: t, free, owned }, i) => (
                  <motion.article
                    key={t.id}
                    id={`theme-${t.id}`}
                    /* "position": a card slides to its new place when the filter folds or a filter hides others, but is never
                       stretched to its new size (a size animation scaled the theme's picture: "zooming and changing", owner 19 Dec 2026) */
                    layout={reduced ? false : "position"}
                    /* the cards fade up one after another when the page opens, 0.06s apart; the filter fades them in and out */
                    initial={reduced ? false : { opacity: 0, y: 12 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={reduced ? undefined : { opacity: 0, scale: 0.97, transition: { duration: 0.25, ease: EASE } }}
                    transition={{ duration: 0.5, delay: i * 0.06, ease: EASE, layout: { duration: 0.45, ease: EASE } }}
                    className="flex min-w-0 scroll-mt-24"
                  >
                    {/* the card, like the owner's reference (Shopify's theme store, 18 Dec 2026): a big tall picture with no frame
                        around the card, then the name and the price under it, then «معاينة» and the main button. Hovering the
                        picture darkens it a little and shows «معاينة», so it reads as "press to preview". */}
                    <div className="group/card flex min-w-0 flex-1 flex-col">
                      <div className={`relative overflow-hidden rounded-[18px] border bg-card transition duration-300 group-hover/card:shadow-[0_18px_40px_-22px_rgb(var(--dark)/.45)] motion-reduce:transition-none ${focus === t.id ? "border-primary shadow-[0_0_0_2px_rgb(var(--primary)/.35)]" : line}`}>
                        <ThemePreview theme={t} height="auto" still onOpen={() => setPreviewing(t)} label={w.store.preview} noHint className="!h-[220px] !rounded-none sm:!h-[440px]" />
                        <span aria-hidden className="pointer-events-none absolute inset-0 z-[2] grid place-items-center bg-fg/0 opacity-0 transition duration-300 group-hover/card:bg-fg/20 group-hover/card:opacity-100 motion-reduce:transition-none">
                          <span className="inline-flex translate-y-1 items-center gap-2 rounded-full bg-card px-4 py-2 text-[14px] font-bold text-fg shadow-[0_10px_24px_-8px_rgb(var(--dark)/.5)] transition duration-300 group-hover/card:translate-y-0 motion-reduce:transition-none">
                            <TwoTone name="eye" size={18} />
                            {w.store.preview}
                          </span>
                        </span>
                      </div>

                      <div className="flex flex-1 flex-col pt-3">
                        <h2 className="min-w-0 break-words text-[16px] font-bold leading-snug sm:text-[19px]">{t.name[lang]}</h2>
                        <div className="mt-1 flex flex-wrap items-center gap-2">
                          {owned ? (
                            <span className="inline-flex items-center gap-1 text-[14px] font-semibold text-dk-good sm:text-[16px]">
                              <TwoTone name="check" size={16} />
                              {free ? w.store.free : w.store.ownedShort}
                            </span>
                          ) : (
                            <span dir="auto" className="text-[14px] text-muted [unicode-bidi:isolate] sm:text-[16px]">{priceText(t.price, lang, w.store.free)}</span>
                          )}
                          {!owned && waits?.theme === t.id && <span className="rounded-full bg-amber-500/15 px-2 py-0.5 text-[11.5px] font-semibold text-amber-800">{c.waiting}</span>}
                          {isFeatured(t.id) && <span className="rounded-full border border-control px-2 py-0.5 text-[11.5px] font-semibold text-muted">{w.store.featured}</span>}
                        </div>
                        {!owned && waits?.theme === t.id && <p className="mt-1 text-[12px] leading-snug text-muted">{c.soonNote}</p>}
                        {/* on a phone two cards share the row: the preview is its eye alone, so both buttons stand side by side */}
                        <div className="mt-auto flex gap-2 pt-3 max-sm:gap-1.5">
                          <button
                            type="button"
                            onClick={() => setPreviewing(t)}
                            aria-label={`${w.store.preview}: ${t.name[lang]}`}
                            className={`${btnGhost} h-11 shrink-0 gap-1.5 px-3 text-[13.5px] max-sm:w-[44px] max-sm:px-0 sm:px-4`}
                          >
                            <TwoTone name="eye" size={18} />
                            <span className="max-sm:hidden">{w.store.preview}</span>
                          </button>
                          <div className="min-w-0 flex-1">{action(t, owned, "h-11 w-full px-2 text-[13.5px] max-sm:whitespace-normal max-sm:px-1 max-sm:text-[13px] max-sm:leading-tight max-sm:[&>svg]:hidden sm:px-3")}</div>
                        </div>
                      </div>
                    </div>
                  </motion.article>
                ))}
              </AnimatePresence>
            </div>
            {/* how many themes show, under the cards (owner, 18 Dec 2026: below, not on top) */}
            {ready && shown.length > 0 && (
              <p role="status" className="mt-5 text-center text-[14px] text-muted">
                <span dir="ltr" className="[unicode-bidi:isolate]">1-{shown.length}</span> {fw.of} {shown.length} {fw.themes(shown.length)}
              </p>
            )}

            {/* nothing passes the filter: the app's one empty card, with a way back to every theme */}
            {ready && !shown.length && (
              <EmptyState live icon="themestore" title={fw.emptyTitle} hint={picked ? fw.emptyHint : undefined} action={picked ? { label: fw.clearAll, onClick: clear } : null} />
            )}

            {/* between two thin lines across the page */}
            <p className="mt-[30px] flex items-center gap-3.5 text-[13px] text-muted before:h-px before:flex-1 before:bg-dk-line before:content-[''] after:h-px after:flex-1 after:bg-dk-line after:content-['']">{w.store.more}</p>
          </section>
        </div>
      </main>

      {/* on a phone or tablet the same filter opens in the side drawer */}
      <Drawer
        open={drawer}
        onClose={() => setDrawer(false)}
        icon="funnel"
        title={fw.title}
        footerClassName="!justify-between"
        footer={
          <>
            <button type="button" onClick={clear} disabled={!picked} className={`${btnGhost} h-12 px-5 text-sm disabled:opacity-40`}>{fw.clearAll}</button>
            <button type="button" onClick={() => setDrawer(false)} className={`${btnInk} h-12 flex-1 px-5 text-sm`}>{fw.showN(shown.length)}</button>
          </>
        }
      >
        <FilterColumn items={all} filters={filters} onChange={setAndKeep} onClear={clear} inDrawer />
      </Drawer>

      {/* the preview window carries what the short card leaves out: its line, its description, what is inside, the button */}
      {previewing && (
        <PreviewWindow
          theme={previewing}
          onClose={() => setPreviewing(null)}
          details={
            <div className="flex flex-col">
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="me-1 text-[22px] font-bold leading-[1.2]">{previewing.name[lang]}</h2>
                {isFeatured(previewing.id) && (
                  <span className={pillFeatured}>
                    <StarIcon size={12} />
                    {w.store.featured}
                  </span>
                )}
                {previewing.tags.map((x) => (
                  <span key={x.en} className={pillSoft}>{x[lang]}</span>
                ))}
              </div>
              <p className="mb-1.5 mt-3 text-[15px] font-semibold leading-normal">{previewing.tagline[lang]}</p>
              <p className="text-[13.5px] leading-[1.8] text-muted">{previewing.about[lang]}</p>
              {previewing.features.length > 0 && (
                <>
                  <h3 className="mb-2.5 mt-5 text-[13px] font-bold">{w.store.inside}</h3>
                  <ul className="grid gap-y-[9px]">
                    {previewing.features.map((f) => (
                      <li key={f.en} className="flex items-start gap-[9px] text-[13px] leading-[1.55]">
                        <TwoTone name="check" size={20} />
                        <span>{f[lang]}</span>
                      </li>
                    ))}
                  </ul>
                </>
              )}
              <p className="mt-4 flex items-start gap-[7px] text-xs leading-[1.6] text-muted">
                <TwoTone name="info" size={20} className="-mt-px" />
                <span className="pt-0.5">{w.store.photosNote}</span>
              </p>
              {previewRow && (
                /* on a phone it stays at the foot of the words, which scroll under it */
                <div className="mt-5 grid gap-2.5 max-sm:sticky max-sm:bottom-0 max-sm:-mx-4 max-sm:mt-3 max-sm:bg-card max-sm:px-4 max-sm:py-3">
                  {previewRow.owned && (
                    <span className="inline-flex items-center justify-center gap-[7px] rounded-full bg-dk-good-tint px-4 py-2.5 text-[13px] font-semibold text-dk-good">
                      <TwoTone name="check" size={20} />
                      {previewRow.free ? w.store.freeOwned : w.store.owned}
                    </span>
                  )}
                  {previewRow.owned ? (
                    action(previewing, true, "h-12 px-[22px] text-sm")
                  ) : waits?.theme === previewing.id ? (
                    <>
                      <p className="text-center text-[12.5px] leading-relaxed text-muted"><b className="block text-[13px] text-fg">{c.waiting}</b>{c.soonNote}</p>
                      <button type="button" onClick={() => { const t = previewing; setPreviewing(null); buy(t); }} className={`${ownedBtn} h-12 px-[22px] text-sm`}>
                        <span aria-hidden className={shine} />
                        {c.see}
                        <ArrowIcon />
                      </button>
                    </>
                  ) : (
                    <button type="button" onClick={() => { const t = previewing; setPreviewing(null); buy(t); }} className={`${buyBtn} h-12 px-[22px] text-sm`}>
                      <span aria-hidden className={shine} />
                      <BagIcon />
                      {previewing.price > 0 ? <>{w.store.buy} · <span dir="auto" className="[unicode-bidi:isolate]">{priceText(previewing.price, lang, w.store.free)}</span></> : w.checkout.getFree}
                    </button>
                  )}
                </div>
              )}
            </div>
          }
        />
      )}

      <AnimatePresence>
        {buyingNow && (
          <Checkout
            key="checkout"
            theme={buyingNow}
            onClose={() => setBuying(null)}
            pay={pay}
            onPrice={(price) => void reprice(buyingNow.id, price)}
            onGone={() => void refreshCatalog(true)}
            onSee={(id) => {
              const t = findTheme(id);
              if (t) buy(t);
            }}
            onDone={async () => {
              const r = await buyTheme(buyingNow);
              if (r.ok) return null;
              /* staff gave it a price since this page got the theme store's list: the checkout now asks for the payment */
              if (r.why === "price-changed") {
                await reprice(buyingNow.id, r.price);
                return "price-changed";
              }
              /* staff took it out of the store in Diwan since the page asked: the list is asked again so its card goes */
              if (r.why === "gone") await refreshCatalog(true);
              /* the browser is signed in to another account now: the tab is already leaving (themes.ts buyTheme) */
              return r.why === "other-account" || r.why === "failed" ? { said: r.said } : r.why;
            }}
          />
        )}
      </AnimatePresence>
    </div>
  );
}

/** The panel button's icon: a window with a Lavender-tint side panel and a chevron. Open, the panel is drawn and the
    chevron points to fold it; pressed, the panel slides shut into the edge and the chevron turns to bring it back. Drawn
    for left to right and mirrored in Arabic, where the column is on the right. */
function PanelIcon({ open, reduced }: { open: boolean; reduced: boolean }) {
  const t = reduced ? { duration: 0 } : { duration: 0.45, ease: EASE };
  return (
    <svg viewBox="0 0 24 24" width={20} height={20} fill="none" stroke="var(--icon-line)" strokeWidth={1.5} strokeLinecap="round" strokeLinejoin="round" aria-hidden className="rtl:-scale-x-100">
      <defs>
        <clipPath id="theme-panel-clip">
          <rect x="3" y="4" width="18" height="16" rx="3" />
        </clipPath>
      </defs>
      <g clipPath="url(#theme-panel-clip)">
        <motion.rect x="3" y="4" height="16" fill="var(--icon-tint)" stroke="none" initial={false} animate={{ width: open ? 6 : 0 }} transition={t} />
      </g>
      <motion.path initial={false} animate={{ d: open ? "M9 4V20" : "M3 4V20", opacity: open ? 1 : 0 }} transition={t} />
      <rect x="3" y="4" width="18" height="16" rx="3" />
      <motion.path d="M16.5 9.5L14 12L16.5 14.5" initial={false} animate={{ rotate: open ? 0 : 180 }} style={{ originX: 0.5, originY: 0.5 }} transition={t} />
    </svg>
  );
}

/* ---------------- the card's small icons ---------------- */

/* Drawn here for the card (two-tone where they stand on white or Lavender: a Dark outline over one Lavender-tint shape,
   no tile; the arrow and the star are one colour, the words' own) */
const ic = { viewBox: "0 0 24 24", fill: "none", strokeWidth: 1.6, strokeLinecap: "round" as const, strokeLinejoin: "round" as const, "aria-hidden": true };

/** Buy's bag: it hops up a little when the button is hovered */
function BagIcon() {
  return (
    <svg {...ic} width={18} height={18} stroke="var(--icon-line)" className="shrink-0 transition-transform duration-300 ease-[cubic-bezier(.34,1.56,.64,1)] group-hover/buy:-translate-y-[2px] group-hover/buy:-rotate-6 motion-reduce:transition-none">
      <path d="M5.2 8.5H18.8L18 19.2C17.9 20.8 16.6 22 15 22H9C7.4 22 6.1 20.8 6 19.2L5.2 8.5Z" fill="var(--icon-tint)" />
      <path d="M9 11V6.5C9 4.6 10.3 3 12 3C13.7 3 15 4.6 15 6.5V11" />
    </svg>
  );
}

/** "Go to My themes"'s arrow: it steps forward on hover (mirrored in Arabic, where forward is to the left) */
function ArrowIcon() {
  return (
    <svg {...ic} width={17} height={17} stroke="currentColor" strokeWidth={1.9} className="shrink-0 transition-transform duration-300 max-[379px]:hidden group-hover/buy:translate-x-[3px] rtl:-scale-x-100 rtl:group-hover/buy:-translate-x-[3px] motion-reduce:transition-none">
      <path d="M5 12H19M13 6L19 12L13 18" />
    </svg>
  );
}

/** The Featured label's star, filled in the words' colour (Dark on the Lavender label) */
function StarIcon({ size = 11 }: { size?: number }) {
  return (
    <svg viewBox="0 0 24 24" width={size} height={size} fill="currentColor" aria-hidden className="shrink-0">
      <path d={KL.star[0]} />
    </svg>
  );
}

/* ---------------- the filter column ---------------- */

type Row = FilterItem & { theme: ThemeInfo };

/** The filter: one group, Price (Free / Paid, each saying how many themes it has), folding open and closed. "Clear"
    takes the pick away; in the phone's drawer its title and the footer's button already say both. */
function FilterColumn({ items, filters: f, onChange, onClear, inDrawer = false }: { items: Row[]; filters: ThemeFilters; onChange: (f: ThemeFilters) => void; onClear: () => void; inDrawer?: boolean }) {
  const { lang } = usePrefs();
  const fw = themeWords[lang].filters;
  return (
    <div>
      <div className={`flex min-h-10 items-center justify-between gap-3 pb-2 ${inDrawer ? "hidden" : ""}`}>
        <h2 className="text-[17px] font-bold">{fw.title}</h2>
        {pickedCount(f) > 0 && (
          <button type="button" onClick={onClear} className="rounded text-sm font-semibold text-primary underline-offset-4 hover:underline focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary">
            {fw.clear}
          </button>
        )}
      </div>
      <FilterFold title={fw.price}>
        {PRICE_KEYS.map((k) => (
          <FilterOption
            key={k}
            label={k === "free" ? fw.free : fw.paid}
            count={countOf(items, k)}
            checked={f.price.includes(k)}
            onChange={(on) => onChange({ ...f, price: PRICE_KEYS.filter((x) => (x === k ? on : f.price.includes(x))) })}
          />
        ))}
      </FilterFold>
    </div>
  );
}

/** One group: its title folds it open and closed (the chevron turns), its options slide down under it */
function FilterFold({ title, children }: { title: string; children: React.ReactNode }) {
  const reduced = useReducedMotion() ?? false;
  const [open, setOpen] = useState(true);
  const id = useId();
  return (
    <div className="border-t border-dk-line py-1">
      <button type="button" aria-expanded={open} aria-controls={id} onClick={() => setOpen(!open)} className="flex w-full items-center justify-between gap-3 rounded-lg py-3 text-start text-[15px] font-semibold focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary">
        {title}
        <DkIcon name="chev" size={18} plain className={`transition-transform duration-300 ${open ? "rotate-180" : ""}`} />
      </button>
      <AnimatePresence initial={false}>
        {open && (
          <motion.div
            id={id}
            role="group"
            aria-label={title}
            initial={reduced ? false : { height: 0, opacity: 0 }}
            animate={{ height: "auto", opacity: 1 }}
            exit={reduced ? undefined : { height: 0, opacity: 0 }}
            transition={{ duration: 0.35, ease: EASE }}
            className="overflow-hidden"
          >
            <div className="grid gap-0.5 pb-3">{children}</div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

/** One option: a tick box, its words and how many themes it would show */
function FilterOption({ label, count, checked, onChange }: { label: string; count: number; checked: boolean; onChange: (on: boolean) => void }) {
  return (
    <label className="flex cursor-pointer items-center gap-3 rounded-lg py-1.5 text-[14px] transition-colors hover:text-primary">
      <input type="checkbox" checked={checked} onChange={(e) => onChange(e.target.checked)} className="h-[18px] w-[18px] shrink-0 cursor-pointer accent-[rgb(var(--primary))]" />
      <span className="min-w-0 flex-1">{label}</span>
      <span className="text-[13px] tabular-nums text-muted">{count}</span>
    </label>
  );
}

/** The payment window: a 520px panel that slides in from the side away from the sidebar over a dimmed, softly blurred page
    (the mock-up's drawer). Esc, the × or a click on the dimmed page closes it, except while paying. */
function SidePanel({ children, onClose, label }: { children: React.ReactNode; onClose: () => void; label: string }) {
  const { lang } = usePrefs();
  const reduced = useReducedMotion() ?? false;
  const panel = useRef<HTMLDivElement>(null);
  const shut = useRef(onClose);
  shut.current = onClose;
  useEffect(() => {
    const before = document.activeElement as HTMLElement | null;
    panel.current?.querySelector<HTMLElement>("[data-close]")?.focus({ preventScroll: true });
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && shut.current();
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("keydown", onKey);
      before?.focus?.({ preventScroll: true });
    };
  }, []);
  /* it comes in from the page's end side: the right in English, the left in Arabic */
  const away = lang === "ar" ? "-105%" : "105%";
  return (
    <>
      <motion.div
        aria-hidden
        className="fixed inset-0 z-[70] bg-[rgb(var(--dark)/.4)] backdrop-blur-[2px]"
        onMouseDown={onClose}
        initial={reduced ? false : { opacity: 0 }}
        animate={{ opacity: 1 }}
        exit={reduced ? undefined : { opacity: 0 }}
        transition={{ duration: 0.35, ease: EASE }}
      />
      <motion.div
        ref={panel}
        role="dialog"
        aria-modal="true"
        aria-label={label}
        className={`dash fixed inset-y-0 end-0 z-[71] flex w-[min(520px,94vw)] flex-col bg-card text-fg ${shadowLg}`}
        initial={reduced ? false : { x: away }}
        animate={{ x: 0 }}
        exit={reduced ? undefined : { x: away }}
        transition={{ duration: 0.5, ease: EASE }}
      >
        {children}
      </motion.div>
    </>
  );
}

type Refusal = "price-changed" | "gone" | { said: Said };

type CheckoutProps = {
  theme: ThemeInfo;
  pay: ThemePaying;
  onClose: () => void;
  /** takes a free theme; null: it is his */
  onDone: () => Promise<Refusal | null>;
  onPrice: (price: number) => void;
  onGone: () => void;
  onSee: (theme: string) => void;
};

/* The checkout. A free theme is taken at once; one that costs something is paid for by CliQ (ThemePayPanel.tsx), and is his when
   staff confirm the transfer, here too if the checkout is open. Its last step puts the theme on the store ("Use it now", as
   "Use this theme" in My themes does: themeUse.ts), then says what comes next. */
function Checkout({ theme, pay, onClose, onDone, onPrice, onGone, onSee }: CheckoutProps) {
  const { lang } = usePrefs();
  const w = themeWords[lang];
  const reduced = useReducedMotion() ?? false;
  /* "Send another request": the id of the one that waits, while the form is open to replace it */
  const [another, setAnother] = useState<string | null>(null);
  const { free, form, replaced } = themeCheckout(pay.state, theme.id, theme.price, another);
  /* the transfer's receipt, its number as he types it, and his request on its way (ThemePayPanel.tsx) */
  const up = useReceipt(lang, pay.local);
  const [typed, setTyped] = useState("");
  const [sending, setSending] = useState(false);
  const [owned, setOwned] = useState(false);
  const request = pay.state.is === "ready" ? pay.state.info.request : null;
  if (another !== null && pay.state.is === "ready" && !replaced) {
    /* answered meanwhile, or replaced from another tab. Refused: what he typed is what he sends now. */
    setAnother(null);
    if (request?.status !== "refused") {
      setTyped("");
      up.set(null);
    }
  }
  const turn = (to: ThemeRequest | null) => {
    setTyped("");
    /* the same transfer, usually with a wrong number: its receipt stays */
    up.set(to?.receipt ?? null);
    setAnother(to?.id ?? null);
  };
  const [taking, setStep] = useState<"pick" | "paying" | "done">("pick");
  const step = owned || (request?.status === "received" && request.theme === theme.id) ? "done" : taking;
  const [refused, setRefused] = useState<Refusal | null>(null);
  /* "Use it now": on its way, on the store, or in the designer's draft (the store is not live yet); `unused`: why it was
     not kept */
  const [used, setUsed] = useState<"" | "going" | "applied" | "appliedDraft">("");
  const [unused, setUnused] = useMsg(lang);
  const router = useRouter();
  /* "Customize it" takes the place of "Use it now" at once: the second press of a double click is not for it */
  const putAt = useRef(0);
  const customize = () => {
    if (performance.now() - putAt.current < 700) return;
    /* the designer opens in a new tab, as from My themes; a browser that blocks it gets it in this one */
    if (!openDesigner()) router.push(DESIGNER_PATH);
  };
  const putOn = async () => {
    setUsed("going");
    setUnused("");
    const r = await putThemeOn(theme, lang, () => setUsed(""));
    putAt.current = performance.now();
    if (typeof r === "string") return setUsed(r === "held" ? "" : r);
    setUsed("");
    setUnused((l) => r.result === "refused" ? themeWords[l].mine.failed : notKept[l][r.result]);
  };
  const on = used === "applied" || used === "appliedDraft";
  /* his store at its address; with no account or in the tour, as customers would see it (as the profile menu does) */
  const slug = loadSetup()?.slug;
  const storeHref = onServer() && slug ? storeUrl(slug) : "/store";
  const title = free ? w.checkout.titleFree : w.checkout.title;

  const take = () => {
    setStep("paying");
    setRefused(null);
    setTimeout(async () => {
      /* "done" only when the purchase went through; otherwise back to choosing, with the reason */
      const why = await onDone();
      setRefused(why);
      setStep(why ? "pick" : "done");
    }, 1200);
  };
  /* nothing leaves the page before the theme, or the request, has its answer; a receipt or a number not sent is asked about,
     while its box is there: a request that waits may be that number, sent though its answer was lost */
  const leave = useLeaveGuard(form && !pay.local && step !== "done" && (typed.trim() !== "" || up.busy || (up.receipt !== null && up.receipt.id !== replaced?.receipt?.id)), step === "paying" || sending || used === "going", THEME_PAY_LEAVE);
  const close = step === "paying" ? () => {} : () => leave(onClose);
  /* the theme: its picture, its name and its line */
  const tile = (
    <div className="flex items-center gap-3.5 rounded-[18px] border border-dk-line p-2.5">
      <ThemePreview theme={theme} height={92} still className="!w-[92px] shrink-0 !rounded-[14px]" />
      <div className="min-w-0">
        <b className="block text-base font-bold">{theme.name[lang]}</b>
        <small className="text-[12.5px] leading-normal text-muted">{theme.tagline[lang]}</small>
      </div>
    </div>
  );

  return (
    <SidePanel onClose={close} label={title}>
      <header className="flex items-center gap-2.5 border-b border-dk-line px-[22px] py-[18px]">
        <TwoTone name="palette" size={22} />
        <div className="min-w-0">
          <b className="block text-[17px] font-bold leading-snug">{title}</b>
          <small className="text-[12.5px] text-muted">{w.store.title}</small>
        </div>
        <button type="button" data-close onClick={close} disabled={step === "paying"} aria-label={w.checkout.close} title={w.checkout.close} className={`${roundBtn} ms-auto disabled:opacity-40`}>
          <Glyph name="x" size={18} />
        </button>
      </header>

      {step === "done" ? (
        <>
          <div className="flex-1 overflow-auto px-[22px] py-5">
            <div className="px-2 pb-2.5 pt-9 text-center">
              {/* the tick circle pops in and its tick draws itself */}
              <motion.span className="mx-auto mb-[18px] grid h-12 w-12 place-items-center" initial={reduced ? false : { scale: 0.4, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} transition={{ duration: 0.6, ease: SPRING }}>
                <svg viewBox="0 0 24 24" width="48" height="48" fill="none" stroke="var(--icon-line)" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
                  <path d={KL.check[0]} fill="var(--icon-tint)" stroke="none" />
                  <path d={KL.check[0]} />
                  <motion.path d={KL.check[1]} initial={reduced ? false : { pathLength: 0 }} animate={{ pathLength: 1 }} transition={{ duration: 0.5, delay: 0.35, ease: EASE }} />
                </svg>
              </motion.span>
              <div role="status">
                <h2 className="text-[22px] font-bold">{on ? w.checkout.usedTitle : w.checkout.doneTitle}</h2>
                <p className="mx-auto mt-2 max-w-[340px] text-[13.5px] leading-[1.7] text-muted">
                  {on ? (used === "applied" ? w.mine.applied : w.mine.appliedDraft) : <><b className="text-fg">{theme.name[lang]}</b> {w.checkout.doneBody}</>}
                </p>
              </div>
              {!on && (
                <ul className="mx-auto mt-5 grid max-w-[340px] gap-2 text-start text-[13.5px] leading-[1.6]">
                  {w.checkout.doneKeeps.map((k) => (
                    <li key={k} className="flex items-start gap-2">
                      <TwoTone name="check" size={20} />
                      <span>{k}</span>
                    </li>
                  ))}
                </ul>
              )}
              {unused && <p role="alert" className="mt-4 text-sm text-dk-bad">{unused}</p>}
            </div>
          </div>
          <footer className="grid gap-2 border-t border-dk-line px-[22px] py-3.5 sm:grid-cols-2">
            {on ? (
              <button type="button" onClick={customize} className={`${btnInk} h-12 px-3 text-sm`}>{w.checkout.customizeNext}</button>
            ) : (
              <button type="button" onClick={() => void putOn()} disabled={used === "going"} className={`${btnInk} h-12 px-3 text-sm`}>{w.checkout.useNow}</button>
            )}
            {/* a store not live yet has nothing to see: the theme is in the designer's draft */}
            {used === "applied" ? (
              <a href={storeHref} target="_blank" rel="noopener noreferrer" className={`${btnGhost} h-12 px-3 text-sm`}>{w.checkout.seeStore}</a>
            ) : (
              <Link href={`/themes/mine#theme-${theme.id}`} className={`${btnGhost} h-12 px-3 text-sm`}>{w.store.goMine}</Link>
            )}
          </footer>
        </>
      ) : !free ? (
        <ThemePay
          lang={lang}
          theme={theme}
          pay={pay}
          tile={tile}
          note={refused === "price-changed" ? w.checkout.priceChanged : undefined}
          typed={typed}
          onType={setTyped}
          up={up}
          onBusy={setSending}
          onPrice={onPrice}
          onGone={onGone}
          onOwned={() => {
            setOwned(true);
            void themeArrived(theme.id);
          }}
          onSee={onSee}
          replaced={replaced}
          onAnother={turn}
          onBack={() => leave(() => turn(null))}
        />
      ) : (
        <>
          <div className="flex-1 overflow-auto px-[22px] py-5">
            {tile}
            {/* it had a price when he opened the checkout, or he sent a transfer for it: he may have paid it */}
            <p className="mt-[22px] text-sm text-muted">{(pay.first.get(theme.id)?.price ?? 0) > 0 || (request?.status === "refused" && request.theme === theme.id) ? themePayWords(lang).nowFree : w.checkout.freeNote}</p>
            {refused && <p role="alert" className="mt-3 text-sm text-dk-bad">{refused === "price-changed" ? w.checkout.priceChanged : refused === "gone" ? w.checkout.gone : whyRefused(lang, refused.said) || w.checkout.failed}</p>}

            <div className="mt-[22px] flex items-center justify-between border-t border-dashed border-dk-line pt-4">
              <span className="text-[13px] text-muted">{w.checkout.total}</span>
              <b dir="auto" className="text-lg font-bold">{priceText(theme.price, lang, w.store.free)}</b>
            </div>
          </div>
          <footer className="flex gap-2 border-t border-dk-line px-[22px] py-3.5">
            <button type="button" onClick={take} disabled={step === "paying"} className={`${btnInk} h-12 flex-1 text-sm disabled:!pointer-events-auto disabled:cursor-wait`}>
              {step === "paying" ? (
                <>
                  <span aria-hidden className="h-4 w-4 animate-spin rounded-full border-2 border-current border-e-transparent" />
                  {w.checkout.paying}
                </>
              ) : (
                w.checkout.getFree
              )}
            </button>
          </footer>
        </>
      )}
    </SidePanel>
  );
}
