import { CLAUDE_STAR } from "./claudeConnect";
import type { Lang } from "./content";

/* The AI apps a merchant can connect to their store: Claude (27 Dec 2026), ChatGPT and Perplexity (owner, 1 Jan 2027). One
   server answers them all (app/api/mcp); Diwan's own takes Claude alone (server/staffConnect). Which app is asking is told by
   the address its answer goes to, never by the name it gives itself (server/connect/clients.ts). Plain data, for the
   server, the dashboard and the website. */

export type AiAppId = "claude" | "chatgpt" | "perplexity";
export const AI_APP_IDS: readonly AiAppId[] = ["claude", "chatgpt", "perplexity"];

/** The name as each company writes it, in both languages, its own mark (no square behind it), and the exact addresses on
    the web that take the answer. From the companies' own pages, read on 1 Jan 2027:
      ChatGPT: https://developers.openai.com/plugins/build/auth ("Redirect URL"). It uses this one address with a server that
        names itself in its answers (`iss`), and an address of its own for each connection with one that doesn't;
      Perplexity: https://www.perplexity.ai/help-center/en/articles/13915507-adding-custom-remote-connectors, the second for
        companies on its Enterprise address. */
export const AI_APPS: Record<AiAppId, { name: string; mark: string; callbacks: readonly string[] }> = {
  claude: { name: "Claude", mark: CLAUDE_STAR, callbacks: ["https://claude.ai/api/mcp/auth_callback"] },
  chatgpt: { name: "ChatGPT", mark: "/landing/ai-apps/chatgpt.svg", callbacks: ["https://chatgpt.com/connector_platform_oauth_redirect"] },
  perplexity: {
    name: "Perplexity",
    mark: "/landing/ai-apps/perplexity.svg",
    callbacks: ["https://www.perplexity.ai/rest/connections/oauth_callback", "https://enterprise.perplexity.ai/rest/connections/oauth_callback"],
  },
};

/** The app whose own address this is, letter for letter, or null */
export const aiAppAt = (redirect: string): AiAppId | null => AI_APP_IDS.find((id) => AI_APPS[id].callbacks.includes(redirect)) ?? null;
/** The app at a host the server took its answer's address from (ConnectRequest.host): a program on this computer is
    Claude Code, the only one allowed. Null: none of them, so no app's mark is shown. */
export function aiAppAtHost(host: string): AiAppId | null {
  if (/^(localhost|127\.0\.0\.1)(:\d+)?$/.test(host)) return "claude";
  return AI_APP_IDS.find((id) => AI_APPS[id].callbacks.some((c) => new URL(c).host === host)) ?? null;
}

/** Where each one is set up, and which of its plans can. The steps and plans follow the companies' own help pages, read on
    1 Jan 2027: read them again before changing a word.
      ChatGPT: https://help.openai.com/en/articles/12584461-connecting-custom-mcp-servers-in-chatgpt names Business,
        Enterprise and Edu, on the web only. Pro, Plus and Free are not named there, so none is promised.
      Perplexity: its page (above) names no plan, so none is promised either. */
export const AI_APP_SETUP: Record<Exclude<AiAppId, "claude">, { open: string; plans: Record<Lang, string>; steps: Record<Lang, string[]> }> = {
  chatgpt: {
    open: "https://chatgpt.com/plugins",
    plans: {
      en: "Works with ChatGPT Business, Enterprise and Edu, set up on the web. In a company or school account, an admin may have to allow it first.",
      ar: "يعمل مع باقات ChatGPT التالية: Business وEnterprise وEdu، ويُضاف من الموقع لا من تطبيق الهاتف. في حساب شركة أو جامعة، قد يلزم أن يسمح به المسؤول أولًا.",
    },
    steps: {
      en: [
        "Copy the address above.",
        "Open Plugins in ChatGPT on the web, press the plus button, then “Add custom MCP server”.",
        "Write Bastah as the name, paste the address under “Connection”, and choose OAuth if it asks how to sign in.",
        "Read ChatGPT's notice and accept it, then press “Create as a plugin”.",
        "Sign in to Bastah if it asks you, then press “Allow”.",
      ],
      ar: [
        "انسخ العنوان أعلاه.",
        "افتح صفحة Plugins في موقع ChatGPT، واضغط زر الإضافة (+)، ثم «Add custom MCP server».",
        "اكتب Bastah في خانة الاسم، والصق العنوان تحت «Connection»، واختر OAuth إن سألك عن طريقة الدخول.",
        "اقرأ تنبيه ChatGPT ووافق عليه، ثم اضغط «Create as a plugin».",
        "سجّل الدخول إلى بسطة إن طُلب منك، ثم اضغط «السماح».",
      ],
    },
  },
  perplexity: {
    open: "https://www.perplexity.ai/computer/plugins",
    plans: {
      en: "Your Perplexity plan decides whether you can add a connector. If you don't see “Add custom”, your plan doesn't have it, or your company's admin has to allow it.",
      ar: "باقتك في Perplexity هي التي تحدد إن كان بإمكانك إضافة موصل. إذا لم تجد «Add custom» فباقتك لا تشمله، أو يلزم أن يسمح به مسؤول شركتك.",
    },
    steps: {
      en: [
        "Copy the address above.",
        "Open Plugins in Perplexity on the web, press “Add custom”, then “Add MCP connector”, and choose “Remote”.",
        "Write Bastah as the name and paste the address under “MCP server URL”. Under “Advanced”, choose OAuth and Streamable HTTP.",
        "Accept Perplexity's notice, press “Add as plugin”, then “Connect”.",
        "Sign in to Bastah if it asks you, then press “Allow”.",
      ],
      ar: [
        "انسخ العنوان أعلاه.",
        "افتح صفحة Plugins في موقع Perplexity، واضغط «Add custom» ثم «Add MCP connector»، واختر «Remote».",
        "اكتب Bastah في خانة الاسم، والصق العنوان تحت «MCP server URL». وتحت «Advanced» اختر OAuth وStreamable HTTP.",
        "وافق على تنبيه Perplexity، واضغط «Add as plugin» ثم «Connect».",
        "سجّل الدخول إلى بسطة إن طُلب منك، ثم اضغط «السماح».",
      ],
    },
  },
};
