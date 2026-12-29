import { latin, plainAmount } from "../digits";
import { cleanEmail, cleanLine, cleanLines, cleanMoney, noLongDash, visibleLength } from "../safe";
import { cleanPlans, PLANS_DEFAULT, type PlansSetting } from "../plans";
import { cleanPlanCliq, PLAN_CLIQ_DEFAULT, type PlanCliq } from "../planPay";
import { returnsBoth, type ReturnDays } from "../returnsPromise";
import { isObj } from "../isObj";

/* The platform settings Diwan can change (platform_settings rows), their starting values and the rules each value must pass.
   Plain TypeScript with no browser APIs: the settings route runs the same clean functions on every value it is sent, and the
   settings page uses the types and the starting values. A clean function gives null when the value can't be used. */

/* Bastah takes no PayPal (removed 2026-11-16): a saved setting that still has it is read without it */
export const PAY_METHODS = ["cod", "cliq", "card"] as const;
export type PayMethod = (typeof PAY_METHODS)[number];
/* note: the line shown under the way to pay at checkout, in English and Arabic (either may be empty; components/platformPublic.ts
   noteFor shows the other language when the visitor's is empty) */
export type PaymentMethods = Record<PayMethod, { on: boolean; note: Bi }>;
export type Bi = { en: string; ar: string };
/* Bastah Ship, Bastah's own delivery service: its standard price per order (also what a store's customer pays for delivery), the
   cities it picks up from, the short line under the price, the points listed beside it and its delivery speeds (`levels`).
   `former`: the names its cities had before Diwan renamed them (kept by the server, never edited: formerAfter) */
export type BastahShip = { price: number; cities: Bi[]; policy: Bi; features: Bi[]; levels: ShipLevels; rules: DeliveryRules; former?: FormerCity[] };
/* A name (English or Arabic) a city of Bastah Ship's list had before it was renamed, and the English name of that city
   now. A store keeps its pickup city as the merchant saved it (his setup, shops.pickup_city), so a renamed city must
   still be found under its old name (shipCityOf), or every store there would read "no longer picks up from" it. */
export type FormerCity = { name: string; en: string };
/* the most former names kept (the oldest go first) */
const FORMER_MAX = 120;

/* Free delivery and speeds, for every store (owner, 14 Dec 2026: "all those details should be changeable"; "own
   courier speeds optional, they fill them as they want, Bastah Ship adjustable from Diwan"). Kept with Bastah Ship's
   setting because its page edits the speeds; the own-courier part is for stores that deliver with their own courier.
   With Bastah Ship a free delivery order always goes at the standard speed (owner, 22 Dec 2026): nothing to set.
   - freeChoice: a merchant with his own courier chooses which of his options his free delivery covers (the Delivery
     page). Off: freeDefault holds for every store, whatever he chose (his choice is kept for when it is on again).
   - freeDefault.own: whether free delivery covers those options for a store that has not chosen. Starts at no.
   - ownSpeeds: a merchant with his own courier may add his own delivery options (a name, a price and a time he writes,
     each switched on or off; safeOrder OwnSpeed). Off: his checkout offers his one fee, as before, and the server
     refuses any other option (his options stay saved for when it is on again).
   - ownMax: the most of those options one store's checkout offers (1 to LIMITS.ownSpeedsMax).
   SAMPLE values, not decided: staff change them in Diwan > Bastah Ship > Settings (safeOrder freeKeys, ownSpeeds). */
export type DeliveryRules = { freeChoice: boolean; freeDefault: { own: boolean }; ownSpeeds: boolean; ownMax: number };
const RULES_DEFAULTS: DeliveryRules = { freeChoice: true, freeDefault: { own: false }, ownSpeeds: true, ownMax: 4 };

/* Bastah Ship's delivery speeds (spec 13 Dec 2026, docs/ship-options-spec.md): standard (the price above, every city it
   serves, always on), express and same day. Bastah's team switches each faster one on or off and sets its price, the time
   the customer reads and the cities it runs in (English names from `cities`; null: every city Bastah Ship serves). Same
   day also has a cut-off: the hour (Jordan time, 1-23) after which it is not offered that day. Every
   store with Bastah Ship offers the ones that are on (a merchant can't switch one off); the customer picks at checkout
   and the server prices it from here (components/safeOrder.ts shipSpeeds). Not decided yet (owner): every value is a
   sample staff change in Diwan. */
export const SHIP_LEVELS = ["standard", "express", "sameDay"] as const;
export type ShipLevel = (typeof SHIP_LEVELS)[number];
/** The faster speeds, the ones Diwan switches on */
export const FAST_LEVELS = ["express", "sameDay"] as const satisfies readonly ShipLevel[];
export type FastLevel = (typeof FAST_LEVELS)[number];
export type ShipSpeed = { on: boolean; price: number; time: Bi; cities: string[] | null };
/* `on`: the speed choice as a whole (owner rule, 13 Dec 2026: every option can be switched off in Diwan). Off: no
   merchant sees the speeds and no customer can pick one; Bastah Ship is its one standard price, exactly as before. */
export type ShipLevels = { on: boolean; standard: { time: Bi }; express: ShipSpeed; sameDay: ShipSpeed & { cutoff: number } };
/** Each speed's name, as the merchant, the customer and Diwan read it */
export const LEVEL_NAMES: Record<ShipLevel, Bi> = {
  standard: { en: "Standard", ar: "عادي" },
  express: { en: "Express", ar: "سريع" },
  sameDay: { en: "Same day", ar: "في نفس اليوم" },
};
/* SAMPLE values, not decided (owner, 13 Dec 2026): standard in 2-3 working days; express 4.000 JOD next day in every city
   Bastah Ship serves; same day 6.000 JOD in Amman for orders before 1 pm, off until staff turn it on */
const LEVEL_DEFAULTS: ShipLevels = {
  on: true,
  standard: { time: { en: "in 2 to 3 working days", ar: "خلال 2 إلى 3 أيام عمل" } },
  express: { on: true, price: 4, time: { en: "next day", ar: "في اليوم التالي" }, cities: null },
  sameDay: { on: false, price: 6, time: { en: "today, for orders before 1 pm", ar: "اليوم، للطلبات قبل 1 ظهرًا" }, cities: ["Amman"], cutoff: 13 },
};
type LegalTemplate = { title: Bi; body: Bi };
/* The return, terms and privacy pages a new store starts with (the merchant edits his own copy) */
export const LEGAL_PAGES = ["returns", "terms", "privacy"] as const;
export type LegalPage = (typeof LEGAL_PAGES)[number];
export type StoreLegalTemplates = Record<LegalPage, LegalTemplate>;
/* How a merchant reaches Bastah's own support team: shown on the suspended-store page and the website's contact lines.
   An empty field is left out wherever it would be shown. */
