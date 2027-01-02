import type { AiAppId } from "@/components/aiApps";

/* The name that changes by itself in "Bastah in Claude" (AppTurn.tsx): which app is shown, how long each stays, and when it
   waits. Plain code with no React, so its test runs it with a clock of its own (appTurn.test.tsx). */

/** The apps in turn, and how long each name stays, in milliseconds (owner, 1 Jan 2027: 5, 5 and 3 seconds), then round again */
export const APP_TURNS: readonly { app: AiAppId; ms: number }[] = [
  { app: "claude", ms: 5000 },
  { app: "chatgpt", ms: 5000 },
  { app: "perplexity", ms: 3000 },
];

/** Calls `show` with the place of the next app each time one's turn is over. It starts from the first, which is already on
    the page. It waits while the tab is hidden, while `el` is off the screen and while the visitor asks for less motion; the
    name on screen then gets its whole time again. Returns what stops it for good. */
export function startAppTurns(el: Element, show: (at: number) => void): () => void {
  const less = window.matchMedia("(prefers-reduced-motion: reduce)");
  let at = 0;
  let onScreen = false;
  let timer: ReturnType<typeof setTimeout> | undefined;
  const follow = () => {
    clearTimeout(timer);
    if (!onScreen || document.hidden || less.matches) return;
    timer = setTimeout(() => {
      at = (at + 1) % APP_TURNS.length;
      show(at);
      follow();
    }, APP_TURNS[at].ms);
  };
  const io = new IntersectionObserver((seen) => {
    onScreen = seen[seen.length - 1].isIntersecting;
    follow();
  });
  io.observe(el);
  document.addEventListener("visibilitychange", follow);
  less.addEventListener("change", follow);
  return () => {
    clearTimeout(timer);
    io.disconnect();
    document.removeEventListener("visibilitychange", follow);
    less.removeEventListener("change", follow);
  };
}
