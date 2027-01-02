"use client";

import { useEffect, useRef, useState } from "react";
import type { AiAppId } from "./aiApps";
import type { AppConnection } from "./claudeConnect";
import { connectionsState, tourConnections, type ConnectionsState } from "./claudeConnections";
import type { Lang } from "./content";
import { toast } from "./dash/Toast";
import { demoActive } from "./demoSandbox";
import { ConfirmBox } from "./LeaveAsk";
import { merchantCall, onServer } from "./merchantApi";
import { bounceIfSuspended } from "./suspended";
import { whyRefused } from "./whyRefused";

/* The AI apps connected to his store and Disconnect, for their pages and their cards in Connect Apps
   (Apps.tsx; each takes its own with onlyOf): read when the page opens and when he comes back to it, asked about before one is disconnected. */

export const connectionWords = {
  en: {
    used: (d: string) => `Last used: ${d}`,
    unused: "Not used yet",
    off: "Disconnect",
    offing: "Disconnecting…",
    ask: (app: string) => `Disconnect ${app}?`,
    askNote: "It stops reading your store at once. To use it again, connect it again from the app.",
    cancel: "Cancel",
    done: (app: string) => `${app} is disconnected`,
    notDone: "Couldn't disconnect it. Try again.",
    failed: "Couldn't load your connected apps. Check your connection and try again.",
    retry: "Try again",
  },
  ar: {
    used: (d: string) => `آخر استخدام: ${d}`,
    unused: "لم يُستخدم بعد",
    off: "فصل",
    offing: "جارٍ الفصل…",
    ask: (app: string) => `هل تريد فصل «${app}»؟`,
    askNote: "يتوقف عن قراءة متجرك فورًا. لاستخدامه من جديد، اربطه مرة أخرى من التطبيق.",
    cancel: "إلغاء",
    done: (app: string) => `تم فصل «${app}»`,
    notDone: "تعذّر الفصل. حاول مجددًا.",
    failed: "تعذّر تحميل التطبيقات المتصلة. تحقق من اتصالك وحاول مجددًا.",
    retry: "حاول مجددًا",
  },
};

const API = "/api/connections";

/** The same answer with one app's connections alone, for its page and its card */
export const onlyOf = (s: ConnectionsState, ai: AiAppId): ConnectionsState =>
  s.is === "ready" ? { is: "ready", answer: { ...s.answer, apps: s.answer.apps.filter((a) => a.of === ai) } } : s;

/** `home`: where the focus goes once a connection is gone. `askOff` asks first; the page draws `box`, the question. */
export function useConnections(lang: Lang) {
  const c = connectionWords[lang];
  const [state, setState] = useState<ConnectionsState>({ is: "loading" });
  /* the tour or a guest: nothing is asked or sent */
  const [local, setLocal] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const [ask, setAsk] = useState<AppConnection | null>(null);
  const [going, setGoing] = useState<string[]>([]);
  const home = useRef<HTMLHeadingElement>(null);
  /* the reads are counted; an answer to one before `from` is old: a newer one is shown, or a disconnect changed the list */
  const turn = useRef(0);
  const from = useRef(0);

  useEffect(() => {
    if (!onServer()) {
      setLocal(true);
      setState({ is: "ready", answer: { allowed: true, from: null, apps: demoActive() ? tourConnections() : [] } });
      return;
    }
    let alive = true;
    let waiting = 0;
    const read = async () => {
      const mine = ++turn.current;
      waiting++;
      const r = await merchantCall(API, "GET");
      waiting--;
      if (!alive || mine < from.current) return;
      if (r?.status === 401) void bounceIfSuspended();
      const next = connectionsState(r);
      if (next.is !== "failed") {
        from.current = mine;
        return setState(next);
      }
      /* a failure is said only when nothing is shown and no other answer is on its way */
      if (!waiting) setState((s) => (s.is === "loading" ? next : s));
    };
    setState({ is: "loading" });
    void read();
    /* back from the app, where he just connected it */
    const back = () => document.visibilityState === "visible" && void read();
    document.addEventListener("visibilitychange", back);
    return () => {
      alive = false;
      document.removeEventListener("visibilitychange", back);
    };
  }, [attempt]);

  const disconnect = async (a: AppConnection) => {
    if (going.includes(a.id)) return;
    if (!local) {
      setGoing((g) => [...g, a.id]);
      const r = await merchantCall(API, "POST", { disconnect: a.id });
      setGoing((g) => g.filter((id) => id !== a.id));
      if (r?.status !== 200 || r.data.result !== "ok") {
        if (r?.status === 401) void bounceIfSuspended();
        toast({ key: "ai-app-off", tone: "bad", title: whyRefused(lang, r) || c.notDone, role: "alert" });
        return;
      }
    }
    from.current = ++turn.current;
    const left = (apps: AppConnection[]) => apps.filter((x) => x.id !== a.id);
    setState((s) => (s.is === "ready" ? { is: "ready", answer: { ...s.answer, apps: left(s.answer.apps) } } : s));
    toast({ key: "ai-app-off", title: c.done(a.app) });
    /* its button is gone: the focus goes to `home`, unless he moved on meanwhile */
    requestAnimationFrame(() => (!document.activeElement || document.activeElement === document.body) && home.current?.focus());
  };

  const box = ask && (
    <ConfirmBox
      text={c.ask(ask.app)}
      note={c.askNote}
      yes={c.off}
      cancel={c.cancel}
      danger
      onAnswer={(yes) => {
        setAsk(null);
        if (yes) void disconnect(ask);
      }}
    />
  );
  return { state, going, home, askOff: setAsk, retry: () => setAttempt((n) => n + 1), box };
}
