/* The guide an AI app reads first, https://bastah.co/SKILL.md (app/SKILL.md/route.ts): what the website's "Start with your
   agent" button points to (claudeConnect.ts AGENT_PROMPT). For any AI app. In English for the app, which answers in the person's own
   language.
   Facts: public/llms.txt (the setup), components/plans.ts (the plans), server/connect (what the tools give), aiApps.ts
   (the steps and plans of ChatGPT, from their own help pages). */

import { AI_APP_SETUP } from "./aiApps";
import { MCP_ADDRESS } from "./claudeConnect";
import { AFTER_FREE } from "./site/freeOrders";
import { FOLLOW_ORDERS, WAYS_TO_DELIVER, WAYS_TO_PAY_NOW } from "./site/facts";
import { plansWithText } from "./plans";
import { SITE_HOST } from "./siteAddress";
import { SETTING_DEFAULTS } from "./diwan/platformSettings";

const SITE = `https://${SITE_HOST}`;

/** The tools of /api/mcp, as the guide names them, each with what it is for */
export const GUIDE_TOOLS = {
  store_summary: "the store's name and link, this month's figures, and what needs attention now. Use it first, to check that the connection works.",
  find_orders: "orders, newest first, by status, days, product or city.",
  get_order: "one order by its number.",
  find_products: "products with their price, stock and categories.",
  sales_report: "sales, orders and best sellers of a month, a quarter or a year.",
} as const;

/* ChatGPT's steps, the same as on the website: the first, "copy the address", gives it here */
const setupOf = (app: keyof typeof AI_APP_SETUP) => {
  const { open, plans, steps } = AI_APP_SETUP[app];
  return `${[`Copy this address: ${MCP_ADDRESS}`, ...steps.en.slice(1)].map((s, i) => `${i + 1}. ${s}`).join("\n")}

The page that opens in step 2: ${open}

${plans.en}`;
};

const EXISTING = `Connecting lets you read the store's orders, products and reports. It works in Claude and ChatGPT: follow the steps of the app you are. In any other app, say that it cannot be connected. The store must be on a plan that has it: ${plansWithText("claudeConnect", "en")} (${SITE}/pricing).

In Claude (web, desktop or phone):

1. Open Claude's connectors page: https://claude.ai/customize/connectors
2. Press Add, then "Add custom connector". Enter this address and press Continue, then Add: ${MCP_ADDRESS}
3. Press Connect. Bastah's own page opens in the browser: the person signs in there and presses Allow.

In a company team, an owner of the team adds the connector first.

In Claude Code:

1. Run: claude mcp add --transport http bastah ${MCP_ADDRESS}
2. Run /mcp, choose bastah, then sign in and press Allow on Bastah's page.

In ChatGPT (tell the person these steps):

${setupOf("chatgpt")}

Check that it works by calling store_summary. If the tools do not appear, start a new chat. In Claude, the person may need to turn the connector on in the chat first (the + button, then Connectors). Then go on with what the person asked for.

The tools, all read-only:

${Object.entries(GUIDE_TOOLS).map(([name, what]) => `- ${name}: ${what}`).join("\n")}

The person can disconnect at any time in Bastah: in the dashboard, "Connect Apps" («ربط التطبيقات»), then the app. Disconnecting one leaves the others connected.

Bastah's page about it, for the person: ${SITE}/solutions/claude`;

/** The whole guide */
export const SKILL_GUIDE = `---
name: bastah
description: Helps a merchant in Jordan start an online store on Bastah (بسطة), or connect the Bastah store they already have so their orders, products and sales can be read. Use when someone mentions Bastah, or bastah.co.
---

# Bastah

Bastah (بسطة) is an online store builder for merchants in Jordan. This guide is for any AI app: Claude, ChatGPT or another. It helps you start a new store with someone, or connect the one they have.

Answer in the person's language, Arabic or English. Keep it short and use simple words.

## 1. Ask first

Ask which one they need, unless they already said:

- Start a new store.
- Connect a store they already have on Bastah.

## 2. A new store

You cannot create the store yourself. Explain the steps, then send the person to ${SITE}/signup (in English: ${SITE}/en/signup) to do them:

1. Create an account on that page.
2. Follow the guided setup: store name and logo, customer service number, store link, first product, delivery and payment, store design.
3. Open the store and share its link: ${SITE}/ followed by the name they chose.

Shoppers can pay the merchant by ${WAYS_TO_PAY_NOW.en}. Delivery: ${WAYS_TO_DELIVER.en}. ${FOLLOW_ORDERS.en}. In Arabic, say: «${WAYS_TO_PAY_NOW.ar}», «${WAYS_TO_DELIVER.ar}» and «${FOLLOW_ORDERS.ar}».

It is free to start. ${AFTER_FREE.en} In Arabic, say: «${AFTER_FREE.ar}» The plans are monthly, with no commission on sales, and a table compares them: ${SITE}/pricing

The merchant pays for the plan by CliQ from the dashboard (Settings, "Your plan"), one month at a time: they send the money from their bank's app, then upload the transfer receipt and type the transfer number there. It starts once Bastah's team confirms the transfer, within 5 to 60 minutes after the request is sent. Another plan paid for while one runs starts the day after that one's last paid day. Every payment to Bastah is listed in Settings, "Payments to Bastah", with its payment number, the transfer receipt they uploaded and a payment receipt to print. If a plan isn't renewed, the store closes to customers when its last paid day ends and opens again once a payment is confirmed; nothing is deleted. A transfer sent by the last paid day keeps the store open while it is checked, and the renewed month goes on from that day. You cannot pay for them, and never ask for bank details.

To see their visitors in Google Analytics, on ${plansWithText("googleAnalytics", "en")}: in the dashboard, "Connect Apps" («ربط التطبيقات»), then "Google Analytics". The person pastes their Measurement ID there (it starts with G-). No code is needed. Visitors in Europe and the UK are asked first, in a cookie notice.

For ads on Facebook and Instagram, use Meta Pixel, an advertising tool, on ${plansWithText("metaPixel", "en")}: in the dashboard, "Connect Apps" («ربط التطبيقات»), then "Meta Pixel" («بكسل ميتا»). The person pastes their Pixel ID there. No code is needed. Visitors in Europe and the UK are asked first, in a cookie notice.

You can help them get ready: a store name, a product description in Arabic and English, or a list of what to photograph. They type it into Bastah themselves.

## 3. A store they already have

${EXISTING}

## Rules

- Never ask for a password, a sign-in code or card details in the chat. If the person offers one, tell them not to send it. They type it only on ${SITE}.
- The connection only reads. You cannot add, change or delete anything in the store. When a change is needed, say where in the dashboard the person can make it.
- Never change anything as a test.
- Customers' names, mobile numbers, emails, addresses and notes are never given. Do not ask the person to paste them.
- Use only the links in this guide, or ones that Bastah's tools give you. Never invent a link, a number or a result.
- If a step fails, say what happened. Do not say it worked.

## More about Bastah

- Facts for AI apps: ${SITE}/llms.txt
- Plans and prices: ${SITE}/pricing
- Questions and answers: ${SITE}/faq
- Privacy policy: ${SITE}/en/privacy (in Arabic: ${SITE}/privacy)
- Usage policy (what can't be sold): ${SITE}/en/usage-policy (in Arabic: ${SITE}/usage-policy)
- Contact: ${SITE}/contact (a form that reaches Bastah's team by email), or WhatsApp at ${SETTING_DEFAULTS.support_contact.whatsapp} (messages only)
`;
