import { isObj } from "./isObj";
import { appInLang } from "./site/sitePages";
import { FOLLOW_ORDERS, sentence, WAYS_TO_DELIVER, WAYS_TO_PAY } from "./site/facts";

/* The words, links and pictures of Bastah's own landing page (the page at "/"), its nav and its footer. This
   file is the only source of the website's copy (nothing in the database or Diwan changes it): to change the website, edit
   SITE_DEFAULTS below and ship the code. The page's sections, in order, are drawn by components/Nav.tsx (header and phone
   menu), Hero.tsx, and Sections.tsx (payment strip, features, buying / delivery / dashboard, themes, industries, the
   registration, FAQ, final banner, footer), styled by components/home.css.

   Plain TypeScript with no browser or server APIs, so the server and the browser draw the same page
   (components/useSiteContent.ts reads it for the landing page's sections). */

export type Bi = { en: string; ar: string };
/** A link: its words in both languages and where it goes. An empty `href` hides the link instead of a dead "#".
    `soon`: a part that does not exist yet (none today): it gets a «قريبًا» / "Coming soon" badge (home.css a[data-pricing]). */
type SiteLink = { label: Bi; href: string; soon?: boolean };
/** A heading with one word in purple: before, the word, after (partGap puts the spaces) */
export type Headline = { before: Bi; highlight: Bi; after: Bi };

/** A link's address that stands for Bastah support's email as staff set it in Diwan (Platform settings > Support
    contact): the page puts in the address there is now (platformPublic.ts supportLinks), so a change in Diwan reaches
    these links too, and with no email set the link is left out like any link with no address */
const SUPPORT_EMAIL = "support:email";
export const withSupport = (href: string, mailto: string) => (href === SUPPORT_EMAIL ? mailto : href);

/* The pictures each menu item, feature, industry and social link can have. They are drawn in code (components/Nav.tsx,
   components/Sections.tsx), and each item below picks one by name. */
export type MenuIcon = "card" | "truck" | "brush" | "megaphone" | "help" | "book" | "building" | "mail";
export type IndustryIcon = "fashion" | "perfume" | "jewelry" | "digital" | "electronics" | "beauty" | "home";
/** The features grid's tiles; each kind has its own picture or live card (Sections.tsx Features) */
export type FeatureKind = "launch" | "design" | "payments" | "shipping" | "marketing" | "reports" | "invoices";
/** Bastah's commercial registration number: written once here, used by the hero's note and the footer and legal line */
const REGISTRATION_NUMBER = "016703";

export type SocialKind = "instagram" | "whatsapp";
export const SOCIAL_NAMES: Record<SocialKind, Bi> = {
  instagram: { en: "Instagram", ar: "إنستغرام" },
  whatsapp: { en: "WhatsApp", ar: "واتساب" },
};

/** A link in a header menu: its words, a short line under them and its icon */
type MenuLink = SiteLink & { desc: Bi; icon: MenuIcon };
type SiteIndustry = { icon: IndustryIcon; name: Bi; blurb: Bi };
/** `wide`: two columns of the grid; `tone`: the dark or the Lavender tile; `more`: the "More on ..." line of a small tile;
    `alt`: what its picture shows */
type SiteFeature = { kind: FeatureKind; title: Bi; body: Bi; href: string; wide: boolean; tone: "" | "dark" | "brand"; more: Bi; alt: Bi };
/** One of the three rows under the features (buying, delivery, the dashboard) */
export type SiteRow = { eyebrow: Bi; title: Headline; points: Bi[]; link: SiteLink };
/** A theme card. `src` per language (a picture with words in it has one per language), kept in `widths` (landingPicture.ts) */
type SiteTheme = { name: Bi; href: string; src: Bi; widths: number[]; width: number; height: number; alt: Bi };
/** One question of the FAQ section (/#faq) and its answer */
/** `link`: the answer's last words lead somewhere (they stay in `a` too, for the structured data) */
export type SiteQuestion = { q: Bi; a: Bi; link?: { words: Bi; href: string } };
type PaymentLogo = { name: Bi; src: string; width: number; height: number };

