/* A plan or a theme is paid for on its own page, never asked for with a support ticket (owner, 28 and 29 Dec 2026). The
   screens, words and emails a merchant pays from are looked at here: none leads to Support or offers a ticket. The one
   thing they may say is to write to support when the money went out already by an old price or CliQ name: help with a
   mistake, not a way to pay. */
import { readFileSync } from "node:fs";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import { freePausedEmail, freeUsedEmail, pausedCheckingEmail, planClosedEmail, planEndingEmail, planPaymentRefusedEmail, themePaymentRefusedEmail } from "@/server/emailWords";
import { AppPage, Apps } from "./Apps";
import { aiOf, APPS } from "./appsList";
import { PayPlanBody } from "./PayPlan";
import { PlanNotice } from "./PlanCard";
import { PlanLock } from "./PlanLock";
import { notificationLink, type AppNotification } from "./notifications";
import type { PlanPayInfo, PlanRequest } from "./planPay";
import { samplePay, type PayState } from "./planPayPage";
import { merchantPlan, PLANS_DEFAULT, type StorePlanRow } from "./plans";
import { PrefsProvider } from "./Prefs";
import { themeCheckout, type ThemePayState, type ThemeRequest } from "./themePay";
import { ThemePay, ThemePayNotice, type ThemePaying } from "./ThemePayPanel";
import { findTheme } from "./themes";

const his = vi.hoisted(() => ({ plan: null as unknown, lang: null as string | null }));
vi.mock("./Prefs", async (real) => {
  const m = await real<typeof import("./Prefs")>();
  return { ...m, usePrefs: () => ({ ...m.usePrefs(), ...(his.lang ? { lang: his.lang } : {}) }) };
});
vi.mock("./DashboardBar", () => ({ DashboardBar: () => null }));
/* the AI apps on a plan without them: the Launch plan has them */
vi.mock("./useConnections", async (real) => ({ ...(await real<object>()), useConnections: () => ({ state: { is: "ready", answer: { allowed: false, from: "growth", apps: [] } }, going: [], home: { current: null }, askOff() {}, retry() {}, box: null }) }));
vi.mock("./planClient", async (real) => ({ ...(await real<object>()), usePlan: () => his.plan }));
vi.mock("next/navigation", () => ({ usePathname: () => "/settings/plan", useRouter: () => ({}), useSearchParams: () => new URLSearchParams() }));

const LANGS = ["ar", "en"] as const;
const ASKS = /support|ticket|دعم|تذكرة/i;
/** Help with money sent already */
const MISTAKE = /already sent|قد حوّلت/;
/** The pieces of a page's text that offer support, and its links there */
const offers = (html: string) => [...html.split(/<[^>]*>/).filter((x) => ASKS.test(x) && !MISTAKE.test(x)), ...(html.match(/href="[^"]*\/support[^"]*"/g) ?? [])];

const today = "2026-12-29";
const none = () => {};

