/* The page where a staff member lets Claude read Diwan (StaffAllow.tsx), in both languages: what must be read before
   Allow is always in view, Allow is sent only from the second step with their own password, and Cancel never asks for it.
   This project tests without a page, so the form is called by hand with a small stand-in for React's state. */
import { isValidElement, type ReactElement, type ReactNode } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

const hand = vi.hoisted(() => ({ on: false, cells: [] as { v: unknown }[], at: 0 }));
vi.mock("react", async (real) => {
  const m = await real<typeof import("react")>();
  const cell = (first: unknown) => (hand.cells[hand.at++] ??= { v: first });
  return {
    ...m,
    useState: (first: unknown) => {
      if (!hand.on) return m.useState(first);
      const c = cell(first);
      return [c.v, (v: unknown) => void (c.v = v)];
    },
    useRef: (v: unknown) => (hand.on ? cell({ current: v }).v : m.useRef(v)),
    useEffect: (f: () => void, deps?: unknown[]) => void (hand.on || m.useEffect(f, deps)),
    /* its message is kept as how to say it (useDiwanMsg), set with this */
    useCallback: <F extends (...a: never[]) => unknown>(f: F, deps: unknown[]) => (hand.on ? f : m.useCallback(f, deps)),
  };
});
const net = vi.hoisted(() => ({ lang: "en" as "en" | "ar", sent: [] as unknown[], answer: { ok: true, status: 200, data: {} as Record<string, unknown> } }));
vi.mock("../Prefs", () => ({ usePrefs: () => ({ lang: net.lang }), LangSwitch: () => null }));
vi.mock("./ui", async (real) => ({
  ...(await real<object>()),
  useT: () => (en: string, ar: string) => (net.lang === "ar" ? ar : en),
  send: async (_url: string, _method: string, body: unknown) => (net.sent.push(body), net.answer),
}));

const { Ask } = await import("./StaffAllow");
const { OwnPasswordField } = await import("./passwordAgain");

type El = ReactElement<Record<string, unknown> & { children?: ReactNode }>;
const every = (x: ReactNode): El[] => (Array.isArray(x) ? x.flatMap(every) : isValidElement(x) ? [x as El, ...every((x as El).props.children)] : []);
const words = (html: string) => html.replace(/<[^>]+>/g, "").replaceAll("&#x27;", "'");

const to = vi.fn();
const over = vi.fn();
let host = "claude.ai";
const draw = () => {
  hand.on = true;
  hand.at = 0;
  const tree = Ask({ id: "r1", asked: { app: "Claude", host }, who: { name: "Lina", email: "lina@example.test" }, onOver: over });
  hand.on = false;
  return tree;
};
const html = () => renderToStaticMarkup(draw());
/* what is read without opening anything */
const inView = () => words(html().replace(/<\/summary>[\s\S]*?<\/details>/g, ""));
const find = (is: (e: El) => boolean) => every(draw()).find(is) as El;
const button = (key: string) => find((e) => e.key === key).props;
const submit = async () => {
  (find((e) => e.type === "form").props.onSubmit as (e: unknown) => void)({ preventDefault() {} });
  await new Promise((r) => setTimeout(r, 0));
};
const type = (v: string) => (find((e) => e.type === OwnPasswordField).props.onChange as (v: string) => void)(v);

beforeEach(() => {
  hand.cells = [];
  net.sent = [];
  net.lang = "en";
  net.answer = { ok: true, status: 200, data: { result: "ok", to: "https://claude.ai/api/mcp/auth_callback?code=c" } };
  host = "claude.ai";
  vi.clearAllMocks();
  vi.stubGlobal("window", { location: { assign: to } });
});

describe("letting Claude read Diwan", () => {
  it.each([
    ["en", ["Claude wants to read Diwan", "Lina", "When you ask about a store's merchant, also their name, email and mobile", "what merchants paid Bastah", "Ticket subjects", "It only reads, for 30 days", "What Claude can't see, and what we keep"], ["Claude never gets customers' names", "a person's name typed there can reach Claude", "We keep who allowed it, when, and on which browser, system and country"]],
    ["ar", ["يريد Claude قراءة Diwan", "Lina", "وعند السؤال عن تاجر متجر: اسمه وبريده وجواله أيضًا", "ما دفعه التجار لبسطة", "مواضيع التذاكر", "يقرأ فقط، لمدة 30 يومًا", "ما لا يراه Claude، وما نحفظه"], ["لا تصل إلى Claude أبدًا أسماء العملاء", "لكن اسم شخص كُتب هناك قد يصل إلى Claude", "نحفظ من سمح به ومتى، والمتصفح والنظام والبلد"]],
  ] as const)("first says what it reads, the rest behind one press (%s)", (lang, seen, folded) => {
    net.lang = lang;
    for (const w of seen) expect(inView()).toContain(w);
    for (const w of folded) {
      expect(inView()).not.toContain(w);
      expect(words(html())).toContain(w);
    }
    expect(html().match(/<li[ >]/g)).toHaveLength(3);
    expect(html()).not.toMatch(/<details[^>]* open/);
    expect(html()).not.toContain('type="password"');
    expect(words(html())).not.toMatch(/[\u2013\u2014]/);
    /* the owner took this line out (2 Jan 2027) */
    for (const w of ["Access goes to", "يذهب إذن القراءة", "started this yourself", "بدأت الربط بنفسك"]) expect(words(html())).not.toContain(w);
  });

  it("warns, in view, about a program on this computer", () => {
    expect(inView()).not.toContain("a program on this computer");
    host = "localhost:5123";
    expect(inView()).toContain("This is a program on this computer");
  });

  it("the first Allow sends nothing: it asks for their password, and only that is sent", async () => {
    await submit();
    expect(net.sent).toEqual([]);
    expect(words(html())).toContain("Verify it's you");
    expect(html()).toContain('type="password"');
    await submit();
    expect(net.sent).toEqual([]);
    expect(words(html())).toContain("Type your own password to allow.");
    type("mine");
    await submit();
    expect(net.sent).toEqual([{ id: "r1", allow: true, myPassword: "mine" }]);
    expect(to).toHaveBeenCalledWith("https://claude.ai/api/mcp/auth_callback?code=c");
  });

  it("a wrong password is said under the field and the step stays; Back forgets it and keeps the request", async () => {
    net.answer = { ok: false, status: 403, data: { result: "password", why: "wrong" } };
    await submit();
    type("not mine");
    await submit();
    expect(words(html())).toContain("That is not your password. Nothing was changed.");
    expect(html()).toContain('type="password"');
    expect([to.mock.calls.length, over.mock.calls.length]).toEqual([0, 0]);
    (button("back").onClick as () => void)();
    expect(inView()).toContain("Claude wants to read Diwan");
    expect(words(html())).not.toContain("That is not your password");
  });

  it("Cancel needs no password, and a request that is over says so", async () => {
    await (button("cancel").onClick as () => Promise<void>)();
    await new Promise((r) => setTimeout(r, 0));
    expect(net.sent).toEqual([{ id: "r1", allow: false }]);
    hand.cells = [];
    net.answer = { ok: false, status: 404, data: { result: "expired" } };
    await submit();
    type("mine");
    await submit();
    expect(over).toHaveBeenCalledWith("expired");
  });
});