export type SiteContent = {
  nav: {
    label: Bi;
    home: Bi;
    skip: Bi;
    solutions: Bi;
    resources: Bi;
    solutionLinks: MenuLink[];
    links: SiteLink[];
    /** the pages under «الموارد», in the header, the phone menu and the footer; their words are the contact page's too */
    resourceLinks: MenuLink[];
    /** the phone menu's second group */
    more: Bi;
    menu: Bi;
    close: Bi;
    /** the language link: the other language's name, and what it does */
    otherLang: Bi;
    otherLangLabel: Bi;
    login: SiteLink;
    start: SiteLink;
    /** what "Start free" says, and where it goes, for a merchant who is signed in */
    dashboard: Bi;
  };
  hero: {
    eyebrow: Bi;
    title: Headline;
    sub: Bi;
    cta1: SiteLink;
    cta2: SiteLink;
    /** the line under the buttons: a registered company */
    note: Bi;
    address: string;
    dashboardAlt: Bi;
    phoneAlt: Bi;
    paid: { title: Bi; sub: Bi };
    ship: { title: Bi; sub: Bi };
  };
  payments: { title: Bi; label: Bi; logos: PaymentLogo[]; cod: Bi };
  features: { eyebrow: Bi; title: Headline; sub: Bi; items: SiteFeature[] };
  experience: {
    buy: SiteRow & { phoneAlt: Bi };
    ship: SiteRow;
    dashboard: SiteRow & { alt: Bi };
    track: { title: Bi; courier: Bi; order: Bi; arrives: Bi; steps: Bi[] };
  };
  themes: { eyebrow: Bi; title: Headline; sub: Bi; items: SiteTheme[] };
  industries: { eyebrow: Bi; title: Headline; items: SiteIndustry[]; all: Bi; explore: Bi };
  /** the dark band that says who Bastah is (components/Story.tsx) */
  story: { title: Bi; text: Bi };
  /** more + ask: the line under the questions, to the contact page */
  faq: { eyebrow: Bi; title: Bi; items: SiteQuestion[]; all: SiteLink; more: Bi; ask: SiteLink };
  finalCta: { title: Headline; body: Bi; cta1: SiteLink; cta2: SiteLink };
  footer: {
    tagline: Bi;
    columns: { title: Bi; links: SiteLink[] }[];
    /** the industries column lists the industries above; its place among the columns */
    industriesTitle: Bi;
    industriesAt: number;
    /** the legal pages and the file for AI apps (public/llms.txt), on a line of their own */
    legal: SiteLink[];
    follow: Bi;
    rights: Bi;
    made: Bi;
  };
  social: { kind: SocialKind; href: string }[];
  /* where Bastah is. Its phone, WhatsApp and email are not here: staff set them in Diwan > Platform settings (the
     setting support_contact, components/platformPublic.ts), so the website and the suspended-store page show one live copy */
  contact: { place: Bi; whatsapp: Bi };
  legal: {
    number: string;
    url: string;
    verified: Bi;
    label: Bi;
    tag: Bi;
    title: Headline;
    sub: Bi;
    check: Bi;
    /* how to find the record on the ministry's site: its register has no address of its own for one company's record,
       so the link opens the register and this line says what to search for */
    howTo: Bi;
    cards: { title: Bi; body: Bi }[];
  };
  seo: { title: Bi; description: Bi };
};

const bi = (en: string, ar: string): Bi => ({ en, ar });
const link = (en: string, ar: string, href: string): SiteLink => ({ label: bi(en, ar), href });
const menu = (en: string, ar: string, href: string, desc: Bi, icon: MenuIcon): MenuLink => ({ label: bi(en, ar), href, desc, icon });
const head = (before: Bi, highlight: Bi, after: Bi): Headline => ({ before, highlight, after });
const none = bi("", "");

/* the links several parts share (header menus, phone menu, footer) */
const SOLUTIONS = [
  menu("Payments", "المدفوعات", "/solutions/payments", sentence(WAYS_TO_PAY), "card"),
  menu("Shipping", "الشحن", "/solutions/shipping", sentence(WAYS_TO_DELIVER), "truck"),
  menu("Store design", "تصميم المتجر", "/solutions/store-design", bi("Click any element and edit it live.", "اضغط على أي عنصر وعدّله مباشرة."), "brush"),
  menu("Marketing", "التسويق", "/solutions/marketing", bi("Coupons, offers and abandoned cart recovery.", "كوبونات وعروض واسترجاع السلات المتروكة."), "megaphone"),
];
/* the footer's «الموارد» column (owner, 29 Dec 2026: the footer's links each in their own group); in no menu since 28 Dec
   2026. The contact page takes its words from here too */
