/* The payment page for a plan (PayPlan.tsx) in each state, and what it makes of the server's answer (planPayPage.ts) */
import { renderToStaticMarkup } from "react-dom/server";
import { readFileSync } from "node:fs";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { PayPlanBody } from "./PayPlan";
import { PlansLink } from "./PlanCard";
import { cliqTimeNote, payPlanHref, type PlanPayInfo, type PlanRequest } from "./planPay";
import { answerNotice, askedAmount, changedSince, firstSeen, fixedDay, payState, pickedPlan, samplePay, showPlan, type PayState } from "./planPayPage";
import { PrefsProvider } from "./Prefs";

/* the receipt he uploaded, as the page holds it (TransferReceipt.tsx) */
const his = vi.hoisted(() => ({ receipt: null as { id: string; name: string } | null }));
vi.mock("./TransferReceipt", async (real) => ({ ...(await real<object>()), useReceipt: () => ({ receipt: his.receipt, busy: false, problem: "", pick: async () => {}, set: () => {} }) }));
vi.mock("next/navigation", () => ({ usePathname: () => "/settings/plan", useRouter: () => ({}), useSearchParams: () => new URLSearchParams() }));

const today = "2026-12-28";
const none = () => {};
const base = samplePay("growth", "2027-01-17", today);
const info = (more: Partial<PlanPayInfo> = {}): PlanPayInfo => ({ ...base, cliq: { cliq: "TESTNAME", name: "Test Holder" }, storeNumber: "1042", ...more });
const request = (more: Partial<PlanRequest> = {}): PlanRequest => ({ id: "7", plan: "pro", amount: 39.99, reference: "REF-778", sentAt: "2026-12-28T09:00:00.000Z", status: "waiting", reason: "", receipt: null, ...more });
const draw = (lang: "ar" | "en", state: PayState, asked: string | null = null, local = false) =>
  renderToStaticMarkup(
    <PrefsProvider>
      <PayPlanBody lang={lang} state={state} asked={asked} local={local} onPick={none} onSent={none} onStale={none} onRetry={none} />
    </PrefsProvider>,
  );
const ready = (i: PlanPayInfo): PayState => ({ is: "ready", info: i });

describe("the page's state", () => {
  it("is ready only with the server's own answer", () => {
    expect(payState({ status: 200, data: { result: "ok", ...info() } }).is).toBe("ready");
    for (const r of [null, { status: 500, data: {} }, { status: 401, data: { result: "signed-out" } }, { status: 200, data: { result: "ok" } }]) expect(payState(r).is).toBe("failed");
  });
  it("opens on the plan in the address, then the refused one, then his own", () => {
    expect(pickedPlan("basic", info({ request: request({ status: "refused" }) }))).toBe("basic");
    expect(pickedPlan("gold", info({ request: request({ status: "refused" }) }))).toBe("pro");
    expect(pickedPlan(null, info())).toBe("growth");
    expect(pickedPlan(null, info({ plan: null }))).toBeNull();
    expect(payPlanHref("pro")).toBe("/settings/plan?plan=pro");
  });
  it("says the last day for sure only while the plan he is on is still paid", () => {
    expect(fixedDay(info(), { kind: "renew", starts: null }, today)).toBe(true);
    expect(fixedDay(info({ paidUntil: "2026-12-20" }), { kind: "renew", starts: null }, today)).toBe(false);
    /* his transfer was sent by that day: the month goes on from it, whichever day it is confirmed */
    expect(fixedDay(info({ paidUntil: "2026-12-20", sentInTime: true }), { kind: "renew", starts: null }, today)).toBe(true);
    expect(fixedDay(info({ paidUntil: "2026-12-20", sentInTime: true }), { kind: "change", starts: null }, today)).toBe(false);
    expect(fixedDay(info(), { kind: "change", starts: null }, today)).toBe(false);
  });
});

