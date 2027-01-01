/* WhatsApp messages to Jordan mobiles, in their saved form (+9627XXXXXXXX), through Meta's WhatsApp Cloud API. Today:
   the 2-step sign-in code by phone (owner, 15 Dec 2026: codes to a phone go by WhatsApp, not by text message; email
   stays the fallback: server/emailVerify.ts sendCodeWhatsApp, server/twoStep.ts), the code that checks an account's
   number at sign-up and in Settings (server/phoneCheck.ts), and a forgotten password's code, to a checked number only
   (server/passwordReset.ts).

   Turning it on is this file only, with three settings in the server's environment (docs/ON-LAUNCH.md):
   - WHATSAPP_TOKEN: a permanent access token of Bastah's Meta business (a system user's), sent as "Authorization:
     Bearer <token>";
   - WHATSAPP_PHONE_ID: the id Meta gives Bastah's WhatsApp business number (not the number itself);
   - WHATSAPP_CODE_TEMPLATE: the name of Bastah's approved AUTHENTICATION template with a copy-code button, approved
     in two languages, "ar" and "en" (the account's language picks which). Meta writes its words itself ("<code> is your
     verification code", with its security line and "expires in 10 minutes" when the template was made with them):
     nothing else can be written in a code message, and nothing is sent outside a template.
   Until they are set, whatsappOn() is false: nothing offers a code by WhatsApp in production (the 2-step phone option
   is not shown, whatever Diwan's two_step_phone switch says); on the dev server the code is written to its console
   instead (emailVerify.ts), as emails are without Resend.

   Meta answers 200 when it took the message, not when the phone got it: a number without WhatsApp, or a phone that is
   off, fails later, and nothing here hears of it. That is why every code page that sent to the phone also offers
   "Didn't get it on WhatsApp? Email me the code" (components/EmailCodeStep.tsx, TwoStepSettings.tsx,
   ForgotPassword.tsx), and why checking a number can always be left for later. What is sent
   never goes to the log: a refusal is logged with Meta's status and error number only, never the number or the code.

   Diwan's daily cap (platform setting sms_daily_cap, kept under its first name: "WhatsApp messages a day"): every
   message sent here counts, for all of Bastah together, so a stream of "send a code" requests (to any numbers, from any
   accounts) can't spend the WhatsApp credit past it. Past it, sending throws as when Meta refuses: a 2-step code then
   goes to the account's email (server/twoStep.ts), and so does a forgotten password's; turning 2-step on with a phone, or
   checking a number, answers that the message could not be sent. Counted in the server's memory, like the other caps (server/auth.ts reserveTry), over the last 24
   hours. */

import { reserveTry } from "./auth";
import { readSetting } from "./settings";

const TIMEOUT_MS = 10_000;
/* v27.0 was Meta's newest on 1 Jan 2027 (v21.0 stops on 21 Jan 2027); the same as server/instagram.ts */
const GRAPH = "https://graph.facebook.com/v27.0";

/** WhatsApp is set up: WHATSAPP_TOKEN, WHATSAPP_PHONE_ID and WHATSAPP_CODE_TEMPLATE are all set */
export const whatsappOn = (): boolean =>
  !!process.env.WHATSAPP_TOKEN?.trim() && !!process.env.WHATSAPP_PHONE_ID?.trim() && !!process.env.WHATSAPP_CODE_TEMPLATE?.trim();

/** Codes can go to a mobile now: by WhatsApp, or (dev server only) the console */
export const phoneCodesPossible = (): boolean => whatsappOn() || process.env.NODE_ENV === "development";

/** The JSON body of one code message: the authentication template, the code as its body's one parameter and as the
    copy-code button's (Meta's copy-code button is sent as sub_type "url", index "0") */
function whatsappCodeBody(to: string, code: string, lang: "ar" | "en", template: string) {
  return {
    messaging_product: "whatsapp",
    recipient_type: "individual",
    /* digits only, as Meta's examples write it: 9627XXXXXXXX */
    to: to.replace(/^\+/, ""),
    type: "template",
    template: {
      name: template,
      language: { code: lang },
      components: [
        { type: "body", parameters: [{ type: "text", text: code }] },
        { type: "button", sub_type: "url", index: "0", parameters: [{ type: "text", text: code }] },
      ],
    },
  };
}

/** Sends one code by WhatsApp to a mobile (+9627XXXXXXXX), in the template's `lang` version. Throws
    when WhatsApp is not set up, the day's cap is reached, or Meta refuses the message (the caller logs it, never with the
    code). */
export async function sendWhatsAppCode(to: string, code: string, lang: "ar" | "en"): Promise<void> {
  const token = process.env.WHATSAPP_TOKEN?.trim();
  const phoneId = process.env.WHATSAPP_PHONE_ID?.trim();
  const template = process.env.WHATSAPP_CODE_TEMPLATE?.trim();
  if (!token || !phoneId || !template) throw new Error("WhatsApp is off (WHATSAPP_TOKEN / WHATSAPP_PHONE_ID / WHATSAPP_CODE_TEMPLATE not set)");
  if (!/^\+9627\d{8}$/.test(to)) throw new Error("not a Jordan mobile");
  /* the day's allowance first, taken before anything is waited for, so messages asked for at the same moment can't all
     pass it; given back when Meta refused the message (nothing was spent). One that timed out stays counted: it may
     have gone out. */
  const { perDay } = await readSetting("sms_daily_cap");
  const back = reserveTry("whatsapp-dukkan-day", perDay, 24 * 60);
  if (!back) {
    console.warn(`[whatsapp] Bastah reached its ${perDay} WhatsApp messages for the day (Diwan: sms_daily_cap)`);
    throw new Error("the daily WhatsApp cap is reached");
  }
  const r = await fetch(`${GRAPH}/${encodeURIComponent(phoneId)}/messages`, {
    method: "POST",
    headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
    body: JSON.stringify(whatsappCodeBody(to, code, lang, template)),
    signal: AbortSignal.timeout(TIMEOUT_MS),
  });
  if (!r.ok) {
    back();
    /* Meta's error number only (131030: number not allowed while testing, 132001: template not found in that
       language...), never what was sent */
    const why = await r.json().catch(() => null) as { error?: { code?: unknown } } | null;
    const n = typeof why?.error?.code === "number" ? ` error ${why.error.code}` : "";
    throw new Error(`WhatsApp refused the message (${r.status}${n})`);
  }
}

/** "+962 7• ••• •567": a mobile shown to someone who may not have typed it (the sign-in's code page, turning 2-step
    off) */
export function maskPhone(phone: string): string {
  const d = phone.replace(/^\+962/, "");
  if (!/^7\d{8}$/.test(d)) return "•••";
  return `+962 ${d[0]}• ••• •${d.slice(-3)}`;
}