export type SupportContact = { phone: string; whatsapp: string; email: string };

/* The Bastah Card (components/bastahCard.ts, server/wallet.ts): the delivered orders each card needs, the same for every
   store (owner, 14 Dec 2026); the Purple card is the start (0). The cards' perks come soon. */
export type CardSettings = { silver: number; gold: number; black: number };
/* Automatic reminders of abandoned carts (Marketing > Automatic reminders, server/storeCarts.ts; owner, 16 Dec 2026:
   automatic only, no button that sends to all): whether any store's reminders go out at all (off: the sweep sends none
   and the merchant's page says they are off). */
type CartReminders = { on: boolean };
/** The limits every store's reminders keep, so no store can use them to flood a mailbox (fixed here, not in Diwan: owner,
    29 Dec 2026):
    - max: the most reminders one cart gets (the merchant picks up to this many steps);
    - gapHours: the least time between two reminders of one cart (the merchant's later steps are never closer);
    - storeDay: the most reminders one store sends in 24 hours;
    - addressDay: the most reminders one email address gets in 24 hours, from all stores together. */
export const CART_REMINDER_LIMITS = { max: 3, gapHours: 24, storeDay: 100, addressDay: 3 };
/** The most order emails one store sends in a day (server/orderNotices.ts): a guard against a store emailing addresses that
    never ordered. Its invoices and the emails its merchant writes keep to it too. Fixed here (owner, 29 Dec 2026). */
export const ORDER_EMAILS_PER_DAY = 200;
/** How many days a link to an invoice opens it, from when its email was sent (owner, 14 Dec 2026) */
export const INVOICE_LINK_DAYS = 90;
/** The most posts read from a merchant's Instagram and shown to pick from, newest first, and so the most one import adds */
export const INSTAGRAM_POSTS = 200;
/* Whether campaign emails count who opened them and who pressed their button: the stores' campaigns (server/campaigns.ts)
   and Bastah's own to merchants (server/merchantCampaigns.ts), one switch for both. Off: new campaigns carry no counting,
   no Opened / Clicked numbers show, and the counting links record nothing. */
type CampaignTracking = { on: boolean };
/** The limit on guessing a store's discount codes (server/couponGuesses.ts): only wrong codes count, and a right code is
    never refused for anyone else's guesses. 10 wrong codes and 2 hours are the owner's numbers (decision #36, 17 Dec
    2026); fixed here, not in Diwan (owner, 29 Dec 2026).
    - visitor: wrong codes one visitor (network address) may type in `blockHours` at one store, counted per store only
      ("count per stores": mobile carriers put many customers behind one address);
    - blockHours: past it, that visitor can't try a code at that store for this many hours;
    - store: wrong codes at one store from every visitor together in 15 minutes, much higher: past it, a visitor's next
      wrong code there blocks him at that store at once (many addresses can't share out the guessing), while right codes
      still go through. */
export const COUPON_GUESS_LIMITS = { visitor: 10, blockHours: 2, store: 300 };

/* How often a store may send campaigns (server/campaigns.ts; "we don't want him to spam his customers"): gapDays: a
   store starts at most one campaign in this many days. 3 is the owner's number (22 Dec 2026: once every 3 days, instead
   of 3 a day). */
export type CampaignLimits = { gapDays: number };
export const CAMPAIGN_LIMIT_DEFAULTS: CampaignLimits = { gapDays: 3 };

/* The "did it arrive?" reminder (server/arrivedReminders.ts; owner, 29 Dec 2026): delivery companies have no link to
   Bastah, so the merchant marks each order delivered himself. An order out for delivery for this many days asks him in his
   bell, once. */
export type ArrivedReminder = { days: number };
export const ARRIVED_REMINDER_DEFAULTS: ArrivedReminder = { days: 3 };

/* Sales tax (VAT) on a store's products (owner, 19 Dec 2026: product prices are tax-included; components/reportFacts.ts):
   - rates: the rates a merchant can choose for a product, in hundredths of a percent (1600 = 16%), each once;
   - standard: the rate a product has while he has chosen none (one of `rates`).
   Only a store registered for sales tax (its invoice settings: taxOn and a tax number) uses them: each order line keeps
   its product's rate when it is sold, so a change here only reaches lines sold after it. Jordan's general rate is 16%,
   with lower rates for some goods: SAMPLE values, to be confirmed with an accountant (owner). */
export type SalesTax = { rates: number[]; standard: number };
export const SALES_TAX_DEFAULTS: SalesTax = { rates: [1600, 1000, 800, 500, 400, 200, 100, 0], standard: 1600 };

