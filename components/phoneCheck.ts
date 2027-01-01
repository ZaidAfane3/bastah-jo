import type { CodeAnswer, PublicAccount } from "./accounts";
import type { Lang } from "./content";
import type { StepAnswer } from "./EmailCodeStep";
import { merchantCall, type Said } from "./merchantApi";
import { pageTab } from "./pageStorage";
import { whyRefused } from "./whyRefused";

/* Checking the account's mobile with a code by WhatsApp (app/api/account/phone), for the two places that do it: the step
   after the emailed code at sign-up (PhoneCheckStep.tsx) and the card in Settings (PhoneCheckCard.tsx). Both only while the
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

export type PhoneSend = {
  answer: StepAnswer;
  /** the number, partly hidden ("": the server named none) */
  to: string;
  /** it is checked already, nothing was sent */
  checked: boolean;
  /** the account's password is needed first, or was wrong. The sign-up's step sends none: needed there, its hour is over. */
  password?: "needed" | "wrong";
};

/** Asks for a code to the account's own number. `password`: the account's, in Settings. */
export async function sendPhoneCode(lang: Lang, password?: string): Promise<PhoneSend> {
  const r = await merchantCall(PATH, "POST", { send: true, lang, ...(password === undefined ? {} : { password }) }, { fresh: true });
  const x = r?.data.result;
  return {
    answer: asStep(r),
    to: typeof r?.data.to === "string" ? r.data.to : "",
    checked: r?.data.checked === true,
    ...(x === "password-needed" ? { password: "needed" } : x === "wrong-password" ? { password: "wrong" } : {}),
  };
}

/** The code typed. "ok": the number is checked. */
export const checkPhoneCode = async (code: string): Promise<StepAnswer> => asStep(await merchantCall(PATH, "POST", { code }, { fresh: true }));

/* ---------------- the sign-up's step, kept in this tab ----------------
   The account is made before the step, so the page loaded again on it has no sign-up waiting any more: this brings the
   step back, with the code already sent, and goes once the step ends (or with the account: forgetAccount.ts). */

const STEP = "bastah-phone-step";
/* as long as the server asks for no password (app/api/account/phone) */
const STEP_MS = 60 * 60_000;
/** `account`: the one just made; `to`, `sent`, `locked`: what its first code came to, once the server answered */
export type PhoneStep = { account: PublicAccount; at: number; to?: string; sent?: boolean; locked?: boolean };

export function phoneStep(): PhoneStep | null {
  try {
    const x = JSON.parse(pageTab.getItem(STEP) ?? "null") as PhoneStep | null;
    return typeof x?.account?.email === "string" && typeof x.at === "number" ? x : null;
  } catch {
    return null;
  }
}
export function keepPhoneStep(x: PhoneStep | null): void {
  try {
    if (x) pageTab.setItem(STEP, JSON.stringify(x));
    else pageTab.removeItem(STEP);
  } catch {
    /* storage blocked: a page loaded again won't have the step */
  }
}
export const stepOver = (x: PhoneStep): boolean => Date.now() - x.at > STEP_MS;
