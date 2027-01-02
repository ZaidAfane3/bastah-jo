"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { CAMPAIGN_NAME_MAX, CAMPAIGN_PAGE_MAX, cleanCampaign, PLACES, placeLink, RESULT_PERIODS, type CampaignFigures, type CampaignReport, type CampaignResult, type ResultPeriod } from "./campaignLinks";
import { useMsg } from "./message";
import { copy, type ResultsCopy } from "./campaignResultsWords";
import { countNum } from "./arCount";
import { brandName, type Lang } from "./content";
import { CopyButton } from "./CopyButton";
import { DashboardBar } from "./DashboardBar";
import { ResultsShape } from "./DashSkeleton";
import { DashModal } from "./DashModal";
import { demoActive, demoOff, demoOffText } from "./demoSandbox";
import { dkBtn } from "./dash/Button";
import { EmptyState } from "./dash/EmptyState";
import { DkIcon } from "./dash/Icon";
import { InfoNote, marketingNotes } from "./dash/InfoNote";
import { field, headChip } from "./dash/looks";
import { PillGroup } from "./dash/PillGroup";
import { accent } from "./headAccent";
import { dateText } from "./jordanTime";
import { merchantCall, onServer } from "./merchantApi";
import { jodText, MERCHANT_MONEY } from "./moneyText";
import { usePageTitle } from "./pageTitle";
import { usePrefs } from "./Prefs";
import { whyRefused } from "./whyRefused";
import { secondTap } from "./secondTap";

/* Marketing > Campaign results: the merchant names a campaign, copies its link for each place he advertises in, and sees
   the visits, orders and sales each one brought in a period (server/campaignResults.ts; GET/POST /api/campaign-results,
   DELETE /api/campaign-results/<id>). Campaign emails carry a code on their links and show in the same list by themselves.
   What is counted, and what can't be, is written under the list. In the tour (or signed out) the page shows samples. */

/* ---------------- the tour's samples ---------------- */

const none: CampaignFigures = { visits: 0, orders: 0, sales: 0, waiting: 0 };
const plus = (list: CampaignFigures[]) => list.reduce((a, b) => ({ visits: a.visits + b.visits, orders: a.orders + b.orders, sales: a.sales + b.sales, waiting: a.waiting + b.waiting }), none);
function samples(lang: Lang, period: ResultPeriod): CampaignReport {
  const ar = lang === "ar";
  const at = (days: number) => new Date(Date.now() - days * 86_400_000).toISOString();
  /* a shorter period shows a part of the same numbers */
  const cut = period === "last7" ? 0.25 : 1;
  const f = (visits: number, orders: number, waiting = 0): CampaignFigures => {
    const n = Math.round(orders * cut);
    return { visits: Math.round(visits * cut), orders: n, sales: n * 24.5, waiting: Math.round(waiting * cut) * 24.5 };
  };
  const links = (id: string, name: string, days: number, places: CampaignResult["places"]): CampaignResult => ({ id, code: `c${id}sample`.slice(0, 9), kind: "links", name, page: "", createdAt: at(days), places, ...plus(places) });
  const campaigns: CampaignResult[] = [
    links("1", ar ? "إعلانات العود الجديد" : "New oud ads", 12, [{ place: "instagram", ...f(840, 28, 4) }, { place: "tiktok", ...f(610, 9, 2) }, { place: "facebook", ...f(150, 4) }]),
    { id: "2", code: "e2", kind: "email", name: ar ? "عروض الجمعة البيضاء" : "White Friday offers", page: "", createdAt: at(20), places: [], ...f(96, 14) },
    links("3", ar ? "حالات واتساب" : "WhatsApp status", 26, [{ place: "whatsapp", ...f(220, 18, 1) }]),
  ];
  return { slug: "your-store", period, since: null, campaigns, total: plus(campaigns) };
}

/* ---------------- the page ---------------- */

