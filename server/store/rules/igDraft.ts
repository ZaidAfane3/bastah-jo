import type { DraftFacts, DraftPart } from "@/components/store/igDraft";
import type { Op } from "@/components/store/ops";
import { importedOf } from "@/server/instagram";
import { INSTAGRAM_POSTS } from "@/components/diwan/platformSettings";
import type { Tx } from "../change";

/** The most posts his account can list */
export const draftAhead = async (): Promise<DraftFacts> => ({ draftMost: INSTAGRAM_POSTS });

/** The posts of this op he imported already: they are products now, and stay out of the draft */
export async function draftCheck(t: Tx, op: Op): Promise<null> {
  const { put } = op as unknown as Extract<DraftPart, { put?: unknown }>;
  t.ctx.facts.imported = await importedOf(t.client, t.a.id, (put ?? []).map((x) => x.id));
  return null;
}
