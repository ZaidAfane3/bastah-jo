"use client";

import { useServerInsertedHTML } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import type { Lang } from "./content";
import { signedInAs } from "./demoSandbox";
import { pageLocal } from "./pageStorage";

/* The room of what a dashboard page knows only once the server answered. It was put in then, and everything under it
   moved down. This browser keeps how much it took the last time, for the account, and the page starts with that room:
   - `above`, `greet`: what stands over the home page's cards (his plan, the setup's ribbon) and the greeting with the
     store's name, two heights for this width and language (Dashboard.tsx);
   - `rooms`: on a phone, the home page's blocks whose height comes with the data (a note under a figure, a goal or none, a
     long name), each marked data-room once it is read (listShapes.tsx HOME_ROOM); for the same width and language too;
   - `none`: the lists that were empty (globals.css .none-orders), whose page has a card in place of its rows;
   - `mark`: the bar has the courier proof's mark, which leaves less room for the page's name (DashboardBar.tsx ProofMark). */
const KEPT = "bastah-room:";
type Room = { w?: number; l?: string; above?: number; greet?: number; mark?: boolean; rooms?: Record<string, number>; none?: string };

/* for the first paint, long before the page's own code runs: globals.css .dk-proof-room and useHomeRoom draw from it */
/* (no account is the tour, whose store has a goal; `tourRoom`: the tour is running, so its dark bar has its place on a phone before it
   is drawn, DemoBoot.tsx DemoStrip) */
export const keptRoomCode = `try{var d=document.documentElement,m=localStorage.getItem("bastah-account");if(!m)d.style.setProperty("--home-goal","87px");var r=m&&JSON.parse(localStorage.getItem("${KEPT}"+m)||"null");if(r){if(r.mark)d.dataset.proofRoom="1";if(r.none)d.dataset.none=r.none;if(r.w===innerWidth&&r.l===d.lang){d.style.setProperty("--home-above",(+r.above||0)+"px");d.style.setProperty("--home-greet",(+r.greet||0)+"px");for(var k in r.rooms)if(r.rooms[k]>0&&r.rooms[k]<3000)d.style.setProperty("--home-"+k,r.rooms[k]+"px")}}}catch(e){}try{if(sessionStorage.getItem("bastah-demo")==="1")d.dataset.tourRoom="1"}catch(e){}`;
export function KeptRoomScript() {
  const sent = useRef(false);
  useServerInsertedHTML(() => {
    if (sent.current) return null;
    sent.current = true;
    return <script dangerouslySetInnerHTML={{ __html: keptRoomCode }} />;
  });
  return null;
}

/** What is kept once `room` is added: the blocks not read yet keep the last height they had in this width and language */
export const joinRoom = (kept: Room, room: Room): Room => ({
  ...kept,
  ...room,
  ...(room.w && { rooms: { ...(kept.w === room.w && kept.l === room.l && kept.rooms), ...room.rooms } }),
});

/** Keeps it for the account's next page */
export function keepRoom(room: Room) {
  const who = signedInAs();
  if (!who) return;
  try {
    pageLocal.setItem(KEPT + who, JSON.stringify(joinRoom(JSON.parse(pageLocal.getItem(KEPT + who) ?? "{}") as Room, room)));
  } catch {
    /* storage blocked: the page moves, as before */
  }
}

/** A list was read: whether it is empty (undefined: not read yet) */
export function useKeepNone(list: "orders" | "products", empty: boolean | undefined) {
  useEffect(() => {
    if (empty === undefined || !signedInAs()) return;
    const was = (document.documentElement.dataset.none ?? "").split(" ").filter((l) => l && l !== list);
    const none = [...was, ...(empty ? [list] : [])].join(" ");
    document.documentElement.dataset.none = none;
    keepRoom({ none });
  }, [list, empty]);
}

/** The home page's. `settled`: what stands there is known now. Gives the empty room the page starts with, and what its
    greeting takes. */
export function useHomeRoom(settled: boolean, lang: Lang) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = ref.current;
    const page = el?.parentElement;
    if (!settled || !el || !page || typeof ResizeObserver === "undefined") return;
    const who = signedInAs();
    const keep = () => {
      /* (logged out meanwhile: nothing of him is kept again) */
      if (!who || signedInAs() !== who) return;
      const above = el.offsetTop - page.offsetTop - parseFloat(getComputedStyle(page).paddingTop);
      const rooms: Record<string, number> = {};
      if (window.innerWidth < 768) for (const b of page.querySelectorAll<HTMLElement>("[data-room]")) rooms[b.dataset.room ?? ""] = b.offsetHeight;
      keepRoom({ w: window.innerWidth, l: lang, above: Math.max(0, Math.round(above)), greet: el.offsetHeight, rooms });
    };
    /* a line shut or the ribbon gone changes the page's height */
    const seen = new ResizeObserver(keep);
    seen.observe(page);
    return () => seen.disconnect();
  }, [settled, lang]);
  /* on a phone the greeting keeps its room until the name's font is in too: a name can take a second line without it */
  const [free, setFree] = useState(false);
  useEffect(() => {
    if (!settled) return;
    const t = setTimeout(() => setFree(true), window.innerWidth < 768 ? 2000 : 0);
    return () => clearTimeout(t);
  }, [settled]);
  return {
    /* the space the next one keeps from it is taken back: with nothing kept it takes no room at all */
    above: settled ? null : (
      <div aria-hidden className="-mb-6 h-[var(--home-above,0px)]">
        {/* drawn as a card on its way, not as an empty gap over the greeting (owner, 29 Dec 2026) */}
        <div className="h-[max(0px,calc(100%-24px))] animate-pulse rounded-[18px] bg-fg/[0.06] motion-reduce:animate-none" />
      </div>
    ),
    /* (a phone: exactly it, as the name can take a second line until its own font is in) */
    greet: { ref, style: free ? undefined : { minHeight: "var(--home-greet)" } },
    greetClass: free ? "" : "max-md:h-[var(--home-greet,auto)]",
  };
}
