<p align="center"><img src="app/icon.svg" width="88" alt="Bastah logo"></p>

<h1 align="center">Bastah</h1>


Bastah («بسطة») is an e-commerce platform for merchants in Jordan: a merchant signs up, sets up a store, designs it and
sells, and Bastah's staff run the platform from Diwan. Built with Next.js, TypeScript, Tailwind CSS, Framer Motion and
PostgreSQL.

## What is in it

- **Website:** the landing page, solutions, industries, pricing, blog, FAQ, about, contact, a page to check a store name (`/your-store`), privacy, terms and usage policy, in Arabic (right to left,
  the default) and English (`/en/...`). The form on the Contact page emails the visitor's message to the support address set in
  Diwan > Platform settings, with the visitor's own address as its Reply-To; nothing is kept in the database. When the email can't go, the visitor is told so
  and keeps his words (`components/site/contact.tsx`, `/api/site-contact`, `server/siteContact.ts`).
- **How the home page opens:** Bastah's logo on a white screen that goes up like a curtain, once in a visit (`components/Opening.tsx`). Not with "reduce motion".
- **Bastah on WhatsApp:** a green button that shakes, on every page of the website (`components/WhatsAppButton.tsx`). The number is the one in Diwan's Platform settings > Support contact
  (0795995324 to start with, messages only), which the contact page, the footer, the legal pages, the suspended-store page and the dashboard's Support page show too. `public/llms.txt`, `/SKILL.md` and the FAQ have it written by hand.
- **Return requests** («طلبات الإرجاع», `/orders/returns`, every plan): a customer asks to return products of a delivered
  order from the store's own return page (`/<store>?account=returns`, open while the store is paused too): signed in, by the private link in the order's
  "delivered" email (`/return#r=...`, which finds the store by itself, so it survives a changed store link; an email in English opens it in English), or with a code sent to the email saved on the order. He must choose a product, say why and write the details; photos are optional. The total beside the button is what the chosen pieces were sold for, after any discount. In a store in both languages, this page, the sign-in and the account have a small language button (they show no store header). An order has one return (one closed because the order left Delivered doesn't count); the customer's orders page shows its state and the money given back. The emails about it wait in the same saved line as an order's (`server/orderMail.ts`), so one refused for a moment is sent again. The merchant accepts or refuses, marks the
  product received (back in stock, unless he switches a damaged one off) and records the money he returned by CliQ or cash; Bastah never
  holds it. Part refunds go in `order_refunds`: reports subtract only what came back, and the wallet keeps the sale whole and
  says on its row how much was given back; the order becomes Refunded once everything did. An order whose products came back can't be moved until
  the money is recorded, nor out of Refunded once everything did (one the merchant added himself too). Rules in `components/returnRules.ts`, server in `server/returns.ts`;
  a store starts with customers able to ask for 7 days after delivery, until its merchant chooses (`RETURNS_START`).
- **A customer's account and order emails:** the button of an order's emails opens that order in his account
  (`?account=orders#o=<number>`, after his sign-in). The merchant switches the steps' emails on or off; the one for a
  cancelled order always goes (`server/orderNotices.ts`). A customer can't delete his account himself
  (`server/shoppers.ts` `deleteShopper` is there for a request to Bastah).
- **Checkout:** signed in, his account's name, mobile and email are filled in where he wrote none (`Cart.tsx`); the kept
  basket gets them only once he goes on past them. Every order needs the customer's email (his account and the order's updates go by it)
  and a Jordan mobile, delivered or not. The rule: `checkCheckout` in `components/safeOrder.ts`, run by the page and the server.