export function CampaignResults() {
  const { lang } = usePrefs();
  const c = copy[lang];
  usePageTitle(`${brandName(lang)} | ${c.title}`);
  /* null until known: false in the tour or signed out */
  const [live, setLive] = useState<boolean | null>(null);
  const [period, setPeriod] = useState<ResultPeriod>("last30");
  const [report, setReport] = useState<CampaignReport | null>(null);
  const [failed, setFailed] = useState(false);
  const [creating, setCreating] = useState(false);
  const [linksOf, setLinksOf] = useState<{ name: string; code: string; page: string } | null>(null);
  const [asking, setAsking] = useState<string | null>(null);
  /* when the question was asked: a double tap on Delete does not answer it (secondTap.ts) */
  const askedAt = useRef(0);
  const [deleting, setDeleting] = useState(false);
  const [delFailed, setDelFailed] = useMsg(lang);
  /* the answer about an earlier period never lands over a newer one */
  const reading = useRef(0);

  useEffect(() => setLive(!demoActive() && onServer()), []);
  const read = useCallback(async (p: ResultPeriod) => {
    const n = ++reading.current;
    setFailed(false);
    const r = await merchantCall(`/api/campaign-results?period=${p}`, "GET");
    if (n !== reading.current) return;
    if (r?.status === 200 && r.data.report) setReport(r.data.report as CampaignReport);
    else setFailed(true);
  }, []);
  useEffect(() => {
    if (live) void read(period);
    else if (live === false) setReport(samples(lang, period));
  }, [live, period, lang, read]);

  const remove = async (id: string) => {
    if (secondTap(askedAt.current)) return;
    setDeleting(true);
    setDelFailed("");
    const r = await merchantCall(`/api/campaign-results/${encodeURIComponent(id)}`, "DELETE");
    setDeleting(false);
    if (r?.status !== 200 && r?.status !== 404) return setDelFailed((l) => whyRefused(l, r) || copy[l].delFail);
    setAsking(null);
    void read(period);
  };

  const list = report?.campaigns ?? [];
  const isEmpty = !failed && !!report && list.length === 0;
  const stale = !!report && report.period !== period;
  const createButton = { label: <>+ {c.create}</>, onClick: () => setCreating(true), disabled: !report };

  return (
    <div className="dash min-h-screen bg-page">
      <DashboardBar active="marketing" subtabs={[c.title]} activeSub={0} />
      <main data-lang-fade className="mx-auto max-w-[1720px] space-y-5 px-5 py-8 md:px-10">
        <header className="flex flex-wrap items-end justify-between gap-4">
          <div className="min-w-0">
            <span className={headChip}>
              <DkIcon name="campaigns" size={15} />
              {c.eyebrow}
            </span>
            <h1 className="mt-2.5 text-[32px] font-bold leading-[1.2] tracking-[-0.01em] text-dk-ink">
              {c.head.title}
              <span className={accent(lang)}>{c.head.accent}</span>
              <InfoNote title={marketingNotes.results.title[lang]} text={marketingNotes.results[lang]} />
            </h1>
            <p className="mt-1.5 max-w-[620px] text-muted">{c.head.sub}</p>
          </div>
          {!isEmpty && (
            <button type="button" onClick={createButton.onClick} disabled={createButton.disabled} className={`${dkBtn("ink", "md")} max-sm:w-full`}>
              {createButton.label}
            </button>
          )}
        </header>

        {live === false && <p className="rounded-xl bg-dk-tint px-4 py-3 text-sm text-dk-brand-ink">{c.tour}</p>}

        {failed ? (
          <div className="rounded-2xl bg-card p-8 text-center">
            <p role="alert" className="text-sm text-rose-600">{c.loadFail}</p>
            <button type="button" onClick={() => void read(period)} className="mt-3 h-10 rounded-xl border border-fg/20 px-4 text-sm font-semibold hover:bg-soft">{c.retry}</button>
          </div>
        ) : !report ? (
          <div role="status" aria-label={c.loading} className="space-y-3">
            {[0, 1, 2].map((i) => <div key={i} className="skeleton h-28 rounded-2xl max-md:hidden" />)}
            <div className="!mt-0 md:hidden">
              <ResultsShape />
            </div>
          </div>
        ) : isEmpty ? (
          <EmptyState icon="campaigns" hint={c.empty} action={createButton} />
        ) : (
          <div className={`space-y-4 transition-opacity ${stale ? "opacity-60" : ""}`} aria-busy={stale}>
            <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
              <PillGroup className="max-md:max-w-full max-md:overflow-x-auto max-md:[scrollbar-width:none] max-md:[&_.dk-pill-it]:shrink-0" variant="segment" role="radiogroup" aria-label={c.period} value={period} onChange={(v) => setPeriod(v as ResultPeriod)} options={RESULT_PERIODS.map((p) => ({ value: p, label: c.periods[p] }))} />
              {report.since && <p className="text-xs text-muted">{c.since(dateText(report.since, lang, "day"))}</p>}
            </div>
            <section aria-label={c.allCampaigns} className="rounded-2xl border border-dk-line bg-card p-5 sm:p-6">
              <h2 className="text-sm font-semibold text-muted">{c.allCampaigns}</h2>
              <Numbers f={report.total} c={c} lang={lang} big />
            </section>
            {list.map((x) => (
              <article key={x.code} className="rounded-2xl border border-dk-line bg-card p-5 sm:p-6">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="min-w-0">
                    <h3 dir="auto" className="break-words text-start text-lg font-bold">{x.name}</h3>
                    <p className="mt-0.5 text-xs text-muted">
                      {x.kind === "email" ? `${c.email} · ${c.sentOn(dateText(x.createdAt, lang, "dayShort"))}` : c.made(dateText(x.createdAt, lang, "dayShort"))}
                    </p>
                  </div>
                  {x.kind === "links" && (
                    <div className="flex flex-wrap items-center gap-2">
                      {asking === x.id ? (
                        <>
                          <span className="text-sm font-bold">{c.delAsk}</span>
                          <button type="button" disabled={deleting} onClick={() => void remove(x.id)} className="h-10 rounded-full bg-rose-600 px-5 text-sm font-bold text-white transition hover:bg-rose-700 disabled:opacity-60">{c.del}</button>
                          <button type="button" disabled={deleting} onClick={() => setAsking(null)} className="h-10 rounded-full border border-fg/20 px-5 text-sm font-semibold hover:bg-soft">{c.keep}</button>
                          {delFailed && <p role="alert" className="w-full text-xs text-rose-600">{delFailed}</p>}
                        </>
                      ) : (
                        <>
                          <button type="button" onClick={() => setLinksOf(x)} aria-label={`${c.links}: ${x.name}`} className="h-10 rounded-full border border-fg/20 px-5 text-sm font-semibold hover:bg-soft">{c.links}</button>
                          <button type="button" onClick={() => { askedAt.current = Date.now(); setAsking(x.id); setDelFailed(""); }} disabled={live === false} title={live === false ? demoOffText(lang) : undefined} aria-label={`${c.del}: ${x.name}`} className={`h-10 rounded-full px-4 text-sm font-bold text-rose-600 transition hover:bg-rose-600/10 ${demoOff}`}>{c.del}</button>
                        </>
                      )}
                    </div>
                  )}
                </div>
                {x.visits || x.orders ? <Numbers f={x} c={c} lang={lang} /> : <p className="mt-3 text-sm text-muted">{c.none}</p>}
                {x.places.length > 0 && <Places x={x} c={c} lang={lang} />}
              </article>
            ))}
          </div>
        )}

        {report && (
          <section aria-labelledby="cr-how" className="rounded-2xl border border-dk-line bg-card p-5 sm:p-6">
            <h2 id="cr-how" className="font-bold">{c.how.title}</h2>
            <ul className="mt-2 list-disc space-y-1.5 ps-5 text-sm leading-relaxed text-muted">
              {c.how.list.map((t) => <li key={t}>{t}</li>)}
            </ul>
          </section>
        )}
      </main>

      {creating && report && (
        <CreateForm
          c={c}
          lang={lang}
          slug={report.slug}
          tour={live === false}
          onClose={() => setCreating(false)}
          onDone={(x) => {
            setCreating(false);
            setLinksOf(x);
            void read(period);
          }}
        />
      )}
      {linksOf && report && <Links c={c} slug={report.slug} of={linksOf} onClose={() => setLinksOf(null)} />}
    </div>
  );
}

