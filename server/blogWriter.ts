import { readFile } from "node:fs/promises";
import path from "node:path";
import Anthropic from "@anthropic-ai/sdk";
import { betaZodOutputFormat } from "@anthropic-ai/sdk/helpers/beta/zod";
import { z } from "zod";
import { SITE_PAGES } from "@/components/site/sitePages";

/* Claude's part of the blog's suggestions (server/blogIdeas.ts): a few titles for the week, and later the whole article
   of a title staff approved. Only these two calls reach Anthropic; what staff then see, edit, publish or decline is the
   blog's own (Diwan > Website blog).

   The key is ANTHROPIC_API_KEY, set on the server (Railway), never in the code. Without it there are no suggestions and
   Diwan says so. The model is Claude Opus 5.6, which needs the account's 30-day data retention (not zero retention);
   nothing private is sent: Bastah's public facts (public/llms.txt), the blog's own titles, and, when Search Console is
   connected, the searches that bring people to bastah.co. If Claude declines, the API tries its own fallback model. */

export const BLOG_MODEL = "claude-opus-5-6";
const BETAS = ["server-side-fallback-2026-07-01"];

export const blogWriterReady = (): boolean => !!process.env.ANTHROPIC_API_KEY?.trim();

let client: Anthropic | null = null;
const claude = () => (client ??= new Anthropic({ apiKey: process.env.ANTHROPIC_API_KEY?.trim(), maxRetries: 2, timeout: 10 * 60 * 1000 }));

/** Bastah's public facts, the only facts an article may state about Bastah (the file search engines and AI apps read) */
async function facts(): Promise<string> {
  try {
    return await readFile(path.join(process.cwd(), "public", "llms.txt"), "utf8");
  } catch {
    return "";
  }
}

const WHO = `You write for the blog of Bastah (بسطة, bastah.co), an online store builder for merchants in Jordan. The readers are merchants and people in Jordan who sell, or want to sell, online: practical, busy, many on phones. Every article is written in Arabic (Modern Standard, plain and warm, as people in Jordan read it) and in English, the same article in both, each written natively rather than translated word for word.

The aim is articles that answer what these readers really search for, so that Google and AI apps quote them: direct answers early, clear headings, concrete steps and examples from Jordan (dinars, CliQ, cash on delivery, couriers, Instagram and WhatsApp selling, the seasons such as Ramadan, Eid and back to school).

Bastah may be mentioned where it honestly helps the reader, as one way to do the thing, never as the whole article. State facts about Bastah only from the fact sheet below; never invent features, prices, numbers, laws, fees or statistics. If something is uncertain, leave it out. Do not give legal, tax or licensing advice.`;

const Ideas = z.object({
  ideas: z
    .array(
      z.object({
        titleEn: z.string().describe("the article's title in English, at most 90 characters"),
        titleAr: z.string().describe("the same title in Arabic, at most 90 characters"),
        keyword: z.string().describe("the search the article answers, in the language people type it in Jordan"),
        angleEn: z.string().describe("one sentence: who it helps and what it answers, in English"),
        angleAr: z.string().describe("the same sentence in Arabic"),
      }),
    )
    .describe("exactly 5 ideas"),
});
export type BlogIdeaDraft = z.infer<typeof Ideas>["ideas"][number];

const Article = z.object({
  slug: z.string().describe("the address after /blog/: small English letters, digits and dashes, 3 to 60 characters"),
  titleEn: z.string(),
  titleAr: z.string(),
  topicEn: z.string().describe("a one or two word label, such as Payments or Growth"),
  topicAr: z.string(),
  summaryEn: z.string().describe("one or two sentences, at most 220 characters: what search engines show"),
  summaryAr: z.string(),
  bodyEn: z.string().describe("the article in English, 900 to 1400 words, in the body format"),
  bodyAr: z.string().describe("the article in Arabic, in the body format"),
  coverAltEn: z.string().describe("what a fitting cover photo would show, as its alt text, in English"),
  coverAltAr: z.string(),
});
export type BlogArticleDraft = z.infer<typeof Article>;

