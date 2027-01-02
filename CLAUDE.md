# Bastah: notes for Claude

## Search engines and AI apps (SEO and AEO): keep everything in step with the website

Owner's rule (27 Dec 2026): every change to the website or to what Bastah offers updates what search engines and AI apps
read, in the same change, without being asked. That is a public page added, removed, renamed, moved or reworded (the
landing page, `components/site/` pages, privacy/terms, any page anyone can open without signing in), and also a feature,
a plan, a price, a limit or a setup step that changed. Before a pull request, go through this list:

- `server/sitemaps.ts`: the page's address in `/sitemap_ar.xml` and its `/en` twin in `/sitemap_en.xml` (`/sitemap.xml` lists
  the lists). Never a merchant's store (owner, 29 Dec 2026). Website pages come from `components/site/sitePages.ts` (`SITE_PAGES`; sign-up, privacy, terms and `/your-store`: `TWIN_PAGES`): add the page there and both follow. The
  language alternates live in each page's own metadata, not in the sitemap.
- `app/robots.ts`: public pages stay open; a new private top-level page (dashboard, Diwan, anything signed-in) goes in
  `PAGES` so crawlers stay out. Keep its comment's list of open pages accurate.
- `public/llms.txt`, in English and Arabic: the "Key links" list, and the facts above it (features, plans, prices, steps). Plan names,
  prices and limits are never typed there: `{growth.price}` is filled from the Pricing page (`components/site/planFacts.ts`),
  whose prices and limits are Diwan's (`planCards`). When the owner changes them in Diwan, `PLANS_DEFAULT` (`components/plans.ts`) gets the same ones.
- `components/skillGuide.ts` (`/SKILL.md`, the guide AI apps follow): the steps to start a store, the steps to connect
  Claude, the tools of `/api/mcp` (`server/connect/tools.ts`), the plans it names and its links.
- Each page's own title, description, canonical address and language alternates (its `metadata` / `generateMetadata`), in
  Arabic and English, true to what the page now says.
- `components/jsonLd.tsx` (the structured data; the path at the top gives its own, `parts.tsx` PageHero. An article whose words changed
  gets its new date in `updated`, `blogContent.ts`): the company, the app, the questions and the articles say what the
  pages say.
- The questions people ask (`components/site/faqContent.ts`): a new feature or price gets its short, direct answer there,
  as AI apps quote it.
- **The table that compares the plans** («قارن بين الباقات» on `/pricing`, owner, 1 Jan 2027): a feature, limit or plan added,
  changed or removed updates it in the same change. Its lines are in `components/site/planCompare.ts`: a plan feature or
  number with no line there stops the build, and `components/site/planCompare.test.tsx` guards it. Something every plan gets
  has no such guard: add its line to `EVERY` yourself, once it works. The values come from the plans' data, never typed there.
  A plan's name is written only in `PLAN_NAMES` (`components/plans.ts`) and, by hand, in `public/llms.txt` and the README.

Say only what is true for visitors today: a feature still switched off in Diwan is "soon", or not mentioned.

A new top-level address also goes in `components/safe.ts` (`PAGES_ADDED_LATER` and `APP_PAGES`) so no store can take
that name.

## Plans and prices: one change, everywhere

Owner's rule (2 Jan 2027): when a plan or a price changes, everything that mentions it changes too, in the same piece of work, in
Arabic and English, without being asked. That is a plan's name, price, limit or feature, a plan added or removed, the free first
orders, the days to choose a plan, and a theme's price. If one place can't change yet, say which one and why in the pull request.

**The real numbers are in Diwan** (Settings > Plans, the `plans` setting), and staff can change them there with no code. So when
the owner says a price changed in Diwan, the places typed by hand below still need a change in the code. `PLANS_DEFAULT`
(`components/plans.ts`) is only the start until Diwan saves: change it to match. If it and Diwan differ, ask which is right.

Follow Diwan by themselves, so never type a number there: the dashboard, the payment page, the plan checks on the server, the
plan emails, and the cards and the comparison table of `/pricing` (`server/websitePlans.ts`). Plan names come from `PLAN_NAMES`
(`components/plans.ts`), also in the questions, the Claude page and `/SKILL.md` (`plansWithText`).

