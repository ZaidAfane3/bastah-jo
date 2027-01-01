import { plansWithText } from "@/components/plans";
import { CLAUDE_Q } from "./faqContent";
import { bi } from "./words";

/* The words of the page about Bastah in Claude (/solutions/claude and /en/solutions/claude), in both languages. Plain
   data, so the server reads the title and description for the page's metadata (components/site/claude.tsx draws the
   rest; the chat's own words: claudeChatStory.ts). What it says about connecting and what Claude sees follows the
   page in Connect Apps (components/ClaudeSettings.tsx, AppAccess.tsx) and the server (server/connect). */

export const CLAUDE_META = {
  title: bi("Bastah in Claude", "بسطة في كلود"),
  description: bi(
    "Connect your Bastah store to Claude and ask about your orders, products and sales in your own words. It only reads, and never sees your customers' names, mobile numbers, emails or addresses.",
    "اربط متجرك على بسطة بـ Claude واسأله بكلماتك عن طلباتك ومنتجاتك ومبيعاتك. يقرأ فقط، ولا يرى أبدًا أسماء عملائك أو أرقام هواتفهم أو بريدهم أو عناوينهم.",
  ),
};

export const CLAUDE_PAGE_WORDS = {
  hero: {
    eyebrow: CLAUDE_META.title,
    title: { before: bi("Ask Claude about", "اسأل Claude عن"), highlight: bi("your store.", "متجرك."), after: bi("", "") },
    lead: bi(
      "Connect your store to Claude once, then ask about your orders, products and sales in your own words. The answer comes from your store's own numbers.",
      "اربط متجرك بـ Claude مرة واحدة، ثم اسأله بكلماتك عن طلباتك ومنتجاتك ومبيعاتك. يأتيك الجواب من أرقام متجرك.",
    ),
  },
  connect: {
    eyebrow: bi("How to connect", "طريقة الربط"),
    title: bi("Connect it once, then just ask.", "اربطه مرة واحدة، ثم اسأل."),
    points: [
      bi("In your Bastah dashboard, open Connect Apps, then Claude, and copy the address.", "في لوحة تحكم بسطة، افتح «ربط التطبيقات» ثم Claude وانسخ العنوان."),
      bi("On Claude's connectors page, add a custom connector and paste the address.", "في صفحة الموصلات في Claude، أضف موصلًا مخصصًا والصق العنوان."),
      bi("Sign in to Bastah if it asks you, then press “Allow”.", "سجّل الدخول إلى بسطة إن طُلب منك، ثم اضغط «السماح»."),
    ],
  },
  data: {
    eyebrow: bi("Your data", "بياناتك"),
    title: bi("It reads, and changes nothing.", "يقرأ فقط، ولا يغيّر شيئًا."),
    points: [
      bi("It sees your orders, products and reports.", "يرى طلباتك ومنتجاتك وتقاريرك."),
      bi("It never sees your customers' names, mobile numbers, emails or addresses.", "لا يرى أبدًا أسماء عملائك أو أرقام هواتفهم أو بريدهم أو عناوينهم."),
      bi("Disconnect it from Connect Apps whenever you want.", "افصله من «ربط التطبيقات» متى شئت."),
    ],
  },
  plans: bi(`Available on ${plansWithText("claudeConnect", "en")}.`, `متاح في ${plansWithText("claudeConnect", "ar")}.`),
  seePlans: bi("See the plans", "شاهد الباقات"),
  faq: [
    CLAUDE_Q,
    {
      q: bi("Do I need a Claude account?", "هل أحتاج إلى حساب في Claude؟"),
      a: bi(
        "Yes. Claude is made by Anthropic, a separate company, and you use it with your own account there. Claude's free plan allows one connector of this kind.",
        "نعم. Claude من شركة Anthropic، وهي شركة مستقلة عن بسطة، وتستخدمه بحسابك لديها. تسمح الباقة المجانية في Claude بموصل واحد من هذا النوع.",
      ),
    },
    {
      q: bi("What happens when I disconnect it?", "ماذا يحدث عندما أفصله؟"),
      a: bi(
        "Claude can no longer read your store. Nothing in your store changes, and you can connect it again at any time.",
        "لا يستطيع Claude قراءة متجرك بعدها. لا يتغيّر شيء في متجرك، ويمكنك ربطه من جديد في أي وقت.",
      ),
    },
  ],
};