describe("picking a plan, and news while the page is open", () => {
  afterEach(() => vi.unstubAllGlobals());
  it("puts the plan in the address with a state Next reads: the browser's own one carries Next's mark, and useSearchParams never hears of it", () => {
    const replaceState = vi.fn();
    vi.stubGlobal("window", { history: { state: { __NA: true }, replaceState } });
    showPlan("pro");
    expect(replaceState).toHaveBeenCalledWith(null, "", "/settings/plan?plan=pro");
  });
  it("knows what changed since he first saw it, for the plan he picked", () => {
    const first = info();
    const dearer = info({ plans: first.plans.map((p) => (p.id === "pro" ? { ...p, price: 49.99 } : p)) });
    expect(changedSince(first, first, "pro")).toBeNull();
    expect(changedSince(first, dearer, "pro")).toBe("price");
    expect(changedSince(first, dearer, "basic")).toBeNull();
    expect(changedSince(first, info({ cliq: { cliq: "NEWNAME", name: "Test Holder" } }), "basic")).toBe("cliq");
    expect(changedSince(null, dearer, "pro")).toBeNull();
    expect(changedSince(info({ cliq: { cliq: "", name: "" } }), first, "pro")).toBeNull();
  });
  it("a confirmed transfer is settled: what changed before it is no longer said, what changes after it is", () => {
    const old = { cliq: "OLDNAME", name: "Test Holder" };
    const priced = (price: number, more: Partial<PlanPayInfo> = {}) => info({ plans: base.plans.map((p) => (p.id === "pro" ? { ...p, price } : p)), ...more });
    const waiting = priced(39.99, { cliq: old, request: request() });
    const received = priced(49.99, { request: request({ status: "received" }) });
    const first = firstSeen(firstSeen(null, waiting), received);
    expect(changedSince(first, received, "pro")).toBeNull();
    /* the same when the request was sent from another tab, so the page never saw it wait */
    expect(changedSince(firstSeen(priced(39.99), received), received, "pro")).toBeNull();
    const later = priced(59.99, { request: received.request });
    expect(changedSince(firstSeen(first, later), later, "pro")).toBe("price");
    /* a refused one is not settled: he may have paid by the old page */
    const refused = priced(49.99, { cliq: old, request: request({ status: "refused" }) });
    expect(changedSince(firstSeen(waiting, refused), refused, "pro")).toBe("price");
  });
  it("a page opened while paying was closed counts from when it opens", () => {
    const closed = firstSeen(null, info({ cliq: { cliq: "", name: "" } }));
    expect(closed).toBeNull();
    const first = firstSeen(closed, info());
    expect(changedSince(first, info({ cliq: { cliq: "NEWNAME", name: "Test Holder" } }), "pro")).toBe("cliq");
    /* closed for a while: what he saw before still counts */
    expect(firstSeen(first, info({ cliq: { cliq: "", name: "" } }))).toBe(first);
  });
  it("reads again only for an answer to the request that waits", () => {
    const at = Date.parse(request().sentAt);
    const refused = { id: "s:9", kind: "planPaymentRefused", at: at + 1 };
    expect(answerNotice([{ id: "s:10", kind: "orderPlaced", at: at + 2 }, refused], request())).toBe("s:9");
    expect(answerNotice([{ ...refused, kind: "paymentReceived" }], request())).toBe("s:9");
    expect(answerNotice([{ ...refused, at: at - 1 }], request())).toBeNull();
    expect(answerNotice([refused], request({ status: "refused" }))).toBeNull();
    expect(answerNotice([refused], null)).toBeNull();
  });
});

