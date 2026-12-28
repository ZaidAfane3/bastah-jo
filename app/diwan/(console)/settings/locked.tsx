"use client";

import { useEffect, useRef, useState } from "react";
import { sendChange } from "@/components/sendChange";
import { Dialog } from "@/components/diwan/dialogs";
import { Btn, field, send, useT } from "@/components/diwan/ui";
import { useSaveState } from "@/components/saveState";
import { saveFail, type SaveFail } from "@/components/diwan/saveFail";
import { PASSWORD } from "@/components/safe";
import { keepAtSignIn, takeKeptCard } from "@/components/diwan/signInAgain";
import type { PlatformSettings } from "@/components/diwan/platformSettings";
import { type Entry, useSaver } from "./parts";

/* What the locked settings share (the stores' legal pages, where the plans are paid to): read-only until an owner types
   his own password again. The server checks it and remembers it on this sign-in for 10 minutes
   (app/api/diwan/settings/unlock), and refuses to save without it. It remembers one unlock for the whole page: saving or
   locking one card ends the other's too. What was typed in a card locked that way, or by the 10 minutes, stays in it, and
   the next unlock brings it back; only "Lock without saving" lets it go. It is also kept over the sign-in when the staff
   session ends (signInAgain.tsx): back on the page, the card is locked with it, and the next unlock brings it back. */

export type LockedKey = "store_legal_templates" | "plan_cliq";

export const LockIcon = ({ open = false }: { open?: boolean }) => (
  <svg aria-hidden width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    <rect x="4.5" y="10.5" width="15" height="10" rx="2" />
    <path d={open ? "M8 10.5V7a4 4 0 0 1 7.6-1.7" : "M8 10.5V7a4 4 0 0 1 8 0v3.5"} />
  </svg>
);

/* What the server answered when unlocking or saving, in words */
export type LockProblem = "wrong" | "no-password" | "slow-down" | "owner-only" | "no-session" | "locked" | "kept" | "failed";

/** Why a card locked by itself: nothing was typed in it ("locked"), or something was and is kept ("kept") */
export const lockedWords = (t: (en: string, ar: string) => string, kept: boolean) =>
  `${t("Locked again: an unlock lasts 10 minutes, or until a locked card on this page is saved or locked.", "أُعيد القفل: يدوم فتح القفل 10 دقائق، أو حتى تُحفظ بطاقة مقفلة في هذه الصفحة أو تُقفل.")}${kept ? t(" What you typed is not saved yet, but it is kept: unlock to go on with it.", " ما كتبته لم يُحفظ بعد لكنه باقٍ: افتح القفل لتتابعه.") : ""}`;

const SERVER_PROBLEMS = ["wrong", "no-password", "slow-down", "owner-only", "no-session"] as const;

