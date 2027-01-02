# On launch: what is left before Bastah opens to everyone

Bastah is not launched yet. The site already runs at https://bastah.co (closed to search engines until launch). Below is
only what is still to do: every item was checked against the app and the open pull requests on 29 Dec 2026, and the
finished ones were removed.
Keep this list up to date: add an item whenever something is left "for launch", and delete it once it is done.

## 1. Domain and server (whoever runs the server / Cloudflare)

- [ ] **Send emails with Amazon SES instead of Resend** (owner, 18 Dec 2026). Today every email (codes, orders, receipts,
      campaigns, reminders) goes out through Resend (`RESEND_API_KEY`, server/email.ts). Before launch: open Amazon SES
      in a region near Jordan (for example eu-central-1), verify the sending domain there (its DKIM, SPF/MAIL FROM and
      DMARC records), ask AWS to move the account out of the sandbox (until then it only sends to verified addresses),
      and set up bounce and complaint notices so bad addresses stop being mailed. Then switch server/email.ts (the only
      file that calls Resend; it also uses its protection against sending twice and its batches of 100) to SES, with the new keys in the production `.env` in place of `RESEND_API_KEY`,
      and send a test of each email before turning Resend off. Keep the campaign emails' own mail headers
      (`List-Unsubscribe` and `List-Unsubscribe-Post`, server/campaigns.ts `unsubHeaders`, server/merchantCampaigns.ts
      `marketingUnsubHeaders`) when switching: they give Gmail's and Yahoo's one-click "Unsubscribe", which they ask of
      bulk senders, and DKIM must sign them. The privacy policy names Resend: change it too. Needs Zaid (server and DNS).
- [ ] **DMARC only watches today** (`p=none`, checked 29 Dec 2026): make it stricter (`quarantine`) once emails have gone out
      well for a few weeks.

- [ ] **Allow search engines** at launch: `SEARCH_INDEXING=on` in the server's `.env` (app/robots.ts). Until then
      https://bastah.co/robots.txt closes everything but the guide for AI apps (`/SKILL.md`). The sitemap never names a store, after launch too (owner, 29 Dec 2026). docker-compose.yml passes it to the app
      (30 Dec 2026). Never set it on a test server.
- [ ] **Always Use HTTPS**: Cloudflare > SSL/TLS > Edge Certificates > "Always Use HTTPS". Checked again 29 Dec 2026:
      `http://bastah.co/` answers 200 over plain http, no redirect (the HSTS header only helps after a first https
      visit).

- [ ] **2-step codes by WhatsApp** (owner, 15 Dec 2026; server/whatsapp.ts). Until all three are set, WhatsApp is not
      offered and codes go by email. They open sign-in codes only: every other WhatsApp message stays "Coming soon" until
      it is built (`WHATSAPP_MESSAGES` in components/whatsappSending.ts):
      - Meta Business verification of Bastah's business, a WhatsApp Business account and a phone number on the WhatsApp
        Cloud API (a number not used in the normal WhatsApp app).
      - Create an **Authentication** template with a **copy-code** button, in two languages: Arabic (`ar`) and English
        (`en`, not en_US), with "Add security recommendation" on and "code expires in 10 minutes" (codes work 10
        minutes). Wait for Meta's approval of both.
      - In the production environment: `WHATSAPP_TOKEN` (a permanent system-user token with whatsapp_business_messaging),
        `WHATSAPP_PHONE_ID` (the number's Phone number ID, not the number) and `WHATSAPP_CODE_TEMPLATE` (the template's
        name).
      - Then turn on Diwan > Settings > "2-step codes by WhatsApp", and set "WhatsApp messages a day" (500 is a sample).
      - Add a payment method in Meta's WhatsApp Manager: authentication messages are charged per message.

- [ ] **Improve photo / «حسّن الصورة»** (owner, 30 Dec 2026; server/photoAi.ts). Off until all of this is done:
      - An OpenRouter account with credit and a spending limit on its key: about $0.0106 a photo, so about $32 at 3,000
        photos a month.
      - `OPENROUTER_API_KEY` in the production `.env`, and named under the app's `environment` in docker-compose.yml (Zaid).
      - Try real product photos in every style, with Arabic text and logos on them, before merchants do.
      - Check the photo credits' price and packs in Diwan > Settings > "Photo credits": merchants can buy them by CliQ as soon
        as Improve photo is on.
      - Turn on Diwan > Settings > "Improve photo", then say so where visitors read it: pricing, the FAQ, `public/llms.txt`
        and the skill guide don't mention it, or its photo credits (20 photos for 3 JOD, 50 for 7.5, 100 for 15), while it is
        off.

## The production `.env` in one list (owner, 16 Dec 2026)

