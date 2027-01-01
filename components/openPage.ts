/* The pages a browser may keep as they are when he leaves them, so Back shows them at once: Bastah's website and the
   stores, opened by someone who is not signed in. Every page of the site is sent with "no-store" (next.config.mjs), which
   also stops that; middleware.ts gives these ones OPEN_PAGE instead. It is a list of what is open, never of what is
   private: a page, a cookie or a word in an address that is not named here keeps "no-store", so a new page is private
   until it is added. What such a page does as he comes back: components/keptPage.ts. */

/** No cache between him and the server keeps the page ("private", and "no-store" for CDNs by their own header: RFC 9213,
    which browsers don't read). His browser asks again each time it opens it. */
export const OPEN_PAGE = { "Cache-Control": "private, no-cache, max-age=0, must-revalidate", "CDN-Cache-Control": "no-store" };

/** Someone signed in: a merchant, "Continue without an account", a shopper, Diwan's staff */
export const SIGNED_IN_COOKIES = ["bastah-session", "bastah-guest", "bastah-shopper", "bastah-diwan"];

/* what a store shows by its address (never ?account= or ?cart=, which are the shopper's own), and what ads and apps add
   (Google: gad_source, gad_campaignid, gclsrc, dclid and srsltid beside its click's code; Microsoft, Snapchat, Facebook) */
const OPEN_WORDS = /^(?:p|page|category|q|lang|ref|utm_[a-z_]{1,30}|fbclid|mibextid|gclid|gbraid|wbraid|gad_source|gad_campaignid|gclsrc|dclid|srsltid|msclkid|ScCid|ttclid|igsh|igshid)$/;
/** An address's query that names nothing of his own */
export const openSearch = (search: string): boolean => [...new URLSearchParams(search).keys()].every((k) => OPEN_WORDS.test(k));

/** What a page load that is not given OPEN_PAGE says to the page (middleware.ts), which then does nothing of
    components/keptPage.ts: someone signed in, an address of his own, PAGES_KEPT_FOR_BACK=off. It is the closed page that
    says so, not the open one: should a proxy drop it, the page only guards itself for nothing. */
export const CLOSED_PAGE = { "Server-Timing": 'back;desc="off"' };

/** An open page's "Vary" (instrumentation.ts puts it there, as Next writes that header itself, last). Without "no-store" a
    browser also saves the page on its disk, and on Back, when it did not keep the page whole, it would draw that old copy
    without asking. "*" means no saved copy is ever the answer, so it asks the server, as it did with "no-store", and gives
    back his place on the page and what he typed by itself. It does not stop a page from being kept whole. */
export const openVary = (vary: string): string => (/(^|,)\s*\*/.test(vary) ? vary : `*, ${vary}`);
/** Whether an answer was given OPEN_PAGE: no other has both */
export const isOpenAnswer = (header: (name: string) => unknown): boolean => Object.entries(OPEN_PAGE).every(([k, v]) => header(k) === v);