- **Sign-up and setup:** account (email or phone, optional 2-step code), store setup and onboarding.
- **Merchant dashboard:** orders (board, archive, invoices, return requests, a bell reminder for orders out for delivery too long), products, wallet (what customers paid by way to pay, and the Bastah Card),
  marketing (abandoned carts, discounts, campaigns, campaign results, repurchase reminders, customer notifications), info pages, reports
  (the overview, «أقسام التقارير» / report sections: summary, sales and orders at `/reports?view=sections`, and report
  files: eight types as CSV or PDF, each with the columns the merchant picks, from one column list in
  `components/reportColumns.ts`, including the order lines: a new report starts on
  the type's «نظرة سريعة» / Quick look columns, adjusted with switches in folding sections, each column with a «؟» that
  says what it counts (`components/ReportColumnPicker.tsx`, rules in `components/reportPicker.ts`); never a customer's
  phone, address or email), settings, support tickets. What the reports need is kept when it happens (`server/reportData.ts`, rules in
  `components/reportFacts.ts`): every order status and payment change (`order_status_history`), refunds
  (`order_refunds`), every stock change (`stock_history`), each order line's cost price, VAT rate and SKU from when it
  was sold, and the delivery fee a free delivery discount waived. Every report figure (the home page, Reports and the files) comes from one shared function per figure, in whole
  fils and Jordan days: a sale counts on the day it became one (read from that history, `components/orderHistory.ts`)
  and stays there; a later refund (or cancel or move back) is its own entry on its own day, so a period that ended never
  changes; counts and amounts of a past period (still to collect, on the way, orders by status, test orders, every
  Order lines cell) are as they stood at its end, and a file's day rows read their orders at the end of the file's
  period, so they add up to its Total. Profit = net sales after refunds − sales with unknown cost − total costs (cost
  of goods less goods returned, free delivery he paid for, and the sales
  tax due for a store with a tax number), where total costs and profit count only the orders whose every cost is known
  (`components/sectionNumbers.ts` profitIn, summaryFigures). Reports read every store order page by page
  (`GET /api/orders?all=1&before=…`, 10,000 a page, each page with only its own orders' status history), up to 300,000
  orders (`components/orderCut.ts`), then keep them in the tab's memory (`components/storeOrdersMemory.ts`) and ask every
  minute only for what changed since (`&since=<tag>`: every row written since, by Postgres' own transaction numbers,
  `server/changedOrders.ts`). Each answer also says what the versions of all the store's orders add up to, which the
  browser compares with the orders it holds; everything is read again when they differ, and every hour. Past the 300,000, the home page, Reports and every file built from the orders say, for
  every period, that orders placed before the oldest one read, and their later sales and refunds, are not
  counted. **Closed months:** a month that has
  ended (Jordan time) is worked out once and saved, sealed (`closed_months`: every Summary figure;
  `closed_month_files`: every report file's rows with every column, a row for each file), then read as
  saved, never worked out again (`components/closedMonths.ts` closeMonth, `server/closedMonths.ts`, `GET /api/closed-months`). There is no timer: a
  month is closed the first time Reports or a file needs it after it ended (saved with `ON CONFLICT DO
  NOTHING`, so two requests at once keep one row; the months before it are closed first, one at a time, in
  small steps that let other requests in between: `components/steps.ts`, `server/pause.ts`), and only once it has settled, 30 minutes after it ended (`SETTLE_MS`), from one consistent
  snapshot of the database. Each closed month also saves its watermark (`closed_months.marks`, `server/closedMarks.ts`:
  the highest id it saw of status history and refunds): anything it did not
  see (a refund, a cancel, one of his own orders saved late, or a change
  stamped just before midnight but saved after the closing) counts once, in a later month (`markedAt`). A month that
  ended but is not closed is worked out from its own days, stock at its end and the closed-carts line; a
  month before the store opened says so («قبل افتتاح متجرك»). The tour keeps its status changes in its own copy
  (`components/tourMoves.ts`) so its months follow the same rule. Report files and the Reports page cover this
  month (live, with the day it ends: «الشهر الحالي · ينتهي في 31 ديسمبر 2026»; in the half hour after its end, before it closes,
  «انتهى ديسمبر · يُقفل قريبًا») or any month, quarter or year: its closed months as saved («شهر مُقفل ·
  الأرقام محفوظة كما أُقفلت في …») added up, with the open month live when it is inside. A closed month's abandoned
  carts file says carts are kept 30 days only. What is read at a period's end (still on the way, still to collect,
  orders by their status at the end, an order line's state, lost orders, the stock: `end` in
  `components/reportColumns.ts`) is never the months added up: a quarter or a year shows its own end, worked out once
  when its last month closes (the open one's now). A month is never closed from data that was not read whole (more
  orders than can be read, or its visits not read): it is worked out now, with the note, and closed on a later
  request. The home page keeps its live recent days. Products have an optional SKU (and one per size and colour); a store registered for sales tax picks each
  product's VAT rate (`SALES_TAX` in `components/diwan/platformSettings.ts`; prices include the tax). Each order keeps its lines' rates and the
  store's tax number as they were when it was placed, and its invoice (the A4 sheet and the emailed link) prints those,
  whatever the tax settings say later. An order he added himself that was ever a sale can't be deleted, only cancelled. A customer's email always reaches the merchant's lists hidden (`sar***@gmail.com`,
  `components/safeEmail.ts`); a press on it shows the whole address (`components/HiddenEmail.tsx`, `/api/customer-email`: his own
  customers only, 60 an hour). The emails to customers go from the server. The merchant writes to one customer through
  Bastah too: «راسل العميل» / "Message customer" on an order, and a reply to a contact-form message from the bell
  (`server/customerMail.ts`), sent under the store's name with replies going to Bastah, so the customer never sees the merchant's address.
