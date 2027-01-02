import { SITE_DEFAULTS } from "@/components/siteContent";
import { bi, type Bi } from "./words";

/* The words of /solutions (owner, 1 Jan 2027): a card for each page under it. Payments, shipping, store design and
   marketing take their name and line from the header's menu (components/siteContent.ts), so the two always agree; the menu
   has no line for the themes and Claude, so theirs are the landing page's and the pricing page's. */

export const SOLUTIONS_PAGE = {
  title: bi("Solutions", "الحلول"),
  description: bi(
    "Everything your online store in Jordan needs: payments, delivery, store design, marketing, themes and Bastah in AI apps. Your first 5 orders are free.",
    "كل ما يحتاجه متجرك الإلكتروني في الأردن: الدفع والتوصيل وتصميم المتجر والتسويق والثيمات وبسطة في مساعدك الذكي. ابدأ مجانًا مع أول 5 طلبات.",
  ),
  headline: { before: bi("Everything your store needs", "كل ما يحتاجه متجرك"), highlight: bi("", ""), after: bi("", "") },
};

/** The way back to it, at the top of each page under it */
export const SOLUTIONS_CRUMB = { label: SOLUTIONS_PAGE.title, href: "/solutions" };

const { solutionLinks, links } = SITE_DEFAULTS.nav;
const LINES: Record<string, { line: Bi; icon: "layout" | "spark" }> = {
  "/solutions/themes": { line: bi("Pick a theme and use it, then make it yours in the store designer.", "اختر ثيمًا واستخدمه، ثم اجعله لك في مصمّم المتجر."), icon: "layout" },
  "/solutions/claude": { line: bi("Ask Claude, ChatGPT or Perplexity about your store.", "اسأل Claude أو ChatGPT أو Perplexity عن متجرك."), icon: "spark" },
};

export const SOLUTION_CARDS = [
  ...solutionLinks.map((l) => ({ href: l.href, name: l.label, line: l.desc, icon: l.icon })),
  ...links.flatMap((l) => (LINES[l.href] ? [{ href: l.href, name: l.label, ...LINES[l.href] }] : [])),
];
