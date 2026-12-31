# Performance experiments (10x Win Hunt)

A record of every performance experiment: what was tried, how it was measured, the numbers before and after, and what was
decided, including the ones that failed or were dropped. Started 30 Dec 2026 on `main` at `47403ce`.

## Running rank of the pull requests

Ranked by size of win (how many people feel it, how often, by how much), then by lower risk. Nothing here is merged by the hunt: every pull request waits for a person.
The live site has no real stores or orders yet, so "Matters" says whether a new, small store feels it now or only once stores grow.

| Rank | Pull request | What gets faster, for whom | Before → after | Win | Risk | Matters |
| --- | --- | --- | --- | --- | --- | --- |
| 1 | [#128](https://github.com/ZaidAfane3/bastah-jo/pull/128) Only the orders that changed | Every merchant with Home or Reports open, each minute | One check, 5,000 orders: 523 → 0.2 KB, server CPU 608 → 8 ms; 60,000 orders: 6,253 → 0.2 KB, 6,230 → 9 ms | High | Medium | Little now, more each month |
| 2 | [#126](https://github.com/ZaidAfane3/bastah-jo/pull/126) Small pictures in small boxes | Shoppers' orders, invoices, menus, return form; the discount's product window | 3,432 → 183 KB of photos (orders page); 43.7 MB → 0.66 MB (product window, 200 products) | High | Low | Now, every store |
| 3 | [#145](https://github.com/ZaidAfane3/bastah-jo/pull/145) Wallet reads only its period | Merchants with many orders, and everyone while such a Wallet opens | A month, 60,000 orders: 1,249 → 90 ms; 5,000 orders: 102 → 14 ms; 100 orders: the same. 10 at once no longer stop a server with 512 MB of heap | High | Medium | Only with growth |
| 4 | [#133](https://github.com/ZaidAfane3/bastah-jo/pull/133) Order emails sent together | Customers of every store, when a merchant moves many orders at once | One store's 200 emails (100 orders, its limit for a day): 239 → 4.4 s; 10 emails: 11.0 → 1.4 s; 2 emails: the same | High | Medium | A little now, more with growth |
| 5 | [#130](https://github.com/ZaidAfane3/bastah-jo/pull/130) Connected Claude reads only what it needs | Merchants who connected Claude, each question | One order: 7,992 → 28 ms (60,000 orders), 1,432 → 10 ms (5,000), 81 → 7 ms (100). Summary only about 2 times | High | Low | Now a little (81 → 7 ms); mostly later |
| 6 | [#147](https://github.com/ZaidAfane3/bastah-jo/pull/147) Long categories open with 48 products | Shoppers in categories, searches and lists with more than 48 products | Open 1,400 products, old device: 6.6 → 0.6 s; 140 products: 1.07 → 0.76 s; 48 or fewer: the same | High | Medium | Once a list passes 48 products |
| 7 | [#146](https://github.com/ZaidAfane3/bastah-jo/pull/146) Products page: typing draws only what changed | Merchants with hundreds of products | A letter shows, old device: 1,369 → 119 ms (2,000 products), 191 → 93 ms (200), 92 → 70 ms (24) | High | Low | A little now, more with growth |
| 8 | [#143](https://github.com/ZaidAfane3/bastah-jo/pull/143) Carts read only their own products | Every store while many shoppers fill carts at a big one | 50 carts at once: slowest order at another store 2,871 → 179 ms; one small-store order 30 → 24 ms | High | Medium | A little now, more with growth |
| 9 | [#148](https://github.com/ZaidAfane3/bastah-jo/pull/148) Store pages kept for 30 seconds | Shoppers of a busy store, and every other store meanwhile | Pages a second with 50 visitors: 16 → 148 (24 products), 0 → 50 (2,000); a quiet mixed day: CPU per visit 70 → 60 ms | High | High | Once a store is busy (an ad, a launch) |
| 10 | [#149](https://github.com/ZaidAfane3/bastah-jo/pull/149) Each theme's styles only where used | Everyone on a first visit, stores and the website | First paint, slow network: small store 7.6 → 5.6 s, website's home 7.5 → 5.4 s | Medium | Medium | Now, every store |
| 11 | [#142](https://github.com/ZaidAfane3/bastah-jo/pull/142) Store page drawn and sent once | Shoppers, on every store page | Page 39 → 26 KB (24 products), 259 → 147 KB (2,000); server CPU per view about 55 → 40 ms, 498 → 288 ms | Medium | Medium | Now, every store |
| 12 | [#135](https://github.com/ZaidAfane3/bastah-jo/pull/135) Merchant pages without every theme's code | Every merchant's first visit, and after an update | Home's code 861 → 563 KB; first figure on an old phone and slow line 29.2 → 22.3 s; fast computer 609 → 560 ms | Medium | Low | Now, every store |
| 13 | [#137](https://github.com/ZaidAfane3/bastah-jo/pull/137) Share cards kept once drawn | Anyone whose app shows a shared store or product link | The same card again, small store: 635 → 15 ms, server CPU 1,320 → 16 ms; first time: the same | Medium | Medium | Now, every store |
| 14 | [#139](https://github.com/ZaidAfane3/bastah-jo/pull/139) A store's saved data opened once | Shoppers of big stores, and of every store on the same server | Reading 2,000 products: 80 to 114 → 4 ms; the whole page about 405 → 255 ms; 24 products: 45 → 42 ms | Medium | Medium | A little now, more with growth |
| 15 | [#140](https://github.com/ZaidAfane3/bastah-jo/pull/140) Clean text not cleaned again | Shoppers of big stores, and of every store on the same server | Server CPU per view: 2,000 products about 490 → 275 ms; 200: 90 → 77 ms; 24: about the same | Medium | Low | A little now, more with growth |
| 16 | [#132](https://github.com/ZaidAfane3/bastah-jo/pull/132) Old data repaired once, not at each deploy | Everyone who arrives while a deploy that changes the tables starts | First request's wait, 1.5 million history rows: about 1 s → 0.2 s; 60,000 rows: about 340 → 87 ms | Medium | Low | Only with growth |
| 17 | [#129](https://github.com/ZaidAfane3/bastah-jo/pull/129) Phone-size photos kept over deploys | Shoppers of every store, after each deploy | 24 photos: 1,806 → 269 ms, server CPU 2,660 → 150 ms | Medium | Low (changes deployment files) | Now, small; more with visitors |
| 18 | [#134](https://github.com/ZaidAfane3/bastah-jo/pull/134) Home's figures worked out once | Merchants typing or pointing on Home | One key in the goal's box, 60,000 orders: about 105 → 5 ms (old device 803 → 41); 5,000: 13 → 5 ms (old device about 90 → 38) | Medium | Low | Only with growth |
| 19 | [#138](https://github.com/ZaidAfane3/bastah-jo/pull/138) No query compiling (JIT) | Staff on Diwan's home, store list and payment methods | Diwan home, 30 days: 1,520 → 113 ms (1,000 stores), 2,837 → 1,277 ms (10,000 stores) | Medium | Low | Only with growth |
| 20 | [#136](https://github.com/ZaidAfane3/bastah-jo/pull/136) Saved data made smaller, switched off | The database's disk, log and backups, on each product change | Log written for one price: 1,991 → 106 KB (2,000 products), 25 → 5 KB (24), with made-up products; with random text the value itself is only 2.2 to 3.5 times smaller. Waiting time: the same | Low to medium once switched on, none before | Medium once switched on, low before | Once switched on, more with growth |
| 21 | [#144](https://github.com/ZaidAfane3/bastah-jo/pull/144) Board and menu counts | Merchants with thousands of orders | Orders board, 60,000 orders: 163 → 74 ms; 100 orders: the same | Low | Low | Only with growth |
| 22 | [#141](https://github.com/ZaidAfane3/bastah-jo/pull/141) Old orders found by an index | Shoppers of stores with thousands of orders and a discount for new customers | One order, 60,000 orders in the store: 113 → 83 ms; 100 orders: the same | Low | Low | Only with growth |
| 23 | [#131](https://github.com/ZaidAfane3/bastah-jo/pull/131) Diwan's store log through its index | Staff opening a store in Diwan | An ordinary store's page with 300,000 log lines: 90 → 21 ms. With 500 lines: 16 → 15 ms | Low | Low | Only with growth |

All the fixes of this round are in pull requests; none is still being built. A short section of rules for `CLAUDE.md`, drawn from the report below, is in [#150](https://github.com/ZaidAfane3/bastah-jo/pull/150) (no speed of its own, low risk).

## Recommended merge order

All 25 pull requests were merged together in this order on a throwaway local copy, which was never pushed. They merge without a clash, build, and pass the tests ("All of them together", below).
Other orders were not tried.

**Each merge is a release.** A push to `main` builds and deploys the live site by itself (`.github/workflows/docker-publish.yml`), except for #150 and #127, which only change text files.
So merge one, wait for its deploy to pass and open the site, then merge the next. If a deploy fails, the script puts the version before it back.
To undo one later, use **Revert** on its pull request: that is a new release too. The last column says what more it takes.

| Order | Pull request | Goes with, or needs | Check first, or after | To undo, besides Revert |
| --- | --- | --- | --- | --- |
| 1 | [#126](https://github.com/ZaidAfane3/bastah-jo/pull/126) Small pictures | Nothing | After: photos in a shopper's orders and in an invoice look sharp | Nothing |
| 2 | [#138](https://github.com/ZaidAfane3/bastah-jo/pull/138) No JIT | Nothing | Nothing | Or without a new build: `PGOPTIONS="-c jit=on"` for the app in `docker-compose.yml` |
| 3 | [#135](https://github.com/ZaidAfane3/bastah-jo/pull/135) Theme code | Nothing | After: the theme store and a theme's preview open | Nothing |
| 4 | [#132](https://github.com/ZaidAfane3/bastah-jo/pull/132) Start-up repairs | Before #141, #144 and #133, which change the tables too: their deploys then start faster | First: a fresh database backup, as it changes the setup of the tables | Nothing: the older version clears the marks itself |
| 5 | [#131](https://github.com/ZaidAfane3/bastah-jo/pull/131) Store log | Nothing | Nothing | Nothing |
| 6 | [#141](https://github.com/ZaidAfane3/bastah-jo/pull/141) Old orders' index | After #132. Orders wait for a moment while the index is made; with no real orders yet, now is the cheapest time | Nothing | `DROP INDEX store_orders_no_customer;` |
| 7 | [#144](https://github.com/ZaidAfane3/bastah-jo/pull/144) Menu counts | As #141 | Nothing | `DROP INDEX store_orders_account_created;` |
| 8 | [#133](https://github.com/ZaidAfane3/bastah-jo/pull/133) Order emails | After #132 (new columns). Resend was only imitated in the tests | After: move two test orders at once, and see that both emails arrive once | First see that no email is "waiting" in Diwan > Emails: up to 50 of a request without an answer would stay there. The columns can stay |
| 9 | [#130](https://github.com/ZaidAfane3/bastah-jo/pull/130) Connected Claude | Nothing | Nothing | Nothing |
| 10 | [#128](https://github.com/ZaidAfane3/bastah-jo/pull/128) Changed orders only | Nothing | After: an order placed in the store shows on an open Home within a minute | Nothing |
| 11 | [#145](https://github.com/ZaidAfane3/bastah-jo/pull/145) Wallet | Nothing | After: a month's figures are those from before | Nothing |
| 12 | [#143](https://github.com/ZaidAfane3/bastah-jo/pull/143) Cart lines | Nothing | After: place a test order | Nothing |
| 13 | [#134](https://github.com/ZaidAfane3/bastah-jo/pull/134) Home's figures | Nothing | Nothing | Nothing |
| 14 | [#146](https://github.com/ZaidAfane3/bastah-jo/pull/146) Products page | Nothing | Nothing | Nothing |
| 15 | [#147](https://github.com/ZaidAfane3/bastah-jo/pull/147) Long categories | Nothing | **First, a decision:** a list a merchant set to "All" now opens with 48 products and a "Show more" button | Nothing |
| 16 | [#137](https://github.com/ZaidAfane3/bastah-jo/pull/137) Share cards | Nothing | After: share a link of a store with an emoji in its name, and see its card | Nothing |
| 17 | [#140](https://github.com/ZaidAfane3/bastah-jo/pull/140) Clean text | Nothing | Nothing | Nothing |
| 18 | [#139](https://github.com/ZaidAfane3/bastah-jo/pull/139) Saved data opened once | Nothing | First: the server's free memory and the app's memory limit (up to 64 MB more is kept) | Nothing |
| 19 | [#142](https://github.com/ZaidAfane3/bastah-jo/pull/142) Page sent once | Nothing | After: open a store on a phone | Nothing |
| 20 | [#149](https://github.com/ZaidAfane3/bastah-jo/pull/149) Theme styles | Nothing | After: open two stores with different themes, in Safari too (not tested) | Nothing |
| 21 | [#129](https://github.com/ZaidAfane3/bastah-jo/pull/129) Photos kept | The code owner's approval (`Dockerfile`, `docker-compose.yml`) | First: free disk on the server. It keeps up to 5 GB, and nothing when less than 1 GB is free | The volume may be removed: `docker volume rm dukan-jo_media-sizes`. **Not** `dukan-jo_dukkan-db`: that is the database |
| 22 | [#136](https://github.com/ZaidAfane3/bastah-jo/pull/136) Smaller saved data, off | Leave the setting off. Turn it on only after at least one more deploy: the version kept for going back must know it | Before turning it on: `docs/database.md`, "Smaller saved values" | Off: nothing. Once it was on: put the small values back first, with the script that page names |
| 23 | [#148](https://github.com/ZaidAfane3/bastah-jo/pull/148) Store pages kept | Last of the code: after #142 and #149, so its gain shows on top of theirs. The code owner's approval (`docker-compose.yml`) | First: memory, as for #139 (up to 32 MB more). After: change a price, and see it in the store at once. At each update of React or Next: `npm test`, as it reads how React writes a page | Or without a new build: `STORE_PAGES_KEPT=off` in the server's `.env`, then make the container again |
| 24 | [#150](https://github.com/ZaidAfane3/bastah-jo/pull/150) `CLAUDE.md` rules | After the fixes its rules name | Nothing | Nothing |
| 25 | [#127](https://github.com/ZaidAfane3/bastah-jo/pull/127) This file | Last | Nothing | Nothing |

**Where they meet.** #128 and #130 (`server/storeOrders.ts`), #136 and #139 (`server/crypto.ts`), #142 and #148 (`app/[slug]/page.tsx`), #138 and #148 (`server/db.ts`), #129 and #148 (`docker-compose.yml`), and several in the
README changed the same places. Their changes were moved apart, so nobody has to settle a clash by hand. None of them needs another to work.

**Before the first merge,** find out how much memory the server gives the app. It isn't known here, and a big store's Wallet could stop a server with 512 MB until #145.

### All of them together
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

**In short:** the app is quick for a small store. It slows down because it reads, sends or works out everything where a little would do, and does it again when nothing changed.

### 1. Reading everything to answer a small question
The most common cause, and the one that grows with every order.

| Where | Measured | Fixed by |
| --- | --- | --- |
| `components/useStoreOrders.ts`: Home and Reports download every order again each minute | 5,000 orders: 523 KB and 608 ms of CPU a check, now 0.2 KB and 8 ms | [#128](https://github.com/ZaidAfane3/bastah-jo/pull/128) |
| `server/wallet.ts`: one day's Wallet reads all orders and their history | 1,234 → 46 ms, huge store. 10 at once ended a server with 512 MB of heap | [#145](https://github.com/ZaidAfane3/bastah-jo/pull/145) |
| `server/connect/tools.ts`: one order asked for by Claude reads the whole store | 1,432 → 10 ms, 5,000 orders | [#130](https://github.com/ZaidAfane3/bastah-jo/pull/130) |
| `server/storeOrders.ts` catalogOf: a cart of one product cleans all products | 50 carts at once: another store's order waits 2,871 → 179 ms | [#143](https://github.com/ZaidAfane3/bastah-jo/pull/143) |
| `app/api/orders/route.ts`: the board counts the same orders three times | 163 → 74 ms, 60,000 orders | [#144](https://github.com/ZaidAfane3/bastah-jo/pull/144) |

**Do instead:** let the database pick the rows. Before writing a read, ask what it costs a store with 60,000 orders. A check that repeats should ask only "what changed since last time?".

### 2. Doing finished work again
| Where | Measured | Fixed by |
| --- | --- | --- |
| `app/[slug]/page.tsx`: each store page is drawn twice, as a loading screen and as the store, with all products sent both times | 39 → 26 KB, about 55 → 40 ms of CPU, small store. The loading screen covered questions of about 4 ms | [#142](https://github.com/ZaidAfane3/bastah-jo/pull/142) |
| `server/publicStore.ts`: saved products are decrypted and cleaned on every visit | about 95 → 4 ms, huge store | [#139](https://github.com/ZaidAfane3/bastah-jo/pull/139) |
| `components/safe.ts`: clean text goes through every cleaning step again | about 490 → 275 ms of CPU a view, huge store | [#140](https://github.com/ZaidAfane3/bastah-jo/pull/140) |
| The finished page is thrown away after each visitor | 16 → 148 small-store pages a second, 50 visitors | [#148](https://github.com/ZaidAfane3/bastah-jo/pull/148) |
| `app/[slug]/og.png/route.tsx`: the share card is drawn on each request | 635 → 15 ms | [#137](https://github.com/ZaidAfane3/bastah-jo/pull/137) |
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
| `components/storefront/sections.tsx`: a category draws all its products | 1,400 products: 6.6 → 0.6 s, old device | [#147](https://github.com/ZaidAfane3/bastah-jo/pull/147) |
| `components/Dashboard.tsx`: a letter in the goal's box reads every order six times | about 105 → 5 ms, 60,000 orders | [#134](https://github.com/ZaidAfane3/bastah-jo/pull/134) |

**Do instead:** a long list is a component of its own that typing doesn't touch, and starts with the rows on screen. Try each page with 2,000 rows and a slowed processor.

### 5. One email per request, for the whole platform
`server/orderMail.ts` sent one email every 1.2 s for all of Bastah. One store's 200 emails (100 orders, the most it may send in a day) took 239 s, and every other store waited behind them. Now 4.4 s: [#133](https://github.com/ZaidAfane3/bastah-jo/pull/133).
The file says why: the email service takes only a few requests a second. But one request may carry many emails.

**Do instead:** when a service limits requests, look first for its way to send many at once. A shared line must not let one store hold up the rest.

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

### What was already done well
- **Small stores are quick.** With 100 orders, the Orders board answers in 9.6 ms and the Wallet in 5 ms.
- **No memory leak was found.** Memory came back to 124 to 131 MB after each kind of request.
- **Each rule lives in one place.** The money rules could be kept as they were while the reading around them changed: 1,827 Wallet periods compared, 0 different.
- **Over 7,200 automatic tests,** which caught a mistake in one of the fixes ([#147](https://github.com/ZaidAfane3/bastah-jo/pull/147)). GitHub doesn't run them, though: its check only builds the app and checks its types.
- **Emails are claimed before they are sent,** so a server stopped halfway loses none. The faster way was built on that, and in the tests none went twice.
- **The comments say what must stay true,** which made it possible to change these files safely.

## How things are measured

- A production build (`next build`, `next start`) on a 4-core Linux machine with Node 22 and PostgreSQL 16, on made-up data only.
  The live server runs Node 26 behind Cloudflare: neither is measured here.
- **Huge store**: 2,000 products, 60,000 orders over 2 years, about 290,000 history rows, 40,000 visits, 5,000 carts. **Medium**: 200 products,
  5,000 orders. **Small**: 24 products, 100 orders. Beside them 1,000 stores with 12 products and 50 orders each.
- **Old device**: Chromium with its processor slowed 6 times. **Slow network**: 400 ms round trip, 400 kbps.
- Many experiments shared the machine. "Alone" marks times taken with nothing else running. For the rest, trust bytes,
  rows, queries and processor time (CPU) more than waiting time.
- The made-up products repeat 24 real ones, so compressed sizes of the huge store's pages look smaller than they would be, unless said.

## Experiments

### E1. Home and Reports download every order again each minute
- **Status:** pull request [#128](https://github.com/ZaidAfane3/bastah-jo/pull/128). **Win high, risk medium** (it feeds money figures).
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

### E2. The Wallet reads every order for any period
- **Status:** pull request [#145](https://github.com/ZaidAfane3/bastah-jo/pull/145). **Win high, risk medium** (it is a money page). `server/wallet.ts`.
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
- **Status:** pull request [#147](https://github.com/ZaidAfane3/bastah-jo/pull/147). **Win high, risk medium** (it changes what shoppers see). `components/storefront/ShowMore.tsx`, `ShopFilters.tsx`, `sections.tsx`.
- **Built:** the first 48 products, then "Show more" for 48 at a time. Filters, sorting and counts still cover every product. Search engines get a link to the whole list (`?show=all`).
- **Before → after (by turns, medians of 3, old device 6x slower unless noted):**

  | | Before | After |
  | --- | --- | --- |
  | Open a category of 1,400 products | 6,628 ms | 582 ms |
  | The same, fast device | 813 ms | 98 ms |
  | Search with 200 results | 1,233 ms | 438 ms |
  | Category of 140 | 1,068 ms | 757 ms |
  | Category of 15 | 500 ms | 440 ms (noise) |
  | Shared link to the 1,400, slow network, first paint | 16.4 s | 10.7 s |

- **For the owner to agree:** a home list set to "All", or never given a number, now shows 48 products and a button.
- **What gets worse:** on the slow shared link the layout moves a little more while loading (0.06 → 0.10); the cause was not found.
- **Failed on the way:** a list saved with no number of columns came out empty, and the loading screen could cut the whole list back to 48. Both fixed.
- **Found, not fixed (it is on `main` too):** on a second visit to the 1,400-product category the cards vanish for 1 to 3 s before the store appears.
- **Not tested:** real phones, Safari, Firefox, a screen reader, the designer in a browser.

### E6. Order emails go one by one for the whole platform
- **Status:** pull request [#133](https://github.com/ZaidAfane3/bastah-jo/pull/133). **Win high, risk medium** (each email must go only once). `server/orderMail.ts`.
- **Before:** one email a request, one request every 1.2 s for all of Bastah, so every store waited behind one store's bulk change.
- **Built:** up to 50 waiting emails in one request. A single one goes as before.
- **Before → after** (alone, real pace, a stand-in for the email service that answers in 150 ms; no email left the machine):

  | Waiting | Before | After |
  | --- | --- | --- |
  | 100 step emails and 100 invoices, one huge store | 239 s, 200 requests | 4.4 s, 4 requests (medians of 5) |
  | 400 emails, which takes several stores at once | 34 sent in 40 s, so about 7.8 min for all | 9.0 s, 8 requests (median of 5) |
  | 5 and 5, small store | 11.0 s | 1.4 s |
  | 1 and 1, small store | 1.4 s | 1.4 s |

- **Bad conditions:** every kind of refusal, no answer, an answer lost after the emails went, a server killed before and after sending, two servers at once, the older version beside it. Nine safeguards taken out one at a time: a test failed each time.
- **Corrected after a review:** this file said one store could send 400 at once. Its step emails and invoices share a limit of 200 a day.
- **Fixed after a review:** when no answer came, one email's address then changed, and another address was refused, the changed email was listed as failed though it may never have gone.
  Now the changed ones are held back while the others are asked (11 new tests). It makes the code longer for a rare case. What stays unsure: Resend's documents don't say whether it looks
  at the request's key or at the addresses first (both are tested), nor plainly that it forgets the key of a request it refused.
- **If it is undone while a request has no clear answer,** its emails (up to 50) wait for a person or for this version to come back.
- **Not tested:** the real email service.

### E7. Share card drawn again on every request
- **Status:** pull request [#137](https://github.com/ZaidAfane3/bastah-jo/pull/137). **Win medium, risk medium** (low until it had to stand in front of the server's `fetch`, below). `app/[slug]/og.png/route.tsx`, `server/shareCards.ts`, `server/outsideLetters.ts`.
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

### E8. Phone-size photo copies are lost at every deploy
- **Status:** pull request [#129](https://github.com/ZaidAfane3/bastah-jo/pull/129). **Win medium, risk low.** `server/mediaSizes.ts`, `Dockerfile`, `docker-compose.yml`.
- **Before:** the copies were in the container's own folder, so each deploy lost all of them.
- **Built:** a Docker volume keeps them, up to 5 GB, never the disk's last 1 GB.
- **Before → after (alone, by turns, medians of 3), 24 photos right after a start:** 1,806 → 269 ms, CPU 2,660 → 150 ms, memory after 476 → 225 MB. With half of them kept: 1,158 → 249 ms.
- **Not a 10x wait:** 6.7 times. The hunt's 100 to 140 ms did not hold right after a start. Nothing gained the first time a photo is ever asked for, nor on a 400 kbps line. Cloudflare already hides part of the wait.
- **Bad conditions:** new volume, replaced container, old and new versions mixed, server killed three times while drawing, full disk, folder that can't be written to: pictures always sent, never half a copy.
- **Not tested:** the whole image build, the real server's disk, a real power cut.

### E9. Start-up repeats finished data repairs
- **Status:** pull request [#132](https://github.com/ZaidAfane3/bastah-jo/pull/132). **Win medium, risk low.** `server/db.ts` setUp, `server/schema.ts`.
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
- **Status:** pull request [#144](https://github.com/ZaidAfane3/bastah-jo/pull/144). **Win low, risk low.** `server/merchantBadges.ts`, `server/storeOrders.ts`, one index in `server/schema.ts`.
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
- **Status:** pull request [#149](https://github.com/ZaidAfane3/bastah-jo/pull/149). **Win medium, risk medium** (the styles of every store). `scripts/theme-styles.mjs`, `components/storefront/themeStyles.tsx`.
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
- **Fixed after a review:** at middling speeds React threw the server's store away and drew it again (4 to 7 of 7 loads; `main` 0 of 7). Now it never does: 0 of all loads at 1x, 1.6x and 4x,
  also at full speed, where `main` does it in every load of a small store. For this every page's language is told once the parts that came are in place (`components/pagePlaced.ts`).
  A theme's file that failed twice inside the app is asked for again, at once when the connection is back. A rule written inside a rule now stops the build instead of going missing.
- **Failed on the way:** the first build flashed an unstyled store when the file came late (fixed, with a test). Comparing two servers side by side was too noisy; the comparison was made on one page.
- **Not tested:** Safari, Firefox, real phones, Diwan's previews, a store on its own domain, and how much longer the build takes.

### E15. The store page is drawn, and its list sent, twice
- **Status:** pull request [#142](https://github.com/ZaidAfane3/bastah-jo/pull/142). **Win medium, risk medium** (every store page is sent in a new order). `app/[slug]/page.tsx`, `components/storefront/loadingProducts.ts`.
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
- **Status:** pull request [#139](https://github.com/ZaidAfane3/bastah-jo/pull/139). **Win medium, risk medium** (every store visit goes through it). `server/keptStores.ts`, `server/publicStore.ts`.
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

### E18. Finished store pages are thrown away after each visitor
- **Status:** pull request [#148](https://github.com/ZaidAfane3/bastah-jo/pull/148). **Win high for busy stores, risk high** (a new layer in front of every store page). `server/keptStorePages.ts`, `server/settledHtml.ts`, `components/storeVariant.ts`, `middleware.ts`.
- **Built:** a page asked for twice within 30 s is kept for at most 30 s, 32 MB in all. Every visit still asks the database whether anything on it changed. Signed-in visitors and search engines get their own page as before. `STORE_PAGES_KEPT=off` and a restart turn it off.
- **Before → after (by turns, medians of 3, against `main` without E15 to E17):**

  | | Small store | Huge store |
  | --- | --- | --- |
  | Server CPU per visit | 48.5 → 12.8 ms | 418 → 22.8 ms |
  | Pages a second, 50 visitors at once | 16 → 148 | 0 → 50 |
  | Store seen, slow network | 7.1 → 6.5 s | 8.7 → 7.5 s |

- Other stores while 4 visitors keep opening the huge one: 1,970 → 101 ms.
- **A quiet, mixed day gains little:** at 5 visits a second over 1,003 stores, 25% got a kept page and the CPU per visit went from 70 to 60 ms. The first visit to a page costs about 7 ms more than today.
- **Never old:** 1,600 visits during 60 price changes, none older than the price saved before the visit. 12 kinds of change each showed on the next visit. 200 pages compared with fresh ones: the same but for the clock and some random names.
- **Fixed after a review:** a page that can't be kept was drawn twice at each visit. Now that is remembered for 30 s or until the store changes: 140.5 → 91.8 ms of CPU a visit.
- **What could go wrong:** a new table read for the store page must be added to its list of checks, or the page can be 30 s old (a test fails if it is forgotten).
- **Failed on the way:** keeping pages already compressed (Next compresses them again), and asking Next for the whole page at once by a search engine's name (it still sends it in steps).
- **Not tested:** the live server, Cloudflare, several servers at once, Safari, Firefox.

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
- **Status:** pull request [#131](https://github.com/ZaidAfane3/bastah-jo/pull/131). **Win low, risk low.** `server/activityDetail.ts` aboutShopSql.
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

### E21. Saving a cart or an order cleans the store's whole product list
- **Status:** pull request [#143](https://github.com/ZaidAfane3/bastah-jo/pull/143). **Win high, risk medium** (it is the code that prices orders). `server/storeOrders.ts`, `server/storeCarts.ts`.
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

### E22. An order looks through all the store's orders
- **Status:** pull request [#141](https://github.com/ZaidAfane3/bastah-jo/pull/141). **Win low, risk low.** One small index in `server/schema.ts`; the query and its answers are the same.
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
- **Status:** pull request [#136](https://github.com/ZaidAfane3/bastah-jo/pull/136), which ships switched off. **Once on: win low to medium, risk medium.** `server/crypto.ts`, `server/store/values.ts`.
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
| A faster money formatter | 24.4 → 0.58 µs a call | No measurable change in any page |
| Opening sealed values by column | 44 → 9.6 ms for 240,000 rows | Small next to what E1 to E3 stop reading |
| Looking for a memory leak | Heap 124 to 131 MB after each kind of request | None found |
| Diwan's store list sorted by orders or sales | 4.6 s with 10,003 stores, 1 million orders | 3 to 8 times at most, medium risk, staff only |
| Diwan's payment methods, and its overview of all time | 1.9 s and 8.5 s, same data | Staff only; slow only at that size |
| Minute checks in hidden tabs (campaigns, customer emails, Diwan) | Seen in the request log, no time measured | Small requests |
