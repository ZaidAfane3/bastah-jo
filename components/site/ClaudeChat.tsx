"use client";

import { Fragment, memo, useEffect, useLayoutEffect, useRef, useState, useSyncExternalStore } from "react";
import { flushSync } from "react-dom";
import type { Lang } from "@/components/content";
import { Icon } from "@/components/siteIcon";
import { useSiteLang } from "@/components/useSiteContent";
import { CLAUDE_ICON, CLAUDE_STAR, SHOW_CLAUDE_ICON } from "@/components/claudeConnect";
import { CHAT_PICTURES, CHAT_STORY, CHAT_WORDS as W, leftWords, secondsWords, soldWords, type ChatAnswer, type ChatBag, type ChatLook, type ChatTurn, type ChatWords } from "./claudeChatStory";
import "./claudeChat.css";

/* The animated chat between a merchant and Claude (the owner's chat kit, 27 Dec 2026): a short story, not a working chat.
   It types a question, sends it, "searches" the store and answers, for each question of claudeChatStory.ts, then fades
   and starts again from the empty window. Nothing in it reaches an AI or a store, and only the pause button can be
   pressed. It plays only while it is on screen; with less motion asked for, the first question and its answer stand still. */

/* the website's line icons. Plus, arrow, check, pause and play are drawn elsewhere on the site with the same paths, the
   bubble is the contact page's; the microphone was in no page yet, and is drawn here in the same line */
const ChatIcon = () => <Icon><path d="M12 3C16.9706 3 21 7.02944 21 12C21 16.9706 16.9706 21 12 21C10.4 21 8.9 20.6 7.6 19.9L3 21L4.2 16.6C3.4 15.2 3 13.7 3 12C3 7.02944 7.02944 3 12 3Z" /></Icon>;
const PlusIcon = () => <Icon><path d="M12 5v14M5 12h14" /></Icon>;
const MicIcon = () => <Icon><path d="M12 3a3 3 0 0 1 3 3v5a3 3 0 0 1-6 0V6a3 3 0 0 1 3-3ZM5.5 11a6.5 6.5 0 0 0 13 0M12 17.5V21" /></Icon>;
const SendIcon = () => <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M12 19V5M6 11l6-6 6 6" /></svg>;
const CheckIcon = () => <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="m5 13 4 4L19 7" /></svg>;
const PauseIcon = () => <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><rect x="6" y="5" width="4" height="14" rx="1" /><rect x="14" y="5" width="4" height="14" rx="1" /></svg>;
const PlayIcon = () => <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M8 5.5v13a1 1 0 0 0 1.5.86l10.5-6.5a1 1 0 0 0 0-1.72L9.5 4.64A1 1 0 0 0 8 5.5Z" /></svg>;

/* what it reads: a receipt for the orders, a box for the products, in the same line */
const LOOK_ICONS: Record<ChatLook, React.ReactNode> = {
  orders: <Icon><path d="M6 3h12v18l-3-2-3 2-3-2-3 2V3ZM9 8h6M9 12h6" /></Icon>,
  products: <Icon><path d="m12 3 8 4.5v9L12 21l-8-4.5v-9L12 3ZM4 7.5l8 4.5 8-4.5M12 12v9" /></Icon>,
};

const SearchIcon = () => <Icon><path d="M11 18a7 7 0 1 0 0-14 7 7 0 0 0 0 14ZM20 20l-4-4" /></Icon>;

/* nine dots that light up one after another while it thinks (claudeChat.css) */
const Dots = () => <span className="chat__dots">{Array.from({ length: 9 }, (_, i) => <i key={i} />)}</span>;

/** Over the empty chat: Claude's own icon, or the website's chat icon (SHOW_CLAUDE_ICON). An answer has Claude's star alone,
    beside its search line (owner, 29 Dec 2026) */
const Who = () =>
  SHOW_CLAUDE_ICON ? (
    /* eslint-disable-next-line @next/next/no-img-element -- Anthropic's file, shown exactly as it is */
    <img className="chat__who" src={CLAUDE_ICON} alt="" width={58} height={58} />
  ) : (
    <span className="chat__who"><ChatIcon /></span>
  );

const Photo = ({ bag }: { bag: ChatBag }) => (
  /* eslint-disable-next-line @next/next/no-img-element -- already small, and fetched only when the chat plays */
  <img src={bag.photo} width={480} height={480} alt="" loading="lazy" decoding="async" />
);

