"use client";

import { supportLinks, useSupportContact } from "./platformPublic";
import { useSiteLang } from "./useSiteContent";
import { WHATSAPP_LOGO } from "./whatsappLogo";
import "./whatsappButton.css";

/* The green button on every page of the website that opens a chat with Bastah on WhatsApp (owner, 2 Jan 2027, after his
   picture): it stands in the bottom corner where a line starts, across from "Start with your agent" (AgentButton.tsx), and shakes like a
   phone that rings until the mouse or the keyboard is on it. On a phone it is the round mark alone. The number is the one set in Diwan
   (Platform settings > Support contact); with none there, there is no button. Drawn by the footer (Sections.tsx). */
export const WHATSAPP_WORDS = { en: "Chat on WhatsApp", ar: "تواصل معنا عبر واتساب" };

export function WhatsAppButton() {
  const lang = useSiteLang();
  const { whatsapp } = supportLinks({ support_contact: useSupportContact() });
  if (!whatsapp) return null;
  return (
    <a className="wa" href={whatsapp} target="_blank" rel="noopener noreferrer" aria-label={WHATSAPP_WORDS[lang]}>
      <span className="wa__words" aria-hidden="true">{WHATSAPP_WORDS[lang]}</span>
      <span className="wa__ic" aria-hidden="true">
        <svg viewBox="0 0 24 24" fill="currentColor">
          <path d={WHATSAPP_LOGO} />
        </svg>
      </span>
    </a>
  );
}
