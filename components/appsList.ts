import { AI_APP_IDS, AI_APPS, type AiAppId } from "./aiApps";
import type { Lang } from "./content";

/* The apps on «ربط التطبيقات» / "Connect Apps" (owner, 29 Dec 2026), each with a card and a page of its own
   (Apps.tsx), where he connects it. ChatGPT and Perplexity do what Claude does (owner, 1 Jan 2027). */

type Words = Record<Lang, string>;
export type AppId = AiAppId | "meta-pixel" | "google-analytics";
export type StoreApp = { id: AppId; name: Words; line: Words; about: Words; gets: Record<Lang, string[]> };

/* an AI app: the same questions and the same data for each (aiApps.ts), so only what it is differs */
const aiApp = (id: AiAppId, about: Words): StoreApp => ({
  id,
  name: { en: AI_APPS[id].name, ar: AI_APPS[id].name },
  line: { en: "Ask about your orders, products and reports in your own words.", ar: "اسأل عن طلباتك ومنتجاتك وتقاريرك بكلماتك." },
  about,
  gets: {
    en: ["Ask how your sales went this month", "Find the orders still waiting for you", "Know which products sell best and which are running out"],
    ar: ["اسأل كيف كانت مبيعاتك هذا الشهر", "اعثر على الطلبات التي ما زالت بانتظارك", "اعرف أكثر منتجاتك مبيعًا وأيها يوشك على النفاد"],
  },
});

export const APPS: StoreApp[] = [
  aiApp("claude", {
    en: "Claude is an AI assistant. Connect it to your store, then ask it in a normal chat and it answers from your store's own numbers.",
    ar: "Claude مساعد ذكاء اصطناعي. اربطه بمتجرك ثم اسأله في محادثة عادية، فيجيبك من أرقام متجرك نفسها.",
  }),
  aiApp("chatgpt", {
    en: "ChatGPT is an AI assistant from OpenAI. Connect it to your store, then ask it in a normal chat and it answers from your store's own numbers.",
    ar: "ChatGPT مساعد ذكاء اصطناعي من OpenAI. اربطه بمتجرك ثم اسأله في محادثة عادية، فيجيبك من أرقام متجرك نفسها.",
  }),
  aiApp("perplexity", {
    en: "Perplexity is an AI app that searches and answers your questions. Connect it to your store, then ask it about your store and it answers from your store's own numbers.",
    ar: "Perplexity تطبيق ذكاء اصطناعي يبحث ويجيب عن أسئلتك. اربطه بمتجرك ثم اسأله عن متجرك، فيجيبك من أرقام متجرك نفسها.",
  }),
  {
    id: "meta-pixel",
    name: { en: "Meta Pixel", ar: "بكسل ميتا" },
    line: { en: "See which of your Facebook and Instagram ads bring visitors and orders.", ar: "اعرف أيّ إعلاناتك على فيسبوك وإنستغرام تجلب الزوار والطلبات." },
    about: {
      en: "Meta Pixel links your store to your ads on Facebook and Instagram, so you know what each ad brings you.",
      ar: "يربط بكسل ميتا متجرك بإعلاناتك على فيسبوك وإنستغرام، فتعرف ما الذي يجلبه لك كل إعلان.",
    },
    gets: {
      en: ["The visitors each ad brings", "The products they open and add to the cart", "The orders that come from your ads"],
      ar: ["الزوار الذين يجلبهم كل إعلان", "المنتجات التي يفتحونها ويضيفونها إلى السلة", "الطلبات التي تأتي من إعلاناتك"],
    },
  },
  {
    id: "google-analytics",
    name: { en: "Google Analytics", ar: "Google Analytics" },
    line: { en: "See where your store's visitors come from and what they open.", ar: "اعرف من أين يأتي زوار متجرك وماذا يفتحون." },
    about: {
      en: "Google Analytics is Google's tool for understanding the visitors of a website. Connected to your store, it shows how they reach it and what they do in it.",
      ar: "Google Analytics أداة من Google لفهم زوار المواقع. عند ربطها بمتجرك، تعرض كيف يصلون إليه وماذا يفعلون فيه.",
    },
    gets: {
      en: ["How many people visit your store, and when", "Where they come from: search, social media, an email or a link", "The products they open, add to the cart and order"],
      ar: ["عدد زوار متجرك ومتى يزورونه", "من أين يأتون: البحث أو مواقع التواصل أو رسالة أو رابط", "المنتجات التي يفتحونها ويضيفونها إلى السلة ويطلبونها"],
    },
  },
];

export const appOf = (id: string): StoreApp | undefined => APPS.find((a) => a.id === id);
/** The AI app an app's page is for, or null: it isn't one */
export const aiOf = (id: AppId): AiAppId | null => AI_APP_IDS.find((a) => a === id) ?? null;
export const appPath = (id: AppId) => `/apps/${id}`;
