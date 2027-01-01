"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { HiddenEmail } from "../HiddenEmail";
import { DkIcon } from "../dash/Icon";
import { DashScrollbars } from "../DashScrollbars";
import { latin } from "../digits";
import { searchMatches } from "../foldText";
import { usePageTitle } from "../pageTitle";
import { LangSwitch, usePrefs } from "../Prefs";
import { NewBadge, useBadges, useNewWords } from "./badges";
import { tell } from "./dialogs";
import { DiwanLogo } from "./DiwanLogo";
import { DIWAN_NAV, NAV_GROUPS, navItemFor, type NavGroup } from "./nav";
import { can, type Role } from "./perms";
import { DraftsBack, forgetDrafts } from "./signInAgain";
import { leaveFirst, releaseLeave } from "../leaveGuard";
import { Empty, send, StaffContext, useT } from "./ui";

export type ShellStaff = { name: string; email: string; role: Role };

/* Diwan's look follows the redesign mock-up (13 Dec 2026): a white page under a
   white sidebar with thin Silver lines, Dark words, and purple only for what is chosen. The sidebar is Overview and three sections,
   the top bar has the trail, search, the bell and «إعلان جديد». */
/** The sign-in page's paper (app/diwan/login): a warm off-white. The console itself is white, as the mock-up. */
export const PAPER = "bg-page";

