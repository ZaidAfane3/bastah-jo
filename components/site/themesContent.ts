import type { IndustrySlug } from "./sitePages";
import { bi, type Bi } from "./words";

/* The words of the themes page (/solutions/themes and /en/solutions/themes), in both languages. Plain data, so the
   server reads the title and description for the page's metadata (components/site/themes.tsx draws the rest). The
   themes are the code's own (components/themes.ts): Lamma ("lamma"), Misk ("atelier") and Bastah Founders ("mada",
   free). Every line is the mock-up's, word for word, prices included.
   Under them, a card for every theme of the theme store, shown on the industries' pages (/industries/<slug>, themeCards.tsx).
   Their names and lines are the themes' own (components/themes.ts, too heavy for a website page; themesContent.test.ts
   keeps the two the same). */

export const THEMES_META = {
  title: bi("Themes", "الثيمات"),
  description: bi(
    "Ready designs for your Bastah store: buy a theme, use it, then make it yours. Change every text, image and colour, and your products import automatically.",
    "تصاميم جاهزة لمتجرك على بسطة: اشترِ ثيمًا واستخدمه، ثم اجعله لك في مصمّم المتجر. غيّر كل نص وكل صورة وكل لون، وتُستورد منتجاتك تلقائيًا.",
  ),
};

type ThemeCard = { tall: number; price: number | null; name: Bi; line: Bi };

/** Every theme of the theme store, as the website's cards show it. `tall` is the height of its picture at 1440 wide.
    `price` is in JOD, null until the owner decides it (then the same number goes in themePrices.ts and Diwan, which
    charge it). */