describe("the receipt first", () => {
  afterEach(() => void (his.receipt = null));
  const asked = { en: ["Transfer number", "I&#x27;ve paid", "within 5 to 60 minutes"], ar: ["رقم التحويل", "دفعت<", "خلال 5 إلى 60 دقيقة"] };
  it("before it: where to send the money and the upload box, with no number, no button and no time; after it: all three", () => {
    for (const lang of ["en", "ar"] as const) {
      const before = draw(lang, ready(info()), "pro");
      for (const x of ["TESTNAME", 'type="file"', lang === "ar" ? "ارفع الإيصال" : "Upload the receipt"]) expect(before).toContain(x);
      for (const x of [...asked[lang], "<form"]) expect(before).not.toContain(x);
      his.receipt = { id: "a", name: "transfer 1.jpg" };
      const after = draw(lang, ready(info()), "pro");
      for (const x of [...asked[lang], "transfer 1.jpg", lang === "ar" ? "تغيير" : "Change"]) expect(after).toContain(x);
      his.receipt = null;
    }
  });
  it("what changed is said before it too, and his waiting request names it", () => {
    expect(draw("en", ready(info({ request: request({ status: "refused", amount: 29.99 }) })))).toContain("Your last request was for");
    for (const [lang, title] of [["en", "Transfer receipt"], ["ar", "إيصال التحويل"]] as const) {
      expect(draw(lang, ready(info({ request: request({ receipt: { id: "a", name: "transfer 1.jpg" } }) })))).toMatch(new RegExp(`${title}</dt><dd[^>]*><bdi[^>]*>transfer 1.jpg`));
      expect(draw(lang, ready(info({ request: request() })))).not.toContain(title);
    }
  });
  it("CliQ says it is picked by its colour, with no dot", () => {
    const tile = draw("en", ready(info()), "pro").match(/role="radio" aria-checked="true".*?<\/div>/)![0];
    expect(tile).toContain("bg-dk-tint");
    expect(tile).not.toContain("rounded-full");
  });
});