export type PlatformSettings = {
  payment_methods: PaymentMethods;
  dukkan_ship: BastahShip;
  store_legal_templates: StoreLegalTemplates;
  support_contact: SupportContact;
  /* how soon Bastah's support team usually answers a ticket, in whole hours (1 to 168, a week): the merchant Support
     page says "We usually reply within N hours." */
  support_reply_hours: number;
  bastah_card: CardSettings;
  campaign_tracking: CampaignTracking;
  campaign_limits: CampaignLimits;
  arrived_reminder: ArrivedReminder;
  sales_tax: SalesTax;
  cart_reminders: CartReminders;
  /* Meta Pixel in stores (owner, 29 Dec 2026). Off: no store asks its visitors about it or sends Meta anything, whatever its
     merchant saved; his ID stays (server/metaPixel.ts) */
  meta_pixel: { on: boolean };
  /* The «كيف سمعت عن بسطة؟» / "How did you hear about Bastah?" pop-up a new merchant gets once, right after he is signed
     in (owner, 15 Dec 2026; components/HeardAbout.tsx). `choices`: the answers he can tap, in order, each with a fixed id
     the answers are counted by (Diwan's funnel page) and its words. An «أخرى» / "Other" choice with a short optional line
     of his own is always last. */
  heard_about: HeardAboutSetting;
  /* whether merchants may get their 2-step sign-in code by WhatsApp to a phone they verified (owner, 15 Dec 2026),
     besides by email. Off: the phone is not offered in Settings or the 2-step ask, turning it on with a phone is refused
     (app/api/auth/totp/setup), and accounts that chose it get their codes by email until it is back on
     (server/twoStep.ts). Needs WhatsApp set up too (server/whatsapp.ts): without it, the phone is not offered whatever
     this says. Starts off, until WhatsApp is set up. */
  two_step_phone: { on: boolean };
  /* the most WhatsApp messages Bastah sends in a day, all stores and accounts together (server/whatsapp.ts
     sendWhatsAppCode counts every one), so nobody can run up the WhatsApp bill by asking for code after code. Past it,
     no message goes out until the day's count comes down: a 2-step code then goes to the account's email instead
     (server/twoStep.ts), as when Meta refuses one. The key keeps its first name (codes were to go by SMS before
     WhatsApp, 15 Dec 2026), so values saved under it and Diwan's activity log stay as they are. Not decided by the
     owner: the starting number is a sample staff change here. */
  sms_daily_cap: { perDay: number };
  /* The Products page's «استيراد من إنستغرام» / "Import from Instagram" (owner, 15 Dec 2026; components/InstagramImport.tsx):
     a merchant pastes his Instagram access token, sees his posts and adds them as hidden products, in one go. Off: the
     button is gone and app/api/instagram refuses every call. */
  instagram_import: { on: boolean };
  /* The Store link page's «اربط نطاقك الخاص» / "Connect your own domain" (owner, 16 Dec 2026; components/CustomDomainCard.tsx):
     a merchant points a domain he already owns at Bastah with a CNAME record. `on`: whether merchants have it at all
     (off: the card is gone and app/api/shop/domain refuses every call with 403 "off"; domains already connected keep
     their rows). Starts on as a SAMPLE, not decided by the owner. */
  custom_domains: { on: boolean };
  /* Google Analytics in merchants' stores (owner, 29 Dec 2026: one switch that turns it off for every store;
     components/googleAnalytics.ts). Off: no store loads Google Analytics or asks about it (server/publicStore.ts)
     and no merchant can turn it on; the IDs they saved are kept for when it is back on. Starts on. */
  google_analytics: { on: boolean };
  /* the plans (owner, 22 Dec 2026; components/plans.ts): each one's price and limits, the plan of a store nobody gave one,
     and what happens once "paid until" has passed. Not public: a merchant reads his own plan (GET /api/plan). */
  plans: PlansSetting;
  /* the CliQ name merchants send their plan's money to, and whose name the bank shows (components/planPay.ts). Not public:
     only a signed-in merchant reads it (GET /api/plan/pay). Empty: paying is not open. Only an owner changes it. */
  plan_cliq: PlanCliq;
};
/** One answer of the "How did you hear about Bastah?" pop-up: its id (a-z, 0-9 and "-", never "other" or "skip") and words */
export type HeardChoice = { id: string; en: string; ar: string };
type HeardAboutSetting = { choices: HeardChoice[] };
/* the answers kept for the pop-up's own buttons, never a choice's id */
const HEARD_RESERVED = ["other", "skip"] as const;
export const okHeardId = (id: unknown): id is string => typeof id === "string" && /^[a-z0-9-]{1,24}$/.test(id) && !(HEARD_RESERVED as readonly string[]).includes(id);
export type SettingKey = keyof PlatformSettings;

/* The on/off switches Diwan has, all of them (owner, 29 Dec 2026: 47 had grown to be too many): the ways to pay, what
   depends on another company, costs money or isn't finished, and what sends or counts by itself. Everything else a
   merchant has is simply on for every store: a new feature gets no switch here unless the owner asks for one
   (platformSettings.test.ts keeps the list). */
export const DIWAN_SWITCHES = ["payment_methods.cod", "payment_methods.cliq", "payment_methods.card", "instagram_import", "two_step_phone", "custom_domains", "cart_reminders", "campaign_tracking", "google_analytics", "meta_pixel"] as const;

/* A row still saved under a key that is not here ("claude_connect", "domain_prices", "trial_days", "shipping_companies", "default_themes",
   "seo_defaults", and the switches and limits taken out on 29 Dec 2026: "invoice_printing", "invoice_marks", "invoice_emails",
   "new_order_popup", "home_options", "product_alerts", "store_qr", "info_pages", "order_notices", "reports_features",
   "order_archive", "order_returns", "discount_features", "setup_auto_open", "store_english", "product_colours", "mega_menu",
   "best_selling", "coupon_guesses") is never read, sent or shown; the free themes and the search engine defaults are set in
   the code (components/platformDefaults.ts). "merchant_campaign_opens" was joined into campaign_tracking (server/schema.ts). */
export const SETTING_KEYS: SettingKey[] = ["payment_methods", "dukkan_ship", "store_legal_templates", "support_contact", "support_reply_hours", "bastah_card", "cart_reminders", "campaign_tracking", "heard_about", "two_step_phone", "sms_daily_cap", "instagram_import", "custom_domains", "campaign_limits", "arrived_reminder", "sales_tax", "google_analytics", "meta_pixel", "plans", "plan_cliq"];
/* What any visitor's page may read (GET /api/platform/settings): prices, ways to pay and texts every store shows anyway, and
   whether merchants can send cart reminders and connect a domain.
   The card thresholds are not: a signed-in merchant reads them on his Wallet (GET /api/wallet). Bastah's support contact is public on purpose: a suspended merchant reads it without being
   signed in. */
export const PUBLIC_KEYS = ["payment_methods", "dukkan_ship", "store_legal_templates", "support_contact", "support_reply_hours", "cart_reminders", "custom_domains", "sales_tax"] as const satisfies readonly SettingKey[];
type PublicKey = (typeof PUBLIC_KEYS)[number];
export type PublicSettings = Pick<PlatformSettings, PublicKey>;

