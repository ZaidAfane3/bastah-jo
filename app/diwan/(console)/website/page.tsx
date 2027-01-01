"use client";

import { useEffect, useRef, useState } from "react";
import { Select } from "@/components/diwan/shopBits";
import { WebsiteSkeleton } from "@/components/diwan/skeletons";
import { Accent, Btn, card, Empty, Loaded, PageHead, Seg, useApi, useFmt, useT } from "@/components/diwan/ui";
import { storeToday } from "@/components/jordanTime";
import { langOr } from "@/components/langs";
import { ratePercent } from "@/components/storeNumbers";
import { twinPath } from "@/components/site/sitePages";
import { HEAT_WIDTH, SITE_DEVICES, type SiteDevice } from "@/components/site/siteVisitRules";
import type { SiteStats, SiteTotals } from "@/server/siteVisits";
import type { SearchReport, SearchRow, SearchTotals } from "@/server/searchConsole";

type Row = { key: string; n: number };
type Clicks = { points: { x: number; y: number; w: number }[]; total: number };

/* Bastah's own website's visitors (bastah.co, never a store), counted by Bastah itself (server/siteVisits.ts): the
   numbers of the period against the period before, visitors by day, the pages, where visits came from, devices and
   languages, the most clicked links and buttons, and a heat map of where each page is clicked. */
export default function WebsitePage() {
  const t = useT();
  const [days, setDays] = useState("30");
  const s = useApi<SiteStats>(`/api/diwan/website?days=${days}`);
  const [heatPage, setHeatPage] = useState<string | null>(null);
  const heatRef = useRef<HTMLDivElement>(null);
  const openHeat = (page: string) => {
    setHeatPage(page);
    window.setTimeout(() => heatRef.current?.scrollIntoView({ behavior: "smooth", block: "start" }), 50);
  };

  return (
    <>
      <PageHead
        title={t("Website visitors", "زوار الموقع")}
        headline={
          <>
            {t("Who visits ", "من يزور ")}
            <Accent>bastah.co</Accent>
          </>
        }
        sub={t(
          `The last ${days} days, against the ${days} days before. Counted by Bastah, without cookies; staff visits are not counted.`,
          `آخر ${days} يومًا، مقارنةً بالـ${days} يومًا التي قبلها. تعدّها بسطة دون ملفات تعريف الارتباط، ولا تُحسب زيارات الفريق.`,
        )}
        actions={
          <Select
            label={t("Period", "الفترة")}
            value={days}
            onChange={setDays}
            options={[
              { value: "7", label: t("Last 7 days", "آخر 7 أيام") },
              { value: "30", label: t("Last 30 days", "آخر 30 يومًا") },
              { value: "90", label: t("Last 90 days", "آخر 90 يومًا") },
            ]}
          />
        }
      />
      <Loaded s={s} skeleton={<WebsiteSkeleton />}>
        {(d) =>
          !d.totals.views && !d.before.views ? (
            <Empty
              icon="reports"
              title={t("No visits counted yet.", "لم تُحسب أي زيارة بعد.")}
              sub={t("Visits to the website show here from the day this page went live.", "تظهر زيارات الموقع هنا منذ يوم إطلاق هذه الصفحة.")}
            />
          ) : (
            <div className="space-y-4">
              <Totals now={d.totals} before={d.before} />
              <Daily rows={d.daily} days={d.days} />
              <PagesTable rows={d.pages} onHeat={openHeat} />
              <div className="grid gap-4 lg:grid-cols-2">
                <Bars title={t("Where visits came from", "من أين جاءت الزيارات")} rows={d.sources} label={(k) => sourceName(k, t)} />
                <div className="space-y-4">
                  <Bars title={t("Devices", "الأجهزة")} rows={d.devices} label={(k) => deviceName(k, t)} />
                  <Bars title={t("Language of the page", "لغة الصفحة")} rows={d.langs} label={(k) => (k === "en" ? "English" : "العربية")} />
                </div>
              </div>
              <Targets rows={d.targets} />
              <div ref={heatRef}>
                <HeatMap pages={d.pages.map((p) => p.page)} page={heatPage ?? d.pages[0]?.page ?? "/"} setPage={setHeatPage} days={d.days} />
              </div>
            </div>
          )
        }
      </Loaded>
      <div className="mt-4">
        <GoogleSearch days={days} />
      </div>
    </>
  );
}

