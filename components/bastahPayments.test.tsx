/* «دفعاتك لبسطة» (BastahPayments.tsx): the list, one payment with its receipt, and the words of the pop-up, in both languages */
import { readFileSync } from "node:fs";
import { renderToStaticMarkup } from "react-dom/server";
import { expect, it, vi } from "vitest";

vi.mock("next/navigation", () => ({ usePathname: () => "/settings/payments", useRouter: () => ({ push: () => {}, replace: () => {}, prefetch: () => {} }), useSearchParams: () => new URLSearchParams() }));
vi.mock("./DashModal", () => ({ DashModal: (p: { title: string; children: React.ReactNode; footer: React.ReactNode }) => <div>{p.title}{p.children}{p.footer}</div> }));
const { PaymentsBody } = await import("./BastahPayments");
const { AcceptedBox } = await import("./PaymentAccepted");
const { StatusChip } = await import("./payLook");
const { boughtText, paymentNumber, readPaymentNumber } = await import("./paidToBastah");
const { notificationLink } = await import("./notifications");
const { tourPayments } = await import("./demoData");
import type { BastahPayment } from "./paidToBastah";
import type { Lang } from "./content";

const plan: BastahPayment = { key: "p17", number: "P-000017", status: "received", plan: "growth", months: 1, theme: null, credits: null, amount: 19.99, day: "2026-12-29", method: "cliq", reference: "CLQ-1", receipt: null, reason: "" };
const theme: BastahPayment = { ...plan, key: "p18", number: "P-000018", plan: null, months: null, theme: { id: "lamma", en: "Lamma", ar: "لَمّة" }, amount: 39, reference: "CLQ-2" };
const waiting: BastahPayment = { ...plan, key: "r3", number: null, status: "waiting", reference: "CLQ-3" };
const refused: BastahPayment = { ...waiting, key: "r2", status: "refused", reason: "Not in our account" };
const pack: BastahPayment = { ...plan, key: "p19", number: "P-000019", plan: null, months: null, credits: 50, amount: 7.5, reference: "CLQ-4" };
const packRefused: BastahPayment = { ...pack, key: "c5", number: null, status: "refused", reason: "Not in our account" };
const all = [waiting, theme, plan, refused, pack, packRefused];
const html = (lang: Lang, open: string | null, payments = all) =>
  renderToStaticMarkup(<PaymentsBody lang={lang} state={{ is: "ready", store: { name: "My shop", number: "48213" }, payments }} open={open} onRetry={() => {}} />);
const words = (h: string) => h.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ");

it("each payment is a row that opens it, with its numbers, amount and state", () => {
  const h = html("en", null);
  for (const p of all) expect(h).toContain(`href="/settings/payments?payment=${p.key}"`);
  const t = words(h);
  for (const said of ["The Launch plan, 1 month", "Lamma theme", "Photo credits: 50 photos", "P-000017", "CLQ-2", "19.99", "39", "Paid", "Being checked", "Not confirmed"]) expect(t).toContain(said);
  const ar = words(html("ar", null));
  for (const said of ["باقة", "شهر واحد", "ثيم لَمّة", "رصيد الصور: 50 صورة", "رقم الدفعة P-000017", "رقم التحويل", "قيد التحقق", "لم تُؤكَّد"]) expect(ar).toContain(said);
});

it("one paid: every detail and a receipt to print, never called a tax invoice", () => {
  const h = html("en", "p17");
  for (const said of ["Payment receipt", "P-000017", "The Launch plan, 1 month", "19.99", "CLQ-1", "My shop", "48213", "Paid", "Print the receipt"]) expect(words(h)).toContain(said);
  expect(h).toContain("data-paper");
  expect(words(html("ar", "p17"))).toContain("إيصال دفع");
  for (const l of ["en", "ar"] as const) for (const k of [null, "p17", "r2"]) expect(html(l, k)).not.toMatch(/invoice|فاتورة|\btax\b|ضريب/i);
});

it("one not paid has no receipt: why, and where to send it again", () => {
  const no = html("en", "r2");
  expect(words(no)).toContain("Not in our account");
  expect(no).toContain("Send it again");
  expect(words(html("en", "r3"))).toContain("once Bastah&#x27;s team confirms the transfer");
  for (const k of ["r2", "r3"]) {
    expect(html("en", k)).not.toContain("Print the receipt");
    expect(html("en", k)).not.toContain("Payment receipt");
    expect(html("en", k)).not.toContain("Payment number");
  }
});

it("photo credits: a receipt with the number of photos, and one refused is sent again from their own page", () => {
  for (const said of ["Payment receipt", "P-000019", "Photo credits: 50 photos", "7.5", "Print the receipt"]) expect(words(html("en", "p19"))).toContain(said);
  const no = html("ar", "c5");
  expect(words(no)).toContain("رصيد الصور: 50 صورة");
  expect(no).toContain('href="/settings/photo-credits"');
  expect(no).not.toContain('href="/settings/plan');
});

it("his transfer receipt opens from its payment's details, paid or not, and stays off the paper", () => {
  const file = { id: "a".repeat(64), name: "bank.png", picture: true };
  for (const p of all) {
    const with_ = (receipt: BastahPayment["receipt"], lang: Lang = "en") => html(lang, p.key, [{ ...p, receipt }]);
    expect(with_(file)).toMatch(new RegExp(`print:hidden"><dt[^>]*>Transfer receipt</dt><dd[^>]*><a href="/api/plan/receipt/${file.id}"[^>]*>Open the receipt<`));
    expect(words(with_({ ...file, picture: false }, "ar"))).toContain("إيصال التحويل نزّل الإيصال (PDF)");
    /* one from before receipts were asked for */
    expect(with_(null)).not.toContain("Transfer receipt");
    expect(with_(null)).not.toContain("/api/plan/receipt");
  }
});

