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

/* What he typed on the page, carried over a load the site makes by itself (below, and components/keptPage.ts, which puts it
   back): a browser gives such text back on Back, but not after location.reload(). It waits in this tab's own storage until
   that load takes it out, a moment later. What he typed is also in this visit's own entry of the tab's history
   (components/keptPage.ts), as the browser does for itself: a page drawn from the disk can start before the browser has
   given the text back, and is then left without it. Never a password, nor what is typed in a window over the page (the cart, its
   checkout): a load closes those, so the browser would not give it back either. A text here, as the first script of the
   page needs it before any file of the site is there. */
export const TYPED = "bastah-typed";
/** (not a search: a browser does not give those back in a store, and one filled again would open its list) */
export const BOXES = 'input:not([type]):not([enterkeyhint="search"]),input[type="text"]:not([enterkeyhint="search"]),input[type="email"],input[type="tel"],textarea';
/** Each box he can write in, not in a window over the page, with a name of its own (the nth of its kind) */
const typedBoxes = `[].filter.call(document.querySelectorAll('${BOXES}'),function(b){return !b.readOnly&&!b.closest('[role="dialog"]')}).map(function(b){var k=b.tagName+" "+b.id+" "+b.name;n[k]=(n[k]||0)+1;return[k+" "+n[k],b]})`;
const carryTyped = `window.bastahBoxes=function(){var n={};return ${typedBoxes}};window.bastahTyped=function(disk){try{var t=disk&&history.state&&history.state.bastahText||window.bastahBoxes().filter(function(x){return x[1].value}).map(function(x){return[x[0],x[1].value]});if(t.length)sessionStorage.setItem("${TYPED}",JSON.stringify({at:window.location.href,text:t}))}catch(e){}};`;

/* A browser that may save a page also draws it from the disk on Back without asking (when it didn't keep it whole), and a
   phone's browser does when it brings a closed tab back: old prices, or a page from before an update. Such a page is
   covered before anything of it shows, and loaded again with what he typed in it: from the history's
   entry; without one (he left as he typed) once the browser has given it back, which is waited for, two seconds at most, and
   not at all on a page with nothing to write in (app/layout.tsx's first script). Only Chrome says it this early (deliveryType); for the
   others components/keptPage.ts calls the same bastahFromDisk. A reload always asks, so it is never twice. */
const fromDisk = `window.bastahFromDisk=function(){if(window.bastahFromDisk.on)return;window.bastahFromDisk.on=1;document.documentElement.style.opacity="0";var n=0,go=function(){var b=window.bastahBoxes();if(!(history.state&&history.state.bastahText)&&b.length&&!b.some(function(x){return x[1].value})&&n<200){n+=document.readyState==="complete"?20:1;return setTimeout(go,10)}window.bastahTyped(true);window.location.reload()};document.readyState==="loading"?document.addEventListener("DOMContentLoaded",go):go()};`;
export const diskCopyScript = `${carryTyped}${fromDisk}try{var o=performance.getEntriesByType("navigation")[0];if(o&&o.deliveryType==="cache"&&o.type!=="reload")window.bastahFromDisk()}catch(e){}`;
