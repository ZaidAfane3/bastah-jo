/* The campaign that brought this visitor to a store, remembered by his own browser (Marketing > Campaign results; owner,
   29 Dec 2026). A store opened from a campaign's link (components/campaignLinks.ts) keeps the campaign's code here for 7
   days, and an order placed from this browser meanwhile sends it along, so the order counts for the campaign that really
   brought it, whatever network he is on by then. Before, the server guessed it from the network's address and the kind of
   phone, which missed him once he left the Wi-Fi and took strangers behind one address for him.

   Kept for each store apart: the campaign's code, the link's own utm_source word and two times. Nothing about him, nothing
   other sites can read, and nothing is sent but with a visit or an order of this store. The last campaign opened wins. */

import { pageLocal } from "../pageStorage";

export const CAMPAIGN_NOTE_DAYS = 7;
const KEPT_MS = CAMPAIGN_NOTE_DAYS * 86_400_000;
/* a link opened again is a new visit after this long with no page of the store opened (server/storeVisits.ts VISIT_GAP_MINUTES) */
const GAP_MS = 30 * 60_000;

export type CampaignNote = { code: string; utm: string };
/* at: when its link was opened; seen: when a page of the store was last opened */
type Kept = CampaignNote & { at: number; seen: number };

const keyOf = (slug: string) => `bastah-campaign:${slug}`;
/* a browser that keeps nothing (private windows, storage turned off): remembered until the page is closed */
const here = new Map<string, Kept>();

function read(slug: string, now: number): Kept | null {
  let k: Kept | null = here.get(slug) ?? null;
  try {
    const v = JSON.parse(pageLocal.getItem(keyOf(slug)) ?? "null") as Partial<Kept> | null;
    if (v && typeof v.code === "string" && typeof v.utm === "string" && typeof v.at === "number" && typeof v.seen === "number") k = v as Kept;
  } catch {
    /* unreadable: only what this page remembers */
  }
  /* (a clock set back must not keep it for longer) */
  if (k && now >= k.at && now - k.at < KEPT_MS) return k;
  if (k) {
    here.delete(slug);
    try {
      pageLocal.removeItem(keyOf(slug));
    } catch {
      /* nothing kept */
    }
  }
  return null;
}

/** False: the browser kept nothing, so it is only remembered until the page is closed */
function write(slug: string, k: Kept): boolean {
  here.set(slug, k);
  try {
    pageLocal.setItem(keyOf(slug), JSON.stringify(k));
    return true;
  } catch {
    return false;
  }
}

/** A page of the store was opened, at an address with this campaign's code (null: none). Says how to count it:
    "new": the campaign's link was opened; "same": still in the visit it began (the page reloaded, the link pressed
    twice); "unsure": this browser keeps nothing, so the server decides; null: no campaign in the address. */
export function noteCampaign(slug: string, code: string | null, utm: string, now = Date.now()): "new" | "same" | "unsure" | null {
  const k = read(slug, now);
  if (!code) {
    if (k) write(slug, { ...k, seen: now });
    return null;
  }
  if (k && k.code === code && now - k.seen < GAP_MS) return write(slug, { ...k, seen: now }) ? "same" : "unsure";
  return write(slug, { code, utm, at: now, seen: now }) ? "new" : "unsure";
}

/** The campaign an order placed now counts for: the last one opened in this browser in the last 7 days */
export function campaignNow(slug: string, now = Date.now()): CampaignNote | undefined {
  const k = read(slug, now);
  return k ? { code: k.code, utm: k.utm } : undefined;
}
