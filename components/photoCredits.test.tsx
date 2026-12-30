/* «رصيد الصور» / "Photo credits": the packs' prices and rules, his page and what it makes of the server's answers, the
   "Improve photo" window with and without credits, and Diwan's parts (the packs card, a waiting payment, the history) */
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { ADJUST_MAX, changeOf, cleanPhotoCredits, creditsAnswer, creditsChanged, creditsShown, creditsState, joinLines, offers, packPrice, PHOTO_CREDITS_DEFAULT, photosText, type CreditLine, type CreditRequest, type PhotoCreditsInfo } from "./photoCredits";
import { ImprovePhoto } from "./ImprovePhoto";
import { PhotoCreditsBody } from "./PhotoCredits";
import { PrefsProvider } from "./Prefs";

const his = vi.hoisted(() => ({ receipt: null as { id: string; name: string } | null, api: {} as Record<string, unknown>, params: "" }));
vi.mock("./TransferReceipt", async (real) => ({ ...(await real<object>()), useReceipt: () => ({ receipt: his.receipt, busy: false, problem: "", pick: async () => {}, set: () => {} }) }));
vi.mock("next/navigation", () => ({ usePathname: () => "/settings/photo-credits", useParams: () => ({}), useRouter: () => ({ replace: () => {}, push: () => {} }), useSearchParams: () => new URLSearchParams(his.params) }));
const answerOf = (url: string | null) => ({ data: (url && his.api[Object.keys(his.api).find((k) => url.startsWith(k)) ?? ""]) ?? null, error: null, loading: false, reload: () => {}, follow: () => {}, more: null, loadMore: () => {} });
vi.mock("@/components/diwan/ui", async (real) => ({ ...(await real<object>()), useApi: answerOf, useMore: answerOf }));

