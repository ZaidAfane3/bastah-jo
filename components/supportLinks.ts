import type { PublicSettings } from "./diwan/platformSettings";
import { jordanNumber } from "./phone";

/* Plain words to links, with no React in it, so the pages drawn on the server use it too (HomePage.tsx) */

/** A WhatsApp link for a number: wa.me wants the country code and digits only, so a local Jordanian 07... number gets 962
    in front and a leading 00 is dropped; "" when it is too short to be a number */
export function waLink(n: string): string {
  /* a Jordan mobile in any of its forms ("+962 079…", "00962…", "07…", Arabic digits): 962 and the number without its 0 */
  const jo = jordanNumber(n);
  if (jo) return `https://wa.me/962${jo}`;
  let d = n.replace(/\D/g, "").replace(/^00/, "");
  if (/^07\d{8}$/.test(d)) d = `962${d.slice(1)}`;
  return d.length >= 8 ? `https://wa.me/${d}` : "";
}

/** Bastah support's contact as Diwan has it now (platform setting support_contact), ready for links: each one "" when
    staff left it empty, so the page leaves it out */
export function supportLinks(s: Pick<PublicSettings, "support_contact">) {
  const c = s.support_contact;
  const tel = c.phone.replace(/[^\d+]/g, "");
  return { phone: c.phone, tel: tel ? `tel:${tel}` : "", whatsapp: waLink(c.whatsapp), email: c.email, mailto: c.email ? `mailto:${c.email}` : "" };
}
