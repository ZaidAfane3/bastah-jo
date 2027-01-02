import { AI_APP_SETUP } from "@/components/aiApps";
import { plansWithText } from "@/components/plans";
import { CLAUDE_Q } from "./faqContent";
import { bi } from "./words";

/* The words of the page about Bastah in Claude, ChatGPT and Perplexity (/solutions/claude and /en/solutions/claude), in both languages. Plain
   data, so the server reads the title and description for the page's metadata (components/site/claude.tsx draws the
   rest; the chat's own words: claudeChatStory.ts). What it says about connecting and what the app sees follows the
   page in Connect Apps (components/ClaudeSettings.tsx, AppAccess.tsx) and the server (server/connect). The steps and plans of ChatGPT
   and Perplexity come from components/aiApps.ts, which took them from the companies' own pages: never write them here. */

/** The page's short, steady name, for the way back over its title (the menus say the same: components/siteContent.ts) */
export const AI_APPS_NAME = bi("Bastah in AI apps", "بسطة في مساعدك الذكي");

export const CLAUDE_META = {
  title: bi("Bastah in Claude, ChatGPT and Perplexity", "بسطة في Claude وChatGPT وPerplexity"),
  description: bi(
    "Connect your Bastah store to Claude, ChatGPT or Perplexity and ask about your orders, products and sales in your own words. It only reads, and never sees your customers' names, mobile numbers, emails, addresses or notes.",
    "اربط متجرك على بسطة بـ Claude أو ChatGPT أو Perplexity، واسأله بكلماتك عن طلباتك ومنتجاتك ومبيعاتك. يقرأ فقط، ولا يرى أبدًا أسماء عملائك أو أرقام هواتفهم أو بريدهم أو عناوينهم أو ملاحظاتهم.",
  ),
};

export const CLAUDE_PAGE_WORDS = {
  hero: {
    eyebrow: AI_APPS_NAME,
    /* the three names are the steady words; on screen they take turns (AppTurn.tsx) */
    title: { before: bi("Bastah in", "بسطة في"), highlight: bi("Claude, ChatGPT and Perplexity", "Claude وChatGPT وPerplexity"), after: bi("", "") },
    lead: bi(
      "Connect your store once to the AI app you use, then ask it about your orders, products and sales in your own words. The answer comes from your store's own numbers.",
      "اربط متجرك مرة واحدة بتطبيق الذكاء الاصطناعي الذي تستخدمه، ثم اسأله بكلماتك عن طلباتك ومنتجاتك ومبيعاتك. يأتيك الجواب من أرقام متجرك.",
    ),
  },
  works: bi("Works with", "يعمل مع"),
  connect: {
    eyebrow: bi("How to connect", "طريقة الربط"),
    title: bi("Connect it once, then just ask.", "اربطه مرة واحدة، ثم اسأل."),
    pick: bi("The app to connect", "التطبيق الذي تريد ربطه"),
    /* Claude's own steps; the other two: AI_APP_SETUP */
    claude: [
      bi("In your Bastah dashboard, open Connect Apps, then Claude, and copy the address.", "في لوحة تحكم بسطة، افتح «ربط التطبيقات» ثم Claude وانسخ العنوان."),
      bi("On Claude's connectors page, add a custom connector and paste the address.", "في صفحة الموصلات في Claude، أضف موصلًا مخصصًا والصق العنوان."),
      bi("Sign in to Bastah if it asks you, then press “Allow”.", "سجّل الدخول إلى بسطة إن طُلب منك، ثم اضغط «السماح»."),
    ],
    address: bi("The address to connect", "عنوان الربط"),
    copy: bi("Copy the address", "انسخ العنوان"),
    open: (app: string) => bi(`Open Plugins in ${app}`, `افتح Plugins في ${app}`),
    newTab: bi("(opens in a new tab)", "(يفتح في نافذة جديدة)"),
  },
  data: {
    eyebrow: bi("Your data", "بياناتك"),
    title: bi("It reads, and changes nothing.", "يقرأ فقط، ولا يغيّر شيئًا."),
    points: [
      bi("It sees your orders, products and reports.", "يرى طلباتك ومنتجاتك وتقاريرك."),
      bi("It never sees your customers' names, mobile numbers, emails, addresses or notes.", "لا يرى أبدًا أسماء عملائك أو أرقام هواتفهم أو بريدهم أو عناوينهم أو ملاحظاتهم."),
      bi("Disconnect it from Connect Apps whenever you want.", "افصله من «ربط التطبيقات» متى شئت."),
    ],
  },
  plans: bi(`Available on ${plansWithText("claudeConnect", "en")}.`, `متاح في ${plansWithText("claudeConnect", "ar")}.`),
  seePlans: bi("See the plans", "شاهد الباقات"),
  faq: [
    CLAUDE_Q,
    {
      q: bi("Do I need an account in the AI app?", "هل أحتاج إلى حساب في تطبيق الذكاء الاصطناعي؟"),
      a: bi(
        "Yes. Claude, ChatGPT and Perplexity belong to other companies (Anthropic, OpenAI and Perplexity), and you use each one with your own account there. Claude's free plan allows one connector of this kind.",
        "نعم. Claude وChatGPT وPerplexity تطبيقات لشركات أخرى مستقلة عن بسطة (Anthropic وOpenAI وPerplexity)، وتستخدم كلًّا منها بحسابك لديها. تسمح الباقة المجانية في Claude بموصل واحد من هذا النوع.",
      ),
    },
    {
      q: bi("Which ChatGPT and Perplexity plans does it work with?", "مع أي باقات ChatGPT وPerplexity يعمل؟"),
      a: bi(`${AI_APP_SETUP.chatgpt.plans.en} ${AI_APP_SETUP.perplexity.plans.en}`, `${AI_APP_SETUP.chatgpt.plans.ar} ${AI_APP_SETUP.perplexity.plans.ar}`),
    },
    {
      q: bi("What happens when I disconnect it?", "ماذا يحدث عندما أفصله؟"),
      a: bi(
        "That app can no longer read your store. The other apps you connected keep working, nothing in your store changes, and you can connect it again at any time.",
        "لا يستطيع ذلك التطبيق قراءة متجرك بعدها. تبقى التطبيقات الأخرى التي ربطتها تعمل، ولا يتغيّر شيء في متجرك، ويمكنك ربطه من جديد في أي وقت.",
      ),
    },
  ],
};
