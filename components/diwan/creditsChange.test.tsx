/* The form that adds or removes a store's photo credits by hand (CreditsChange.tsx): what it shows and what it sends.
   React's state is kept here by hand, so its save can be pressed without a browser. The server's own rules are tested with
   a real database in server/photoCredits.pg.test.ts. */
import type { ReactElement, ReactNode } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

const h = vi.hoisted(() => ({ lang: "en" as "en" | "ar", states: [] as unknown[], refs: [] as { current: unknown }[], at: 0, rat: 0, url: "", api: {} as Record<string, unknown>, send: vi.fn(), reload: vi.fn(), done: vi.fn() }));
vi.mock("react", async (real) => {
  const r = await real<typeof import("react")>();
  return {
    ...r,
    useState: (first: unknown) => {
      const i = h.at++;
      if (i >= h.states.length) h.states.push(typeof first === "function" ? (first as () => unknown)() : first);
      return [h.states[i], (v: unknown) => (h.states[i] = typeof v === "function" ? (v as (x: unknown) => unknown)(h.states[i]) : v)];
    },
    useRef: (v: unknown) => (h.refs[h.rat] ??= { current: v }, h.refs[h.rat++]),
    useId: () => "x",
    useCallback: (f: unknown) => f,
  };
});
vi.mock("../Prefs", async (real) => ({ ...(await real<object>()), usePrefs: () => ({ lang: h.lang }) }));
vi.mock("./ui", async (real) => ({
  ...(await real<object>()),
  useT: () => (en: string, ar: string) => (h.lang === "ar" ? ar : en),
  useFmt: () => ({ num: (n: number) => n.toLocaleString("en-GB") }),
  useApi: (url: string) => ((h.url = url), h.api),
  send: h.send,
}));
vi.mock("./useUnsaved", () => ({ useUnsaved: () => {}, useAskUnsaved: () => (f: () => void) => f() }));
vi.mock("./shopBits", () => ({ StoreNo: ({ n }: { n: number }) => <span>#{n}</span> }));
vi.mock("./passwordAgain", async (real) => ({ ...(await real<object>()), OwnPasswordField: () => <input data-own /> }));
vi.mock("./dialogs", () => ({ Dialog: (p: { title: string; body: ReactNode; children: ReactNode; footer: ReactNode }) => <div>{p.title}{p.body}{p.children}{p.footer}</div> }));

import { CreditsChange } from "./CreditsChange";

/* its states in order: remove, typed, reason, own password, busy, error */
const typed = (remove: boolean, n: string, reason = "Sorry for the bad photos", pass = "secret") => void (h.states = [remove, n, reason, pass, false, {}]);
const has = (balance: number, change: number) => void (h.api = { data: { result: "ok", balance, change, after: balance + change >= 0 ? balance + change : null }, error: null, loading: false, reload: h.reload });
const draw = () => ((h.at = 0), (h.rat = 0), CreditsChange({ shopId: "7", name: "Olive", number: 82883, onClose: () => {}, onDone: h.done }) as ReactElement<{ onSubmit: () => void }>);
const text = () => renderToStaticMarkup(draw()).replace(/<[^>]+>/g, " ").replace(/\s+/g, " ");
const press = async () => (draw().props.onSubmit(), await new Promise((r) => setTimeout(r)));

beforeEach(() => {
  h.lang = "en";
  h.refs = [];
  for (const f of [h.send, h.reload, h.done]) f.mockReset();
  h.send.mockResolvedValue({ ok: true, status: 200, data: { result: "ok" } });
});

describe("adding or removing photo credits by hand", () => {
  it("shows what he has now and after, as the server says, in both languages", () => {
    typed(false, "20");
    has(47, 20);
    expect(text()).toMatch(/Olive.*#82883.*Credits now 47 photos.*Credits after 67 photos/);
    expect(h.url).toBe("/api/diwan/shops/7/credits?change=20");
    h.lang = "ar";
    typed(true, "20");
    has(47, -20);
    expect(text()).toMatch(/الرصيد الآن 47 صورة.*الرصيد بعد التعديل 27 صورة.*اخصم من الرصيد/);
    expect(h.url).toBe("/api/diwan/shops/7/credits?change=-20");
  });

  it("sends the change with the balance it showed, once however often it is pressed", async () => {
    typed(true, "20");
    has(47, -20);
    const form = draw();
    form.props.onSubmit();
    form.props.onSubmit();
    await new Promise((r) => setTimeout(r));
    expect(h.send.mock.calls).toEqual([["/api/diwan/shops/7/credits", "POST", { change: -20, was: 47, reason: "Sorry for the bad photos", myPassword: "secret" }]]);
    expect(h.done).toHaveBeenCalledTimes(1);
  });

  it("sends nothing until the number, the reason, the password and the server's answer are there", async () => {
    const all = () => (typed(false, "20"), has(47, 20));
    const missing: Record<string, () => unknown> = {
      "no number": () => typed(false, ""),
      "too many at once": () => typed(false, "1001"),
      "short reason": () => typed(false, "20", "no"),
      "no password": () => typed(false, "20", undefined, ""),
      "more than he has": () => (typed(true, "48"), has(47, -48)),
      "an answer about another number": () => has(47, 2),
      "still asking": () => void (h.api = { ...h.api, loading: true }),
      "not loaded": () => void (h.api = { ...h.api, error: "x" }),
    };
    for (const [why, change] of Object.entries(missing)) {
      all();
      change();
      await press();
      expect(h.send, why).not.toHaveBeenCalled();
      expect(renderToStaticMarkup(draw()), why).toMatch(/type="submit"[^>]*disabled/);
    }
    typed(true, "48");
    has(47, -48);
    expect(text()).toContain("Not enough to remove");
  });

  it("asks again when his credits changed meanwhile, and says why when it is refused", async () => {
    for (const [data, words, ar, again] of [
      [{ result: "changed", balance: 50 }, "credits changed while this was open", "تغيّر رصيد هذا المتجر أثناء فتح هذه النافذة", 1],
      [{ result: "too-few", balance: 5 }, "have that many credits. Nothing was changed.", "رصيد المتجر أقل من هذا العدد", 1],
      [{ result: "password", why: "wrong" }, "That is not your password", "كلمة المرور غير صحيحة", 0],
    ] as const) {
      h.reload.mockReset();
      h.refs = [];
      typed(true, "20");
      has(47, -20);
      h.send.mockResolvedValueOnce({ ok: false, status: 409, data });
      await press();
      expect(text().toLowerCase()).toContain(words.toLowerCase());
      /* the language switched while it shows: the same message, in the new one */
      h.lang = "ar";
      expect(text()).toContain(ar);
      h.lang = "en";
      expect(h.reload).toHaveBeenCalledTimes(again);
      expect(h.done).not.toHaveBeenCalled();
    }
  });
});
