/* Only for a store whose theme has a file of its own (components/storefront/themeStyles.tsx): on every other page `then`
   runs at once. The server writes the link to that file ahead of the store, and the browser holds the scripts after it
   until the file is there, the one that puts the store in its place among them (it waits hidden meanwhile, in
   `<div hidden id="S:1">`). The page's code may be running by then: told of anything new (the visitor's language), React
   throws the waiting store away and draws it again by itself, seconds of work on an old phone. So such news waits. */
const waits = () => {
  const links = [...document.querySelectorAll<HTMLLinkElement>('body > link[rel="stylesheet"][data-precedence="dynamic"]')];
  return links.some((l) => !l.sheet) || (links.length > 0 && !!document.querySelector('div[hidden][id^="S:"]'));
};

/* (a file that never comes is not waited for longer than this) */
const LONGEST = 10_000;

/** Runs `then` once the store that came is in its place: at once when none waits. Gives back how to call it off. */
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
