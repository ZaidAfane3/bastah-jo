"use client";

import { useEffect, useRef, useState } from "react";
import { useMakeOnce, useSending } from "@/components/useSending";
import { sendChange } from "@/components/sendChange";
import { toSignIn } from "@/components/diwan/signInAgain";
import { jordanDaysAgo, agoOf, dateText } from "@/components/jordanTime";
import { PageBody } from "@/components/bastahPages";
import { EditorFoot } from "@/components/diwan/EditorFoot";
import { Accent, Empty, area, Badge, Btn, DataTable, card, field, Loaded, PageHead, SavedNote, send, UnderRow, useApi, useFmt, useJustSaved, useStaff, useT, type Tone } from "@/components/diwan/ui";
import { PagesSkeleton } from "@/components/diwan/skeletons";
import { movedMeanwhile, saveFail, saveFailWords } from "@/components/diwan/saveFail";
import { useAskUnsaved, useUnsaved } from "@/components/diwan/useUnsaved";
import { BLOG_COVER, BLOG_LIMITS, BLOG_NEXT, BLOG_SLUG, blogCover, type BlogStatus } from "@/components/site/blogRules";
import { readTime } from "@/components/site/blogContent";
import { usePrefs } from "@/components/Prefs";
import { Ideas } from "./Ideas";

/* The website's blog (/blog and /en/blog), written here in English and Arabic: draft → live → hidden
   (components/site/blogRules.ts). A published post shows on the website at once (server/blogPosts.ts), and in its
   sitemaps and structured data, so search engines and AI apps find it. Every change is in the staff log. The list follows
   Articles for merchants (../pages/page.tsx): «المقال / الحالة / آخر تعديل», a green «منشورة» or a grey «مسودة». */

type Row = {
  id: string; slug: string; titleEn: string; titleAr: string; topicEn: string; topicAr: string; summaryEn: string; summaryAr: string;
  bodyEn: string; bodyAr: string; cover: string; coverAltEn: string; coverAltAr: string;
  status: BlogStatus; publishedOn: string | null; publishedAt: string | null; updatedAt: string; by: string | null;
};
type Data = { posts: Row[] };
/** What the form sends */
type Body = Pick<Row, "slug" | "titleEn" | "titleAr" | "topicEn" | "topicAr" | "summaryEn" | "summaryAr" | "bodyEn" | "bodyAr" | "cover" | "coverAltEn" | "coverAltAr">;
type Form = Body & {
  id: string | null; slugTouched: boolean;
  /* the post as it was when the form was filled from it, sent with the save (null: a new one) */
  was: Body | null;
};

const FIELDS = ["slug", "titleEn", "titleAr", "topicEn", "topicAr", "summaryEn", "summaryAr", "bodyEn", "bodyAr", "cover", "coverAltEn", "coverAltAr"] as const;
const blank = (): Form => ({ id: null, slugTouched: false, was: null, ...(Object.fromEntries(FIELDS.map((k) => [k, ""])) as Body) });
const wordsOf = (r: Row): Body => Object.fromEntries(FIELDS.map((k) => [k, r[k]])) as Body;
const STATUS_TONE: Record<BlogStatus, Tone> = { draft: "grey", review: "primary", live: "green", hidden: "red", declined: "red" };
/* the list's order, as the server sorts it: live, then waiting for review, drafts, hidden, declined; the newest first */
const RANK: Record<BlogStatus, number> = { live: 0, review: 1, draft: 2, hidden: 3, declined: 4 };
const byListOrder = (a: Row, b: Row) =>
  RANK[a.status] - RANK[b.status] || (b.publishedOn ?? "").localeCompare(a.publishedOn ?? "") || new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime();
/* cut before the dashes at the ends are taken off, so a long title never leaves the address ending in "-" */
const slugOf = (s: string) => s.toLowerCase().normalize("NFKD").replace(/[^a-z0-9]+/g, "-").slice(0, 61).replace(/^-+|-+$/g, "");

