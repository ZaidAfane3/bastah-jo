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

/* what a store shows by its address (never ?account= or ?cart=, which are the shopper's own), and what ads and apps add */
const OPEN_WORDS = /^(?:p|page|category|q|lang|ref|utm_[a-z_]{1,30}|fbclid|gclid|gbraid|wbraid|ttclid|igsh|igshid)$/;
/** An address's query that names nothing of his own */
export const openSearch = (search: string): boolean => [...new URLSearchParams(search).keys()].every((k) => OPEN_WORDS.test(k));

/* A browser that may save a page also draws it from the disk on Back without asking (when it didn't keep it whole), and a
   phone's browser does when it brings a closed tab back: old prices, or a page from before an update. Such a page is
   loaded again before anything of it shows (app/layout.tsx's first script). Only Chrome says it this early
   (deliveryType); the others: components/keptPage.ts. A reload always asks, so it is never twice. */
export const diskCopyScript = `try{var o=performance.getEntriesByType("navigation")[0];if(o&&o.deliveryType==="cache"&&o.type!=="reload"){document.documentElement.style.opacity="0";location.reload()}}catch(e){}`;