/* the pages an article may link to: the website's own (components/site/sitePages.ts) and the sign-up */
const LINKS = [...SITE_PAGES.map((p) => `${p.path} (${p.title.en})`), "/signup (Start free)"].join(", ");
const FORMAT = `Body format (plain text, no HTML, no Markdown beyond this): a blank line starts a paragraph; a line starting "## " is a heading; lines starting "- " are a list; a link is [words](/path). Link only to these pages of bastah.co, by these addresses, in both languages: ${LINKS}. Start with a short paragraph that answers the question directly, with no heading before it.`;

export type Spent = { input: number; output: number };
export type Written<T> = { ok: true; value: T; spent: Spent } | { ok: false; problem: string; spent: Spent };

const spentOf = (u: { input_tokens?: number | null; output_tokens?: number | null } | undefined): Spent => ({ input: u?.input_tokens ?? 0, output: u?.output_tokens ?? 0 });

function problemOf(e: unknown): string {
  if (e instanceof Anthropic.APIError) return `${e.status ?? "?"} ${String(e.message).slice(0, 200)}`;
  return String((e as Error)?.message ?? e).slice(0, 200);
}

/** Five titles for the coming week, different from the blog's own titles and the ones already suggested. */
export async function suggestTitles(o: { taken: string[]; searches: string[] }): Promise<Written<BlogIdeaDraft[]>> {
  try {
    const sheet = await facts();
    const r = await claude().beta.messages.parse({
      model: BLOG_MODEL,
      max_tokens: 8000,
      betas: BETAS,
      fallbacks: "default",
      output_config: { effort: "low", format: betaZodOutputFormat(Ideas) },
      system: `${WHO}\n\n<fact_sheet>\n${sheet}\n</fact_sheet>`,
      messages: [
        {
          role: "user",
          content: `Suggest 5 article ideas for this week: questions merchants in Jordan really search for, each a different kind (starting out, selling, payments, delivery, marketing, seasons). None may repeat or closely resemble these titles, already written or suggested:\n${o.taken.map((x) => `- ${x}`).join("\n") || "- (none yet)"}\n\n${o.searches.length ? `Searches that already bring people to bastah.co from Google (hints of what they look for):\n${o.searches.map((x) => `- ${x}`).join("\n")}` : ""}`,
        },
      ],
    });
    const spent = spentOf(r.usage);
    if (r.stop_reason !== "end_turn" || !r.parsed_output) return { ok: false, problem: `no titles: ${r.stop_reason}`, spent };
    return { ok: true, value: r.parsed_output.ideas.slice(0, 5), spent };
  } catch (e) {
    return { ok: false, problem: problemOf(e), spent: { input: 0, output: 0 } };
  }
}

/** The whole article of an approved title, in both languages. Streamed, as it is long. */
export async function writeArticle(idea: BlogIdeaDraft): Promise<Written<BlogArticleDraft>> {
  try {
    const sheet = await facts();
    const stream = claude().beta.messages.stream({
      model: BLOG_MODEL,
      max_tokens: 32000,
      betas: BETAS,
      fallbacks: "default",
      output_config: { effort: "medium", format: betaZodOutputFormat(Article) },
      system: `${WHO}\n\n${FORMAT}\n\n<fact_sheet>\n${sheet}\n</fact_sheet>`,
      messages: [
        {
          role: "user",
          content: `Write the article for this approved idea.\nTitle (English): ${idea.titleEn}\nTitle (Arabic): ${idea.titleAr}\nThe search it answers: ${idea.keyword}\nWhat it is for: ${idea.angleEn}\n\nKeep the titles unless a small change makes them clearer.`,
        },
      ],
    });
    const r = await stream.finalMessage();
    const spent = spentOf(r.usage);
    if (r.stop_reason !== "end_turn" || !r.parsed_output) return { ok: false, problem: `no article: ${r.stop_reason}`, spent };
    return { ok: true, value: r.parsed_output, spent };
  } catch (e) {
    return { ok: false, problem: problemOf(e), spent: { input: 0, output: 0 } };
  }
}