describe("the page", () => {
  /* the form as it is once the receipt is in */
  beforeEach(() => void (his.receipt = { id: "a", name: "transfer 1.jpg" }));
  afterEach(() => void (his.receipt = null));
  it("says what he is paid until now apart from what this payment makes it", () => {
    const html = draw("en", ready(info({ plan: "pro", paidUntil: "2027-01-28", plans: samplePay("pro", "2027-01-28", today).plans })));
    expect(html).toContain("Paid until 28 January 2027");
    expect(html).toMatch(/With this payment, paid until<\/span> <b[^>]*>28 February 2027/);
  });
  it("says a transfer was confirmed, over his own plan", () => {
    const i = info({ request: request({ status: "received", plan: "growth" }) });
    expect(draw("en", ready(i))).toMatch(/Your transfer was confirmed.*Launch, paid until 17 January 2027/);
    expect(draw("ar", ready(i))).toContain("تأكد وصول تحويلك");
    expect(pickedPlan(null, info({ plan: "pro", request: request({ status: "received", plan: "growth" }) }))).toBe("pro");
  });
  it("shows where to send the money, how much, his store number, and when it starts", () => {
    const html = draw("en", ready(info()), "pro");
    for (const x of ["TESTNAME", "Test Holder", "39.99", "1042", "18 January 2027", "I&#x27;ve paid"]) expect(html).toContain(x);
    expect(draw("ar", ready(info()), "pro")).toContain("دفعت");
  });
  it("promises another plan for its first day, not within the hour, on the page and while it is checked", () => {
    const up = info();
    const starts = String(up.plans.find((p) => p.id === "pro")?.starts);
    const sent = info({ request: request({ plan: "pro" }) });
    for (const lang of ["en", "ar"] as const)
      for (const html of [draw(lang, ready(up), "pro"), draw(lang, ready(sent))]) {
        expect(html).toContain(cliqTimeNote(lang, "plan", starts));
        expect(html).not.toContain(cliqTimeNote(lang, "plan"));
      }
    expect(cliqTimeNote("en", "plan", "2027-01-18")).toContain("18 January 2027");
    expect(draw("en", ready(info({ request: request({ plan: "growth" }) })))).toContain(cliqTimeNote("en", "renewal"));
  });
  it("shows a card and Apple Pay beside CliQ, off and coming soon", () => {
    for (const [lang, soon] of [["en", "Coming soon"], ["ar", "قريبًا"]] as const) {
      const html = draw(lang, ready(info()), "pro");
      for (const logo of ["cliq-tight.png", "visa.png", "mastercard.svg", "applepay.png"]) expect(html).toContain(`/logos/${logo}`);
      expect(html.split(soon)).toHaveLength(3);
      expect(html.match(/role="radio"[^>]*aria-disabled="true"/g)).toHaveLength(2);
    }
  });
  it("asks for nothing until a plan is picked", () => {
    const html = draw("en", ready(info({ plan: null, paidUntil: null })));
    expect(html).not.toContain("TESTNAME");
    expect(html).not.toContain("<form");
  });
  it("takes no payment while Bastah has no CliQ name: it says so, and never leads to a support ticket", () => {
    for (const [lang, soon] of [["en", "You can pay for your plan here soon."], ["ar", "سيتاح دفع الباقة من هنا قريبًا."]] as const)
      for (const asked of ["pro", null]) {
        const html = draw(lang, ready(info({ cliq: { cliq: "", name: "" } })), asked);
        expect(html).toContain(soon);
        expect(html).not.toContain("<form");
        expect(html).not.toContain("/support");
      }
  });
  it("says how soon he gets it, beside the button and while he waits, for a plan and for one more month, in both languages", () => {
    const words = {
      en: { plan: "You get your plan within 5 to 60 minutes after you send the request.", renewal: "Your new month is added within 5 to 60 minutes after you send the request." },
      ar: { plan: "تحصل على باقتك خلال 5 إلى 60 دقيقة من إرسال الطلب.", renewal: "يُضاف شهرك الجديد خلال 5 إلى 60 دقيقة من إرسال الطلب." },
    };
    for (const lang of ["en", "ar"] as const) {
      const { plan, renewal } = words[lang];
      /* he is on Launch, paid for: one more month of it; another plan is the next test. With his days over, Growth is his at once. */
      for (const [asked, said, other] of [["growth", renewal, plan]] as const)
        for (const i of [info(), info({ request: request({ plan: asked }) })]) {
          const html = draw(lang, ready(i), asked);
          expect(html.split(said)).toHaveLength(2);
          expect(html).not.toContain(other);
        }
      expect(draw(lang, ready(info({ plan: null, paidUntil: null, plans: samplePay(null, null, today).plans })), "growth")).toContain(plan);
      expect(draw(lang, ready(info({ cliq: { cliq: "", name: "" } })), "pro")).not.toContain(plan);
      expect(cliqTimeNote(lang, "theme")).toContain(lang === "ar" ? "الثيم خلال 5 إلى 60 دقيقة" : "the theme within 5 to 60 minutes");
    }
  });
  it("waits calmly with the request, and offers no second payment", () => {
    const html = draw("en", ready(info({ request: request() })), "basic");
    for (const x of ["REF-778", "39.99", "Send another request"]) expect(html).toContain(x);
    expect(html).not.toContain("<form");
    expect(draw("ar", ready(info({ request: request() })))).toContain("أرسل طلبًا آخر");
    /* nowhere to send another to while Bastah has no CliQ name */
    expect(draw("en", ready(info({ request: request(), cliq: { cliq: "", name: "" } })))).not.toContain("Send another request");
  });
  it("offers no withdrawing in either language", () => {
    const page = readFileSync("components/PayPlan.tsx", "utf8");
    expect(page).not.toMatch(/withdr|سحب|"DELETE"/i);
  });
  it("knows what the request he replaces was for, when the price is another now", () => {
    const i = (status: PlanRequest["status"]) => info({ request: request({ status, amount: 29.99 }) });
    expect([askedAmount(i("waiting"), "pro"), askedAmount(i("refused"), "pro"), askedAmount(i("received"), "pro"), askedAmount(i("waiting"), "basic")]).toEqual([29.99, 29.99, null, null]);
  });
  it("shows why one was refused, and the form to send it again", () => {
    const html = draw("en", ready(info({ request: request({ status: "refused", reason: "No transfer with this number" }) })));
    expect(html).toContain("No transfer with this number");
    expect(html).toContain("<form");
  });
  it("says it when the refused request was for another price than now, with both amounts, for that plan only", () => {
    const refused = (amount: number) => ready(info({ request: request({ status: "refused", amount }) }));
    expect(draw("en", refused(29.99))).toMatch(/Your last request was for [^<]*29\.99[^<]*price is now [^<]*39\.99/);
    expect(draw("ar", refused(29.99))).toMatch(/كان طلبك الأخير بمبلغ [^<]*29\.99[^<]*39\.99/);
    expect(draw("en", refused(29.99)).match(/role="alert"/g)).toHaveLength(1);
    expect(draw("en", refused(39.99))).not.toContain("Your last request was for");
    expect(draw("en", refused(29.99), "basic")).not.toContain("Your last request was for");
  });
  it("says another plan starts after the one he is on, with the day, and that this one starts at once when the old one ended", () => {
    expect(draw("en", ready(info()), "pro")).toContain("You keep the Launch plan until its last paid day. This one starts on 18 January 2027.");
    expect(draw("ar", ready(info()), "basic")).toContain("تبقى على باقة الانطلاقة حتى آخر يوم مدفوع فيها، ثم تبدأ هذه الباقة في");
    expect(draw("en", ready(info()), "pro")).not.toContain("if confirmed today");
    const ended = ready(info({ paidUntil: "2026-12-20", plans: samplePay("growth", "2026-12-20", today).plans }));
    expect(draw("en", ended, "pro")).toContain("It starts the day your transfer is confirmed.");
  });
  it("shows the next plan he paid for, and nothing to pay until it starts", () => {
    const next = { plan: "pro", from: "2027-01-18", until: "2027-02-17" } as const;
    const html = draw("en", ready(info({ next })), "basic");
    expect(html).toContain("The Growth plan starts by itself on 18 January 2027");
    expect(html).not.toMatch(/<form|TESTNAME|radio/);
    expect(draw("ar", ready(info({ next })))).toContain("باقتك التالية مدفوعة");
  });
  it("opens the plans page in the same tab, from here and from Settings, so its buttons come back to the payment page", () => {
    for (const [lang, href] of [["en", "/en/pricing"], ["ar", "/pricing"]] as const) {
      const link = draw(lang, ready(info()), "pro").match(new RegExp(`<a [^>]*href="${href}#compare"[^>]*>`))?.[0];
      expect(link).toBeTruthy();
      expect(link).not.toContain("target");
      expect(renderToStaticMarkup(<PlansLink lang={lang} className="x">x</PlansLink>)).toBe(`<a href="${href}" class="x">x</a>`);
    }
    const card = readFileSync("components/PlanCard.tsx", "utf8");
    expect(card).not.toContain("_blank");
  });
  it("asks before a receipt or a typed number is left behind, in both languages", () => {
    const page = readFileSync("components/PayPlan.tsx", "utf8");
    expect(page).toMatch(/useLeaveGuard\(!local && formShown && \(typed\.trim\(\) !== "" \|\| up\.busy \|\| \(up\.receipt !== null/);
  });
  it("shows no CliQ name in the tour", () => {
    const html = draw("en", ready(base), "pro", true);
    expect(html).toContain("nothing is sent");
    expect(html).not.toMatch(/Copy the CliQ name|>sample</);
  });
  it("has no long dash in either language", () => {
    for (const lang of ["ar", "en"] as const)
      for (const i of [info(), info({ request: request() }), info({ request: request({ status: "refused", reason: "x", amount: 29.99 }) }), info({ request: request({ status: "received" }) }), info({ cliq: { cliq: "", name: "" } })])
        expect(draw(lang, ready(i), "pro")).not.toMatch(/[–—]/);
  });
});