/** Diwan's frame: the sidebar (only the pages this role may open), the top bar and the page. */
export function DiwanShell({ staff, children }: { staff: ShellStaff; children: React.ReactNode }) {
  const t = useT();
  const { lang } = usePrefs();
  const path = usePathname() ?? "";
  const [open, setOpen] = useState(false);
  const items = DIWAN_NAV.filter((i) => can(staff, i.perm));
  const active = (href: string) => (href === "/diwan" ? path === "/diwan" : path === href || path.startsWith(href + "/"));
  /* the red numbers: what is new to this staff member on each page since they last opened it (components/diwan/badges.tsx) */
  const { counts, seen } = useBadges(path, items);
  const newWords = useNewWords();
  const allNew = items.reduce((sum, i) => sum + ((i.badge && counts[i.badge]) || 0), 0);
  /* the phone menu is a dialog: focus goes into it, Tab stays inside it, Escape closes it, and focus goes back to the
     menu button when it closes (and it closes on any page change) */
  const phoneMenu = useRef<HTMLElement>(null);
  const menuButton = useRef<HTMLButtonElement>(null);
  const wasOpen = useRef(false);
  useEffect(() => {
    if (!open) {
      if (wasOpen.current) menuButton.current?.focus();
      wasOpen.current = false;
      return;
    }
    wasOpen.current = true;
    const box = phoneMenu.current;
    box?.querySelector<HTMLElement>("a[aria-current='page'], a, button")?.focus();
    const keys = (e: KeyboardEvent) => {
      if (e.key === "Escape") return setOpen(false);
      if (e.key !== "Tab" || !box) return;
      const all = [...box.querySelectorAll<HTMLElement>("a[href], button:not([disabled]), input, [tabindex]:not([tabindex='-1'])")];
      if (!all.length) return;
      const first = all[0], last = all[all.length - 1];
      if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
      else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
    };
    window.addEventListener("keydown", keys);
    return () => window.removeEventListener("keydown", keys);
  }, [open]);
  useEffect(() => setOpen(false), [path]);
  /* the tab's title in the staff's language: the page's name (the menu's own words), then « · Diwan», the English word in
     both languages (owner, 29 Dec 2026); Overview, and pages that are not in the menu, keep Diwan's own line
     (usePageTitle puts it back when Next's fixed metadata title lands after it) */
  const here = navItemFor(path);
  const pageName = here && here.href !== "/diwan" ? here : undefined;
  usePageTitle(pageName ? t(`${pageName.en} · Diwan`, `${pageName.ar} · Diwan`) : t("Bastah staff · Diwan", "فريق بسطة · Diwan"));

  const signOut = async () => {
    const r = await send("/api/diwan/auth/logout", "POST");
    /* still signed in on this computer: said, never shown the sign-in page as if it worked (401: signed out already) */
    if (!r.ok && r.status !== 401) return void tell({ title: t("You are still signed in. Check the connection and try again.", "ما زلت مسجّل الدخول. تحقّق من الاتصال وحاول مجددًا.") });
    forgetDrafts();
    releaseLeave();
    window.location.href = "/diwan/login";
  };

  /* The fold button makes the sidebar slim (icons only), to give the page more room. Every visit starts with it open
     (nothing is remembered); it slides only when someone asks for it. */
  const [rail, setRail] = useState(false);
  const railWord = rail ? t("Open the sidebar", "افتح القائمة") : t("Fold the sidebar", "اطوِ القائمة");

  const groups = (Object.keys(NAV_GROUPS) as NavGroup[]).filter((g) => items.some((i) => i.group === g));

  /* The sections open now. Every visit starts with them all closed (owner, 29 Dec 2026): nothing is remembered. */
  const [opened, setOpened] = useState<NavGroup[]>([]);
  const flip = (g: NavGroup) => setOpened((o) => (o.includes(g) ? o.filter((x) => x !== g) : [...o, g]));
  /* ...but the section holding the page he is on opens when he gets there, so the menu shows where he is (audit,
     1 Jan 2027); the others stay as he left them */
  const hereGroup = groups.find((g) => items.some((i) => i.group === g && active(i.href)));
  useEffect(() => {
    if (hereGroup) setOpened((o) => (o.includes(hereGroup) ? o : [...o, hereGroup]));
  }, [path, hereGroup]);

  /* a page in the menu: its two-tone icon and name; the chosen one on the Lavender wash with a thin Lavender bar on the
     sidebar's edge. Slim: the icon only, the name in the tooltip and for screen readers, the red number as a
     dot-sized badge on the icon's corner. */
  const link = (i: (typeof items)[number], slim = false) => {
    const on = active(i.href);
    const n = (i.badge && counts[i.badge]) || 0;
    const label = t(i.en, i.ar);
    const slimLabel = n ? t(`${label}, ${newWords(n)}`, `${label}، ${newWords(n)}`) : label;
    return (
      <Link
        key={i.href}
        href={i.href}
        /* opening the page you are already on (its list) clears its number too */
        onClick={() => i.badge && path === i.href && seen(i.badge)}
        aria-current={on ? "page" : undefined}
        aria-label={slim ? slimLabel : undefined}
        title={slim ? slimLabel : undefined}
        className={`relative flex w-full items-center gap-3 rounded-[10px] text-sm transition-colors duration-[250ms] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary ${
          slim ? "justify-center px-0 py-2" : "px-3 py-2"
        } ${
          on
            ? `bg-dk-tint font-semibold text-dk-brand-ink before:absolute ${i.group && !slim ? "before:-start-8" : "before:-start-4"} before:bottom-2 before:top-2 before:w-[3px] before:rounded-[3px] before:bg-brand before:content-['']`
            : "text-dk-ink-2 hover:bg-dk-soft"
        }`}
      >
        <DkIcon name={i.icon} size={20} />
        {!slim && <span className="min-w-0 flex-1 truncate">{label}</span>}
        <NewBadge n={n} corner={slim} quiet={slim} />
      </Link>
    );
  };

  /* The menu: Overview alone at the top, then each section, a button with its icon and name that opens and closes it, its pages
     set in a little under it. Closed, its name carries the red number of what is new inside, and is purple while the page he is on is inside. Slim:
     the section names go and every icon stays, closed sections too. It scrolls on its own between the logo and the foot when the window is
     short (the padding is the sidebar's, so the chosen page's bar on its edge is not cut off), fading where there is more. */
  const nav = (slim: boolean, id: string) => (
    <MenuScroll at={`${path} ${slim}`} className={`flex min-h-0 flex-1 flex-col gap-[2px] overflow-y-auto overflow-x-hidden pb-3 *:shrink-0 ${slim ? "-mx-3 px-3" : "-mx-4 px-4"}`} label={t("Diwan menu", "قائمة Diwan")}>
      {items.filter((i) => !i.group).map((i) => link(i, slim))}
      {groups.map((g) => {
        const name = t(NAV_GROUPS[g].en, NAV_GROUPS[g].ar);
        const mine = items.filter((i) => i.group === g);
        const shut = !slim && !opened.includes(g);
        return (
          <div key={g} role="group" aria-label={name} className="flex flex-col">
            {slim ? (
              <span aria-hidden className="mx-2 my-2 h-px bg-dk-line" />
            ) : (
              <button
                type="button"
                onClick={() => flip(g)}
                aria-expanded={!shut}
                aria-controls={`${id}-${g}`}
                className={`flex w-full items-center gap-3 rounded-[10px] px-3 py-2 text-sm transition-colors duration-[250ms] hover:bg-dk-soft focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary ${shut && mine.some((i) => active(i.href)) ? "font-semibold text-dk-brand-ink" : "text-dk-ink-2"}`}
              >
                <DkIcon name={NAV_GROUPS[g].icon} size={20} />
                <span className="min-w-0 flex-1 truncate text-start">{name}</span>
                {shut && <NewBadge n={mine.reduce((sum, i) => sum + ((i.badge && counts[i.badge]) || 0), 0)} />}
                <svg aria-hidden viewBox="0 0 24 24" className={`h-4 w-4 shrink-0 transition-transform duration-300 motion-reduce:transition-none ${shut ? "" : "rotate-180"}`} fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
                  <path d="m6 9 6 6 6-6" />
                </svg>
              </button>
            )}
            {/* closed, its pages fold away and can't be reached with the keyboard. The padding leaves room for the chosen
                page's bar and the focus ring, which the fold would cut off. Slim, they are all there at once: MenuScroll
                measures where the chosen one is */}
            <div id={`${id}-${g}`} className={`grid ${slim ? "" : "transition-[grid-template-rows,visibility] duration-300 [transition-timing-function:var(--dk-ease)] motion-reduce:transition-none"} ${shut ? "invisible grid-rows-[0fr]" : "grid-rows-[1fr]"}`}>
              <div className="-mx-4 min-h-0 overflow-hidden px-4">
                <div className={`flex flex-col gap-[2px] py-0.5 ${slim ? "" : "ps-4"}`}>{mine.map((i) => link(i, slim))}</div>
              </div>
            </div>
          </div>
        );
      })}
    </MenuScroll>
  );

  /* the brand at the top of the sidebar, a link to Overview: Diwan's logo (DiwanLogo.tsx), slim: the symbol alone */
  const brand = (slim: boolean) => (
    <Link
      href="/diwan"
      className={`flex shrink-0 items-center rounded-[10px] pb-5 pt-1 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary ${slim ? "justify-center px-0" : "px-2"}`}
    >
      <DiwanLogo symbol={slim} />
    </Link>
  );

  const foldButton = (
    <button
      type="button"
      onClick={() => setRail((r) => !r)}
      aria-label={railWord}
      title={railWord}
      aria-expanded={!rail}
      aria-controls="diwan-sidebar"
      className="grid h-8 w-8 shrink-0 place-items-center rounded-[9px] text-dk-muted transition-colors hover:bg-dk-soft hover:text-dk-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
    >
      {/* a panel with its edge on the sidebar's side; it turns round when the sidebar is slim (mirrored in Arabic) */}
      <svg viewBox="0 0 24 24" className={`h-5 w-5 transition-transform duration-[350ms] [transition-timing-function:var(--dk-spring)] ${rail ? "ltr:scale-x-100 rtl:-scale-x-100" : "ltr:-scale-x-100"}`} fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
        <rect x="3" y="3" width="18" height="18" rx="3" />
        <path d="M15 3v18" />
        <path d="m10 9-3 3 3 3" />
      </svg>
    </button>
  );

  /* the foot's pages, as the merchant's menu has his Help and Settings there: the platform's settings, the staff, and one
     row for the logs (its page has a tab for each log). Slim: the icon only, the name in the tooltip. */
  const logs = items.filter((i) => i.group === "logs");
  const tools = [
    ...items.filter((i) => i.group === "foot").map((i) => ({ href: i.href, icon: i.icon, label: t(i.en, i.ar), on: active(i.href) })),
    ...logs.slice(0, 1).map((i) => ({ href: i.href, icon: i.icon, label: t("Logs", "السجلات"), on: logs.some((l) => active(l.href)) })),
  ];

  /* the sidebar's foot, always in view, laid out as the merchant's (DashboardBar.tsx .dk-side-foot): the pages above, each
     with its icon and name, a line, then who is signed in (a round initial, the name and the email; no role: Diwan has no
     roles, the owner's decision of 19 Nov), the way out and the fold button. Slim, only the icons and the buttons. */
  const foot = (slim: boolean, fold: boolean) => (
    <div className="flex shrink-0 flex-col gap-1 pt-3">
      {tools.map((x) => (
        <Link key={x.href} href={x.href} aria-current={x.on ? "page" : undefined} aria-label={slim ? x.label : undefined} title={slim ? x.label : undefined} className={`dk-nav shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary ${slim ? "justify-center" : ""} ${x.on ? "on" : ""}`}>
          <DkIcon name={x.icon} size={20} />
          {!slim && <span className="min-w-0 flex-1 truncate">{x.label}</span>}
        </Link>
      ))}
      <div className={`mt-2 flex items-center border-t border-dk-line pt-3 text-[13px] ${slim ? "flex-col gap-1" : "gap-1"}`}>
        {!slim && (
          <span aria-hidden className="me-2 grid h-8 w-8 shrink-0 place-items-center rounded-full bg-dk-soft font-bold">
            {(staff.name || staff.email || "?").trim().charAt(0).toUpperCase()}
          </span>
        )}
        {!slim && (
          <div className="min-w-0 flex-1">
            <b className="block truncate font-semibold">{staff.name}</b>
            <HiddenEmail lang={lang} email={staff.email} className="block text-xs text-dk-muted rtl:text-end" />
          </div>
        )}
        <button
          type="button"
          onClick={() => leaveFirst(signOut)}
          aria-label={t("Sign out", "خروج")}
          title={t("Sign out", "خروج")}
          className="grid h-8 w-8 shrink-0 place-items-center rounded-[9px] text-dk-muted transition-colors hover:bg-dk-soft hover:text-dk-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
        >
          <DkIcon name="power" size={18} plain />
        </button>
        {fold && foldButton}
      </div>
    </div>
  );

  return (
    <StaffContext.Provider value={staff}>
      {/* .diwan-frame (app/globals.css) turns the words Dark and the fonts to the mock-up's (Plex text, Readex titles) */}
      <div className="diwan-frame flex min-h-screen bg-white text-fg">
        {/* the first thing Tab reaches: straight to the page, past the menu */}
        <a href="#diwan-main" className="sr-only z-[60] rounded-full bg-fg text-sm font-semibold text-white focus:not-sr-only focus:px-4 focus:py-2 focus:fixed focus:start-3 focus:top-3 focus:outline-none focus:ring-2 focus:ring-ink">
          {t("Skip to content", "انتقل إلى المحتوى")}
        </a>
        {/* the sidebar: as tall as the window, it stays put while the page scrolls */}
        {/* a language switch slides it out past its own edge and in from the other one (data-lang-slide, Prefs.tsx) */}
        <aside
          id="diwan-sidebar"
          aria-label={t("Sidebar", "الشريط الجانبي")}
          data-lang-slide
          className={`sticky top-0 hidden h-screen shrink-0 flex-col overflow-hidden border-e border-dk-line bg-white py-5 transition-[width] duration-[350ms] [transition-timing-function:var(--dk-ease)] motion-reduce:transition-none lg:flex ${
            rail ? "w-[76px] px-3" : "w-[268px] px-4"
          }`}
        >
          {brand(rail)}
          {nav(rail, "diwan-side")}
          {foot(rail, true)}
        </aside>
        {open && (
          <div className="fixed inset-0 z-50 bg-fg/40 lg:hidden" onClick={() => setOpen(false)}>
            <aside ref={phoneMenu} id="diwan-menu" role="dialog" aria-modal="true" aria-label={t("Diwan menu", "قائمة Diwan")} className="flex h-full w-72 max-w-[85vw] flex-col overflow-hidden bg-white px-4 py-5 shadow-xl" onClick={(e) => e.stopPropagation()}>
              {brand(false)}
              {nav(false, "diwan-phone")}
              {foot(false, false)}
            </aside>
          </div>
        )}
        <div className="min-w-0 flex-1">
          <TopBar
            pageName={here ? t(here.en, here.ar) : ""}
            menuButton={
              /* on a narrow screen the menu is behind this button: while it is closed, it carries the red number of
                 everything new */
              <button
                ref={menuButton}
                data-nav-item
                className="relative grid h-[38px] w-[38px] shrink-0 place-items-center rounded-full border border-dk-line bg-white text-dk-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary lg:hidden"
                onClick={() => setOpen((v) => !v)}
                aria-label={allNew && !open ? t(`Menu, ${newWords(allNew)}`, `القائمة، ${newWords(allNew)}`) : t("Menu", "القائمة")}
                aria-expanded={open}
                aria-controls="diwan-menu"
              >
                <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round">
                  <path d="M4 6h16M4 12h16M4 18h16" />
                </svg>
                {!open && <NewBadge n={allNew} corner quiet />}
              </button>
            }
            news={items.filter((i) => i.badge && counts[i.badge]).map((i) => ({ href: i.href, label: t(i.en, i.ar), n: counts[i.badge!] ?? 0, icon: i.icon }))}
            canAnnounce={items.some((i) => i.href === "/diwan/announcements")}
          />
          {/* the page, keyed by its address so its blocks rise in again on every page (.diwan-page, app/globals.css) */}
          <main key={path} id="diwan-main" tabIndex={-1} data-lang-fade className="diwan-page focus:outline-none min-w-0 max-w-[1280px] px-4 pb-15 pt-7 sm:px-7">
            {children}
          </main>
          {/* the text typed before the session ended, put back after signing in again */}
          <DraftsBack page={path} who={staff.email} />
        </div>
        {/* the thin purple-grey scrollbars of the page and of every box that scrolls up and down (gradient-scroll.js) */}
        <DashScrollbars />
      </div>
    </StaffContext.Provider>
  );
}