Values are never written in this file, in chat or in git: the owner or Zaid types them on the server only.
A new setting must also be named under the app's `environment` in docker-compose.yml (Zaid), or it never reaches the app.
`server/serverSettings.test.ts` fails when one is forgotten. Not there yet, as what they are for is still off: `WHATSAPP_*` and
`OPENROUTER_API_KEY` (30 Dec 2026).

- [ ] **Already there, keep as they are:** `POSTGRES_PASSWORD` (docker-compose.yml makes `DATABASE_URL` from it) and `DUKKAN_DATA_KEY`. Never rename or change `DUKKAN_DATA_KEY` for the Bastah name: it unlocks the customer details already
      saved, and a new name or value locks them for good.
- [ ] **Emails from bastah.co** (owner, 27 Dec 2026): `RESEND_API_KEY`, a new key from the Resend account where bastah.co is
      verified, and `EMAIL_FROM="Bastah <noreply@bastah.co>"`. Change both together: with a key from another account Resend
      refuses every email, sign-in codes too. Its name part is what every inbox shows as the sender.
- [ ] **`STORE_EMAIL_DOMAIN`** (optional, 29 Dec 2026): the domain the stores' campaigns and cart reminders come from. Not set,
      they share bastah.co with the sign-in codes, so shoppers marking campaigns as spam can send the codes to spam too.
      Before big campaigns: verify `news.bastah.co` in Resend (its DKIM, SPF and DMARC records), then set
      `STORE_EMAIL_DOMAIN=news.bastah.co`. Set before it is verified, every one of those emails is refused.
- [ ] **`DIWAN_SETUP_KEY`: take it out** once the first Diwan owner has signed in. It is only for making that owner, and on
      an empty database it would let whoever has it make one again.
- [ ] **`DATABASE_MUST_HAVE_DATA=on`** once the first real store exists: a server whose database comes up empty then
      stays closed instead of opening as a new Bastah (docs/restore.md).
- [ ] **Connect with Instagram:** `META_APP_ID`, `META_APP_SECRET`, `META_LOGIN_CONFIG_ID` (the read-only configuration
      that asks for `instagram_basic` only). Details in "Instagram import" below.
- [ ] **Own domains:** `CUSTOM_DOMAIN_TARGET=connect.bastah.co`, `CLOUDFLARE_ZONE_ID` and `CLOUDFLARE_API_TOKEN`, after the
      Cloudflare steps in "Custom domains". Until all three are set, no domain can be connected and the card says so.
- [ ] After changing the `.env`, make the app's container again on the version that is running (a plain restart keeps the
      old values, and `docker compose up -d` alone may start another version, the server's own copy of `latest`):
      `IMAGE_TAG=$(docker inspect -f '{{.Config.Image}}' dukkan-jo | sed 's/.*://') docker compose up -d --no-build app`

## 2. Search engines (the owner's accounts)

- [ ] Google Search Console: add bastah.co (DNS check), submit `https://bastah.co/sitemap.xml`.
- [ ] Bing Webmaster Tools: import from Search Console, or add the site and submit the sitemap.
- [ ] **Brave Search:** send `https://bastah.co` at https://search.brave.com/submit-url, once the site is open to search
      engines. Claude's web search seems to use Brave (reported in March 2025).
- [ ] **A sitemap for each store** (owner, 29 Dec 2026), as Shopify's stores have: `/<store>/sitemap.xml` with that store's
      own address, products, pages and categories only, so its merchant can give it to Google and be found faster. Close to
      the launch: search engines are closed until then. It never names another store, and `/sitemap.xml` and
      `/robots.txt` never lead to it (that would list the stores again). A store that is closed, paused or suspended
      answers 404. To settle when building: how a merchant proves to Google that the store is his (his own tag in its pages).
- [ ] Check the Rich Results test on the home page (Organization, FAQPage) and on one product address (`/<store>?p=<id>`).
- [ ] Bastah's logo beside its connection in Claude: Claude shows the icon Google holds for bastah.co, and Google holds none
      while the site is closed to it (checked 29 Dec 2026). Some days after opening to search engines,
      `https://www.google.com/s2/favicons?domain=bastah.co&sz=128` should show the logo, then Claude does too.
- [ ] After a week: look at "Pages" in Search Console for 404s and "Duplicate without canonical".

- [ ] Analytics for Bastah's own website (not the stores' Google Analytics): choose a tool (privacy-friendly, no cookie banner needed if possible) and add it at launch.
- [ ] **Make the name Bastah ours in search** (SEO list, problem 7, owner, 1 Jan 2027). The App Store has two other apps called
      "Bastah", both for people selling their goods, and one search answered "Bastah" with a company from the UAE. bastah.co
      came up in none of 16 searches in Arabic and English, which is normal while the site is closed; Shopify, Zid, Salla,
      ShopGo, Zegashop, Shoplazza, Hostinger and OpenSooq came up instead.
      - Open Bastah's Instagram and LinkedIn pages, with the same sentence on both and everywhere else Bastah is listed:
        "Bastah (بسطة), online store builder for merchants in Jordan, bastah.co".
      - Ask Jordanian directories and news sites to list Bastah, with that sentence (the free link and listing work of the QA
        report, section 07: directories, listings, profiles).
      - Ask the first merchants to mention Bastah.
      - About a month after launch, do the searches again, and ask the AI assistants about Bastah again.

