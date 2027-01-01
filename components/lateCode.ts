/** Code a page asks for by itself after it opened (a pop-up's card), not for something he pressed. It never costs him the
    page: it is asked for only once the page has loaded, as a file that fails before that has the whole page loaded again
    (loadFailScript.ts), and null when it did not come (no connection, or Bastah was updated since the page opened). The
    next one who asks tries again. */
export async function lateCode<T>(load: () => Promise<T>): Promise<T | null> {
  if (document.readyState !== "complete") await new Promise((done) => window.addEventListener("load", done, { once: true }));
  return load().catch(() => null);
}