const money = (n: number, lang: Lang) => jodText(n, lang, MERCHANT_MONEY);

/* visits, orders and sales side by side, with what is still on the way under the sales */
function Numbers({ f, c, lang, big = false }: { f: CampaignFigures; c: ResultsCopy; lang: Lang; big?: boolean }) {
  return (
    <dl className="mt-3 grid grid-cols-2 gap-x-4 gap-y-3 sm:grid-cols-3">
      {([[c.visits, countNum(f.visits)], [c.orders, countNum(f.orders)], [c.sales, money(f.sales, lang)]] as const).map(([k, v], i) => (
        <div key={k} className={i === 2 ? "max-sm:col-span-2" : ""}>
          <dt className="text-xs text-muted">{k}</dt>
          <dd className={`mt-0.5 font-bold tabular-nums ${big ? "text-[28px] leading-9" : "text-xl"}`}>{v}</dd>
          {i === 2 && f.waiting > 0 && <dd className="mt-0.5 text-xs text-muted">{c.waiting(money(f.waiting, lang))}</dd>}
        </div>
      ))}
    </dl>
  );
}

/* the same numbers for each place the campaign's links were opened in */
function Places({ x, c, lang }: { x: CampaignResult; c: ResultsCopy; lang: Lang }) {
  return (
    <table className="mt-4 w-full border-t border-dk-line text-sm">
      <thead>
        <tr className="text-xs text-muted">
          {[c.place, c.visits, c.orders, c.sales].map((h, i) => <th key={h} scope="col" className={`py-2 font-semibold ${i ? "text-end" : "text-start"}`}>{h}</th>)}
        </tr>
      </thead>
      <tbody>
        {x.places.map((p) => (
          <tr key={p.place} className="border-t border-dk-line">
            <th scope="row" className="py-2 text-start font-semibold">{c.places[p.place]}</th>
            <td className="py-2 text-end tabular-nums">{countNum(p.visits)}</td>
            <td className="py-2 text-end tabular-nums">{countNum(p.orders)}</td>
            <td className="py-2 text-end tabular-nums">{money(p.sales, lang)}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

/* ---------------- a new campaign ---------------- */

function CreateForm({ c, lang, slug, tour, onClose, onDone }: { c: ResultsCopy; lang: Lang; slug: string; tour: boolean; onClose: () => void; onDone: (x: { name: string; code: string; page: string }) => void }) {
  const f = c.form;
  const [name, setName] = useState("");
  const [page, setPage] = useState("");
  const [wrong, setWrong] = useState<("name" | "page")[]>([]);
  const [fail, setFail] = useMsg(lang);
  const [busy, setBusy] = useState(false);
  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    if (busy || tour || !slug) return;
    const x = cleanCampaign({ name, page }, slug);
    setFail("");
    setWrong(x.ok ? [] : x.fields);
    if (!x.ok) return;
    setBusy(true);
    const r = await merchantCall("/api/campaign-results", "POST", { name, page });
    setBusy(false);
    if (r?.status === 200 && r.data.campaign) return onDone({ name: x.name, code: String(r.data.campaign.code), page: x.page });
    if (r?.data.result === "invalid") return setWrong(r.data.fields ?? []);
    setFail((l) => r?.data.result === "too-many" ? copy[l].form.tooMany : whyRefused(l, r) || copy[l].form.fail);
  };
  const bad = "!border-rose-500 focus:!ring-rose-500/25";
  return (
    <DashModal
      title={f.title}
      onClose={onClose}
      labelId="cr-form-title"
      closeLabel={c.linksOf.close}
      footer={
        <>
          <button type="button" onClick={onClose} className="h-11 rounded-xl border border-fg/20 px-4 text-sm font-semibold hover:bg-soft">{f.cancel}</button>
          <button type="submit" form="cr-form" disabled={busy || tour || !slug} title={tour ? demoOffText(lang) : undefined} className={`h-11 rounded-xl bg-ink px-5 text-sm font-semibold text-onink transition hover:bg-deep ${demoOff}`}>{busy ? f.saving : f.save}</button>
        </>
      }
    >
      <form id="cr-form" onSubmit={save} noValidate className="space-y-5">
        {!slug && <p role="status" className="rounded-xl bg-amber-500/10 px-4 py-3 text-sm font-medium text-amber-800">{f.noStore}</p>}
        <div>
          <label htmlFor="cr-name" className="mb-2 block text-sm font-semibold">{f.name}</label>
          <input id="cr-name" data-autofocus value={name} maxLength={CAMPAIGN_NAME_MAX} onChange={(e) => setName(e.target.value)} placeholder={f.namePh} aria-invalid={wrong.includes("name")} aria-describedby={wrong.includes("name") ? "cr-name-bad" : undefined} className={`${field} h-11 ${wrong.includes("name") ? bad : ""}`} />
          {wrong.includes("name") && <p id="cr-name-bad" role="alert" className="mt-1.5 text-xs text-rose-600">{f.nameBad}</p>}
        </div>
        <div>
          <label htmlFor="cr-page" className="mb-2 block text-sm font-semibold">{f.page} <span className="font-normal text-muted">{f.optional}</span></label>
          <input id="cr-page" dir="ltr" type="url" value={page} maxLength={CAMPAIGN_PAGE_MAX} onChange={(e) => setPage(e.target.value)} aria-invalid={wrong.includes("page")} aria-describedby="cr-page-hint" className={`${field} h-11 ${wrong.includes("page") ? bad : ""}`} />
          <p id="cr-page-hint" role={wrong.includes("page") ? "alert" : undefined} className={`mt-1.5 text-xs ${wrong.includes("page") ? "text-rose-600" : "text-muted"}`}>{wrong.includes("page") ? f.pageBad : f.pageHint}</p>
        </div>
        {fail && <p role="alert" className="text-sm text-rose-600">{fail}</p>}
      </form>
    </DashModal>
  );
}

/* ---------------- a campaign's links, one for each place ---------------- */

function Links({ c, slug, of, onClose }: { c: ResultsCopy; slug: string; of: { name: string; code: string; page: string }; onClose: () => void }) {
  const w = c.linksOf;
  return (
    <DashModal title={w.title} onClose={onClose} labelId="cr-links-title" closeLabel={w.close} footer={<button type="button" data-autofocus onClick={onClose} className="h-11 rounded-xl border border-fg/20 px-5 text-sm font-semibold hover:bg-soft">{w.done}</button>}>
      <p dir="auto" className="break-words text-start font-bold">{of.name}</p>
      <p className="mt-1 text-sm text-muted">{w.text}</p>
      <ul className="mt-4 divide-y divide-dk-line">
        {PLACES.map((p) => {
          const url = placeLink(slug, of.page, of.code, p);
          return (
            <li key={p} className="flex items-center justify-between gap-3 py-3">
              <div className="min-w-0">
                <p className="text-sm font-semibold">{c.places[p]}</p>
                <p dir="ltr" className="truncate text-xs text-muted" title={url}>{url.replace("https://", "")}</p>
              </div>
              <CopyButton value={url} size="icon" label={w.copy(c.places[p])} />
            </li>
          );
        })}
      </ul>
    </DashModal>
  );
}
