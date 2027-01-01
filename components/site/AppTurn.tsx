"use client";

import { useEffect, useRef, useState } from "react";
import { AI_APP_IDS, AI_APPS, type AiAppId } from "@/components/aiApps";
import { SHOW_CLAUDE_ICON } from "@/components/claudeConnect";
import { useSiteLang } from "@/components/useSiteContent";
import { APP_TURNS, startAppTurns } from "./appTurns";
import type { Bi } from "./words";
import "./appTurn.css";

/* The AI apps Bastah works with, on the page about them (claude.tsx) and its loading screen (SiteSkeleton.tsx): each
   company's own mark, the name that changes by itself in the title, and the line that names the three. */

/** An app's own mark, as its company draws it: never recoloured, and always on a light surface (ChatGPT's is black) */
export const AppMark = ({ app }: { app: AiAppId }) =>
  app === "claude" && !SHOW_CLAUDE_ICON ? null : (
    /* eslint-disable-next-line @next/next/no-img-element -- a small fixed logo */
    <img src={AI_APPS[app].mark} alt="" width={28} height={28} />
  );

/** The name that changes by itself: Claude, ChatGPT, Perplexity (appTurns.ts has the times). The names lie on top of each
    other, so the line keeps the width of the longest and nothing moves. `all`: the three in words, which is what a screen
    reader and a search engine read, and what everyone sees with less motion asked for. `still`: it stays on the first. */
export function AppTurn({ all, still = false }: { all: string; still?: boolean }) {
  const box = useRef<HTMLSpanElement>(null);
  const [turn, setTurn] = useState<{ now: number; was: number | null }>({ now: 0, was: null });
  useEffect(() => {
    if (still || !box.current) return;
    return startAppTurns(box.current, (now) => setTurn((t) => ({ now, was: t.now })));
  }, [still]);
  return (
    <>
      <span className="turn-all">{all}</span>
      <span ref={box} className="turn" aria-hidden="true">
        {APP_TURNS.map(({ app }, i) => (
          <span key={app} data-turn={i === turn.now ? "on" : i === turn.was ? "off" : undefined}>
            <AppMark app={app} />
            <bdi>{AI_APPS[app].name}</bdi>
          </span>
        ))}
      </span>
    </>
  );
}

/** A page's title with the changing name at its end, for PageHero's `heading` */
export function AppTitle({ title, still }: { title: { before: Bi; highlight: Bi }; still?: boolean }) {
  const lang = useSiteLang();
  return (
    <>
      {title.before[lang]} <AppTurn all={title.highlight[lang]} still={still} />
    </>
  );
}

/** The three apps with their marks, always there under the title */
export function WorksWith({ label }: { label: Bi }) {
  const lang = useSiteLang();
  return (
    <p className="works-with">
      <span>{label[lang]}</span>
      {AI_APP_IDS.map((app) => (
        <b key={app}>
          <AppMark app={app} />
          <bdi>{AI_APPS[app].name}</bdi>
        </b>
      ))}
    </p>
  );
}