/* The pages every new store starts with, as they were written in the code before Diwan could change them */
const LEGAL_DEFAULTS: StoreLegalTemplates = {
  returns: {
    title: { en: "Return and exchange policy", ar: "سياسة الاستبدال والاسترجاع" },
    body: {
      en: "Return and exchange policy\n\nYou can return or exchange an item within 7 days of receiving it, as long as it is unused and in its original packaging.\n\nTo start a return, contact the store with your order number. Once we receive the item and check it, we refund the amount using the same payment method, or exchange it for another item.\n\nDelivery fees are not refunded unless the item arrived damaged or was not what you ordered.",
      ar: "سياسة الاستبدال والاسترجاع\n\nيمكنك إرجاع المنتج أو استبداله خلال 7 أيام من استلامه، بشرط أن يكون غير مستخدم وفي عبوته الأصلية.\n\nللبدء بطلب الإرجاع، تواصل مع المتجر ومعك رقم الطلب. بعد استلام المنتج وفحصه، نعيد المبلغ بنفس طريقة الدفع أو نستبدله بمنتج آخر.\n\nلا تُسترد رسوم التوصيل إلا إذا وصل المنتج تالفًا أو مختلفًا عمّا طلبته.",
    },
  },
  terms: {
    title: { en: "Terms and conditions", ar: "الشروط والأحكام" },
    body: {
      en: "Terms and conditions\n\nBy using this store and placing an order you agree to these terms.\n\nPrices are shown in Jordanian dinars. We may cancel an order if a product is unavailable or a price was shown by mistake, and in that case you are refunded in full.\n\nAll content on this store, including text, images and logos, belongs to the store and may not be used without permission.\n\nThe store may update these terms from time to time. The version published here is the one that applies.",
      ar: "الشروط والأحكام\n\nباستخدامك هذا المتجر وإتمامك طلبًا فإنك توافق على هذه الأحكام.\n\nتُعرض الأسعار بالدينار الأردني. يحق للمتجر إلغاء الطلب إذا كان المنتج غير متوفر أو عُرض بسعر خاطئ، وفي هذه الحالة يُعاد إليك المبلغ كاملًا.\n\nجميع محتويات المتجر، بما في ذلك النصوص والصور والشعارات، ملك للمتجر ولا يجوز استخدامها دون إذن.\n\nقد يحدّث المتجر هذه الأحكام من وقت لآخر، والنسخة المنشورة هنا هي المعتمدة.",
    },
  },
  privacy: {
    title: { en: "Privacy policy", ar: "سياسة الخصوصية" },
    body: {
      en: "Privacy policy\n\nWe collect only what we need to process your order: your name, phone number, email and delivery address.\n\nWe use this information to prepare and deliver your order and to contact you about it. We do not sell your personal information.\n\nIf this store uses Google Analytics and its cookies, Google learns which pages and products you open here, what you add to your cart and what you order, how you came and how long you stay, with your browser details and IP address. We never send it your name, phone number, email or address. In Europe and the UK the store asks you first. You can turn it off at any time from “Cookie choices” at the bottom of the store.\n\nThis store may use Meta Pixel for advertising: to measure its Facebook and Instagram ads and choose who sees them. If it does, Meta learns which pages and products you open here, what you add to your cart and what you order, with your browser details and IP address, and Meta may use this to show you ads. We never send it your name, phone number, email or address. In Europe and the UK the store asks you first. You can turn it off at any time from “Cookie choices” at the bottom of the store.\n\nYou can ask us to see, correct or delete your information at any time by contacting the store.",
      ar: "سياسة الخصوصية\n\nنجمع فقط ما نحتاجه لإتمام طلبك: اسمك ورقم جوالك وبريدك الإلكتروني وعنوان التوصيل.\n\nنستخدم هذه المعلومات لتجهيز طلبك وتوصيله والتواصل معك بشأنه. ولا نبيع بياناتك الشخصية.\n\nإذا كان هذا المتجر يستخدم Google Analytics وملفات تعريف الارتباط الخاصة به، تعرف Google الصفحات والمنتجات التي تفتحها هنا وما تضيفه إلى سلتك وما تطلبه، وكيف وصلت ومدة بقائك، مع بيانات متصفحك وعنوان IP. ولا نرسل إليها أبدًا اسمك أو رقم جوالك أو بريدك أو عنوانك. وفي أوروبا والمملكة المتحدة يسألك المتجر أولًا. ويمكنك إيقافه في أي وقت من «خيارات الكوكيز» أسفل المتجر.\n\nقد يستخدم هذا المتجر بكسل ميتا لأغراض إعلانية: لقياس إعلاناته على فيسبوك وإنستغرام واختيار من يراها. وإذا استخدمه، تعرف ميتا الصفحات والمنتجات التي تفتحها هنا وما تضيفه إلى سلتك وما تطلبه، مع بيانات متصفحك وعنوان IP، وقد تستخدم ميتا ذلك لتعرض لك إعلانات. ولا نرسل إليها أبدًا اسمك أو رقم جوالك أو بريدك أو عنوانك. وفي أوروبا والمملكة المتحدة يسألك المتجر أولًا. ويمكنك إيقافه في أي وقت من «خيارات الكوكيز» أسفل المتجر.\n\nيمكنك في أي وقت أن تطلب الاطلاع على بياناتك أو تصحيحها أو حذفها بالتواصل مع المتجر.",
    },
  },
};

/** Used while a setting has never been saved: what the pages did before Diwan could change it, so nothing moves until staff
    save something */
