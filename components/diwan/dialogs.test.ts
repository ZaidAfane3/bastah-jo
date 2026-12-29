/* A Diwan dialog that stays open after its answer came has the focus again (dialogs.tsx Dialog, focusBack.ts): the button
   pressed was off meanwhile, so the browser dropped the focus to the page. No browser here: a few elements that know only
   what is asked of them, and Dialog drawn by hand. */
import type { ReactElement } from "react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";

const hand = vi.hoisted(() => ({ cells: [] as { v: unknown }[], at: 0, effects: [] as (() => void)[] }));
vi.mock("react", async (real) => {
  const cell = (first: unknown) => (hand.cells[hand.at++] ??= { v: first });
  return {
    ...(await real<object>()),
    useRef: (v: unknown) => cell({ current: v }).v,
    useId: () => "id",
    useContext: () => ({ lang: "en" }),
    useEffect: (run: () => void, deps: unknown[]) => {
      const c = cell(null);
      if (Array.isArray(c.v) && deps.every((x, i) => Object.is(x, (c.v as unknown[])[i]))) return;
      c.v = deps;
      hand.effects.push(run);
    },
  };
});
vi.mock("react-dom", () => ({ createPortal: (x: unknown) => x }));
vi.mock("../saveHold", () => ({ useSaveHold: () => ({ current: null }) }));
vi.mock("../scrollLock", () => ({ holdScroll: () => () => {} }));
vi.mock("./ui", () => ({ area: "", field: "", Btn: () => null, useT: () => (en: string) => en }));
const { Dialog } = await import("./dialogs");

class El {
  isConnected = true;
  disabled = false;
  kids: El[] = [];
  constructor(public name: string) {}
  contains = (x: El): boolean => x === this || this.kids.some((k) => k.contains(x));
  matches = () => this.disabled;
  closest = () => null;
  querySelector = (sel: string) => (sel === "[data-autofocus]" ? this.kids.find((k) => k.name === "marked") ?? null : null);
  querySelectorAll = () => this.kids;
  focus() {
    doc.activeElement = this;
  }
}
let doc: { activeElement: El; body: El };
let panel: El;
let button: El;
beforeEach(() => {
  Object.assign(hand, { cells: [], at: 0, effects: [] });
  vi.stubGlobal("HTMLElement", El);
  vi.stubGlobal("HTMLInputElement", class {});
  vi.stubGlobal("HTMLButtonElement", class {});
  const body = new El("body");
  doc = { activeElement: body, body };
  vi.stubGlobal("document", doc);
  [panel, button] = [new El("panel"), new El("button")];
  panel.kids = [new El("cancel"), button];
});
afterEach(() => vi.unstubAllGlobals());

/* the dialog as it is drawn, and the focus moving onto something in it, as the browser tells the page */
const draw = (busy: boolean) => {
  hand.at = 0;
  const view = Dialog({ title: "T", onClose: () => {}, footer: null, busy }) as ReactElement<{ children: ReactElement<Record<string, unknown>> }>;
  const form = view.props.children.props;
  (form.ref as { current: unknown }).current = panel;
  hand.effects.splice(0).forEach((f) => f());
  return (el: El) => {
    el.focus();
    (form.onFocus as (e: object) => void)({ target: el, currentTarget: panel });
  };
};
/* pressed: the button is off while the answer is awaited, and the browser drops the focus */
const press = () => {
  draw(false)(button);
  button.disabled = true;
  doc.activeElement = doc.body;
  draw(true);
};

it("back to the button pressed", () => {
  press();
  expect(doc.activeElement).toBe(doc.body);
  button.disabled = false;
  draw(false);
  expect(doc.activeElement).toBe(button);
});

it("the button is gone or still off: to the field it opens on, else the dialog itself", () => {
  press();
  button.isConnected = false;
  draw(false);
  expect(doc.activeElement).toBe(panel);
  button.isConnected = true;
  press();
  panel.kids.push(new El("marked"));
  draw(false);
  expect(doc.activeElement.name).toBe("marked");
});

it("the focus is never taken from where it is", () => {
  press();
  button.disabled = false;
  const elsewhere = new El("another dialog");
  doc.activeElement = elsewhere;
  draw(false);
  expect(doc.activeElement).toBe(elsewhere);
});