describe("no way to pay Bastah goes through a support ticket", () => {
  it("the payment page, in every state", () => {
    const info = (more: Partial<PlanPayInfo> = {}): PlanPayInfo => ({ ...samplePay("growth", "2027-01-17", today), cliq: { cliq: "TESTNAME", name: "Test Holder" }, ...more });
    const request = (status: PlanRequest["status"], amount = 39.99): PlanRequest => ({ id: "7", plan: "pro", amount, reference: "REF-778", sentAt: "2026-12-28T09:00:00.000Z", status, reason: "", receipt: null });
    const closed = { cliq: { cliq: "", name: "" } };
    const states: Record<string, PayState> = {
      loading: { is: "loading" },
      failed: { is: "failed", said: null },
      open: { is: "ready", info: info() },
      "no plan yet": { is: "ready", info: info({ plan: null, paidUntil: null }) },
      closed: { is: "ready", info: info(closed) },
      "closed, refused": { is: "ready", info: info({ ...closed, request: request("refused") }) },
      waiting: { is: "ready", info: info({ request: request("waiting") }) },
      refused: { is: "ready", info: info({ request: request("refused") }) },
      "refused, another price": { is: "ready", info: info({ request: request("refused", 29.99) }) },
      received: { is: "ready", info: info({ request: request("received") }) },
    };
    const found = LANGS.flatMap((lang) =>
      Object.entries(states).flatMap(([name, state]) =>
        ["pro", "growth", null].flatMap((asked) =>
          offers(renderToStaticMarkup(<PrefsProvider><PayPlanBody lang={lang} state={state} asked={asked} onPick={none} onSent={none} onStale={none} onRetry={none} /></PrefsProvider>)).map((x) => `${lang}, ${name}: ${x}`))));
    expect([...new Set(found)]).toEqual([]);
  });

  it("the notice about his plan, and a locked feature", () => {
    const row = (plan: StorePlanRow["plan"], paidUntil: string | null) => ({ plan, since: null, paidUntil, planDay: null }) as unknown as StorePlanRow;
    const used = { products: 1, pictureBytes: 0, campaignEmails: 0 };
    for (const plan of [row("growth", "2026-12-20"), row("growth", "2026-12-31"), { ...row("growth", "2026-12-28"), sentInTime: true }, row("basic", "2027-01-20"), row(null, null)])
      for (const checking of [false, true]) {
        his.plan = merchantPlan(PLANS_DEFAULT, plan, today, 9, used, undefined, checking);
        for (const lang of LANGS)
          expect(offers(renderToStaticMarkup(<><PlanNotice lang={lang} /><PlanLock lang={lang} feature="cartReminders" plan="growth" /></>))).toEqual([]);
      }
  });

  it("Connect Apps: an app his plan doesn't have leads to the payment page", () => {
    for (const own of [null, "basic", "growth"]) {
      his.plan = { plan: own };
      for (const lang of LANGS) {
        his.lang = lang;
        expect(offers(renderToStaticMarkup(<PrefsProvider><Apps /></PrefsProvider>))).toEqual([]);
        for (const app of APPS) {
          const page = renderToStaticMarkup(<PrefsProvider><AppPage app={app} /></PrefsProvider>);
          expect(page.includes('href="/settings/plan?plan=growth"')).toBe(aiOf(app.id) !== null);
          /* the page's one offer of support is its help box, the same for every app */
          expect(offers(page)).toEqual([lang === "ar" ? "تواصل مع الدعم" : "Contact support", 'href="/support"']);
        }
      }
    }
    his.lang = null;
  });

  it("the emails and the bell about his plan lead to the payment page", () => {
    for (const lang of LANGS)
      for (const e of [freeUsedEmail(lang, { orders: 5, days: 3 }), freePausedEmail(lang), pausedCheckingEmail(lang), planEndingEmail(lang, { plan: "pro", days: 3, until: today }), planClosedEmail(lang, { plan: "pro", until: today, checking: false }), planClosedEmail(lang, { plan: "pro", until: today, checking: true }), planPaymentRefusedEmail(lang, { plan: "pro", reason: "" })]) {
        expect(e.button?.url).toMatch(/\/settings\/plan(\?|$)/);
        expect(`${e.subject} ${e.heading} ${e.text}`).not.toMatch(ASKS);
      }
    for (const kind of ["freeUsed", "freePaused", "planEnding", "planLate", "planPaused", "planClosed", "planPaymentRefused", "extraDays"] as const)
      for (const params of [{}, { checking: "1" }]) expect(notificationLink({ id: "s:1", kind, params } as unknown as AppNotification)).toMatch(/^\/settings(\/plan|#plan)/);
  });

  it("a theme's checkout and its notice, in every state", () => {
    const theme = { ...findTheme("lamma")!, price: 39 };
    const request = (status: ThemeRequest["status"], more: Partial<ThemeRequest> = {}): ThemeRequest => ({ id: "7", theme: "lamma", amount: 39, reference: "REF-778", sentAt: "2026-12-28T09:00:00.000Z", status, reason: "", receipt: null, ...more });
    const ready = (cliq: string, r: ThemeRequest | null): ThemePayState => ({ is: "ready", info: { cliq: { cliq, name: cliq }, storeNumber: "10420", request: r } });
    const requests = [null, request("waiting"), request("refused"), request("refused", { amount: 29 }), request("received"), request("waiting", { theme: "atelier" })];
    const states: ThemePayState[] = [{ is: "loading" }, { is: "failed", said: null }, ...["", "TESTNAME"].flatMap((cliq) => requests.map((r) => ready(cliq, r)))];
    for (const lang of LANGS) {
      for (const state of states) {
        const pay: ThemePaying = { state, local: false, first: new Map(), read: async () => {}, setRequest: none };
        /* and with the form open to replace the request that waits */
        for (const another of [null, "7"]) {
          const { replaced } = themeCheckout(state, "lamma", 39, another);
          expect(offers(renderToStaticMarkup(<PrefsProvider><ThemePay {...{ lang, theme, pay, replaced }} tile={null} typed="" onType={none} up={{ receipt: another ? { id: "a", name: "receipt.jpg" } : null, busy: false, problem: "", pick: async () => {}, set: none }} onBusy={none} onPrice={none} onGone={none} onOwned={none} onSee={none} onAnother={none} onBack={none} /></PrefsProvider>))).toEqual([]);
        }
      }
      for (const r of requests) for (const listed of [true, false]) expect(offers(renderToStaticMarkup(<ThemePayNotice lang={lang} request={r} listed={listed} onOpen={none} />))).toEqual([]);
      const e = themePaymentRefusedEmail(lang, { theme: "lamma", name: theme.name[lang], reason: "" });
      expect(`${e.subject} ${e.heading} ${e.text}`).not.toMatch(ASKS);
      expect(e.button?.url).toMatch(/\/themes\?theme=lamma&pay=1$/);
    }
    expect(notificationLink({ id: "s:1", kind: "themePaymentRefused", params: { theme: "lamma" } } as unknown as AppNotification)).toBe("/themes?theme=lamma&pay=1");
  });

  /* what a test without a page can't draw (the plan card), and what is added later */
  it("the files a merchant pays from never name it", () => {
    const files = ["PayPlan.tsx", "PlanCard.tsx", "PlanEndPopup.tsx", "PlanLock.tsx", "planPay.ts", "planPayPage.ts", "plans.ts", "ThemeStore.tsx", "ThemePayPanel.tsx", "themePay.ts", "themesContent.ts", "ThemeAccessNotice.tsx"];
    const found = files.flatMap((f) =>
      readFileSync(`components/${f}`, "utf8")
        .replace(/\/\*[\s\S]*?\*\/|^\s*\/\/.*$/gm, "")
        .split("\n")
        /* "Priority support" is something a plan has */
        .filter((line) => ASKS.test(line) && !MISTAKE.test(line) && !/^\s*priority: \{/.test(line))
        .map((line) => `${f}: ${line.trim()}`));
    expect(found).toEqual([]);
  });
});