/** The card's saver with its lock */
export function useLockedSaver<K extends LockedKey>(key: K, e: Entry<K>) {
  const s = useSaver(key, e);
  const [unlocked, setUnlocked] = useState(false);
  const [asking, setAsking] = useState(false);
  const [why, setProblem] = useState<LockProblem | null>(null);
  const [state, setState] = useState<"idle" | "busy" | "saved" | SaveFail>("idle");
  /* "Save and lock" shows the save reaching the server (StatefulButton.tsx); the setting locks once it says so */
  const button = useSaveState();
  /* the saved value, to go back to when locking without saving */
  const kept = s.fill.value;

  /* something typed is held under the lock: said for as long as it is true, not once it was saved or replaced */
  const typed = JSON.stringify(s.value) !== JSON.stringify(s.was.current);
  const problem = !unlocked && typed ? "kept" : why;
  const now = useRef<unknown>(null);
  now.current = typed ? { value: s.value, was: s.was.current } : null;
  useEffect(() => {
    const back = takeKeptCard(key) as { value: PlatformSettings[K]; was: PlatformSettings[K] } | null;
    if (back) s.putBack(back.value, back.was);
    return keepAtSignIn(key, () => now.current);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  /* leaving the page (or locking) forgets the unlock on the server too */
  useEffect(() => {
    if (!unlocked) return;
    const lock = () => void sendChange("/api/diwan/settings/unlock", "DELETE", undefined, { fresh: true, leaving: true });
    window.addEventListener("pagehide", lock);
    /* the server's unlock lasts 10 minutes: the page locks itself at the same time */
    const timer = setTimeout(() => {
      setUnlocked(false);
      setProblem("locked");
    }, 10 * 60_000);
    return () => {
      window.removeEventListener("pagehide", lock);
      clearTimeout(timer);
      lock();
    };
  }, [unlocked]);
  /* locked without a save: the unsaved changes go */
  const discard = () => {
    s.setValue(kept);
    s.load();
  };

  const save = async () => {
    if (button.state === "success") return;
    setState("busy");
    button.start();
    s.starts();
    setProblem(null);
    const r = await send("/api/diwan/settings", "PUT", { key, value: s.value, was: s.was.current });
    if (r.ok) {
      s.kept(r.data.value);
      /* (the 10 minutes ended while it was saving) */
      setProblem(null);
      setState("saved");
      button.finish(true);
      button.afterSaved(() => setUnlocked(false));
      setTimeout(() => setState((x) => (x === "saved" ? "idle" : x)), 3000);
      return;
    }
    button.finish(false);
    if (r.status === 409 && r.data?.result === "changed") {
      s.refused(r.data);
      return setState("idle");
    }
    setState(r.status === 403 ? "idle" : saveFail(r));
    if (r.status === 403) {
      setUnlocked(false);
      /* this staff member may not change them any more: the changes go */
      if (r.data?.result === "owner-only") {
        discard();
        return setProblem("owner-only");
      }
      /* the unlock ended: what was typed stays, and his password is asked again */
      setProblem("locked");
      setAsking(true);
    }
  };
  const ask = () => {
    setProblem(null);
    setAsking(true);
  };
  const unlock = () => {
    setAsking(false);
    setProblem(null);
    setState("idle");
    setUnlocked(true);
  };
  const lock = () => {
    setUnlocked(false);
    discard();
  };
  return { s, kept, unlocked, asking, setAsking, problem, state, button, save, ask, unlock, lock };
}

/* Asks the signed-in owner for his own password; the server checks it (POST /api/diwan/settings/unlock) */
export function UnlockDialog({ what, title, body, hasPassword, problemText, onClose, onUnlocked }: {
  what: LockedKey; title: string; body: string; hasPassword: boolean; problemText: (p: LockProblem) => string; onClose: () => void; onUnlocked: () => void;
}) {
  const t = useT();
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<LockProblem | null>(null);
  const submit = async () => {
    if (!hasPassword || !password || busy) return;
    setBusy(true);
    setProblem(null);
    const r = await send("/api/diwan/settings/unlock", "POST", { password, for: what }, { fresh: true });
    setBusy(false);
    setPassword("");
    if (r.ok) return onUnlocked();
    const why = r.data?.result;
    setProblem((SERVER_PROBLEMS as readonly string[]).includes(why) ? (why as LockProblem) : "failed");
  };
  return (
    <Dialog
      title={title}
      body={hasPassword ? body : t("Unlocking needs your own Diwan password.", "فتح القفل يحتاج إلى كلمة مرورك في الديوان.")}
      onClose={onClose}
      onSubmit={submit}
      busy={busy}
      footer={
        hasPassword ? (
          <>
            <Btn type="button" kind="ghost" onClick={onClose} disabled={busy}>{t("Cancel", "إلغاء")}</Btn>
            <Btn type="submit" disabled={!password || busy}>{busy ? t("Checking…", "جارٍ التحقق…") : t("Unlock", "فتح القفل")}</Btn>
          </>
        ) : (
          <Btn type="button" onClick={onClose}>{t("Close", "إغلاق")}</Btn>
        )
      }
    >
      {hasPassword ? (
        <>
          <label htmlFor="setting-unlock-pw" className="mb-1 block text-sm font-medium">{t("Your password", "كلمة مرورك")}</label>
          <input
            id="setting-unlock-pw"
            data-autofocus
            type="password"
            autoComplete="current-password"
            maxLength={PASSWORD.max}
            dir="ltr"
            className={field}
            value={password}
            onChange={(x) => setPassword(x.target.value)}
            aria-invalid={problem === "wrong"}
            aria-describedby={problem ? "setting-unlock-problem" : undefined}
          />
          {problem && <p id="setting-unlock-problem" role="alert" className="mt-2 text-sm text-red-600">{problemText(problem)}</p>}
        </>
      ) : (
        <p role="alert" className="rounded-xl bg-red-500/10 px-3 py-2 text-sm text-red-700 ring-1 ring-red-500/25">
          {problemText("no-password")}
        </p>
      )}
    </Dialog>
  );
}