/* ---------------- the numbers ---------------- */

function Totals({ now, before }: { now: SiteTotals; before: SiteTotals }) {
  const t = useT();
  const f = useFmt();
  const boxes: { label: string; n: number; was: number; unit?: string; help: string }[] = [
    { label: t("Visitors", "الزوار"), n: now.visitors, was: before.visitors, help: t("Different people each day, added up.", "أشخاص مختلفون كل يوم، مجموعون.") },
    { label: t("Visits", "الزيارات"), n: now.visits, was: before.visits, help: t("A new visit after 30 minutes away.", "زيارة جديدة بعد غياب 30 دقيقة.") },
    { label: t("Pages viewed", "الصفحات المعروضة"), n: now.views, was: before.views, help: t("Every page opened.", "كل صفحة فُتحت.") },
    { label: t("Read on average", "متوسط القراءة"), n: now.depth, was: before.depth, unit: "%", help: t("How far down a page people got.", "إلى أي مدى نزل الزوار في الصفحة.") },
    { label: t("“Start free” clicks", "نقرات «ابدأ مجانًا»"), n: now.startFree, was: before.startFree, help: t("Clicks on links to sign up.", "نقرات على روابط إنشاء الحساب.") },
    { label: t("New stores", "متاجر جديدة"), n: now.signups, was: before.signups, help: t("Accounts made in the period, from anywhere.", "حسابات أُنشئت في الفترة، من أي مكان.") },
  ];
  return (
    <div className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-6">
      {boxes.map((b) => {
        const diff = b.was ? Math.round(((b.n - b.was) / b.was) * 100) : null;
        return (
          <div key={b.label} className={`${card} !p-4`} title={b.help}>
            <p className="text-[12.5px] text-dk-muted">{b.label}</p>
            <p className="mt-1 font-display text-[26px] font-semibold tabular-nums leading-none">
              {f.num(b.n)}
              {b.unit ?? ""}
            </p>
            <p className={`mt-2 text-[12px] tabular-nums ${diff === null ? "text-muted" : diff >= 0 ? "text-success" : "text-red-700"}`}>
              {diff === null ? t("Nothing before to compare", "لا شيء قبلها للمقارنة") : `${diff >= 0 ? "▲" : "▼"} ${Math.abs(diff)}% ${t("vs before", "عن قبل")}`}
            </p>
          </div>
        );
      })}
    </div>
  );
}

/* visitors by day: one column a day of the period (days with none at 0), the busiest the tallest */
function Daily({ rows, days }: { rows: SiteStats["daily"]; days: number }) {
  const t = useT();
  const f = useFmt();
  const today = storeToday();
  const list = Array.from({ length: days }, (_, i) => {
    const d = new Date(`${today}T00:00:00Z`);
    d.setUTCDate(d.getUTCDate() - (days - 1 - i));
    const day = d.toISOString().slice(0, 10);
    const r = rows.find((x) => x.day === day);
    return { day, visitors: r?.visitors ?? 0, views: r?.views ?? 0 };
  });
  const busiest = Math.max(0, ...list.map((x) => x.visitors));
  const top = Math.max(1, busiest);
  return (
    <section className={card}>
      <div className="flex items-baseline justify-between gap-3">
        <h2 className="text-base font-bold">{t("Visitors by day", "الزوار حسب اليوم")}</h2>
        <span className="text-xs text-muted">{t(`Busiest day: ${f.num(busiest)} visitors`, `أكثر يوم: ${f.num(busiest)} زائر`)}</span>
      </div>
      <div className="mt-4 flex h-[160px] items-end gap-[2px]" dir="ltr">
        {list.map((x) => (
          <div key={x.day} className="group relative flex h-full flex-1 items-end" title={`${f.date(x.day)}: ${f.num(x.visitors)} ${t("visitors", "زائر")} · ${f.num(x.views)} ${t("pages", "صفحة")}`}>
            <div className="w-full rounded-t-[3px] bg-brand/80 group-hover:bg-brand" style={{ height: `${Math.max(x.visitors ? 3 : 0, (x.visitors / top) * 100)}%` }} />
          </div>
        ))}
      </div>
      <div className="mt-2 flex justify-between text-[11.5px] text-muted" dir="ltr">
        <span>{f.date(list[0].day)}</span>
        <span>{f.date(list[list.length - 1].day)}</span>
      </div>
    </section>
  );
}

