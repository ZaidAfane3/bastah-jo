import { LIMITS, okHeardId } from "@/components/diwan/platformSettings";
import { cleanLine } from "@/components/safe";
import { answer, readJson, tooMany } from "@/server/auth";
import { seal } from "@/server/crypto";
import { db } from "@/server/db";
import { readSetting } from "@/server/settings";
import { merchantRoute } from "@/server/tickets";

export const dynamic = "force-dynamic";

/* The «كيف سمعت عن بسطة؟» / "How did you hear about Bastah?" pop-up (components/HeardAbout.tsx), asked once per account
   (owner, 15 Dec 2026). The account keeps the answer (accounts.heard_about, server/schema.ts); Diwan's list of
   choices is the platform setting heard_about, and «أخرى» / "Other" is always with them.

   GET: whether to ask now. { ask: true, done: false, choices } while the account has not answered or skipped it;
   { ask: false, done: true } otherwise (answered, skipped or made before the question: never asked again).
   POST { choice, note? }: the answer. `choice`: one of Diwan's choices' ids, "other" (`note`, his
   own words, optional, trimmed and cut to 120 letters) or "skip". The first answer is kept: a second one (another tab)
   changes nothing. Refused: "invalid" (400, a choice that is not on the list). */

export const GET = merchantRoute(async (_req, me) => {
  const set = await readSetting("heard_about");
  const { rows } = await (await db()).query(`SELECT heard_about_at IS NOT NULL AS done FROM accounts WHERE id = $1`, [me.id]);
  const done = rows[0]?.done === true;
  if (done) return answer({ result: "ok", ask: false, done });
  return answer({ result: "ok", ask: true, done: false, choices: set.choices });
});

export const POST = merchantRoute(async (req, me) => {
  if (tooMany(req, "heard-about", 20, 15)) return answer({ result: "slow-down" }, 429);
  const body = await readJson(req, 2_000);
  const set = await readSetting("heard_about");
  const choice = body?.choice;
  const known = choice === "skip" || choice === "other" || (okHeardId(choice) && set.choices.some((c) => c.id === choice));
  if (typeof choice !== "string" || !known) return answer({ result: "invalid" }, 400);
  /* his own words only with "other"; nothing written is kept as nothing */
  const note = choice === "other" ? cleanLine(body?.note ?? "", LIMITS.heardNote) : "";
  const { rowCount } = await (await db()).query(
    `UPDATE accounts SET heard_about = $2, heard_about_note = $3, heard_about_at = now() WHERE id = $1 AND heard_about_at IS NULL`,
    [me.id, choice, note ? seal(note) : null],
  );
  return answer({ result: "ok", saved: rowCount === 1 });
});