## 3. Content that waits for the owner

- [ ] **Bastah's Instagram link** (owner, 29 Dec 2026: later): the website's footer shows the Instagram icon, but it can't be
      pressed until its address is in `components/siteContent.ts` (`social`, `instagram`). The WhatsApp icon beside it opens the
      number set in Diwan > Platform settings > Support contact, and needs one there.
- [ ] **Unfinished notes on About and Contact** (SEO list, problem 15, owner, 2 Jan 2027: later). Visitors can read both today:
      - About says "Founder story and photos: Content to come from Bastah". The owner gives the story and the photos, in Arabic and
        English, and the developer puts them in (`components/site/aboutContent.ts`, `components/site/about.tsx`).
      - Contact says the phone number is "To confirm". It goes by itself once a phone or WhatsApp number is set in Diwan >
        Platform settings > Support contact.
      - If the story is not ready when Bastah opens, hide its line until it is.
- [ ] **Later: the commercial registration papers, so codes by WhatsApp can be added** (owner, 1 Jan 2027). They come before the
      WhatsApp codes steps in section 1:
      1. Have the commercial registration papers ready, with the business's legal name on them.
      2. Use them for Meta's business verification. Check Meta's own list of accepted documents first.
      3. Then follow section 1: the real WhatsApp account and number, the payment method, and the template in Arabic and English.
      - **Check with Meta before paying for anything:** Vonage, a WhatsApp provider, says a code template also needs a daily limit
        of 2,000+ conversations started by the business on that number (its help page of 7 Sep 2026). Meta's page on these
        templates doesn't say so. On 1 Jan 2027 Meta's test account refused to make one: "does not have permission to create
        message template", with no reason.
- [ ] **Idea for the terms and privacy pages (owner, 29 Dec 2026): do them the way Cidea does.** The owner knows
      what is meant: ask him when this is started. The text is Bastah's own.
- [ ] Privacy policy and terms (/privacy, /terms) are a starting version: have them checked by a lawyer before launch.
- [ ] **Usage policy (/usage-policy): a lawyer checks the two lists of goods** ("Not for sale" and "Not without a licence",
      `components/usagePolicyContent.ts`). They are a draft of 1 Jan 2027: examples, with no law named.
      Open points in the privacy policy, for the owner and the lawyer to decide (components/legalContent.ts):
      - It says staff access is limited by role. Diwan has no roles today: every staff member can see and do
        everything. Change the sentence, or add roles.
      - It does not mention the shopper account: one account for each email, shared by all stores on Bastah,
        made with the first order that has it (name, mobile), and its sign-in cookie (bastah-shopper).
      - It says the browser keeps a light or dark choice. That choice no longer exists.
- [ ] Staff-typed Diwan text that still says Dukkan (for example the "Store rules" page summary): staff fix it in
      Diwan > Pages, and check the other staff-written text on the live server (owner, 17 Dec 2026).

## Sign in with Google (owner, 16 Dec 2026)

- [ ] The «المتابعة باستخدام Google» button on sign-in/sign-up is shown but only says "coming soon" (components/SignupForm.tsx).
      Build Google sign-in (Google Cloud OAuth client, keys on the server from whoever runs it), with its keys in docker-compose.yml too. No Diwan switch (owner, 29 Dec 2026: only those in `DIWAN_SWITCHES`).

## Instagram import (owner, 16 Dec 2026)

