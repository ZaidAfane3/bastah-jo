/* The note under a field the browser finds wrong ("Please fill this in.") follows a switch of the language while it shows
   (language check, 1 Jan 2027). This project tests without a page: the few parts of one the note uses are stood in for here. */
import { expect, it, vi } from "vitest";

vi.mock("react", async (real) => ({ ...(await real<object>()), useEffect: (run: () => void) => run() }));

class Box extends EventTarget {
  validity = { valueMissing: true };
  type = "text";
  setAttribute() {}
  removeAttribute() {}
  focus() {}
  getBoundingClientRect = () => ({ top: 100, bottom: 140, left: 50, right: 350 });
}

it("the note under an empty box changes with the language, and its side with the direction", async () => {
  const shown: { textContent: string; dir: string; style: Record<string, string> }[] = [];
  const html = { lang: "ar", dir: "rtl" };
  let switched = () => {};
  const document = Object.assign(new EventTarget(), {
    documentElement: html,
    activeElement: null,
    createElement: () => ({ textContent: "", dir: "", style: {}, setAttribute() {}, remove() {} }),
    body: { appendChild: (x: (typeof shown)[number]) => shown.push(x) },
  });
  Object.entries({
    document,
    window: Object.assign(new EventTarget(), { innerWidth: 1000, innerHeight: 800, setTimeout: () => 0, clearTimeout: () => {} }),
    HTMLInputElement: Box,
    HTMLTextAreaElement: Number,
    HTMLSelectElement: Number,
    requestAnimationFrame: (f: () => void) => f(),
    MutationObserver: class {
      constructor(f: () => void) {
        switched = f;
      }
      observe() {}
      disconnect() {}
    },
  }).forEach(([k, v]) => vi.stubGlobal(k, v));
  const { FieldCheck } = await import("./FieldCheck");
  FieldCheck();
  const wrong = new Event("invalid");
  Object.defineProperty(wrong, "target", { value: new Box() });
  document.dispatchEvent(wrong);
  const note = () => [shown[0].textContent, shown[0].dir, shown[0].style.left, shown[0].style.right];
  expect(note()).toEqual(["يرجى تعبئة هذا الحقل.", "rtl", "", "650px"]);
  Object.assign(html, { lang: "en", dir: "ltr" });
  switched();
  expect(note()).toEqual(["Please fill this in.", "ltr", "50px", ""]);
  vi.unstubAllGlobals();
});