export const SETTING_DEFAULTS: PlatformSettings = {
  payment_methods: {
    /* the store checkout offers cash, CliQ and card, and the theme checkout card and CliQ */
    cod: { on: true, note: { en: "", ar: "" } },
    cliq: { on: true, note: { en: "", ar: "" } },
    /* off until card payments are built (owner, 14 Dec 2026): checkout would offer a card that charges nothing */
    card: { on: false, note: { en: "", ar: "" } },
  },
  dukkan_ship: {
    price: 3,
    cities: [
      { en: "Amman", ar: "عمّان" },
      { en: "Irbid", ar: "إربد" },
      { en: "Salt", ar: "السلط" },
    ],
    policy: { en: "Billed per order. No monthly fee and no contract.", ar: "تُحتسب لكل طلب. بلا اشتراك شهري ولا عقود." },
    features: [
      { en: "Pickup from your address", ar: "استلام من عنوانك" },
      { en: "Set price per order, no contracts", ar: "سعر محدد لكل طلب، بلا عقود" },
    ],
    levels: LEVEL_DEFAULTS,
    rules: RULES_DEFAULTS,
  },
  store_legal_templates: LEGAL_DEFAULTS,
  /* the email the website gave before; no phone or WhatsApp until staff write a real one (the old +962 6 000 0000 was a placeholder) */
  support_contact: { phone: "", whatsapp: "", email: "hello@bastah.co" },
  support_reply_hours: 2,
  /* Silver at 5 delivered orders (owner, 16 Dec 2026), Gold at 75, the top card at 100 */
  bastah_card: { silver: 5, gold: 75, black: 100 },
  campaign_tracking: { on: true },
  cart_reminders: { on: true },
  /* one campaign a store every 3 days (owner, 22 Dec 2026) */
  campaign_limits: CAMPAIGN_LIMIT_DEFAULTS,
  /* 3 days out for delivery (owner, 29 Dec 2026) */
  arrived_reminder: ARRIVED_REMINDER_DEFAULTS,
  plans: PLANS_DEFAULT,
  plan_cliq: PLAN_CLIQ_DEFAULT,
  /* SAMPLE rates (19 Dec 2026): Jordan's 16% general rate as the standard; the owner confirms the list with an accountant */
  sales_tax: SALES_TAX_DEFAULTS,
  meta_pixel: { on: true },
  /* the choices are a starting list for Jordan */
  heard_about: {
    choices: [
      /* social media is one choice, not one per app (owner, 15 Dec 2026) */
      { id: "social", en: "Social media", ar: "وسائل التواصل الاجتماعي" },
      { id: "google", en: "Google search", ar: "بحث جوجل" },
      { id: "friend", en: "A friend or another store owner", ar: "صديق أو صاحب متجر آخر" },
    ],
  },
  /* off until WhatsApp is set up (15 Dec 2026): 2-step codes by email only */
  two_step_phone: { on: false },
  /* SAMPLE value (15 Dec 2026), not decided: 500 WhatsApp messages a day for all of Bastah */
  sms_daily_cap: { perDay: 500 },
  /* on (owner asked for it, 15 Dec 2026) */
  instagram_import: { on: true },
  /* on as a SAMPLE (16 Dec 2026), not decided: merchants can connect a domain they own */
  custom_domains: { on: true },
  google_analytics: { on: true },
};

/* The info pages a store starts with, from the legal pages' text (Diwan's templates): the return policy, the terms and the
   privacy policy, ids 1 to 3. Their "created" times are fixed, so the same starting page made in two places (a browser,
   or the copy the server keeps for a store when it goes live: server/legalPages.ts) is one page, not two. */
const STARTER_MADE = Date.UTC(2026, 0, 1);
export function starterLegalPages(t: StoreLegalTemplates) {
  const list = [
    { type: 1 as const, page: t.returns },
    { type: 2 as const, page: t.terms },
    { type: 2 as const, page: t.privacy },
  ];
  return list.map(({ type, page }, i) => ({ id: i + 1, type, published: true, footer: true, title: { ...page.title }, content: { ...page.body }, created: STARTER_MADE - i * 1000 }));
}
/* Until 23 Nov 2026 (PR #21) the starting pages took the time the list was first made as their "created" time, and a
   new page could take a deleted page's id (so a page the merchant added could have id 3). A page with id 1 to 3 made
   after that is a starting page only when it carries the fixed time; one made before it can't be told apart, so it
   still counts (as it did). */
const FIXED_STARTERS_SINCE = Date.UTC(2026, 10, 23, 18, 30);
/** Which legal template a starting page (ids 1 to 3, of the matching type, made as a starting page: its "created" time)
    came from, or null for any other page. A page the merchant added himself never gets the template's text. */
function legalTemplateOf(page: { id: number; type: number; created: number }): LegalPage | null {
  const i = page.id - 1;
  const k = (["returns", "terms", "privacy"] as const)[i];
  if (!k || page.type !== (k === "returns" ? 1 : 2)) return null;
  return page.created === STARTER_MADE - i * 1000 || page.created < FIXED_STARTERS_SINCE ? k : null;
}

/** Which of Bastah's three policies a page is: the one it was made as from its empty row (its "legal" field, since
    13 Dec 2026), or a starting page of an older store (legalTemplateOf). Null for any other page. */
export function legalOf(page: { id: number; type: number; created: number; legal?: unknown }): LegalPage | null {
  if (typeof page.legal === "string" && (LEGAL_PAGES as readonly string[]).includes(page.legal)) return page.legal as LegalPage;
  return legalTemplateOf(page);
}

/** The id, type and "created" time a policy made from its empty row gets: those of the starting page it would have been
    (so older pages and lists still know it as that policy, legalTemplateOf), unless that id is taken by another page */
export function legalStarter(k: LegalPage): { id: number; type: 1 | 2; created: number } {
  const i = LEGAL_PAGES.indexOf(k);
  return { id: i + 1, type: k === "returns" ? 1 : 2, created: STARTER_MADE - i * 1000 };
}

/* Since 13 Dec 2026 a new store's policies start empty (owner, 9 Dec; the mock-up): he fills one with «استخدم السياسة
   التلقائية» or writes it. A store that went live before then keeps the filled copy it was given (server/legalPages.ts). */
export const EMPTY_POLICIES_SINCE = Date.UTC(2026, 11, 13, 21, 0);

type ShownPage = { id: number; type: number; created: number; legal?: unknown; auto?: unknown; rich?: unknown; title: Bi; content: Bi };
/** The pages as the store shows them: a policy with «استخدم السياسة التلقائية» on shows Diwan's template as it is now (its
    text "updates with it"). The same on the server (server/publicStore.ts) and in his own preview (storefront/useStoreData.ts). */
export function pagesForShow<P extends ShownPage>(pages: P[], templates: StoreLegalTemplates, /* the days the store takes returns for: the return template says them (returnsPromise.ts) */ returnDays?: ReturnDays): P[] {
  return pages.map((p) => {
    const k = p.auto === true ? legalOf(p) : null;
    if (k) {
      const { rich: _r, ...rest } = p;
      return { ...rest, title: { ...templates[k].title }, content: k === "returns" ? returnsBoth(templates[k].body, returnDays) : { ...templates[k].body } } as P;
    }
    /* a store's starting copy of the return template he never changed is Bastah's text too */
    if (p.rich === undefined && legalOf(p) === "returns" && p.content.en === templates.returns.body.en && p.content.ar === templates.returns.body.ar) return { ...p, content: returnsBoth(p.content, returnDays) };
    return p;
  });
}