const CARDS = {
  atyab: { tall: 11992, price: null, name: bi("Atyab", "أطياب"), line: bi("A deep green store for perfume, oud and bakhoor", "متجر بأخضر عميق للعطور والعود والبخور") },
  raneen: { tall: 9272, price: null, name: bi("Raneen", "رنين"), line: bi("A busy phone accessories shop, with every product type up front", "متجر إكسسوارات هواتف مليء بالمنتجات، وكل الأقسام في أوله") },
  wishah: { tall: 8682, price: null, name: bi("Wishah", "وشاح"), line: bi("A calm store for everyday abayas and scarves", "متجر هادئ للعبايات والأوشحة اليومية") },
  majlis: { tall: 8482, price: null, name: bi("Majlis", "مجلس"), line: bi("A calm furniture store in black and white", "متجر أثاث هادئ بالأبيض والأسود") },
  hadiya: { tall: 9241, price: null, name: bi("Hadiya", "هدية"), line: bi("A calm flower shop in blush and dusty rose, for flowers and gifts", "محل ورد هادئ بالوردي الفاتح والوردي المعتّق، لمتاجر الورد والهدايا") },
  lamma: { tall: 3122, price: null, name: bi("Lamma", "لَمّة"), line: bi("A playful, colorful home page for clothes and youth stores", "صفحة رئيسية مرحة وملوّنة للملابس ومتاجر الشباب") },
  wahj: { tall: 6968, price: null, name: bi("Wahj", "وهج"), line: bi("A home page that goes from sunrise to night as you scroll", "صفحة رئيسية تمضي من الشروق إلى الليل كلما مرّرت") },
  atelier: { tall: 4076, price: null, name: bi("Misk", "مِسك"), line: bi("A luxury home page for any store", "صفحة رئيسية فاخرة لأي متجر") },
  riwaq: { tall: 5935, price: null, name: bi("Riwaq", "رِواق"), line: bi("A calm, photo-led home page for home, craft and gift stores", "صفحة رئيسية هادئة تقودها الصور لمتاجر المنزل والحِرف والهدايا") },
  nabd: { tall: 9089, price: null, name: bi("Nabd", "نبض"), line: bi("A clear, busy home page for electronics and big catalogs", "صفحة رئيسية واضحة وحيوية للإلكترونيات والمتاجر الكبيرة") },
  bareeq: { tall: 12617, price: null, name: bi("Bareeq", "بريق"), line: bi("A playful make-up store like a paper collage, with photos cut in shapes", "متجر مكياج مرح كلوحة قصاصات ورق، بصور مقصوصة بأشكال هندسية") },
  mawja: { tall: 15221, price: null, name: bi("Mawja", "موجة"), line: bi("A home electronics and audio store in white and clear blue, with rounded banners and square buttons", "متجر للأجهزة المنزلية والصوتيات بالأبيض والأزرق الواضح، ببنرات مستديرة الزوايا وأزرار مربعة") },
  raqmi: { tall: 8524, price: null, name: bi("Raqmi", "رقمي"), line: bi("A digital cards and top-ups store: dark header, small cards, big pictures", "متجر بطاقات رقمية وشحن رصيد: ترويسة داكنة وبطاقات صغيرة وصور كبيرة") },
  safra: { tall: 10945, price: null, name: bi("Safra", "سفرة"), line: bi("A travel and services store in calm greens, with large photos", "متجر رحلات وخدمات بأخضر هادئ وصور كبيرة") },
  ghosn: { tall: 7618, price: null, name: bi("Ghosn", "غصن"), line: bi("Natural care on torn paper", "عناية طبيعية على ورق ممزّق") },
  jawhar: { tall: 12631, price: null, name: bi("Jawhar", "جوهر"), line: bi("A gold and fine jewelry store on cream, with black words and round thin buttons", "متجر ذهب ومجوهرات بخلفية كريمية وكلمات سوداء وأزرار دائرية رفيعة") },
  nada: { tall: 10818, price: null, name: bi("Nada", "ندى"), line: bi("Bright, soft and full of color, for beauty and care stores", "مشرق وناعم ومليء بالألوان لمتاجر الجمال والعناية") },
  lamsa: { tall: 3520, price: null, name: bi("Lamsa", "لمسة"), line: bi("A quiet white page for accessories, with one piece shown large", "صفحة بيضاء هادئة للإكسسوارات تبرز قطعة واحدة كبيرة") },
  bayti: { tall: 16000, price: null, name: bi("Bayti", "بيتي"), line: bi("A home and kitchen store in white and soft green, full of photos of rooms", "متجر للبيت والمطبخ بالأبيض والأخضر الهادئ، مليء بصور الغرف") },
  souq: { tall: 16000, price: null, name: bi("Souq", "سوق"), line: bi("Everyday clothes and shoes for the family, with offers", "ملابس وأحذية يومية للعائلة مع العروض") },
  anaqa: { tall: 11629, price: null, name: bi("Anaqa", "أناقة"), line: bi("A calm clothing store with its menu at the side", "متجر ملابس هادئ وقائمته على الجانب") },
  haqiba: { tall: 9340, price: null, name: bi("Haqiba", "حقيبة"), line: bi("A calm bag store on pale grey", "متجر حقائب هادئ على رمادي فاتح") },
  zayy: { tall: 12216, price: null, name: bi("Zayy", "زِيّ"), line: bi("A calm women's fashion store in deep teal, with tall photos", "متجر أزياء نسائية هادئ بالأخضر المزرق الداكن وصور طويلة") },
  farha: { tall: 6519, price: null, name: bi("Farha", "فرحة"), line: bi("A bright, tidy store for children's clothes and toys", "متجر مرتّب ومبهج لملابس الأطفال وألعابهم") },
  layan: { tall: 11543, price: null, name: bi("Layan", "ليان"), line: bi("A dressy store in black and sand, for abayas and modest wear", "متجر أنيق بالأسود والرملي، للعبايات والملابس المحتشمة") },
  hattaf: { tall: 11810, price: null, name: bi("Hattaf", "هتاف"), line: bi("A bright, busy sports shop, for shirts, kits and fan gear", "متجر رياضي مشرق ومليء بالمنتجات، للقمصان والأطقم ومستلزمات المشجعين") },
  khatwa: { tall: 8814, price: null, name: bi("Khatwa", "خطوة"), line: bi("A deep green store for shoes and bags", "متجر بأخضر داكن للأحذية والحقائب") },
  masar: { tall: 10251, price: null, name: bi("Masar", "مَسار"), line: bi("A streetwear store with wide photos and light serif titles", "متجر ملابس شارع بصور عريضة وعناوين أنيقة") },
} satisfies Record<string, ThemeCard>;
export type ThemeId = keyof typeof CARDS;
export const THEME_CARDS: Record<ThemeId, ThemeCard> = CARDS;

