"use client";

import { useEffect, useState } from "react";
import { Badge, Btn, card, send, useApi, useFmt, useT, type Tone } from "@/components/diwan/ui";
import { usePrefs } from "@/components/Prefs";
import type { BlogIdea, BlogIdeas, IdeaStatus } from "@/server/blogIdeas";

/* "Suggested by Claude" on the Website blog page (server/blogIdeas.ts): every week Claude suggests 5 titles; staff
   approve the ones worth writing and decline the rest. An approved title becomes, in a minute or two, a whole article
   in both languages among the posts below, "Awaiting review", without a cover. Nothing is published by Claude. */

const TONE: Record<IdeaStatus, Tone> = { suggested: "primary", writing: "primary", written: "green", declined: "grey", failed: "red" };

export function Ideas({ onWritten, onOpen }: { onWritten: () => void; onOpen: (postId: string) => void }) {
  const t = useT();
  const f = useFmt();
  const s = useApi<BlogIdeas>("/api/diwan/blog/ideas");
  const [d, setD] = useState<BlogIdeas | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [msg, setMsg] = useState("");
  const [showOld, setShowOld] = useState(false);
  const data = d ?? s.data;

  /* while an article is being written, asked again every 10 seconds; the posts below are reloaded once it is there */
  const writing = data?.ideas.some((i) => i.status === "writing") ?? false;
  useEffect(() => {
    if (!writing) return;
    const id = window.setInterval(() => {
      setD(null);
      s.follow();
    }, 10_000);
    return () => window.clearInterval(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [writing]);
  const writtenIds = data?.ideas.filter((i) => i.status === "written").map((i) => i.id).join(",") ?? "";
  const [seen, setSeen] = useState<string | null>(null);
  useEffect(() => {
    if (seen !== null && writtenIds !== seen) onWritten();
    setSeen(writtenIds);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [writtenIds]);

  const words = (r: string) =>
    ({
      off: t("Claude is not set up on the server.", "Claude غير مُعدّ على الخادم."),
      limit: t("Today's limit is used. Try again tomorrow.", "استُهلك حدّ اليوم. حاول غدًا."),
      busy: t("Claude is already suggesting titles.", "Claude يقترح عناوين الآن."),
      failed: t("Claude didn't answer. Try again in a few minutes.", "لم يُجب Claude. حاول بعد دقائق."),
      gone: t("Someone already decided on this title.", "اتخذ أحد الفريق قرارًا بهذا العنوان."),
    })[r] ?? t("It didn't work. Try again.", "لم ينجح ذلك. حاول مجددًا.");

  const act = async (key: string, url: string, method: "POST" | "PATCH", body?: unknown) => {
    setBusy(key);
    setMsg("");
    const r = await send(url, method, body, { fresh: true });
    setBusy(null);
    if (r.data?.ideas) setD(r.data as BlogIdeas);
    if (!r.ok) setMsg(words(String(r.data?.result ?? "")));
  };

  if (!data) return null;
  if (!data.ready)
    return (
      <section className={`${card} mb-4`}>
        <h2 className="text-base font-bold">{t("Suggested by Claude", "مقترحات Claude")}</h2>
        <p className="mt-1.5 text-sm text-muted">
          {t(
            "Every week Claude suggests 5 article titles; you approve the ones to write, and Claude writes each in Arabic and English for you to review. To turn it on, put an Anthropic API key in the server's ANTHROPIC_API_KEY setting (on Railway) and restart.",
            "كل أسبوع يقترح Claude خمسة عناوين لمقالات؛ تعتمد ما تريد كتابته، فيكتب Claude كل مقال بالعربية والإنجليزية لتراجعه. لتفعيلها، ضع مفتاح Anthropic API في إعداد الخادم ANTHROPIC_API_KEY (على Railway) ثم أعد التشغيل.",
          )}
        </p>
      </section>
    );

  const open = data.ideas.filter((i) => i.status !== "declined" && i.status !== "written");
  const old = data.ideas.filter((i) => i.status === "declined" || i.status === "written");
  return (
    <section className={`${card} mb-4`}>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="text-base font-bold">{t("Suggested by Claude", "مقترحات Claude")}</h2>
          <p className="mt-1 text-[13px] text-muted">
            {t("Approve a title and Claude writes the article in Arabic and English; it waits below for your review. Nothing is published without you.", "اعتمد عنوانًا فيكتب Claude المقال بالعربية والإنجليزية، وينتظر مراجعتك في الأسفل. لا يُنشر شيء دونك.")}
            {data.nextAt ? ` ${t("Next titles:", "العناوين التالية:")} ${f.date(data.nextAt.slice(0, 10))}.` : ""}
          </p>
        </div>
        <Btn kind="ghost" disabled={!!busy || !data.left.titles} onClick={() => void act("suggest", "/api/diwan/blog/ideas", "POST")}>
          {busy === "suggest" ? t("Claude is thinking…", "Claude يفكّر…") : t("Suggest titles now", "اقترح عناوين الآن")}
        </Btn>
      </div>
      {msg ? <p className="mt-3 text-sm text-red-700" role="alert">{msg}</p> : null}
      {open.length === 0 ? (
        <p className="mt-4 text-sm text-muted">{t("No titles waiting. New ones come every week, or ask now.", "لا عناوين بانتظارك. تصل عناوين جديدة كل أسبوع، أو اطلبها الآن.")}</p>
      ) : (
        <ul className="mt-4 divide-y divide-dk-line">
          {open.map((i) => (
            <IdeaRow key={i.id} i={i} busy={busy} articlesLeft={data.left.articles} act={act} onOpen={onOpen} />
          ))}
        </ul>
      )}
      <p className="mt-3 text-[12px] text-muted">
        {t(`Left today: ${data.left.titles} title suggestions, ${data.left.articles} articles.`, `المتبقي اليوم: ${data.left.titles} طلبات عناوين، ${data.left.articles} مقالات.`)}
        {old.length ? (
          <button type="button" className="ms-2 text-primary underline-offset-2 hover:underline" onClick={() => setShowOld((x) => !x)}>
            {showOld ? t("Hide earlier titles", "إخفاء العناوين السابقة") : t(`Earlier titles (${old.length})`, `العناوين السابقة (${old.length})`)}
          </button>
        ) : null}
      </p>
      {showOld && old.length ? (
        <ul className="mt-2 divide-y divide-dk-line">
          {old.map((i) => (
            <IdeaRow key={i.id} i={i} busy={busy} articlesLeft={data.left.articles} act={act} onOpen={onOpen} />
          ))}
        </ul>
      ) : null}
    </section>
  );
}

function IdeaRow({ i, busy, articlesLeft, act, onOpen }: {
  i: BlogIdea; busy: string | null; articlesLeft: number;
  act: (key: string, url: string, method: "POST" | "PATCH", body?: unknown) => Promise<void>;
  onOpen: (postId: string) => void;
}) {
  const t = useT();
  const { lang } = usePrefs();
  const [asking, setAsking] = useState(false);
  const main = lang === "ar" ? i.titleAr : i.titleEn;
  const other = lang === "ar" ? i.titleEn : i.titleAr;
  const statusWord = { suggested: t("Suggested", "مقترح"), writing: t("Claude is writing…", "Claude يكتب…"), written: t("Written", "كُتب"), declined: t("Declined", "مرفوض"), failed: t("Not written", "لم يُكتب") }[i.status];
  const url = `/api/diwan/blog/ideas/${i.id}`;
  return (
    <li className="flex flex-wrap items-start justify-between gap-3 py-3">
      <div className="min-w-0 flex-1">
        <p className="font-semibold" dir="auto">{main}</p>
        <p className="text-[13px] text-muted" dir="auto">{other}</p>
        <p className="mt-1 text-[12.5px] text-dk-muted" dir="auto">
          {i.keyword ? <span className="me-2 rounded-full bg-fg/[.06] px-2 py-0.5">{i.keyword}</span> : null}
          {lang === "ar" ? i.angleAr : i.angleEn}
        </p>
        {i.status === "failed" && i.problem ? <p className="mt-1 font-mono text-[12px] text-red-700" dir="ltr">{i.problem}</p> : null}
      </div>
      <div className="flex shrink-0 flex-wrap items-center gap-2">
        <Badge tone={TONE[i.status]}>{statusWord}</Badge>
        {i.status === "written" && i.postId ? (
          <Btn kind="ghost" onClick={() => onOpen(i.postId as string)}>{t("Open the article", "افتح المقال")}</Btn>
        ) : null}
        {(i.status === "suggested" || i.status === "failed") && !asking ? (
          <>
            <Btn disabled={!!busy || !articlesLeft} onClick={() => setAsking(true)}>{i.status === "failed" ? t("Try again", "حاول مجددًا") : t("Approve and write", "اعتماد وكتابة")}</Btn>
            {i.status === "suggested" ? (
              <Btn kind="ghost" disabled={!!busy} onClick={() => void act(`decline-${i.id}`, url, "PATCH", { action: "decline" })}>{t("Decline", "رفض")}</Btn>
            ) : null}
          </>
        ) : null}
        {asking ? (
          <span className="flex flex-wrap items-center gap-2 text-[13px]">
            {t("Claude writes it in about 2 minutes, for your review.", "يكتبه Claude في نحو دقيقتين، لتراجعه.")}
            <Btn disabled={!!busy} onClick={() => (setAsking(false), void act(`approve-${i.id}`, url, "PATCH", { action: "approve" }))}>{t("Write it", "اكتبه")}</Btn>
            <Btn kind="ghost" onClick={() => setAsking(false)}>{t("Cancel", "إلغاء")}</Btn>
          </span>
        ) : null}
      </div>
    </li>
  );
}
