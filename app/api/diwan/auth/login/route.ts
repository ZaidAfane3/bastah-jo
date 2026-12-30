import type { NextRequest } from "next/server";
import { emailOf } from "@/components/safe";
import { addressBusy, addressTry, answer, checkPassword, guarded, hashPassword, knownSigninPlace, noteSigninPlace, readJson, sameOrigin, SIGN_IN, signInTries } from "@/server/auth";
import { formOk } from "@/server/forms";
import { emailKey } from "@/server/crypto";
import { db } from "@/server/db";
import { dataKeyWorks } from "@/server/dataKey";
import { maskEmail } from "@/server/emailVerify";
import { audit, startStaffSession } from "@/server/staff";
import { deviceHash, deviceKnown, deviceRemembered, sendSigninCode, staffCodesOn, startSignin } from "@/server/staffSignin";
import { PASSWORD } from "@/components/safe";

export const dynamic = "force-dynamic";

/* A wrong email takes as long as a wrong password, so the answer doesn't tell which emails are staff */
let dummy: Promise<string> | null = null;
const dummyHash = () => (dummy ??= hashPassword("diwan-no-such-staff"));

/* The first step of a staff sign-in: email and password. A right password starts a sign-in that waits for the 6-digit
   code emailed to the member's address on file (server/staffSignin.ts): no staff session exists until the code is given
   to POST /api/diwan/auth/code, except on a browser remembered for this member (server/staffSignin.ts, where the code
   was typed before): there the right password signs in at once. Answers:
   - "ok" with step "done": signed in (a remembered browser), the staff cookie is set;
   - "ok" with step "code": `to` (the address, partly hidden), `mustChange` (a temporary password, replaced with the code),
     `sent` (false when the code could not go out this time, with `why`: "failed" the email failed, "slow-down" too many
     codes lately, "locked" too many wrong codes this hour: the code page says so and can ask for a new one);
   - "no-email" (503): Diwan can't send email at all (no RESEND_API_KEY / EMAIL_FROM on the server), so nobody can sign
     in; told only after the right password;
   - "wrong", "invalid", "slow-down", "forbidden". */
export const POST = guarded(async (req: NextRequest) => {
  if (!sameOrigin(req)) return answer({ result: "forbidden" }, 403);
  /* as a merchant's sign-in: a ceiling on every sign-in from one address, and the wrong ones (addressTry below) */
  if (addressBusy(req, "diwan-login", 60, SIGN_IN.minutes)) return answer({ result: "slow-down" }, 429);
  const body = await readJson(req, 2_000);
  if (!formOk("staffLogin", body)) return answer({ result: "invalid" }, 400);
  const email = emailOf(body?.email);
  const password = body?.password;
  if (!email || typeof password !== "string" || !password || password.length > PASSWORD.max) return answer({ result: "invalid" }, 400);
  /* counted as a wrong try until it turns out not to be one */
  const notWrong = addressTry(req, "diwan-login");
  if (!notWrong && !deviceHash(req)) return answer({ result: "slow-down" }, 429);

  const pool = await db();
  /* the server's data key is missing or wrong (server/dataKey.ts): the server's problem, not a wrong password, and not
     counted as a wrong try. The page says Diwan can't be reached right now. */
  if (!(await dataKeyWorks(pool))) return (notWrong?.(), answer({ result: "error" }, 503));
  const { rows } = await pool.query(
    `SELECT id, email, lang, password_hash, active, must_change_password FROM staff WHERE email_hash = $1`,
    [emailKey(email)],
  );
  const s = rows[0];
  /* as a merchant's sign-in (server/auth.ts signInTries): five wrong passwords on this email from one address and that
     address waits 15 minutes; wrong ones from everywhere together make each try wait longer, and at 50 hold the sign-in
     for 5 minutes except where the member signed in before, so nobody can keep a staff member out for long. Counted by the email typed, so an email that is not staff waits the same way. */
  const browser = await deviceKnown(req, String(s?.id ?? 0));
  if (!notWrong && !browser) return answer({ result: "slow-down" }, 429);
  const gate = signInTries(req, `diwan-login:${emailKey(email)}`, SIGN_IN["diwan-login"].account, SIGN_IN.minutes, browser);
  const wait = () => (notWrong?.(), answer({ result: "slow-down" }, 429));
  if (gate.blocked()) return wait();
  /* 50 wrong passwords on this email from everywhere together in 15 minutes: no password is checked for 5 minutes,
     except on a browser remembered for the member or from an address they signed in from before */
  if (gate.held() && !browser && !(s && (await knownSigninPlace(req, `s:${s.id}`)))) return wait();
  gate.failed();
  await gate.slowDown();
  const ok = await checkPassword(password, s?.password_hash ?? (await dummyHash()));
  if (!s || !s.active || !ok) {
    await audit(req, s ? String(s.id) : null, "staff.login_failed", s ? { type: "staff", id: s.id } : undefined, null, s ? (s.active ? undefined : { inactive: true }) : undefined);
    return answer({ result: "wrong" }, 401);
  }
  gate.passed();
  notWrong?.();

  const id = String(s.id);
  /* a browser remembered for THIS member, with the account's current password and email: signed in now, no code */
  if (await deviceRemembered(req, id, s.password_hash)) {
    const done = answer({ result: "ok", step: "done" });
    if (!(await startStaffSession(done, req, id, s.password_hash, true))) {
      await audit(req, id, "staff.login_failed", { type: "staff", id }, null, { changedDuringCheck: true });
      return answer({ result: "wrong" }, 401);
    }
    await pool.query(`UPDATE staff SET last_login_at = now() WHERE id = $1`, [id]);
    await noteSigninPlace(req, `s:${id}`);
    await audit(req, id, "staff.login", { type: "staff", id }, null, { twoStep: "remembered" });
    return done;
  }
  /* no way to send the code (the live server without an email provider): nobody gets in without one */
  if (!staffCodesOn()) {
    await audit(req, id, "staff.login_failed", { type: "staff", id }, null, { noEmail: true });
    return answer({ result: "no-email" }, 503);
  }
  const to = maskEmail(String(s.email));
  const mustChange = !!s.must_change_password;
  const res = answer({ result: "ok", step: "code", to, mustChange, sent: true });
  const ref = await startSignin(res, req, id, s.password_hash);
  /* the password was replaced or the account turned off while it was being checked: as a wrong password */
  if (!ref) {
    await audit(req, id, "staff.login_failed", { type: "staff", id }, null, { changedDuringCheck: true });
    return answer({ result: "wrong" }, 401);
  }
  await audit(req, id, "staff.password_ok", { type: "staff", id });
  /* always to the address on file, in the member's saved language (both while none is saved) */
  const sent = await sendSigninCode(req, ref, String(s.email), s.lang);
  if (sent === "sent") return res;
  const late = answer({ result: "ok", step: "code", to, mustChange, sent: false, why: sent === "off" ? "failed" : sent });
  res.cookies.getAll().forEach((c) => late.cookies.set(c));
  return late;
});