type News = { href: string; label: string; n: number; icon: import("../dash/Icon").DkIconName };

/* The top bar: the trail «Diwan / <page>», the search pill with «Ctrl K», the bell (a red dot
   when something is new, and it rings when the pointer comes over it) and «إعلان جديد». The language button stays at
   the end (the mock-up has its own review bar for that). Each part is a data-nav-item, so a language switch moves the
   whole bar together, as the merchant dashboard's (Prefs.tsx). */
function TopBar({ pageName, menuButton, news, canAnnounce }: { pageName: string; menuButton: React.ReactNode; news: News[]; canAnnounce: boolean }) {
  const t = useT();
  const [pop, setPop] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  /* the bell's panel closes on a click elsewhere or Escape */
  useEffect(() => {
    if (!pop) return;
    const out = (e: MouseEvent) => !box.current?.contains(e.target as Node) && setPop(false);
    const esc = (e: KeyboardEvent) => e.key === "Escape" && setPop(false);
    document.addEventListener("mousedown", out);
    window.addEventListener("keydown", esc);
    return () => {
      document.removeEventListener("mousedown", out);
      window.removeEventListener("keydown", esc);
    };
  }, [pop]);
  const total = news.reduce((s, x) => s + x.n, 0);
  const ibtn =
    "relative grid h-[38px] w-[38px] shrink-0 place-items-center rounded-full border border-dk-line bg-white transition-transform duration-200 hover:-translate-y-px focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary";
  const panel = "absolute end-0 top-[calc(100%+8px)] z-50 w-[300px] rounded-[18px] border border-dk-line bg-white p-3 text-[13px] shadow-[var(--dk-shadow-lg)] animate-[dk-pop_.3s_var(--dk-spring)_both] motion-reduce:animate-none";
  return (
    <header data-dash-header className="sticky top-0 z-40 flex items-center gap-3 border-b border-dk-line bg-white/[.86] px-4 py-3 backdrop-blur-[14px] sm:px-7">
      {menuButton}
      <div data-nav-item className="flex items-center gap-2 whitespace-nowrap text-[13px] text-dk-muted max-sm:hidden">
        Diwan <span aria-hidden>/</span> <b className="font-semibold text-dk-ink">{pageName}</b>
      </div>
      <TopSearch />
      <div ref={box} className="relative flex items-center gap-3">
        <button
          type="button"
          id="diwan-bell"
          data-nav-item
          className={`${ibtn} group`}
          aria-label={total ? t(`What's new, ${total}`, `الجديد، ${total}`) : t("What's new", "الجديد")}
          aria-expanded={pop}
          onClick={() => setPop((p) => !p)}
        >
          <span className="diwan-bell-ic block">
            <DkIcon name="bell" size={20} />
          </span>
          {total > 0 && <span aria-hidden className="absolute end-2 top-2 h-2 w-2 rounded-full border-2 border-white bg-dk-bad" />}
        </button>
        {pop && (
          <div className={panel} role="dialog" aria-label={t("What's new", "الجديد")}>
            <p className="mb-2 font-display font-semibold">{t("What's new", "الجديد")}</p>
            {news.length ? (
              <ul>
                {news.map((x) => (
                  <li key={x.href}>
                    <Link href={x.href} onClick={() => setPop(false)} className="flex items-center gap-3 rounded-[10px] px-2 py-2 transition-colors duration-200 hover:bg-dk-hover">
                      <DkIcon name={x.icon} size={20} />
                      <span className="flex-1">{x.label}</span>
                      <span className="rounded-full bg-dk-bad px-2 text-xs font-semibold text-white">{x.n}</span>
                    </Link>
                  </li>
                ))}
              </ul>
            ) : (
              <Empty title={t("Nothing new.", "لا جديد.")} compact />
            )}
          </div>
        )}
        {canAnnounce && (
          <Link href="/diwan/announcements?new=1" data-nav-item className="dk-btn dk-btn--ghost max-md:hidden">
            {t("New announcement", "إعلان جديد")}
          </Link>
        )}
        {/* an open panel closes first: it does not fade with the page, and would jump to the other side alone */}
        <span className="contents" onClickCapture={() => setPop(false)}>
          <LangSwitch iconOnly />
        </span>
      </div>
    </header>
  );
}