const RESOURCES = [
  menu("Blog", "المدونة", "/blog", bi("Practical articles for merchants in Jordan.", "مقالات عملية للتجّار في الأردن."), "book"),
  menu("FAQ", "الأسئلة الشائعة", "/faq", bi("Straight answers about Bastah.", "إجابات مباشرة عن بسطة."), "help"),
  menu("About", "من نحن", "/about", bi("A registered Jordanian company in Amman.", "شركة أردنية مسجّلة في عمّان."), "building"),
  menu("Contact", "تواصل معنا", "/contact", bi("Write to us at any time.", "راسلنا في أي وقت."), "mail"),
];
const START = link("Start free", "ابدأ مجانًا", "/signup");
const LOGIN = link("Log in", "تسجيل الدخول", "/signup?tab=login");
const CREATE = link("Create your store for free", "أنشئ متجرك مجانًا", "/signup");
const DEMO = link("Try the demo", "تجربة المنصة", "/demo");
const THEMES = link("Themes", "الثيمات", "/solutions/themes");
const PRICING = link("Pricing", "الأسعار", "/pricing");
/* Claude and ChatGPT: one short, steady name in the menus; in the header the app's name after "Bastah in" changes by
   itself (Nav.tsx NewLink). In orange there (home.css a[data-new]) */
const CLAUDE = link("Bastah in AI apps", "بسطة في مساعدك الذكي", "/solutions/claude");

/* Questions the FAQ page and the solutions pages ask too (components/site). The ones the landing page doesn't ask are in
   components/site/questions.ts, so it doesn't load them. */
export const WHAT_Q = {
  q: bi("What is Bastah?", "ما هي بسطة؟"),
  a: bi(
    "Bastah is a Jordanian platform for building online stores. You build your store in minutes and connect payments, shipping, inventory and marketing in one place, with no technical fuss.",
    "بسطة منصة أردنية لإنشاء المتاجر الإلكترونية. تنشئ متجرك في دقائق، وتربط المدفوعات والشحن والمخزون والتسويق في مكانٍ واحد، بدون أي تعقيد تقني.",
  ),
};
export const PAY_Q = {
  q: bi("Which payment methods can my customers use?", "ما طرق الدفع التي يستطيع عملائي استخدامها؟"),
  a: bi(
    `${WAYS_TO_PAY.en}: cards, wallets and local payment methods your customers already know and trust.`,
    `${WAYS_TO_PAY.ar}، أي بطاقات ومحافظ إلكترونية ووسائل دفع محلية يعرفها عملاؤك ويثقون بها.`,
  ),
};
export const MONEY_Q = {
  q: bi("When do I get my sales money?", "متى تصلني المبيعات؟"),
  a: bi("Right away. Customers pay you directly: a CliQ transfer goes to your own account, and cash is paid on delivery.", "مباشرةً. يدفع لك الزبون دون وسيط: تحويل كليك يصل إلى حسابك أنت، والنقد يُدفع عند الاستلام."),
};
export const DELIVERY_Q = {
  q: bi("How are orders delivered?", "كيف يتم توصيل الطلبات؟"),
  a: bi(
    `${WAYS_TO_DELIVER.en}. Already have a courier? Add them and keep working together. ${FOLLOW_ORDERS.en}.`,
    `${WAYS_TO_DELIVER.ar}. لديك شركة توصيل؟ أضفها وواصل العمل معها. ${FOLLOW_ORDERS.ar}.`,
  ),
};

/** Today's landing page, word for word. Links that pointed nowhere ("#") have an empty address, so they stay hidden until
    an address is added here. */
