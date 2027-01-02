/* «أيام إضافية» on a store's page in Diwan, used as staff use it: the new last day shown is the server's, never one worked
   out here; nothing can be confirmed without it, a reason and a password; and what is sent is exactly what was shown.
   This project tests without a page, so the panel is called by hand with a small stand-in for React's state. */
import { isValidElement, type ReactElement, type ReactNode } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { merchantPlan, PLANS_DEFAULT, type StorePlanRow } from "../plans";

const hand = vi.hoisted(() => ({ on: false, cells: [] as { v: unknown }[], at: 0 }));
vi.mock("react", async (real) => {
  const m = await real<typeof import("react")>();
  const cell = (first: () => unknown) => (hand.cells[hand.at++] ??= { v: first() });
  return {
    ...m,
    useState: (first: unknown) => {
      if (!hand.on) return m.useState(first);
      const c = cell(() => (typeof first === "function" ? (first as () => unknown)() : first));
      return [c.v, (v: unknown) => void (c.v = typeof v === "function" ? (v as (x: unknown) => unknown)(c.v) : v)];
    },
    useRef: (v: unknown) => (hand.on ? cell(() => ({ current: v })).v : m.useRef(v)),
    useCallback: (x: () => unknown, deps: unknown[]) => (hand.on ? x : m.useCallback(x, deps)),
  };
});
const net = vi.hoisted(() => ({
  lang: "en" as "en" | "ar",
  asked: [] as (string | null)[],
  api: { data: null as unknown, error: null as string | null, loading: false },
  again: 0,
  sent: [] as { url: string; body: unknown }[],
  answer: { ok: true, status: 200, data: { result: "ok" } as Record<string, unknown> },
}));
vi.mock("../Prefs", () => ({ usePrefs: () => ({ lang: net.lang }) }));
vi.mock("../saveHold", () => ({ useSaveHold: () => ({ current: null }) }));
vi.mock("./useUnsaved", () => ({ useUnsaved: () => {} }));
vi.mock("./ui", async (real) => ({
  ...(await real<object>()),
  useT: () => (en: string, ar: string) => (net.lang === "ar" ? ar : en),
  useApi: (url: string | null) => {
    net.asked.push(url);
    return { ...net.api, reload: () => void net.again++, follow() {} };
  },
  send: async (url: string, _method: string, body: unknown) => {
    net.sent.push({ url, body });
    return net.answer;
  },
}));

const { ExtraDaysPanel } = await import("./ExtraDays");
const { noDaysText } = await import("./planBits");
const { OwnPasswordField } = await import("./passwordAgain");

const plan = (row: Partial<StorePlanRow>, today = "2026-12-30") =>
  merchantPlan(PLANS_DEFAULT, { plan: null, since: null, paidUntil: null, ...row }, today, 0, { products: 0, pictureBytes: 0, campaignEmails: 0 }, Date.parse("2026-12-30T09:00:00Z"));
const paid = plan({ plan: "growth", paidUntil: "2027-01-10" });

let shown = paid;
let done = 0;
type El = ReactElement<Record<string, unknown> & { children?: ReactNode }>;
const every = (x: ReactNode): El[] => (Array.isArray(x) ? x.flatMap(every) : isValidElement(x) ? [x as El, ...every((x as El).props.children)] : []);
const words = (x: ReactNode): string => (typeof x === "string" || typeof x === "number" ? String(x) : Array.isArray(x) ? x.map(words).join("") : isValidElement(x) ? words((x as El).props.children) : "");
const draw = () => {
  Object.assign(hand, { on: true, at: 0 });
  try {
    return ExtraDaysPanel({ shopId: "7", plan: shown, close: () => {}, done: () => void done++ }) as El;
  } finally {
    hand.on = false;
  }
};
const find = (is: (e: El) => boolean) => every(draw()).find(is)!;
const button = (label: string) => find((e) => typeof e.props.onClick === "function" && words(e.props.children) === label);
const press = (label: string) => (button(label).props.onClick as () => unknown)();
const type = (e: El, value: string) => (e.props.onChange as (x: unknown) => void)({ target: { value } });
const box = () => find((e) => e.type === "input");
const gives = (days: number, until: string, o: object = {}) => Object.assign(net.api, { data: { days, from: "2027-01-10", until, fromToday: false, back: null, ...o }, error: null, loading: false });
const fill = () => {
  type(find((e) => e.type === "textarea"), "Opening trouble");
  (find((e) => e.type === OwnPasswordField).props.onChange as (v: string) => void)("pw");
};
const GIVE = "Give the days";

beforeEach(() => {
  Object.assign(hand, { cells: [], at: 0 });
  Object.assign(net, { lang: "en", asked: [], again: 0, sent: [], answer: { ok: true, status: 200, data: { result: "ok" } } });
  Object.assign(net.api, { data: null, error: null, loading: false });
  shown = paid;
  done = 0;
});