/* The menu's own scroll: no bar (it would push the icons aside), a soft fade at an edge that has more behind it, and the
   chosen page brought into view when the page or the fold changes (`at`) */
function MenuScroll({ at, label, className, children }: { at: string; label: string; className: string; children: React.ReactNode }) {
  const box = useRef<HTMLElement>(null);
  const [more, setMore] = useState({ up: false, down: false });
  useEffect(() => {
    const el = box.current;
    if (!el) return;
    const look = () => {
      const up = el.scrollTop > 4;
      const down = el.scrollHeight - el.clientHeight - el.scrollTop > 4;
      setMore((m) => (m.up === up && m.down === down ? m : { up, down }));
    };
    look();
    el.addEventListener("scroll", look, { passive: true });
    const size = new ResizeObserver(look);
    size.observe(el);
    return () => {
      el.removeEventListener("scroll", look);
      size.disconnect();
    };
  }, [at]);
  useEffect(() => {
    const el = box.current;
    const on = el?.querySelector('[aria-current="page"]');
    if (!el || !on) return;
    const a = el.getBoundingClientRect();
    const b = on.getBoundingClientRect();
    /* 36px: clear of the fade */
    if (b.bottom > a.bottom - 36) el.scrollTop += b.bottom - a.bottom + 36;
    else if (b.top < a.top + 36) el.scrollTop -= a.top + 36 - b.top;
  }, [at]);
  const fade = more.up || more.down ? `linear-gradient(to bottom, ${more.up ? "transparent, #000 32px" : "#000"}, ${more.down ? "#000 calc(100% - 32px), transparent" : "#000"})` : undefined;
  return (
    <nav ref={box} className={`${className} [scrollbar-width:none]`} style={{ maskImage: fade, WebkitMaskImage: fade }} aria-label={label}>
      {children}
    </nav>
  );
}

