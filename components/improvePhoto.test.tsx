/* The Improve photo window (ImprovePhoto.tsx) when the last photo goes while it is open: another tab used it, so the server
   answers that none is left. React's state is kept here by hand, so its buttons can be pressed without a browser. */
import { isValidElement, type ReactElement, type ReactNode } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

const h = vi.hoisted(() => ({ states: [] as unknown[], at: 0, call: vi.fn() }));
vi.mock("react", async (real) => ({
  ...(await real<object>()),
  useState: (first: unknown) => {
    const i = h.at++;
    if (i >= h.states.length) h.states.push(typeof first === "function" ? (first as () => unknown)() : first);
    return [h.states[i], (v: unknown) => void (h.states[i] = v)];
  },
  useRef: (v: unknown) => ({ current: v ?? true }),
  useEffect: () => {},
  useCallback: (f: unknown) => f,
}));
vi.mock("./merchantApi", () => ({ merchantCall: h.call, onServer: () => true }));
vi.mock("next/link", () => ({ default: (p: { href: string; children: ReactNode }) => <a href={p.href}>{p.children}</a> }));

import { ImprovePhoto } from "./ImprovePhoto";

const done = { id: "7", photo: "/media/1", style: "clean" as const, status: "done" as const };
const info = { on: true as const, limit: 30, used: 29, full: false, credits: 0, paying: false, accepted: true, keepDays: 30, open: [] as (typeof done)[] };
let now: Parameters<typeof ImprovePhoto>[0]["info"] = info;
const draw = () => ((h.at = 0), ImprovePhoto({ lang: "en", photo: "/media/1", product: { id: null, name: "" }, info: now, max: 8, full: false, onInfo: async () => null, onUse: () => {}, onClose: () => {} }));
const html = () => renderToStaticMarkup(draw());
const find = (n: ReactNode, words: string): ReactElement<{ onClick: () => void }> | null => {
  if (Array.isArray(n)) return n.reduce<ReturnType<typeof find>>((a, x) => a ?? find(x, words), null);
  if (!isValidElement<{ children?: ReactNode; onClick?: () => void }>(n)) return null;
  return n.type === "button" && n.props.children === words ? (n as ReactElement<{ onClick: () => void }>) : find(n.props.children, words);
};
const press = async (words: string) => (find(draw(), words)!.props.onClick(), await new Promise((r) => setTimeout(r)));

beforeEach(() => {
  h.states = [];
  h.call.mockReset();
  now = info;
});

describe("the last photo went meanwhile", () => {
  it("the first press says so in place of the styles, not as an error", async () => {
    for (const [result, words] of [["limit", "used all your free photos"], ["full", "free photos for this month are used up"]]) {
      h.states = [];
      h.call.mockResolvedValueOnce({ status: 409, data: { result } });
      expect(html()).toContain('type="radio"');
      await press("Improve photo");
      expect(html()).toContain(words);
      expect(html()).toContain('href="/settings/photo-credits"');
      expect(html()).not.toMatch(/type="radio"|pp-err/);
    }
    /* read again after his credits came: he can go on */
    now = { ...info, credits: 20 };
    expect(html()).toContain('type="radio"');
    expect(html()).not.toContain("/settings/photo-credits");
  });
  it("Try again says so, and the photo he has stays to be used", async () => {
    now = { ...info, open: [done] };
    h.call.mockResolvedValueOnce({ status: 409, data: { result: "limit" } });
    await press("Try again");
    expect(html()).toContain("/api/photo-edits/7/picture");
    expect(html()).toContain("out of photo credits");
    expect(find(draw(), "Try again")).toBeNull();
    expect(find(draw(), "Use")).not.toBeNull();
  });
  it("another refusal stays what it was", async () => {
    h.call.mockResolvedValueOnce({ status: 429, data: { result: "slow-down" } });
    await press("Improve photo");
    expect(html()).toMatch(/role="alert" class="pp-err[^>]*><svg.*<\/svg>That&#x27;s many photos/);
    expect(html()).toContain('type="radio"');
  });
});