describe("the extra days panel", () => {
  it("asks the server for the date of a number pressed or typed, shows it, and sends exactly that", async () => {
    draw();
    expect(net.asked.at(-1)).toBe(null);
    press("7 days");
    expect(button("7 days").props["aria-pressed"]).toBe(true);
    expect(net.asked.at(-1)).toBe("/api/diwan/shops/7/days?days=7");
    expect(net.asked).toContain("/api/diwan/shops/7/days?back=1");
    expect(button("Take days back")).toBeUndefined();
    /* a date no rule here would give: it is the server's that is shown */
    gives(7, "2027-03-03");
    expect(words(draw())).toContain("New last day: 3 March 2027");
    expect(words(draw())).toContain("Last day now: 10 January 2027");
    expect(button(GIVE).props.disabled).toBe(true);
    fill();
    expect(button(GIVE).props.disabled).toBe(false);
    await press(GIVE);
    expect(net.sent).toEqual([{ url: "/api/diwan/shops/7/days", body: { days: 7, until: "2027-03-03", reason: "Opening trouble", was: { plan: "growth", last: "2027-01-10" }, myPassword: "pw" } }]);
    expect(done).toBe(1);
  });

  it("another number typed: the first one's date is never shown or sent for it", async () => {
    press("7 days");
    gives(7, "2027-01-17");
    fill();
    type(box(), "٢١");
    expect(box().props.value).toBe("21");
    expect(net.asked.at(-1)).toBe("/api/diwan/shops/7/days?days=21");
    expect(words(draw())).not.toContain("17 January");
    expect(button(GIVE).props.disabled).toBe(true);
    await press(GIVE);
    expect(net.sent).toEqual([]);
  });

  it("only whole numbers from 1 to 90 are asked for", () => {
    for (const bad of ["0", "91", "700"]) {
      type(box(), bad);
      expect(words(draw())).toContain("From 1 to 90 days.");
      expect(net.asked.at(-1)).toBe(null);
    }
    type(box(), "-1.5");
    expect(box().props.value).toBe("15");
  });

  it("a store closed or paused: the days count from today, and it says what comes back", () => {
    press("14 days");
    gives(14, "2027-01-13", { from: "2026-12-20", fromToday: true, back: "store" });
    expect(words(draw())).toContain("(passed, so the days count from today)");
    expect(words(draw())).toContain("The store opens again.");
    gives(14, "2027-01-13", { from: "2026-12-20", fromToday: true, back: "orders" });
    expect(words(draw())).toContain("The store takes new orders again.");
    /* suspended: nothing is said to come back */
    gives(14, "2027-01-13", { from: "2026-12-20", fromToday: true });
    expect(words(draw())).not.toMatch(/again/);
  });

  it("the date moved at midnight: it is asked again; changed by somebody else: he is told to reload; a wrong password keeps the form", async () => {
    press("7 days");
    gives(7, "2027-01-17");
    fill();
    for (const [answer, said, ar, again] of [
      [{ ok: false, status: 409, data: { result: "date", until: "2027-01-18" } }, "The new last day has changed since", "تغيّر آخر يوم الجديد", 1],
      [{ ok: false, status: 409, data: { result: "changed" } }, "Reload the page", "أعد تحميل الصفحة", 1],
      [{ ok: false, status: 403, data: { result: "password", why: "wrong" } }, "That is not your password", "كلمة المرور غير صحيحة", 1],
    ] as const) {
      Object.assign(net, { answer });
      await press(GIVE);
      expect(words(draw())).toContain(said);
      /* the language switched while it shows: the same message, in the new one */
      net.lang = "ar";
      expect(words(draw())).toContain(ar);
      expect(words(draw())).not.toContain(said);
      net.lang = "en";
      expect(net.again).toBe(again);
      expect(done).toBe(0);
    }
  });

  it("days given before can be taken back, up to those left, and the merchant is said not to be told", async () => {
    Object.assign(net.api, { data: { most: 81 }, error: null, loading: false });
    press("Take days back");
    expect(words(draw())).toContain("The merchant is not told.");
    type(box(), "82");
    expect(words(draw())).toContain("At most 81 days.");
    expect(net.asked.at(-1)).toBe(null);
    press("All 81 days");
    draw();
    expect(net.asked.at(-1)).toBe("/api/diwan/shops/7/days?days=81&back=1");
    /* an answer about giving is never taken for one about taking back */
    Object.assign(net.api, { data: { most: 81, days: 81, from: "2027-01-10", until: "2027-04-01", fromToday: false, back: null } });
    fill();
    expect(button("Take the days back").props.disabled).toBe(true);
    Object.assign(net.api, { data: { most: 81, days: 81, from: "2027-03-30", until: "2026-12-30", ends: "store" } });
    expect(words(draw())).toContain("New last day: 30 December 2026");
    expect(words(draw())).toContain("the store closes when it ends");
    await press("Take the days back");
    expect(net.sent.at(-1)?.body).toMatchObject({ days: 81, until: "2026-12-30", back: true, reason: "Opening trouble", myPassword: "pw" });
    net.lang = "ar";
    expect(renderToStaticMarkup(draw())).toContain("لا يُبلَّغ التاجر");
  });

  it("a store with no plan sends where its days end as `last`", async () => {
    shown = plan({ freeUsedAt: "2026-12-29T09:00:00Z", freeUsedOf: 5 });
    press("30 days");
    gives(30, "2027-01-31", { from: "2027-01-01" });
    fill();
    await press(GIVE);
    expect(net.sent[0].body).toMatchObject({ days: 30, was: { plan: null, last: "2027-01-01T09:00:00.000Z" } });
  });

  it("in Arabic, with no dash and the days counted", () => {
    net.lang = "ar";
    press("7 أيام");
    gives(7, "2027-01-17");
    const html = renderToStaticMarkup(draw());
    expect(html).toContain("آخر يوم بعد الإضافة: ");
    expect(html).toContain("14 يومًا");
    expect(html).not.toMatch(/[–—]/);
  });
});

it("a store that can't have them says why in one line, one that can says nothing", () => {
  const t = ((en: string) => en) as Parameters<typeof noDaysText>[0];
  expect(noDaysText(t, plan({ plan: "growth" }))).toMatch(/no last day/);
  expect(noDaysText(t, plan({}))).toMatch(/still has free orders/);
  expect(noDaysText(t, paid)).toBe(null);
  expect(noDaysText(t, plan({ freeUsedAt: "2026-12-01T09:00:00Z", freeUsedOf: 5 }))).toBe(null);
  expect(noDaysText(t, plan({ plan: "growth", paidUntil: "2026-01-01" }))).toBe(null);
});
