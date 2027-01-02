import { plansWithText } from "@/components/plans";
import { WHAT_Q, PAY_Q, MONEY_Q, DELIVERY_Q, type SiteQuestion } from "@/components/siteContent";
import { COST_Q, PAID_Q, PLAN_END_Q, PLAN_PAY_Q, TECHNICAL_Q, NO_ACCOUNT_Q, TRY_Q } from "./questions";
import { AFTER_FREE_Q } from "./freeOrders";
import { WAYS_TO_PAY } from "./facts";
import { bi } from "./words";

/* The words of the FAQ page (/faq, components/site/faq.tsx), in both languages. Plain data, so the pages' server files
   read the title and description too.

   The questions and answers are the mock-up's, word for word (Dukkan-Dashboard-Redesign faq.html / faq-en.html), by the
   owner's decision of 7 Dec 2026: the site is not public yet; later features have their own (ADS_Q, CLAUDE_Q), and so does how to reach the team. */

export const FAQ_META = {
  title: bi("FAQ", "الأسئلة الشائعة"),
  description: bi(
    "Clear answers about opening an online store in Jordan with Bastah: prices, the 5 free orders, payment methods, delivery, store design and support.",
    `إجابات مباشرة عن بسطة: التكلفة، وطرق الدفع (${WAYS_TO_PAY.ar})، وموعد وصول أموالك، والشحن، والتصميم، وتسجيل الشركة في الأردن.`,
  ),
};

export const FAQ_WORDS = {
  eyebrow: FAQ_META.title,
  headline: { before: bi("", "إجابات"), highlight: bi("Straight", "مباشرة"), after: bi("answers.", ".") },
  lead: bi("Everything merchants ask before they start.", "كل ما يسأل عنه التجّار قبل أن يبدؤوا."),
};

/** Asked last (faq.tsx) */
export const CLAUDE_Q: SiteQuestion = {
  q: bi("Can I ask Claude or ChatGPT about my store?", "هل يمكنني أن أسأل Claude أو ChatGPT عن متجري؟"),
  a: bi(
    `Yes, on ${plansWithText("claudeConnect", "en")}. Connect the app you use from Connect Apps, then ask about your orders, products and reports. It only reads: it can't change anything, and it never sees your customers' names, mobile numbers, emails, addresses or notes. Your plan in that app has to allow the connection too.`,
    `نعم، في ${plansWithText("claudeConnect", "ar")}. اربط التطبيق الذي تستخدمه من صفحة «ربط التطبيقات»، ثم اسأله عن طلباتك ومنتجاتك وتقاريرك. يقرأ فقط: لا يستطيع تغيير أي شيء، ولا يرى أسماء عملائك أو أرقام هواتفهم أو بريدهم أو عناوينهم أو ملاحظاتهم. ويجب أن تسمح باقتك في ذلك التطبيق بالربط أيضًا.`,
  ),
};

/** Its last words lead to the page where a visitor checks a name (components/YourStore.tsx) */
const NAME_LINK = bi("Try your store name.", "جرّب اسم متجرك.");
export const NAME_Q: SiteQuestion = {
  q: bi("How do I know if my store name is free?", "كيف أعرف إن كان اسم متجري متاحًا؟"),
  a: bi(`Type the name and we'll tell you right away. ${NAME_LINK.en}`, `اكتب الاسم ونخبرك فورًا إن كان متاحًا. ${NAME_LINK.ar}`),
  link: { words: NAME_LINK, href: "/your-store" },
};

/** Campaign results (components/CampaignResults.tsx) */
const ADS_Q: SiteQuestion = {
  q: bi("Can I see which ad brings me sales?", "هل يمكنني معرفة أي إعلان يجلب لي المبيعات؟"),
  a: bi(
    "Yes, on every plan. Make a link for each campaign and put it in your ad or post, and Bastah shows its visits, orders and sales. An order counts when the visitor buys from the same browser within 7 days of opening the link.",
    "نعم، في كل الباقات. أنشئ رابطًا لكل حملة وضعه في إعلانك أو منشورك، وتعرض لك بسطة زياراته وطلباته ومبيعاته. يُحسب الطلب عندما يشتري الزائر من المتصفح نفسه خلال 7 أيام من فتح الرابط.",
  ),
};

