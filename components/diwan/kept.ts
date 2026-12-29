import { pageLocal } from "../pageStorage";

/* What each staff member left open or closed in Diwan, kept in this browser: who (the signed-in email) -> a list of ids.
   The settings page's cards (Fold.tsx) and the menu's sections (Shell.tsx). Storage off or broken: nothing is kept. */
type Kept = Record<string, string[]>;

export function keptPerStaff(key: string) {
  const all = (): Kept => {
    try {
      const v = JSON.parse(pageLocal.getItem(key) ?? "{}") as Kept | null;
      return v && typeof v === "object" ? v : {};
    } catch {
      return {};
    }
  };
  const of = (who: string): string[] => {
    const mine = all()[who];
    return Array.isArray(mine) ? mine : [];
  };
  return {
    of,
    set(who: string, id: string, on: boolean) {
      try {
        const rest = of(who).filter((x) => x !== id);
        pageLocal.setItem(key, JSON.stringify({ ...all(), [who]: on ? [...rest, id] : rest }));
      } catch {
        /* not kept: it only starts as it does for anyone new next time */
      }
    },
  };
}