Typed by hand, so go through all of them each time (one that reads the plans' data by now needs no edit: take it off this list):

- `components/site/pricingContent.ts`: the page's title and description (`PRICING_META`), and which lines a card holds.
- The questions: `components/site/questions.ts` (`COST_Q`: the lowest price, the free orders and a theme's price),
  `components/site/faqContent.ts`, and the landing page's own copy in `components/siteContent.ts`.
- Any other page, title or description that names a plan or price.
- `public/llms.txt`, its English part and its Arabic part: the prices, the free orders, which plans have each feature, and what
  each plan allows (products and campaign emails a month) once that is written there.
- `components/skillGuide.ts` (`/SKILL.md`): the free orders.
- `components/jsonLd.tsx`, the hidden data search engines read: the landing page's questions follow `siteContent.ts`. Once it gives
  the plan prices, take them from the plans' data; typed ones change with the rest.
- Blog articles, wherever they are kept (`components/site/blogContent.ts`, or Diwan): text, title and summary. An article about cost,
  such as `/blog/online-store-cost-jordan` once it is published, is checked at every price change, sums and examples too.
- `components/legalContent.ts` (the terms): the free orders, and how plans are paid and end. It sends people to the pricing page for
  prices: keep it so.
- `README.md`, `docs/ON-LAUNCH.md`, `scripts/email-samples.mjs` (the sample email), and the tests that check these words.

A theme's price is set in Diwan > Themes, and the industry pages follow it (the themes page shows none). By hand: `components/themePrices.ts`, and the
theme named in `COST_Q`.

Before the pull request, search the whole repository for the old number, the old plan name in Arabic and English, and the old limit
with and without its comma (`1,000`, `1_000`, `1000`). Every result is changed, or is about something else. An old payment or
receipt keeps the price that was paid.

## README: keep it up to date

Whenever a change adds, removes, renames or moves something the README describes, update `README.md` in the same pull
request: features and pages, commands, environment variables, the project structure, the store design / themes /
tour notes, deploying (Node version, Dockerfile, pipeline), and the logos table (a logo added, removed or replaced gets
its row changed). The README describes what is true on `main` today; no plans or history.

## Speed: what made pages slow here

**Correct and safe comes before fast** (owner, 1 Jan 2027). Never make something faster if it could show wrong prices, stock or
orders, show one person's details to another, lose data, or weaken sign-in. If a speed change has a risk, don't do it. Explain it
to the owner and wait for a clear yes. This goes above every rule below: none of them is a reason to take a risk.

Each rule comes from a cause measured in the 10x Win Hunt (30 Dec 2026: the report and its numbers are
`docs/performance-experiments.md` in the closed pull request #127). What was slow is told in the past tense and is fixed: don't bring it back, and don't
copy older code that still breaks a rule. "Huge" is a store with 2,000 products and 60,000 orders.

- **Never read all of a store's orders for one answer.** A query on `store_orders` or `order_status_history` names its period, its
  numbers or a `LIMIT` in SQL; don't fetch the rows and filter them in JavaScript (one day of the Wallet read every order: 1.2 s).
- **What repeats each minute asks only what changed.** No timer, and no return to a tab, downloads a whole list again
  (`/api/orders?all=1` did, 523 KB a minute with 5,000 orders).
- **Clean only the products you need.** A cart or a small answer picks its products by id before `catalogOf` cleans them (`namedIn`,
  `server/storeCarts.ts`): it cleaned all 2,000 for a cart of one, and every other store waited. What a customer
  pays is still worked out from the whole list, by the order.
- **A store's page (`app/[slug]`) sends its products once,** and nothing slow is drawn a second time for the same data. What is
  kept in memory is found by a mark of what it was made from (a hash, a row's version) that is checked on each visit, never
  by time alone, and has a limit in MB.
- **Nothing for one theme goes to every page.** No page or component outside the store, the designer and the previews imports the
  ready themes straight; use `dynamic()` or `import()` when they are shown. In `app/globals.css` a theme's rule always starts
  with its `[data-sf-fx~="name"]`.
- **An uploaded photo in a small box gives `sizes`** (`pictureProps(src, PIC_SIZES.thumb)`, `components/picture.ts`), or the phone
  downloads the full photo, about 200 KB each.
- **A list that can pass 100 rows doesn't draw them all at once,** and typing beside it doesn't draw it again: its rows are a
  `memo` component with steady props, and figures made from every order are in `useMemo`.
- **Bulk email waits for its turn, and gives way.** Resend's limit is one for all of Bastah, sign-in codes too: order emails go quicker only
  while its answers say there is room (`server/orderPace.ts`). Emails that don't each need their own answer go together
  (`sendEmailBatch`).
- **Heavy work gets a line with a limit.** The app is one process: what fills its main thread, or Node's few helper threads (passwords,
  compressing, pictures), stops every store (50 sign-ins at once: a page took 3 s; `server/passwordLine.ts`).
- **While the page scrolls or the mouse moves, change only the element that needs it:** no CSS variable or `style` on the store's outermost
  element, `<html>` or `<body>`, which styles everything inside again. What moves by itself moves with `transform`, never by its background.
- **A new query on orders, history or the activity log is tried with `EXPLAIN (ANALYZE, BUFFERS)`** on a local database with at least
  60,000 orders. If it reads thousands of pages for a few rows, it needs an index.
- **A speed claim in a pull request has numbers** from a production build, before and after, for a store with 24 products and
  a huge one. GitHub's check doesn't run the tests: run `npm test` first.

## Brand colours (Bastah, 16 Dec 2026)

The product is Bastah («بسطة», feminine in Arabic). Its colours are purple; the old orange/espresso Dukkan palette is gone.
Every colour comes from a token in `app/globals.css` (`:root`, RGB channel triples) exposed in `tailwind.config.ts`;
never add a hard-coded hex in a component (exceptions with a comment: emails, PDFs/print pages, QR/canvas code, saved
store colours, which can't read CSS variables).

| Name | Hex | Role |
|---|---|---|
| Lavender | `#AE72FF` | primary fills: buttons, active/selected, chart highlight (`bg-ink`, `bg-brand`) |
| Royal | `#3C1C54` | deep purple surfaces (`royal`) |
| Dark | `#1F0433` | main text, darkest surfaces, dark buttons (`fg`, `dk-ink`) |
| Silver | `#E8E4EB` | card borders, chips, quiet fills (`silver`, `dk-line`) |
| Neutral | `#F5F4F6` | page background (`bg-page`) |
| White | `#FFFFFF` | cards, inputs, dialogs |
| Emerald | `#9EEC98` | success fill with Dark text, accent on dark (`success-fill`) |

Supporting shades: Purple text `#6D33D6` (`primary`: links, coloured text, focus rings), Muted text `#6A5C78`,
Lavender hover `#9F5FF5` (`deep`), Lavender tint `#DCC6FF`, Lavender wash `#F3ECFF`, Emerald tint `#DAF8D8`,
Success text `#1B6E37`, Line `#D9D2DF` (`divider`), Control border `#8E7FA0` (`control`).

Rules:
- Lavender and Emerald are never text or thin icons on light surfaces: use Purple text / Success text there.
- Text on a Lavender fill is Dark, never white: a Lavender button = `bg-ink text-onink hover:bg-deep`.
- Main buttons on the website, sign-in, the dashboard's home, theme store and settings, and in Diwan (not its Payments page): `gb gb-main`
  (Dark, white words, a Lavender light in the corner), the second one `gb gb-quiet`, and `gb-box` with `components/GlowBox.tsx` when it
  leads somewhere or adds something (`app/globals.css`; owner, 2 Jan 2027). Orders, Products and Support keep their round pills.
- Deleting and removing: white with red words, `dk-btn--bad` or `dk-del`. Only the last "Yes, delete" of a question may be solid red.
- Inputs, checkboxes, radios and switch edges use `border-control`; Silver/Line are only for decorative lines.
- Focus rings: 2px Purple text on light, Lavender on Dark/Royal.
- Switches ON: Lavender track, white knob.
- Two-tone icons: `var(--icon-line)` (Dark) stroke + one `var(--icon-tint)` (Lavender tint) shape, no tiles. In Diwan the
  shape is Lavender (`body:has(.diwan-frame)` in `app/globals.css`), so staff can tell it from the merchant pages.
- Error/warning reds and ambers are separate and stay as they are; an orange "pending" status pill is a status
  colour, not the brand.
- Merchant store theme colours (`--sf-*`, sold themes, colours merchants pick) are theirs; only the default offered to a
  new store is Lavender `#ae72ff`.