/** Asked before it: Meta Pixel (components/metaPixel.ts) */
export const PIXEL_Q: SiteQuestion = {
  q: bi("Can I use Meta Pixel for my Facebook and Instagram ads?", "هل يمكنني استخدام بكسل ميتا لإعلاناتي على فيسبوك وإنستغرام؟"),
  a: bi(
    `Yes, on ${plansWithText("metaPixel", "en")}. Add your Pixel ID in Connect Apps, with no code. Meta Pixel is for advertising: it measures your ads and helps you choose who sees them. Meta then gets your store's visits, carts and orders. Your store never sends visitors' names, phones, emails or addresses.`,
    `نعم، في ${plansWithText("metaPixel", "ar")}. أضف رقم البكسل من «ربط التطبيقات» دون أي كود. بكسل ميتا أداة إعلانية: يقيس إعلاناتك ويساعدك على اختيار من يراها. وعندها تصل إلى ميتا زيارات متجرك وسلاته وطلباته. ولا يرسل متجرك أبدًا أسماء الزوار أو أرقام هواتفهم أو بريدهم أو عناوينهم.`,
  ),
};

/** Asked before it: Google Analytics (components/googleAnalytics.ts) */
export const ANALYTICS_Q: SiteQuestion = {
  q: bi("Can I use Google Analytics with my store?", "هل يمكنني استخدام Google Analytics مع متجري؟"),
  a: bi(
    `Yes, on ${plansWithText("googleAnalytics", "en")}. Paste your Google Analytics ID in Connect Apps, with no code. Google then gets your store's visits, carts and orders. Your store never sends visitors' names, phones, emails or addresses.`,
    `نعم، في ${plansWithText("googleAnalytics", "ar")}. الصق معرّف Google Analytics في صفحة «ربط التطبيقات» دون أي كود. عندها تصل إلى Google زيارات متجرك وسلاته وطلباته. ولا يرسل متجرك أبدًا أسماءهم أو أرقام هواتفهم أو بريدهم أو عناوينهم.`,
  ),
};

/** The questions, in order */
export const FAQ_ITEMS: SiteQuestion[] = [
  WHAT_Q,
  COST_Q,
  AFTER_FREE_Q,
  PLAN_PAY_Q,
  PAID_Q,
  PLAN_END_Q,
  PAY_Q,
  MONEY_Q,
  DELIVERY_Q,
  TECHNICAL_Q,
  NO_ACCOUNT_Q,
  TRY_Q,
  NAME_Q,
  ADS_Q,
  {
    q: bi("Is Bastah a registered company?", "هل بسطة شركة مسجّلة؟"),
    a: bi(
      "Yes. Bastah is a Jordanian company registered with the Ministry of Industry, Trade and Supply, commercial registration 016703, based in Amman.",
      "نعم. بسطة شركة أردنية مسجّلة لدى وزارة الصناعة والتجارة والتموين، ورقم السجل التجاري 016703، ومقرّها في عمّان.",
    ),
  },
  {
    q: bi("How do I reach Bastah's team?", "كيف أتواصل مع فريق بسطة؟"),
    a: bi(
      "Message us on WhatsApp at 0795995324, or write in the form on the Contact page. The form's message reaches the team by email, and we reply to the email address you give. If you have a store, you can also open a support ticket from your dashboard.",
      "راسلنا على واتساب على الرقم 0795995324، أو اكتب لنا في النموذج في صفحة «تواصل معنا». تصل رسالة النموذج إلى الفريق بالبريد الإلكتروني، ونرد على البريد الذي تكتبه. وإن كان لديك متجر، يمكنك أيضًا فتح تذكرة دعم من لوحة التحكم.",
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

/** All of them, as the page shows them and as its structured data gives them */
export const FAQ_ALL: SiteQuestion[] = [...FAQ_ITEMS, ANALYTICS_Q, PIXEL_Q, CLAUDE_Q];
