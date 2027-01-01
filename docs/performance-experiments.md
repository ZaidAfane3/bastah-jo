# Performance experiments (10x Win Hunt)

A record of every performance experiment: what was tried, how it was measured, the numbers before and after, and what was
decided, including the ones that failed or were dropped. Started 30 Dec 2026 on `main` at `47403ce`.

## Running rank of the pull requests

Ranked by size of win (how many people feel it, how often, by how much), then by lower risk. The hunt merged nothing itself.
**On 1 Jan 2027, 13:43 UTC:** the 25 the owner approved and #133 are merged and live. Of this table only #163 is still open; it is on hold.
The live site has no real stores or orders yet, so "Matters" says whether a new, small store feels it now or only once stores grow.

| Rank | Pull request | What gets faster, for whom | Before → after | Win | Risk | Matters |
| --- | --- | --- | --- | --- | --- | --- |
| 1 | [#155](https://github.com/ZaidAfane3/bastah-jo/pull/155) Backgrounds that stand still for the processor | Everyone on the website's home page or a store with the usual cover | How busy the page's thread is, untouched, old phone: 63 → 3% (home page), 47 → 0.3% (store) | High | Low | Now |
| 2 | [#126](https://github.com/ZaidAfane3/bastah-jo/pull/126) Small pictures in small boxes | Shoppers' orders, invoices, menus, return form; the discount's product window | 3,432 → 183 KB of photos (orders page); 43.7 MB → 0.66 MB (product window, 200 products) | High | Low | Now |
| 3 | [#164](https://github.com/ZaidAfane3/bastah-jo/pull/164) Scrolling a store | Shoppers on phones, in stores with a bar above the header or a header that slides away | Longest frame at the start of a scroll, old phone: 50 to 117 → 17 ms (24 or 200 products), 183 → 17 ms (a very long category) | High | Low | Now |
| 4 | [#128](https://github.com/ZaidAfane3/bastah-jo/pull/128) Only the orders that changed | Every merchant with Home or Reports open, each minute | One check, small store: 10.8 → 0.2 KB, 16 → 7 ms; 60,000 orders: 6,252 → 0.2 KB, 4,591 → 153 ms | High | Low | Little now, more each month |
| 5 | [#157](https://github.com/ZaidAfane3/bastah-jo/pull/157) Sign-ins no longer hold up the pages | Everyone, while many sign in at once or someone tries passwords | A store's page during 50 sign-ins: 2,998 → 112 ms; 200: 3,446 → 113 ms. Sign-ins themselves get slower in such a rush | High | Low | In a rush or an attack |
| 6 | [#145](https://github.com/ZaidAfane3/bastah-jo/pull/145) Wallet reads only its period | Merchants with many orders, and everyone while such a Wallet opens | A month, 60,000 orders: 2,398 → 210 ms; 5,000 orders: 225 → 26 ms. 10 at once no longer stop a server with 512 MB of heap | High | Low | With growth |
| 7 | [#130](https://github.com/ZaidAfane3/bastah-jo/pull/130) Connected Claude reads only what it needs | Merchants who connected Claude, each question | One order: 7,992 → 28 ms (60,000 orders), 1,432 → 10 ms (5,000), 81 → 7 ms (100). Summary only about 2 times | High | Low | A little now, more with growth |
| 8 | [#147](https://github.com/ZaidAfane3/bastah-jo/pull/147) Long categories fill in below the screen | Shoppers in long categories, searches and lists | First products on screen, old device: 1,400 products 9,984 → 471 ms; 140: 1,028 → 400 ms; 15: the same. All 1,400 take as long as before | High | Low | Once lists grow |
| 9 | [#143](https://github.com/ZaidAfane3/bastah-jo/pull/143) Carts read only their own products | Every store, while many shoppers fill carts at a big one | 50 carts at once: slowest order at another store 3,515 → 209 ms | High | Low | With growth |
| 10 | [#146](https://github.com/ZaidAfane3/bastah-jo/pull/146) Products page: typing draws only what changed | Merchants with hundreds of products | A letter shows, old device: 1,369 → 119 ms (2,000 products), 191 → 93 ms (200), 92 → 70 ms (24) | High | Low | A little now, more with growth |
| 11 | [#149](https://github.com/ZaidAfane3/bastah-jo/pull/149) Each theme's styles only where used | Everyone on a first visit, stores and the website | First paint, slow network: small store 7.6 → 5.6 s, website's home 7.5 → 5.4 s | Medium | Low | Now |
| 12 | [#154](https://github.com/ZaidAfane3/bastah-jo/pull/154) The website's home page not hidden | Everyone's first visit to the website | Headline readable: slow network 18.8 → 8.0 s, old device 2.8 → 1.9 s, fast the same | Medium | Low | Now |
| 13 | [#166](https://github.com/ZaidAfane3/bastah-jo/pull/166) A store at its own domain drawn once | Every visitor of a store at its merchant's own domain | Bastah's own loading screen no longer covers the store (0.5 s, slow network 1.6 s). Longest freeze: fast 215 → 115 ms, old phone 1,200 → 390 ms | Medium | Low | Once a store has its own domain |
| 14 | [#142](https://github.com/ZaidAfane3/bastah-jo/pull/142) Store page drawn and sent once | Shoppers, on every store page | Page before compression 208 → 125 KB (24 products), 2,438 → 1,258 KB (2,000); server CPU 60 → 51 to 54 ms, 456 → 260 ms | Medium | Low | Now |
| 15 | [#135](https://github.com/ZaidAfane3/bastah-jo/pull/135) Merchant pages without every theme's code | Every merchant's first visit, and after an update | Home's code 861 → 563 KB; first figure on an old phone and slow line 29.2 → 22.3 s; fast computer 609 → 560 ms | Medium | Low | Now |
| 16 | [#137](https://github.com/ZaidAfane3/bastah-jo/pull/137) Share cards kept once drawn | Anyone whose app shows a shared store or product link | The same card again: 592 → 16 ms; the first time, and names in other alphabets or with emoji: the same | Medium | Low | Now |
| 17 | [#161](https://github.com/ZaidAfane3/bastah-jo/pull/161) The light behind the mouse | Visitors of the website with a mouse | Style work a frame 10.8 → 0.69 ms; slow computer 12 → 34 frames a second | Medium | Low | Now |
| 18 | [#133](https://github.com/ZaidAfane3/bastah-jo/pull/133) Order emails: stores take turns, two a second | Customers of every store, when many orders move at once | Another store's 2 emails behind one store's 200: 236 → 1.8 s. The 200 themselves: 239 → 99 s | Medium | Low | A little now, more with growth |
| 19 | [#156](https://github.com/ZaidAfane3/bastah-jo/pull/156) Database connections kept | Merchants and shoppers on a quiet site | First request after a quiet minute: Orders board 28.8 → 13.9 ms, Home 116 → 61 ms. A busy site: nothing | Medium | Low | Now, while it is quiet |
| 20 | [#153](https://github.com/ZaidAfane3/bastah-jo/pull/153) Confirming one order | Merchants with big stores | 2,000 products: 155 → 55 to 61 ms; 200: 30 to 41 → 15 ms | Medium | Low | With growth |
| 21 | [#158](https://github.com/ZaidAfane3/bastah-jo/pull/158) Returns page | Merchants with many return requests | 300 requests: 420 → 38 ms; 6 requests: 16 to 21 → 9 to 10 ms | Medium | Low | With growth |
| 22 | [#140](https://github.com/ZaidAfane3/bastah-jo/pull/140) Clean text not cleaned again | Shoppers of big stores, and of every store on the same server | Server CPU per view: 2,000 products about 490 → 275 ms; 200: 90 → 77 ms; 24: about the same | Medium | Low | A little now, more with growth |
| 23 | [#134](https://github.com/ZaidAfane3/bastah-jo/pull/134) Home's figures worked out once | Merchants typing or pointing on Home | One key in the goal's box, 60,000 orders: about 105 → 5 ms (old device 803 → 41); 5,000: 13 → 5 ms | Medium | Low | With growth |
| 24 | [#138](https://github.com/ZaidAfane3/bastah-jo/pull/138) No query compiling (JIT) | Staff on Diwan's home, store list and payment methods | Diwan home, 30 days: 1,520 → 113 ms (1,000 stores), 2,837 → 1,277 ms (10,000 stores) | Medium | Low | With growth |
| 25 | [#163](https://github.com/ZaidAfane3/bastah-jo/pull/163) Back shows the page at once | Visitors who leave a store or the website and come back with Back. Not inside a store: Back was at once there already | Small store, slow line: about 1,000 → 28 to 40 ms; fast line about 390 → 39 to 46 ms; old phone about 1,250 → 94 ms | Medium | Medium | Now |
| 26 | [#165](https://github.com/ZaidAfane3/bastah-jo/pull/165) Prices written with a kept formatter | Shoppers of long categories; merchants with thousands of products | Server time of a long category page 99 → 87 ms; opening 2,000 products on an old computer about 1 s less of 8.5 to 12. Elsewhere under the noise | Low | Low | With growth |
| 27 | [#159](https://github.com/ZaidAfane3/bastah-jo/pull/159) Diwan's later pages of stores | The team, past the first page | Page 20 of the stores: 665 → 16 ms; the first page: the same | Low | Low | With growth |

### Closed by the owner's choice

Closed on 1 Jan 2027, not merged. Their branches are kept, so each can be reopened. Their experiments stay below.

| Pull request | What gets faster, for whom | Before → after | Win | Risk |
| --- | --- | --- | --- | --- |
| [#160](https://github.com/ZaidAfane3/bastah-jo/pull/160) Quick restart | Every visitor of every store, at each update | No page while a merchant has a tab open: 14 to 15 → 3 to 4 s. Memory after the start 420 to 444 → 243 to 285 MB. Order emails no longer lost during it | High | Low (changes `Dockerfile`) |
| [#162](https://github.com/ZaidAfane3/bastah-jo/pull/162) Orders confirmed together | Merchants with big stores who confirm many orders at once, and their shoppers meanwhile | 50 orders, 2,000 products: 5.9 → 0.4 s; 24 products: 0.65 → 0.3 s | High | Medium |
| [#148](https://github.com/ZaidAfane3/bastah-jo/pull/148) Visitors of the same moment share a store page | Shoppers of a busy store, and every other store meanwhile | Pages a second, 50 visitors: 14 to 22 → 57 to 108 (24 products), 0 to 2.4 → 15 to 26 (2,000). Nothing for a quiet store | High | Medium |
| [#139](https://github.com/ZaidAfane3/bastah-jo/pull/139) A store's saved data opened once | Shoppers of big stores, and of every store on the same server | Reading 2,000 products: 131 to 151 → 7 ms; 24 products: 9 to 10 → 5 to 7 ms | Medium | Low |
| [#129](https://github.com/ZaidAfane3/bastah-jo/pull/129) Phone-size photos kept over deploys | Shoppers of every store, after each deploy | 24 photos: 1,806 → 269 ms, server CPU 2,660 → 150 ms | Medium | Low (changes deployment files) |
| [#132](https://github.com/ZaidAfane3/bastah-jo/pull/132) Old data repaired once, not at each deploy | Everyone who arrives while a deploy that changes the tables starts | First request's wait, 1.5 million history rows: about 1 s → 0.2 s; 60,000 rows: about 340 → 87 ms | Medium | Low |
| [#144](https://github.com/ZaidAfane3/bastah-jo/pull/144) Board and menu counts | Merchants with thousands of orders | Orders board, 60,000 orders: 163 → 74 ms; 100 orders: the same | Low | Low |
| [#141](https://github.com/ZaidAfane3/bastah-jo/pull/141) Old orders found by an index | Shoppers of stores with thousands of orders and a discount for new customers | One order, 60,000 orders in the store: 113 → 83 ms; 100 orders: the same | Low | Low |
| [#131](https://github.com/ZaidAfane3/bastah-jo/pull/131) Diwan's store log through its index | Staff opening a store in Diwan | An ordinary store's page with 300,000 log lines: 90 → 21 ms. With 500 lines: 16 → 15 ms | Low | Low |
| [#136](https://github.com/ZaidAfane3/bastah-jo/pull/136) Saved data made smaller, switched off | The database's log and backups, on each product change | Nothing as merged. Switched on: log for one price 1,991 → 106 KB (2,000 products), 25 → 5 KB (24), with made-up products; less with real ones | None as merged | Low (medium once switched on; advice: leave it off) |

**In numbers,** of the 27 still wanted: 10 with a high win and a low risk, 14 medium and low, 1 medium and medium (#163), 2 low and low. No pull request is high risk.
On 31 Dec the owners of every pull request that wasn't low went back to lower its risk; each experiment says how, and what of the win it cost.

A short section of rules for `CLAUDE.md`, drawn from the report below, is in [#150](https://github.com/ZaidAfane3/bastah-jo/pull/150) (no speed of its own, low risk).

**The friend's find.** Which one it is isn't known. Of those still wanted, [#157](https://github.com/ZaidAfane3/bastah-jo/pull/157) (Node's own line of helper threads) fits "10x in the runtime" best; the closed #160 (how the server starts and stops) fitted it too.

## Recommended merge order

The owner approved the first 25 on 1 Jan 2027. They were merged that day, nearly in this order, and #133 after them; #163, #150 and #127 are still open. Other orders were not all tried.

**Each merge is a release.** A push to `main` builds and deploys the live site by itself (`.github/workflows/docker-publish.yml`), except for #150 and #127, which only change text files.
So merge one, wait for its deploy to pass and open the site, then merge the next. If a deploy fails, the script puts the version before it back.
Without #160 each release leaves the stores without a page for about 14 to 15 s while a merchant has a tab open, and order emails being sent at that moment can be lost: quiet hours are best.
To undo one later, use **Revert** on its pull request: that is a new release too. The last column says what more it takes.

| Order | Pull request | Goes with, or needs | Check first, or after | To undo, besides Revert |
| --- | --- | --- | --- | --- |
| 1 | [#126](https://github.com/ZaidAfane3/bastah-jo/pull/126) Small pictures in small boxes | Nothing | After: photos in a shopper's orders and in an invoice look sharp | Nothing |
| 2 | [#138](https://github.com/ZaidAfane3/bastah-jo/pull/138) No query compiling (JIT) | Nothing | Nothing | Or without a new build: `PGOPTIONS="-c jit=on"` for the app in `docker-compose.yml` |
| 3 | [#135](https://github.com/ZaidAfane3/bastah-jo/pull/135) Merchant pages without every theme's code | Nothing | After: the theme store and a theme's preview open | Nothing |
| 4 | [#157](https://github.com/ZaidAfane3/bastah-jo/pull/157) Sign-ins no longer hold up the pages | Nothing | After: sign in once. The gain depends on the server's number of cores | Nothing |
| 5 | [#130](https://github.com/ZaidAfane3/bastah-jo/pull/130) Connected Claude reads only what it needs | Nothing | Nothing | Nothing |
| 6 | [#158](https://github.com/ZaidAfane3/bastah-jo/pull/158) Returns page | Nothing | Nothing | Nothing |
| 7 | [#159](https://github.com/ZaidAfane3/bastah-jo/pull/159) Diwan's later pages of stores | Nothing | Nothing | Nothing |
| 8 | [#134](https://github.com/ZaidAfane3/bastah-jo/pull/134) Home's figures worked out once | Nothing | Nothing | Nothing |
| 9 | [#146](https://github.com/ZaidAfane3/bastah-jo/pull/146) Products page: typing draws only what changed | Nothing | Nothing | Nothing |
| 10 | [#165](https://github.com/ZaidAfane3/bastah-jo/pull/165) Prices written with a kept formatter | Nothing | Nothing | Nothing |
| 11 | [#155](https://github.com/ZaidAfane3/bastah-jo/pull/155) Backgrounds that stand still for the processor | Nothing | After: the cover and the banner still drift, in Safari too | Nothing |
| 12 | [#164](https://github.com/ZaidAfane3/bastah-jo/pull/164) Scrolling a store | Nothing | After: a store with an announcement on a phone: scroll, open a dropdown, add to the cart | Nothing |
| 13 | [#161](https://github.com/ZaidAfane3/bastah-jo/pull/161) The light behind the mouse | Nothing | After: the light follows the mouse on the home page | Nothing |
| 14 | [#154](https://github.com/ZaidAfane3/bastah-jo/pull/154) The website's home page not hidden | Nothing | After: the website's home page in a private window | Nothing |
| 15 | [#166](https://github.com/ZaidAfane3/bastah-jo/pull/166) A store at its own domain drawn once | Nothing | After: Bastah's home page shows its loading screen as before; a store at its own domain, if one is set up | Nothing |
| 16 | [#149](https://github.com/ZaidAfane3/bastah-jo/pull/149) Each theme's styles only where used | Nothing | After: open two stores with different themes, in Safari too | Nothing |
| 17 | [#147](https://github.com/ZaidAfane3/bastah-jo/pull/147) Long categories fill in below the screen | Nothing | After: open a long category, scroll fast, open a product and go back | Nothing |
| 18 | [#140](https://github.com/ZaidAfane3/bastah-jo/pull/140) Clean text not cleaned again | Nothing | Nothing | Nothing |
| 19 | [#142](https://github.com/ZaidAfane3/bastah-jo/pull/142) Store page drawn and sent once | Nothing | After: open a store on a phone | Nothing |
| 20 | [#128](https://github.com/ZaidAfane3/bastah-jo/pull/128) Only the orders that changed | Nothing | After: an order placed in the store shows on an open Home within a minute | Nothing |
| 21 | [#145](https://github.com/ZaidAfane3/bastah-jo/pull/145) Wallet reads only its period | Nothing | After: a month's figures are those from before | Nothing |
| 22 | [#143](https://github.com/ZaidAfane3/bastah-jo/pull/143) Carts read only their own products | Nothing | After: fill a cart, and see it in the abandoned carts | Nothing |
| 23 | [#153](https://github.com/ZaidAfane3/bastah-jo/pull/153) Confirming one order | Nothing | After: confirm an order that brings a product near its end, and see the notice | Nothing |
| 24 | [#137](https://github.com/ZaidAfane3/bastah-jo/pull/137) Share cards kept once drawn | Nothing | After: share a link of a store with an emoji in its name, and see its card | Nothing |
| 25 | [#156](https://github.com/ZaidAfane3/bastah-jo/pull/156) Database connections kept | Nothing | Later: the database's memory (about 75 MB more at quiet times) | Nothing |
| 26 | [#133](https://github.com/ZaidAfane3/bastah-jo/pull/133) Order emails: stores take turns, two a second | Nothing. The email service was only imitated in the tests | After: move about 20 test orders at once; in Diwan > Emails each went once, and none was refused with 429 | Nothing |
| 27 | [#163](https://github.com/ZaidAfane3/bastah-jo/pull/163) Back shows the page at once | **Medium risk:** after the low ones, on its own. The code owner's approval (`docker-compose.yml`) | On an iPhone, best before: product, Back; an order, Back; sign in as a shopper, sign out, Back | Or without a new build: `PAGES_KEPT_FOR_BACK=off` in the server's `.env`, then make the container again |
| 28 | [#150](https://github.com/ZaidAfane3/bastah-jo/pull/150) `CLAUDE.md` rules | After the fixes its rules name | Nothing | Nothing |
| 29 | [#127](https://github.com/ZaidAfane3/bastah-jo/pull/127) This file | Last | Nothing | Nothing |

**Where they meet.** Several change the same places. Their changes were moved apart, so nobody has to settle a clash by hand.

**Before the first merge,** find out how much memory the server gives the app. It isn't known here, and a big store's Wallet could stop a server with 512 MB until #145.

### All of them together
**These numbers are from 31 Dec, with pull requests in it that are closed now: #148 above all, which kept whole pages (the 10 ms and the 21 to 25 ms come from it). They don't hold for the set that is
merged. A new test of that set replaces them.**

Checked on the throwaway copy with made-up data. Before → after is `main` → all 25.

| What | Before → after |
| --- | --- |
| Server work for one visit to a store, 24 products | 54 to 66 → 10 ms (34 to 40 ms for a page that isn't kept) |
| The same, 200 products | 80 → 10 to 14 ms (36 to 40) |
| The same, 2,000 products | 420 → 21 to 25 ms (100) |
| The page itself, sent small | 43 → 28 KB (24 products), 93 → 68 KB (2,000) |
| Wallet, 100 / 5,000 / 60,000 orders: server work | 9 → 6 ms / 118 → 15 ms / 1,384 → 38 ms |

(Processor time of the server, one visitor at a time, on a machine that was running tests meanwhile; kept pages come from #148.)

- **Build and types:** pass.
- **The whole suite:** 7,393 passed, none failed. Each fix's own branch passes it too. GitHub's check doesn't run these tests.
- **Database tests:** all 100 files, each on its own new database: all pass. (On one shared database some fail, on `main` too: a few files leave rows behind that the next ones
  trip over.)
- **Pages opened,** on a phone's and a computer's screen: the website, stores in all 29 theme designs, every merchant page (a small and the huge store) and every Diwan page of the menu. No errors, and nothing missing.

**What only showed when they were together,** fixed in the pull request that caused it:

- #148 never kept the page of a store with a ready theme once #149 was there: React then writes the page another way. Now it does; all 29 were tried.
- #149's style loader broke #142's loading-screen test.
- #148 named the saved values' table outside `server/store`, which a test on `main` forbids, and its own test didn't know #147's "Show all" address.
- #133 broke an older email test about half the time on a busy machine. Only the test's stand-in for Resend was wrong, not the emails.

**After an independent review** of all the fixes (31 Dec 2026), nine pull requests were changed or corrected: #129, #133, #136, #137, #139 (words only), #145, #146, #148 and #149. Each
experiment below says what was found. All 25 were then merged, built, tested and opened again as above; the times in the table are from before these changes. #142 got one test
line that #149 now needs.

## Report for the person who built the app: why it got slow

Grouped by habit, not by pull request. Only causes that were measured. The numbers are from made-up stores on a test machine; "huge" is 2,000 products
and 60,000 orders. The code and the last 50 commits show what was done, seldom why. Where the code gives a reason, it is said; elsewhere the reason isn't known.

**Still there:** the causes whose fix is #129, #131, #132, #136, #139, #141, #144, #148, #160 or #162, as the owner closed those.

**In short:** the app is quick for a small store. It slows down because it reads, sends or works out everything where a little would do, and does it again when nothing changed.

### 1. Reading everything to answer a small question
The most common cause, and the one that grows with every order.

| Where | Measured | Fixed by |
| --- | --- | --- |
| `components/useStoreOrders.ts`: Home and Reports download every order again each minute | 5,000 orders: 523 KB and 608 ms of CPU a check, now 0.2 KB and a few ms | [#128](https://github.com/ZaidAfane3/bastah-jo/pull/128) |
| `server/wallet.ts`: one day's Wallet reads all orders and their history | 1,234 → 46 ms, huge store. 10 at once ended a server with 512 MB of heap | [#145](https://github.com/ZaidAfane3/bastah-jo/pull/145) |
| `server/connect/tools.ts`: one order asked for by Claude reads the whole store | 1,432 → 10 ms, 5,000 orders | [#130](https://github.com/ZaidAfane3/bastah-jo/pull/130) |
| `server/storeOrders.ts` catalogOf: a cart of one product cleans all products | 50 carts at once: another store's order waits 3,515 → 209 ms | [#143](https://github.com/ZaidAfane3/bastah-jo/pull/143) |
| `app/api/orders/route.ts`: the board counts the same orders three times | 163 → 74 ms, 60,000 orders | [#144](https://github.com/ZaidAfane3/bastah-jo/pull/144) |
| `server/stockAlerts.ts`: confirming one order cleans every product twice | 155 → 55 to 61 ms, 2,000 products | [#153](https://github.com/ZaidAfane3/bastah-jo/pull/153) |
| `server/returns.ts`: each return request reads its order alone | 420 → 38 ms, 300 requests | [#158](https://github.com/ZaidAfane3/bastah-jo/pull/158) |

**Do instead:** let the database pick the rows. Before writing a read, ask what it costs a store with 60,000 orders. A check that repeats should ask only "what changed since last time?".

### 2. Doing finished work again
| Where | Measured | Fixed by |
| --- | --- | --- |
| `app/[slug]/page.tsx`: each store page is drawn twice, as a loading screen and as the store, with all products sent both times | 208 → 125 KB before compression, 60 → 51 to 54 ms of CPU, small store. The loading screen covered questions of about 4 ms | [#142](https://github.com/ZaidAfane3/bastah-jo/pull/142) |
| `server/publicStore.ts`: saved products are decrypted and cleaned on every visit | 131 to 151 → 7 ms, huge store | [#139](https://github.com/ZaidAfane3/bastah-jo/pull/139) |
| `components/safe.ts`: clean text goes through every cleaning step again | about 490 → 275 ms of CPU a view, huge store | [#140](https://github.com/ZaidAfane3/bastah-jo/pull/140) |
| 50 visitors of one moment: the same page is drawn 50 times | 14 to 22 → 57 to 108 small-store pages a second | [#148](https://github.com/ZaidAfane3/bastah-jo/pull/148) |
| `app/[slug]/og.png/route.tsx`: the share card is drawn on each request | 592 → 16 ms | [#137](https://github.com/ZaidAfane3/bastah-jo/pull/137) |
| `server/schema.ts`: old repairs run again when a deploy changes the tables | about 1 s → 0.2 s, 1.5 million history rows | [#132](https://github.com/ZaidAfane3/bastah-jo/pull/132) |
| `server/mediaSizes.ts`: small photo copies are lost at each deploy | 24 photos: 1,806 → 269 ms | [#129](https://github.com/ZaidAfane3/bastah-jo/pull/129) |

**Do instead:** keep a costly result under a mark of what it was made from (a row's version, a picture's hash), and check the mark each time. Then nothing old is shown and nothing needs clearing.

### 3. Sending every visitor what only some need
| Where | Measured | Fixed by |
| --- | --- | --- |
| `app/globals.css`: every page waits for the styles of 26 themes | First paint on a slow line 7.6 → 5.6 s, small store | [#149](https://github.com/ZaidAfane3/bastah-jo/pull/149) |
| `components/MerchantPopup.tsx`: every theme's code on nearly every merchant page, for a pop-up seldom there | Home's code 861 → 563 KB | [#135](https://github.com/ZaidAfane3/bastah-jo/pull/135) |
| Small boxes that show the full photo | Orders page 3,432 → 183 KB of photos | [#126](https://github.com/ZaidAfane3/bastah-jo/pull/126) |

**Do instead:** what belongs to one theme or one pop-up is loaded when it is used. A photo in a small box always says its size; the small copies were already there.

### 4. Drawing or counting a whole list on every key
| Where | Measured | Fixed by |
| --- | --- | --- |
| `components/Products.tsx`: a letter in the editor draws every product's row | 191 → 93 ms with 200 products, 1,369 → 119 ms with 2,000, old device | [#146](https://github.com/ZaidAfane3/bastah-jo/pull/146) |
| `components/storefront/sections.tsx`: a category draws all its products before the first shows | 1,400 products: first ones after 10.0 → 0.5 s, old device | [#147](https://github.com/ZaidAfane3/bastah-jo/pull/147) |
| `components/Dashboard.tsx`: a letter in the goal's box reads every order six times | about 105 → 5 ms, 60,000 orders | [#134](https://github.com/ZaidAfane3/bastah-jo/pull/134) |

**Do instead:** a long list is a component of its own that typing doesn't touch, and starts with the rows on screen. Try each page with 2,000 rows and a slowed processor.

### 5. One email every 1.2 seconds, for the whole platform
`server/orderMail.ts` waited 1.2 s after each email, for all of Bastah. One store's 200 emails (100 orders, the most it may send in a day) took 239 s, and every other store waited behind them. Now 99 s, and 1.8 s for another store's two: [#133](https://github.com/ZaidAfane3/bastah-jo/pull/133).
The file says why: the email service takes only a few requests a second. But each of its answers says how many more it will take now.

**Do instead:** go by what the service answers, not by a fixed wait. A shared line must not let one store hold up the rest.

### 6. A store's whole product list is one saved value
The list is one encrypted text, so changing one price writes all of it again: 1,991 KB of database log for 2,000 products, 200 KB for 200. Squeezed before encryption it is 106 KB and 15 KB: [#136](https://github.com/ZaidAfane3/bastah-jo/pull/136), switched off for now.
This is also why causes 1 and 2 cost so much: no single product can be read on its own. The hunt did not change that; it would be a large job, to think about before stores with thousands of products come.

**Do instead:** new data that grows gets a table with a row for each thing, as orders have.

### 7. Database questions never tried on a big database
| Where | Measured | Fixed by |
| --- | --- | --- |
| `server/db.ts`: Postgres compiles Diwan's big queries before running them | 1,520 → 113 ms, 1,000 stores | [#138](https://github.com/ZaidAfane3/bastah-jo/pull/138) |
| `server/storeOrders.ts` customerHistory: no index for old orders | One order 113 → 83 ms, 60,000 orders | [#141](https://github.com/ZaidAfane3/bastah-jo/pull/141) |
| `server/activityDetail.ts`: a store's log is looked for in everyone's | 90 → 21 ms, 300,000 lines | [#131](https://github.com/ZaidAfane3/bastah-jo/pull/131) |

**Do instead:** run `EXPLAIN (ANALYZE, BUFFERS)` on a new query with at least 60,000 orders. Thousands of pages read for a few rows often means an index is missing.

### 8. One job that takes the whole server with it
The app is one Node process. Whatever fills its one main thread, or its 16 helper threads, stops every store.

| Where | Measured | Fixed by |
| --- | --- | --- |
| `server/auth.ts`: 16 passwords checked at once, in the helper threads that also compress every page | A store's page during 50 sign-ins: 2,998 → 112 ms | [#157](https://github.com/ZaidAfane3/bastah-jo/pull/157) |
| `server/ticketEvents.ts`: one open tab's live stream keeps the old server from stopping | No page at each update: 14 to 15 → 3 to 4 s | [#160](https://github.com/ZaidAfane3/bastah-jo/pull/160) |
| Next loads the code of over 300 addresses before the first answer | First answer after a start 3.4 → 1.2 s, memory 274 → 189 MB (the hunt's trial) | [#160](https://github.com/ZaidAfane3/bastah-jo/pull/160) |

**Do instead:** give heavy work a line of its own with a limit. Test the stop as well as the start, with a tab open.

### 9. A style changed high up, or a drawing changed on every frame
| Where | Measured | Fixed by |
| --- | --- | --- |
| `components/storefront/StorefrontTheme.tsx`: where the header ends is written on the store's outermost element while scrolling, so everything inside is styled again | Longest frame 183 → 17 ms, very long category, old phone | [#164](https://github.com/ZaidAfane3/bastah-jo/pull/164) |
| `components/CursorGlow.tsx`: the mouse's light does the same on the website | 10.8 → 0.69 ms a frame | [#161](https://github.com/ZaidAfane3/bastah-jo/pull/161) |
| `app/globals.css`, `components/home.css`: gradients that move are painted again 60 times a second | Page's thread 63 → 3% busy, old phone | [#155](https://github.com/ZaidAfane3/bastah-jo/pull/155) |

**Do instead:** write a changing CSS variable on the one element that reads it, and move things with `transform` only.

### 10. Hiding or throwing away a page that is ready
| Where | Measured | Fixed by |
| --- | --- | --- |
| `next.config.mjs`: `no-store` on every page also forbids Back from showing the page just left | Back in a small store, slow line: about 1,000 → 28 to 40 ms | [#163](https://github.com/ZaidAfane3/bastah-jo/pull/163) |
| `app/layout.tsx`, `components/Skeleton.tsx`: the finished home page waits under loading shapes for its code | Headline on a slow line 18.8 → 8.0 s | [#154](https://github.com/ZaidAfane3/bastah-jo/pull/154) |

**Do instead:** `no-store` only for pages with something private on them. A page that came finished from the server is shown at once.

### What was already done well
- **Small stores are quick.** With 100 orders, the Orders board answers in 9.6 ms and the Wallet in 5 ms.
- **No memory leak was found.** Memory came back to 124 to 131 MB after each kind of request.
- **Each rule lives in one place.** The money rules could be kept as they were while the reading around them changed: 1,827 Wallet periods compared, 0 different.
- **Over 7,200 automatic tests,** which caught a mistake in one of the fixes ([#147](https://github.com/ZaidAfane3/bastah-jo/pull/147)). GitHub doesn't run them, though: its check only builds the app and checks its types.
- **Emails are claimed before they are sent,** so a server stopped halfway loses none. The faster way was built on that, and in the tests none went twice.
- **The comments say what must stay true,** which made it possible to change these files safely.

## Using Bastah in Claude: the steps

What [#130](https://github.com/ZaidAfane3/bastah-jo/pull/130) makes faster (E3). It changes nothing in these steps. They are those of the public guide, `https://bastah.co/SKILL.md` (`components/skillGuide.ts`).

**What is needed:** a store on the Growth or Pro plan. The address to give Claude: `https://bastah.co/api/mcp`

**In Claude (web, computer or phone)**

1. Open Claude's connectors page: `https://claude.ai/customize/connectors`.
2. Press Add, then "Add custom connector". Paste the address, press Continue, then Add. (In a company team, an owner of the team does this first.)
3. Press Connect. Bastah's own page opens: sign in there and press Allow.

**In Claude Code**

1. Run `claude mcp add --transport http bastah https://bastah.co/api/mcp`
2. Run `/mcp`, choose bastah, then sign in and press Allow on Bastah's page.

**Check that it works:** ask Claude "how is my store doing this month?". If the tools don't show, turn the connector on in the chat (the + button, then Connectors) or start a new chat.

| Ask, for example | Tool it uses | With 5,000 orders, before → after #130 |
| --- | --- | --- |
| How is my store doing this month? | `store_summary` | 3,164 → 1,788 ms |
| How is order 1050? | `get_order` | 1,432 → 10 ms |
| What are my latest orders? Which came from Irbid? | `find_orders` | 1,193 → 139 ms (latest), 1,241 → 377 ms (one city) |
| Which products are out of stock? | `find_products` | 1,056 → 16 ms |
| What sold best last month? | `sales_report` | not changed |

- **Claude only reads.** It can't add, change or delete anything, and never gets a customer's name, mobile, email, address or note. Never type a password or a code in the chat.
- **Limits:** 120 questions in 10 minutes for a store, and two at a time.
- **To disconnect:** in Bastah's dashboard, Connect Apps («ربط التطبيقات»), then Claude.

## How things are measured

- A production build (`next build`, `next start`) on a 4-core Linux machine with Node 22 and PostgreSQL 16, on made-up data only.
  The live server runs Node 26 behind Cloudflare: neither is measured here.
- **Huge store**: 2,000 products, 60,000 orders over 2 years, about 290,000 history rows, 40,000 visits, 5,000 carts. **Medium**: 200 products,
  5,000 orders. **Small**: 24 products, 100 orders. Beside them 1,000 stores with 12 products and 50 orders each.
- **Old device**: Chromium with its processor slowed 6 times. **Slow network**: 400 ms round trip, 400 kbps.
- Many experiments shared the machine. "Alone" marks times taken with nothing else running. For the rest, trust bytes,
  rows, queries and processor time (CPU) more than waiting time.
- **A weakness of the made-up data:** the huge store's orders got the oldest numbers, which real life would mix with other stores'. Its first page of orders costs Postgres 16 to 18 ms for that reason alone (0.09 ms with numbers in order of time).
  How much it moves each of the huge store's order numbers was not worked out; the small and medium stores are the safer guide there.
- The made-up products repeat 24 real ones, so compressed sizes of the huge store's pages look smaller than they would be, unless said.

## Experiments

### E1. Home and Reports download every order again each minute
- **Status:** pull request [#128](https://github.com/ZaidAfane3/bastah-jo/pull/128). **Win high, risk low** (medium until every check proved itself, last point).
- **Found by three separate hunts.** `components/useStoreOrders.ts` reads `GET /api/orders?all=1` whole every 60 s, on each return to the tab and on each page change.
- **Before:** one idle Home tab for 5 minutes, scaled to an hour: huge store 375,843 KB, medium 31,697 KB, small 948 KB. Server CPU for one
  read: 4.2 to 6 s, about 0.45 s, about 0.02 s.
- **Trial A, "nothing changed" answer** (a mark made from each row's id and `xmin`): medium store's idle hour 31,697 → 316 KB, small 948 → 303 KB; the huge store's check
  about 9 ms of Node CPU and 733 bytes. Any change still reads everything, so a busy store gains only an estimated 3 to 4 times.
- **Trial B, only the changed orders** (outside the app): nothing changed 0.5 / 2.5 / 9 ms of Node CPU (small / medium / huge); the merged list equalled a full read, leaving out
  `archived`. It went by `updated_at`, which some updates don't set, so on its own it could miss a change.
- **Also:** at 400 kbps the huge store's Home never loads, because each 1 MB page has 30 s in all.
- **Built:** the orders stay in the tab's memory, and a check asks only for those written since, found by Postgres' own transaction numbers. When unsure, and every 6 hours, everything is read again.
- **After, a check with nothing new** (old and new in turn, shared machine):

  | Orders | Sent | Server CPU | Postgres CPU | Time |
  | --- | --- | --- | --- | --- |
  | 100 | 10.9 → 0.2 KB | 25 → 6 ms | 5 → 2 ms | 39 → 11 ms |
  | 5,000 | 523 → 0.2 KB | 608 → 8 ms | 69 → 7 ms | 819 → 17 ms |
  | 60,000 | 6,253 → 0.2 KB | 6,230 → 9 ms | 710 → 71 ms | 9,048 → 96 ms |

- **The first read of a page load is not faster.**
- **Bad conditions:** at 400 kbps the huge store failed at 50 s before, now its figures come at 176 s; medium about the same first time (41 → 40 s), then 12 → 0.4 s a check, also with the old device.
  Three minutes offline: the figures stay, a new order appears at the next check. 1,518 changes in a minute while two readers checked: both ended equal to a whole read.
- **Not tested:** a real phone, more than 300,000 real orders, a database restore under a running server, two browser windows.
- **Left as it is:** for a month, quarter or year still going, Reports asks for its figures each minute; they count visits and products too.
- **Made safer (31 Dec):** each check now also brings one sum over all the store's orders, their history and refunds. If the browser's own sum differs, it reads everything. So a missed change is put right at the next check,
  not after 6 hours. History left out on purpose: the figures stayed right. Two readers, 232 checks during 1,164 writes: equal to a whole read. A check, `main` → now: small store 10.8 → 0.2 KB, 16 → 7 ms;
  huge 6,252 → 0.2 KB, 4,591 → 153 ms, server CPU 4,663 → 6 ms. The price: a whole read takes about 12% longer (huge), 16 → 21 to 23 ms (small).
- **Browser steps repeated on this version, next to `main`:** 792 screens of Reports and Home the same, and after changes made with the pages open 228 of 228 comparisons equal to a fresh load of `main`. The slow line and the old device were not repeated.

### E2. The Wallet reads every order for any period
- **Status:** pull request [#145](https://github.com/ZaidAfane3/bastah-jo/pull/145). **Win high, risk low** (medium until the last point). `server/wallet.ts`.
- **Before:** every opening read all the store's orders and all their history, whatever the period.
- **Built:** the database first names the orders that can count in the period; only those are read, 2,000 at a time. The money rules are the same functions.
- **Before → after (alone, by turns, medians of 5):**

  | Store, period | Time | Everyone else blocked |
  | --- | --- | --- |
  | Huge, a day | 1,234 → 46 ms | 501 → 5 ms |
  | Huge, a month | 1,249 → 90 ms | 520 → 16 ms |
  | Huge, a year | 1,235 → 753 ms | 522 → 27 ms |
  | Medium, a month | 102 → 14 ms | 39 → 2 ms |
  | Small, a month | 5 → 5 ms | 3 → 2 ms |

- **Bad condition, 10 openings of the huge store at once with 512 MB of heap:** before, the whole server died. After, all 10 answered: a day 0.9 s, a month 1.5 s, a year 5.9 s. The live server's limit isn't known here.
- **After a review: right after a database is put back from a copy, it is much slower.** The copy brings no statistics, and Postgres then picks a bad way: a day took 8.0 s and a month
  passed the 30-second limit (before the change: 2.7 s for a day). After `ANALYZE` (2 s): 49 and 132 ms. `docs/restore.md` now runs it; without it, Postgres catches up by itself.
- **The review's one run of a year was not faster** (1,437 → 1,712 ms). Not seen again: 7 runs by turns gave 2,895 → 1,310 ms on the machine as busy as it was then.
- **Not a 10x for a year:** about 1.6 times, and 20 at once still take 16 s.
- **Same answers:** 1,827 periods over five stores compared, 0 different. Breaking the new condition in six ways made a test fail each time (the sixth after a case was added for it).
- **Failed on the way:** joining every closed month to find moved orders cost 277 ms in Postgres; only the closings inside the period are looked at.
- **A small change:** a long period is read in several steps, so an order changed in that second may show just before or just after its change.
- **Not tested:** a dropped connection, the live database.
- **Made safer (31 Dec):** the slow way after a restore is gone from the query itself. On a copy without statistics, `main` → now: a day 2.5 → 0.06 s, a month 2.4 → 0.4 s (the version before: over 30 s), a year 3.6 → 1.2 s.
  25,000 random periods and 60,000 random histories: no order missed. Speed on a busy machine: month 2,398 → 210 ms, day 2,242 → 122, year 2,247 → 1,571; medium store's month 225 → 26 ms. The many-at-once test was not repeated.

### E3. A question from connected Claude reads the whole store
- **Status:** pull request [#130](https://github.com/ZaidAfane3/bastah-jo/pull/130). **Win high, risk low** (it only reads). `server/connect/tools.ts`.
- **Before:** every question read all orders with their history: 358,524 rows for one order of the huge store.
- **Built:** each question reads only what its answer needs. **Before → after**, tools run directly, old and new in turn, busy machine:

  | Question | 60,000 orders | CPU | Rows | 5,000 orders | 100 orders |
  | --- | --- | --- | --- | --- | --- |
  | One order | 11,214 → 64 ms | 6,195 → 20 ms | 358,524 → 34 | 1,432 → 10 ms | 81 → 7 ms |
  | Latest orders | 8,463 → 430 ms | 5,260 → 75 ms | 358,521 → 287 | 1,193 → 139 ms | 90 → 33 ms |
  | Products | 9,569 → 263 ms | 5,785 → 159 ms | 358,521 → 1 | 1,056 → 16 ms | 78 → 5 ms |
  | Summary | 22,922 → 14,647 ms | 14,170 → 9,033 ms | 722,399 → 363,878 | 3,164 → 1,788 ms | 233 → 93 ms |

- Over HTTP, huge store: one order 7,992 → 28 ms (before: one try).
- **Not a 10x:** the summary (about 2 times) and searches by product or city (2 to 4 times) still go through every order. The sales report was not touched.
- **Same answers:** 1,546 whole answers against `main`, and 4,733 against the old logic, on stores with awkward rows added. The one difference came from midnight passing between two runs; asked again on one day it was gone.
- **Bad conditions:** while the huge store was asked, another request waited 166 ms at worst (482 before). Slow network and old phones don't apply. **Not tested:** the real Claude app, more than 300,000 orders.

### E4. Small pictures in small boxes
- **Status:** pull request [#126](https://github.com/ZaidAfane3/bastah-jo/pull/126). **Win high, risk low.**
- **Tried:** the small copies the server already makes, in every box of 22 to 64 px that showed the full photo.
- **Measured:** Chromium at 390x844, 3x, adding up the answers of `/media/…`; really uploaded 1600 px WebP photos of about 215 KB. Not alone on the machine.
- **Before → after:** shopper's orders (16 photos) 3,432 → 183 KB; invoice (10) 2,148 → 115 KB; phone menu 633 → 105 KB; discount's product window with 200 products 43,746 → 655 KB.
  Slow network, last photo in: invoice 60.4 → 18.0 s, phone menu 13.7 → 2.8 s (medians of 3).
- **Left out:** the store's page background, which would look blurry. **Not tested:** dropped connection, old device, Safari, Firefox.

### E5. Category and search pages draw every product
- **Status:** pull request [#147](https://github.com/ZaidAfane3/bastah-jo/pull/147). **Win high, risk low.** `components/storefront/fillList.ts`, `ShopFilters.tsx`, `sections.tsx`.
- **Built:** a category or search opened inside the store draws 48 products at once, then all the rest by itself, with nothing to press. A page loaded from its own address and the designer draw whole, as before.
- **Before → after, press to first cards (medians of 3):**

  | Products | Device | Before | After |
  | --- | --- | --- | --- |
  | 1,400 | old (6x slower) | 9,984 ms | 471 ms |
  | 1,400 | fast | 805 ms | 59 ms |
  | 140 | old | 1,028 ms | 400 ms |
  | 15 | old | 230 ms | 216 ms |

- **What stays slow:** with 1,400 products an old device still freezes once, 4.7 to 5.9 s (one Back: 10 s), while the rest is added. All cards are there at about 10.3 s; before, 10.0 s.
- **First version, given up for the lower risk:** 48 products and a "Show more" button, also in home lists set to "All", with `?show=all` for search engines. It also made a shared link to the 1,400 faster
  (first paint on a slow network 16.4 → 10.7 s) and halved the server's work for it, but it changed what shoppers and merchants see.
- **Failed on the way:** adding the rest in small steps took about 30 s in all, as each step styles every card again.
- **Found, not fixed (on `main` too):** after a reload the place on a long category is often lost: kept 14 of 48 times on `main`, 10 of 48 now.
- **Not tested:** Safari, real phones. The last commit, a guard for a missing address, came after the timings.

### E6. Order emails go one by one for the whole platform
- **Status:** pull request [#133](https://github.com/ZaidAfane3/bastah-jo/pull/133) (`9a71f941`). **Win medium, risk low.** `server/orderMail.ts`, `server/orderPace.ts`.
- **Before:** one email a request, one request every 1.2 s for all of Bastah, oldest first, so every store waited behind one store's bulk change.
- **Built:** two a second at most while the email service's own answer says there is room; today's pace until 2 s after this server sent a sign-in code or another email that waits for no turn; and the next email is of the waiting store served longest ago. The same keys and retries, no new table or column.
- **Before → after** (the app's own code, a stand-in for the service: 10 requests in any second, answers in 150 ms; no email left the machine), and the versions that were given up:

  | Waiting | `main` | Now | Given up: 5 a second, oldest first | Given up: 50 in one request |
  | --- | --- | --- | --- | --- |
  | One store at its limit, 200 emails | 239 s | 99 s | 40 s | 4.4 s |
  | 2 emails of another store, added 5 s later | 236 s | 1.8 s | 36 s | not measured |
  | 20 stores, 10 each: the last store's first email | 228 s | 17 s | 37 s | not measured |
  | The same: the first store's tenth email | 11 s | 81 s | 3 s | not measured |

- **Sign-in codes refused for lack of room,** six rounds of 4 minutes in turns, the same random codes, 5 a second, 7,230 in each: `main` 248 (3.4%), two a second alone 301 (4.2%), giving way 253 (3.5%). At 2 a second, 1,425 in each: 0, 1 and 0.
- **The same on a virtual clock,** about 100,000 codes at 5 a second. Refused, with the limit counted over any second / by the clock's seconds:

  | No order emails | `main` | 1 a second | 2 a second | 5 a second | 2 a second, giving way |
  | --- | --- | --- | --- | --- | --- |
  | 1.7% / 0.4% | 3.1% / 0.9% | 3.6% / 1.0% | 5.1% / 1.8% | 5.8% / 3.0% | 3.1% / 0.9% |

- **Cost of giving way:** 200 emails take 133 s with a code every 5 s, 222 s with one a second, 239 s with two. 5 s of quiet instead of 2 refused no fewer of these codes and was slower (168 s with a code every 5 s).
- **A fault found by an independent review, and fixed:** the quick and the shared clock didn't know about each other, and an email already waiting didn't give way, so 3 or 4 could go within a second. Now all wait in one line and the pace is looked at when each goes. Bursts of 8 codes every 4 to 5 s, codes refused and order emails sent in 5 minutes: `main` 0 of 528 and 250; before the fix 6 and 108; now 0 and 392.
- **What stays worse:** bursts of 9 codes in one moment: `main` 0 of 297 refused, now 33 (one in each burst), as two emails a second leave room for 8. 5 s of quiet would bring bursts every few seconds back to `main`'s level, but not a single burst after a quiet time; one email a second would, and takes 200 s and more for 200 emails.
- **Choosing the next email,** 575,500 rows of history: 200 waiting 0.3 → 0.8 ms, 10,000 waiting 3 → 52 ms.
- **Why 50 in one request was given up:** it relied on how the service treats its request keys where its documents are silent, needed new columns, and undoing it could leave up to 50 emails stuck (`1c4ce404`).
- **Bad conditions:** refusals, no answer, a server stopped at several places, two servers and five stores with random failures: each email arrived once. Without the service's headers: today's pace.
- **Not tested:** the real email service. A server knows only of the codes it sends itself: while two run together (a deploy), the reviewer saw 40 of 765 codes refused at 5 a second, `main` 18. After merging: move about 20 orders, and see that Diwan > Emails empties in about 20 seconds and the service's log shows no 429.

### E7. Share card drawn again on every request
- **Status:** pull request [#137](https://github.com/ZaidAfane3/bastah-jo/pull/137). **Win medium, risk low.** `app/[slug]/og.png/route.tsx`, `server/shareCards.ts`.
- **Before:** each app that shows a shared link made the server draw the picture from nothing.
- **Built:** a drawn card is kept in memory (32 MB at most), found by a fingerprint of everything on it. The store and its pictures are still checked every time.
- **Before → after (alone, by turns, medians), the same card asked for again:**

  | Card | Time | Server CPU |
  | --- | --- | --- |
  | Small store, 3 photos | 635 → 15 ms | 1,320 → 16 ms |
  | Medium store, a product | 376 → 19 ms | 689 → 16 ms |
  | Huge store, a product | 425 → 66 ms | 757 → 75 ms |

- **Not faster:** the first drawing, and the size (about 650 KB). How many of these requests reach the live server is not known.
- **Bad conditions:** with 20 new cards at once, another visitor waited at most 111 ms instead of 2,092; the 20 took 5.1 s instead of 3.9. New price, suspended store, deleted picture: right on the next request. 11 cards compared, the same byte for byte.
- **Fixed after a review:** letters and emoji our font lacks come from outside hosts, asked without a time limit. When such a host hung, two stuck cards held up every other store's new
  card (none after 15 s; now 3.3 s), and a card drawn while it was down was kept without its letters (now it is sent, but not kept). For this the server's `fetch` is replaced by one that
  treats only the calls made while a card is drawn differently. While such a host is down, each card that needs it still takes 3 s.
- **Failed on the way:** reading smaller photos gained nothing. JPEG would be about 10 times lighter, but how apps treat it at a `.png` address can't be checked here.
- **Not tested:** real apps' previews, Cloudflare.
- **Made safer (31 Dec):** the server's `fetch` is left alone again. Only cards written in letters our own font has (Arabic, English, Western European, digits) are kept; cards with emoji or other alphabets are drawn each time, as on
  `main`, and don't delay others. If the outside host fails, those cards behave as on `main`. 53 cards the same byte for byte. Asked again: 592 → 16 ms (small store, busy machine).

### E8. Phone-size photo copies are lost at every deploy
- **Status:** pull request [#129](https://github.com/ZaidAfane3/bastah-jo/pull/129), **closed by the owner's choice (1 Jan 2027), branch kept**. **Win medium, risk low.** `server/mediaSizes.ts`, `Dockerfile`, `docker-compose.yml`.
- **Before:** the copies were in the container's own folder, so each deploy lost all of them.
- **Built:** a Docker volume keeps them, up to 5 GB, never the disk's last 1 GB.
- **Before → after (alone, by turns, medians of 3), 24 photos right after a start:** 1,806 → 269 ms, CPU 2,660 → 150 ms, memory after 476 → 225 MB. With half of them kept: 1,158 → 249 ms.
- **Not a 10x wait:** 6.7 times. The hunt's 100 to 140 ms did not hold right after a start. Nothing gained the first time a photo is ever asked for, nor on a 400 kbps line. Cloudflare already hides part of the wait.
- **Bad conditions:** new volume, replaced container, old and new versions mixed, server killed three times while drawing, full disk, folder that can't be written to: pictures always sent, never half a copy.
- **Not tested:** the whole image build, the real server's disk, a real power cut.

### E9. Start-up repeats finished data repairs
- **Status:** pull request [#132](https://github.com/ZaidAfane3/bastah-jo/pull/132), **closed by the owner's choice (1 Jan 2027), branch kept**. **Win medium, risk low.** `server/db.ts` setUp, `server/schema.ts`.
- **Before:** each deploy that changes the tables ran old repairs again over every order and its history, while every request waited.
- **Built:** each repair is marked done in the database, in the same transaction.
- **Before → after (alone, main and branch in turn, medians of two rounds of 5), 115,000 orders:**

  | History rows | Whole wait | The setup's SQL |
  | --- | --- | --- |
  | 1.5 million | 865 / 1,269 → 256 / 205 ms | 700 / 997 → 57 / 47 ms |
  | 60,000 | 348 / 328 → 86 / 87 ms | 296 / 290 → 39 / 40 ms |

- **Not a 10x for the person waiting:** the SQL is 7 to 21 times faster, the wait 3 to 6 times. What is left is mostly the search for values not yet encrypted. The first deploy of this change gains nothing.
- **Bad conditions:** tens of thousands of broken rows were repaired to the same tables as on `main`, compared by checksum. Forward, back to the older version and forward again works.
- **Not tested:** a full backup and restore, a real container deploy, a cold disk.

### E10. Side-menu and board counts read all the store's orders
- **Status:** pull request [#144](https://github.com/ZaidAfane3/bastah-jo/pull/144), **closed by the owner's choice (1 Jan 2027), branch kept**. **Win low, risk low.** `server/merchantBadges.ts`, `server/storeOrders.ts`, one index in `server/schema.ts`.
- **Before:** each open dashboard asks for these numbers every minute, and the Orders page counted the same orders three times.
- **Built:** one count gives all three numbers, and the menu's counts go straight to the new orders by an index.
- **Before → after (by turns, medians of 15):**

  | Request | Before | After |
  | --- | --- | --- |
  | Orders board, 60,000 orders | 162.5 ms | 74.0 ms |
  | The same, 250,000 more orders on the platform | 437 ms | 238 ms |
  | Orders board, 5,000 orders | 21.2 ms | 16.6 ms |
  | Orders board, 100 orders | 9.6 ms | 9.6 ms |
  | Menu counts, 60,000 orders, seen a day ago | 9.5 ms | 6.8 ms |

- **The hunt's figure did not repeat.** 53 ms for the menu count was one bad plan Postgres picked with old statistics; it was about 2 ms here.
- 1,000 small stores with a page open, much bigger platform: 292,051 → 25,321 pages of data read a minute for the menu, but no clear change in time.
- **Worse in one number:** with a last look 30 days ago, 5,045 pages of data instead of 2,021, in about the same time.
- **Failed on the way:** the first before and after was thrown away. The new version's first start rewrote every order, so the two copies were no longer alike (E9 is about that rewriting).
- **Left over:** the board's list of its newest 100 orders reads the whole orders table for the huge store, about 100 of the 238 ms. Not fixed.
- **Not tested:** slow networks, old devices (the answer is the same).

### E11. Products page draws the whole list on each letter
- **Status:** pull request [#146](https://github.com/ZaidAfane3/bastah-jo/pull/146). **Win high, risk low.** `components/ProductRows.tsx`, `components/Products.tsx`.
- **Before:** each letter typed about one product drew the rows of every product again, and a long list opened all at once.
- **Built:** the rows are a component of their own that typing doesn't touch. The first 40 show at once and the rest follow while the browser is free; rows out of view are not laid out.
- **Before → after (by turns, medians of 3; the machine was noisy, single figures move by up to 2 times):**

  | | 2,000 products | 200 | 24 |
  | --- | --- | --- | --- |
  | A letter shows | 173 → 27 ms | 42 → 24 ms | no clear change |
  | A letter shows, old device (6x slower) | 1,369 → 119 ms | 191 → 93 ms | 92 → 70 ms |
  | Slowest letter in search, old device | 6.9 → 0.26 s | 0.85 → 0.21 s | no change |
  | The list first shows, old device | 13.2 → 4.2 s | 4.2 → 3.5 s | no clear change |

- **Slow network, old device, 2,000 products (one run):** the list shows after 32 s instead of 47.
- **What gets worse:** on an old device the last of 2,000 rows come about 10 s after the first, so the browser's "find in page" can miss a product until then.
- **Same page:** the rows' HTML is the same for the three stores in both languages, but for two new class names. "Select all" is not faster (about 2 s).
- **Failed on the way:** adding 40 rows at a time in the background made too many layouts; one height for every row made the jump to a saved product land 60 to 90 px short.
- **Fixed after a review:** scrolling just after a save could pull the list back to the saved product (9 to 15 of 20 tries, by wheel, touch, keys or scrollbar; now 0, as on `main`).
- **Found, not fixed (it is on `main` too):** when the saved product is far away, the list's own scroll to it can go on after the merchant starts to scroll.
- **Found, not fixed (it is on `main` too):** on a phone with 2,000 products, a product saved far down the list doesn't come into view.
- **Not tested:** Safari, Firefox, a real old phone, a dropped connection.

### E12. Home works out its figures on every redraw
- **Status:** pull request [#134](https://github.com/ZaidAfane3/bastah-jo/pull/134). **Win medium, risk low.** `components/Dashboard.tsx`, `components/homeFigures.ts`.
- **Before:** each letter in the goal's box and each chart bar pointed at read every order again, six times over.
- **Built:** the figures are kept until the orders, the products, the day or the view change.
- **Before → after (alone, two rounds in turn, old device one round for the huge store), script time per redraw:**

  | Orders | Key in the goal's box | The same, old device |
  | --- | --- | --- |
  | 60,000 | 97 to 115 → 5 ms | 803 → 41 ms |
  | 5,000 | 12 to 13 → 5 ms | 86 to 93 → 37 to 39 ms |
  | 100 | 5 → 5 ms | not reported |

- The hunt's 220 to 300 ms came from a busy machine. Changing Daily to Monthly gains less (about 100 → 40 ms). Opening the page and the minute's check are not faster.
- **Same figures:** 27 moments around days, months and years on three stores, 0 different.
- **Not tested:** Safari, Firefox, a real phone. The network plays no part.

### E13. Theme code on every merchant page
- **Status:** pull request [#135](https://github.com/ZaidAfane3/bastah-jo/pull/135). **Win medium, risk low.** `components/MerchantPopup.tsx`, `components/ThemeAccessNotice.tsx`.
- **Before:** a 284 KB (compressed) file with every theme, about 10% used, on nearly every merchant page, for a pop-up that is seldom there.
- **Built:** the themes are loaded only when there is a pop-up, or a paid theme that was not bought.
- **Before → after**, small store, nothing kept in the browser: Home's code 861 → 563 KB, Orders 879 → 580, Products 984 → 680, Reports 1,000 → 697. The theme store: no change.

  | First figure | Before | After |
  | --- | --- | --- |
  | Home, old device, slow network (median of 3) | 29.2 s | 22.3 s |
  | Orders, the same (one run) | 29.3 s | 23.2 s |
  | Home, fast computer and network (median of 3) | 609 ms | 560 ms |

- **Not a 10x:** about 1.3 times faster, on a first visit. The first page or pop-up that needs the themes downloads them then, about 6 s at 400 kbps.
- **Bad conditions:** with the late file dropped or missing, the page stays whole and the pop-up comes on the next page.
- **Not tested:** the huge store's times, two tabs, Safari, Firefox, a real phone.

### E14. Every page loads the styles of every theme
- **Status:** pull request [#149](https://github.com/ZaidAfane3/bastah-jo/pull/149). **Win medium, risk low** (medium until the last point). `scripts/theme-styles.mjs`, `components/storefront/themeStyles.tsx`.
- **Before:** `app/globals.css` holds the styles of all 26 themes that have their own, and every page waited for all of it.
- **Built:** the rules stay written in that file; the build cuts it into one shared file and one for each theme, which comes with the stores that use it.
- **Before → after (by turns, empty cache, phone size, medians):**

  | First paint, slow network (400 ms, 400 kbps) | Before | After |
  | --- | --- | --- |
  | Website's home page | 7.5 s | 5.4 s |
  | Small store | 7.6 s | 5.6 s |
  | Store with the largest theme file | 7.0 s | 5.4 s |
  | Huge store | 9.1 s | 5.2 s |

- All styles, compressed: 159 → 83 KB on the home page, 139 → 64 KB in a small store. On an old device with a fast network the home page's first paint did not clearly change.
- **Looks the same:** the final styles of every element compared for every theme, phone and desktop, Arabic and English: 1.9 million elements, 0 different.
- **Bad conditions:** a late theme file never shows a bare store. One that never loads shows "could not load, reload"; before, a failed style file left a bare but readable store.
- **Fixed after a review:** at middling speeds React threw the server's store away and drew it again (4 to 7 of 7 loads; `main` 0 of 7). On a first visit it no longer does: 0 of all loads at 1x, 1.6x and 4x,
  also at full speed, where `main` does it in every load of a small store. For this every page's language is told once the parts that came are in place (`components/pagePlaced.ts`).
  A theme's file that failed twice inside the app is asked for again, at once when the connection is back. A rule written inside a rule now stops the build instead of going missing.
- **Failed on the way:** the first build flashed an unstyled store when the file came late (fixed, with a test). Comparing two servers side by side was too noisy; the comparison was made on one page.
- **Not tested:** Safari, Firefox, real phones, Diwan's previews, a store on its own domain, and how much longer the build takes.
- **Made safer (31 Dec):** a test reads the rules with Tailwind's own reader and finds `main`'s exact rules for each of the 26 themes and for none. The language wait now touches only stores with a theme's file (0 of 45 loads drawn twice; first visits only, see below).
  464 pages in Chromium and 29 homes each in WebKit and Firefox match. **What can be noticed:** `main` has two slightly different looks for some themed stores, one on fast devices and one on slow; now all see the second on a first visit (one heading 35 px lower; not seen again in a later comparison of the 26 themes on a phone).
- **Corrected (31 Dec), later visits with everything in the cache:** a store with a theme's file is still often drawn twice, when the page's code runs before the theme's link arrives: 29 of 36 on a fast computer, 8 of 8 on a slow network (`main` 20 of 20 and 8 of 8). First visits: 0 of 36.
  Largest paint, themed store, `main` → now: fast computer 300 → 228 ms (36 visits each), old device 1,936 → 1,160 ms (15 each), slow network 1,430 → 1,375 ms (8 each).
  A little worse there: on the slow network the first paint comes at about 1,375 ms instead of 1,010, with a small shift (0 → 0.078).

### E15. The store page is drawn, and its list sent, twice
- **Status:** pull request [#142](https://github.com/ZaidAfane3/bastah-jo/pull/142). **Win medium, risk low** (medium until the last point). `app/[slug]/page.tsx`.
- **Before:** each visit drew a loading screen and then the store, and sent all products with both. The loading screen covered questions that take about 4 ms.
  The whole server drew about 17 small-store pages a second.
- **Built:** the page waits up to 1.5 s for the store and sends it once. A slow database still gets the loading screen, now with only the products it can draw.
- **Before → after (by turns, medians of few runs):**

  | | 24 products | 200 | 2,000 |
  | --- | --- | --- | --- |
  | Page, compressed | 39 → 26 KB | 61 → 38 KB | 259 → 147 KB |
  | Server CPU per view | 48 to 61 → 38 to 42 ms | 92 → 62 ms | 498 → 288 ms |
  | Store seen, slow network | 7.6 → 7.3 s | not measured | 22.0 → 8.6 s (2 runs) |
  | Main content, old device, fast network, two runs | 2.26, 2.64 → 1.35, 1.91 s | not measured | not measured |

- **Busy server:** 30 visitors on the huge store: median wait 13.1 → 6.8 s. Other stores while 4 visitors keep opening it: 1,484 → 928 ms.
- **What gets worse:** with every database answer 250 ms late, the small store comes at about 2.6 s instead of a loading screen at 1.1 and the store at 2.1. On an old device the first thing painted came 0.23 s later in one of two runs.
- **Failed on the way:** removing the blank first screen (`loading.tsx`) would show Bastah's own loading screen instead.
- **Same page:** the store's HTML, title, tags and addresses match for all three stores and for closed, moved and missing ones.
- **Not tested:** a real phone, Safari, a cold server start.
- **Made safer (31 Dec):** the shorter loading screen is gone, and the wait is 0.6 s instead of 1.5. When the store isn't ready, everything goes `main`'s way. 570 answers and 142 finished pages match `main`. Small / medium / huge: page 208 / 405 / 2,438 →
  125 / 225 / 1,258 KB (not compressed), CPU 60 / 99 / 456 → 51 to 54 / 77 to 83 / 260 ms. 30 visitors on the huge store: 13.6 → 5.3 s. **At overload the gain mostly goes** (60 visitors: 24.8 → 23.7 s), as most views then go `main`'s way. A database 250 ms late: blank 0.4 to 0.7 s longer.

### E16. The store's texts are cleaned the slow way, and its search list built on every view
- **Status:** pull request [#140](https://github.com/ZaidAfane3/bastah-jo/pull/140). **Win medium, risk low**, but it touches the code that keeps unsafe text out, so read it with care. `components/safe.ts`, `components/productWords.ts`, `components/storefront/search.ts`.
- **Before:** every word of every product went through all the cleaning steps on each view, though it was already clean. The search list was built even for shoppers who never search.
- **Built:** one look tells whether a text needs cleaning; if so, the old code runs unchanged. The search list is made when a search box is opened.
- **Before → after (alone, by turns, two passes):**

  | | 2,000 products | 200 | 24 |
  | --- | --- | --- | --- |
  | Server CPU per view | 481, 504 → 273, 280 ms | 90, 89 → 83, 71 ms | 56, 58 → 53, 55 ms (near noise) |
  | Longest freeze, old device (6x slower) | 668 → 421 ms | not reported | not measured |

- **Not a 10x:** about 1.8 times for a huge store. The first search letter takes the same 176 ms.
- **Same answers:** compared for every single character, random texts and whole pages. Removing any of seven parts of the new check made the test fail.
- **Failed on the way:** building the search list at the first letter made that letter slower (264 against 192 ms), so it is built when the box opens.
- **Measured without #139 (E17):** both save part of the same work, so their gains don't add up in full.
- **Not tested:** the merchant's pages in a browser, real phones.

### E17. The store's data is cleaned again on every view
- **Status:** pull request [#139](https://github.com/ZaidAfane3/bastah-jo/pull/139), **closed by the owner's choice (1 Jan 2027), branch kept**. **Win medium, risk low** (medium until the last point). `server/keptStores.ts`, `server/publicStore.ts`.
- **Before:** every visit read, decrypted and cleaned all of the store's products and design, twice for a page.
- **Built:** they are kept in memory (64 MB at most) for as long as the saved row is the same. Every visit still asks the database, so a change shows at once.
- **Before → after (alone, two runs a side in turn):**

  | | 2,000 products | 200 | 24 |
  | --- | --- | --- | --- |
  | Reading the store, once | 80 to 114 → 4 ms | not reported | not reported |
  | The whole page | 393 to 416 → 251 to 259 ms | 78 → 63 to 66 ms | 43 to 47 → 42 ms |
  | The page's CPU | 464 to 468 → 285 ms | 90 to 92 → 70 to 73 ms | 47 to 52 → 46 to 47 ms |

- **A 10x in the reading only.** Most of the rest is drawing the page (E15, E16, E18).
- Other stores while one visitor keeps opening the huge one: 364 to 377 → 205 to 233 ms.
- **Changed on the way:** the first idea, Postgres' own row version, can repeat after a restore, so the random start of the encrypted value is used instead.
- **Bad conditions:** 60 saves against three constant readers, no old or mixed answer. 2,548 answers compared with `main`, all the same. Old device, huge store: shown in 3.4 to 3.5 → 2.6 s; slow line 8.7 → 8.3 s. The server's memory levelled off at 522 MB instead of 428 with 1,000 stores in turn.
- **Size, measured again after a review said this change alone makes pages bigger:** it makes them smaller, 91.3 → 80.8 KB (2,000 products), 45.0 → 40.9 (200), 39.2 → 35.4 (24), 5 loads
  each, as both drawings of a page now share the same products. #142 sends only one of them, so together with it this saving should mostly go.
- **Not tested:** several server processes, a real restore, a dropped connection.
- **Made safer (31 Dec):** only the products and the design are kept (no pages, categories or themes), they can't be changed by mistake in production either, and any doubt means a full read. A real restore under a running server, and 400 random changes
  with two processes, gave no old answer. Both readings a page needs: huge store 131 to 151 → 7 ms, small 9 to 10 → 5 to 7 ms. After a save of a huge store: 6 to 9 ms more CPU. Whole pages were not timed again.

### E18. Finished store pages are thrown away after each visitor
- **Status:** pull request [#148](https://github.com/ZaidAfane3/bastah-jo/pull/148), **closed by the owner's choice (1 Jan 2027), branch kept**. **Win high for a busy store, risk medium** (one drawing is given to several visitors). `server/sharedStorePages.ts`, `components/storeVariant.ts`, `middleware.ts`.
- **Built:** visitors who open the same page within one second share one drawing, made without anything of any visitor's. Signed-in visitors, search engines and anyone with an unknown cookie get their own. `STORE_PAGES_SHARED=off` turns it off.
- **Before → after (switched off → on, medians of 3):**

  | | Small store | Huge store |
  | --- | --- | --- |
  | Server CPU per visit in a burst | 58 → 21 ms | 463 → 92 ms |
  | Pages a second, 1 / 10 / 50 visitors | 20 / 22 / 14 → 57 / 108 / 101 | 2.4 / 1.8 / 0 → 15 / 26 / 21 |

- Other stores while the huge one is busy: 1,720 → 240 ms. 40 visits right after a restart: 9.1 → 3.7 s.
- **Nothing gained when visits come alone,** nor on a mixed day of 12 visits a second over 1,003 stores.
- **What gets worse:** a new price or a pause can show up to 1 s late (longest seen 0.8 s). Orders are still priced when placed.
- **First version, given up for the lower risk:** a page was kept for 30 s and every visit asked the database whether it had changed. Huge store with 50 visitors: 50 pages a second, small 148. On a mixed day 25 to 34% of visits got a kept page
  (CPU 70 → 60 and 62 → 49 ms a visit). It rewrote React's stream and had to know every table a page is made from: high risk.
- **Failed on the way:** keeping pages already compressed (Next compresses them again), and asking Next for the whole page at once by a search engine's name (it still sends it in steps).
- **Same page:** 200 pairs of shared and own pages match, 4 of them but for the order of their parts.
- **Not tested:** how often real visits come in bursts, the live server, Cloudflare, a merchant's own domain on a running server.

### E19. Postgres compiles Diwan's big queries before running them (JIT)
- **Status:** pull request [#138](https://github.com/ZaidAfane3/bastah-jo/pull/138). **Win medium, risk low.** One setting in `server/db.ts`.
- **Before:** Postgres compiled each query it guessed to be big, on every run, and the compiling took longer than the query. The published `postgres:16-alpine` image does this (checked in the image, not on the live server).
- **Before → after (by turns, medians), whole requests:**

  | Request | 1,003 stores | 10,003 stores |
  | --- | --- | --- |
  | Diwan home, 7 days | 20 → 19 ms | 2,167 → 580 ms |
  | Diwan home, 30 days | **1,520 → 113 ms** | 2,837 → 1,277 ms |
  | Diwan home, all time | 2,251 → 767 ms | 7,934 → 6,542 ms |
  | Stores sorted by orders | 504 → 129 ms | 3,744 → 3,295 ms |

- **A 10x in one case only.** The hunt's 3,283 → 397 ms came out as 2,167 → 580 ms here. Merchants and shoppers gain nothing.
- Memory of one database connection after those queries: 26 → 2.6 MB.
- **Looked for harm:** about 190 requests with it on and off, none slower beyond noise, every answer the same.
- **Not tested:** the live server, many staff at once, a platform of about 100 stores (nothing should be compiled there).

### E20. Diwan's store log looks through all history
- **Status:** pull request [#131](https://github.com/ZaidAfane3/bastah-jo/pull/131), **closed by the owner's choice (1 Jan 2027), branch kept**. **Win low, risk low.** `server/activityDetail.ts` aboutShopSql.
- **Before → after**, one query, 300,000 log lines: about 3,340 → 104 database pages, 57 → 0.7 ms. The whole store page, old and new in turn, medians of 25:

  | Request | 300,000 lines | 500 lines |
  | --- | --- | --- |
  | Store page, ordinary store | 90 → 21 ms | 16 → 15 ms |
  | Store page, 60,000 orders | 260 → 235 ms | 261 → 208 ms |
  | "See all", ordinary store | 49 → 10 ms | 5.5 → 5.6 ms |
  | "See all", 60,000 orders | **11 → 52 ms, slower** | 72 → 18 ms |

- **Not a 10x:** about 4 times for the page, and nothing while the log is small.
- **Failed on the way:** the hunt's own rewrite, an `IN (… UNION ALL …)`, took 8.6 s and 15 s for the store with 60,000 orders, and lost campaign lines whose number starts with zeros. A test keeps it from coming back.
- **Same lines:** 221 stores, 195,644 lines compared, 0 different.
- **Not tested:** a cold database. Slow network and old phones get the same bytes.

### E21. Saving a cart cleans the store's whole product list
- **Status:** pull request [#143](https://github.com/ZaidAfane3/bastah-jo/pull/143). **Win high, risk low.** `server/storeCarts.ts`. (Numbers below: the first version, which changed orders too.)
- **Before:** each cart save and each order read and cleaned all of the store's products, even for one product in the cart.
- **Built:** only the products in the cart are cleaned. Carts saved at the same moment at one store share one reading of its list, which always starts after they arrived.
- **Before → after (by turns, three runs, medians):**

  | | Before | After |
  | --- | --- | --- |
  | 50 carts at once at the huge store, all saved | 2,677 ms | 192 ms |
  | Slowest order at another store meanwhile | 2,871 ms | 179 ms |
  | Peak memory | 982 MB | 387 MB |
  | One cart alone, huge store | 62 ms | 26 ms |
  | One order alone, huge store | 109 ms | 72 ms |
  | One cart, one order, small store | 13 ms, 30 ms | 11 ms, 24 ms |

- **The 10x is in a rush only.** Alone, 1.2 to 2.4 times.
- **Failed on the way:** cleaning only the cart's products still made others wait 436 ms (from 2,539); sharing the reading brought it to 16 ms. Keeping the opened list in memory was not needed.
- **Same answers:** 1,268 carts and 960 orders at 40 made-up stores, old and new code: the same answers and the same saved rows.
- **Not tested:** slow networks and old devices (nothing in the browser changes).
- **Made safer (31 Dec):** placing an order is left exactly as on `main`, which gives up its gain (109 → 72 ms, huge store). Only saved carts changed; their prices are shown to the merchant and used in reminders, never charged.
  50 carts at the huge store: another store's order 3,515 → 209 ms, all saved in 3,268 → 191 ms, one cart's CPU 69 → 15 ms (one clean pair; a second on a busy machine 5,387 → 502 ms).

### E22. An order looks through all the store's orders
- **Status:** pull request [#141](https://github.com/ZaidAfane3/bastah-jo/pull/141), **closed by the owner's choice (1 Jan 2027), branch kept**. **Win low, risk low.** One small index in `server/schema.ts`; the query and its answers are the same.
- **Before:** with a discount for new or returning customers, or once per customer, each order looked for old orders with no customer fingerprint by reading all the store's orders, and sometimes every store's, while the store's data was locked.
- **Before → after (made-up data, no such old orders):**

  | | The look-up | The whole order |
  | --- | --- | --- |
  | Store with 60,000 orders | 37 to 42 → under 0.02 ms | 113 → 83 ms |
  | Store with 5,000 orders | 3 → under 0.02 ms | 31.5 → 26.9 ms |
  | Store with 100 orders | 0.05 → under 0.02 ms | 18.6 → 18.4 ms |

- **A 10x in one small part only.** The hunt's claim that it keeps growing with the platform was wrong: at 1 million orders Postgres reads only the store's own.
- **Bad conditions:** old or missing database statistics, and half of the other stores' orders without fingerprints: still 2 pages read. No extra cost for writing an order.
- **First start after deploying:** the orders table can't be written while the index is made (0.16 s at 115,000 orders, 1.3 s at 1 million).
- **Not tested:** the live database, many orders at one store at once.

### E23. Saved data can't be compressed once sealed
- **Status:** pull request [#136](https://github.com/ZaidAfane3/bastah-jo/pull/136), **closed by the owner's choice (1 Jan 2027), branch kept**, which ships switched off. **As merged: no win, risk low. Once on: win low to medium, risk medium.** `server/crypto.ts`, `server/store/values.ts`.
- **Before:** a store's products are one encrypted value, and encrypted text can't be compressed, so one new price writes the whole list again.
- **Built:** long values can be compressed (zstd) before they are encrypted. Both forms are always read; the small one is written only with `SAVED_VALUES_SMALL=on`.
- **Before → after, switched on** (medians of 3 rounds in turn, made-up words), database log written:

  | Action | 2,000 products | 200 | 24 |
  | --- | --- | --- | --- |
  | Change a price | 1,991 → 106 KB | 200 → 15 KB | 25 → 5 KB |
  | Confirm and cancel an order | 3,992 → 222 KB | 408 → 37 KB | 61 → 19 KB |

- **Expect less on real stores; how much isn't known.** Their texts repeat less. This file said 6 to 12 times; a review doubted it, and with random text the value gets only 2.2 to 3.5
  times smaller. Waiting time and CPU stay about the same.
- **Changed after a review:** the script for going back skips a damaged value, names it and ends with an error, instead of stopping there.
- **Bad conditions:** all 9,029 saved values read the same before, after, and after going back. `main` of today stops with an error on a small value and never saves over it.
- **To switch it on:** only after at least one more deploy, as the version kept for going back must know the new form (`docs/database.md` in the pull request).
- **Not tested:** real merchants' data, Node 26, the Docker commands in its guide.
- **Tried to make it low once on, and failed (31 Dec):** going back to an older version is no longer one revert. `main` on small values stops prices and orders with an error while the deploy's health check says all is well. Nothing is lost.
  Advice: merge it off, and leave it off unless the log or the backups get too big.

### E24. A rush of sign-ins holds up every page
- **Status:** pull request [#157](https://github.com/ZaidAfane3/bastah-jo/pull/157). **Win high, risk low.** `server/passwordLine.ts`, `server/auth.ts`.
- **Before:** up to 16 passwords were checked at once, in the same thread pool of Node that compresses every page and answer. Each page stood in line behind them. Made-up accounts and wrong passwords do it too.
- **Built:** one line around the only place that checks passwords: at most half the cores at once.
- **Before → after** (small store's page, by turns, medians of 2 to 3 rounds):

  | Sign-ins at once (made-up accounts) | Store page | Sign-ins a second | One sign-in, middle |
  | --- | --- | --- | --- |
  | 0 | 79 → 77 ms | | |
  | 16 | 1,061 → 110 ms | 37 → 19 | 430 → 811 ms |
  | 50 | 2,998 → 112 ms | 36 → 20 | 1,393 → 2,370 ms |
  | 200 | 3,446 → 113 ms | 36 → 21 | 5,920 → 7,054 ms |

- **The price:** sign-ins are slower in a rush. A real person among 200 made-up ones: 3.4 → 9.2 s. The page gives up after 15 s, now reached at about 300 waiting instead of 540.
- **Nothing changes on a day with few sign-ins.**
- **Failed on the way:** a pool of 64 threads did not help, as 16 checks also crowd out the one thread that runs the app; 3 or 4 checks at once gave only part of it.
- **Not tested:** the live server's number of cores, Node 26, Cloudflare.
- **Independent review:** a flood of sign-ins from 20 addresses still keeps real people out, as on `main` (33 s against 37 s). By calculation about 15 addresses are enough now, about 27 on `main`. A Cloudflare rate limit on `/api/auth/login` would close it.

### E25. Database connections close between the once-a-minute checks
- **Status:** pull request [#156](https://github.com/ZaidAfane3/bastah-jo/pull/156). **Win medium, risk low.** `server/db.ts`.
- **Before:** a connection closed after 30 s without a question, and open pages ask once a minute, so a quiet site opened them anew each time.
- **Built:** 5 minutes, with a check that the connection is still alive. **Before → after**, first request after 60 quiet seconds: badges 24.4 → 7.4 ms, Orders board 28.8 → 13.9, Wallet 50.4 → 17.3, Home 116 → 61, store page 82 → 67.
- **Nothing on a busy site,** and little right after the app's own once-a-minute jobs.
- **Bad conditions:** a connection cut without a word is noticed in 20 s (before: still waiting at 90 s). Database restarted: fine at once.
- **What it costs:** about 75 MB of the database's memory at quiet times too. In one run with the huge store it was still rising slowly at the end.
- **Left out:** a minimum number of connections, as it never gives memory back.

### E26. The returns page reads its orders one at a time
- **Status:** pull request [#158](https://github.com/ZaidAfane3/bastah-jo/pull/158). **Win medium, risk low.**
- **Before → after:** 300 requests 417 to 424 → 37 to 39 ms, 6 requests 16 to 21 → 9 to 10 ms (HTTP, by turns, two rounds). 5,974 random answers the same.

### E27. Diwan's store lists add up every store's orders
- **Status:** pull request [#159](https://github.com/ZaidAfane3/bastah-jo/pull/159). **Win low (the team only, past the first page), risk low.**
- **Before → after, 1,003 stores:** page 20: 658 to 673 → 16 ms; page 41: 739 to 759 → 73; sorted by name 782 to 830 → 80; Plans page 20: 688 to 716 → 13 to 14; the first page: the same. Sorting by orders or sales still adds up all. 3,459 pages the same.

### E28. The website's finished home page waits under a loading screen
- **Status:** pull request [#154](https://github.com/ZaidAfane3/bastah-jo/pull/154). **Win medium, risk low.**
- **Before → after, until the headline can be read:** slow network, Arabic 18.8 → 8.0 s, English 13.9 → 7.5 s; old device 2.8 → 1.9 s; fast 0.74 → 0.72 s.
- **Did not hold:** the hunt's trial showed 757 → 128 ms for people coming back on a fast line. Not so: the headline's own fade takes 0.4 s.
- **Can be noticed:** on a slow first visit the text may move by about 3 px when its font comes.
- **Found, not changed:** without JavaScript every public page checked stays on its loading shapes, on `main` too. Someone who chose English and opens an Arabic address waits 19.5 s on a slow line, against 7.9 s at the English one; sending them there is a choice for the owner.

### E29. Every update leaves all stores without a page for 15 seconds
- **Status:** pull request [#160](https://github.com/ZaidAfane3/bastah-jo/pull/160), **closed by the owner's choice (1 Jan 2027), branch kept**. **Win high, risk low.** `server/quickStop.ts`, `server/untilDone.ts`, `server/ticketEvents.ts`, `next.config.mjs`, `Dockerfile`.
- **Before:** one open dashboard tab holds a live stream, which kept the old server from stopping until Docker killed it after 10 s. The new one then loaded the code of over 300 addresses before it answered anyone.
- **Built:** asked to stop, the server ends the streams and closes idle connections; what a request still has to send (an order's email) is finished first. Code is loaded when first asked for. Next runs without npm beside it.
- **Before → after** (`node:26-alpine`, one deploy for each number):

  | | Before | After |
  | --- | --- | --- |
  | No page, 1 open tab | 15.1, 14.3 s | 4.1, 3.1 s |
  | No page, 20 open tabs | 14.3 s | 3.0 s |
  | No page, no open tab | 4.4, 4.5 s | 2.6, 2.6 s |
  | The stop itself, 1 open tab | 10.1 s, killed | 0.16 s, clean |
  | Memory after the start | 420 to 444 MB | 243 to 285 MB |

- **Each part alone, 1 tab:** the stop 4.5 to 5.0 s, no loading at the start 13.1 to 14.2 s, no npm 13.7 s.
- **Lost emails, found on the way:** with orders coming in during the stop, 26 of 618 and 27 of 630 merchants were never emailed about theirs on `main`. Now all are. No order was lost either way.
- **What gets worse:** the first visit to each page after an update may be slightly slower (10 pages: 823 to 1,156 → 1,061 to 1,225 ms in all).
- **Left out:** starting the new container before stopping the old one. It would remove most of the rest, at more risk.
- **Not tested:** the real Cloudflare tunnel, the deploy script, the real email service. Few runs, on a shared machine.
- **Independent review:** real images and `deploy.sh`, with a failed health check too, all worked. It rates the risk medium, as every deploy depends on it. The first deploy still stops the old way (16.7 s); the gain starts at the second. With a very slow database (80 ms a query) and orders coming in, the stop was still killed at 10 s and 6 merchants' emails were lost, as today. An AI photo being made is now waited for too.

### E30. Drifting backgrounds redraw the page 60 times a second
- **Status:** pull request [#155](https://github.com/ZaidAfane3/bastah-jo/pull/155). **Win high** (battery and smoothness, not loading), **risk low.** `app/globals.css`, `components/home.css`.
- **Before:** the lights of the website's last banner and the gradient of a store's cover without a picture moved by changing the gradient, so the browser drew the page again for every frame, also when they were off screen.
- **Built:** each is drawn once and only its layer moves. No JavaScript.
- **Before → after, page open and untouched, how busy its main thread is** (by turns, medians of 5):

  | Page | Old phone (6x slower) | Computer |
  | --- | --- | --- |
  | Website's home page, at the top | 63.1 → 3.1% | 10.8 → 2.3% |
  | The same, banner on screen | 72.5 → 2.3% | 12.3 → 0.8% |
  | Store with the usual cover | 47.1 → 0.3% | 9.4 → 0.15% |

- **Looks the same:** screenshots at the same moments differ by at most 2 of 255 (cover) and 8 of 255 (banner), by rounding.
- **Failed on the way:** a 1 px line showed at the cover's edge at one end of the movement; fixed.
- **Not measured:** the graphics card's work and memory. **Not tested:** Safari, Firefox, real phones.

### E31. The light behind the mouse restyles the whole page
- **Status:** pull request [#161](https://github.com/ZaidAfane3/bastah-jo/pull/161). **Win medium** (visitors with a mouse, on the website), **risk low.** `components/CursorGlow.tsx`.
- **Before:** each move wrote the light's place in the page's `style`, which 91 lines of rules in `app/globals.css` look into, so hundreds of elements were styled again for every frame.
- **Before → after, style work for one frame:** home page 10.8 → 0.69 ms; 6x slower computer 57.8 → 3.9 ms, 12 → 34 frames a second; `/pricing` 6x slower 38.1 → 3.6 ms, 17 → 39 frames a second.
- **Not fixed:** while the mouse is over a main button, which drifts toward it, the same rules still run (16 ms a frame). Changing that would change how the button feels.
- **Not tested:** Safari, Firefox.

### E32. Confirming orders cleans, reads and saves the whole product list each time
- **Status:** two pull requests. [#153](https://github.com/ZaidAfane3/bastah-jo/pull/153), `server/stockAlerts.ts`: **win medium, risk low.** [#162](https://github.com/ZaidAfane3/bastah-jo/pull/162), **closed by the owner's choice (1 Jan 2027), branch kept**, `server/confirmLine.ts`, `server/storeOrders.ts`:
  **win high, risk medium** (it is where orders take stock). #162 contains #153; merge #153 first.
- **Before:** to tell whether a product was running low, each confirmed order cleaned all of the store's products twice. Many orders confirmed with one press were done one after the other, each reading and saving the whole list.
- **Built:** #153 cleans only the order's products. #162 lets new cash orders confirmed at the same moment share one reading and one saving, 25 at most; anything unusual, or a failure, goes the old way.
- **Before → after** (HTTP, two rounds each; #162 was run after the others, not in turns):

  | | main | #153 | #162 |
  | --- | --- | --- | --- |
  | One order, 200 products | 41, 30 ms | 15, 14 ms | the same as #153 |
  | One order, 2,000 products | 155, 157 ms | 55, 61 ms | the same as #153 |
  | 50 at once, 24 products | 701, 601 ms | 561, 457 ms | 318, 246 ms |
  | 50 at once, 200 products | 1,364, 1,133 ms | 630, 587 ms | 311, 281 ms |
  | 50 at once, 2,000 products | 5,893, 5,897 ms | 1,938, 2,199 ms | 386, 387 ms |

- A customer ordering in the 2,000-product store during such a press waited up to 6.3 s; with #153 up to 2.5 s, with #162 up to 0.6 s.
- **Same results:** 9,000 random product lists (#153) and 400 made-up stores (#162) against `main`'s code.
- **Bad conditions (#162):** one order refused or failing in the middle, a customer taking the last piece, two servers at once, and the server killed in the middle: pressing again worked and no piece was taken twice.
- **What gets worse (#162):** if the server dies in that moment, up to 25 orders go back to New together instead of one; if it dies right after saving, up to 25 orders' unsent emails are lost instead of one.
- **A fault found by an independent review (#162), and fixed:** when a database connection went silent, the store's later confirmations waited until the server restarted. With a proxy that stops passing data and 10 orders over 140 s: 0 of 10 answered in the first version, 9 of 10 now (the silent one gets no answer on `main` either). The line now goes on after 30 s. A COMMIT whose answer is lost is looked up in the database, so its orders get their true answers and emails.
- **A browser that sends 6 requests at a time gains less:** 6.9 → 1.2 s with 2,000 products (one earlier round).

### E33. Back loads the whole page again
- **Status:** pull request [#163](https://github.com/ZaidAfane3/bastah-jo/pull/163). **Win medium, risk medium** (win lowered from high on 1 Jan: it only counts for someone who leaves the site and comes back, and how often shoppers do was not measured). `middleware.ts`, `components/openPage.ts`, `components/keptPage.ts`, `components/storefront/visitorBasket.ts`.
- **Before:** every page is sent with `no-store`, which also stops the browser from keeping the page a visitor leaves.
- **Built:** the website's public pages and open stores, for someone not signed in, may be kept by his own browser. It is a list of what is open: anything else stays as it was. On return the store reads its prices and stock again.
- **Before → after, until the page is seen again** (by turns, HTTP/2, 2 to 5 runs a round, one to three rounds):

  | | Fast line | Slow line | Old phone |
  | --- | --- | --- | --- |
  | Small store | 386 to 401 → 39 to 46 ms | 987 to 1,019 → 28 to 40 ms | 1,212 to 1,284 → 93 to 95 ms |
  | Big store | 692 to 743 → 40 to 50 ms | 1,610 → 42 to 44 ms | 1,239 to 1,699 → 78 to 98 ms |
  | `/pricing` | 90 → 40 ms | 870 → 37 ms | 339 → 66 ms |

  A separate review measured less: 531 to 622 → 72 to 105 ms, and 1,729 to 1,923 → 178 to 361 ms on a slow phone.
- **Where it gives nothing:** a product opened inside a store, then Back: nothing loads on `main` either (3 of 3). Chrome also keeps some English website pages on `main` already.
- **Found by testing, and fixed:** (1) leaving while an order was being sent, then pressing Back, could end in a second order; (2) Chrome could show a signed-out shopper's name for a moment on Back.
  Now a page where the cart, checkout, "Buy it now" or the account was used is not kept at all, so Back to it is as slow as before. The name: 98 of 98 checks clean, every drawn frame searched.
- **A fault that is on `main` too, not fixed here:** leaving "Buy it now" in the moment the answer arrives, then Back and pressing again, made two orders in 44 of 100 tries on `main` and 34 of 100 here (10 and 10 when it arrives just before).
  Its own fix, a bug fix and not a win, is [#168](https://github.com/ZaidAfane3/bastah-jo/pull/168), merged on 1 Jan 2027 after three reviews.
- **Found by a review, and fixed on 1 Jan:** (1) words typed in the contact form were gone on Back, where `main` keeps them: 0 of 4, now 4 of 4. (2) At a merchant's own domain the page always loaded again: kept 0 of 20, now 28 of 28.
- **Found by a second review the same day, in the first fix above, and fixed:** (1) the typed words were carried in the tab's history, so after signing out the next person at a shared computer could see them with Back (8 of 8 cases; now 0 of 8, as on `main`). That carrying is taken out: a store page with typed words is no longer kept, and the browser gives the words back by itself.
  (2) When the browser had not kept the page, Back loaded it twice and was slower than `main`. An open page now also says `Vary: *`, so it loads once: old phone, never kept, 1,036 → 1,034 ms; a cart opened, 972 → 957 ms. (3) A visit could count twice.
- **Found by a third review, and fixed:** words typed in "Report this store" and then cancelled stayed in the closed form, so the next person who opened it saw them (10 of 10; now 0 of 10, as on `main`). The rule is turned round: once anything is typed, ticked or picked, the page is not kept, but for a store's search, the filters and order of a list, and the website's `/contact`.
- **Still slower than `main`:** a kept page where his basket, language or sign-in changed meanwhile wakes first and then loads: old phone, a store 1,024 → 1,119 ms, `/pricing` 330 → 452 ms.
- **A first test that missed the privacy fault:** it routed the browser's requests, which turns its disk copies off, so it passed the faulty version too. It was written again until it failed there.
- **A switch:** `PAGES_KEPT_FOR_BACK=off` turns it all off, also the new code in the browser.
- **Why medium:** it touches every public page, and Safari was never tried. Ten minutes on an iPhone would settle it.
- **Did not hold:** "55 requests become 1". It was 3 to 6 before and is 2 to 5 after, as most files were already kept.
- **Bad conditions:** price, stock, design, closing, cart, language and sign-in changed meanwhile; a shopper signed out; files of an older version gone; the kept page thrown away by the browser.
- **Not tested:** Safari, real phones, the live site behind Cloudflare, a merchant's real own domain (two made-up ones were).

### E34. The first pixels of a scroll restyle the whole store
- **Status:** pull request [#164](https://github.com/ZaidAfane3/bastah-jo/pull/164). **Win high, risk low.** `components/storefront/headEnd.ts`.
- **Before:** while a bar above the header scrolls away, or a header slides, the store wrote where the header ends into a CSS variable on its outermost element, so the browser styled everything inside again for each frame. Three parts use it.
- **Built:** the place is written on those three parts only, while they are there.
- **Before → after, a scroll of 70 px** (by turns, medians of 5):

  | Page | Style work | Longest frame |
  | --- | --- | --- |
  | Long category, old phone | 1,783 → 0 ms | 374 → 33 ms |
  | 24 products, old phone | 710 → 96 ms | 171 → 28 ms |
  | Theme with a cart page (Riwaq), old phone | 1,350 → 88 ms | 228 → 32 ms |
  | Theme whose header slides (Hattaf), old phone | 2,387 → 0 ms | 503 → 28 ms |
  | Long category, computer | 327 → 0 ms | 54 → 19 ms |

- **Measured again, after an independent review found less** (56 to 58 → 39 to 43 ms in a 200-product category): the times above were taken while other work ran on the machine, which made `main` look worse. Alone on it (`main` and this fix in turns, medians of 3, old phone):

  | Page | Style work | Longest frame |
  | --- | --- | --- |
  | Home, 24 products | 107 → 5 ms | 50 → 17 ms |
  | Home, 200 products | 235 → 5 ms | 117 → 17 ms |
  | Category in the 200-product store | 161 → 0 ms | 83 → 17 ms |
  | Category in the 2,000-product store | 364 → 0 ms | 183 → 17 ms |

  These are the figures the rank uses. The two themes were not measured again.
- **The zeros were checked:** none of the three parts is on those pages at that moment.
- **Same places:** 3,354 of 3,356 measured in all 29 themes and the default; the other 2 were `main` caught in the middle of a change. 174 of 180 pictures the same, 6 differ by 1 to 7 pixels.
- **Nothing for** a store with no bar whose header stands still, nor for the rest of the scroll.
- **Not tested:** Safari, Firefox, real phones.

### E35. A formatter made for each price
- **Status:** pull request [#165](https://github.com/ZaidAfane3/bastah-jo/pull/165). **Win low** (its owner says medium), **risk low.** `components/arCount.ts`, `components/moneyText.ts`.
- **Dropped in the first round** as not measurable in any page. Measured again on long pages, there is a little.
- **Before → after:** one amount 20.9 → 0.55 µs, about 40 times, but a small part of any page. Server, a long category page: 99.1 → 86.5 ms; a 24-product store: 39.0 → 36.9 ms, near the noise.
  Opening 2,000 products on an old computer: 1,034 → 24 ms of 8.5 to 12 s (counted and timed in a loop, not in the page; less with #146).
- **Same text:** 2.1 million comparisons, 0 different.

### E36. A store at its own domain is drawn twice, under Bastah's loading screen
- **Status:** pull request [#166](https://github.com/ZaidAfane3/bastah-jo/pull/166). **Win medium, risk low.** `components/pageAddressHere.ts`, `HomeOverlay.tsx`, `Skeleton.tsx`, `Boot.tsx`, `PageFont.tsx`. Pointed out by an independent review.
- **Before:** at a merchant's own domain the browser sees the address `/` and took the store for Bastah's home page. It put that page's loading screen over the store, threw away what the server sent (React error 418) and drew it again, and made the store's text 6% smaller.
- **Before → after** (by turns, medians; 24 / 200 / 2,000 products):

  | | Before | After | At bastah.co |
  | --- | --- | --- | --- |
  | Longest freeze, fast computer | 215 / 255 / 269 ms | 115 / 80 / 97 ms | 101 / 82 / 92 ms |
  | Longest freeze, old phone | 1,200 / 1,120 / 1,540 ms | 390 / 350 / 660 ms | 460 / 400 / 570 ms |
  | Store covered or missing until, slow network | 18.2 s | 7.5 s | 7.5 s |

- **The same:** all work together, the first big picture and the time until a press works.
- **Checked:** 30 designs in both languages, and 12 other pages, at both addresses.
- **After an independent review:** the "not found" page of a domain with no store had the same fault, now fixed too. The browser tab of an info page shows only the store's name there, as at its bastah.co address on `main`: an older fault, left for its own fix.
- **Not tested:** a real domain through Cloudflare, Safari, Firefox, a real phone.

### E37. Stores are drawn again by the browser on fast visits
- **Dropped:** stopping it makes pages show later. On `main` a fast computer drew a store of the default design again on 10 of 10 visits, first or from the cache; an old phone on 1 of 8.
- **Cause:** React keeps a finished part of the page hidden for up to 300 ms, and the language message in `components/Prefs.tsx` arrives meanwhile, so React drops that part and draws it itself.
- **Tried:** the message waits until every part is in place. No page was drawn again, but the default design from the cache showed its big picture after 428 ms instead of 200, and a press worked after 448 ms instead of 167.

### E38. A ready store waits behind a blank loading screen ("no-hold")
- **Status: dropped, no pull request.** Stores show sooner, but on a first visit their buttons work later.
- **Before:** React keeps a part that arrives after a loading screen hidden until 300 ms have passed. Every store came behind a blank loading screen, so one ready a few ms later still waited.
- **Tried:** a store ready within 120 ms is sent whole, with no loading screen around it, inside React's `<Activity>`; a slower database still gets the loading screen. Without `<Activity>` React kept retrying the page while the code came: 14.7 s of work on a slow line, 1.9 s on `main`.
- **Conditions:** `main` at `567fd23d`, production builds on one computer, made-up stores, phone-size Chromium, by turns. HTTP/2 from a local proxy; that the live site speaks it is assumed, not checked. Line: 80 ms, 10 Mbps. "Press" is when buttons work. Medians in ms, `main` → tried; 12, 8 and 6 runs a side.

  | Visit | Store | Seen | Press |
  | --- | --- | --- | --- |
  | First, the line | Small | 709 → 410 | 1,362 → 1,448 |
  | | Theme 5 | 723 → 417 | 1,080 → 1,126 |
  | | Theme 11 | 753 → 466 | 1,236 → 1,413 |
  | First, 6x slower processor | Small | 912 → 497 | 1,838 → 1,773 |
  | | Theme 5 | 1,217 → 622 | 2,215 → 2,198 |
  | | Theme 11 | 1,045 → 448 | 2,012 → 1,918 |
  | First, both | Small | 1,061 → 691 | 2,359 → 2,304 |
  | | Theme 5 | 1,296 → 699 | 2,488 → 2,287 |
  | | Theme 11 | 1,262 → 954 | 2,552 → 2,332 |
  | Files kept, the line | Small | 188 → 143 | 188 → 192 |
  | | Theme 5 | 310 → 155 | 310 → 212 |
  | | Theme 11 | 303 → 154 | 303 → 208 |

- **Why dropped:** on the ordinary line press is 46 to 177 ms later in all three stores (the ranges of the two themed ones don't meet), and the time a store is seen but doesn't answer grows in every row measured.
- **Cause:** the browser asks for the fonts when a text first shows, and they come ahead of the page's scripts. A store seen sooner lets them take the line first.
- **Did not hold:** the first numbers, over HTTP/1.1, said 1,108 → 457 ms. Over HTTP/2 it was 775 → 476.
- **Bad conditions:** a very slow line (400 ms, 50 KB/s): seen about 0.3 to 0.6 s sooner, press the same. A database at 80 ms a query: the store at the same time as on `main`. A line cut at 30% of the page: the top of the store instead of a blank page; cut at 15%: nothing useful either way.
- **Left for later:** with the page's scripts asked for first, press was 1,010 ms against 1,417 in one trial, but seen got slower than with the change alone. It means rewriting Next's own script tags.

### E39. Fewer font files in stores
- **Status: dropped, no pull request.** No file can go without changing how a store looks.
- **Today:** a small Arabic store on a phone loads 15 font files, 487 KB: 8 (222 KB) draw the first screen, 5 (232 KB) only what is lower down, 2 (33 KB) almost nothing. Of 30 themes, 16 load 2 files; the heaviest loads 8, 581 KB.
- **Tried:** each file that seemed to draw no letter was blocked, and boxes and pixels compared. The text moved or was redrawn in 4 of 5 stores: such a file still sets the spaces and the line's height. In the fifth (49 KB) a heading would change font as the cart opens.
- **It would not help the buttons either:** with 6 files of the lower part blocked, press 1,506 ms against 1,511.

## Dropped or left for later

| Tried or looked at | Numbers | Why not now |
| --- | --- | --- |
| Campaign audience counted by Postgres | CPU 805 → 453 ms, huge store with 24,000 customers; 342 counts, 0 different | Only about 2 times, and it runs rarely |
| Background video from disk instead of Postgres | 50 viewers, 1,012 MB: Node CPU 12,900 → 1,440 ms (trial outside the app) | Only matters with many viewers at once; new disk use |
| Reading files from Postgres in binary | 3 to 6 times MORE CPU, and wrong lengths | Failed |
| Fewer rows in the due-carts query | 239 → 96 ms a minute at 180,000 carts; same 6,987 carts | Only 2.5 times, 0.4% of one core. An extra index did not help |
| Cart sweep's lock on its own connection | Holds 1 of 10 connections, about 240 s for 200 emails (worked out) | Matters only when connections run short; not built |
| Own-domains sweep writes only what changed | 1,003 rows rewritten each minute, 23 ms CPU | Nothing with today's handful of domains |
| Home's figures made by the server | 0.3 KB instead of the whole list; about 3 times less time (trial without hand-kept orders) | Waits for E1, which touches the same reads |
| One request instead of five for the minute checks | 22 → about 9 ms CPU (estimate) | About 2.5 times; touches five modules |
| Store's code loaded later (cart, product page, picture table) | About 1.2 times fewer bytes (estimate) | Small gain, and the cart must open after a dropped connection |
| Fewer font files in the starter design | 15 files, 495 KB | A design choice for the owner |
| Diwan's themes page | 30 pictures, 7,518 KB at once | Staff only; easy to do later |
| All store data trimmed from the first page load | 258 → 43 KB compressed (trial) | High risk: search, baskets and menus use the full list |
| Changing a product cleans the whole list twice | 309 → 40 ms, huge store (trial) | Needs E21's kept list first |
| Opening sealed values by column | 44 → 9.6 ms for 240,000 rows | Small next to what E1 to E3 stop reading |
| Looking for a memory leak | Heap 124 to 131 MB after each kind of request | None found |
| Diwan's store list sorted by orders or sales | 4.6 s with 10,003 stores, 1 million orders | 3 to 8 times at most, medium risk, staff only |
| Diwan's payment methods, and its overview of all time | 1.9 s and 8.5 s, same data | Staff only; slow only at that size |
| Minute checks in hidden tabs (campaigns, customer emails, Diwan) | Seen in the request log, no time measured | Small requests |
| **Second round, 31 Dec** | | |
| The way each request comes in, hunted for a 10x | Icon and manifest pass the middleware twice: 6.9 → 2.4 ms and 7.2 → 2.9 ms of CPU. Ready-made pages compressed at each visit: 7.0 → 2.3 ms at best | Small, nothing near 10x |
| Middleware moved to Next's newer `proxy.ts` | 50 visitors: first byte 429 to 456 → 301 to 310 ms, whole page 1,678 to 1,870 → 1,514 to 1,529 ms | Small, and it loses the 1.5 s limit on looking up a link |
| Prepared (named) database questions | Orders board 10.3 to 11.2 → 5.7 to 6.1 ms, store page 43 to 50 → 41 to 44 | Postgres may reuse a bad plan for a store of another size |
| Cart reminders sent several at a time | 15 take 17.4 s and hold a connection | Same doubts about the email service as E6 |
| Order search | 179 to 196 → 64 to 88 ms, huge store (trial) | About 2.5 times |
| Diwan's last page of 4,000 tickets | 103 → 5 ms in Postgres | Staff only, and equal times have no fixed order yet |
| The 700 `:has()` rules in the styles | Opening a store's menu on an old device: 176 → 120 ms with E14, 88 ms with one rule rewritten | Small; after #149 |
| `/pricing` made ready at build time | 750 → 142 ms (one run) | The language comes from the visitor's cookie |
| Dashboard's data sent with the page | 1.1 to 1.25 times | Small |
| Another Node version, Alpine's C library, a compile cache | The same speed; memory cleaning 5 to 8% of the time | Nothing to win |
| **A flaw seen, not a speed-up:** under 200 made-up links at once, 143 of 240 answered 200 instead of 404 | The middleware's 1.5 s limit | Not changed |