/* The search pill: «ابحث عن متجر أو تذكرة…» with «Ctrl K». Typing offers the menu's pages that
   match, a ticket by its number, and a search of the stores and of the tickets; Enter takes the first. It widens while
   in use. */
function TopSearch() {
  const t = useT();
  const router = useRouter();
  const input = useRef<HTMLInputElement>(null);
  const [q, setQ] = useState("");
  const [on, setOn] = useState(false);
  const [pick, setPick] = useState(0);
  /* Ctrl K (⌘K on a Mac) from anywhere in Diwan */
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        input.current?.focus();
      }
    };
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  }, []);
  const text = q.trim();
  const num = /^#?\s*(\d{1,12})$/.exec(latin(text))?.[1];
  /* the stores that match, read as he types (a quarter second after the last key), so a store opens in one step; the
     list's own search (name, link, number, the owner's name, the full email or mobile). None for a staff member who may
     not read stores: the answer is refused and nothing shows. */
  const [stores, setStores] = useState<{ q: string; rows: { id: string; name: string; store_number: number | null; owner: string }[] }>({ q: "", rows: [] });
  useEffect(() => {
    if (text.length < 2) return;
    const stop = new AbortController();
    const wait = setTimeout(async () => {
      try {
        const r = await fetch(`/api/diwan/shops?q=${encodeURIComponent(text)}`, { signal: stop.signal, cache: "no-store" });
        if (!r.ok) return;
        const d = await r.json();
        setStores({ q: text, rows: (Array.isArray(d.rows) ? d.rows : []).slice(0, 4) });
      } catch {
        /* stopped by the next key, or offline: the "Stores matching" line still searches */
      }
    }, 250);
    return () => {
      clearTimeout(wait);
      stop.abort();
    };
  }, [text]);
  const found = stores.q === text ? stores.rows : [];
  const results: { href: string; label: string; icon: import("../dash/Icon").DkIconName }[] = text
    ? [
        ...(num ? [{ href: `/diwan/tickets/${num}`, label: t(`Open ticket #${num}`, `افتح التذكرة #${num}`), icon: "chat" as const }] : []),
        ...found.map((r) => ({
          href: `/diwan/shops/${r.id}`,
          label: [r.name || t("(no name yet)", "(بلا اسم بعد)"), r.store_number ? `#${r.store_number}` : "", r.owner].filter(Boolean).join(" · "),
          icon: "store" as const,
        })),
        ...DIWAN_NAV.filter((i) => searchMatches([i.en, i.ar], text)).map((i) => ({ href: i.href, label: t(i.en, i.ar), icon: i.icon })),
        { href: `/diwan/shops?q=${encodeURIComponent(text)}`, label: t(`Stores matching “${text}”`, `المتاجر: «${text}»`), icon: "store" as const },
        { href: `/diwan/tickets?q=${encodeURIComponent(text)}&status=`, label: t(`Tickets matching “${text}”`, `التذاكر: «${text}»`), icon: "chat" as const },
      ].slice(0, 9)
    : [];
  const go = (href: string) => {
    setQ("");
    setOn(false);
    input.current?.blur();
    /* asked first when a form of the page holds changes that are not saved (leaveGuard.ts) */
    leaveFirst(() => router.push(href));
  };
  return (
    <div data-nav-item className={`relative ms-auto min-w-0 transition-[width] duration-300 [transition-timing-function:var(--dk-ease)] max-sm:w-auto max-sm:flex-1 ${on || q ? "w-[min(420px,40vw)]" : "w-[260px]"}`}>
      <div className={`flex h-10 items-center gap-3 rounded-full border bg-white px-4 transition-[border-color,box-shadow] ${on ? "border-primary shadow-[0_0_0_3px_rgb(var(--brand)/.18)]" : "border-control hover:border-dk-muted"}`}>
        <DkIcon name="search" size={20} />
        <input
          ref={input}
          type="search"
          value={q}
          onChange={(e) => {
            setQ(e.target.value);
            setPick(0);
          }}
          onFocus={() => setOn(true)}
          onBlur={() => setTimeout(() => setOn(false), 150)}
          onKeyDown={(e) => {
            if (e.key === "ArrowDown") setPick((p) => Math.min(results.length - 1, p + 1));
            else if (e.key === "ArrowUp") setPick((p) => Math.max(0, p - 1));
            else if (e.key === "Enter" && results[pick]) go(results[pick].href);
            else if (e.key === "Escape") input.current?.blur();
            else return;
            e.preventDefault();
          }}
          role="combobox"
          aria-expanded={on && results.length > 0}
          aria-controls="diwan-search-results"
          aria-autocomplete="list"
          autoComplete="off"
          spellCheck={false}
          placeholder={t("Search a store or ticket…", "ابحث عن متجر أو تذكرة…")}
          aria-label={t("Search", "بحث")}
          className="h-full min-w-0 flex-1 border-0 bg-transparent text-sm text-dk-ink outline-none placeholder:text-dk-muted [&::-webkit-search-cancel-button]:hidden"
        />
        {!on && !q && <kbd className="rounded-md border border-dk-line px-2 font-body text-xs text-dk-muted max-sm:hidden">Ctrl K</kbd>}
      </div>
      {on && results.length > 0 && (
        <ul id="diwan-search-results" role="listbox" className="absolute inset-x-0 top-[calc(100%+6px)] z-50 rounded-[18px] border border-dk-line bg-white p-2 text-[13px] shadow-[var(--dk-shadow-lg)]">
          {results.map((r, i) => (
            <li key={r.href} role="option" aria-selected={i === pick}>
              <button
                type="button"
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => go(r.href)}
                onMouseEnter={() => setPick(i)}
                className={`flex w-full items-center gap-3 rounded-[12px] px-3 py-2 text-start transition-colors duration-200 ${i === pick ? "bg-dk-hover" : ""}`}
              >
                <DkIcon name={r.icon} size={20} />
                <span className="min-w-0 flex-1 truncate">{r.label}</span>
                {i === pick && <span className="text-xs text-dk-muted">{t("Go ↵", "اذهب ↵")}</span>}
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
