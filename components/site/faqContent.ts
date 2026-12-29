import { WHAT_Q, PAY_Q, MONEY_Q, DELIVERY_Q, type SiteQuestion } from "@/components/siteContent";
import { COST_Q, TECHNICAL_Q, NO_ACCOUNT_Q, TRY_Q } from "./questions";
import { bi } from "./words";

/* The words of the FAQ page (/faq, components/site/faq.tsx), in both languages. Plain data, so the pages' server files
   read the title and description too.

   The questions and answers are the mock-up's, word for word (Dukkan-Dashboard-Redesign faq.html / faq-en.html), by the
   owner's decision of 7 Dec 2026: the site is not public yet. The one `pending` note is the mock-up's own. */

export const FAQ_META = {
  title: bi("FAQ", "الأسئلة الشائعة"),
  description: bi(
    "Straight answers about Bastah: cost, Visa, CliQ and cash on delivery payments, when your money arrives, shipping, design, and the company registration in Jordan.",
    "إجابات مباشرة عن بسطة: التكلفة، وطرق الدفع بفيزا وكليك والدفع عند الاستلام، وموعد وصول أموالك، والشحن، والتصميم، وتسجيل الشركة في الأردن.",
  ),
};

export const FAQ_WORDS = {
  eyebrow: FAQ_META.title,
  headline: { before: bi("", "إجابات"), highlight: bi("Straight", "مباشرة"), after: bi("answers.", ".") },
  lead: bi("Everything merchants ask before they start.", "كل ما يسأل عنه التجّار قبل أن يبدؤوا."),
};

/** Asked last (faq.tsx) */
export const CLAUDE_Q: SiteQuestion = {
  q: bi("Can I ask Claude about my store?", "هل يمكنني أن أسأل Claude عن متجري؟"),
  a: bi(
    "Yes, on the Growth and Pro plans. Connect Claude from Settings, then ask about your orders, products and reports. It only reads: it can't change anything, and it never sees your customers' names, mobile numbers, emails or addresses.",
    "نعم، في باقتَي النمو والاحترافية. اربط Claude من الإعدادات، ثم اسأله عن طلباتك ومنتجاتك وتقاريرك. يقرأ فقط: لا يستطيع تغيير أي شيء، ولا يرى أسماء عملائك أو أرقام هواتفهم أو بريدهم أو عناوينهم.",
  ),
};

/** Asked before it: Meta Pixel (components/metaPixel.ts) */
export const PIXEL_Q: SiteQuestion = {
  q: bi("Can I use Meta Pixel for my Facebook and Instagram ads?", "هل يمكنني استخدام بكسل ميتا لإعلاناتي على فيسبوك وإنستغرام؟"),
  a: bi(
    "Yes, on the Growth and Pro plans. Add your Pixel ID in Connect Apps, with no code. Meta Pixel is for advertising: it measures your ads and helps you choose who sees them. Your store asks each visitor first, and tells Meta about visits, carts and orders only for those who allow it. It never sends their names, phones, emails or addresses.",
    "نعم، في باقتَي النمو والاحترافية. أضف رقم البكسل من «ربط التطبيقات» دون أي كود. بكسل ميتا أداة إعلانية: يقيس إعلاناتك ويساعدك على اختيار من يراها. يسأل متجرك كل زائر أولًا، ولا يخبر ميتا بالزيارات والسلات والطلبات إلا لمن يسمح بذلك. ولا يرسل أبدًا أسماءهم أو أرقام هواتفهم أو بريدهم أو عناوينهم.",
  ),
};

/** Asked before it: Google Analytics (components/googleAnalytics.ts) */
export const ANALYTICS_Q: SiteQuestion = {
  q: bi("Can I use Google Analytics with my store?", "هل يمكنني استخدام Google Analytics مع متجري؟"),
  a: bi(
    "Yes, on the Growth and Pro plans. Paste your Google Analytics ID in Connect Apps, with no code. Google then gets your store's visits, carts and orders. Visitors in Europe and the UK are asked first. Your store never sends visitors' names, phones, emails or addresses.",
    "نعم، في باقتَي النمو والاحترافية. الصق معرّف Google Analytics في صفحة «ربط التطبيقات» دون أي كود. عندها تصل إلى Google زيارات متجرك وسلاته وطلباته. ويُسأل الزوار في أوروبا والمملكة المتحدة أولًا. ولا يرسل متجرك أبدًا أسماءهم أو أرقام هواتفهم أو بريدهم أو عناوينهم.",
  ),
};

/** The questions, in order */
export const FAQ_ITEMS: SiteQuestion[] = [
  WHAT_Q,
  COST_Q,
  PAY_Q,
  MONEY_Q,
  DELIVERY_Q,
  TECHNICAL_Q,
  NO_ACCOUNT_Q,
  TRY_Q,
  {
    q: bi("Is Bastah a registered company?", "هل بسطة شركة مسجّلة؟"),
    a: bi(
      "Yes. Bastah is a Jordanian company registered with the Ministry of Industry, Trade and Supply, commercial registration 016703, based in Amman.",
      "نعم. بسطة شركة أردنية مسجّلة لدى وزارة الصناعة والتجارة والتموين، ورقم السجل التجاري 016703، ومقرّها في عمّان.",
    ),
  },
  {
    q: bi("Which industries is Bastah for?", "لأي القطاعات تناسب بسطة؟"),
    a: bi(
      "Fashion, perfumes, jewelry, digital products, electronics, beauty, home goods and more.",
      "الأزياء، والعطور، والمجوهرات، والمنتجات الرقمية، والإلكترونيات، والعناية والتجميل، ومستلزمات المنزل، وغيرها.",
    ),
  },
];
