/* The campaign labels on a store's link in the emails Bastah sends for it (owner, 29 Dec 2026), as every visitor counter
   reads them: utm_source, utm_medium and utm_campaign. The store's own visitor report counts the visit under "Email"
   (server/storeVisits.ts visitSource), and so does the merchant's Google Analytics when he has it. They name the kind of
   email or the campaign, never who it was sent to. */

/** What an email is to these counters: a campaign ("e" and its number, the code a report of campaigns reads), or its kind */
export type EmailCampaign = `e${string}` | "cart-reminder" | "back-in-stock";

/** The address of a page to pass on: without the labels of the link he came by (his friends didn't come from that email),
    and without a cart reminder's private code */
export function withoutLabels(url: string): string {
  const u = new URL(url);
  for (const k of [...u.searchParams.keys()]) if (/^(utm_.*|gclid|fbclid|cart)$/i.test(k)) u.searchParams.delete(k);
  return u.toString();
}

/** The link with its labels. One the merchant labelled himself stays as he wrote it. */
export function emailLabelled(url: string, campaign: EmailCampaign): string {
  try {
    const u = new URL(url);
    if ([...u.searchParams.keys()].some((k) => k.toLowerCase().startsWith("utm_"))) return url;
    for (const [k, v] of [["utm_source", "bastah"], ["utm_medium", "email"], ["utm_campaign", campaign]]) u.searchParams.set(k, v);
    return u.toString();
  } catch {
    return url;
  }
}
