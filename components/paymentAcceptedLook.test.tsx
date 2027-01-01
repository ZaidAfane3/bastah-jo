/* The pop-up of a confirmed payment as it is drawn (PaymentAccepted.tsx AcceptedBox in DashModal.tsx `bare`): the big check
   only while the plan runs, its title once, and the focus on the title, not on a button. */
import { renderToStaticMarkup } from "react-dom/server";
import { afterAll, beforeAll, expect, it, vi } from "vitest";
import type { BastahPayment } from "./paidToBastah";

vi.mock("next/navigation", () => ({ usePathname: () => "/dashboard", useRouter: () => ({ push: () => {}, replace: () => {}, prefetch: () => {} }), useSearchParams: () => new URLSearchParams() }));
const { AcceptedBox } = await import("./PaymentAccepted");
const { DashModal } = await import("./DashModal");

const payment: BastahPayment = { key: "p17", number: "P-000017", status: "received", plan: "growth", months: 1, theme: null, credits: null, amount: 19.99, day: "2026-12-29", method: "cliq", reference: "CLQ-1", receipt: null, reason: "" };
const box = (lang: "en" | "ar", until: string | null) => renderToStaticMarkup(<AcceptedBox lang={lang} a={{ kind: "plan", id: "1", until, payment }} onClose={() => {}} />);
const count = (h: string, s: string) => h.split(s).length - 1;

beforeAll(() => void vi.useFakeTimers({ now: Date.parse("2026-12-30T09:00:00Z") }));
afterAll(() => void vi.useRealTimers());

it("the big check is there, and not once the plan has ended", () => {
  for (const until of ["2027-01-29", null]) expect(count(box("ar", until), "paid__check")).toBe(1);
  const ended = box("ar", "2026-12-29");
  expect(ended).not.toContain("paid__check");
  expect(ended).not.toContain("paid--check");
  /* the button that renews is the main one, and comes first */
  expect(ended.indexOf("dk-btn--ink")).toBeLessThan(ended.indexOf("dk-btn--ghost"));
  expect(/<a class="dk-btn dk-btn--ink"[^>]*>([^<]*)/.exec(ended)?.[1]).toBe("جدد باقتك");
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