export const LIMITS = {
  city: 40, note: 200,
  /* the most sales tax rates Diwan can offer merchants (SalesTax.rates) */
  taxRates: 12,
  shipPrice: 100, shipCities: 30, shipTime: 60,
  /* the most own-courier delivery options Diwan can let one store offer (DeliveryRules.ownMax) */
  ownSpeedsMax: 8, shipPolicy: 200, shipFeatures: 8, shipFeature: 80, legalTitle: 80, legalBody: 6000,
  supportNumber: 20, supportEmail: 120,
  replyHoursMin: 1, replyHoursMax: 168,
  /* a card at most 100,000 delivered orders away */
  levelMax: 100_000,
  /* the WhatsApp messages Bastah sends in a day, all together: 1 to 100,000 */
  smsPerDayMax: 100_000,
  /* the "How did you hear about Bastah?" pop-up: at most 12 choices of 40 letters, and his own words with «أخرى» at most
     120 letters */
  heardChoices: 12, heardChoice: 40, heardNote: 120,
  /* store campaigns: 1 to 20 a day, and 0 (no gap) to 60 days between two to the same customer */
  campaignGapDaysMax: 60,
  /* the "did it arrive?" reminder: 1 to 30 days out for delivery */
  arrivedDaysMax: 30,
};

/** A whole number from `min` to `max`, typed or sent as a number (Arabic digits too), or null */
export function wholeIn(v: unknown, min: number, max: number): number | null {
  const n = typeof v === "number" ? v : typeof v === "string" && /^\s*\d{1,9}\s*$/.test(latin(v)) ? Number(latin(v)) : NaN;
  return Number.isInteger(n) && n >= min && n <= max ? n : null;
}

/** The three card thresholds in order (Silver below Gold below Black), or null */
export function okLevels(silver: number, gold: number, black: number): boolean {
  return silver >= 1 && silver < gold && gold < black && black <= LIMITS.levelMax;
}

/** A support phone or WhatsApp number as staff write it: empty, or 8 to 15 digits with only spaces, dashes, brackets and
    a leading + around them. Kept as written, so it shows the way staff spaced it. */
export function okSupportNumber(v: string): boolean {
  const t = latin(v).trim();
  if (!t) return true;
  const digits = t.replace(/\D/g, "").length;
  return /^\+?[\d\s\-()]+$/.test(t) && digits >= 8 && digits <= 15;
}

/** A support email: empty, or one that looks like an address */
export const okSupportEmail = (v: string): boolean => !v.trim() || !!cleanEmail(v);


/* English and Arabic of one line, both written (null when either is missing) */
function biLine(v: unknown, max: number): Bi | null {
  if (!isObj(v)) return null;
  const en = cleanLine(noLongDash(v.en, "en"), max);
  const ar = cleanLine(noLongDash(v.ar, "ar"), max);
  return visibleLength(en) && visibleLength(ar) ? { en, ar } : null;
}

/* A list of English and Arabic lines: null when one of them is half written or there are too many */
function biList(v: unknown, maxItems: number, max: number): Bi[] | null {
  if (!Array.isArray(v) || v.length > maxItems) return null;
  const out: Bi[] = [];
  for (const x of v) {
    const b = biLine(x, max);
    if (!b) return null;
    if (!out.some((y) => y.en.toLowerCase() === b.en.toLowerCase())) out.push(b);
  }
  return out;
}

/* One faster speed as saved: switched on or off, its price, its time in both languages, and its cities (English names of
   Bastah Ship's own `served` cities; null: all of them). A city Bastah Ship no longer serves is dropped, never refused:
   the Cities card saves the list on its own, and taking a city off must not stop that save. null: unusable. */
function speedOf(v: unknown, served: Bi[]): ShipSpeed | null {
  if (!isObj(v) || typeof v.on !== "boolean") return null;
  const p = cleanMoney(typeof v.price === "string" ? plainAmount(v.price) : v.price, LIMITS.shipPrice);
  const time = biLine(v.time, LIMITS.shipTime);
  if (p === "" || !time) return null;
  if (v.cities !== null && !Array.isArray(v.cities)) return null;
  const cities = Array.isArray(v.cities) ? served.filter((c) => (v.cities as unknown[]).some((x) => x === c.en || x === c.ar)).map((c) => c.en) : null;
  return { on: v.on, price: Number(p), time, cities };
}

/** A dukkan_ship value about to be saved (`v`, as sent or merged, not yet cleaned) with the faster speeds' cities
    following the cities of this save (`moves`: cityMoves from `was`, the value saved before): each name a speed holds is
    looked up in `was` (its name then in either language, or one it had before a rename: shipCityOf) and replaced by the
    English name that city has now. So a speed keeps running in a city renamed in place, deleted and written again under
    the same Arabic name, or renamed while a Speeds draft was open (speedOf drops a name no longer on the list). A city
    taken off keeps its old name, which speedOf then drops. Anything else is left as it is, for cleanSetting to judge. */
export function followSpeedCities(v: unknown, was: BastahShip, moves: { from: Bi; to: Bi | null }[]): unknown {
  if (!isObj(v) || !isObj(v.levels)) return v;
  const name = (x: unknown) => {
    if (typeof x !== "string") return x;
    const old = shipCityOf(was, x);
    const to = old && moves.find((m) => m.from.en === old.en)?.to;
    return to ? to.en : x;
  };
  const move = (s: unknown) => (isObj(s) && Array.isArray(s.cities) ? { ...s, cities: s.cities.map(name) } : s);
  return { ...v, levels: { ...v.levels, express: move(v.levels.express), sameDay: move(v.levels.sameDay) } };
}

/* The former names of a dukkan_ship value: only those of a city still on the list and not the name of a city on it now
   (a city named so again is that city); one name once, the newest kept. Anything unusable is left out, never refused. */
function formerOf(v: unknown, cities: Bi[]): FormerCity[] {
  if (!Array.isArray(v)) return [];
  const out: FormerCity[] = [];
  for (const x of v.slice().reverse()) {
    if (!isObj(x)) continue;
    const name = cleanLine(x.name, LIMITS.city);
    const en = cleanLine(x.en, LIMITS.city);
    if (!visibleLength(name) || !cities.some((c) => c.en === en) || cities.some((c) => c.en === name || c.ar === name)) continue;
    if (!out.some((y) => y.name === name)) out.push({ name, en });
    if (out.length >= FORMER_MAX) break;
  }
  return out.reverse();
}