export const SITE_DEFAULTS: SiteContent = {
  nav: {
    label: bi("Main", "القائمة الرئيسية"),
    home: bi("Bastah home", "بسطة، الصفحة الرئيسية"),
    skip: bi("Skip to content", "تخطَّ إلى المحتوى"),
    solutions: bi("Solutions", "الحلول"),
    resources: bi("Resources", "الموارد"),
    solutionLinks: SOLUTIONS,
    links: [THEMES, PRICING, CLAUDE],
    resourceLinks: RESOURCES,
    more: bi("More", "المزيد"),
    menu: bi("Menu", "القائمة"),
    close: bi("Close menu", "إغلاق القائمة"),
    otherLang: bi("العربية", "English"),
    otherLangLabel: bi("التبديل إلى العربية", "Switch to English"),
    login: LOGIN,
    start: START,
    dashboard: bi("Dashboard", "لوحة التحكم"),
  },
  hero: {
    eyebrow: bi("Built for merchants in Jordan", "مُصمّم للتجّار في الأردن"),
    title: head(bi("Lay out your goods. You're\u00a0", "ابسط بضاعتك، ومتجرك\u00a0"), bi("open", "مفتوح"), bi(".", ".")),
    sub: bi(
      "Create your online store in Jordan in minutes, and connect payments, shipping, inventory and marketing in one place. Your success shouldn't need complexity.",
      "أنشئ متجرك الإلكتروني في الأردن خلال دقائق، واربط المدفوعات والشحن والمخزون والتسويق في مكانٍ واحد. نجاحك لا يحتاج إلى تعقيد.",
    ),
    cta1: CREATE,
    cta2: DEMO,
    note: bi(`Registered Jordanian company · Registration ${REGISTRATION_NUMBER}`, `شركة أردنية مسجّلة · السجل التجاري ${REGISTRATION_NUMBER}`),
    address: "bastah.co/dashboard",
    dashboardAlt: bi("Bastah dashboard: sales, visits and orders summary", "لوحة تحكم بسطة: ملخص المبيعات والزيارات والطلبات"),
    phoneAlt: bi("A demo fashion store on Bastah, on a phone", "متجر أزياء تجريبي على بسطة كما يظهر على الجوال"),
    paid: { title: bi("Paid with CliQ", "تم الدفع عبر كليك"), sub: bi("Order #1025 · 23 JOD", "طلب #1025 · 23 د.أ") },
    ship: { title: bi("Bastah Ship", "شحن بسطة"), sub: bi("Your own courier, or pickup", "أو شركة التوصيل الخاصة بك، أو الاستلام من المتجر") },
  },
  payments: {
    title: bi("Payment methods", "طرق الدفع"),
    label: bi("Familiar payment methods your customers already trust", "طرق دفع مألوفة يثق بها عملاؤك"),
    logos: [
      { name: bi("Visa", "Visa"), src: "/landing/logos/visa-t.png", width: 92, height: 30 },
      { name: bi("Apple Pay", "Apple Pay"), src: "/landing/logos/applepay-t.png", width: 73, height: 30 },
      { name: bi("CliQ", "كليك"), src: "/landing/logos/cliq-t.png", width: 67, height: 30 },
    ],
    cod: bi("Cash on delivery", "الدفع عند الاستلام"),
  },
  features: {
    eyebrow: bi("One platform", "منصة واحدة"),
    title: head(bi("Everything you need to sell online, in", "كل ما تحتاجه لتبيع أونلاين، في"), bi("one place", "مكانٍ واحد"), bi(".", ".")),
    sub: bi(
      "Bastah supports every step of your journey, from your first product to the customer’s doorstep.",
      "تدعمك بسطة في كل خطوة من رحلتك، من أول منتج حتى باب بيت العميل.",
    ),
    items: [
      {
        kind: "launch",
        title: bi("Launch", "الانطلاق"),
        body: bi("Guided setup that gets you live fast, with orders, products and reports in one dashboard.", "إعداد موجَّه يجعل متجرك جاهزًا بسرعة، والطلبات والمنتجات والتقارير في لوحة واحدة."),
        href: "/signup", /* was the Guides page, deleted (owner, 16 Dec 2026) */
        wide: true,
        tone: "",
        more: none,
        alt: bi("The orders page in Bastah", "صفحة إدارة الطلبات في بسطة"),
      },
      {
        kind: "design",
        title: bi("Design", "التصميم"),
        body: bi("Click any element and edit it live, and arrange your sections your way.", "اضغط على أي عنصر وعدّله مباشرة، ورتّب أقسام متجرك كما تريد."),
        href: "/solutions/store-design",
        wide: true,
        tone: "dark",
        more: none,
        alt: bi("The Bastah store designer with the Bastah Founders theme", "مصمّم المتجر في بسطة بثيم «مؤسسو بسطة»"),
      },
      {
        kind: "payments",
        title: bi("Payments", "المدفوعات"),
        body: bi(`${WAYS_TO_PAY.en}. Activate payments within a day.`, `${WAYS_TO_PAY.ar}. فعّل المدفوعات خلال يوم واحد.`),
        href: "/solutions/payments",
        wide: false,
        tone: "brand",
        more: bi("More on payments", "المزيد عن المدفوعات"),
        alt: none,
      },
      {
        kind: "shipping",
        title: bi("Shipping", "الشحن"),
        body: sentence(WAYS_TO_DELIVER),
        href: "/solutions/shipping",
        wide: false,
        tone: "",
        more: bi("More on shipping", "المزيد عن الشحن"),
        alt: none,
      },
      {
        kind: "marketing",
        title: bi("Marketing", "التسويق"),
        body: bi("Discount coupons, full control of offers, abandoned cart recovery and campaign results.", "كوبونات خصم، وتحكم كامل في العروض، واسترجاع السلات المتروكة ونتائج الحملات."),
        href: "/solutions/marketing",
        wide: false,
        tone: "",
        more: bi("More on marketing", "المزيد عن التسويق"),
        alt: none,
      },
      {
        kind: "reports",
        title: bi("Reports", "التقارير"),
        body: bi("Sales, orders, customers, visitors, abandoned carts, payments and inventory, in clear reports.", "المبيعات والطلبات والعملاء والزوار والسلات المتروكة والمدفوعات والمخزون، في تقارير واضحة."),
        href: "",
        wide: true,
        tone: "",
        more: none,
        alt: bi("The store performance page in Bastah", "صفحة أداء المتجر في بسطة"),
      },
      {
        kind: "invoices",
        title: bi("Invoices in your brand", "فواتير بهويتك"),
        body: bi(
          "Set the invoice title and language, Arabic or English, and add your tax number and your brand design.",
          "خصّص عنوان الفاتورة ولغتها، بالعربية أو الإنجليزية، وأضف رقمك الضريبي وتصميم علامتك التجارية.",
        ),
        href: "",
        wide: true,
        tone: "",
        more: none,
        alt: none,
      },
    ],
  },
  experience: {
    buy: {
      eyebrow: bi("Checkout", "تجربة الشراء"),
      title: head(bi("A", "زبونك"), bi("happy", "مبسوط"), bi("customer, from first tap to doorstep.", "من أول ضغطة حتى باب بيته.")),
      points: [
        bi("Buy directly, with no account needed.", "شراء مباشر دون تعقيد أو إنشاء حساب."),
        bi("Sign in with an email.", "تسجيل دخول بالبريد الإلكتروني."),
        sentence(WAYS_TO_PAY),
      ],
      link: link("Explore payments", "تعرّف على المدفوعات", "#payments"),
      phoneAlt: bi("Buying from your store on Bastah, step by step", "شراء من متجرك على بسطة خطوة بخطوة"),
    },
    ship: {
      eyebrow: bi("Delivery", "التوصيل"),
      title: head(bi("Follow each order's status, step by step.", "تابع حالة كل طلب خطوة بخطوة."), none, none),
      points: [
        sentence(WAYS_TO_DELIVER),
        bi("Already have a courier? Add them and keep working together.", "لديك شركة توصيل؟ أضفها وواصل العمل معها."),
        sentence(FOLLOW_ORDERS),
      ],
      link: link("Explore shipping", "تعرّف على الشحن", "#shipping"),
    },
    dashboard: {
      eyebrow: bi("Dashboard", "لوحة التحكم"),
      title: head(bi("Orders, products and reports in one dashboard.", "الطلبات والمنتجات والتقارير في لوحة واحدة."), none, none),
      points: [
        bi("See discounted products, and what is sold out or running low.", "تابع المنتجات المخفّضة والتي نفدت أو قاربت على النفاد."),
        bi("Every order’s status: new, processing, out for delivery.", "حالة كل طلب: جديد، قيد التنفيذ، جاري التوصيل."),
        bi("Explore a ready demo store before you start.", "جرّب متجرًا تجريبيًا جاهزًا قبل أن تبدأ."),
      ],
      link: link("Open the demo dashboard", "افتح لوحة التحكم التجريبية", "/demo"),
      alt: bi("Product management in Bastah", "إدارة المنتجات في بسطة"),
    },
    track: {
      title: bi("Your order is on its way", "طلبك في الطريق"),
      courier: bi("Bastah Ship", "شحن بسطة"),
      order: bi("Order #1042", "طلب #1042"),
      arrives: bi("Arrives today", "يصل اليوم"),
      steps: [bi("Confirmed", "تم التأكيد"), bi("Preparing", "قيد التجهيز"), bi("Shipped", "تم الشحن"), bi("Delivered", "تم التسليم")],
    },
  },
  themes: {
    eyebrow: bi("Themes", "الثيمات"),
    title: head(bi("Every Bastah has its", "لكل بسطة"), bi("rug", "بساطها"), bi(". Pick your theme.", ". اختر ثيمك.")),
    sub: bi(
      "Pick a theme and use it, then make it yours in the store designer: change every text, image and colour, and your existing products are imported automatically.",
      "اختر ثيمًا واستخدمه، ثم اجعله لك في مصمّم المتجر: غيّر كل نص وكل صورة وكل لون، وتُستورد منتجاتك الحالية فيه تلقائيًا.",
    ),
    items: [
      { name: bi("Bastah Founders", "مؤسسو بسطة"), href: "/store?theme=mada", src: bi("/landing/themes/mada-card", "/landing/themes/mada-card"), widths: [800, 1200, 1440], width: 1440, height: 1440, alt: bi("The Bastah Founders theme on Bastah", "ثيم «مؤسسو بسطة» على بسطة") },
      { name: bi("Lamma", "لَمّة"), href: "/store?theme=lamma", src: bi("/landing/themes/lamma-store-en", "/landing/themes/lamma-store-ar"), widths: [800, 1200, 1600, 2360], width: 2360, height: 1622, alt: bi("The Lamma theme on Bastah", "ثيم لَمّة على بسطة") },
      { name: bi("Misk", "مِسك"), href: "/store?theme=atelier", src: bi("/landing/themes/atelier-card", "/landing/themes/atelier-card"), widths: [800, 1200, 1440], width: 1440, height: 900, alt: bi("The Misk theme on Bastah", "ثيم مِسك على بسطة") },
    ],
  },
  industries: {
    eyebrow: bi("Industries", "القطاعات"),
    title: head(bi("Whatever you sell, there is room for it on", "مهما كانت بضاعتك، لها مكان على"), bi("Bastah", "البسطة"), bi(".", ".")),
    items: [
      { icon: "fashion", name: bi("Fashion", "أزياء"), blurb: bi("A clothing store that looks like you.", "متجر ملابس يشبه ذوقك.") },
      { icon: "perfume", name: bi("Perfumes", "العطور"), blurb: bi("Smart tools for selling your perfumes.", "حلول ذكية لبيع عطورك.") },
      { icon: "jewelry", name: bi("Jewelry", "المجوهرات"), blurb: bi("Premium presentation with secure checkout.", "عرض فاخر مع دفع آمن.") },
      { icon: "digital", name: bi("Digital products", "المنتجات الرقمية"), blurb: bi("Downloads, courses and licenses, with no shipping.", "ملفات ودورات وتراخيص، بدون شحن.") },
      { icon: "electronics", name: bi("Electronics", "الإلكترونيات"), blurb: bi("Warranty and fast fulfilment.", "ضمان وتجهيز سريع للطلبات.") },
      { icon: "beauty", name: bi("Beauty", "العناية والتجميل"), blurb: bi("Care and makeup products, with shades to choose from.", "منتجات عناية وتجميل بدرجات ألوان يختار منها العميل.") },
      { icon: "home", name: bi("Home", "مستلزمات المنزل"), blurb: bi("Large catalogs with flexible shipping.", "كتالوجات كبيرة مع خيارات شحن مرنة.") },
    ],
    all: bi("All industries", "كل القطاعات"),
    explore: bi("Explore", "استكشف"),
  },
  story: {
    title: bi("Bastah, behind every store…", "بسطة، خلف كل متجر…"),
    text: bi(
      "Bastah is a registered Jordanian company, based in Amman. We help merchants show their goods, take orders and payments, and follow deliveries from one place. We build every feature with care, so your Bastah always stays open.",
      "بسطة شركة أردنية مسجّلة، مقرّها في عمّان. نساعد التاجر على أن يعرض بضاعته، ويستقبل طلباته ومدفوعاته، ويتابع توصيلها من مكان واحد. نبني كل ميزة بتأنٍّ، لتبقى بسطتك مفتوحة دائمًا.",
    ),
  },
  /* The FAQ section near the end of the page (/#faq), opened from the Resources menu and the footer */
  faq: {
    eyebrow: bi("FAQ", "الأسئلة الشائعة"),
    title: bi("Straight answers before you start.", "إجابات مباشرة قبل أن تبدأ."),
    items: [
      WHAT_Q,
      {
        q: bi("Do I need technical skills?", "هل أحتاج إلى خبرة تقنية؟"),
        a: bi(
          "No. Pick a theme, then click any part of your store in the designer to change its words, pictures, colours and order of sections.",
          "لا. اختر ثيمًا، ثم اضغط على أي جزء من متجرك في المصمم لتغيير نصوصه وصوره وألوانه وترتيب أقسامه.",
        ),
      },
      {
        q: bi("How much does it cost to create a store on Bastah?", "كم تكلفة إنشاء متجر على بسطة؟"),
        a: bi(
          "You can start free, and your first 5 orders are free. After that, plans start at 9.99 JOD a month. Some ready made themes in the theme store are paid.",
          "يمكنك أن تبدأ مجانًا، وأول 5 طلبات مجانية. بعدها تبدأ الباقات من 9.99 د.أ شهريًا. بعض الثيمات الجاهزة في متجر الثيمات مدفوعة.",
        ),
      },
      PAY_Q,
      MONEY_Q,
      DELIVERY_Q,
    ],
    all: link("All questions", "كل الأسئلة", "/faq"),
    more: bi("Still have a question?", "لسه عندك سؤال؟ أبشر،"),
    ask: link("Our support team is here for you", "فريق الدعم حاضر لك", "/contact"),
  },
  finalCta: {
    title: head(bi("Your Bastah is ready. It only needs your\u00a0", "البسطة جاهزة. تنقصها\u00a0"), bi("goods", "بضاعتك"), bi(".", ".")),
    body: bi("Build your store in minutes, or explore a ready demo store before you start.", "أنشئ متجرك في دقائق، أو جرّب متجرًا تجريبيًا جاهزًا قبل أن تبدأ."),
    cta1: CREATE,
    cta2: DEMO,
  },
  footer: {
    tagline: bi("Smart commerce for Jordan and beyond.", "تجارة ذكية للأردن وما بعده."),
    columns: [
      { title: bi("Solutions", "الحلول"), links: [...SOLUTIONS.map(({ label, href }) => ({ label, href })), CLAUDE, THEMES] },
      { title: bi("Resources", "الموارد"), links: RESOURCES.map(({ label, href }) => ({ label, href })) },
      { title: bi("Your account", "حسابك"), links: [START, LOGIN, DEMO] },
    ],
    industriesTitle: bi("Industries", "القطاعات"),
    industriesAt: 1,
    legal: [link("Privacy policy", "سياسة الخصوصية", "/privacy"), link("Usage policy", "سياسة الاستخدام", "/usage-policy"), link("Terms of service", "الشروط والأحكام", "/terms"), link("For AI apps", "لتطبيقات الذكاء الاصطناعي", "/llms.txt")],
    follow: bi("Follow us", "تابعنا على"),
    rights: bi("Bastah. All rights reserved.", "جميع الحقوق محفوظة لبسطة"), /* after "© " and the year (SiteYear.tsx) */
    made: bi("Made in Jordan", "صُنع في الأردن"),
  },
  social: [
    { kind: "instagram", href: "" },
    /* its number is the one staff set in Diwan (Platform settings > Support contact): components/Sections.tsx Footer */
    { kind: "whatsapp", href: "" },
  ],
  contact: { place: bi("Amman, Jordan", "عمّان، الأردن"), whatsapp: bi("WhatsApp", "واتساب") },
  legal: {
    number: REGISTRATION_NUMBER,
    url: "https://ccr.mit.gov.jo/mitq/faces/HomePage",
    verified: bi("Verified with a commercial registration", "موثق بسجل تجاري"),
    label: bi("Commercial registration number", "رقم السجل التجاري"),
    tag: bi("Reliability", "موثوقية"),
    title: head(bi("A registered company you can", "شركة"), bi("check", "مسجّلة"), bi(".", "يمكنك التحقق منها.")),
    sub: bi(
      "Bastah is a registered Jordanian company. Our commercial registration is public, and you can look it up yourself.",
      "بسطة شركة أردنية مسجّلة. سجلنا التجاري معلن، ويمكنك التحقق منه بنفسك.",
    ),
    check: bi("Check the registration", "تحقق من السجل"),
    howTo: bi("Search the number on the ministry register to check it.", "ابحث عن الرقم في سجل الوزارة للتحقق."),
    cards: [
      { title: bi("Commercial registration", "سجل تجاري"), body: bi("Registered with the Ministry of Industry, Trade and Supply.", "مسجّلة لدى وزارة الصناعة والتجارة والتموين.") },
      { title: bi("Based in Jordan", "مقرّنا في الأردن"), body: bi("Our team and office are in Amman, in your language.", "فريقنا ومكتبنا في عمّان، بلغتك.") },
      { title: bi("A real team", "فريق حقيقي"), body: bi("Write to us at any time.", "راسلنا في أي وقت.") },
    ],
  },
  seo: {
    title: bi("Create your online store in Jordan | Bastah", "أنشئ متجرك الإلكتروني في الأردن | بسطة"),
    description: bi(
      "Bastah is the all-in-one e-commerce platform: store builder, payments, shipping, marketing and more.",
      "بسطة منصة التجارة الإلكترونية المتكاملة: إنشاء المتجر والمدفوعات والشحن والتسويق والمزيد.",
    ),
  },
};