const none = () => {};
const text = (html: string) => html.replace(/<[^>]+>/g, " ").replace(/&#x27;/g, "'").replace(/&quot;/g, '"').replace(/\s+/g, " ");
const line = (id: number, o: Partial<CreditLine> = {}): CreditLine => ({ id: String(id), kind: "used", amount: -1, balance: id, at: "2026-12-30T09:00:00.000Z", ...o });
const info = (o: Partial<PhotoCreditsInfo> = {}): PhotoCreditsInfo => ({
  on: true, limit: 30, used: 12, credits: 18, cliq: { cliq: "TESTNAME", name: "Test Holder" }, storeNumber: "10042",
  packs: [{ credits: 20, price: 3 }, { credits: 50, price: 7.5 }, { credits: 100, price: 15 }], request: null, history: [], next: null, ...o,
});
const request = (o: Partial<CreditRequest> = {}): CreditRequest => ({ id: "7", credits: 50, amount: 7.5, reference: "REF-778", sentAt: "2026-12-30T09:00:00.000Z", status: "waiting", reason: "", receipt: { id: "r", name: "r.png" }, ...o });
const draw = (i: PhotoCreditsInfo, lang: "ar" | "en" = "en") => renderToStaticMarkup(<PrefsProvider><PhotoCreditsBody lang={lang} info={i} onSent={none} onStale={none} /></PrefsProvider>);

beforeEach(() => Object.assign(his, { receipt: null, api: {}, params: "" }));

describe("the packs", () => {
  it("cost what the owner said: 20 for 3, 50 for 7.5, 100 for 15", () => {
    expect(PHOTO_CREDITS_DEFAULT.packs.map((n) => packPrice(PHOTO_CREDITS_DEFAULT, n))).toEqual([3, 7.5, 15]);
    /* whole fils, with nothing lost to the computer's fractions */
    expect(packPrice({ each: 0.145, min: 1, packs: [1, 2, 3] }, 3)).toBe(0.435);
    expect(packPrice({ each: 0.29, min: 1, packs: [1, 2, 3] }, 100)).toBe(29);
  });
  it("are saved only when they follow the rules", () => {
    const ok = { each: 0.2, min: 10, packs: [10, 40, 80] };
    expect(cleanPhotoCredits({ ...ok, more: 1 })).toEqual(ok);
    const bad = [{ each: 0 }, { each: -0.1 }, { each: 0.1555 }, { each: "0.15" }, { each: NaN }, { min: 0 }, { min: 1.5 }, { min: 11 }, { packs: [10, 40] }, { packs: [10, 10, 80] }, { packs: [40, 10, 80] }, { packs: [10, 40, 1e6] }, { packs: [10, 40, null] }, { packs: null }];
    for (const b of bad) expect(cleanPhotoCredits({ ...ok, ...b }), JSON.stringify(b)).toBeNull();
    expect(cleanPhotoCredits(null)).toBeNull();
  });
  it("are counted in good Arabic", () => {
    expect([1, 2, 5, 50, 100].map((n) => photosText(n, "ar"))).toEqual(["صورة واحدة", "صورتان", "5 صور", "50 صورة", "100 صورة"]);
    expect([1, 50].map((n) => photosText(n, "en"))).toEqual(["1 photo", "50 photos"]);
  });
});

describe("what the page makes of the answers", () => {
  it("is ready only with the server's own answer, and Settings shows it only when there is something to see", () => {
    expect(creditsState({ status: 200, data: { result: "ok", ...info() } }).is).toBe("ready");
    for (const r of [null, { status: 500, data: {} }, { status: 200, data: { result: "ok" } }]) expect(creditsState(r).is).toBe("failed");
    const off = info({ on: false, credits: 0 });
    expect(creditsShown(off)).toBe(false);
    for (const o of [{ on: true }, { credits: 3 }, { history: [line(1)] }, { request: request() }]) expect(creditsShown({ ...off, ...o })).toBe(true);
  });
  it("knows what changed since he first saw it", () => {
    const dearer = info({ packs: [{ credits: 20, price: 4 }, { credits: 50, price: 7.5 }] });
    expect(creditsChanged(info(), dearer, dearer.packs[0])).toBe("price");
    expect(creditsChanged(info(), dearer, dearer.packs[1])).toBeNull();
    expect(creditsChanged(info(), info({ cliq: { cliq: "NEW", name: "" } }), info().packs[0])).toBe("cliq");
    /* it only opened meanwhile */
    expect(creditsChanged(info({ cliq: { cliq: "", name: "" } }), info(), info().packs[0])).toBeNull();
  });
  it("a waiting request being corrected keeps its own pack and price", () => {
    const now = info({ packs: [{ credits: 30, price: 9 }, { credits: 50, price: 15 }, { credits: 90, price: 27 }] });
    expect(offers(now, request())).toEqual([{ credits: 30, price: 9 }, { credits: 50, price: 7.5 }, { credits: 90, price: 27 }]);
    expect(offers(now, request({ credits: 40, amount: 6 })).map((p) => p.credits)).toEqual([30, 40, 50, 90]);
    expect(offers(now, null)).toEqual(now.packs);
  });
  it("hears Bastah's answer from the bell, only one that came after he sent it", () => {
    const at = Date.parse(request().sentAt);
    const n = (kind: string, ms: number) => ({ id: `${kind}${ms}`, kind, at: at + ms });
    expect(creditsAnswer([n("themePaid", 5), n("creditsRefused", 5), n("creditsAdded", -5)], request(), at)).toBe("creditsRefused5");
    expect(creditsAnswer([n("creditsAdded", -5)], request(), at)).toBeNull();
    /* credits staff changed by hand are heard with no request too, once the page is open */
    expect(creditsAnswer([n("creditsAdjusted", 5)], null, at)).toBe("creditsAdjusted5");
    expect(creditsAnswer([n("creditsAdjusted", -5)], null, at)).toBeNull();
    expect(creditsAnswer([n("creditsAdded", 5)], request({ status: "received" }), at)).toBeNull();
  });
  it("keeps the older lines he opened under the newest ones", () => {
    const shown = { history: [line(5), line(4), line(3), line(2)], next: "2" };
    expect(joinLines(shown, { history: [line(6), line(5), line(4)], next: "4" })).toEqual({ history: [line(6), line(5), line(4), line(3), line(2)], next: "2" });
    expect(joinLines(shown, { history: [line(9), line(8)], next: "8" })).toEqual({ history: [line(9), line(8)], next: "8" });
    expect(joinLines(null, { history: [], next: null })).toEqual({ history: [], next: null });
  });
});

describe("his page", () => {
  it("shows the balance, the free photos left, the three packs, and that unused credits aren't refunded before he pays", () => {
    const t = text(draw(info()));
    for (const s of ["18 photos", "18 of 30", "20 photos", "50 photos", "100 photos", "7.5", "TESTNAME", "Test Holder", "10042", "Nothing yet."]) expect(t).toContain(s);
    expect(t.indexOf("Unused credits can't be refunded, unless the mistake is ours.")).toBeGreaterThan(0);
    expect(t.indexOf("Unused credits can't be refunded")).toBeLessThan(t.indexOf("Send it by CliQ"));
    /* no number box or button before the receipt is in */
    expect(draw(info())).not.toContain("<form");
    his.receipt = { id: "r", name: "r.png" };
    expect(text(draw(info()))).toContain("I've paid");
    expect(text(draw(info(), "ar"))).toContain("لا يُسترد ثمن الرصيد غير المستخدم، إلا إذا كان الخطأ منا.");
  });
  it("after he sends it, says what the owner wrote and offers no second payment", () => {
    const html = draw(info({ request: request() }));
    expect(text(html)).toContain("We received your request. Your credits will be added after we confirm the payment.");
    expect(text(html)).toContain("Send another request");
    expect(html).not.toContain('type="radio"');
    expect(text(draw(info({ request: request() }), "ar"))).toContain("استلمنا طلبك. سيُضاف رصيدك بعد أن نؤكد الدفعة.");
  });
  it("refused: the reason, on the same pack; when that offer changed, support first", () => {
    const refused = request({ status: "refused", reason: "No transfer arrived" });
    const html = draw(info({ request: refused }));
    expect(text(html)).toContain("No transfer arrived");
    expect(html).toMatch(/value="50"[^>]*checked|checked=""[^>]*value="50"/);
    expect(text(html)).not.toContain("that offer has changed");
    expect(text(draw(info({ request: refused, packs: [{ credits: 20, price: 3 }] })))).toContain("Your last request was for 50 photos at 7.5");
  });
  it("switched off: the credits and the record stay, and nothing can be bought", () => {
    const html = draw(info({ on: false, history: [line(18), line(19, { kind: "added", amount: 20 })] }));
    const t = text(html);
    for (const s of ["is off right now. Your credits stay as they are.", "18 photos", "A photo you made", "-1", "+20", "Left: 19"]) expect(t).toContain(s);
    expect(html).not.toContain('type="radio"');
    expect(t).not.toContain("TESTNAME");
  });
  it("a change by Bastah's staff is a line of his record, in words that don't say who or why", () => {
    const i = info({ history: [line(5, { kind: "adjusted", amount: -13, balance: 5 }), line(4, { kind: "adjusted", amount: 18, balance: 18 })] });
    for (const s of ["Changed by Bastah", "-13", "Left: 5", "+18"]) expect(text(draw(i))).toContain(s);
    expect(text(draw(i, "ar"))).toContain("تعديل من بسطة");
  });
  it("without a CliQ name, paying isn't open yet", () => {
    const t = text(draw(info({ cliq: { cliq: "", name: "" } })));
    expect(t).toContain("You can buy credits here soon.");
    expect(t).not.toContain("Send it by CliQ");
  });
});

describe("a change by hand", () => {
  it("is a whole number, up to the most at once, below zero to remove", () => {
    expect([1, -1, ADJUST_MAX, -ADJUST_MAX].map(changeOf)).toEqual([1, -1, 1000, -1000]);
    for (const v of [0, -0, 1.5, "20", null, undefined, NaN, ADJUST_MAX + 1, -ADJUST_MAX - 1]) expect(changeOf(v), String(v)).toBeNull();
  });
  it("is told in the bell with the number and the balance, in his language", async () => {
    const { serverNotificationText, notificationLink } = await import("./notifications");
    const n = (credits: string, balance: string) => ({ id: "s:1", kind: "creditsAdjusted", params: { credits, balance } }) as unknown as Parameters<typeof notificationLink>[0];
    expect(serverNotificationText(n("20", "70"), "en")).toBe("Bastah added credits for 20 photos to your store. You now have credits for 70 photos.");
    expect(serverNotificationText(n("-2", "1"), "ar")).toBe("خصمت بسطة من رصيد صورك: صورتان. رصيدك الآن: صورة واحدة.");
    expect(notificationLink(n("20", "70"))).toBe("/settings/photo-credits");
  });
});

describe("the Improve photo window", () => {
  const ai = { on: true as const, limit: 30, used: 12, full: false, credits: 0, paying: false, accepted: true, keepDays: 30, open: [] };
  const window_ = (o: object, lang: "ar" | "en" = "en") => renderToStaticMarkup(createElement(ImprovePhoto, { lang, photo: "/p.jpg", product: { id: null, name: "" }, info: { ...ai, ...o }, max: 8, full: false, onInfo: async () => null, onUse: none, onClose: none }));
  const link = 'href="/settings/photo-credits"';
  it("counts the free ones first, then his credits", () => {
    expect(text(window_({}))).toContain("18 of 30 free photos left this month");
    expect(text(window_({ credits: 5 }))).toContain("Photo credits: 5");
    const t = window_({ used: 30, credits: 5 });
    expect(text(t)).toContain("Each new photo uses 1 credit. You have 5.");
    expect(t).not.toContain(link);
    expect(text(window_({ used: 30, credits: 2 }, "ar"))).toContain("تُخصم كل صورة جديدة من رصيدك، وفيه صورتان");
  });
  const done = { open: [{ id: "8", photo: "/q.jpg", style: "clean" as const, status: "done" as const }, { id: "7", photo: "/p.jpg", style: "clean" as const, status: "done" as const }] };
  it("with none left opens on what happened and where to buy some, in place of the styles and the consent", () => {
    for (const [o, en, ar] of [
      [{ used: 30 }, /You're out of photo credits You've used all your free photos this month\. They come back on 1 \w+\. You can buy separate credits/, /نفد رصيد صورك استخدمت كل صورك المجانية هذا الشهر، وتعود في 1 \S+\. تستطيع شراء رصيد منفصل واستخدامه فور تأكيد الدفعة\./],
      [{ full: true }, /Bastah's free photos for this month are used up\. They come back on 1 \w+\. You can buy/, /نفدت صور بسطة المجانية لهذا الشهر/],
      /* a plan without free photos is not told that he used them */
      [{ limit: 0, used: 0 }, /You're out of photo credits Your plan has no free photos\. You can buy/, /نفد رصيد صورك لا تشمل باقتك صورًا مجانية\./],
    ] as const) {
      for (const [lang, words, buy] of [["en", en, "Buy credits"], ["ar", ar, "اشترِ رصيدًا"]] as const) {
        const html = window_({ ...o, accepted: false }, lang);
        expect(text(html).replace(/&#x27;/g, "'")).toMatch(words);
        /* a link in this tab, so the product form asks before anything typed is left (leaveWatch.ts) */
        expect(html).toMatch(new RegExp(`<a (?![^>]*target)[^>]*${link}[^>]*>${buy}<`));
        expect(html).not.toMatch(/type="radio"|type="checkbox"|pp-hint|pp-err|role="alert"/);
      }
    }
    expect(window_({ full: true, credits: 1 })).not.toContain(link);
    expect(window_({ limit: 0, used: 0, credits: 1 })).not.toContain(link);
  });
  it("while his payment is being checked says that, and doesn't ask for another", () => {
    const html = window_({ used: 30, paying: true });
    expect(text(html)).toMatch(/Your payment is being checked.*You don(&#x27;|')t need to pay again\..*See the payment/);
    expect(text(html)).not.toMatch(/Buy credits|out of photo/);
    expect(html).toContain(link);
    expect(text(window_({ used: 30, paying: true }, "ar"))).toMatch(/دفعتك قيد التحقق.*شاهد الدفعة/);
    /* with photos left nothing stops him */
    expect(window_({ paying: true })).not.toContain(link);
  });
  it("a photo already made stays and can be used when it was the last one", () => {
    const html = window_({ used: 30, ...done });
    expect(html).toContain("/api/photo-edits/7/picture");
    expect(text(html)).toMatch(/out of photo credits.*Buy credits Use $/);
    expect(html).toMatch(/<button(?![^>]*disabled)[^>]*>Use</);
    expect(html).not.toMatch(/type="radio"|Try again/);
    expect(window_({ ...done })).toMatch(/Try again/);
  });
});

describe("Diwan", () => {
  const page = async (at: () => Promise<{ default: React.ComponentType }>) => renderToStaticMarkup(<PrefsProvider>{createElement((await at()).default)}</PrefsProvider>);
  const of = { shopId: "4", shop: "Zaytoon", owner: "Owner", storeNumber: 10042, at: "2026-12-30T09:00:00.000Z" };
  it("the Photos page: free and paid apart, the income, and no button that changes a credit line", async () => {
    his.params = "view=credits";
    his.api = {
      "/api/diwan/photos?view=overview": { made: 120, paid: 34, failed: 2, total: 3000, costUsd: 1.6, incomeJod: 22.5, keepDays: 30, on: true, ready: true },
      "/api/diwan/photos?view=credits": { shop: null, next: null, rows: [
        { ...of, id: "3", kind: "returned", amount: 1, balance: 50, by: null, reason: null, paid: null, product: "Soap" },
        { ...of, id: "4", kind: "adjusted", amount: -7, balance: 43, by: "Omar", reason: "Added twice by mistake", paid: null, product: "" },
        { ...of, id: "2", kind: "used", amount: -1, balance: 49, by: null, paid: null, product: "Soap" },
        { ...of, id: "1", kind: "added", amount: 50, balance: 50, by: "Rana", paid: { jod: 7.5, reference: "REF-9" }, product: "" },
      ] },
    };
    const html = await page(() => import("@/app/diwan/(console)/photos/page"));
    const t = text(html);
    for (const s of ["120", "34", "22.5", "+50", "-1", "+1", "Rana", "REF-9", "استُخدم لصورة", "أُعيد: فشلت الصورة", "Soap", "-7", "Omar", "تعديل يدوي", "Added twice by mistake"]) expect(t).toContain(s);
    const table = html.slice(html.indexOf("<table"), html.indexOf("</table>"));
    expect(table).not.toMatch(/<button|<input|<form/);
  });
  it("a waiting credit payment: the store, the pack, the amount, the number and the time, with both answers", async () => {
    const { PlanTransfers } = await import("./diwan/PlanTransfers");
    his.api = { "/api/diwan/plan-requests": { cliq: true, rows: [], themes: [], credits: [{ ...of, id: "9", suspended: false, amount: "7.500", reference: "REF-9", receipt: null, sentAt: of.at, current: { plan: null, paidUntil: null }, credits: 50 }] } };
    const t = text(renderToStaticMarkup(<PrefsProvider>{createElement(PlanTransfers as React.ComponentType<any>, { onRecorded: none })}</PrefsProvider>));
    for (const s of ["Zaytoon", "رصيد صور: 50 صورة", "7.50", "REF-9", "30 ديسمبر", "تأكيد", "رفض"]) expect(t).toContain(s);
  });
});