/** The city of Bastah Ship's list a saved pickup city is (its name now in either language, or a name it had before
    Diwan renamed it), or undefined when the list no longer has it. "" is no city. */
export function shipCityOf(v: Pick<BastahShip, "cities" | "former">, name: string): Bi | undefined {
  if (!name) return undefined;
  const now = v.cities.find((c) => c.en === name || c.ar === name);
  if (now) return now;
  const en = v.former?.find((f) => f.name === name)?.en;
  return en === undefined ? undefined : v.cities.find((c) => c.en === en);
}

/** What each city of a save's `before` list became in its `after` list: the same English name, a rename the Cities card
    sent (`renamed`: English name before → after), or the same Arabic name (its English name changed); `to` null: taken
    off the list */
export function cityMoves(before: Bi[], after: Bi[], renamed: ReadonlyMap<string, string>): { from: Bi; to: Bi | null }[] {
  return before.map((from) => {
    const ren = renamed.get(from.en);
    const to = after.find((c) => c.en === from.en) ?? (ren !== undefined ? after.find((c) => c.en === ren) : undefined) ?? after.find((c) => c.ar === from.ar) ?? null;
    return { from, to };
  });
}

/** The former names after a save (`moves`: cityMoves): the ones kept before, following their city if it was renamed now
    (dropped with a city taken off), and each name a renamed city had in this save, in either language */
export function formerAfter(before: BastahShip, after: Bi[], moves: { from: Bi; to: Bi | null }[]): FormerCity[] {
  const target = (en: string) => moves.find((m) => m.from.en === en)?.to?.en ?? null;
  const kept = (before.former ?? []).flatMap((f) => {
    const en = target(f.en);
    return en === null ? [] : [{ name: f.name, en }];
  });
  const added = moves.flatMap(({ from, to }) => (to ? [from.en, from.ar].filter((n) => n !== to.en && n !== to.ar).map((name) => ({ name, en: to.en })) : []));
  return formerOf([...kept, ...added], after);
}

/** The faster speeds a Bastah Ship value has switched on with no city at all: such a speed would stop everywhere while
    merchants still offer it, so the server refuses any save that leaves one, whatever the save changed (a city taken
    off or renamed by another staff member while a Speeds draft was open, a speed switched on again with none, ...) */
export function speedsWithoutCity(v: BastahShip): FastLevel[] {
  if (!v.levels.on) return [];
  return FAST_LEVELS.filter((k) => {
    const cities = v.levels[k].cities;
    return v.levels[k].on && cities !== null && cities.length === 0;
  });
}

/* The delivery speeds of a dukkan_ship value. Saved before speeds existed (no `levels`): the sample ones, so an older
   setting still reads and nothing a store offers changes (a merchant offers only standard until he picks more). */
function levelsOf(v: unknown, served: Bi[]): ShipLevels | null {
  if (v === undefined) return { ...LEVEL_DEFAULTS, express: { ...LEVEL_DEFAULTS.express }, sameDay: { ...LEVEL_DEFAULTS.sameDay, cities: speedOf(LEVEL_DEFAULTS.sameDay, served)?.cities ?? [] } };
  if (!isObj(v) || typeof v.on !== "boolean" || !isObj(v.standard) || !isObj(v.sameDay)) return null;
  const time = biLine(v.standard.time, LIMITS.shipTime);
  const express = speedOf(v.express, served);
  const sameDay = speedOf(v.sameDay, served);
  /* a whole hour from 1 am to 11 pm (0 would mean never) */
  const cutoff = wholeIn(v.sameDay.cutoff, 1, 23);
  if (!time || !express || !sameDay || cutoff === null) return null;
  return { on: v.on, standard: { time }, express, sameDay: { ...sameDay, cutoff } };
}

/* The free delivery and own-courier rules of a dukkan_ship value. Saved before they existed (no `rules`): the starting
   ones, so nothing a store offers changes. Anything that is not true/false or a whole number in range: null (refused). */
function rulesOf(v: unknown): DeliveryRules | null {
  const d = RULES_DEFAULTS;
  if (v === undefined) return { ...d, freeDefault: { ...d.freeDefault } };
  if (!isObj(v)) return null;
  const fd = v.freeDefault === undefined ? {} : v.freeDefault;
  if (!isObj(fd)) return null;
  /* each one missing (saved before it existed) keeps its starting value; one of the wrong kind refuses the whole */
  const bool = (x: unknown, def: boolean) => (x === undefined ? def : typeof x === "boolean" ? x : null);
  const out = {
    freeChoice: bool(v.freeChoice, d.freeChoice),
    freeDefault: { own: bool(fd.own, d.freeDefault.own) },
    ownSpeeds: bool(v.ownSpeeds, d.ownSpeeds),
    ownMax: v.ownMax === undefined ? d.ownMax : wholeIn(v.ownMax, 1, LIMITS.ownSpeedsMax),
  };
  if (out.freeChoice === null || out.ownSpeeds === null || out.ownMax === null || Object.values(out.freeDefault).some((x) => x === null)) return null;
  return out as DeliveryRules;
}

/* A checkout note: { en, ar }, each one optional. Before 2026-11-17 it was one plain string; such a saved note still reads,
   put in the box of the language it is written in (Arabic letters: Arabic), so nothing staff wrote is lost and the page
   shows it in both languages until staff write the other one. */
function payNoteOf(v: unknown): Bi {
  if (typeof v === "string") {
    const t = cleanLine(v, LIMITS.note);
    return /[؀-ۿ]/.test(t) ? { en: "", ar: t } : { en: t, ar: "" };
  }
  if (!isObj(v)) return { en: "", ar: "" };
  return { en: cleanLine(v.en ?? "", LIMITS.note), ar: cleanLine(v.ar ?? "", LIMITS.note) };
}

