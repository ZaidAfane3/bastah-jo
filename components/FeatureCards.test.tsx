/* The landing page's feature cards (components/FeatureCards.tsx): every picture they name is there, the AI card says only what
   the AI apps really do, and the map isn't taken for live tracking. */
import { existsSync, readFileSync } from "node:fs";
import { expect, it } from "vitest";
import { plansWithText } from "./plans";
import { SITE_DEFAULTS } from "./siteContent";
import { WAYS_TO_DELIVER, WAYS_TO_PAY } from "./site/facts";

const code = readFileSync("components/FeatureCards.tsx", "utf8");
const css = readFileSync("components/featureCards.css", "utf8");
const f = SITE_DEFAULTS.features;
const card = (kind: string) => f.items.find((x) => x.kind === kind)!;

it("has eight cards, each once, in the order the grid is laid out for", () => {
  expect(f.items.map((x) => x.kind)).toEqual(["design", "ai", "orders", "payments", "reports", "invoices", "shipping", "marketing"]);
  for (const x of f.items) expect(x.title.ar && x.title.en && x.body.ar && x.body.en, x.kind).toBeTruthy();
});

it("has its pictures", () => {
  for (const w of [360, 720, 1044]) for (const ext of ["avif", "webp"]) expect(existsSync(`public/landing/cards/map-${w}.${ext}`)).toBe(true);
  for (const p of ["hoodie-sage", "trousers-denim", "cap-sun"]) {
    expect(code).toContain(`"${p}"`);
    expect(existsSync(`public/landing/cards/${p}.webp`)).toBe(true);
  }
  for (const w of [300, 500, 700]) expect(existsSync(`public/landing/shots/store-lamma-m-${w}.avif`)).toBe(true);
});

it("says what is true: AI only reads, on its plans; the ways to pay and deliver are the shared words", () => {
  expect(card("ai").body.en).toMatch(/only reads, and changes nothing/);
  expect(card("ai").body.ar).toMatch(/يقرأ فقط، ولا يغيّر شيئًا/);
  expect(code).toContain('plansWithText("claudeConnect", lang)');
  expect(plansWithText("claudeConnect", "en")).toBe("the Launch and Growth plans");
  expect(card("payments").body.en).toContain(WAYS_TO_PAY.en);
  expect(card("shipping").body.ar).toContain(WAYS_TO_DELIVER.ar);
  expect(JSON.stringify(f)).not.toMatch(/live track|track your driver|تتبع مباشر|تتبّع مباشر/i);
});

it("keeps every style on the website, and its moves only once it is on screen", () => {
  const rules = css.replace(/\/\*[\s\S]*?\*\//g, "").replace(/@keyframes \w+\{(?:[^{}]*\{[^{}]*\})*\}/g, "").replace(/@media[^{]*\{/g, "");
  for (const m of rules.matchAll(/([^{}]+)\{[^{}]*\}/g)) for (const s of m[1].trim().split(/,(?![^(]*\))/)) if (s.trim()) expect(s).toMatch(/\.lp /);
  for (const m of css.matchAll(/([^{}]*)\{[^{}]*animation:/g)) expect(m[1]).toContain(".is-playing");
});

it("shows no printer, and the buying phone's last screen doesn't take the WhatsApp button's look", () => {
  const live = readFileSync("components/LiveCards.tsx", "utf8");
  expect(live).not.toMatch(/طابعة|Your store printer|rp-slot/);
  /* .wa is the green button's own name (whatsappButton.css): on this screen it drew a big oval */
  expect(live).not.toMatch(/" wa"/);
  expect(readFileSync("components/home.css", "utf8")).toContain(".buy__dim.is-sent .buy__wa{opacity:1");
});
