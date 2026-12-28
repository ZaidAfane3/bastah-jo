/* The payment page for a plan (PayPlan.tsx) in each state, and what it makes of the server's answer (planPayPage.ts) */
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import { PayPlanBody } from "./PayPlan";
import { payPlanHref, type PlanPayInfo, type PlanRequest } from "./planPay";
import { fixedDay, payState, pickedPlan, samplePay, type PayState } from "./planPayPage";
import { PrefsProvider } from "./Prefs";

vi.mock("next/navigation", () => ({ usePathname: () => "/settings/plan", useRouter: () => ({}), useSearchParams: () => new URLSearchParams() }));

const today = "2026-12-28";
const none = () => {};
const base = samplePay("growth", "2027-01-17", today);
const info = (more: Partial<PlanPayInfo> = {}): PlanPayInfo => ({ ...base, cliq: { cliq: "TESTNAME", name: "Test Holder" }, storeNumber: "1042", ...more });
const request = (more: Partial<PlanRequest> = {}): PlanRequest => ({ id: "7", plan: "pro", amount: 39.99, reference: "REF-778", sentAt: "2026-12-28T09:00:00.000Z", status: "waiting", reason: "", ...more });
const draw = (lang: "ar" | "en", state: PayState, asked: string | null = null, local = false) =>
  renderToStaticMarkup(
    <PrefsProvider>
      <PayPlanBody lang={lang} state={state} asked={asked} local={local} onPick={none} onSent={none} onStale={none} onWithdraw={none} onRetry={none} />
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
  it("says the last day for sure only when renewing a plan still paid", () => {
    expect(fixedDay(info(), "renew", today)).toBe(true);
    expect(fixedDay(info({ paidUntil: "2026-12-20" }), "renew", today)).toBe(false);
    expect(fixedDay(info(), "change", today)).toBe(false);
  });
});

describe("the page", () => {
  it("shows where to send the money, how much, his store number, and what his days left become", () => {
    const html = draw("en", ready(info()), "pro");
    for (const x of ["TESTNAME", "Test Holder", "39.99", "1042", "9 days", "I&#x27;ve paid"]) expect(html).toContain(x);
    expect(draw("ar", ready(info()), "pro")).toContain("دفعت");
  });
  it("asks for nothing until a plan is picked", () => {
    const html = draw("en", ready(info({ plan: null, paidUntil: null })));
    expect(html).not.toContain("TESTNAME");
    expect(html).not.toContain("<form");
  });
  it("takes no payment while Bastah has no CliQ name: only the way to support, the ticket naming the plan", () => {
    const html = draw("en", ready(info({ cliq: { cliq: "", name: "" } })), "pro");
    expect(html).not.toContain("<form");
    expect(html).toContain("/support?plan=pro&amp;about=start");
    expect(draw("en", ready(info({ cliq: { cliq: "", name: "" } })))).toContain("/support?plan=growth&amp;about=renew");
  });
  it("waits calmly with the request, and offers no second payment", () => {
    const html = draw("en", ready(info({ request: request() })), "basic");
    for (const x of ["REF-778", "39.99", "Withdraw the request"]) expect(html).toContain(x);
    expect(html).not.toContain("<form");
  });
  it("shows why one was refused, and the form to send it again", () => {
    const html = draw("en", ready(info({ request: request({ status: "refused", reason: "No transfer with this number" }) })));
    expect(html).toContain("No transfer with this number");
    expect(html).toContain("<form");
  });
  it("shows no CliQ name in the tour", () => {
    const html = draw("en", ready(base), "pro", true);
    expect(html).toContain("nothing is sent");
    expect(html).not.toMatch(/Copy the CliQ name|>sample</);
  });
  it("has no long dash in either language", () => {
    for (const lang of ["ar", "en"] as const)
      for (const i of [info(), info({ request: request() }), info({ request: request({ status: "refused", reason: "x" }) }), info({ cliq: { cliq: "", name: "" } })])
        expect(draw(lang, ready(i), "pro")).not.toMatch(/[–—]/);
  });
});
