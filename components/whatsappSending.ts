import type { SendBy } from "./records";

/* The one fact every page reads: whether Bastah itself sends messages by WhatsApp (or SMS). Not yet (owner, 27 Dec 2026:
   Bastah starts with email only), so each place that would send one is greyed, can't be chosen and says "Coming soon":
   campaigns (campaignRules.ts MOBILE_SENDING), the merchant's notifications (notifyPrefs.ts notifyLive), a product's
   alerts (Products.tsx) and the website's picture of a receipt on WhatsApp (LiveCards.tsx). Turn it on only once the
   server really sends them.

   Codes are apart, since they are built (2-step sign-in, checking a merchant's number, a forgotten password): they come on
   with WhatsApp's keys on the server (server/whatsapp.ts whatsappOn) and Diwan's "2-step codes by WhatsApp" switch.
   Links that open a person's own WhatsApp chat (wa.me) need none of this. */
export const WHATSAPP_MESSAGES: boolean = false;

/** How an alert goes out now: by email while Bastah sends nothing by WhatsApp, whatever was saved for it (the saved
    choice is kept for later) */
export const sendByNow = (saved: SendBy, on: boolean = WHATSAPP_MESSAGES): SendBy => (on ? saved : "email");
/** Whether a choice of how an alert goes out can be made now */
export const canSendBy = (by: SendBy, on: boolean = WHATSAPP_MESSAGES): boolean => on || by === "email";
