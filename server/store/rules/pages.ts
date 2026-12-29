import { same } from "@/components/store/item";
import { pagesRule as pagesKind } from "@/components/store/design";
import { enforcePagesSave, startPages } from "@/server/infoPages";
import type { Tx } from "../change";

/** After a change of the pages or the design (server/store/design.ts), inside its transaction. His pages: formatted text
    cleaned again here (server/infoPages.ts). A live store that never saved its pages keeps the legal pages' text as it is now. */
export async function keptPages(t: Tx): Promise<void> {
  const pages = await t.held.value("pages");
  if (!same(pages, await t.was("pages"))) {
    const kept = enforcePagesSave(pagesKind.write(pages));
    if (kept === null) return;
    t.held.setValue("pages", pagesKind.read(JSON.parse(kept)));
    /* the page can't tell what was made of them: it reads them again (components/store/design.ts designMine) */
    t.say({ fixed: null });
  } else if (!pages.saved && (await t.held.value("design")).config) {
    t.held.setValue("pages", { list: await startPages(t.client, t.a.id), saved: true });
  }
}
