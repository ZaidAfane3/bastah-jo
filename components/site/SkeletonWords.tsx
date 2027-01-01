"use client";

import { useParams } from "next/navigation";
import { supportLinks, useSupportContact } from "@/components/platformPublic";
import { useSiteLang } from "@/components/useSiteContent";
import type { Bi } from "./words";

/** Words of a loading screen (components/site/SiteSkeleton.tsx) in the language on screen, like the page's own: they are
    never seen (they turn into bars), but they give each bar the length of the real line */
export function W({ t }: { t: Bi }) {
  return <>{t[useSiteLang()]}</>;
}

/** The loading screen of /industries/<slug>: a loading screen gets no address, so the one of the industry being opened
    is picked here from the ones drawn on the server (app/industries/[slug]/loading.tsx) */
export function BySlug({ views }: { views: Record<string, React.ReactNode> }) {
  const slug = useParams<{ slug?: string }>()?.slug ?? "";
  return <>{views[slug] ?? Object.values(views)[0]}</>;
}

/** /contact: one way to reach Bastah (contact.tsx Way); `copy`: it ends with the copy button, whose place narrows the words
    on a phone */
export function WayRow({ label, copy, className = "", children }: { label: Bi; copy?: boolean; className?: string; children: React.ReactNode }) {
  return (
    <li className={`ct-way ${className}`}>
      <svg className="ct-ic" />
      <span className="ct-way__txt">
        <span className="ct-way__label">
          <W t={label} />
        </span>
        <span className="ct-way__val">{children}</span>
      </span>
      {copy && <i className="sk-phone sk-copy" />}
    </li>
  );
}

/** /contact: its WhatsApp and phone, as staff set them (the page's own rule): a row, or on a phone a row each, so the form
    under them does not move when the page comes */
export function PhoneRows({ phone, whatsapp, pending }: { phone: Bi; whatsapp: Bi; pending: Bi }) {
  const c = useSupportContact();
  const { whatsapp: chat, tel } = supportLinks({ support_contact: c });
  if (!chat && !tel) {
    return (
      <WayRow label={phone}>
        <span className="sk-tag">
          <W t={pending} />
        </span>
      </WayRow>
    );
  }
  return (
    <>
      {chat && <WayRow label={whatsapp} copy>{c.whatsapp}</WayRow>}
      {tel && (
        <WayRow label={phone} copy className={chat ? "sk-phone" : ""}>
          {c.phone}
        </WayRow>
      )}
    </>
  );
}