- [ ] **What merchants see on Meta's permission screen** is the Meta app's own name and icon, never the owner's
      Facebook or Instagram profile. Before launch, in developers.facebook.com > the app > App settings > Basic: set
      Display name to «Bastah» / Bastah (today "Bastah Acc"), upload the Bastah app icon (1024×1024,
      `public/icon-512.png` scaled up or the brand kit's icon), and fill Privacy Policy URL, Terms of Service URL, User
      data deletion (the privacy page, or a page with the steps: there is none yet) and Category. Rename the business portfolio
      from "Bastah Test" to the company's legal name too: business verification shows it.

- [ ] "Connect with Instagram" is built (16 Dec 2026: `app/api/instagram/connect` and `/callback`,
      `server/instagramLogin.ts`, Unified login / Facebook Login for Business). For the live server (Zaid):
      - in Meta, check the configuration asks for `instagram_basic` ONLY (profile and posts): never messages, comments,
        publishing or ads, so Bastah can never read a merchant's chats.
      - set the server's environment variables `META_APP_ID`, `META_APP_SECRET` (secret: never in git or a log) and
        `META_LOGIN_CONFIG_ID` (the configuration with `instagram_basic` only); docker-compose.yml passes them to the app.
        Missing any of the three: the button shows switched off («غير متاح الآن»).
      - register `https://bastah.co/api/instagram/callback` (exactly that, https) in the Meta app's redirect URLs
        (Facebook Login for Business > Settings > Valid OAuth Redirect URIs, and the Instagram API setup's "Redirect URL"),
        and remove the `http://localhost:3001/...` test address there before launch.
- [ ] Meta business verification of Bastah's business portfolio, then App Review for `instagram_basic` (advanced access),
      so merchants who are not testers of the app can connect. Then the comparison table on the pricing page shows the
      import: in `components/site/planCompare.ts`, `instagram` gets its group instead of `leftOut`.
- [ ] Remove the guest Instagram button check (`app/api/instagram/guest`, `igGuestCall` in `app/api/instagram/guard.ts`,
      the guest parts of `components/InstagramImport.tsx`) together with "Continue without an account".

## Meta: check every API just before launch (owner, 29 Dec 2026)

Bastah uses Meta for two things: Instagram import and WhatsApp codes. Their setup steps are above; this is the last check
that they work on the live server.

- [ ] **The version:** the Graph API versions the code asks for are not retired and won't be soon (developers.facebook.com >
      Graph API > Changelog). On 29 Dec 2026: WhatsApp v21.0 (`server/whatsapp.ts`, much older than the other: raise it
      first), Instagram v27.0 (`server/instagram.ts`, `server/instagramLogin.ts`).
- [ ] **The keys:** `META_APP_ID`, `META_APP_SECRET`, `META_LOGIN_CONFIG_ID`, `WHATSAPP_TOKEN`, `WHATSAPP_PHONE_ID` and
      `WHATSAPP_CODE_TEMPLATE` are in the server's `.env` and reach the app. The WhatsApp token is a permanent one.
- [ ] **The app:** Live, not Development; the business verified; `instagram_basic` approved with advanced access.
- [ ] **Try Instagram import** with an account that has no role in the Meta app: connect, bring in a few posts, disconnect.
- [ ] **Try a WhatsApp code** on one of our own phones, in Arabic and in English. Until this passes, WhatsApp stays
      "Coming soon" and codes go by email.

## Custom domains: «اربط نطاقك الخاص» (owner, 15-16 and 30 Dec 2026)

Built in the app: the Store link page's card (components/CustomDomainCard.tsx), its route (app/api/shop/domain), the DNS
check (server/customDomains.ts, DNS only, never HTTP), the certificates (server/domainCertificates.ts, Cloudflare for
SaaS), the store opening at its domain (middleware.ts), the tables store_domains and domain_certificates
(server/schema.ts) and Diwan's switch (Settings > "Connect your own domain", `custom_domains`, on from the start). The
merchant types example.com (www.example.com is kept as example.com) and adds at his registrar

| Type | Name | Value |
|---|---|---|
| CNAME | www | `<token>.<CUSTOM_DOMAIN_TARGET>` |

then forwards example.com to https://www.example.com where he bought it. The store opens at www.example.com. A sub-name
(shop.example.com) has only `CNAME shop → <token>.<target>` and opens at itself. Cloudflare takes a root domain's A record
only on its Enterprise plan, which is why www opens the store.

**Whose domain it is** (owner, 30 Dec 2026): the token is new and random for every connection, so the DNS itself says which
store the domain is for. Pointing at the shared address, or at `CUSTOM_DOMAIN_TARGET` itself, shows nothing. When DNS
answers that there is no CNAME (Cloudflare's proxy hides it), the merchant can ask for a one-time code and add
`TXT _bastah.<domain>` = `bastah-verify=<code>` (7 days). When another store had the domain, it moves to the one the DNS
names, both stores' logs say so and the old store is told (bell and email). A DNS question that got no answer changes
nothing. Domains connected before this (status "update") must change their record. The root is found with the Public
Suffix List (package `tldts-icann`: keep it current, it carries the list).

**What happens by itself**, every minute: a domain that passed is added at Cloudflare as a custom hostname, becomes
"Working" once Cloudflare says the host and its certificate are active, and is removed there when its store removes or
changes it. Each connected domain's DNS is looked at once a day; one that stopped naming its store stops opening it, is
looked at every 10 minutes for 3 days in case it comes back, and then loses its certificate.

**What opens at a merchant's domain**: his store, its own calls and its files. Never the dashboard, Diwan, sign-in or another store.
A shopper's account is one for every store on Bastah, so it opens at bastah.co: a merchant can point his domain
elsewhere any day, and no sign-in may be left behind on it. The store's pages name the domain as their one address
(canonical), at bastah.co/<store> too.

Set up once, in this order, by whoever has the server and Cloudflare:

- [ ] Cloudflare, bastah.co > SSL/TLS > **Custom Hostnames**: turn on Cloudflare for SaaS. 100 hostnames are included, each one
      more is billed ($0.10, checked 30 Dec 2026).
- [ ] Cloudflare, bastah.co > DNS: `connect` and `*.connect`, both reaching the app the same way bastah.co does (through the
      tunnel: CNAME to the tunnel's own name), both **proxied**. Changing the name later means every connected merchant
      changes his record, so pick it once.
- [ ] Custom Hostnames > **Fallback origin**: `connect.bastah.co`. Wait until it says Active.
- [ ] The **tunnel** must hand every host name to the app, not only bastah.co: visitors arrive with the merchant's name as
      Host. Its last (catch-all) rule becomes the app's own service, instead of a 404. Cloudflare's docs don't say
      that a tunnel can be the fallback origin: test it with one domain before any merchant uses it.
- [ ] Cloudflare > API tokens: the token in `CLOUDFLARE_API_TOKEN` needs, on the bastah.co zone only, **SSL and Certificates:
      Edit** and Cache Purge: Purge (removed pictures leave Cloudflare's cache with the same token).
- [ ] On the server: `CUSTOM_DOMAIN_TARGET`, `CLOUDFLARE_ZONE_ID`, `CLOUDFLARE_API_TOKEN` in the `.env`, then make the app's
      container again (section 1). Leave `CUSTOM_DOMAIN_IP` empty: it is only for a server with a public address and
      certificates of its own; then root domains get an A record and open the store themselves, and nothing here asks
      Cloudflare.
- [ ] Connect one domain of ours to a test store and watch it become "Working": open it at www, buy something, open a product link.
- [ ] Then say it everywhere: `soon: true` goes from the domain's line in `components/site/pricingContent.ts` (the card and the
      comparison table both read it), and `public/llms.txt`,
      `components/skillGuide.ts` and `components/site/faqContent.ts` name own domains with their plan.

## 4. Later improvements (not needed for launch)

- [ ] Pages still missing from the QA launch checklist: help pages, one honest comparison page, and a public page per
      theme (today a theme is only a preview at /store?theme=, which robots.txt keeps closed).

- [ ] An English /en/signup drawn on the server (today it answers 404 and /signup arrives in Arabic), and `lang="en"
      dir="ltr"` on the `<html>` tag of the /en pages (their content already arrives in English).
- [ ] Readable product addresses (/store/product-name instead of ?p=).
- [ ] **"Translate for me" button** (owner, 2 Jan 2027: later), for stores in Arabic and English: beside a product's name and
      description, it writes the other language with Google's Cloud Translation. The product already keeps both languages
      (`components/productWords.ts`).
      - It is only a first draft: the merchant reads it, corrects it and saves. Nothing is translated or published by itself, as
        a wrong size or material costs the merchant returns. Bastah's own pages don't use it: their words are written by hand.
      - Cost (Google's price page, 2 Jan 2027): the first 500,000 characters a month are free, for all stores together, then $20
        a million; spaces count too. At a guess of 300 characters a product, not measured, that is about 1,600 products a month
        for free.
      - A monthly limit for each store, and a spending limit for all of Bastah, so nobody can run up the bill.
      - It needs a Google Cloud account with billing and its key on the server. The privacy policy then names Google for it.

- [ ] Later, decided 17 Dec 2026 (owner): a "Messages" page in the dashboard for contact-form messages (they go to the bell
      and his email until then); a full cart page as one more "Cart design" choice; uploading a video file for the main cover (links only until
      storage is decided; a page's background video can be uploaded, Launch and up); ordering many kinds at once (when there are wholesale merchants); pre-orders; a country/currency
      picker (when stores can sell outside Jordan).
- [ ] Hide the "Continue without an account" button (kept for testing, owner decision 4 Dec) and make middleware ignore the `bastah-guest` cookie (components/guest.ts), so signed-out visitors always go to sign-in. The website's words that mention it go too, in Arabic and English
      (`components/site/contactContent.ts`, `components/site/questions.ts`).
      - **All on the same day** (SEO list, problem 17, owner, 2 Jan 2027: later): or visitors look for a button that isn't there.
        The words are in "Can I try Bastah before signing up?" (the questions, Marketing and Store design pages) and in the
        Contact page's description for search engines. The SEO list's new words: "Open the demo".
      - **Decide first what the demo opens.** Without that cookie, `/demo` sends a signed-out visitor to sign-up
        (`middleware.ts`), so "Open the demo" would not be true. Either the demo dashboard stays open to everyone, or these words
        and the links "Try the demo" and "Open the demo dashboard" (`components/siteContent.ts`) lead to the demo store
        (`/store?theme=mada`), which opens without an account.

## Orders and customer data (owner, 10 Dec 2026)

The privacy policy (components/legalContent.ts, "How long we keep it") promises these. Build them before launch, and
check the periods with a lawyer under Jordan's Personal Data Protection Law (2023) and the tax rules for keeping records.

- [ ] **Erase customers' personal details 3 years after the order** (name, email, phone, address), and sooner when a customer
      asks. Keep the order's items, amounts and date so reports still add up.
- [ ] **Closing a store:** the merchant can download all their orders in one file first. We keep the data 90 days in case
      they come back, then delete it, except what the law requires us to keep. Tell them this before they close.
      Today only the request is built (a reason, an emailed code, then staff close it by hand).

## Security test before launch (owner, 19 Dec 2026)
- [ ] **Outside attack test with OpenHack** (github.com/openhackai/openhack): one pentest of a test copy of Bastah before
      it goes live, to catch what code reviews can't see (server settings, live sign-in, checkout and payment pages).
      Needs: WSL with Ubuntu (no Windows build yet), Docker Desktop, and an OpenAI, Morph or OpenRouter key (paid per
      use; a Claude Code login only runs its code scan, not the pentest). Target: localhost or a staging copy with a
      test merchant and test store. Never the live site or anything on Railway without Zaid's OK: those servers are his.

## Subscription instead of a commission (owner, 22 Dec 2026)
- [ ] **How merchants pay their plan.** The plans (9.99, 19.99 and 39.99 JOD a month), their limits, the free start and
      what happens when a plan isn't paid are built. A merchant pays by CliQ on `/settings/plan`
      and staff confirm the transfer in Diwan. **Before launch, an owner fills in Bastah's CliQ name and account holder in
      Diwan's settings**: until then the page takes no payment and says it opens there soon. Later: card payment.
- [ ] **Paid themes are bought by CliQ too** (the theme store's checkout, confirmed by staff in Diwan > Payments): the same
      CliQ name opens them. Until it is filled in, and while CliQ is switched off in Diwan's ways to pay, only free themes
      can be taken.
- [ ] A database made before 22 Dec 2026 still holds the old commission tables, unused, until it is reset.
- [ ] **The terms' section "What you pay Bastah" is not finished.** It says how plans and paid themes are paid and what happens
      when a plan ends. The owner still decides, and a lawyer checks: whether a payment is ever given back, how a merchant
      cancels, and how long before a price change merchants are told.
- [ ] **Sales tax on the subscription and a Bastah tax invoice for each payment:** decide with the accountant.

## Website promises the app doesn't keep yet (checked 23 Dec 2026)
- [ ] **Keep a record of each merchant's acceptance of the terms** (owner, 1 Jan 2027). The terms ("Law and courts",
      `components/legalContent.ts`) say Bastah keeps the version, date and time of it. Nothing saves that today: build it
      before the first real merchant signs up, for the email and the Google sign-up alike.
- [ ] **Build each one or change its words, in Arabic and English:** Visa and Apple Pay, instant
      digital delivery, serial number tracking, ad management, "within a day", "Arrives today" and "Expected by 6 PM".
      In `components/siteContent.ts`, `components/LiveCards.tsx`, and paymentsContent, industriesContent, marketingContent,
      shippingContent and faqContent in `components/site/`. #71 changes only the payments words of the landing page.
- [ ] **Loyalty rewards** («مكافآت ولاء», owner, 30 Dec 2026): not built yet. The website used to offer them to beauty stores;
      those words are gone (#100), so nothing public promises them now. Mention them again only once they work.
      - Decide first: how a customer earns (by amount or by order), what he gets (a discount, free delivery or a product),
        whether rewards expire, what a cancelled or returned order takes back, and which plans have them.
      - Once they are on, say so in Arabic and English on the website, in pricing, the FAQ, `public/llms.txt` and the skill guide.
- [ ] **Exporting coupons:** the Marketing page shows "Export coupons" in its picture of the coupons (`components/site/marketingContent.ts`), but the
      Discounts page has no export.
- [ ] **"Payments and inventory in one report"** (`components/site/marketingContent.ts`): they are two separate reports and two
      separate report files.
- [ ] **Perfume size on the card:** the Perfumes page says each card shows "notes and size" (`components/site/industriesContent.ts`).
      The notes show (the product's short description, once "Short line under the name" is switched on in the designer); the size does not.
- [ ] **"Track every order from pickup to the doorstep"** («تتبّع كل طلب من الاستلام حتى باب البيت»): there is no live tracking. The
      merchant arranges the delivery with Bastah Ship by phone or WhatsApp and marks the order himself (owner, 29 Dec 2026). The same promise: "Your customer knows where the order is at every step"
      (`components/siteContent.ts`, `components/site/shippingContent.ts`).
- [ ] **"Flat price per order" for Bastah Ship** («سعر ثابت لكل طلب»): each delivery speed has its own price since 22 Dec 2026
      (`components/siteContent.ts` in four places, `components/site/shippingContent.ts`, `components/site/industriesContent.ts`).

## Bastah in Claude, ChatGPT and Perplexity (owner, 27 Dec 2026; ChatGPT and Perplexity 1 Jan 2027)
On for everyone since 28 Dec 2026 (owner): there is no switch for it in Diwan. Which plans have it is in Diwan's Plans card.
- [ ] **Anthropic's answer** about using the Claude name and logo (the owner emailed marketing@anthropic.com on 27 Dec
      2026). The website already shows Claude's icon (owner): in the chat on `/solutions/claude`, on the landing page's
      button, on Connect Apps and on the Allow page. If the site opens to the public before they say yes, set `SHOW_CLAUDE_ICON` to false in
      `components/claudeConnect.ts`: it then goes from all of them, and from the page's title and choices.
- [ ] **The names and marks of ChatGPT and Perplexity** are shown without having asked OpenAI and Perplexity: on
      `/solutions/claude`, on the landing page's button, on Connect Apps and on the Allow page. Before the site opens to the public, read each company's brand
      rules and ask if they want it. They have no switch: `SHOW_CLAUDE_ICON` is for Claude's only (`components/aiApps.ts` has the marks).
- [ ] **The privacy wording:** a lawyer looks at the line about AI apps in "Who else sees it" (`components/legalContent.ts`),
      in Arabic and English.
- [ ] **Test it in the real Claude** at https://bastah.co/api/mcp (Claude reaches only a public https address): add it, sign
      in, press Allow, ask about orders, products and a report, then disconnect. Do the same in Claude Code, and once with
      the prompt the website's button copies. Check that the steps in `/SKILL.md` still match Claude's own menus. Then remove Bastah inside
      Claude and check that it leaves the list on Connect Apps.
- [ ] **Test it in the real ChatGPT** before announcing it, with an account on Business, Enterprise or Edu, on the web. Nobody has tried it there yet.
      Follow the steps on `/apps/chatgpt` word by word: add https://bastah.co/api/mcp, sign in, press Allow, ask about
      orders, products and a report. Check that the Allow page shows ChatGPT's name and mark, that it stays connected after an hour and the next
      day, and that the buttons have the names our steps give. Then disconnect it in Bastah, and check that ChatGPT can't read any more and that Claude still can.
- [ ] **Test it in the real Perplexity** before announcing it, the same way, with the steps on `/apps/perplexity`. Nobody has tried it there yet. Write down which
      plan the account has: Perplexity's page names none, so the website promises none. Once more with a company's account
      (enterprise.perplexity.ai), which has a sign-in address of its own.
- [ ] **Read the two companies' help pages again** on that day (the links are in `components/aiApps.ts`): if a step, a plan or a
      sign-in address changed, change it there. `public/llms.txt` has ChatGPT's plans by hand.
- [ ] **Bastah's icon inside Claude:** the server sends it (`server/connect/rpc.ts`), but Claude takes a connector's icon from
      the site's own as Google has it, so it may show a globe until Google has read the site. Check it some days after
      `SEARCH_INDEXING=on`.
- [ ] **The chat on `/solutions/claude`** shows the Haqiba theme's bags, made by AI in Canva: check the plan used allows
      commercial use (`public/demo/haqiba/SOURCES.md`).
- [ ] **Diwan in Claude** (off until turned on in Diwan > Settings; the privacy page says what it reads, under "Who else
      sees it"). Turn it on and test it in the real
      Claude at https://bastah.co/api/diwan/mcp: add it, type your password and press Allow, ask each kind of question,
      look at the staff log, then disconnect.
- [ ] **Submit Bastah to Claude's connectors directory** after that test.
- [ ] **One blog post** on the day the site opens, in Arabic and English.

## Google Analytics in stores (owner, 29 Dec 2026)
On for Launch and Growth (Diwan's Plans card says which plans); Diwan > Settings > "Google Analytics in stores" turns it off for every store.
- [ ] **Before launch, a lawyer says whether visitors in Jordan must be asked first.** The owner chose (29 Dec 2026) to ask only
      in Europe and the UK, as Shopify's stores do. Jordan's Personal Data Protection Law (No. 24 of 2023) may want permission
      too. If so: `ASKS_ALL` in `components/storefront/consent.ts` (`analytics: true`, and `advertising: true` for Meta Pixel) asks everyone again.
- [ ] **Cloudflare tells the site the visitor's country:** Network > IP Geolocation is on for bastah.co. Without it every
      visitor is asked. Open a store with Google Analytics from Jordan: no cookie notice shows.
- [ ] **A lawyer looks at the wording**, in Arabic and English: the notice in the store
      (`components/storefront/ConsentNotice.tsx`), the Google lines in Bastah's privacy policy ("How we use it", "Who else
      sees it" and "Cookies and your browser" in `components/legalContent.ts`), and the paragraph in the stores' own
      starting privacy policy (`components/diwan/platformSettings.ts`). Ask too about the bar in Europe and the UK: it has
      "Accept" and "Modify", no "Decline", and the switches under "Modify" start on. The rules there (GDPR, UK GDPR) do not
      take a box ticked beforehand as a yes, and want refusing to be as easy as accepting. Ask whether a store may ask again a day after a no (`ASK_AGAIN_MS` in
      `components/storefront/consent.ts`), and what is needed for visitors under 18 and for data that goes to Google
      outside Jordan.
- [ ] **Merchants who already wrote their own privacy page** add the paragraph about Google themselves.
- [ ] **Test it with a real Google Analytics account** on bastah.co: save its ID, press Accept in the store, and place an order
      with Google's Realtime report open. page_view, view_item, add_to_cart, begin_checkout and one purchase must come, with
      the store's address and none of the customer's details. Try it in Safari on an iPhone and in Firefox too.
- [ ] **Check the steps** on the Google Analytics page (`components/GoogleAnalyticsForm.tsx`) against Google's own menus.

## Meta Pixel in stores (owner, 28 Dec 2026)
On for Launch and Growth (Diwan's Plans card). Diwan > Settings > Meta Pixel stops it in every store at once.
- [ ] **Before launch, a lawyer says whether visitors in Jordan must be asked before Meta gets their visit.** The owner chose
      (29 Dec 2026) to ask only in Europe and the UK, as for Google Analytics. It is advertising, so the answer may differ from
      Google's. If they must: `advertising: true` in `ASKS_ALL` (`components/storefront/consent.ts`), and the texts that say who is asked.
- [ ] **A lawyer looks at the wording**, in Arabic and English: the notice in the store
      (`components/storefront/ConsentNotice.tsx`), the Meta lines in Bastah's privacy policy ("How we use it", "Who else
      sees it" and "Cookies and your browser" in `components/legalContent.ts`), and the paragraph in the stores' own
      starting privacy policy (`components/diwan/platformSettings.ts`). Ask too whether a store may ask again a day after a no, for advertising too, and the same about the bar as for Google
      Analytics above (switches that start on, no "Decline"), as Meta Pixel is for advertising, and whether it is enough
      under Jordan's Personal Data Protection Law, and for visitors under 18.
- [ ] **A policy a merchant wrote himself**, or kept from before 13 Dec, doesn't get the paragraph about Meta: his Meta
      Pixel page tells him to add it.
- [ ] **Test it with a real Pixel** on bastah.co: save its ID, press Accept in the store, and place an order while Meta's
      Events Manager > Test events is open. PageView, ViewContent, AddToCart, InitiateCheckout and one Purchase must come, each
      with the store's address and none of the customer's details. Until now it was tested with Meta's real script but a made-up
      Pixel, and nothing was sent. Look at the amounts too: Meta's script warns that JOD is not on its own short list of
      currencies (its ad accounts do support JOD), so check that Events Manager shows the orders in dinars.
- [ ] **Turn on "automatic advanced matching"** for that Pixel in Events Manager and place another order: no name, phone or
      email may show in the event (the script runs in an empty frame with nothing to read).
- [ ] **Check the four steps** on Connect Apps > Meta Pixel against Events Manager's own menus (`components/MetaPixelForm.tsx`).

## Return requests (owner, 22 Dec 2026)
- [ ] **Check the starting values:** customers can ask from every store, for 7 days after delivery, until a merchant
      chooses his own (fixed in the code: `components/returnRules.ts` `RETURNS_START`).
- [ ] **Try a return on the live site** without an account: once from the link in the "delivered" email, once with the code
      sent to the order's email.
- [ ] **Later:** exchanges, collecting the product with Bastah Ship, and codes by SMS for older orders without an email.

## Stores' sales tax rates (owner, 19 Dec 2026)
- [ ] **Confirm the stores' sales tax (VAT) rates with the accountant.** `SALES_TAX` in `components/diwan/platformSettings.ts` holds the
      rates a store registered for sales tax picks for its products and the standard one (sample: 16% standard, with
      10, 8, 5, 4, 2, 1 and 0%). Prices are tax-included. Each order line keeps the rate it
      was sold at, so set them right before stores start selling.

## Closed months for reports (owner, 20 Dec 2026)
- [ ] **Closed months:** the first report opened after a long time can be slow (it closes every month back to the store's
      first).

## Free themes on the website's Themes page (SEO list, problem 26, owner, 2 Jan 2027)
- [ ] **Show that most themes are free.** `/solutions/themes` shows prices for two themes only, both paid (Lamma 39 JOD, Misk
      19.99 JOD), and says "Buy one". Yet the pricing page says every plan has free themes, and the industry pages show many
      (checked 2 Jan 2027: 26 of the theme store's 28 are free in `components/themePrices.ts`). For the developer, in Arabic and
      English:
      - Add the free themes to the page, or one line with a link to them (the industry pages, `/industries`, already show them).
      - Change the words that only speak of buying: the line under the title and the page's description for search engines
        (`components/site/themesContent.ts`).