it("a payment that is not his says so and leads back; none yet leads to his plan", () => {
  expect(html("en", "p999")).toContain("in your store&#x27;s payments");
  expect(html("en", "p999")).not.toContain("P-000999");
  expect(html("en", null, [])).toContain("No payments yet");
});

it("a refused transfer offers to send it again, until it was paid", () => {
  const refused = { ...plan, key: "r5", number: null, status: "refused" as const, reason: "Not found" };
  expect(html("en", "r5", [refused])).toContain("Send it again");
  expect(html("en", "r5", [{ ...refused, over: true }])).not.toContain("Send it again");
});

it("the pop-up never says a plan is active that is over by now, or that the store no longer has", () => {
  vi.useFakeTimers({ now: Date.parse("2026-12-30T09:00:00Z") });
  const box = (lang: "en" | "ar", until: string | null) => renderToStaticMarkup(<AcceptedBox lang={lang} a={{ kind: "plan", id: "1", until, payment: plan }} onClose={() => {}} />);
  for (const until of ["2026-12-30", "2027-01-29"]) expect(words(box("en", until))).toContain("your plan is active");
  for (const [lang, active, ended, renew] of [["en", "your plan is active", "Your plan has ended since", "Renew your plan"], ["ar", "وباقتك فعّالة", "انتهت مدة باقتك بعدها", "جدد باقتك"]] as const) {
    const late = words(box(lang, "2026-12-29"));
    expect(late).toContain(ended);
    expect(late).toContain(renew);
    expect(late).not.toContain(active);
    expect(words(box(lang, null))).not.toContain(active);
    expect(words(box(lang, null))).not.toContain(ended);
  }
  expect(box("en", "2026-12-29")).toContain('href="/settings/plan?plan=growth"');
  vi.useRealTimers();
});

it("the pop-up says what was accepted and leads to that payment", () => {
  vi.useFakeTimers({ now: Date.parse("2026-12-30T09:00:00Z") });
  for (const [lang, title, p, kind, said] of [["en", "Your payment is confirmed", plan, "plan", "your plan is active"], ["ar", "تأكدت دفعتك", theme, "theme", "وأصبح الثيم لك"], ["en", "Your payment is confirmed", pack, "credits", "added to your credits"], ["ar", "تأكدت دفعتك", pack, "credits", "وأُضيفت الصور إلى رصيدك"]] as const) {
    const h = renderToStaticMarkup(<AcceptedBox lang={lang} a={{ kind, id: "1", until: kind === "plan" ? "2027-01-29" : null, payment: p }} onClose={() => {}} />);
    for (const w of [title, said, p.number!, boughtText(p, lang)]) expect(words(h)).toContain(w);
    expect(h).toContain(`href="/settings/payments?payment=${p.key}"`);
    expect(h.includes(lang === "en" ? "Paid until" : "مدفوعة حتى")).toBe(kind === "plan");
    expect(h.includes('href="/settings/photo-credits"')).toBe(kind === "credits");
  }
  vi.useRealTimers();
});

it("the number: written one way, read back as typed", () => {
  expect([paymentNumber(17), paymentNumber("1234567")]).toEqual(["P-000017", "P-1234567"]);
  for (const typed of ["P-000017", "p17", " P 17 ", "P-٠٠٠٠١٧"]) expect(readPaymentNumber(typed)).toBe("17");
  for (const typed of ["17", "48213", "P-", "P-0", "PAY17", "P-17x"]) expect(readPaymentNumber(typed)).toBeNull();
});

it("the bell's «payment received» opens the page, and the tour has payments of its own", () => {
  expect(notificationLink({ id: "1", kind: "paymentReceived", at: 0, read: false, params: {} } as never)).toBe("/settings/payments");
  const { payments } = tourPayments("ar");
  expect(payments.length).toBeGreaterThan(2);
  expect(payments.map((p) => p.day)).toEqual(payments.map((p) => p.day).sort().reverse());
});

it("one colour and one mark for each state: green paid, amber being checked, red not confirmed (owner, 30 Dec 2026)", () => {
  const seen = (["received", "waiting", "refused"] as const).map((is) => renderToStaticMarkup(<StatusChip is={is}>{is}</StatusChip>));
  for (const [i, colour] of ["bg-success-fill", "bg-dk-warn-tint", "bg-dk-bad-tint"].entries()) expect(seen.map((h) => h.includes(colour))).toEqual([0, 1, 2].map((x) => x === i));
  /* the order status's rectangle, not a pill (owner, 30 Dec 2026) */
  for (const h of seen) expect([h.includes("rounded-[7px]"), h.includes("rounded-full")]).toEqual([true, false]);
  /* never by the colour alone: a different drawing in each */
  expect(new Set(seen.map((h) => /<svg.*<\/svg>/.exec(h)?.[0])).size).toBe(3);
  /* and nothing moves for who asked for less motion */
  const css = readFileSync("components/payLook.css", "utf8");
  const still = /reduced-motion: reduce\) \{\n {2}([^{]*)\{ animation: none/.exec(css)?.[1] ?? "";
  for (const [, name] of css.matchAll(/^(\.pl-[\w-]+)(?:\.[\w-]+)?(?:::\w+)? \{[^}]*animation: /gm)) expect(still).toContain(name);
});