- **Campaign results** («نتائج الحملات», `/marketing/results`, every plan): the merchant names a campaign, copies its link for
  each place he advertises in (`utm_source` the place, `utm_campaign` the campaign's code), and sees the visits, orders and
  sales it brought over 7 or 30 days, this month or 12 months (as far back as his plan's reports go). A campaign email
  carries its code on its links (`components/emailLabels.ts`) and shows there by itself. An order counts for the last
  campaign link its browser opened in that store in the 7 days before: the store keeps the campaign's code there
  (`components/storefront/campaignNote.ts`) and sends it with the order (`server/storeVisits.ts` noteOrderCampaign), with
  nothing on the order that says who the visitor was. An order after 7 days, or from another phone or browser, is not
  counted, which the page says. Sales follow the reports' own rules. Rules in `components/campaignLinks.ts`, server in
  `server/campaignResults.ts`.
- **Store designer** (`/design`) and the **theme store** (`/themes`, `/themes/mine`).
- **Public stores** at `/<store-address>`, with cart, checkout, order lookup and reviews.
- **Plans:** Start, Launch and Growth («البداية»، «الانطلاقة»، «النمو»). Their ids in the code and the database are older:
  `basic`, `growth` and `pro`. `components/plans.ts` has their names, prices, limits and the first plan with each feature, the
  defaults of Diwan's `plans` setting. The pricing page's cards and its table, «قارن بين الباقات» / "Compare the plans"
  (`components/site/planCompare.ts`), show Diwan's numbers and features (`server/websitePlans.ts`) and are drawn again as
  soon as staff change them. A store's plan and paid-until date are on its `shops` row and changed only from
  Diwan; nothing is charged online. The server checks the plan where something is added, sent or read
  (`server/plans.ts`): products, picture space, campaign emails per Jordan month, automatic cart reminders, own domain,
  Instagram import, back-in-stock emails, the next-order code, the background video, how far back reports go, costs and
  profit, busiest times, report files, Bastah in Claude and ChatGPT, Google Analytics and Meta Pixel. A lower plan never hides or deletes what the merchant made and never stops
  his customers ordering; it only stops him adding more.
  **A plan's end** (`server/planEnd.ts`, `server/planRenewals.ts`, until there is a payment gateway): the paid-until date is
  the last paid day. From 3 days before it (a Diwan setting) the merchant is told every day (bell and email, from 9 in the
  morning), and a pop-up tells him each time he signs in and once a day while he stays signed in
  (`components/PlanEndPopup.tsx`: the first time after the end a calendar with its last day and the amount due, then the closed sign). When that day ends in Jordan the store closes to customers at once, as if its merchant had
  closed it; it is worked out whenever the store is read, so no job has to run and his own open or closed choice is not
  touched. A CliQ transfer he sent by that day keeps the store open until staff answer it, and a renewal confirmed after that
  day goes on from it, not from the day it was confirmed (`payOutcome`, `sentInTime`); such transfers are first in Diwan > Payments. His dashboard stays open to him,
  and a recorded payment opens the store again by itself. A plan with no paid-until date never ends.
  **The free start** (`server/freeStart.ts`): a store with no plan has Start's features and its first 5 customer orders free, then 3 days to
  choose a plan while it keeps selling, then its new customer orders pause (the store stays visible and says only
  "Orders are paused for now") until staff give it a plan. Both numbers are Diwan settings. The website, `/llms.txt`
  (`public/llms.txt`, sent by `app/api/llms`) and `/SKILL.md` show Diwan's number of free orders (`server/websitePlans.ts`). The prices, products and campaign emails on the Pricing page are Diwan's
  too (`planCards`, `components/site/pricingContent.ts`), and `/llms.txt`, the search data and "plans start at" in the FAQ follow them. A cash order counts when
  it is placed; a card or CliQ one once its payment is marked received or it is delivered, whichever comes first, and only
  once (`server/orderSql.ts` `FREE_START_ORDER`). Orders the merchant adds himself are not counted and not stopped. The merchant sees his plan, what he used, a link to the plans page
  and the button to renew or upgrade in Settings > Your plan (`components/PlanCard.tsx`); a feature outside his plan shows a locked card
  (`components/PlanLock.tsx`).
  **Paying for a plan** (`/settings/plan`, `components/PayPlan.tsx`, rules in `components/planPay.ts`): the plans page,
  "Renew", "Upgrade" and the plan emails all lead there. The merchant picks a plan, sends one month's price to Bastah's
  CliQ name, uploads the transfer's receipt and only then types its number and sends the request (cards and Apple Pay are shown there as "coming soon"); the request (`plan_requests`) waits until staff confirm it in Diwan (the page tells him within 5 to 60 minutes: `cliqTimeNote`), which
  records the payment and starts, renews or changes the plan. While it waits he can send another request, with the right
  number say: it keeps the receipt, replaces the first and counts from when the first was sent, so a store it keeps open stays open. Another
  plan never cuts a paid one short: it waits and starts the day after the last paid day (`server/nextPlan.ts`). The CliQ name is a Diwan setting: until it is filled in,
  the page takes no payment and says it opens there soon. Bastah's money is recorded once:
  confirming a request for a plan, a theme or photo credits and correcting a payment go through `server/planTransfers.ts`.
  Refusing needs a reason the merchant reads: staff press a ready one (`REFUSE_REASONS`, written in his language) or type it.
  The box says so when refusing closes the store (`held`: only this transfer keeps it open), and such a transfer can't be closed as a payment of an earlier month.
  It asks first when the transfer's number is on any payment, or the store has a payment of the same amount in the same
  days, and the database refuses a number twice unless staff said it is other money. `payMonths` works out
  the day the plan is then paid until. No page records a payment by hand.
  **The receipt** (`components/TransferReceipt.tsx`, `server/transferReceipts.ts`, `POST /api/plan/receipt`, for plans, themes and photo credits): a JPG,
  PNG, WebP or PDF of 5 MB at most, checked by its bytes and kept encrypted in `transfer_receipts`. A request without one is
  refused. Staff open it from Diwan > Payments (`/api/diwan/receipts/[id]`), and the merchant only his own, from its payment's
  details (`GET /api/plan/receipt/[id]`); no public link serves it. One no request names is deleted after a day.
  **His payments to Bastah** (`/settings/payments`, a tab of Settings, `components/BastahPayments.tsx`, `server/bastahPayments.ts`):
  each plan month, theme and pack of photo credits he paid for, and the transfers still waiting or not confirmed, with the amount, date, transfer
  number and state. One opens with its details, the transfer receipt he uploaded and, once paid, a payment receipt he can print (a receipt, not a tax invoice). Its payment
  number («P-000017», `components/paidToBastah.ts`: the payment's id) is the same in Diwan > Payments, where the search finds
  it. When staff confirm or refuse a CliQ transfer for any of them, a pop-up tells him once (`components/PaymentAccepted.tsx`);
  that it showed is kept on the server (`plan_requests.told_at`, `theme_requests.told_at`,
  `photo_credit_requests.told_at`). Credits staff add or remove by hand are no payment and are not in it.
- **Improve photo** («حسّن الصورة», the product editor, `components/ImprovePhoto.tsx`, `server/photoAi.ts`): a merchant sends a
  product's photo to an outside AI service (OpenRouter, `server/photoModel.ts`), picks one of three styles (clean background,
  studio, real setting) and sees both side by side: Use, Try again or Cancel. His own photo never changes; Use adds the new
  one. He accepts once that he may use the photo and will check the result (the date is on `accounts`). Every photo made
  counts, up to his plan's a month (Start 30, Launch 75, Growth 300) and Bastah's (3,000); a failed one doesn't. Only a photo of
  his own store is sent, drawn again without its hidden data. **Off** until staff turn it on in Diwan > Settings (setting
  `photo_ai`: switch, model, limits, days kept) and the server has `OPENROUTER_API_KEY`. Diwan > Photos (`/diwan/photos`)
  shows every one (`photo_edits`) with what was sent, its cost and each store's use; a photo nobody used is deleted after
  30 days and its record stays.
- **How a payment looks** (`components/payLook.tsx`, `payLook.css`): one meaning per colour on every payment page and in
  Diwan's transfers: confirmed is emerald with a check, being checked is amber with a clock, not confirmed is red with a
  cross. Icons for a plan, a theme and photos, and short CSS movement, none with reduced motion.
- **Photo credits** («رصيد الصور», Settings and `/settings/photo-credits`, `components/PhotoCredits.tsx`, rules in
  `components/photoCredits.ts`): once his plan's free photos of the month are used, each photo of "Improve photo" uses one
  credit, and one that fails gives it back. With none left, that window says so and takes him there to buy some. Three packs (20, 50 and 100 photos at 0.15 JOD each; setting
  `photo_credits` in Diwan > Settings: price, smallest pack, packs) are paid by CliQ as a theme is: the server works out the
  price (`server/photoCreditPay.ts`), the request (`photo_credit_requests`) waits in the same list in Diwan > Payments, and the
  credits are added once staff confirm it, together with its payment. They don't expire, stay when he changes plan and
  don't count in Bastah's 3,000 a month. The balance is the sum of `photo_credits` (`server/photoCredits.ts`), a record with one
  line for every credit added, used, returned or changed by staff: the database refuses to change or delete a line, or a balance below zero.
  Diwan > Photos shows each store's credits and the whole record. There, and on the store's own page, staff add credits or
  remove some by hand (`components/diwan/CreditsChange.tsx`, `/api/diwan/shops/[id]/credits`): up to 1,000 at a time, with a
  reason and their own password. It is a new line of the record, never a payment, and the merchant is told the number and his
  new balance. The switch of "Improve photo" stops buying and using them;
  the credits stay.
- **Paying for a theme** (the theme store's checkout, `components/ThemePayPanel.tsx`, rules in `components/themePay.ts`)
  works the same way, to the same CliQ name: the request (`theme_requests`) waits in the same list in Diwan > Payments,
  and the theme is the store's once staff confirm it, together with its payment (`theme_purchases.payment_id`). While it
  waits he can send another request in its place, as for a plan. A free theme is taken at once. The website says the same prices
  (`server/websitePrices.ts`), drawn again as soon as staff change one. While Diwan has no CliQ name, or has CliQ switched off, a paid theme can't be bought: the checkout
  says paying isn't open yet, with no ticket. Themes taken before this was built have no payment: they stay the store's and
  Diwan shows them as "Not charged", never as income.
- **The stores' own sender addresses:** a store's campaigns and automatic cart reminders come from its own address, its
  link name on Bastah's domain (`"Sara Shop" <sara-shop@bastah.co>`); every other email comes from `EMAIL_FROM`, and all
  replies go to hello@bastah.co. No inbox is made. A campaign keeps the address it started with. An address stays with the
  store that last sent from it for a month, even when its link goes to another store, which sends from `EMAIL_FROM`
  meanwhile (`server/storeMailbox.ts`). Names like `info` or `postmaster` can't be chosen as a link (`components/safe.ts`).
  Campaigns and cart reminders carry the same one-click unsubscribe link, one list per store: whoever unsubscribes gets
  neither, and order emails still come (`server/campaigns.ts`). A shopper who turned promotional messages off in his
  account gets neither from any store.
- **Bastah in Claude and ChatGPT** («بسطة في Claude وChatGPT»): a merchant on Launch or Growth connects one or both
  of these AI apps to his store and asks about his
  orders, products and reports. The app only reads, through five tools at `/api/mcp`, one address for both, and never gets a customer's name,
  mobile, email, address or note. He connects and disconnects each on its own page of Connect Apps (`/apps/claude`, `/apps/chatgpt`), and allows it once on `/connect`.
  The apps, their exact sign-in addresses (any other is refused), and the steps and plans of ChatGPT: `components/aiApps.ts`. Which
  plans have it is set in Diwan's Plans card. On the website: the landing page's "Start with your agent" button
  (`components/AgentButton.tsx`, copies a prompt), a question in the FAQ and its page `/solutions/claude`
  (`components/site/claude.tsx`: the app's name in its title changes by itself, `AppTurn.tsx`, each for 5 seconds; how to
  connect each app; and the animated chat `ClaudeChat.tsx`: an example, not a working chat; while it "thinks", a light passes over the words beside Claude's star). `/SKILL.md` (`app/SKILL.md`, words in `components/skillGuide.ts`) is the public guide
  that prompt sends an AI app to: how to start a store and how to connect one. Addresses and
  the prompt: `components/claudeConnect.ts`; the server: `server/connect`.
- **Connect Apps** («ربط التطبيقات», `/apps`, the last row of the side menu, under Reports): a card and a page (`/apps/<app>`) for each app a store can
  be connected to: Claude, ChatGPT, Meta Pixel and Google Analytics. Each is set up on its own page and nowhere else. An AI app's page says whether it is connected and when it was last
  used, and has the address, the steps and Disconnect. The list of apps:
  `components/appsList.ts`; the pages: `components/Apps.tsx`.
- **Google Analytics** («ربط التطبيقات» / "Connect Apps" > Google Analytics, Launch and Growth): the merchant pastes
  his Measurement ID (`G-...`), never code, and turns it on or off (`components/googleAnalytics.ts`,
  `server/googleAnalytics.ts`, `/api/google-analytics`, `shops.ga_id` and `ga_on`). Diwan > Settings turns it off for every
  store. His public store asks visitors in Europe and the UK first, with a cookie notice (`components/storefront/consent.ts`,
  `ConsentNotice.tsx`; the countries: `cookieCountries.ts`, from Cloudflare's `cf-ipcountry`; not known: asked). The bar has "Accept"
  and "Modify" (a switch for each tool, on until he turns it off; nothing runs before he presses Accept). After a no he is asked again when he comes back a day or more later. Elsewhere nobody is asked: it runs until he turns it off
  from «خيارات الكوكيز» / "Cookie choices" in the footer. One answer per store and per tool. Allowed, the store
  runs Google's script, sealed in an empty hidden frame (`components/storefront/sealedFrame.ts`,
  `public/frames/google-analytics.html`): it can't see the store's page, forms, address or cookies, and each store has its
  own `_ga`. It gets page_view, view_item, add_to_cart, begin_checkout, purchase and user_engagement (how long he stays) (`components/storefront/analytics.ts`),
  never a customer's details or a private address. Not in the dashboard, Diwan, the designer, previews, the tour, sign-in
  or the shopper's account pages. Another tool adds its word to `consent.ts` and its own frame.
- **Campaign labels in emails** (`components/emailLabels.ts`): the store links in campaign, cart reminder and back-in-stock
  emails carry utm_source, utm_medium and utm_campaign, and the visitor report counts those visits under "Email".
- **Meta Pixel** («بكسل ميتا», Connect Apps > Meta Pixel, `/apps/meta-pixel`, Launch and Growth): the merchant saves his Pixel ID, only its digits, and can
  switch it off and on (`components/metaPixel.ts`, `server/metaPixel.ts`, `/api/meta-pixel`, `shops.meta_pixel`,
  `shops.meta_pixel_on`). Diwan > Settings stops it in every store (platform setting `meta_pixel`). His public store then asks
  visitors in Europe and the UK the same way as for Google Analytics, as a choice of its own named as advertising; elsewhere it runs until he turns it off in the footer. Allowed, the store runs Meta's script, in an empty hidden frame of its own
  (`public/frames/meta-pixel.html`) with cookies and storage of its own for each store (`components/storefront/frameStorage.ts`), so the page it runs in has no forms and only the public address it is given, and stores never share what Meta keeps. The browser doesn't seal this frame as it does Google's, because Meta's script reads the address of the page it is in. It sends PageView, ViewContent,
  AddToCart, InitiateCheckout and Purchase with product numbers and amounts in JOD (`components/storefront/pixel.ts`),
  never a customer's details, an order number or a private address. Not in the designer, previews, the tour, the
  shopper's account or return pages.
- **Welcome guide** («جولة تعريفية» / "Welcome tour"): ten cards with Next, Back and Skip that open each page of the dashboard and say
  what it is for. It opens by itself once, the first time a new merchant is on Home, and again from the account menu.
  That first time the pages behind it show the platform tour's made-up store, until he skips, finishes or leaves it
  (someone not signed in sees that store every time)
  (`components/welcomeGuideState.ts`, words in `components/welcomeGuideWords.ts`). A new page in the side menu gets its step there.
- **Diwan** (`/diwan`), the staff console: stores, plans (`/diwan/plans`: the stores by free start, days to choose,
  paused orders, each plan and past the paid date; a store's own page can give it free days, or take back days given by mistake, «أيام إضافية»: `server/extraDays.ts`), payments, tickets, complaints, announcements, campaigns to merchants,
  pop-ups, articles for merchants, themes, Bastah Ship, staff, platform settings and the logs (staff and merchants, one row in the menu), each page with a "?" beside its title that says what it is for. Notes about privacy or who sees what start closed and open with one press (`components/diwan/NoteFold.tsx`). It has its own logo, tab icon and tab titles («… · Diwan»): its name is the English word "Diwan" in both languages.
  Diwan > Emails (`/diwan/emails`, `server/emailTrouble.ts`) lists the stores with emails that wait or never went in the last 30 days
  (`email_failures`: the kind, the order and why, never who it was for). Diwan > Blocked sign-ins (`/diwan/signins`,
  `server/signinBlocks.ts`) lists who must wait after too many wrong passwords, with a button that lets them try again at once
  (saved in the staff log). Only wrong passwords use up an address's tries, and a browser the merchant or staff member signed
  in on before has a count of its own (`server/auth.ts`), so other people behind the same address don't hold them back.
  Its stores page (`/diwan/shops`) is a list with each store's colour and pictures (`server/storeFront.ts`, kept in `shops.front`), its plan,
  sales and last visit, under the number of stores in each status, which filters the list (`components/diwan/StoresList.tsx`).
  Diwan in Claude (`/diwan/claude`, «Diwan في Claude»): a staff member connects their own Claude to Diwan and asks about stores, payments
  and tickets. It is **off** until staff turn it on in Diwan > Settings (setting `staff_claude`), and has nothing to do with the merchants'
  Bastah in Claude and ChatGPT: its own address `/api/diwan/mcp`, its own tables and tokens (`server/staffConnect`), neither side's tokens
  known to the other. Claude only reads, through seven tools (`server/staffConnect/tools.ts`), and gets a merchant's
  name, email and mobile only when they are asked for, one store at a time and 30 an hour, as the button in Diwan. It never gets a store's customer list, the messages inside a ticket, receipts or keys. Store names and ticket
  subjects are shown as merchants wrote them: emails and phone numbers in them are hidden where they can be spotted, but a
  person's name typed there can reach Claude («تظهر أسماء المتاجر ومواضيع التذاكر كما كتبها التجار. نُخفي ما نتعرّف عليه
  فيها من بريد وأرقام هواتف، لكن اسم شخص كُتب هناك قد يصل إلى Claude»). It is allowed on `/diwan/allow` in two steps (what it reads, then the staff member's own password), lasts
  30 days, and ends when they disconnect it, change their password or lose access. Each connection on the page says who allowed it, when, and on which browser, system and country. Connecting, disconnecting and every question are in the staff log
  (a connection whose time ended by itself gets its line at the daily clean-up, `server/endedRows.ts`).
- **Privacy policy and terms** (`/privacy`, `/terms`, in English `/en/privacy`, `/en/terms`): an opening picture, for the privacy policy its points in short, then the whole text
  beside its contents (`components/LegalPage.tsx`, `legal.css`; the words, in both languages: `components/legalContent.ts`).
- **Usage policy** (`/usage-policy`, in English `/en/usage-policy`): what can't be sold, what can't be done with a store or an account, and how to report a store, drawn as
  a market stall with what stays off it set aside (`components/UsagePolicy.tsx`, `usageArt.tsx`, `usagePolicy.css`; the words:
  `components/usagePolicyContent.ts`). It is part of the terms, which link to it and don't repeat its rules.
- **Charts and forms:** the merchant's sales chart is a line chart drawn in plain SVG (`components/LineChart.tsx`: a smooth line
  over a soft fill, last month's in pale dashes, a day's amounts under the pointer, a name pressed in the legend, and for more than six weeks a strip
  to look at some of the days). A field with an error shakes once on every page (`components/ErrorShake.tsx`;
  not with reduced motion).
- **Platform tour** (`/demo`): a made-up perfume store to try the dashboard with fake data.

## Typography

The website, the dashboard and Diwan use **Thmanyah Sans** in English and Arabic (`next/font/local` in `app/bastahFont.ts`, the
`--font-sans` variable), the purple words of a heading too. Arabic titles use its long tails (`--title-forms` in `app/globals.css`), and
a word of a title can be stretched: the words and where each one stretches are listed in `components/Stretch.tsx`.

Its five files are in `app/fonts/thmanyah/` (`thmanyahsans-Light`, `-Regular`, `-Medium`, `-Bold` and `-Black`, all `.woff2`), as they
came from the official download (<https://thmanyah.com>). Without them the build stops. They are kept in git by the owner's decision;
the font is Thmanyah's, not part of this repository's own code, and its licence covers it: don't copy the files elsewhere.

A merchant's store never uses it: a store is in **Readex Pro** (`--font-readex`) until its merchant picks another of the open-licensed
fonts (`fontFamily` in `components/storefront/config.ts`). Emails also stay in Readex Pro. A page asks for its font early:
Thmanyah, or on a store's page the font that store is drawn in (`server/fontFiles.ts`, `components/PageFont.tsx`).

## Getting started

Needs **Node.js 26** (the same version the server runs) and PostgreSQL.

```bash
npm install
npm run dev
```

Then open http://localhost:3000.

| Command | Description |
| --- | --- |
| `npm run dev` | Start the development server |
| `npm run build` | Create a production build (includes the type check) |
| `npm start` | Serve the production build |
| `npm run typecheck` | TypeScript check only |
| `npm test` | Run the tests (Vitest). `server/*.pg.test.ts` need `LOCAL_PG=1` and a `DATABASE_URL` in the environment of a local database whose name ends in `_test`; they are skipped otherwise |
| `npm run lint` | ESLint |
| `npm run knip` | Find unused files and code |

## Settings (environment variables)

Put them in `.env.local` for local work. The main ones:

| Variable | What it is for |
| --- | --- |
| `DATABASE_URL` | PostgreSQL connection |
| `PGOPTIONS` | Optional: more PostgreSQL settings for the app's connections, such as `-c work_mem=8MB`. The app turns query compiling (JIT) off by itself (`server/db.ts`); `-c jit=on` here turns it back on |
| `DATABASE_MUST_HAVE_DATA` | `on`: the app does not work on a database without any account (a lost disk), and `/api/health` answers 503. Off when not set; keep it off for a new installation. See `docs/restore.md` |
| `DUKKAN_DATA_KEY` | 32 random bytes (base64) that encrypt customer details. The app refuses to start without it. Never change it on a database that already has data. |
| `DIWAN_SETUP_KEY` | Creates the first Diwan owner while Diwan has no staff |
| `OPENROUTER_API_KEY` | Optional: the AI service of "Improve photo" (`server/photoModel.ts`). Without it merchants don't have it, whatever Diwan says. `OPENROUTER_URL` sends the calls elsewhere, for tests with a fake service |
| `RESEND_API_KEY`, `EMAIL_FROM` | Sending emails, from `Bastah <noreply@bastah.co>`; replies go to hello@bastah.co (`server/email.ts`). Without them the website's contact form sends nothing and says so. Change both together |
| `STORE_EMAIL_DOMAIN` | Optional: the domain of the stores' own sender addresses, such as `news.bastah.co`. Verify it in Resend first, or those emails are refused. Not set: `EMAIL_FROM`'s domain |
| `META_APP_ID`, `META_APP_SECRET`, `META_LOGIN_CONFIG_ID` | Connect with Instagram (product import) |
| `SEARCH_INDEXING` | `on` at launch: search engines may read the site (`app/robots.ts`). Off when not set; never on a test server |
| `MEDIA_BACKEND` | Where uploaded files are kept (`postgres`, the default) |
| `CUSTOM_DOMAIN_TARGET`, `CLOUDFLARE_ZONE_ID`, `CLOUDFLARE_API_TOKEN` | Merchants' own domains: a store opens at its merchant's domain, with a certificate from Cloudflare for SaaS (off until all three are set, see `docs/ON-LAUNCH.md` "Custom domains") |

## Project structure

```
app/          Next.js App Router: website pages, /diwan, public stores ([slug]), the API (app/api), and in app/(merchant) the
              merchant's own pages (dashboard, /design, the tour) and in app/(signin) sign-in: only they bring the merchant's code
              (components/Boot.tsx). The website's pages have no loading.tsx, so they are sent with their words in sight
              (app/publicHtml.test.tsx)
components/   UI and shared logic: storefront/ (the store and its design JSON), designer/ (the store designer),
              dash/ (dashboard parts), diwan/ (Diwan parts), site/ (website pages; what they all say about paying, delivery and order status is in `site/facts.ts`, what happens after the free orders in `site/freeOrders.ts`, and `site/publicWording.test.ts` fails when a page, `llms.txt` or `/SKILL.md` says something else), store/ (reading and changing a store's data), the tour, the theme store
server/       Server-side code: database schema, accounts and sessions, orders, media, emails, Diwan
public/       Pictures, logos, theme pictures and the demo store's pictures
scripts/      One-off tools run by hand: picture sizes, email pictures, email previews, the layout check, after a database restore
docs/         Specs and notes (database, restoring it, security, launch list, open questions)
licenses/     Licences of the open-source pieces the site uses
```

## Store design: the starter template, themes and the demo

**The starter template is the default design of every new store.** A store that has not saved a design of its own
starts from it. `loadConfig()` in `components/storefront/storage.ts` picks a store's design in this order
(from the account's data the page has read, `components/store/memory.ts`):

1. the store's own saved design (`seen-storefront`);
2. the **starter template**, if Diwan has saved one (kept on the server, edited at `/design?template=1`);
3. the **original design**, written in code (`defaultConfig` in `components/storefront/config.ts`). It never changes.

| Address | What it is |
| --- | --- |
| `/design?template=1` | Diwan's editor for the starter template. Save keeps it for all new stores; "Restore main design" clears it, so new stores go back to the original. |
| `/design` | The store designer for the current store. |
| `/design?theme=<id>` | The designer with a theme from the theme store loaded, free to edit. Nothing goes on the store until Save. |
| `/store?theme=<id>` / `/store?original=1` | A theme / the original design, with sample products. |

**Themes** are separate from the template. A theme is a function that builds a store design (the same JSON the designer
edits). Using one replaces a store's own design and does not change the template.

- Theme store `/themes` and My themes `/themes/mine`, in the Store group of the dashboard sidebar. The theme store shows
  short cards (picture, name, price, one button; the eye or the picture opens the preview window with the description and
  what is inside), a price filter (Free / Paid) in a side column that folds away on a wide screen and opens as a drawer on
  a phone, and a Sort (relevance, newest, price). The filter and sort are kept in the address
  (`?price=free&sort=newest`, `components/themeFilters.ts`).
- Catalog and ownership: `components/themes.ts`. It brings every theme's code (about 280 KB on the wire), so a page that shows no
  theme asks for it only when needed, with `import()` (`components/themeCode.test.ts` checks this). Themes today: Bastah (default), Bastah Founders (free,
  `components/storefront/madaTheme.ts`), Misk (`atelierTheme.ts`), Lamma (`lammaTheme.ts`) and
  Riwaq (free in the theme store, `riwaqTheme.ts`; its photos are free or made by AI, listed in `public/demo/riwaq/SOURCES.md`), Wahj (free, `wahjTheme.ts`) and Nabd (free, `nabdTheme.ts`), Bareeq (free, `bareeqTheme.ts`), Mawja (free, `mawjaTheme.ts`), Raqmi (free, `raqmiTheme.ts`), Safra (free, `safraTheme.ts`), Ghosn (free, `ghosnTheme.ts`), Jawhar (free, `jawharTheme.ts`), Nada (free, `nadaTheme.ts`), Lamsa (free, `lamsaTheme.ts`), Atyab (free, `atyabTheme.ts`), Bayti (free, `baytiTheme.ts`), Hadiya (free, `hadiyaTheme.ts`), Souq (free, `souqTheme.ts`), Anaqa (free, `anaqaTheme.ts`), Haqiba (free, `haqibaTheme.ts`), Raneen (free, `raneenTheme.ts`), Wishah (free, `wishahTheme.ts`), Zayy (free, `zayyTheme.ts`), Farha (free, `farhaTheme.ts`), Layan (free, `layanTheme.ts`), Hattaf (free, `hattafTheme.ts`), Khatwa (free, `khatwaTheme.ts`), Majlis (free, `majlisTheme.ts`), Masar (free, `masarTheme.ts`). A theme can bring its own kind of cart: a side panel, or a page under the store's header (`cart.page` with `cart.full`, styled in `app/globals.css` by `data-sf-cartpage`). What a theme's cart page has beside the products comes from its switches (`cart*` in `themeFx`, `components/storefront/config.ts`; drawn by `components/storefront/cartParts.tsx`): the size and colour changed in the cart, a card for each product, the steps to the store's own automatic discounts and free delivery, and the note for the store. A ready theme's preview shows sample offers there; a merchant's store only its own. The store's main product list shows as many as the theme sets, then "Show more" under it brings 24 at a time until every product shows (`Products` in `components/storefront/sections.tsx`). Diwan can add more, and sets each theme's price, whether it is featured, and the order of the theme store (Diwan > Themes > «ترتيب الثيمات»: dragged, saved together; featured themes always come first).

**What every theme must do for the merchant**, today's and the next ones. `components/themesMerchant.test.ts` and
`components/themesEdit.test.ts` run over every theme in the catalog in both languages, so a new theme is checked as soon
as it is added:

- His products, categories, logo, name, pages, contact details and menu come in by themselves; nothing of his is lost.
- Every word and every picture can be changed, and every block moved, hidden, copied or deleted. A copied block keeps the
  look the theme gives the first one (`like` in `components/storefront/config.ts`).
- The store color he picks is the one the store draws (`components/storefront/mainColor.ts`).
- What he picks in the designer wins over the theme's own CSS: `data-sf-own` names each setting that is not the one the
  theme came with, and the theme's rule gives way to it (`components/storefront/ownChoices.ts`, which lists what each
  theme came with).
- No words that tell him what to write ("a short line about…"): customers would read them.
- A picture with a free side for the words comes in two (`x-ar.jpg`, `x-en.jpg`) and follows the visitor's language
  (`components/storefront/sidedPictures.ts`).
- A theme's CSS never asks how wide the store is with `@container` or `cqw`: the store's root is no size container (on
  iPhones before iOS 18.4 the basket and the pop-ups would leave the screen). It uses `var(--sf-w)`, the store's width, and
  `[data-sf-under~="1024"]`, a store narrower than 1024px (the widths are in `components/storefront/headerFit.ts`).
- A theme's CSS is written in `app/globals.css`, each rule under the theme's name (`[data-sf-fx~="bareeq"]`), and only the
  stores that use the theme get it: the build (`postcss.config.mjs`, `scripts/theme-styles.mjs`) cuts it out into a file
  for each theme, which `components/storefront/themeStyles.tsx` loads with the store, its loading screen and every
  preview. A new theme with CSS of its own needs its one-line `.css` and `.ts` files in `components/storefront/themeStyles/` and its line in
  `themeStyles.tsx` (a test checks both). No rule inside a rule (CSS nesting) in that file.
- When he puts on another theme, the design he leaves is kept in My themes, and comes back when he returns to it.

**Store language** («لغة المتجر»): Arabic, English, or Arabic and English, chosen in the setup's Store identity step and
in the designer's Store identity (kept in the design as `header.storeLanguage`, `components/storeEnglish.ts`; a new store
is in Arabic). A store in one language shows only that language to every visitor, with no language button, and its
checkout, order page, emails, closed page and (until the merchant picks a language for it) invoice follow it; the merchant's forms ask the store's texts in that language only. In a store in both,
a product can also have its name, description, short line and label in the other language (`components/productWords.ts`; a
usual label such as "New" is translated by itself): customers reading
that language see them in the store, the cart, their orders and their emails, and the main words where they are missing.
A store in one language says them in its language the same way (what is kept in the other stays saved, and orders keep both
names). The merchant's own pages (orders, invoices, reports) keep the main name. Products, info pages and the store's description
say when a language is missing.

**The tour (`/demo`)** uses a made-up perfume store, with its own copy in the tab (`components/pageStorage.ts`, started by
`components/demoSandbox.ts`, data in `components/demoData.ts`). The store designer opens in it but is view-only. Every dashboard feature shows sample data
there: two years of orders (most in the last three months, so Reports can compare periods), new and returning
customers, discounts, sizes and colours, brands, cost prices and SKUs, Bastah Ship / own courier / pickup, refunds, abandoned
carts at every stage, cart reminders, customer notifications, pages, the bell, the Wallet.
Its past months are closed in the browser with the same closing function (`components/tourClosedMonths.ts`, kept in
the same copy).
A new dashboard feature gets its sample data in `demoData.ts` too (`components/demoData.test.ts` checks the basics).
Nothing a visitor does in the tour is saved on the server.

## Accounts and the database

Merchants' accounts and everything their store saves are kept in PostgreSQL, which `docker-compose.yml` starts next to
the app. A merchant can sign up, set up their store, close the site and come back days later, or on another device, to carry on.
See [docs/database.md](docs/database.md) for how it works and the one-time password setup on the server,
and [docs/restore.md](docs/restore.md) for putting back an older copy of the database.

For local development, run Postgres and set `DATABASE_URL` (for example `postgres://dukkan:pw@localhost:5432/dukkan`)
before `npm run dev`. The tables are created on the first request.

## Deploying

Every push to `main` runs `.github/workflows/docker-publish.yml`: a type check and build on Node 26, then the Docker
image (`Dockerfile`, `node:26-alpine`) is built, pushed to GitHub's registry and deployed to the server. Changes go in
through pull requests; `main` is protected.

## Status

Under development, not launched yet. Testimonials and dashboard figures are placeholder sample content. What has to
happen before launch is in [docs/ON-LAUNCH.md](docs/ON-LAUNCH.md).

## Note about logos

Most of the logos in this project are temporary. They are placeholders for the prototype and are not the final design.
This includes the payment, shipping, ministry and demo-store logos. Do not treat them as permanent or approved artwork.
The Bastah and Diwan logos are not among them: they are the owner's own files, used as they came.

Many of the designs, including the AI-generated logos and pictures, must be changed. Saad does not like them, so they need to be replaced with proper, original artwork before launch.

## Logos and icons in the project

These are the logos and icons the prototype uses today. Remember that most of them are temporary (see the note above).

| Logo | What it is | File |
| --- | --- | --- |
| <img src="public/brand/bastah-logo-purple.svg" height="40" alt="Bastah"> | Bastah logo: «بسطة» over "Bastah", beside the box with the letter «بَ». One colour by what is behind it: purple on light, white on dark or purple, dark on lavender. Every page draws it with `components/BastahLogo.tsx`: the full logo from 40px tall, the box alone for small and square spots (under 40px without the thin mark over its letter). Emails load PNGs of it (`scripts/email-logo.mjs`, `email-corners.mjs`, `email-receipt-edges.mjs`) | `public/brand/` (`bastah-logo-purple.svg`, `-white.svg`, `bastah-box-purple.svg`, `-small.svg`; `bastah-email-2027-*.png` in emails; `bastah-email-*.png` without the year: what emails already sent still load), `components/bastahLogoArt.ts` (the same shapes, for the pages) |
| <img src="app/icon.svg" width="48" alt="Bastah app icon"> | Bastah app icon: the browser tab, the home-screen app, Bastah in Claude, and the sample pages that show Bastah as an app | `app/icon.svg`, `app/apple-icon.png`, `public/favicon.ico`, `public/icon-192.png`, `icon-512.png`, `icon-maskable-512.png` |
| <img src="public/diwan/svg/diwan-logo-dark.svg" height="40" alt="Diwan"> | Diwan logo: «ديوان» over "Diwan", beside the box with the letter «دِ», all in dark, so it is never mixed up with Bastah's. The full logo in Diwan's side menu, the box alone when the menu is folded and, bigger, on the sign-in page (`components/diwan/DiwanLogo.tsx`); the icon is Diwan's browser tab icon and home-screen app (`public/diwan/manifest.webmanifest`); a PNG of the box alone is on the emails to Bastah's own team | `public/diwan/svg/` (logo, box, icon), `public/diwan/png/` (icon 16 to 512, the box for emails, and the two pictures that emails already sent still load) |
| <img src="public/logos/visa.png" height="28" alt="Visa"> | Visa, payment methods | `public/logos/visa.png` |
| <img src="public/logos/mastercard.svg" height="28" alt="Mastercard"> | Mastercard, the plan payment page | `public/logos/mastercard.svg` |
| <img src="public/logos/applepay.png" height="28" alt="Apple Pay"> | Apple Pay, payment methods | `public/logos/applepay.png` |
| <img src="public/landing/claude-chat/claude-star.webp" height="28" alt="Claude"> | Claude, the home page's "AI is your helper" card, the "Start with your agent" button, the page about the AI apps, each answer in the website's chat, and Connect Apps | `public/landing/claude-chat/claude-star.webp` |
| <img src="public/landing/ai-apps/chatgpt.svg" height="28" alt="ChatGPT"> | ChatGPT, the home page's "AI is your helper" card, the "Start with your agent" button, the page about the AI apps, Connect Apps and the Allow page (black, always on a light surface) | `public/landing/ai-apps/chatgpt.svg` |
| Meta | Meta Pixel, on Connect Apps | drawn in `components/Apps.tsx` |
| Google Analytics | Google Analytics, on Connect Apps | drawn in `components/Apps.tsx` |
| <img src="public/logos/cliq.png" height="40" alt="CliQ"> | CliQ, payment methods | `public/logos/cliq.png` (`cliq-tight.png` is the same logo without the empty space, the one the app shows) |
| <img src="public/brands/google-en.webp" height="80" alt="Google's home page"> | A real, unedited screenshot of Google's home page, on the "How did you hear about Bastah?" page (`components/HeardAbout.tsx`) | `public/brands/google-en.webp`, `public/brands/google-ar.webp` |
| <img src="public/brands/instagram.svg" height="28" alt="Instagram"> | Instagram, on the "How did you hear about Bastah?" page | `public/brands/instagram.svg` (from skill-icons, MIT) |
| <img src="public/brands/tiktok.svg" height="28" alt="TikTok"> | TikTok, on the "How did you hear about Bastah?" page | `public/brands/tiktok.svg` (from gilbarbara/logos, CC0) |
| <img src="public/brands/facebook.svg" height="28" alt="Facebook"> | Facebook, on the "How did you hear about Bastah?" page | `public/brands/facebook.svg` (from Simple Icons, CC0) |
| <img src="public/brands/snapchat.svg" height="28" alt="Snapchat"> | Snapchat, on the "How did you hear about Bastah?" page | `public/brands/snapchat.svg` (the ghost from Simple Icons, CC0, in the app icon's colours) |
| <img src="public/demo/perfume/logo.png" width="48" alt="Demo store logo"> | Logo of the demo perfume store used in the platform tour | `public/demo/perfume/logo.png` (tab icon: `favicon.png`) |
