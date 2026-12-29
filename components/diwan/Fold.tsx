"use client";

import { useEffect, useLayoutEffect, useRef, useState, type ReactNode, type Ref } from "react";
import { pageLocal } from "../pageStorage";
import { Badge, card, useStaff, useT } from "./ui";

/* A card of the settings page that opens and closes from its header (owner, 29 Dec 2026). It starts closed, then as this
   staff member left it in this browser. A closed card stays on the page, so what is typed in it is kept, the header says
   it is not saved, and the browser's find still reaches its words (hidden="until-found"). */

const KEY = "diwan-settings-open";
/* a closing card's words stay until it has folded (the transition below) */
const FOLD_MS = 300;

type Kept = Record<string, string[]>;
/* who (the signed-in staff member's email) -> the cards left open; storage off or broken: none */
function readAll(): Kept {
  try {
    const v = JSON.parse(pageLocal.getItem(KEY) ?? "{}") as Kept | null;
    return v && typeof v === "object" ? v : {};
  } catch {
    return {};
  }
}
const leftOpen = (who: string, id: string) => {
  const mine = readAll()[who];
  return Array.isArray(mine) && mine.includes(id);
};
function keepOpen(who: string, id: string, open: boolean) {
  try {
    const all = readAll();
    const mine = (Array.isArray(all[who]) ? all[who] : []).filter((x) => x !== id);
    pageLocal.setItem(KEY, JSON.stringify({ ...all, [who]: open ? [...mine, id] : mine }));
  } catch {
    /* not kept: the card only starts closed next time */
  }
}
const linked = (id: string) => typeof window !== "undefined" && window.location.hash === `#${id}`;

export type FoldFrame = {
  /** its address on the page (/diwan/settings#id opens it) and its name in what is remembered */
  id: string;
  title: string;
  sub?: ReactNode;
  /** how it stands, in a word beside its name ("On") */
  word?: string;
  /** what must be filled in: the card starts open, whatever was left, with this note */
  needs?: string;
};

/** `typed`: whether something in it is not saved; `problem`: a save refused or a change made by someone else, which opens
    it; `mark`: before its name; `aside`: beside the header while it is open; `hold`: the card itself */
export function Fold({ id, title, sub, word, needs, soon = false, typed, problem = false, mark, aside, hold, children }: FoldFrame & {
  soon?: boolean; typed?: () => boolean; problem?: boolean; mark?: ReactNode; aside?: ReactNode; hold?: Ref<HTMLElement>; children: ReactNode;
}) {
  const t = useT();
  const who = useStaff()?.email ?? "";
  const [open, setOpen] = useState(() => !!needs || problem || linked(id) || leftOpen(who, id));
  /* folded all the way: only then are its words put away */
  const [away, setAway] = useState(!open);
  const [unsaved, setUnsaved] = useState(false);
  const top = useRef<HTMLDivElement>(null);
  const body = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (problem || needs) setOpen(true);
  }, [problem, needs]);
  /* after every change of the card: the boxes know by then what is typed (settings/parts.tsx) */
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(() => setUnsaved(!!typed?.()));
  useEffect(() => {
    if (open) return setAway(false);
    const timer = setTimeout(() => setAway(true), FOLD_MS);
    return () => clearTimeout(timer);
  }, [open]);
  /* React writes `hidden` as on or off only */
  useLayoutEffect(() => {
    if (away && !open) body.current?.setAttribute("hidden", "until-found");
    else body.current?.removeAttribute("hidden");
  }, [away, open]);
  /* a link to this card, from another page or this one: the cards are drawn after the settings load, too late for the
     browser's own jump */
  useEffect(() => {
    const go = () => {
      if (!linked(id)) return;
      setOpen(true);
      top.current?.scrollIntoView();
    };
    go();
    window.addEventListener("hashchange", go);
    return () => window.removeEventListener("hashchange", go);
  }, [id]);
  /* the browser's find stopped on words in it */
  useEffect(() => {
    const el = body.current;
    const found = () => setOpen(true);
    el?.addEventListener("beforematch", found);
    return () => el?.removeEventListener("beforematch", found);
  }, []);

  const flip = () => {
    setOpen(!open);
    keepOpen(who, id, !open);
  };
  return (
    <section ref={hold} className={`${card} !p-0`}>
      <div ref={top} id={id} className="flex scroll-mt-24 flex-wrap items-start gap-x-3">
        <h3 className="min-w-0 flex-1">
          <button
            type="button"
            data-fold
            aria-expanded={open}
            aria-controls={`${id}-body`}
            aria-labelledby={`${id}-name ${id}-state`}
            aria-describedby={sub ? `${id}-sub` : undefined}
            onClick={flip}
            className="flex w-full items-start gap-3 rounded-[18px] p-5 text-start transition hover:bg-fg/[0.03] focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary"
          >
            <span className="min-w-0 flex-1">
              <span className="flex flex-wrap items-center gap-x-2.5 gap-y-1">
                {mark}
                <span id={`${id}-name`} className={`text-base font-bold ${soon ? "text-muted" : ""}`}>{title}</span>
                <span id={`${id}-state`} className="flex flex-wrap items-center gap-2">
                  {soon ? <Badge>{t("Coming soon", "قريبًا")}</Badge> : word && <Badge>{word}</Badge>}
                  {needs && <Badge tone="amber">{t("Needs filling in", "يحتاج إلى تعبئة")}</Badge>}
                  {unsaved && !open && <Badge tone="amber">{t("Not saved yet", "لم يُحفظ بعد")}</Badge>}
                </span>
              </span>
              {sub && <span id={`${id}-sub`} className={`mt-0.5 text-sm font-normal text-muted ${open ? "block" : "line-clamp-1"}`}>{sub}</span>}
            </span>
            <svg viewBox="0 0 24 24" aria-hidden="true" className={`mt-1 h-4 w-4 shrink-0 transition-transform duration-300 motion-reduce:transition-none ${open ? "rotate-180" : ""}`} fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="m6 9 6 6 6-6" /></svg>
          </button>
        </h3>
        {aside && open && <div className="px-5 pb-4 sm:ps-0 sm:pt-5">{aside}</div>}
      </div>
      {/* not `inert` once folded: the browser's find would pass over it */}
      <div inert={!open && !away} className={`grid transition-[grid-template-rows] duration-300 ease-out motion-reduce:transition-none ${open ? "grid-rows-[1fr]" : "grid-rows-[0fr]"}`}>
        <div ref={body} id={`${id}-body`} className="min-h-0 overflow-hidden">
          <div className="px-5 pb-5">
            {needs && <p className="mb-4 rounded-xl bg-amber-500/10 px-3 py-2 text-sm text-amber-900 ring-1 ring-amber-500/30">{needs}</p>}
            {children}
          </div>
        </div>
      </div>
    </section>
  );
}

/** Cards about one thing, under its heading */
export function FoldGroup({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="min-w-0">
      <h2 className="mb-3 text-lg font-bold">{title}</h2>
      <div className="grid gap-3">{children}</div>
    </section>
  );
}
