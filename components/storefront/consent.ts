"use client";

import { useCallback, useEffect, useState } from "react";
import { pageLocal } from "../pageStorage";

/* What a visitor of a public store allowed (owner, 29 Dec 2026): one answer for each tool that sends his visit to another
   company, in this store and this browser only. Yes to one is never yes to another, nor to another store.
   Who is asked: visitors in Europe and the UK (cookieCountries.ts), before anything runs. A yes is kept; after a no he is
   asked again when he comes back a day or more later (he may only have been looking around). Everyone else is not asked:
   the tool runs until he turns it off himself from the footer's «خيارات الكوكيز» / "Cookie choices", and that no is kept for
   good. A tool in ASKS_ALL asks everyone wherever he is.
   A tool is added with its words (ConsentNotice.tsx consentWords); whoever runs it reads `choices` and does nothing
   before "yes". */

export type ConsentTool = "analytics" | "advertising";
/** The tools every visitor is asked about, wherever he is */
const ASKS_ALL: Record<ConsentTool, boolean> = { analytics: false, advertising: false };
export type Choice = "yes" | "no";
/* undefined: not read yet (nothing is asked or run meanwhile); null: he is to be asked */
export type Choices = Partial<Record<ConsentTool, Choice | null>>;

/** How long a no holds, where he is asked, before he is asked again */
export const ASK_AGAIN_MS = 24 * 60 * 60_000;
export const consentKey = (slug: string, tool: ConsentTool) => `bastah-consent:${slug.toLowerCase()}:${tool}`;
/** His answer; `europe`: he is where stores ask first (cookieCountries.ts) */
export function keptChoice(slug: string, tool: ConsentTool, europe: boolean): Choice | null {
  const asks = europe || ASKS_ALL[tool];
  try {
    const v = pageLocal.getItem(consentKey(slug, tool));
    if (v === "yes") return v;
    /* a no is kept with its time; one from later than now (the clock was wrong) is not trusted to end */
    const no = /^no:(\d{1,15})$/.exec(v ?? "");
    if (!asks) return no ? "no" : "yes";
    const since = no ? Date.now() - Number(no[1]) : -1;
    return since >= 0 && since < ASK_AGAIN_MS ? "no" : null;
  } catch {
    /* storage blocked: a no could not be kept, so nothing runs by itself */
    return asks ? null : "no";
  }
}
export function keepChoice(slug: string, tool: ConsentTool, choice: Choice): void {
  try {
    pageLocal.setItem(consentKey(slug, tool), choice === "no" ? `no:${Date.now()}` : choice);
  } catch {
    /* storage blocked: it holds for this page, and he is asked again next time */
  }
}

/** Which tools the notice asks about: the ones with no answer now, or all of them when he opened it again himself */
export const toolsAsked = (tools: readonly ConsentTool[], choices: Choices, again: boolean): ConsentTool[] => tools.filter((t) => (again ? choices[t] !== undefined : choices[t] === null));

export type ConsentSeat = {
  choices: Choices;
  /** the tools the notice asks about now, none: no notice */
  asking: ConsentTool[];
  /** he opened it again himself, so it shows what he chose before */
  again: boolean;
  /** the footer's «خيارات الكوكيز» / "Cookie choices"; none in a store with no tool */
  reopen?: () => void;
  answer: (tool: ConsentTool, choice: Choice) => void;
  close: () => void;
};

/** `slug`: the store's own mark (publicStore.ts seat). `tools`: what this store has turned on (none in every place that is
    not the public store). `quiet`: not the moment to ask (the store is still opening, or his cart or his own pages are open).
    `europe`: he is where stores ask first. */
export function useConsent(slug: string, tools: readonly ConsentTool[], quiet: boolean, europe: boolean): ConsentSeat {
  const [choices, setChoices] = useState<Choices>({});
  const [again, setAgain] = useState(false);
  const named = tools.join();
  useEffect(() => {
    /* a store shown in a frame is a preview in another page: nobody is asked and nothing runs */
    if (!named || window.top !== window) return setChoices({});
    const list = named.split(",") as ConsentTool[];
    const read = () => setChoices(Object.fromEntries(list.map((t) => [t, keptChoice(slug, t, europe)])));
    read();
    /* answered in another tab */
    const other = (e: StorageEvent) => (e.key === null || list.some((t) => e.key === consentKey(slug, t))) && read();
    window.addEventListener("storage", other);
    return () => window.removeEventListener("storage", other);
  }, [slug, named, europe]);

  const answer = useCallback(
    (tool: ConsentTool, choice: Choice) => {
      keepChoice(slug, tool, choice);
      setChoices((c) => ({ ...c, [tool]: choice }));
    },
    [slug],
  );
  const reopen = useCallback(() => setAgain(true), []);
  const close = useCallback(() => setAgain(false), []);
  return { choices, asking: quiet ? [] : toolsAsked(tools, choices, again), again, reopen: Object.keys(choices).length ? reopen : undefined, answer, close };
}
