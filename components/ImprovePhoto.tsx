"use client";

import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import { DkIcon } from "./dash/Icon";
import { useMsg } from "./message";
import { dateText, jordanMonthEnd } from "./jordanTime";
import { pictureLimitWords } from "./mediaRules";
import { merchantCall, onServer } from "./merchantApi";
import { getNotifications, onNotificationsChange } from "./notifications";
import { PHOTO_ACCEPT, PHOTO_STYLES, type PhotoAiInfo, type PhotoEdit, type PhotoStyle } from "./photoAi";
import { PHOTO_CREDITS_HREF } from "./photoCredits";
import { PHOTO_WORDS, PHOTO_STYLE_WORDS } from "./photoWords";
import { StatusGlyph, StatusMark } from "./payLook";

/* «حسّن الصورة» / "Improve photo" in the product editor (owner, 30 Dec 2026; server/photoAi.ts): the pop-up opened from
   one of a product's photos. He picks a style, waits (or closes it: the new photo waits for him), then sees both side by
   side: "Use" adds the new one to the product's photos, "Try again" makes another, "Cancel" leaves things as they were.
   With no free photo and no credit left it says so and where to buy some, in place of the styles (owner, 30 Dec 2026).
   His own photo is never touched. The first time he accepts PHOTO_ACCEPT; the server keeps the date. */

type On = Extract<PhotoAiInfo, { on: true }>;

/** What the merchant has of it: null while off in Diwan, signed out, in the tour, or not read yet. Read when the editor
    opens, and again after each answer. */
export function usePhotoAi(wanted: boolean): [On | null, () => Promise<On | null>] {
  const [info, setInfo] = useState<On | null>(null);
  const read = useCallback(async () => {
    const r = await merchantCall("/api/photo-edits", "GET");
    if (r?.status !== 200) return null;
    const now = r.data.on === true ? (r.data as unknown as On) : null;
    setInfo(now);
    return now;
  }, []);
  useEffect(() => {
    if (wanted && onServer()) void read();
  }, [wanted, read]);
  return [info, read];
}

type Problem = keyof (typeof PHOTO_WORDS)["en"]["problems"];
const PROBLEMS = new Set(Object.keys(PHOTO_WORDS.en.problems));
/* the bell's newest word on his credits: added, refused or changed */
const creditNews = () => getNotifications().find((n) => n.kind.startsWith("credits"))?.id;