function useWords() {
  const t = useT();
  return {
    status: (s: BlogStatus) =>
      ({ draft: t("Draft", "مسودة"), review: t("Awaiting review", "بانتظار المراجعة"), live: t("Live", "منشورة"), hidden: t("Hidden", "مخفية"), declined: t("Declined", "مرفوضة") })[s],
    move: (from: BlogStatus, to: BlogStatus) =>
      to === "live"
        ? from === "hidden" ? t("Show again", "إظهارها مجددًا") : from === "review" ? t("Approve", "اعتماد ونشر") : t("Publish", "نشر")
        : to === "hidden" ? t("Hide", "إخفاء") : to === "declined" ? t("Decline", "رفض") : t("Back to draft", "إعادتها مسودة"),
    ask: (to: BlogStatus) =>
      to === "live" ? t("Anyone can read it on the website right away, and search engines can find it.", "يستطيع أي أحد قراءته على الموقع فورًا، وتستطيع محركات البحث إيجاده.")
      : to === "hidden" ? t("It leaves the website and its sitemap. You can show it again later.", "يُزال من الموقع ومن خريطته. يمكنك إظهاره لاحقًا.")
      : to === "declined" ? t("It is not published. You can make it a draft again later.", "لن يُنشر. يمكنك إعادته مسودة لاحقًا.")
      : t("It goes back to being a draft only staff see.", "يعود مسودة يراها الفريق فقط."),
  };
}

