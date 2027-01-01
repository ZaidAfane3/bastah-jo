"use client";

import { useEffect, useLayoutEffect, useRef, useState } from "react";
import type { PlatformSettings, SettingKey } from "@/components/diwan/platformSettings";
import { askConfirm } from "@/components/diwan/dialogs";
import { arCount } from "@/components/arCount";
import { Fold, type FoldFrame } from "@/components/diwan/Fold";
import { SaveBtn, send, useFmt, useT } from "@/components/diwan/ui";
import { useSaveState, type SaveState } from "@/components/saveState";
import { ChangedMeanwhile } from "@/components/diwan/ChangedMeanwhile";
import { NotSaved, saveFail, type SaveFail } from "@/components/diwan/saveFail";
import { useLeaveCheck } from "@/components/leaveGuard";

/* What the settings cards share: keeping what is typed until Save, the card itself and its switches */

export type Entry<K extends SettingKey> = { value: PlatformSettings[K]; saved: boolean; updatedAt: string | null; by: string | null };

export function useSaver<K extends SettingKey>(key: K, e: Entry<K>) {
  const t = useT();
  const [value, setValue] = useState<PlatformSettings[K]>(e.value);
  const [info, setInfo] = useState({ updatedAt: e.updatedAt, by: e.by });
  const [state, setState] = useState<"idle" | "busy" | "saved" | SaveFail | "all-off" | "changed">("idle");
  /* the saved value this card started from, sent with a save (`was`): the server refuses it when another was saved since */
  const was = useRef(e.value);
  const [newer, setNewer] = useState<{ value: PlatformSettings[K]; updatedAt: string | null; by: string | null } | null>(null);
  /* the last saved value put into the card, for its boxes (useBox): `after`: by a save made here */
  const [fill, setFill] = useState({ value: e.value, after: false });
  /* grows as a save starts: what is typed from then on is newer than what is being saved */
  const [saves, setSaves] = useState(0);
  const atSave = useRef(e.value);
  const shown = useRef(value);
  /* (as it is drawn: the card's frame asks right after whether something is typed, Fold.tsx) */
  useLayoutEffect(() => {
    shown.current = value;
  }, [value]);
  /* saved, but something was typed while the save was running: it stays, and the card says it is not saved yet */
  const [unsaved, setUnsaved] = useState(false);
  /* the card's own boxes: whether each holds something typed */
  const boxes = useRef(new Set<() => boolean>());
  /* the card's Save shows the save reaching the server (StatefulButton.tsx); `state` keeps why it was not kept */
  const button = useSaveState();
  const put = (v: PlatformSettings[K], after: boolean) => {
    was.current = v;
    setNewer(null);
    setUnsaved(false);
    if (after && !same(shown.current, atSave.current)) setUnsaved(true);
    else setValue(v);
    setFill({ value: v, after });
  };
  const typed = () => !same(shown.current, was.current) || [...boxes.current].some((x) => x());
  /* leaving the page asks while the card holds something not saved */
  useLeaveCheck(typed, state === "busy");
  /* the page loaded the settings again: nothing changes unless this one did, and what is typed is never replaced */
  useEffect(() => {
    if (same(e.value, was.current)) return;
    if (typed()) {
      setNewer({ value: e.value, updatedAt: e.updatedAt, by: e.by });
      return setState("changed");
    }
    put(e.value, false);
    setInfo({ updatedAt: e.updatedAt, by: e.by });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [e.value]);
  const load = () => {
    if (!newer) return;
    put(newer.value, false);
    setInfo({ updatedAt: newer.updatedAt, by: newer.by });
    setState("idle");
  };
  /* what was typed before the staff session ended (locked.tsx), from the saved value it started from then: another saved
     since shows as changed meanwhile */
  const putBack = (v: PlatformSettings[K], from: PlatformSettings[K]) => {
    was.current = from;
    setValue(v);
    if (same(e.value, from)) return;
    setNewer({ value: e.value, updatedAt: e.updatedAt, by: e.by });
    setState("changed");
  };
  /* the server's answers to a save */
  const kept = (v: PlatformSettings[K]) => {
    put(v, true);
    setState("idle");
    setInfo({ updatedAt: new Date().toISOString(), by: null });
  };
  const refused = (d: { value: PlatformSettings[K]; updatedAt?: string | null; by?: string | null }) => {
    setNewer({ value: d.value, updatedAt: d.updatedAt ?? null, by: d.by ?? null });
    setState("changed");
  };
  const starts = () => {
    atSave.current = value;
    setSaves((n) => n + 1);
    setUnsaved(false);
  };
  const save = async (v: PlatformSettings[K] = value, confirm = false) => {
    setState("busy");
    button.start();
    /* sent again after a question: still the same save */
    if (!confirm) starts();
    const r = await send("/api/diwan/settings", "PUT", { key, value: v, was: was.current, ...(confirm ? { confirm: true } : {}) });
    /* asked about first, with how many stores: the ways to pay (a change leaving published stores with no way to pay) */
    if (r.status === 409 && r.data?.result === "confirm" && typeof r.data.stores === "number") {
      setState("idle");
      button.reset();
      const n = r.data.stores as number;
      const yes = await askConfirm({
        title: t("Leave stores with no way to pay?", "ترك متاجر بلا طريقة دفع؟"),
        body: t(
          `${n === 1 ? "1 published store" : `${n} published stores`} would have no way to pay left, so customers couldn't complete an order there. Their merchants will be told in their notifications.`,
          `سيبقى ${arCount(n, { one: "متجر منشور واحد", two: "متجران منشوران", few: "متاجر منشورة", many: "متجرًا منشورًا" })} بلا طريقة دفع، فلن يستطيع العملاء إتمام أي طلب. سيُبلَّغ التجار في إشعاراتهم.`,
        ),
        confirm: t("Save anyway", "احفظ على أي حال"),
        danger: true,
      });
      if (yes) return save(v, true);
      return;
    }
    if (r.ok) {
      kept(r.data.value);
      setState("saved");
      button.finish(true);
      setTimeout(() => setState((x) => (x === "saved" ? "idle" : x)), 2500);
    } else {
      if (r.status === 409 && r.data?.result === "changed") refused(r.data);
      else setState(r.status === 400 && r.data?.result === "all-off" ? "all-off" : saveFail(r));
      button.finish(false);
    }
  };
  return { value, setValue, save, state, button: button.state, info, load, was, fill, saves, starts, kept, refused, putBack, unsaved, setUnsaved, boxes, typed };
}

const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);

