/* A page sent in steps: a part that came waits hidden (`<div hidden id="S:1">`) until a small script puts it in its place,
   and a store's part waits with that script for its theme's styles (components/storefront/themeStyles.tsx). The page's code
   may be running by then. Told of anything new meanwhile (the visitor's language), React throws the waiting part away and
   draws it again by itself, seconds of work on an old phone. So such news waits for the parts that have come. */
const waits = () =>
  !!document.querySelector('div[hidden][id^="S:"]') || [...document.querySelectorAll<HTMLLinkElement>('link[rel="stylesheet"][data-precedence="dynamic"]')].some((l) => !l.sheet);

/* (a file that never comes is not waited for longer than this) */
const LONGEST = 10_000;

/** Runs `then` once the parts of the page that have come are in their place: at once when none waits. Gives back how to call it off. */
export function whenPlaced(then: () => void): () => void {
  if (!waits()) {
    then();
    return () => {};
  }
  const from = Date.now();
  const timer = setInterval(() => {
    if (waits() && Date.now() - from < LONGEST) return;
    clearInterval(timer);
    then();
  }, 16);
  return () => clearInterval(timer);
}
