/* The pop-up of a confirmed payment as it is drawn (PaymentAccepted.tsx AcceptedBox in DashModal.tsx `bare`): the big check,
   a refused one's cross, and the sign of a closed store (PlanEndPopup.tsx PlanEndBox), its title once, and the focus on the title, not on a button. */
import { renderToStaticMarkup } from "react-dom/server";
import { afterAll, beforeAll, expect, it, vi } from "vitest";
import type { BastahPayment } from "./paidToBastah";
import { merchantPlan, PLANS_DEFAULT } from "./plans";

vi.mock("next/navigation", () => ({ usePathname: () => "/dashboard", useRouter: () => ({ push: () => {}, replace: () => {}, prefetch: () => {} }), useSearchParams: () => new URLSearchParams() }));
const { AcceptedBox } = await import("./PaymentAccepted");
const { PlanEndBox } = await import("./PlanEndPopup");
const { DashModal } = await import("./DashModal");

const payment: BastahPayment = { key: "p17", number: "P-000017", status: "received", plan: "growth", months: 1, theme: null, credits: null, amount: 19.99, day: "2026-12-29", method: "cliq", reference: "CLQ-1", receipt: null, reason: "" };
const box = (lang: "en" | "ar", until: string | null) => renderToStaticMarkup(<AcceptedBox lang={lang} a={{ kind: "plan", id: "1", until, payment }} onClose={() => {}} />);
const count = (h: string, s: string) => h.split(s).length - 1;

beforeAll(() => void vi.useFakeTimers({ now: Date.parse("2026-12-30T09:00:00Z") }));
afterAll(() => void vi.useRealTimers());

it("the big check is there; a refused one has the cross, why, and sends it again first", () => {
  for (const until of ["2027-01-29", null]) expect([count(box("ar", until), "paid__ink"), box("ar", until).includes("paid__no")]).toEqual([1, false]);
  const refused = (p: Partial<BastahPayment>, lang: "en" | "ar" = "ar") => renderToStaticMarkup(<AcceptedBox lang={lang} a={{ kind: "plan", id: "1", until: null, payment: { ...payment, key: "r1", number: null, status: "refused", reason: "لم نجد حوالة بهذا الرقم.", ...p } }} onClose={() => {}} />);
  const h = refused({});
  expect(h).toContain("paid__no");
  for (const t of ["لم يتأكد تحويلك", "لم نجد حوالة بهذا الرقم.", "CLQ-1"]) expect(h).toContain(t);
  for (const t of ["تأكدت دفعتك", "فعّالة", "رقم الدفعة"]) expect(h).not.toContain(t);
  expect(h.indexOf("dk-btn--ink")).toBeLessThan(h.indexOf("dk-btn--ghost"));
  expect(h).toContain('href="/settings/plan?plan=growth"');
  expect(refused({ plan: null, theme: { id: "lamma", en: "Lamma", ar: "لمّة" } })).toContain('href="/themes?theme=lamma&amp;pay=1"');
  expect(refused({ plan: null, credits: 50 }, "en")).toContain("Send it again");
  /* staff may leave no reason */
  expect(refused({ reason: "" })).not.toContain("السبب");
});

it("the closed sign only once the plan ended, with the title and text the site says everywhere", () => {
  const end = (lang: "en" | "ar", until: string, first = false) => renderToStaticMarkup(<PlanEndBox lang={lang} plan={merchantPlan(PLANS_DEFAULT, { plan: "growth", since: null, paidUntil: until, sentInTime: false }, "2026-12-30", 0, { products: 1, pictureBytes: 0, campaignEmails: 0 })} first={first} onClose={() => {}} />);
  for (const [lang, title] of [["ar", "متجرك مغلق لأن باقتك انتهت"], ["en", "Your store is closed because your plan ended"]] as const) {
    const h = end(lang, "2026-12-29");
    expect([count(h, "paid__sign"), count(h, title), count(h, "data-autofocus")]).toEqual([1, 1, 1]);
  }
  /* the first time: the last day on the calendar, what to pay, and that he didn't */
  for (const [lang, title, pay] of [["ar", "انتهت باقتك ولم\u00a0تدفع، فأغلقنا متجرك", "ادفع الآن"], ["en", "Your plan ended and you didn", "Pay now"]] as const) {
    const h = end(lang, "2026-12-29", true);
    expect([count(h, "paid__cal"), count(h, "paid__sign"), count(h, title), count(h, pay)]).toEqual([1, 0, 1, 1]);
    for (const t of ["<b>29</b>", "19.99", 'href="/settings/plan?plan=growth"']) expect(h).toContain(t);
  }
  expect(end("ar", "2026-12-31", true)).not.toContain("paid__cal");
  const soon = end("ar", "2026-12-31");
  expect(soon).toContain("تنتهي باقتك غدًا");
  expect(soon).not.toContain("paid__sign");
});

it("its title is said once and takes the focus; no button opens with a ring", () => {
  for (const [lang, title] of [["en", "Your payment is confirmed"], ["ar", "تأكدت دفعتك"]] as const) {
    const h = box(lang, "2027-01-29");
    expect(count(h, title)).toBe(1);
    expect(count(h, "data-autofocus")).toBe(1);
    expect(h).toMatch(/<h2 id="payment-accepted-title" tabindex="-1" data-autofocus="true">/i);
    expect(h).toContain('aria-labelledby="payment-accepted-title"');
  }
});

it("only a bare pop-up loses its title bar, buttons' row and own scrolling", () => {
  const modal = (bare: boolean) => renderToStaticMarkup(<DashModal bare={bare} title="T-itle" onClose={() => {}} labelId="l" closeLabel="Close" footer="F-ooter">B-ody</DashModal>);
  const marks = (h: string) => ["T-itle", "F-ooter", "max-h-", "flex-1 overflow-y-auto", "paid__x", "B-ody", 'aria-label="Close"'].map((s) => h.includes(s));
  expect(marks(modal(false))).toEqual([true, true, true, true, false, true, true]);
  expect(marks(modal(true))).toEqual([false, false, false, false, true, true, true]);
});