/** The themes made for each industry, all of them, on its own page (owner, 27 Dec 2026). Hadiya (flowers and gifts) and
    Safra (travel and services) have no industry on the website yet. */
export const INDUSTRY_THEMES: Record<IndustrySlug, ThemeId[]> = {
  fashion: ["lamma", "wishah", "wahj", "layan", "zayy", "anaqa", "masar", "souq", "hattaf", "farha", "khatwa", "haqiba"],
  perfumes: ["atyab", "atelier"],
  jewelry: ["jawhar", "lamsa"],
  "digital-products": ["raqmi"],
  electronics: ["raneen", "nabd", "mawja"],
  beauty: ["nada", "ghosn", "bareeq"],
  home: ["majlis", "bayti", "riwaq"],
};

/** The words of a theme's card (themeCards.tsx) */
export const THEME_CARD_WORDS = {
  /** The address of a theme's demo store */
  demo: (id: string) => `/store?theme=${id}`,
  open: bi("See the store", "شاهد المتجر"),
  alt: (name: string) => bi(`The ${name} theme's home page`, `الصفحة الرئيسية لثيم ${name}`),
  price: bi("Price:", "السعر:"),
  /** Said in place of a price that is not decided yet */
  priceSoon: bi("to be set soon", "يُحدّد قريبًا"),
};

export const THEMES_PAGE = {
  hero: {
    eyebrow: bi("Themes", "الثيمات"),
    title: { before: bi("Ready designs that become", "تصاميم جاهزة، تصبح"), highlight: bi("yours", "لك"), after: bi(".", ".") },
    lead: bi(
      "Ready designs for your store. Buy one, use it, then make it yours in the store designer.",
      "تصاميم جاهزة لمتجرك. اشترِ واحدًا، واستخدمه، ثم اجعله لك في مصمّم المتجر.",
    ),
  },
  lamma: {
    eyebrow: bi("Lamma", "لَمّة"),
    title: bi("A playful, colourful homepage for clothing and youth stores.", "صفحة رئيسية مرحة وملوّنة للملابس ومتاجر الشباب."),
    lead: bi(
      "A bright page with a bold headline, a photo collage, colourful quick buttons and rounded product cards.",
      "صفحة مشرقة بعنوان عريض، وكولاج من الصور، وأزرار سريعة ملوّنة، وبطاقات منتجات بحواف دائرية.",
    ),
    price: { label: bi("Price:", "السعر:"), value: bi("To confirm", "بانتظار التأكيد") },
    alt: bi("The Lamma theme on desktop", "ثيم لَمّة على الكمبيوتر"),
    phoneAlt: bi("The Lamma theme on a phone", "ثيم لَمّة على الجوال"),
  },
  misk: {
    eyebrow: bi("Misk", "مِسك"),
    title: bi("A luxury homepage for any store.", "صفحة رئيسية فاخرة لأي متجر."),
    points: [
      bi("A large picture beside the headline with price and size.", "صورة كبيرة بجانب العنوان مع السعر والحجم."),
      bi("A dark strip for short words: sections, materials, features.", "شريط داكن لكلمات قصيرة: أقسام، خامات، مزايا."),
      bi("Glass style collections and large banners with expressive display type.", "مجموعات بشكل زجاجي وبنرات كبيرة بخطوط عرض معبّرة."),
      bi("Light headings, generous spacing and a faint star pattern.", "عناوين خفيفة ومسافات واسعة ونقش نجوم خافت."),
    ],
    price: bi("19.99 JOD", "السعر 19.99 د.أ"),
    alt: bi("The Misk theme", "ثيم مِسك"),
  },
  founders: {
    eyebrow: bi("Demo store", "متجر تجريبي"),
    title: bi("Try a live fashion store now.", "جرّب متجر أزياء حيًّا الآن."),
    lead: bi("Browse, add to cart and try checkout, with demo data.", "تصفّح، أضف إلى السلة، وجرّب صفحة الدفع، ببيانات وهمية."),
    link: { label: bi("Open the demo store", "افتح المتجر التجريبي"), href: "/store?theme=mada" },
    alt: bi("Demo fashion store on desktop", "متجر أزياء تجريبي على الكمبيوتر"),
    phoneAlt: bi("Demo fashion store on a phone", "متجر أزياء تجريبي على الجوال"),
  },
};
