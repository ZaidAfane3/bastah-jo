import { cleanRichBi } from "@/components/safeDesign";
import type { InfoPage } from "@/components/InfoPages";
import { pagesRule } from "@/components/store/design";
import { startingPages } from "./legalPages";
import { savedKeys, type Reader } from "./store/values";
import { isObj } from "@/components/isObj";

/* A save of the store's info pages ("seen-pages", server/store/rules/pages.ts) as the server keeps it. The browser's copy is never
   trusted: each page's formatted text is cleaned again by the same rules the store reads it with
   (components/safeDesign.ts cleanRich: no HTML, only the blocks, marks and safe links the editor makes).

   What the editor adds to a page beside its texts:
   - rich: the formatted text
   - auto: «استخدم السياسة التلقائية» on a policy
   - pol: a policy of his own («+ سياسة جديدة»)
   Only these fields (and "legal", one of the three policies) are looked at; everything else of the list is saved as it
   came (the store's readers check it). */

const LEGAL = ["returns", "terms", "privacy"];

/** The list to keep instead of the one sent, or null when the one sent is kept as it is (or is not a list) */
export function enforcePagesSave(raw: string): string | null {
  let list: unknown;
  try {
    list = JSON.parse(raw);
  } catch {
    return null;
  }
  if (!Array.isArray(list)) return null;
  let changed = false;
  const out = list.map((p) => {
    if (!isObj(p)) return p;
    const next: Record<string, unknown> = { ...p };
    if ("rich" in next) {
      const rich = cleanRichBi(next.rich);
      if (rich === undefined) delete next.rich;
      else next.rich = rich;
    }
    if ("auto" in next && next.auto !== true) delete next.auto;
    if ("pol" in next && next.pol !== true) delete next.pol;
    if ("legal" in next && !(typeof next.legal === "string" && LEGAL.includes(next.legal))) delete next.legal;
    if (JSON.stringify(next) !== JSON.stringify(p)) changed = true;
    return next;
  });
  return changed ? JSON.stringify(out) : null;
}

/** The pages of a store that saved none of its own: a live one has the policies its customers see (server/legalPages.ts),
    one not live yet starts with none (components/InfoPages.tsx starterPages) */
export async function startPages(q: Reader, accountId: string): Promise<InfoPage[]> {
  if (!(await savedKeys(q, accountId, ["seen-storefront"])).size) return [];
  return pagesRule.read(JSON.parse(await startingPages(q as Parameters<typeof startingPages>[0], accountId))).list;
}
