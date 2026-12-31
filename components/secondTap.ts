import { PHONE } from "./scrollLock";

/** On a phone, whether a press comes too soon after `since` (when the question it answers was asked, or what lay over it
    went away) to be meant: the second tap of a quick double tap lands on what has just taken the button's place, and
    said yes to "Delete?" before anyone read it. From the tablet layout up it is never too soon. */
export const secondTap = (since: number): boolean => Date.now() - since < 600 && !!window.matchMedia?.(PHONE).matches;