/** A box (or boxes) of a card that keeps what is typed, even half written, until Save. It takes the saved value when the
    card does, but never over something typed while the save was running. */
export function useBox<V, T>(s: { was: { current: V }; fill: { value: V; after: boolean }; saves: number; setUnsaved: (v: boolean) => void; boxes: { current: Set<() => boolean> } }, make: (v: V) => T) {
  const [box, setBox] = useState<T>(() => make(s.fill.value));
  const shown = useRef(box);
  useLayoutEffect(() => {
    shown.current = box;
  }, [box]);
  const atSave = useRef(box);
  useEffect(() => {
    atSave.current = shown.current;
  }, [s.saves]);
  const filled = useRef(s.fill);
  useEffect(() => {
    if (filled.current === s.fill) return;
    filled.current = s.fill;
    if (s.fill.after && !same(shown.current, atSave.current)) return s.setUnsaved(true);
    setBox(make(s.fill.value));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [s.fill]);
  useEffect(() => {
    const all = s.boxes.current;
    const typed = () => !same(shown.current, make(s.was.current));
    all.add(typed);
    return () => void all.delete(typed);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  return [box, setBox] as const;
}

/* the answers to a save that open a closed card: not saved, or changed by someone else meanwhile */
export const isProblem = (state: string) => !["idle", "busy", "saved"].includes(state);

/* `s`: the card's useSaver; `soon`: what it sets can't work yet, so the card is greyed, says "Coming soon" and has no Save;
   `id`, `word` and `needs`: its frame's (Fold.tsx) */
export function Section({ id, title, sub, word, good, needs, s: { info, state, button, unsaved, load, typed }, onSave, soon = false, children }: Omit<FoldFrame, "sub"> & {
  soon?: boolean; sub?: string; s: { info: { updatedAt: string | null; by: string | null }; state: string; button: SaveState; unsaved: boolean; load: () => void; typed: () => boolean }; onSave: () => void; children: React.ReactNode;
}) {
  const t = useT();
  const f = useFmt();
  return (
    <Fold id={id} title={title} sub={sub} word={word} good={good} needs={needs} soon={soon} typed={typed} problem={isProblem(state)}>
      <div className={`space-y-3 ${soon ? "opacity-60" : ""}`}>{children}</div>
      <div className="mt-5 flex flex-wrap items-center gap-3">
        {!soon && <SaveBtn onClick={onSave} state={button}>{t("Save", "حفظ")}</SaveBtn>}
        <NotSaved state={state} />
        {unsaved && <span role="status" className="text-sm font-semibold text-amber-800">{t("What you typed during the save isn't saved yet.", "ما كتبته أثناء الحفظ لم يُحفظ بعد.")}</span>}
        {state === "changed" && <ChangedMeanwhile onLoad={load} />}
        {state === "all-off" && <span role="alert" className="text-sm text-red-600">{t("Not saved: keep at least one way to pay on.", "لم يُحفظ: أبقِ طريقة دفع واحدة على الأقل مفعّلة.")}</span>}
        <span className="ms-auto text-xs text-muted">
          {info.updatedAt ? t(`Changed ${f.dateTime(info.updatedAt)}${info.by ? ` by ${info.by}` : ""}`, `عُدّل ${f.dateTime(info.updatedAt)}${info.by ? ` بواسطة ${info.by}` : ""}`) : t("Never changed: the starting value", "لم يُعدّل: القيمة الأولى")}
        </span>
      </div>
    </Fold>
  );
}

/* a switch, read by screen readers as one; its name is `label`, or the words with the id `labelledBy` */
export function Switch({ on, label, labelledBy, disabled, onFlip }: { on: boolean; label?: string; labelledBy?: string; disabled?: boolean; onFlip: () => void }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={on}
      aria-label={label}
      aria-labelledby={labelledBy}
      disabled={disabled}
      onClick={onFlip}
      className={`relative h-6 w-11 shrink-0 rounded-full transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2 disabled:opacity-50 ${on ? "bg-ink" : "bg-fg/20"}`}
    >
      <span className={`absolute top-0.5 h-5 w-5 rounded-full bg-white shadow transition-all ${on ? "start-[1.375rem]" : "start-0.5"}`} />
    </button>
  );
}

/* "On" or "Off" of a card in its header, as it was last saved; `feminine`: how Arabic says it of this card's name */
export const onOffWord = (t: ReturnType<typeof useT>, on: boolean, feminine = false) => (on ? t("On", feminine ? "مفعّلة" : "مفعّل") : t("Off", feminine ? "متوقفة" : "متوقف"));

/* One platform switch with its own save button and audit line (the same save pattern as the other settings) */
export function OnOffSetting<K extends "two_step_phone" | "custom_domains" | "instagram_import" | "google_analytics" | "meta_pixel" | "staff_claude" | "waitlist">({ k, e, id, name, sub, feminine = false, soon = false }: { k: K; e: Entry<K>; id: string; name: string; sub: string; feminine?: boolean; soon?: boolean }) {
  const t = useT();
  const s = useSaver(k, e);
  /* what can't work yet shows off, whatever was saved */
  const on = s.value.on && !soon;
  return (
    <Section id={id} title={name} sub={sub} word={onOffWord(t, s.fill.value.on, feminine)} good={s.fill.value.on} s={s} soon={soon} onSave={() => void s.save()}>
      <div className="flex items-center gap-3">
        <p className="flex-1 text-sm font-semibold">{onOffWord(t, on, feminine)}</p>
        <Switch on={on} label={name} disabled={soon} onFlip={() => s.setValue({ on: !on } as PlatformSettings[K])} />
      </div>
    </Section>
  );
}
