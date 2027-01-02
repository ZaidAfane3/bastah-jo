import { createHash, randomUUID } from "node:crypto";
import { SETTING_DEFAULTS } from "@/components/diwan/platformSettings";
import { langOr } from "@/components/langs";
import { CONTACT_HUMAN_MS, CONTACT_LIMITS } from "@/components/limits";
import { cleanLine, cleanLines, personName } from "@/components/safe";
import { visitorEmail } from "@/components/safeOrder";
import { emailOn, sendEmail } from "./email";
import { siteContactEmail } from "./emailWords";
import { resendTurn } from "./resendPace";
import { readSetting } from "./settings";

/* The form on Bastah's own Contact page (/contact, components/site/contact.tsx; POST /api/site-contact): a visitor's
   message goes to the team as one email, to the support address staff set in Diwan (platform setting support_contact),
   with the visitor's own address as its Reply-To. Nothing of it is kept in the database or written to the log, so the
   visitor is told it was sent only once Resend has taken it. */

export type SiteMessage = { name: string; email: string; message: string; lang: "ar" | "en" };

/** What a visitor sent, read and cleaned: the message, the boxes to correct, or "trap": a script filled the hidden box, or
    sent the form sooner than a person could */
export function readSiteMessage(body: Record<string, unknown>): { message: SiteMessage } | { bad: string[] } | "trap" {
  const name = personName(cleanLine(body.name, CONTACT_LIMITS.name));
  const email = visitorEmail(body.email);
  const message = cleanLines(body.message, CONTACT_LIMITS.message);
  const bad = [...(name ? [] : ["name"]), ...(email ? [] : ["email"]), ...(message ? [] : ["message"])];
  if (bad.length) return { bad };
  const took = Number(body.took);
  if ((typeof body.website === "string" && body.website.trim()) || !(took >= CONTACT_HUMAN_MS)) return "trap";
  return { message: { name, email, message, lang: langOr(body.lang) } };
}

/** Sends it to the team; true only when Resend took the email. `key`: the request's own (components/sendChange.ts), so the
    same message sent again after a lost answer reaches the team once. */
export async function sendSiteMessage(m: SiteMessage, key?: string): Promise<boolean> {
  if (!emailOn()) return false;
  const to = (await readSetting("support_contact")).email || SETTING_DEFAULTS.support_contact.email;
  const id = createHash("sha256").update(JSON.stringify([key ?? randomUUID(), to, m])).digest("hex");
  try {
    /* its turn among the bulk emails, so many messages at once leave Resend free for the sign-in codes */
    await resendTurn();
    /* (the header: Gmail would otherwise put different visitors' messages in one conversation) */
    await sendEmail({ to, replyTo: m.email, lang: m.lang, help: "staff", ...siteContactEmail(m.lang, m), headers: { "X-Entity-Ref-ID": id } }, { key: `site-contact:${id}` });
    return true;
  } catch (e) {
    console.error("[site contact] the email was not sent:", (e as Error)?.message ?? e);
    return false;
  }
}