/* ---------------- links and pictures ---------------- */

/** Whether a link leaves Bastah's site, so it opens in a new tab */
const isOutside = (href: string) => /^https?:\/\//i.test(href);

/** The attributes of a link: one that leaves the site opens in a new tab, without giving that site a hold on this page */
export const linkAttrs = (href: string) => (isOutside(href) ? { href, target: "_blank", rel: "noreferrer" } : { href });

/** The headline is three parts (before, the highlighted words, after) with a space between two parts; a part that starts
    with a punctuation mark (a full stop, a comma, "!") sticks to the part before it. Gives the space to put between a and b. */
export function partGap(a: string, b: string): string {
  /* a part that ends in a space that never breaks (\u00a0) keeps its last word on the line of the next part */
  if (!a || !b || a.endsWith("\u00a0")) return "";
  return /^[.,!?؟،؛:;)»]/.test(b) ? "" : " ";
}

/* ---------------- one language ---------------- */


/** The same shape with every { en, ar } pair turned into the text of one language */
export type Localized<T> = T extends Bi ? string : T extends (infer U)[] ? Localized<U>[] : T extends object ? { [K in keyof T]: Localized<T[K]> } : T;

const isBi = (v: unknown): v is Bi => isObj(v) && typeof v.en === "string" && typeof v.ar === "string" && Object.keys(v).length === 2;

export function localize<T>(v: T, lang: "en" | "ar"): Localized<T> {
  if (isBi(v)) return v[lang] as Localized<T>;
  if (Array.isArray(v)) return v.map((x) => localize(x, lang)) as Localized<T>;
  /* (a link into the app opens in this language too: site/sitePages.ts) */
  if (isObj(v)) return Object.fromEntries(Object.entries(v).map(([k, x]) => [k, k === "href" && typeof x === "string" ? appInLang(x, lang) : localize(x, lang)])) as Localized<T>;
  return v as Localized<T>;
}
export type SiteView = Localized<SiteContent>;