export function ImprovePhoto({
  lang,
  photo,
  product,
  info,
  max,
  full,
  onInfo,
  onUse,
  onClose,
}: {
  lang: "en" | "ar";
  photo: string;
  product: { id: string | null; name: string };
  info: On;
  /** the most photos a product has, and whether this one has them already */
  max: number;
  full: boolean;
  /** reads it again */
  onInfo: () => Promise<On | null>;
  onUse: (url: string) => void;
  onClose: () => void;
}) {
  const w = PHOTO_WORDS[lang];
  /* the one made from this photo that still waits for him */
  const [edit, setEdit] = useState<PhotoEdit | null>(info.open.find((e) => e.photo === photo) ?? null);
  const [style, setStyle] = useState<PhotoStyle>(edit?.style ?? "clean");
  const [accept, setAccept] = useState(false);
  const [busy, setBusy] = useState<"ask" | "use" | null>(null);
  const [problem, setProblem] = useMsg(lang);
  /* the server said none is left (another tab used the last one), true until it is read again */
  const [spent, setSpent] = useState<{ info: On; why: "limit" | "full" } | null>(null);
  const alive = useRef(true);
  const box = useRef<HTMLDivElement>(null);
  const head = useRef<HTMLHeadingElement>(null);
  const making = edit?.status === "running";
  const ready = edit?.status === "done";
  const left = Math.max(0, info.limit - info.used);
  /* no free photo is left: his credits are used, one a photo, and with none he is told how to get some */
  const noFree = left === 0 ? "limit" : info.full ? "full" : null;
  const none = spent?.info === info ? spent.why : info.credits > 0 ? null : noFree;
  const told = !!none && !making;

  useEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false;
    };
  }, []);

  /* his balance is read again as it opens, when he comes back to the tab, and when the bell says his credits came */
  useEffect(() => {
    void onInfo();
    const back = () => void (document.visibilityState === "visible" && onInfo());
    document.addEventListener("visibilitychange", back);
    let last = creditNews();
    const off = onNotificationsChange(() => {
      const now = creditNews();
      if (now === last) return;
      last = now;
      void onInfo();
    });
    return () => {
      document.removeEventListener("visibilitychange", back);
      off();
    };
  }, [onInfo]);

  /* the message is read out as it takes the place of what he had (not over a new photo that has just come) */
  const toHead = told && (!ready || !!spent);
  useEffect(() => {
    (toHead ? head.current : box.current)?.focus();
  }, [toHead]);

  /* asks until the photo is there; a lost connection only asks again */
  const id = edit?.id;
  useEffect(() => {
    if (!making || !id) return;
    let on = true;
    let timer: ReturnType<typeof setTimeout>;
    const ask = async () => {
      const r = await merchantCall(`/api/photo-edits/${id}`, "GET");
      if (!on) return;
      const now = r?.status === 200 ? (r.data.edit as PhotoEdit) : null;
      if (now?.status === "done") {
        setEdit(now);
        void onInfo();
        return;
      }
      if (r?.status === 404 || (now && now.status !== "running")) {
        /* a failed "Try again" leaves him the good one he had before it */
        const last = (await onInfo())?.open.find((e) => e.photo === photo);
        if (!on) return;
        setEdit(last?.status === "done" ? last : null);
        setProblem((l) => now?.refused ? PHOTO_WORDS[l].problems.refused : PHOTO_WORDS[l].problems.failed);
        return;
      }
      timer = setTimeout(ask, 2_500);
    };
    timer = setTimeout(ask, 2_500);
    return () => {
      on = false;
      clearTimeout(timer);
    };
  }, [making, id, onInfo, photo, w]);

  const make = async () => {
    if (busy) return;
    setBusy("ask");
    setProblem("");
    const r = await merchantCall("/api/photo-edits", "POST", { photo, style, ...(info.accepted ? {} : { accept }), productId: product.id, product: product.name });
    if (!alive.current) return;
    setBusy(null);
    const got = r?.data.edit as PhotoEdit | undefined;
    if ((r?.data.result === "ok" || r?.data.result === "busy") && got?.photo === photo) {
      setEdit(got);
      setStyle(got.style);
    } else if (r?.data.result === "limit" || r?.data.result === "full") setSpent({ info, why: r.data.result });
    else {
      const why = String(r?.data.result ?? "");
      setProblem((l) => PHOTO_WORDS[l].problems[(PROBLEMS.has(why) ? why : r ? "failed" : "offline") as Problem]);
    }
    void onInfo();
  };

  const use = async () => {
    if (busy || !edit) return;
    setBusy("use");
    setProblem("");
    const r = await merchantCall(`/api/photo-edits/${edit.id}`, "POST", {});
    if (!alive.current) return;
    setBusy(null);
    if (r?.data.result === "ok" && typeof r.data.url === "string") {
      onUse(r.data.url);
      void onInfo();
      return;
    }
    const why = String(r?.data.result ?? "");
    setProblem((l) => why === "full" || why === "day" ? pictureLimitWords[l][why] : why === "gone" ? PHOTO_WORDS[l].problems.gone : r ? PHOTO_WORDS[l].notUsed : PHOTO_WORDS[l].problems.offline);
  };

  const cancel = () => {
    if (edit?.status === "done") void merchantCall(`/api/photo-edits/${edit.id}`, "DELETE").then(() => onInfo());
    onClose();
  };

  const count = !none && (
    <p className="pp-ai-left">
      {noFree ? w.usesCredit(info.credits) : w.left(left, info.limit)}
      {!noFree && info.credits > 0 && <span className="block">{w.credits(info.credits)}</span>}
    </p>
  );
  const buy = (look: "ink" | "ghost") => <Link href={PHOTO_CREDITS_HREF} className={`pp-btn pp-btn--${look}`}>{info.paying ? w.none.see : w.none.buy}</Link>;
  const day = dateText(jordanMonthEnd(Date.now()) + 1, lang, "dayMonth");
  const message = none && (
    <div className={`pp-ai-none ${info.paying ? "is-paying" : ""}`}>
      <span className="pp-ai-none-i">{info.paying ? <StatusMark is="waiting" /> : <DkIcon name="image" size={28} />}</span>
      <div>
        <h3 ref={head} tabIndex={-1} aria-describedby="pp-ai-none">{info.paying ? w.none.paying : w.none.title}</h3>
        <p id="pp-ai-none">{info.paying ? w.none.wait : `${none === "full" ? w.none.full(day) : info.limit > 0 ? w.none.used(day) : w.none.plan} ${w.none.can}`}</p>
      </div>
    </div>
  );
  const styles = (
    <fieldset className="pp-ai-styles" disabled={!!busy}>
      <legend>{w.pick}</legend>
      {PHOTO_STYLES.map((s) => (
        <label key={s} className={style === s ? "on" : ""}>
          <input type="radio" name="photo-style" value={s} checked={style === s} onChange={() => setStyle(s)} />
          <span>
            <b>{PHOTO_STYLE_WORDS[s].name[lang]}</b>
            <small>{PHOTO_STYLE_WORDS[s].hint[lang]}</small>
          </span>
        </label>
      ))}
    </fieldset>
  );

  return (
    <div ref={box} tabIndex={-1} role="dialog" aria-modal="true" aria-labelledby="pp-ai" className="pp-cropb pp-ai">
      <div className="pp-crh">
        <b id="pp-ai">{w.title}</b>
        <button type="button" onClick={onClose} aria-label={w.close} className="pp-ib">
          <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" aria-hidden><path d="M6 6l12 12M18 6L6 18" /></svg>
        </button>
      </div>

      {ready ? (
        <>
          <div className="pp-ai-pair">
            <figure>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={photo} alt={w.original} />
              <figcaption>{w.original}</figcaption>
            </figure>
            <figure>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={`/api/photo-edits/${edit.id}/picture`} alt={w.result} onError={() => setProblem((l) => PHOTO_WORDS[l].problems.gone)} />
              <figcaption className="is-done"><StatusGlyph is="received" draw />{w.result}</figcaption>
            </figure>
          </div>
          <p className="pp-ai-check">{w.check}</p>
          {message || styles}
        </>
      ) : making ? (
        <div className="pp-ai-wait" role="status">
          <div className="pp-img up">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={photo} alt="" />
            <span className="pp-scan" aria-hidden />
          </div>
          <b>{w.making(PHOTO_STYLE_WORDS[edit.style].name[lang])}</b>
          <p>{w.wait}</p>
        </div>
      ) : (
        message || <>
          <div className="pp-ai-start">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={photo} alt="" />
            {styles}
          </div>
          <p className="pp-hint">{w.outside(info.keepDays)}</p>
          {!info.accepted && (
            <label className="pp-ai-accept">
              <input type="checkbox" checked={accept} onChange={(e) => setAccept(e.target.checked)} />
              <span>{PHOTO_ACCEPT[lang]}</span>
            </label>
          )}
        </>
      )}

      {problem && <p role="alert" className="pp-err pp-ai-bad"><StatusGlyph is="refused" size={16} />{problem}</p>}
      {!making && full && (ready || !none) && <p className="pp-err">{w.noRoom(max)}</p>}

      <div className="pp-ai-foot">
        {count}
        <div className="pp-acts">
          {making ? (
            <button type="button" onClick={onClose} className="pp-btn pp-btn--ghost">{w.close}</button>
          ) : (
            <>
              <button type="button" onClick={cancel} className="pp-btn pp-btn--ghost">{w.cancel}</button>
              {ready && none && buy("ghost")}
              {ready && !none && <button type="button" onClick={() => void make()} disabled={!!busy} aria-busy={busy === "ask"} className="pp-btn pp-btn--ghost">{w.again}</button>}
              {ready ? (
                <button type="button" onClick={() => void use()} disabled={!!busy || full} aria-busy={busy === "use"} className="pp-btn pp-btn--ink">{w.use}</button>
              ) : none ? (
                buy("ink")
              ) : (
                <button type="button" onClick={() => void make()} disabled={!!busy || full || (!info.accepted && !accept)} aria-busy={busy === "ask"} className="pp-btn pp-btn--ink">{w.make}</button>
              )}
            </>
          )}
        </div>
      </div>
    </div>
  );
}