function PagesTable({ rows, onHeat }: { rows: SiteStats["pages"]; onHeat: (page: string) => void }) {
  const t = useT();
  const f = useFmt();
  if (!rows.length) return null;
  return (
    <section className={`${card} !p-0 overflow-x-auto`}>
      <h2 className="px-5 pt-5 text-base font-bold">{t("Pages", "الصفحات")}</h2>
      <table className="mt-3 w-full min-w-[720px] text-sm">
        <thead>
          <tr className="border-b border-dk-line text-[12.5px] text-dk-muted">
            <th className="px-5 py-2.5 text-start font-medium">{t("Page", "الصفحة")}</th>
            <th className="px-3 py-2.5 text-end font-medium">{t("Views", "المشاهدات")}</th>
            <th className="px-3 py-2.5 text-end font-medium">{t("Visitors", "الزوار")}</th>
            <th className="px-3 py-2.5 text-end font-medium">{t("Read", "القراءة")}</th>
            <th className="px-3 py-2.5 text-end font-medium">{t("Clicks", "النقرات")}</th>
            <th className="px-3 py-2.5 text-end font-medium">{t("“Start free”", "«ابدأ مجانًا»")}</th>
            <th className="px-5 py-2.5" />
          </tr>
        </thead>
        <tbody>
          {rows.map((p) => (
            <tr key={p.page} className="border-b border-dk-line last:border-0">
              <td className="px-5 py-2.5">
                <a href={p.page} target="_blank" rel="noreferrer" className="font-mono text-[12.5px] text-primary hover:underline" dir="ltr">
                  {p.page}
                </a>
              </td>
              <td className="px-3 py-2.5 text-end tabular-nums">{f.num(p.views)}</td>
              <td className="px-3 py-2.5 text-end tabular-nums">{f.num(p.visitors)}</td>
              <td className="px-3 py-2.5 text-end tabular-nums">{p.depth}%</td>
              <td className="px-3 py-2.5 text-end tabular-nums">{f.num(p.clicks)}</td>
              <td className="px-3 py-2.5 text-end tabular-nums">
                {f.num(p.startFree)}
                {p.views ? <span className="text-muted"> · {ratePercent(p.startFree, p.views)}%</span> : null}
              </td>
              <td className="px-5 py-2.5 text-end">
                <Btn kind="ghost" onClick={() => onHeat(p.page)}>
                  {t("Heat map", "خريطة النقرات")}
                </Btn>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </section>
  );
}

function Bars({ title, rows, label }: { title: string; rows: Row[]; label: (k: string) => string }) {
  const t = useT();
  const f = useFmt();
  const all = rows.reduce((a, r) => a + r.n, 0);
  return (
    <section className={card}>
      <h2 className="text-base font-bold">{title}</h2>
      {!all ? (
        <p className="mt-3 text-sm text-muted">{t("Nothing in this period.", "لا شيء في هذه الفترة.")}</p>
      ) : (
        <ul className="mt-4 space-y-2.5">
          {rows.map((r) => (
            <li key={r.key}>
              <div className="flex items-baseline justify-between gap-3 text-sm">
                <span className="font-semibold">{label(r.key)}</span>
                <span className="tabular-nums text-muted">
                  {f.num(r.n)} · {ratePercent(r.n, all)}%
                </span>
              </div>
              <div className="mt-1 h-2 overflow-hidden rounded-full bg-fg/[.06]">
                <div className="h-full rounded-full bg-brand" style={{ width: `${(r.n / all) * 100}%` }} />
              </div>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

function Targets({ rows }: { rows: SiteStats["targets"] }) {
  const t = useT();
  const f = useFmt();
  if (!rows.length) return null;
  return (
    <section className={card}>
      <h2 className="text-base font-bold">{t("Most clicked links and buttons", "الروابط والأزرار الأكثر نقرًا")}</h2>
      <ol className="mt-3 divide-y divide-dk-line text-sm">
        {rows.map((r) => (
          <li key={r.target} className="flex items-center justify-between gap-3 py-2">
            <span dir="auto" className="min-w-0 truncate">{targetName(r.target, t)}</span>
            <span className="tabular-nums text-muted">{f.num(r.n)}</span>
          </li>
        ))}
      </ol>
    </section>
  );
}

/* ---------------- the heat map ---------------- */

/* The page as visitors see it on the chosen device (in a frame, at that device's width, shrunk to fit), with where it
   was clicked drawn over it: the more clicks in one place, the darker. Colours from the brand tokens (a canvas can't
   read Tailwind classes, so it reads the CSS variables). */
function HeatMap({ pages, page, setPage, days }: { pages: string[]; page: string; setPage: (p: string) => void; days: number }) {
  const t = useT();
  const f = useFmt();
  const [device, setDevice] = useState<SiteDevice>("desktop");
  const [lang, setLang] = useState<"ar" | "en">("ar");
  const c = useApi<Clicks>(`/api/diwan/website/clicks?page=${encodeURIComponent(page)}&device=${device}&lang=${lang}&days=${days}`);
  const W = HEAT_WIDTH[device];
  const [H, setH] = useState(1600);
  const [fit, setFit] = useState(1);
  const box = useRef<HTMLDivElement>(null);
  const frame = useRef<HTMLIFrameElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const url = (lang === "en" ? twinPath(page, "en") : page) ?? page;

  useEffect(() => {
    const el = box.current;
    if (!el) return;
    const ro = new ResizeObserver(() => setFit(Math.min(1, el.clientWidth / W)));
    ro.observe(el);
    return () => ro.disconnect();
  }, [W]);

  /* the frame's height: the page's own, read again as its pictures load */
  const measure = () => {
    try {
      const doc = frame.current?.contentDocument;
      if (doc) setH(Math.min(20000, Math.max(600, doc.documentElement.scrollHeight)));
    } catch {
      /* not readable: keep the last height */
    }
  };
  useEffect(() => {
    const timers = [800, 2000, 4000].map((ms) => window.setTimeout(measure, ms));
    return () => timers.forEach(clearTimeout);
  }, [url, W]);

  useEffect(() => {
    const cv = canvas.current;
    if (!cv) return;
    /* drawn at half size: a long page is millions of pixels */
    const k = 0.5;
    const cw = Math.round(W * k);
    const ch = Math.round(H * k);
    cv.width = cw;
    cv.height = ch;
    const ctx = cv.getContext("2d");
    if (!ctx) return;
    ctx.clearRect(0, 0, cw, ch);
    const pts = c.data?.points ?? [];
    if (!pts.length) return;
    const r = 26 * k;
    for (const p of pts) {
      const x = (p.x / 1000) * cw;
      const y = p.y * (W / p.w) * k;
      const g = ctx.createRadialGradient(x, y, 0, x, y, r);
      g.addColorStop(0, "rgba(0,0,0,0.22)");
      g.addColorStop(1, "rgba(0,0,0,0)");
      ctx.fillStyle = g;
      ctx.fillRect(x - r, y - r, r * 2, r * 2);
    }
    const css = getComputedStyle(document.documentElement);
    const rgb = (v: string) => css.getPropertyValue(v).trim().split(/\s+/).map(Number);
    const stops = [rgb("--lavender-tint"), rgb("--lavender"), rgb("--purple-text"), rgb("--dark")];
    const img = ctx.getImageData(0, 0, cw, ch);
    const px = img.data;
    for (let i = 0; i < px.length; i += 4) {
      const a = px[i + 3];
      if (!a) continue;
      const v = Math.min(1, a / 200);
      const pos = v * (stops.length - 1);
      const lo = Math.floor(pos);
      const hi = Math.min(stops.length - 1, lo + 1);
      const m = pos - lo;
      for (let j = 0; j < 3; j++) px[i + j] = Math.round((stops[lo][j] ?? 0) * (1 - m) + (stops[hi][j] ?? 0) * m);
      px[i + 3] = Math.round(90 + v * 150);
    }
    ctx.putImageData(img, 0, 0);
  }, [c.data, W, H]);

  return (
    <section className={card}>
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h2 className="text-base font-bold">{t("Heat map", "خريطة النقرات")}</h2>
          <p className="mt-0.5 text-sm text-muted">
            {t("Where people clicked on the page. Darker means more clicks.", "أين نقر الزوار في الصفحة. الأغمق يعني نقرات أكثر.")}
            {c.data ? ` ${t(`${f.num(c.data.total)} clicks`, `${f.num(c.data.total)} نقرة`)}.` : ""}
          </p>
        </div>
        <div className="flex flex-wrap items-end gap-2">
          <Select label={t("Page", "الصفحة")} value={page} onChange={setPage} options={(pages.includes(page) ? pages : [page, ...pages]).map((p) => ({ value: p, label: p }))} />
          <Select
            label={t("Device", "الجهاز")}
            value={device}
            onChange={(v) => setDevice(v as SiteDevice)}
            options={SITE_DEVICES.map((d) => ({ value: d, label: deviceName(d, t) }))}
          />
          <Select label={t("Language", "اللغة")} value={lang} onChange={(v) => setLang(langOr(v))} options={[{ value: "ar", label: "العربية" }, { value: "en", label: "English" }]} />
        </div>
      </div>
      <div ref={box} className="mt-4 max-h-[80vh] overflow-y-auto rounded-xl border border-dk-line bg-page" dir="ltr">
        <div style={{ height: H * fit, width: W * fit }} className="relative mx-auto">
          <div style={{ width: W, height: H, transform: `scale(${fit})`, transformOrigin: "top left" }} className="absolute left-0 top-0">
            <iframe
              key={`${url}-${W}`}
              ref={frame}
              src={url}
              title={t("The page", "الصفحة")}
              onLoad={measure}
              width={W}
              height={H}
              tabIndex={-1}
              className="pointer-events-none block border-0 bg-white"
            />
            <canvas ref={canvas} aria-hidden style={{ width: W, height: H }} className="pointer-events-none absolute left-0 top-0" />
          </div>
        </div>
      </div>
    </section>
  );
}

/* ---------------- Google search (server/searchConsole.ts) ---------------- */

/* What Google says about bastah.co in its search: how often it was shown and clicked, at what position, for which
   searches and pages. Google's own numbers, about 3 days late; until it is connected, the steps to connect it. */
function GoogleSearch({ days }: { days: string }) {
  const s = useApi<SearchReport>(`/api/diwan/website/search?days=${days}`);
  return (
    <Loaded s={s} skeleton={<section className={`${card} h-40`} />}>
      {(d) => (!d.ready ? <SearchSetup /> : d.problem ? <SearchProblem access={d.problem === "access"} said={d.said} /> : <SearchNumbers d={d} />)}
    </Loaded>
  );
}

function SearchTitle({ sub }: { sub?: string }) {
  const t = useT();
  return (
    <div>
      <h2 className="text-lg font-bold">{t("Google search", "بحث جوجل")}</h2>
      {sub ? <p className="mt-0.5 text-[13px] text-muted">{sub}</p> : null}
    </div>
  );
}

function SearchSetup() {
  const t = useT();
  return (
    <section className={card}>
      <SearchTitle sub={t("What people search on Google before they find bastah.co. Not connected yet.", "ما يبحث عنه الناس في جوجل قبل أن يجدوا bastah.co. لم يُربط بعد.")} />
      <ol className="mt-4 list-decimal space-y-1.5 ps-5 text-sm">
        <li>{t("Verify bastah.co in Google Search Console as a Domain property.", "أثبت ملكية bastah.co في Google Search Console كخاصية نطاق (Domain).")}</li>
        <li>{t("In Google Cloud, switch on the “Google Search Console API” and make a service account with a JSON key.", "في Google Cloud، فعّل «Google Search Console API» وأنشئ حساب خدمة بمفتاح JSON.")}</li>
        <li>{t("In Search Console, Settings > Users and permissions: add the service account's email, with Restricted access.", "في Search Console، الإعدادات > المستخدمون والأذونات: أضف بريد حساب الخدمة، بصلاحية محدودة.")}</li>
        <li>{t("Put the JSON key's whole text in the server's GOOGLE_SEARCH_CONSOLE_KEY setting (on Railway), then restart.", "ضع نص مفتاح JSON كاملًا في إعداد الخادم GOOGLE_SEARCH_CONSOLE_KEY (على Railway)، ثم أعد التشغيل.")}</li>
      </ol>
    </section>
  );
}

function SearchProblem({ access, said }: { access: boolean; said: string }) {
  const t = useT();
  return (
    <section className={card}>
      <SearchTitle />
      <p className="mt-3 text-sm">
        {access
          ? t("Google refused: check that the service account's email is a user of the property in Search Console, and GOOGLE_SEARCH_CONSOLE_SITE.", "رفضت جوجل: تأكد أن بريد حساب الخدمة مستخدم في الخاصية في Search Console، ومن GOOGLE_SEARCH_CONSOLE_SITE.")
          : t("Google could not be reached just now. Try again in a few minutes.", "تعذّر الوصول إلى جوجل الآن. حاول بعد دقائق.")}
      </p>
      <p className="mt-1 font-mono text-[12px] text-muted" dir="ltr">{said}</p>
    </section>
  );
}

function SearchNumbers({ d }: { d: Extract<SearchReport, { problem: null }> }) {
  const t = useT();
  const f = useFmt();
  const [list, setList] = useState<"queries" | "pages">("queries");
  const boxes: { label: string; n: (x: SearchTotals) => number; unit?: string; lowerBetter?: boolean; help: string }[] = [
    { label: t("Clicks from Google", "نقرات من جوجل"), n: (x) => x.clicks, help: t("Clicks on bastah.co in Google's results.", "نقرات على bastah.co في نتائج جوجل.") },
    { label: t("Times shown", "مرات الظهور"), n: (x) => x.impressions, help: t("Times bastah.co was in the results someone saw.", "عدد مرات ظهور bastah.co في نتائج رآها أحد.") },
    { label: t("Click rate", "نسبة النقر"), n: (x) => x.ctr, unit: "%", help: t("Clicks out of times shown.", "النقرات من مرات الظهور.") },
    { label: t("Average position", "متوسط الترتيب"), n: (x) => x.position, lowerBetter: true, help: t("1 is the top of the results: lower is better.", "1 أعلى النتائج: الأقل أفضل.") },
  ];
  const rows = list === "queries" ? d.queries : d.pages;
  return (
    <section className={`${card} space-y-4`}>
      <SearchTitle sub={t(`Google's own numbers, ${f.date(d.from)} to ${f.date(d.to)} (they come about 3 days late), against the days before.`, `أرقام جوجل نفسها، من ${f.date(d.from)} إلى ${f.date(d.to)} (تصل متأخرة نحو 3 أيام)، مقارنةً بالأيام التي قبلها.`)} />
      <div className="grid grid-cols-2 gap-3 xl:grid-cols-4">
        {boxes.map((b) => {
          const n = b.n(d.totals);
          const was = b.n(d.before);
          const diff = was ? Math.round(((n - was) / was) * 100) : null;
          const good = diff !== null && (b.lowerBetter ? diff <= 0 : diff >= 0);
          return (
            <div key={b.label} className="rounded-[14px] border border-dk-line p-4" title={b.help}>
              <p className="text-[12.5px] text-dk-muted">{b.label}</p>
              <p className="mt-1 font-display text-[24px] font-semibold tabular-nums leading-none">
                {f.num(n)}
                {b.unit ?? ""}
              </p>
              <p className={`mt-2 text-[12px] tabular-nums ${diff === null ? "text-muted" : good ? "text-success" : "text-red-700"}`}>
                {diff === null ? t("Nothing before to compare", "لا شيء قبلها للمقارنة") : `${diff >= 0 ? "▲" : "▼"} ${Math.abs(diff)}% ${t("vs before", "عن قبل")}`}
              </p>
            </div>
          );
        })}
      </div>
      <SearchDaily rows={d.daily} />
      <div>
        <Seg
          label={t("Show", "اعرض")}
          value={list}
          onChange={setList}
          options={[
            { value: "queries", label: t("Searches", "عمليات البحث") },
            { value: "pages", label: t("Pages", "الصفحات") },
          ]}
        />
        <SearchTable rows={rows} pages={list === "pages"} />
      </div>
      <div className="grid gap-4 lg:grid-cols-2">
        <Bars title={t("Clicks by country", "النقرات حسب الدولة")} rows={d.countries.map((r) => ({ key: r.key, n: r.clicks }))} label={(k) => countryName(k, t)} />
        <Bars title={t("Clicks by device", "النقرات حسب الجهاز")} rows={d.devices.map((r) => ({ key: r.key, n: r.clicks }))} label={(k) => deviceName(k === "mobile" ? "phone" : k, t)} />
      </div>
    </section>
  );
}

/* clicks by day, the times shown as the pale column behind them (each on its own scale) */
function SearchDaily({ rows }: { rows: { day: string; clicks: number; impressions: number }[] }) {
  const t = useT();
  const f = useFmt();
  if (!rows.length) return <p className="text-sm text-muted">{t("Google has no numbers for this period yet.", "ليس لدى جوجل أرقام لهذه الفترة بعد.")}</p>;
  const topC = Math.max(1, ...rows.map((r) => r.clicks));
  const topI = Math.max(1, ...rows.map((r) => r.impressions));
  return (
    <div>
      <div className="flex h-28 items-end gap-[2px]" dir="ltr" role="img" aria-label={t("Clicks and times shown by day", "النقرات ومرات الظهور حسب اليوم")}>
        {rows.map((r) => (
          <div key={r.day} className="relative h-full flex-1" title={`${f.date(r.day)}: ${f.num(r.clicks)} ${t("clicks", "نقرة")} · ${f.num(r.impressions)} ${t("shown", "ظهور")}`}>
            <div className="absolute bottom-0 w-full rounded-t-[3px] bg-lavender-tint/70" style={{ height: `${(r.impressions / topI) * 100}%` }} />
            <div className="absolute bottom-0 left-1/4 w-1/2 rounded-t-[3px] bg-brand" style={{ height: `${(r.clicks / topC) * 100}%` }} />
          </div>
        ))}
      </div>
      <p className="mt-2 flex gap-4 text-[12px] text-muted">
        <span><span className="me-1 inline-block h-2 w-2 rounded-full bg-brand" />{t("Clicks", "النقرات")}</span>
        <span><span className="me-1 inline-block h-2 w-2 rounded-full bg-lavender-tint" />{t("Times shown", "مرات الظهور")}</span>
      </p>
    </div>
  );
}

function SearchTable({ rows, pages }: { rows: SearchRow[]; pages: boolean }) {
  const t = useT();
  const f = useFmt();
  if (!rows.length) return <p className="mt-3 text-sm text-muted">{t("Nothing in this period.", "لا شيء في هذه الفترة.")}</p>;
  return (
    <div className="mt-3 overflow-x-auto">
      <table className="w-full min-w-[620px] text-sm">
        <thead>
          <tr className="border-b border-dk-line text-[12.5px] text-dk-muted">
            <th className="py-2.5 pe-3 text-start font-medium">{pages ? t("Page", "الصفحة") : t("Search", "البحث")}</th>
            <th className="px-3 py-2.5 text-end font-medium">{t("Clicks", "النقرات")}</th>
            <th className="px-3 py-2.5 text-end font-medium">{t("Shown", "الظهور")}</th>
            <th className="px-3 py-2.5 text-end font-medium">{t("Click rate", "نسبة النقر")}</th>
            <th className="ps-3 py-2.5 text-end font-medium">{t("Position", "الترتيب")}</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => (
            <tr key={r.key} className="border-b border-dk-line last:border-0">
              <td className="max-w-[360px] py-2.5 pe-3">
                {pages ? (
                  <a href={r.key} target="_blank" rel="noreferrer" className="block truncate font-mono text-[12.5px] text-primary hover:underline" dir="ltr">
                    {r.key}
                  </a>
                ) : (
                  <span dir="auto" className="cut-end">{r.key}</span>
                )}
              </td>
              <td className="px-3 py-2.5 text-end tabular-nums">{f.num(r.clicks)}</td>
              <td className="px-3 py-2.5 text-end tabular-nums">{f.num(r.impressions)}</td>
              <td className="px-3 py-2.5 text-end tabular-nums">{r.ctr}%</td>
              <td className="ps-3 py-2.5 text-end tabular-nums">{r.position}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

/* ---------------- words ---------------- */

type T = (en: string, ar: string) => string;
function sourceName(k: string, t: T): string {
  const names: Record<string, [string, string]> = {
    google: ["Google", "جوجل"], bing: ["Bing", "بينغ"], chatgpt: ["ChatGPT", "ChatGPT"], perplexity: ["Perplexity", "Perplexity"],
    claude: ["Claude", "Claude"], gemini: ["Gemini", "Gemini"], copilot: ["Copilot", "Copilot"], instagram: ["Instagram", "إنستغرام"],
    facebook: ["Facebook", "فيسبوك"], whatsapp: ["WhatsApp", "واتساب"], tiktok: ["TikTok", "تيك توك"], linkedin: ["LinkedIn", "لينكدإن"],
    x: ["X (Twitter)", "إكس (تويتر)"], youtube: ["YouTube", "يوتيوب"], email: ["Email", "البريد الإلكتروني"],
    direct: ["Direct (typed or saved link)", "مباشر (رابط مكتوب أو محفوظ)"], other: ["Other sites", "مواقع أخرى"],
  };
  const n = names[k];
  return n ? t(n[0], n[1]) : k;
}
function deviceName(k: string, t: T): string {
  return k === "phone" ? t("Phone", "هاتف") : k === "tablet" ? t("Tablet", "جهاز لوحي") : t("Computer", "حاسوب");
}
function targetName(k: string, t: T): string {
  if (k === "/signup") return t("“Start free” (/signup)", "«ابدأ مجانًا» (/signup)");
  if (k === "/signup?tab=login") return t("Log in (/signup?tab=login)", "تسجيل الدخول (/signup?tab=login)");
  return k;
}

/* Google names countries by their 3-letter codes: the nearby and usual ones by name, others by their code */
const COUNTRIES: Record<string, [string, string]> = {
  jor: ["Jordan", "الأردن"], sau: ["Saudi Arabia", "السعودية"], are: ["United Arab Emirates", "الإمارات"], kwt: ["Kuwait", "الكويت"],
  qat: ["Qatar", "قطر"], bhr: ["Bahrain", "البحرين"], omn: ["Oman", "عُمان"], egy: ["Egypt", "مصر"], irq: ["Iraq", "العراق"],
  lbn: ["Lebanon", "لبنان"], pse: ["Palestine", "فلسطين"], syr: ["Syria", "سوريا"], yem: ["Yemen", "اليمن"], lby: ["Libya", "ليبيا"],
  tun: ["Tunisia", "تونس"], dza: ["Algeria", "الجزائر"], mar: ["Morocco", "المغرب"], tur: ["Türkiye", "تركيا"],
  usa: ["United States", "الولايات المتحدة"], gbr: ["United Kingdom", "المملكة المتحدة"], can: ["Canada", "كندا"],
  deu: ["Germany", "ألمانيا"], fra: ["France", "فرنسا"], nld: ["Netherlands", "هولندا"], swe: ["Sweden", "السويد"],
  ind: ["India", "الهند"], pak: ["Pakistan", "باكستان"], aus: ["Australia", "أستراليا"],
};
function countryName(k: string, t: T): string {
  const n = COUNTRIES[k];
  return n ? t(n[0], n[1]) : k.toUpperCase();
}
