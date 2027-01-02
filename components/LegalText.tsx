"use client";

import { Fragment } from "react";
import { SETTING_DEFAULTS } from "./diwan/platformSettings";
import { LEGAL_WORDS, type LegalKind } from "./legalContent";
import { supportLinks, usePublicSettings } from "./platformPublic";
import { SITE_DEFAULTS } from "./siteContent";
import { inLang } from "./site/sitePages";
import { useSiteLang } from "./useSiteContent";

/* A line of Bastah's privacy policy, terms (components/LegalPage.tsx) or usage policy (UsagePolicy.tsx), or the sign-up form's "you agree to" line,
   kept apart from the pages so the sign-up form doesn't load the landing page's sections with it. */

const PAGE_OF: Record<LegalKind | "usage", string> = { privacy: "/privacy", terms: "/terms", usage: "/usage-policy" };

/** One line of the legal text, with its {email}, {whatsapp}, {number}, {privacy}, {terms} and {usage} filled in (components/legalContent.ts).
    The email and the WhatsApp number are Bastah support's as staff set them in Diwan (Platform settings > Support contact), or the starting one when
    none is set, since these pages must always give a way to reach Bastah. `newTab`: the page links open in a new tab
    (under the sign-up form, so what was typed there stays). */
export function LegalText({ text, newTab = false }: { text: string; newTab?: boolean }) {
  const lang = useSiteLang();
  const set = usePublicSettings().support_contact;
  const email = set.email || SETTING_DEFAULTS.support_contact.email;
  const whatsapp = set.whatsapp || SETTING_DEFAULTS.support_contact.whatsapp;
  const link = "font-semibold text-primary underline-offset-2 hover:underline";
  return (
    <>
      {text.split(/(\{(?:email|whatsapp|number|privacy|terms|usage)\})/).map((part, i) => {
        if (part === "{email}") return <a key={i} href={`mailto:${email}`} dir="ltr" className={link}>{email}</a>;
        if (part === "{whatsapp}") return <a key={i} href={supportLinks({ support_contact: { ...set, whatsapp } }).whatsapp} target="_blank" rel="noopener noreferrer" dir="ltr" className={link}>{whatsapp}</a>;
        if (part === "{number}") return <span key={i} dir="ltr">{SITE_DEFAULTS.legal.number}</span>;
        if (part === "{privacy}" || part === "{terms}" || part === "{usage}") {
          const kind = part.slice(1, -1) as LegalKind | "usage";
          return (
            <a key={i} href={inLang(PAGE_OF[kind], lang)} className={link} {...(newTab ? { target: "_blank", rel: "noopener" } : {})}>
              {LEGAL_WORDS[kind][lang]}
            </a>
          );
        }
        return <Fragment key={i}>{part}</Fragment>;
      })}
    </>
  );
}
