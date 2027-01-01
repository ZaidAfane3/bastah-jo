"use client";

import { useCallback, useState } from "react";
import type { Lang } from "./content";

/* A message kept on the screen (a mistake under a box, "Saved", why something was refused) is kept as HOW to say it, never as
   ready words: a visitor who switches the language while it shows then reads it in the new language too. Ready words
   stayed in the old one until the button was pressed again (language check, 1 Jan 2027).

     const [error, setError] = useMsg(lang);                    // in the place of useState("")
     setError((l) => words[l].wrongCode);                       // not setError(w.wrongCode): the types refuse it
     setError("");                                              // gone

   One that goes when what is typed changes: useSaid and useBoxErrors (useSending.ts). In Diwan: useDiwanMsg (diwan/ui.tsx).
   One for each box: useMsgs. In an object of its own state ({ tone, text }) the text is a Msg, called with the page's language while drawing.
   components/message.test.ts looks for ready words kept by any page. */
export type Msg = (l: Lang) => string;

/** A message and how to set it. What is given back is ready to draw, in `lang`; "" when there is none. */
export function useMsg(lang: Lang): [string, (m: Msg | "") => void] {
  const [msg, setMsg] = useState<{ say: Msg } | null>(null);
  return [msg ? msg.say(lang) : "", useCallback((m: Msg | "") => setMsg(m ? { say: m } : null), [])];
}

/** A message for each box of a form, by the box's name. */
export type Msgs<K extends string = string> = Partial<Record<K, Msg>>;

/** The same for a form that marks each box: in the place of useState<Partial<Record<K, string>>>({}). Given back ready to draw;
    set with the messages themselves, or with what to make of the ones there now. */
export function useMsgs<K extends string = string>(
  lang: Lang,
): [Partial<Record<K, string>>, (next: Msgs<K> | ((was: Msgs<K>) => Msgs<K>)) => void] {
  const [msgs, setMsgs] = useState<Msgs<K>>({});
  const drawn: Partial<Record<K, string>> = {};
  for (const k in msgs) {
    const say = msgs[k];
    if (say) drawn[k] = say(lang);
  }
  return [drawn, setMsgs];
}