/** A sentence, each word on its own so the words can arrive one after another */
const Say = ({ words, lang }: { words: ChatWords; lang: Lang }) => (
  <p className="chat__say">
    {words.map(({ text, bold }, i) => {
      const spans = text[lang].split(/(?<= )/).map((word, n) => <span key={n}>{word}</span>);
      return bold ? <b key={i}>{spans}</b> : <Fragment key={i}>{spans}</Fragment>;
    })}
  </p>
);

const money = (n: number) => n.toFixed(2);

function Answer({ answer, lang }: { answer: ChatAnswer; lang: Lang }) {
  switch (answer.form) {
    case "best":
      return (
        <div className="chat__cards">
          {answer.items.map(({ bag, sold }, i) => (
            <div key={bag.photo} className="chat__pop">
              <span className="chat__photo">
                <Photo bag={bag} />
                {i === 0 && <i>{W.best[lang]}</i>}
              </span>
              <b>{bag.name[lang]}</b>
              <span>{soldWords(sold)[lang]}</span>
            </div>
          ))}
        </div>
      );
    case "total":
      return (
        <div className="chat__sales">
          <div className="chat__total">
            <bdi data-count={answer.total}>{money(answer.total)}</bdi> {W.jod[lang]}
          </div>
          {answer.from.map(({ bag, count }) => (
            <div key={bag.photo} className="chat__row chat__pop">
              <Photo bag={bag} />
              <b>{bag.name[lang]}</b>
              <span>{soldWords(count)[lang]}</span>
              <bdi>{money(count * bag.price)}</bdi>
            </div>
          ))}
        </div>
      );
    case "stock":
      return (
        <div className="chat__cards is-low">
          {answer.items.map(({ bag, left }) => (
            <div key={bag.photo} className="chat__pop">
              <span className="chat__photo">
                <Photo bag={bag} />
                <i>{leftWords(left)[lang]}</i>
              </span>
              <b>{bag.name[lang]}</b>
              <span>{money(bag.price)} {W.jod[lang]}</span>
            </div>
          ))}
        </div>
      );
  }
}

/** Something in the list: a question, or what Claude says to it (`busy`: still thinking) */
type Message = { turn: ChatTurn; who: "merchant" | "claude"; busy?: boolean };

const Bubble = memo(function Bubble({ message: { turn, who, busy = false }, lang }: { message: Message; lang: Lang }) {
  if (who === "merchant") return <div className="chat__q">{turn.question[lang]}</div>;
  return (
    <div className="chat__a">
      <div className="chat__body">
        {busy ? (
          <>
            <div className="chat__step chat__think">
              <Dots />
              <b className="chat__shine">{W.thinking[lang]}</b>
              <span data-seconds>{secondsWords(1)[lang]}</span>
            </div>
            {/* what it does meanwhile, one under the other on a line: always there, so the list never jumps; each comes in
                on its turn (ask) */}
            <div className="chat__steps">
              <div data-part>
                <SearchIcon />
                <span>{turn.step[lang]}</span>
              </div>
              <div className="chat__looks">
                {turn.looks.map((k) => <span key={k} data-part>{LOOK_ICONS[k]}{W[k][lang]}</span>)}
              </div>
              <div data-part>
                <i />
                <span>{W.comparing[lang]}</span>
              </div>
            </div>
          </>
        ) : (
          <div className="chat__step">
            {/* eslint-disable-next-line @next/next/no-img-element -- Anthropic's star, shown exactly as it is */}
            {SHOW_CLAUDE_ICON && <img className="chat__star" src={CLAUDE_STAR} alt="" width={22} height={22} />}
            <b>{turn.step[lang]}</b>
            <CheckIcon />
          </div>
        )}
        {!busy && <Say words={turn.answer.say} lang={lang} />}
        {!busy && <Answer answer={turn.answer} lang={lang} />}
      </div>
    </div>
  );
});

const EASE = "cubic-bezier(0.22, 1, 0.36, 1)";