/** Checks one setting against its rules (null when the value can't be used) */
export function cleanSetting(key: SettingKey, v: unknown): PlatformSettings[SettingKey] | null {
  switch (key) {
    case "payment_methods": {
      if (!isObj(v)) return null;
      const out = {} as PaymentMethods;
      for (const m of PAY_METHODS) {
        const x = v[m];
        if (!isObj(x) || typeof x.on !== "boolean") return null;
        out[m] = { on: x.on, note: payNoteOf(x.note) };
      }
      return out;
    }

    case "dukkan_ship": {
      if (!isObj(v)) return null;
      const p = cleanMoney(typeof v.price === "string" ? plainAmount(v.price) : v.price, LIMITS.shipPrice);
      const cities = biList(v.cities, LIMITS.shipCities, LIMITS.city);
      /* the old starting point about tracking, still in settings saved before it was dropped (owner, 22 Dec 2026) */
      const features = biList(v.features, LIMITS.shipFeatures, LIMITS.shipFeature)?.filter((f) => f.ar !== "تتبّع لكل طلب");
      /* a pickup city has to be offered, or no store could choose Bastah Ship */
      if (p === "" || !cities?.length || !features || !isObj(v.policy)) return null;
      const levels = levelsOf(v.levels, cities);
      const rules = rulesOf(v.rules);
      if (!levels || !rules) return null;
      const former = formerOf(v.former, cities);
      return { price: Number(p), cities, features, policy: { en: cleanLine(v.policy.en, LIMITS.shipPolicy), ar: cleanLine(v.policy.ar, LIMITS.shipPolicy) }, levels, rules, ...(former.length ? { former } : {}) };
    }

    case "store_legal_templates": {
      if (!isObj(v)) return null;
      const out = {} as StoreLegalTemplates;
      for (const k of LEGAL_PAGES) {
        const x = v[k];
        if (!isObj(x)) return null;
        const title = biLine(x.title, LIMITS.legalTitle);
        if (!title || !isObj(x.body)) return null;
        const body = { en: cleanLines(x.body.en, LIMITS.legalBody), ar: cleanLines(x.body.ar, LIMITS.legalBody) };
        if (visibleLength(body.en) < 3 || visibleLength(body.ar) < 3) return null;
        out[k] = { title, body };
      }
      return out;
    }

    case "support_contact": {
      if (!isObj(v)) return null;
      /* a number with letters in it or a half-written email is refused, never saved cut down to something else */
      const line = (x: unknown, max: number) => (typeof x === "string" && x.trim().length > max ? null : cleanLine(latin(typeof x === "string" ? x : ""), max));
      const phone = line(v.phone, LIMITS.supportNumber);
      const whatsapp = line(v.whatsapp, LIMITS.supportNumber);
      const email = line(v.email, LIMITS.supportEmail);
      if (phone === null || whatsapp === null || email === null) return null;
      if (!okSupportNumber(phone) || !okSupportNumber(whatsapp) || !okSupportEmail(email)) return null;
      return { phone, whatsapp, email: email ? cleanEmail(email) : "" };
    }

    case "support_reply_hours": {
      /* a whole number of hours, 1 to 168 (written in Arabic digits too); anything else is refused, never rounded */
      const n = typeof v === "number" ? v : typeof v === "string" && /^\s*\d{1,3}\s*$/.test(latin(v)) ? Number(latin(v)) : NaN;
      return Number.isInteger(n) && n >= LIMITS.replyHoursMin && n <= LIMITS.replyHoursMax ? n : null;
    }

    case "bastah_card": {
      /* each a whole number of delivered orders, in order; anything else is refused, never rounded or cut */
      if (!isObj(v)) return null;
      const silver = wholeIn(v.silver, 1, LIMITS.levelMax);
      const gold = wholeIn(v.gold, 1, LIMITS.levelMax);
      const black = wholeIn(v.black, 1, LIMITS.levelMax);
      if (silver === null || gold === null || black === null || !okLevels(silver, gold, black)) return null;
      return { silver, gold, black };
    }

    case "sms_daily_cap": {
      /* a whole number; anything else is refused, never rounded */
      if (!isObj(v)) return null;
      const perDay = wholeIn(v.perDay, 1, LIMITS.smsPerDayMax);
      return perDay === null ? null : { perDay };
    }

    /* (rows saved while the reminders and the Instagram import had numbers here too keep their switch) */
    case "campaign_tracking":
    case "cart_reminders":
    case "instagram_import":
    case "two_step_phone":
    case "custom_domains":
    case "google_analytics":
    case "meta_pixel":
      return isObj(v) && typeof v.on === "boolean" ? { on: v.on } : null;
    case "heard_about": {
      /* 1 to 12 choices, each with its own id and both languages; a choice with one language missing or two with the same
         id is refused, never saved half written */
      if (!isObj(v) || !Array.isArray(v.choices) || v.choices.length < 1 || v.choices.length > LIMITS.heardChoices) return null;
      const choices: HeardChoice[] = [];
      for (const x of v.choices) {
        if (!isObj(x) || !okHeardId(x.id) || choices.some((c) => c.id === x.id)) return null;
        const words = biLine(x, LIMITS.heardChoice);
        if (!words) return null;
        choices.push({ id: x.id, ...words });
      }
      return { choices };
    }
    case "sales_tax": {
      /* 1 to LIMITS.taxRates rates, each a whole number of hundredths of a percent from 0 to 10000 (100%), none twice, and
         the standard one among them; anything else is refused, never rounded */
      if (!isObj(v) || !Array.isArray(v.rates) || v.rates.length < 1 || v.rates.length > LIMITS.taxRates) return null;
      const rates: number[] = [];
      for (const r of v.rates) {
        const bp = wholeIn(r, 0, 10_000);
        if (bp === null || rates.includes(bp)) return null;
        rates.push(bp);
      }
      const standard = wholeIn(v.standard, 0, 10_000);
      return standard === null || !rates.includes(standard) ? null : { rates, standard };
    }
    case "plans":
      return cleanPlans(v);
    case "plan_cliq":
      return cleanPlanCliq(v);
    case "campaign_limits": {
      /* a whole number of days; left out takes its starting value, wrong is refused, never rounded */
      if (!isObj(v)) return null;
      const gapDays = v.gapDays === undefined ? CAMPAIGN_LIMIT_DEFAULTS.gapDays : wholeIn(v.gapDays, 1, LIMITS.campaignGapDaysMax);
      return gapDays === null ? null : { gapDays };
    }
    case "arrived_reminder": {
      if (!isObj(v)) return null;
      const days = v.days === undefined ? ARRIVED_REMINDER_DEFAULTS.days : wholeIn(v.days, 1, LIMITS.arrivedDaysMax);
      return days === null ? null : { days };
    }
  }
  return null;
}
