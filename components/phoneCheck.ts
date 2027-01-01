import type { CodeAnswer } from "./accounts";
import type { Lang } from "./content";
import type { StepAnswer } from "./EmailCodeStep";
import { merchantCall, type Said } from "./merchantApi";
import { whyRefused } from "./whyRefused";

/* Checking the account's mobile with a code by WhatsApp (app/api/account/phone), for the two places that do it: the step
   after the emailed code at sign-up (SignupForm.tsx) and the card in Settings (PhoneCheckCard.tsx). Both only while the
   server says WhatsApp codes are on. */

const PATH = "/api/account/phone";

/* the server's answer as the code page says it */
function asStep(r: Said): StepAnswer {
  const x = r?.data.result;
  if (r?.status === 200 && x === "ok") return "ok";
  const known: CodeAnswer[] = ["wrong", "expired", "too-many", "locked", "slow-down", "send-failed"];
  const found = known.find((k) => k === x) ?? (x === "unavailable" ? "send-failed" : null);
  return found ?? (r && whyRefused("en", r) ? { refused: r } : "error");
}

/** Asks for a code to the account's own number. `to`: that number, partly hidden; `checked`: it already is, nothing was sent. */
export async function sendPhoneCode(lang: Lang): Promise<{ answer: StepAnswer; to: string; checked: boolean }> {
  const r = await merchantCall(PATH, "POST", { send: true, lang }, { fresh: true });
  return { answer: asStep(r), to: typeof r?.data.to === "string" ? r.data.to : "", checked: r?.data.checked === true };
}

/** The code typed. "ok": the number is checked. */
export const checkPhoneCode = async (code: string): Promise<StepAnswer> => asStep(await merchantCall(PATH, "POST", { code }, { fresh: true }));