/** The chat's own clock: it moves only between play() and hold(), and the animations inside `root` stop with it */
function chatClock(root: HTMLElement) {
  let time = 0;
  let last = 0;
  let frame = 0;
  /* what each frame does; one that answers true is over */
  const jobs = new Set<() => boolean>();
  const tick = (now: number) => {
    time += Math.max(0, Math.min(now - last, 50));
    last = now;
    for (const job of [...jobs]) if (job()) jobs.delete(job);
    frame = requestAnimationFrame(tick);
  };
  const motion = (from: AnimationPlayState) => root.getAnimations({ subtree: true }).filter((a) => a.playState === from);
  return {
    play() {
      if (frame) return;
      last = performance.now();
      frame = requestAnimationFrame(tick);
      motion("paused").forEach((a) => a.play());
    },
    hold() {
      cancelAnimationFrame(frame);
      frame = 0;
      motion("running").forEach((a) => a.pause());
    },
    /** stops for good: whatever still waits never goes on */
    end() {
      cancelAnimationFrame(frame);
      jobs.clear();
      root.getAnimations({ subtree: true }).forEach((a) => a.cancel());
    },
    wait(ms: number) {
      const until = time + ms;
      return new Promise<void>((done) => jobs.add(() => time >= until && (done(), true)));
    },
    /** calls `draw` with 0 to 1 over `ms`, after `delay` */
    run(ms: number, delay: number, draw: (part: number) => void) {
      const start = time + delay;
      draw(0);
      jobs.add(() => {
        const part = Math.min(1, Math.max(0, (time - start) / ms));
        draw(part);
        return part === 1;
      });
    },
  };
}
type Clock = ReturnType<typeof chatClock>;

const rise = (el: Element, delay = 0) =>
  el.animate([{ opacity: 0, transform: "translateY(14px)" }, { opacity: 1, transform: "none" }], { duration: 480, delay, easing: EASE, fill: "backwards" });

/** Shows the answer in one of Claude's messages, every part in its own way; returns how long that takes */
function reveal(message: Element, clock: Clock): number {
  let delay = 0;
  for (const part of message.querySelectorAll(".chat__body > :not(.chat__step)")) {
    if (part.matches(".chat__say")) {
      const words = part.querySelectorAll("span");
      words.forEach((word, i) => word.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 260, delay: delay + i * 65, fill: "backwards" }));
      delay += words.length * 65;
      continue;
    }
    rise(part, delay + 80);
    part.querySelectorAll<HTMLElement>("[data-count]").forEach((el) => {
      const total = Number(el.dataset.count);
      clock.run(1300, delay + 150, (k) => (el.textContent = (total * (1 - (1 - k) ** 4)).toFixed(2)));
    });
    part.querySelectorAll<HTMLElement>(".chat__pop").forEach((el, i) =>
      el.animate([{ opacity: 0, transform: "translateY(12px) scale(0.97)" }, { opacity: 1, transform: "none" }], {
        duration: 520,
        delay: delay + 200 + i * 140,
        easing: EASE,
        fill: "backwards",
      }),
    );
    delay += part.matches(".chat__sales") ? 1200 : 300;
  }
  return delay;
}

/* how long it thinks and searches before it answers */
const THINKS = 4000;

const FIRST: Message[] = [{ turn: CHAT_STORY[0], who: "merchant" }, { turn: CHAT_STORY[0], who: "claude" }];

/** The window in one language, moving or `still`. ClaudeChat makes a new one when either changes, so the story starts again;
    `paused` is the visitor's own choice and stays. */