export default function BlogAdminPage() {
  const t = useT();
  const s = useApi<Data>("/api/diwan/blog");
  const [form, setForm] = useState<Form | null>(null);
  /* one more each time a post is opened to edit: a new editor each time */
  const [opened, setOpened] = useState(0);
  useUnsaved(form, opened);
  const askUnsaved = useAskUnsaved();
  const staff = useStaff();
  const js = useJustSaved<Data, Row>(s.data);

  const saved = (d: Data, id: string | null, b: Body, answered: Row | null) => {
    const wasEdit = !!form?.id;
    setForm(null);
    s.reload();
    if (!id) return;
    const prev = d.posts.find((x) => x.id === id);
    const built: Row = {
      ...b, id, slug: b.slug.trim().toLowerCase(), status: prev?.status ?? "draft", publishedOn: prev?.publishedOn ?? null, publishedAt: prev?.publishedAt ?? null,
      updatedAt: new Date().toISOString(), by: staff?.name ?? null,
    };
    js.show(answered?.id === id ? answered : built, wasEdit ? t("Saved", "تم الحفظ") : t("Saved as draft", "حُفظ كمسودة"));
  };

  const edit = (r: Row) => {
    setOpened((n) => n + 1);
    setForm({ ...wordsOf(r), id: r.id, slugTouched: true, was: wordsOf(r) });
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  return (
    <div>
      <PageHead
        title={t("Website blog", "مدونة الموقع")}
        headline={
          <>
            {t("Website ", "مدونة ")}
            <Accent>{t("blog", "الموقع")}</Accent>
          </>
        }
        actions={!form && <Btn onClick={() => { setOpened((n) => n + 1); setForm(blank()); }}>{t("New article", "مقال جديد")}</Btn>}
      />
      <Loaded s={s} skeleton={<PagesSkeleton />}>
        {(d) => (
          <>
            {!form && (
              <Ideas
                onWritten={s.follow}
                onOpen={(postId) => {
                  const r = d.posts.find((x) => x.id === postId);
                  if (r) askUnsaved(() => edit(r));
                  else s.reload();
                }}
              />
            )}
            {form && <Editor key={opened} form={form} setForm={setForm} onLoad={edit} onSaved={(id, b, row) => saved(d, id, b, row)} onGone={s.reload} />}
            <div className="relative">
              <SavedNote note={form ? null : js.note} />
              {js.rows(d.posts).length === 0 && !form ? (
                <Empty title={t("No articles yet.", "لا توجد مقالات بعد.")} sub={t("Write an article for the website's blog. It starts as a draft.", "اكتب مقالًا لمدونة الموقع. يبدأ المقال كمسودة.")} />
              ) : (
                <DataTable head={[t("Article", "المقال"), t("Status", "الحالة"), t("Published", "تاريخ النشر"), t("Last edited", "آخر تعديل"), ""]} opens>
                  {js.rows(d.posts, byListOrder).map((r) => (
                    <PostRow
                      key={r.id}
                      r={r}
                      ring={js.note?.id === r.id ? "dk-flash" : ""}
                      onEdit={() => askUnsaved(() => edit(r))}
                      beforeDelete={(then) => (form?.id === r.id ? askUnsaved(then) : then())}
                      onDeleted={() => setForm((cur) => (cur?.id === r.id ? null : cur))}
                      reload={s.reload}
                    />
                  ))}
                </DataTable>
              )}
            </div>
          </>
        )}
      </Loaded>
    </div>
  );
}

function PostRow({ r, ring, onEdit, beforeDelete, onDeleted, reload }: {
  r: Row; ring: string; onEdit: () => void;
  /* asks first when the editor holds words typed into this post */
  beforeDelete: (then: () => void) => void; onDeleted: () => void; reload: () => void;
}) {
  const t = useT();
  const f = useFmt();
  const w = useWords();
  const { lang } = usePrefs();
  const edited = useEdited();
  const [asking, setAsking] = useState<BlogStatus | "delete" | null>(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const fieldName = useFieldNames();
  /* a post no reader has seen can be deleted; one that was published is hidden instead */
  const deletable = ["draft", "review", "declined"].includes(r.status) && !r.publishedAt;

  const act = async () => {
    if (!asking) return;
    setBusy(true);
    setErr("");
    const res = asking === "delete" ? await send(`/api/diwan/blog/${r.id}`, "DELETE") : await send(`/api/diwan/blog/${r.id}`, "PATCH", asking === "live" ? { status: asking, was: wordsOf(r), from: r.status } : { status: asking });
    setBusy(false);
    setAsking(null);
    /* 404: someone deleted it already */
    const deleted = asking === "delete" && (res.ok || res.status === 404);
    if (deleted) onDeleted();
    if (res.ok || deleted) return reload();
    /* refused for how the post is now: the list shows it so, with the reason under it */
    if (res.status === 409) reload();
    setErr(
      res.data?.result === "not-ready"
        ? t(`Fill in ${fieldName(res.data.field, "en")} first (Edit). A published article needs all of its words in both languages and a cover.`, `املأ ${fieldName(res.data.field, "ar")} أولًا (تعديل). يحتاج المقال المنشور كل نصوصه باللغتين وصورة غلاف.`)
        : res.data?.result === "not-allowed"
          ? t("Only an article that was never published can be deleted. Hide it instead.", "يمكن حذف المقال الذي لم يُنشر فقط. أخفِه بدلًا من ذلك.")
          : res.data?.result === "changed"
            ? `${movedMeanwhile(t, res)} ${t("Press Edit to see its text.", "اضغط «تعديل» لرؤية نصه.")}`
            : movedMeanwhile(t, res) ?? t("That did not work. Try again.", "لم ينجح ذلك. حاول مجددًا."),
    );
  };

  const cell = "px-5 py-3.5 align-top";
  const address = `${lang === "en" ? "/en" : ""}/blog/${r.slug}`;
  return (
    <>
      <tr id={`row-${r.id}`} className={ring}>
        <td className={`${cell} max-w-[24rem]`}>
          <div className="flex items-start gap-3">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            {r.cover ? <img src={blogCover(r.cover, 640)} alt="" className="h-12 w-[4.8rem] shrink-0 rounded-lg object-cover ring-1 ring-fg/10" /> : <span className="h-12 w-[4.8rem] shrink-0 rounded-lg bg-fg/[0.06]" />}
            <div className="min-w-0">
              <b dir="auto" className="block break-words font-semibold ltr:text-left rtl:text-right">{t(r.titleEn, r.titleAr)}</b>
              <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-dk-muted">
                {r.status === "live" ? (
                  <a dir="ltr" href={address} target="_blank" rel="noreferrer" className="font-mono text-primary underline-offset-2 hover:underline">{address}</a>
                ) : (
                  <code dir="ltr">/blog/{r.slug}</code>
                )}
                {(r.topicEn || r.topicAr) && <span>{t(r.topicEn, r.topicAr)}</span>}
              </div>
            </div>
          </div>
        </td>
        <td className={cell}>
          <Badge tone={STATUS_TONE[r.status]}>{w.status(r.status)}</Badge>
        </td>
        <td className={`${cell} whitespace-nowrap text-dk-muted`}>{r.publishedOn ? dateText(r.publishedOn, lang, "day") : "-"}</td>
        {/* «آخر تعديل»: «اليوم», «أمس», «قبل أسبوع»; the exact time and who in the tooltip */}
        <td className={`${cell} whitespace-nowrap text-dk-muted`} title={`${f.dateTime(r.updatedAt)}${r.by ? ` · ${r.by}` : ""}`}>
          {edited(r.updatedAt)}
        </td>
        <td className={`${cell} text-end`}>
          {!asking && (
            <div className="flex flex-wrap justify-end gap-2">
              <Btn kind="ghost" className="dk-btn--sm" onClick={onEdit}>{t("Edit", "تعديل")}</Btn>
              {BLOG_NEXT[r.status].map((to) => (
                <Btn key={to} kind={to === "live" ? "primary" : "ghost"} className="dk-btn--sm" onClick={() => setAsking(to)}>{w.move(r.status, to)}</Btn>
              ))}
              {deletable && <Btn kind="danger" className="dk-btn--sm" onClick={() => setAsking("delete")}>{t("Delete", "حذف")}</Btn>}
            </div>
          )}
        </td>
      </tr>
      {(asking || err) && (
        <UnderRow cols={5} pad="px-5 pb-4">
          {asking && (
            <div className="flex flex-wrap items-center gap-2 rounded-xl bg-dk-warn-tint p-3 text-sm">
              <p className="min-w-0 flex-1">
                <span className="font-semibold">{asking === "delete" ? t("Delete this article for good?", "حذف هذا المقال نهائيًا؟") : `${w.move(r.status, asking)}?`}</span>{" "}
                <span className="text-dk-muted">{asking === "delete" ? "" : w.ask(asking)}</span>
              </p>
              <Btn kind={asking === "delete" || asking === "hidden" || asking === "declined" ? "danger" : "primary"} disabled={busy} onClick={() => (asking === "delete" ? beforeDelete(() => void act()) : void act())}>{t("Yes", "نعم")}</Btn>
              <Btn kind="ghost" disabled={busy} onClick={() => setAsking(null)}>{t("Cancel", "إلغاء")}</Btn>
            </div>
          )}
          {err && <p role="alert" className="mt-2 text-sm font-semibold text-red-600">{err}</p>}
        </UnderRow>
      )}
    </>
  );
}

/** A field's name in a sentence ("the summary in Arabic"), in each language */
function useFieldNames() {
  const names: Record<string, [string, string]> = {
    topicEn: ["the topic in English", "الموضوع بالإنجليزية"], topicAr: ["the topic in Arabic", "الموضوع بالعربية"],
    summaryEn: ["the short line in English", "السطر القصير بالإنجليزية"], summaryAr: ["the short line in Arabic", "السطر القصير بالعربية"],
    bodyEn: ["the text in English", "النص بالإنجليزية"], bodyAr: ["the text in Arabic", "النص بالعربية"],
    cover: ["the cover picture", "صورة الغلاف"], coverAltEn: ["the cover's description in English", "وصف الغلاف بالإنجليزية"], coverAltAr: ["the cover's description in Arabic", "وصف الغلاف بالعربية"],
  };
  return (field: unknown, lang: "en" | "ar") => names[String(field)]?.[lang === "en" ? 0 : 1] ?? (lang === "en" ? "every field" : "كل الحقول");
}

/** When a post was last changed: «اليوم», «أمس», then «قبل 3 أيام», «قبل أسبوع», «قبل شهر» */
function useEdited() {
  const f = useFmt();
  const { lang } = usePrefs();
  return (v: string) => {
    const days = jordanDaysAgo(new Date(v).getTime());
    if (days < 2) return f.day(v);
    if (days < 7) return agoOf(days, "day", lang);
    if (days < 30) return agoOf(Math.floor(days / 7), "week", lang);
    if (days < 365) return agoOf(Math.floor(days / 30), "month", lang);
    return agoOf(Math.floor(days / 365), "year", lang);
  };
}

function Editor({ form, setForm, onLoad, onSaved, onGone }: { form: Form; setForm: (f: Form | null) => void; /* fills the form from the post as it is saved now */ onLoad: (r: Row) => void; onSaved: (id: string | null, body: Body, row: Row | null) => void; onGone: () => void }) {
  const t = useT();
  const saving = useSending();
  const makeOnce = useMakeOnce();
  useUnsaved(null, 0, saving.busy);
  const askUnsaved = useAskUnsaved();
  const fieldName = useFieldNames();
  /* another staff member saved this post since the form was filled */
  const [newer, setNewer] = useState<Row | null>(null);
  /* the saved one was deleted while it was open here: the form goes on as a new one */
  const [gone, setGone] = useState(false);
  const [err, setErr] = useState("");
  useEffect(() => setErr(""), [form]);
  const [look, setLook] = useState<"en" | "ar">("ar");
  const [uploading, setUploading] = useState(false);
  const picker = useRef<HTMLInputElement>(null);
  const set = <K extends keyof Form>(k: K, v: Form[K]) => setForm({ ...form, [k]: v });
  const slug = form.slugTouched ? form.slug : slugOf(form.titleEn);

  const fields: Record<string, string> = {
    slug: t("The address: small English letters, digits and dashes (at least 2).", "العنوان: أحرف إنجليزية صغيرة وأرقام وشَرطات (حرفان على الأقل)."),
    titleEn: t("Write the title in English.", "اكتب العنوان بالإنجليزية."),
    titleAr: t("Write the title in Arabic.", "اكتب العنوان بالعربية."),
    cover: t("Upload the cover again.", "ارفع صورة الغلاف مجددًا."),
  };

  /* the cover goes up as one of the platform's files (app/api/diwan/media), then the form keeps its address */
  const upload = async (file: File | undefined) => {
    if (!file) return;
    setErr("");
    setUploading(true);
    try {
      /* through the one door for changes (sendChange.ts), as components/media.ts sends a store's pictures */
      const res = await sendChange("/api/diwan/media?kind=design", "POST", file, { wait: 5 * 60_000, headers: { "Content-Type": file.type || "application/octet-stream" } });
      if (!res.status) throw new Error("offline");
      if (res.status === 401) toSignIn();
      const data = res.data as { url?: unknown } | null;
      const url = typeof data?.url === "string" ? data.url.replace(/^https?:\/\/[^/]+/, "") : "";
      if (res.ok && BLOG_COVER.test(url)) set("cover", url);
      else setErr(res.status === 413 ? t("That picture is too big.", "هذه الصورة كبيرة جدًا.") : t("That picture could not be uploaded. Use a JPG, PNG or WebP photo.", "تعذّر رفع هذه الصورة. استخدم صورة JPG أو PNG أو WebP."));
    } catch {
      setErr(t("That picture could not be uploaded. Check the connection and try again.", "تعذّر رفع الصورة. تحقق من الاتصال وحاول مجددًا."));
    } finally {
      setUploading(false);
      if (picker.current) picker.current.value = "";
    }
  };

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    setErr("");
    if (!BLOG_SLUG.test(slug)) return setErr(fields.slug);
    if (saving.busy || uploading) return;
    const body: Body = { ...(Object.fromEntries(FIELDS.map((k) => [k, form[k]])) as Body), slug };
    setNewer(null);
    setGone(false);
    const change = (id: string, was: Body | null | undefined) => send(`/api/diwan/blog/${id}`, "PATCH", { ...body, was });
    const r = await saving.send(() => (form.id ? change(form.id, form.was) : makeOnce("/api/diwan/blog", body, send, (made) => change(made.id, made.row ? wordsOf(made.row) : undefined))));
    if (!r) return;
    if (r.ok) {
      const id = form.id ?? (r.data?.id ? String(r.data.id) : null);
      return saving.afterSaved(() => onSaved(id, body, (r.data?.row as Row | undefined) ?? null));
    }
    if (r.data?.result === "changed" && r.data.row) return setNewer(r.data.row as Row);
    if (r.status === 404 && form.id) {
      setGone(true);
      setForm({ ...form, id: null, was: null });
      return onGone();
    }
    if (r.data?.result === "taken") return setErr(t("Another article has this address.", "يوجد مقال آخر بهذا العنوان."));
    if (r.data?.result === "not-ready")
      return setErr(t(`This article is published, so ${fieldName(r.data.field, "en")} can't be empty.`, `هذا المقال منشور، فلا يمكن أن يكون ${fieldName(r.data.field, "ar")} فارغًا.`));
    setErr(fields[r.data?.field] ?? saveFailWords(t, saveFail(r)));
  };

  const label = "mb-1 block text-sm font-semibold";
  const hint = t(
    "Blank line: new paragraph · “## ” heading · “- ” list · [words](/path) link to a page of the site (written with its Arabic address; English readers go to its /en twin)",
    "سطر فارغ: فقرة جديدة · «## » عنوان · «- » قائمة · [كلمات](/path) رابط لصفحة في الموقع (بعنوانها العربي، ويذهب قارئ الإنجليزية إلى نسختها /en)",
  );
  const L = look;
  const pick = (en: string, ar: string) => (L === "en" ? en : ar);
  const lang = (l: "en" | "ar") => () => setLook(l);
  const text = (bodyField: "bodyEn" | "bodyAr", id: string, title: string) => (
    <>
      <label className={`${label} mt-3`} htmlFor={id}>{title}</label>
      <textarea id={id} className={area} rows={14} maxLength={BLOG_LIMITS.body} value={form[bodyField]} onChange={(e) => set(bodyField, e.target.value)} onFocus={lang(bodyField === "bodyEn" ? "en" : "ar")} />
    </>
  );

  return (
    <form ref={saving.hold} onSubmit={save} className={`${card} mb-6`}>
      <h2 className="mb-4 text-lg font-bold">{form.id ? t("Edit article", "تعديل المقال") : t("New article", "مقال جديد")}</h2>
      <div className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
        <div className="min-w-0 space-y-5">
          <div className="grid gap-4 md:grid-cols-2">
            <div dir="ltr" lang="en">
              <label className={label} htmlFor="bten">Title (English) *</label>
              <input id="bten" className={field} maxLength={BLOG_LIMITS.title} value={form.titleEn} onChange={(e) => set("titleEn", e.target.value)} onFocus={lang("en")} />
              <label className={`${label} mt-3`} htmlFor="btopen">Topic (English)</label>
              <input id="btopen" className={field} maxLength={BLOG_LIMITS.topic} placeholder="Getting started" value={form.topicEn} onChange={(e) => set("topicEn", e.target.value)} onFocus={lang("en")} />
              <label className={`${label} mt-3`} htmlFor="bsen">Short line (English)</label>
              <input id="bsen" className={field} maxLength={BLOG_LIMITS.summary} value={form.summaryEn} onChange={(e) => set("summaryEn", e.target.value)} onFocus={lang("en")} />
              {text("bodyEn", "bben", "Text (English)")}
            </div>
            <div dir="rtl" lang="ar">
              <label className={label} htmlFor="btar">العنوان (بالعربية) *</label>
              <input id="btar" className={field} maxLength={BLOG_LIMITS.title} value={form.titleAr} onChange={(e) => set("titleAr", e.target.value)} onFocus={lang("ar")} />
              <label className={`${label} mt-3`} htmlFor="btopar">الموضوع (بالعربية)</label>
              <input id="btopar" className={field} maxLength={BLOG_LIMITS.topic} placeholder="البداية" value={form.topicAr} onChange={(e) => set("topicAr", e.target.value)} onFocus={lang("ar")} />
              <label className={`${label} mt-3`} htmlFor="bsar">سطر قصير (بالعربية)</label>
              <input id="bsar" className={field} maxLength={BLOG_LIMITS.summary} value={form.summaryAr} onChange={(e) => set("summaryAr", e.target.value)} onFocus={lang("ar")} />
              {text("bodyAr", "bbar", "النص (بالعربية)")}
            </div>
          </div>
          <p className="-mt-2 text-xs text-muted">{hint}</p>

          {/* the cover: one picture for both languages, with what it shows for readers who can't see it */}
          <div>
            <span className={label}>{t("Cover picture", "صورة الغلاف")}</span>
            <div className="flex flex-wrap items-center gap-3">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              {form.cover ? <img src={blogCover(form.cover, 640)} alt="" className="h-20 w-32 rounded-lg object-cover ring-1 ring-fg/10" /> : <span className="h-20 w-32 rounded-lg bg-fg/[0.06]" />}
              <input ref={picker} type="file" accept="image/jpeg,image/png,image/webp" className="sr-only" id="bcover" onChange={(e) => void upload(e.target.files?.[0])} />
              <Btn kind="ghost" type="button" disabled={uploading} onClick={() => picker.current?.click()}>
                {uploading ? t("Uploading…", "جارٍ الرفع…") : form.cover ? t("Change picture", "تغيير الصورة") : t("Upload picture", "رفع صورة")}
              </Btn>
              <span className="text-xs text-muted">{t("A wide photo works best (16:10), at least 1280 pixels wide.", "الأفضل صورة عريضة (16:10) بعرض 1280 بكسل على الأقل.")}</span>
            </div>
            <div className="mt-3 grid gap-4 md:grid-cols-2">
              <div dir="ltr" lang="en">
                <label className={label} htmlFor="balten">What the cover shows (English)</label>
                <input id="balten" className={field} maxLength={BLOG_LIMITS.coverAlt} value={form.coverAltEn} onChange={(e) => set("coverAltEn", e.target.value)} onFocus={lang("en")} />
              </div>
              <div dir="rtl" lang="ar">
                <label className={label} htmlFor="baltar">ماذا تُظهر صورة الغلاف (بالعربية)</label>
                <input id="baltar" className={field} maxLength={BLOG_LIMITS.coverAlt} value={form.coverAltAr} onChange={(e) => set("coverAltAr", e.target.value)} onFocus={lang("ar")} />
              </div>
            </div>
          </div>

          <div className="min-w-0">
            <label className={label} htmlFor="bslug">{t("Address", "العنوان في الرابط")}</label>
            <div className="flex items-center gap-1" dir="ltr">
              <span className="shrink-0 whitespace-nowrap text-xs text-muted">bastah.co/blog/</span>
              <input id="bslug" className={field} maxLength={61} value={slug} onChange={(e) => setForm({ ...form, slug: e.target.value.toLowerCase(), slugTouched: true })} />
            </div>
            {form.id && form.was && form.was.slug !== slug && (
              <p className="mt-1 text-xs text-muted">{t("Links to the old address will stop working.", "ستتوقف الروابط إلى العنوان القديم عن العمل.")}</p>
            )}
          </div>

          <EditorFoot err={err} gone={gone} onNewer={newer && (() => onLoad(newer))} save={saving.state} editing={!!form.id} onCancel={() => askUnsaved(() => setForm(null))} />
        </div>

        {/* the preview: the article as the website shows it, in the language picked */}
        <div className="min-w-0 xl:sticky xl:top-20 xl:self-start">
          <div className="mb-2 flex items-center justify-between gap-2">
            <span className="text-sm font-semibold">{t("Preview", "معاينة")}</span>
            <div className="flex gap-1" role="group" aria-label={t("Language", "اللغة")}>
              {(["ar", "en"] as const).map((l) => (
                <Btn key={l} type="button" kind={L === l ? "primary" : "ghost"} className="dk-btn--sm" aria-pressed={L === l} onClick={() => setLook(l)}>{l === "ar" ? "العربية" : "English"}</Btn>
              ))}
            </div>
          </div>
          <article dir={L === "ar" ? "rtl" : "ltr"} lang={L} className="max-h-[80vh] overflow-y-auto rounded-2xl bg-card p-5 shadow-sm ring-1 ring-fg/10">
            <span className="text-xs font-bold uppercase tracking-wide text-primary">{pick(form.topicEn, form.topicAr) || pick("Topic", "الموضوع")}</span>
            <h3 className="mt-1 text-2xl font-extrabold leading-tight">{pick(form.titleEn, form.titleAr) || pick("Title", "العنوان")}</h3>
            {pick(form.summaryEn, form.summaryAr) && <p className="mt-2 text-muted">{pick(form.summaryEn, form.summaryAr)}</p>}
            <p className="mt-2 text-xs text-muted">{readTime({ en: form.bodyEn, ar: form.bodyAr })[L]}</p>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            {form.cover && <img src={blogCover(form.cover, 1280)} alt={pick(form.coverAltEn, form.coverAltAr)} className="mt-4 aspect-[16/10] w-full rounded-xl object-cover" />}
            <PageBody className="mt-4" text={pick(form.bodyEn, form.bodyAr) || pick("No text yet.", "لا يوجد نص بعد.")} />
          </article>
        </div>
      </div>
    </form>
  );
}
