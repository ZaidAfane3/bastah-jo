"use client";

import { useEffect, useId, useRef, useState } from "react";
import type { Lang } from "./content";
import { demoActive } from "./demoSandbox";
import { toBase64 } from "./fileBase64";
import { FileDrop } from "./FileDrop";
import { FILE_TIMEOUT, merchantCall } from "./merchantApi";
import { useMsg, type Msg } from "./message";
import type { Receipt } from "./planPay";
import { checkImage, cleanFileName, imageRules, uploadProblemFor } from "./safe";
import { bounceIfSuspended } from "./suspended";
import { whyRefused } from "./whyRefused";
import { StatusMark } from "./payLook";

/* The receipt of a CliQ transfer to Bastah, on the plan's payment page (PayPlan.tsx) and in the theme checkout
   (ThemePayPanel.tsx): the rest of the form (the transfer's number, "I've paid" and how long it takes) shows once the receipt
   is on the server (owner, 30 Dec 2026). The page holds it beside what he typed (useReceipt), so picking another plan keeps
   it. It goes to app/api/plan/receipt, and only staff and he can open it (ReceiptLink.tsx). The tour can upload
   nothing (its forms are locked: DemoBoot.tsx), so the step shows there as already done, with a sample receipt that can't be
   changed, and the whole payment stays in view: no file is read and nothing is sent. A guest outside the tour picks a file
   that is only looked at here. */

const API = "/api/plan/receipt";
/* what the server takes, named for the phone's own picker too */
const ACCEPT = "image/png,image/jpeg,image/webp,application/pdf,.png,.jpg,.jpeg,.webp,.pdf";

export const receiptWords = {
  en: {
    title: "Transfer receipt",
    add: "Upload the receipt",
    hint: "The picture or PDF your bank's app gives you",
    limit: "JPG, PNG, WebP or PDF, 5 MB at most",
    sending: "Uploading…",
    done: "Uploaded",
    change: "Change",
    slow: "Too many tries. Wait a few minutes and try again.",
    failed: "The receipt wasn't uploaded. Try again.",
    again: "Upload the receipt again, then send your request.",
    sample: "receipt.jpg",
  },
  ar: {
    title: "إيصال التحويل",
    add: "ارفع الإيصال",
    hint: "الصورة أو ملف PDF من تطبيق بنكك",
    limit: "JPG أو PNG أو WebP أو PDF، بحد أقصى 5 ميغابايت",
    sending: "جارٍ الرفع…",
    done: "رُفع الإيصال",
    change: "تغيير",
    slow: "محاولات كثيرة. انتظر بضع دقائق ثم حاول مجددًا.",
    failed: "لم يُرفع الإيصال. حاول مجددًا.",
    again: "ارفع الإيصال مرة أخرى، ثم أرسل طلبك.",
    sample: "إيصال.jpg",
  },
};

export type ReceiptUpload = {
  receipt: Receipt | null;
  busy: boolean;
  problem: string;
  /** the tour's sample: it can't be changed */
  locked?: boolean;
  pick: (file: File) => Promise<void>;
  /** another receipt or none (a request sent, or another one opened); a file still going up no longer counts */
  set: (r: Receipt | null, problem?: Msg) => void;
};

/** The receipt he uploaded, while his request is not sent yet */
export function useReceipt(lang: Lang, local: boolean): ReceiptUpload {
  const [receipt, setReceipt] = useState<Receipt | null>(null);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useMsg(lang);
  const turn = useRef(0);
  const locked = local && demoActive();
  const set = (r: Receipt | null, why: Msg | "" = "") => {
    turn.current++;
    setBusy(false);
    setReceipt(r);
    setProblem(why);
  };
  const pick = async (file: File) => {
    if (locked) return;
    const mine = ++turn.current;
    const name = cleanFileName(file.name);
    setProblem("");
    setBusy(true);
    /* one that is turned away leaves the receipt he uploaded before in its place */
    const end = (r: Receipt | null, why: Msg | "" = "") => {
      if (mine !== turn.current) return;
      setBusy(false);
      if (r) setReceipt(r);
      setProblem(why);
    };
    const check = await checkImage(file, imageRules.proof);
    if ("problem" in check) return end(null, (l) => uploadProblemFor(check.problem, imageRules.proof, l));
    if (local) return end({ id: "sample", name });
    const data = await toBase64(file).catch(() => null);
    if (data === null) return end(null, (l) => receiptWords[l].failed);
    const r = await merchantCall(API, "POST", { name, data }, { wait: FILE_TIMEOUT });
    if (r?.status === 401) void bounceIfSuspended();
    if (r?.data.result === "ok") return end(r.data.receipt as Receipt);
    end(
      null,
      (l) => (r?.status === 413 ? uploadProblemFor("size", imageRules.proof, l) : r?.data.result === "invalid" ? uploadProblemFor("broken", imageRules.proof, l) : r?.status === 429 ? receiptWords[l].slow : whyRefused(l, r) || receiptWords[l].failed),
    );
  };
  return { receipt: receipt ?? (locked ? { id: "sample", name: receiptWords[lang].sample } : null), busy, problem, locked, pick, set };
}

/** The upload box, or the receipt he uploaded with "Change". `next`: the field that shows once there is one, focused then */
export function TransferReceipt({ lang, up, next, className = "" }: { lang: Lang; up: ReceiptUpload; next: React.RefObject<HTMLInputElement | null>; className?: string }) {
  const w = receiptWords[lang];
  const id = useId();
  const { receipt, busy, problem, locked } = up;
  const had = useRef(!!receipt);
  useEffect(() => {
    if (receipt && !had.current) next.current?.focus();
    had.current = !!receipt;
  }, [receipt, next]);
  return (
    <div role="group" aria-labelledby={`${id}-t`} className={className}>
      <p id={`${id}-t`} className="mb-1.5 text-[13px] font-semibold">{w.title}</p>
      <FileDrop
        lang={lang}
        accept={ACCEPT}
        onFiles={([f]) => void up.pick(f)}
        label={w.add}
        hint={w.hint}
        note={w.limit}
        disabled={locked}
        busy={busy}
        busyLabel={w.sending}
        invalid={!!problem}
        describedBy={problem ? `${id}-p` : undefined}
        filled={
          receipt
            ? (pick) => (
                <div className={`fd-row ${busy ? "" : "fd-done"}`}>
                  {/* another file in its place: the check draws itself again */}
                  {!busy && <StatusMark key={receipt.id} is="received" />}
                  <span className={`min-w-0 flex-1 ${busy ? "ps-2" : ""}`}>
                    <span className="fd-name" title={receipt.name}><bdi>{receipt.name}</bdi></span>
                    <span className="fd-state" role="status">{busy ? w.sending : w.done}</span>
                  </span>
                  <button type="button" className="fd-change" onClick={pick} disabled={busy || locked} aria-describedby={`${id}-t`}>{w.change}</button>
                </div>
              )
            : undefined
        }
      />
      {problem && <p id={`${id}-p`} role="alert" className="mt-1.5 text-[12.5px] leading-relaxed text-rose-700">{problem}</p>}
    </div>
  );
}
