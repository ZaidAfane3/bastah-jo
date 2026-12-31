# Bastah: notes for Claude

## Search engines and AI apps (SEO and AEO): keep everything in step with the website

Owner's rule (27 Dec 2026): every change to the website or to what Bastah offers updates what search engines and AI apps
read, in the same change, without being asked. That is a public page added, removed, renamed, moved or reworded (the
landing page, `components/site/` pages, privacy/terms, any page anyone can open without signing in), and also a feature,
a plan, a price, a limit or a setup step that changed. Before a pull request, go through this list:

- `server/sitemaps.ts`: the page's address in `/sitemap_ar.xml` and its `/en` twin in `/sitemap_en.xml` (`/sitemap.xml` lists
  the lists). Never a merchant's store (owner, 29 Dec 2026). Website pages come from `components/site/sitePages.ts` (`SITE_PAGES`): add the page there and both follow. Blog articles are written in Diwan (Website blog) and kept in the database: the sitemaps and each article's metadata and
  structured data follow from `server/blogPosts.ts` with no code change. The
  language alternates live in each page's own metadata, not in the sitemap.
- `app/robots.ts`: public pages stay open; a new private top-level page (dashboard, Diwan, anything signed-in) goes in
  `PAGES` so crawlers stay out. Keep its comment's list of open pages accurate.
- `public/llms.txt`: the "Key links" list, and the facts above it (features, plans, prices, steps).
- `components/skillGuide.ts` (`/SKILL.md`, the guide AI apps follow): the steps to start a store, the steps to connect
  Claude, the tools of `/api/mcp` (`server/connect/tools.ts`), the plans it names and its links.
- Each page's own title, description, canonical address and language alternates (its `metadata` / `generateMetadata`), in
  Arabic and English, true to what the page now says.
- `components/jsonLd.tsx` (the structured data): the company, the app, the questions and the articles say what the
  pages say.
- The questions people ask (`components/site/faqContent.ts`): a new feature or price gets its short, direct answer there,
  as AI apps quote it.

Say only what is true for visitors today: a feature still switched off in Diwan is "soon", or not mentioned.

A new top-level address also goes in `components/safe.ts` (`PAGES_ADDED_LATER` and `APP_PAGES`) so no store can take
that name.

## README: keep it up to date

Whenever a change adds, removes, renames or moves something the README describes, update `README.md` in the same pull
request: features and pages, commands, environment variables, the project structure, the store design / themes /
tour notes, deploying (Node version, Dockerfile, pipeline), and the logos table (a logo added, removed or replaced gets
its row changed). The README describes what is true on `main` today; no plans or history.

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
- Text on a Lavender fill is Dark, never white: primary button = `bg-ink text-onink hover:bg-deep`.
- Inputs, checkboxes, radios and switch edges use `border-control`; Silver/Line are only for decorative lines.
- Focus rings: 2px Purple text on light, Lavender on Dark/Royal.
- Switches ON: Lavender track, white knob.
- Two-tone icons: `var(--icon-line)` (Dark) stroke + one `var(--icon-tint)` (Lavender tint) shape, no tiles. In Diwan the
  shape is Lavender (`body:has(.diwan-frame)` in `app/globals.css`), so staff can tell it from the merchant pages.
- Error/warning reds and ambers are separate and stay as they are; an orange "pending" status pill is a status
  colour, not the brand.
- Merchant store theme colours (`--sf-*`, sold themes, colours merchants pick) are theirs; only the default offered to a
  new store is Lavender `#ae72ff`.