function Chat({ lang, still, paused, setPaused }: { lang: Lang; still: boolean; paused: boolean; setPaused: (v: boolean) => void }) {
  const [messages, setMessages] = useState<Message[]>(still ? FIRST : []);
  const [empty, setEmpty] = useState(!still);
  /* what is being typed; null: nothing, the box shows its hint */
  const [typed, setTyped] = useState<string | null>(null);
  const chat = useRef<HTMLDivElement>(null);
  const view = useRef<HTMLDivElement>(null);
  const list = useRef<HTMLDivElement>(null);
  const field = useRef<HTMLSpanElement>(null);
  const send = useRef<HTMLSpanElement>(null);
  /* the story and the pause button share these: whether it was paused, and what makes the clock follow */
  const follow = useRef({ paused, sync: () => {} });

  useEffect(() => {
    const root = chat.current;
    const box = view.current;
    const all = list.current;
    if (still || !root || !box || !all) return;
    const clock = chatClock(box);
    const state = follow.current;
    let visible = false;
    let asked = false;
    state.sync = () => (visible && !state.paused ? clock.play() : clock.hold());
    const io = new IntersectionObserver(
      (seen) => {
        visible = seen[seen.length - 1].isIntersecting;
        /* the pictures are asked for once the chat is on screen, so each is there when its answer comes */
        if (visible && !asked) {
          asked = true;
          for (const src of CHAT_PICTURES) new Image().src = src;
        }
        state.sync();
      },
      { threshold: 0.35 },
    );
    io.observe(root);

    /* put the messages on the page now; what is above slides up smoothly. Returns the last one */
    const show = (next: Message[]) => {
      const before = all.offsetHeight;
      flushSync(() => setMessages(next));
      const moved = all.offsetHeight - before;
      if (moved) all.animate([{ transform: `translateY(${moved}px)` }, { transform: "none" }], { duration: 620, easing: EASE });
      return all.lastElementChild ?? all;
    };

    const ask = async (turn: ChatTurn, said: Message[]) => {
      const question = turn.question[lang];
      setTyped("");
      for (let i = 1; i <= question.length; i++) {
        setTyped(question.slice(0, i));
        await clock.wait(44);
      }
      await clock.wait(380);
      send.current?.animate([{ transform: "none" }, { transform: "scale(0.86)" }, { transform: "none" }], { duration: 260 });
      await clock.wait(130);
      setTyped(null);
      if (!said.length) {
        /* the box slides down, once */
        setEmpty(false);
        await clock.wait(420);
      }
      const asking: Message[] = [...said, { turn, who: "merchant" }];
      rise(show(asking));
      await clock.wait(450);
      /* it thinks, the seconds counting, and says what it does, one step after the other */
      const waiting = show([...asking, { turn, who: "claude", busy: true }]);
      rise(waiting);
      const seconds = waiting.querySelector("[data-seconds]");
      clock.run(THINKS, 0, (k) => seconds && (seconds.textContent = secondsWords(Math.max(1, Math.floor((k * THINKS) / 1000)))[lang]));
      waiting.querySelectorAll("[data-part]").forEach((el, i, all) => rise(el, i === all.length - 1 ? 2300 : 800 + i * 320));
      await clock.wait(THINKS);
      const answered: Message[] = [...asking, { turn, who: "claude" }];
      const time = reveal(show(answered), clock);
      await clock.wait(time + 3600);
      return answered;
    };

    void (async () => {
      await clock.wait(1300);
      for (;;) {
        let said: Message[] = [];
        for (const turn of CHAT_STORY) said = await ask(turn, said);
        /* back to an empty chat */
        const fade = all.animate([{ opacity: 1, transform: "none" }, { opacity: 0, transform: "translateY(-24px)" }], { duration: 420, easing: "ease-in", fill: "forwards" });
        await clock.wait(420);
        flushSync(() => {
          setMessages([]);
          setEmpty(true);
        });
        fade.cancel();
        await clock.wait(1500);
      }
    })();

    return () => {
      io.disconnect();
      clock.end();
      state.sync = () => {};
    };
  }, [lang, still]);

  /* a question longer than the box: its end stays in view while it is typed, as in a real one */
  useLayoutEffect(() => {
    const el = field.current;
    if (el) el.scrollLeft = typed === null ? 0 : lang === "ar" ? -el.scrollWidth : el.scrollWidth;
  }, [typed, lang]);

  const toggle = () => {
    follow.current.paused = !paused;
    follow.current.sync();
    setPaused(!paused);
  };

  return (
    <div ref={chat} className="chat" dir={lang === "ar" ? "rtl" : "ltr"}>
      <p className="sr-only">{W.about[lang]}</p>
      <div ref={view} className={`chat__window${empty ? " is-empty" : ""}`} aria-hidden="true">
        <div className="chat__hello">
          <Who />
          <span>{W.hello[lang]}</span>
        </div>
        <div className="chat__view">
          <div ref={list} className="chat__list">
            {messages.map((m, i) => (
              <Bubble key={i} message={m} lang={lang} />
            ))}
          </div>
        </div>
        <div className={`chat__input${typed === null ? "" : " is-typing"}`}>
          <PlusIcon />
          <span ref={field} className="chat__typed">{typed ?? W.ask[lang]}</span>
          <MicIcon />
          <span ref={send} className="chat__send"><SendIcon /></span>
        </div>
      </div>
      {!still && (
        <button type="button" className="chat__pause" aria-label={(paused ? W.play : W.pause)[lang]} onClick={toggle}>
          {paused ? <PlayIcon /> : <PauseIcon />}
        </button>
      )}
    </div>
  );
}

/* the visitor asked for less motion; the server doesn't know, and sends the empty chat */
const LESS_MOTION = "(prefers-reduced-motion: reduce)";
const onMotionChange = (tell: () => void) => {
  const asked = window.matchMedia(LESS_MOTION);
  asked.addEventListener("change", tell);
  return () => asked.removeEventListener("change", tell);
};

export function ClaudeChat() {
  const lang = useSiteLang();
  const [paused, setPaused] = useState(false);
  const still = useSyncExternalStore(onMotionChange, () => window.matchMedia(LESS_MOTION).matches, () => false);
  return (
    <div className="chat-box">
      <Chat key={`${lang}-${still}`} lang={lang} still={still} paused={paused} setPaused={setPaused} />
    </div>
  );
}
