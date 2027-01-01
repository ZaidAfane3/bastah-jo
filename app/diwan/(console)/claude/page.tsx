"use client";

import Link from "next/link";
import { useState } from "react";
import { CopyButton } from "@/components/CopyButton";
import { HiddenEmail } from "@/components/HiddenEmail";
import { usePrefs } from "@/components/Prefs";
import { askConfirm, tell } from "@/components/diwan/dialogs";
import { NoteFold } from "@/components/diwan/NoteFold";
import { saveFail, saveFailWords } from "@/components/diwan/saveFail";
import { ClaudeSkeleton } from "@/components/diwan/skeletons";
import { allowedOnWords, STAFF_CLAUDE_DAYS, STAFF_MCP_ADDRESS, type StaffConnection, type StaffConnectionsAnswer } from "@/components/diwan/staffClaude";
import { Accent, Badge, Btn, card, DataTable, Empty, Loaded, PageHead, send, td, useApi, useFmt, useT } from "@/components/diwan/ui";

/* «Diwan في Claude» (owner, 1 Jan 2027): the address a staff member pastes in Claude with its steps, what they connected,
   and the rest of the team's connections for whoever may manage staff, each with Disconnect. It works only while its switch
   in Platform settings is on; disconnecting always works. Live data from /api/diwan/claude (server/staffConnect). */

/* Claude's page where a connector is added (its help article 11175166) */
const CLAUDE_CONNECTORS = "https://claude.ai/customize/connectors";
/* a button of Claude's, by its own English name in both languages */
const Name = ({ children }: { children: string }) => <bdi dir="ltr" lang="en" className="font-semibold">{children}</bdi>;
const link = "font-semibold text-primary underline underline-offset-2";

export default function StaffClaudePage() {
  const t = useT();
  const s = useApi<StaffConnectionsAnswer>("/api/diwan/claude");
  const [busy, setBusy] = useState("");

  async function disconnect(c: StaffConnection, mine: boolean) {
    const sure = await askConfirm({
      title: mine ? t(`Disconnect ${c.app}?`, `فصل ${c.app}؟`) : t(`Disconnect ${c.who.name}'s ${c.app}?`, `فصل ${c.app} الخاص بـ ${c.who.name}؟`),
      body: t("It stops reading Diwan at once. To use it again, connect it again.", "يتوقف عن قراءة Diwan فورًا. لاستخدامه مجددًا يجب ربطه من جديد."),
      confirm: t("Disconnect", "فصل"),
      danger: true,
    });
    if (!sure) return;
    setBusy(c.id);
    const r = await send("/api/diwan/claude", "POST", { disconnect: c.id });
    setBusy("");
    if (!r.ok) await tell({ title: t("It wasn't disconnected", "لم يُفصل"), body: saveFailWords(t, saveFail(r)) });
    s.reload();
  }

  const heading = "mb-3 mt-7 text-[15px] font-bold";
  return (
    <div>
      <PageHead
        title={t("Diwan in Claude", "Diwan في Claude")}
        headline={<>{t("Diwan in ", "Diwan في ")}<Accent>Claude</Accent></>}
        sub={t("Ask Claude about the platform in your own words. It only reads.", "اسأل Claude عن المنصة بكلماتك. يقرأ فقط.")}
      />
      <Loaded s={s} skeleton={<ClaudeSkeleton />}>
        {(d) => (
          <>
            <section className={`${card} max-w-[820px]`}>
              <div className="flex flex-wrap items-center gap-2.5">
                <h2 className="text-[15px] font-bold">{t("Connect Claude to Diwan", "اربط Claude بـ Diwan")}</h2>
                <Badge tone={d.on ? "green" : "grey"}>{d.on ? t("On", "مفعّل") : t("Off", "متوقف")}</Badge>
              </div>
              {!d.on && (
                <p role="status" className="mt-3 rounded-xl bg-dk-soft px-4 py-3 text-sm leading-relaxed">
                  {t("It is switched off: nobody can connect, and what was connected before gets no answers. Turn it on in ", "متوقف: لا يستطيع أحد الربط، وما رُبط من قبل لا يصله جواب. فعّله من ")}
                  <Link href="/diwan/settings#diwan-claude" className={link}>{t("Platform settings", "إعدادات المنصة")}</Link>.
                </p>
              )}
              <div className="mt-4 flex flex-wrap items-center gap-3 rounded-[14px] bg-dk-soft px-3.5 py-3">
                <div className="min-w-0 flex-1 basis-[200px]">
                  <p className="text-xs font-semibold text-dk-muted">{t("Diwan's address for Claude", "عنوان Diwan في Claude")}</p>
                  <p dir="ltr" className="mt-0.5 break-all font-mono text-[13.5px] font-semibold rtl:text-right">{STAFF_MCP_ADDRESS}</p>
                </div>
                <CopyButton value={STAFF_MCP_ADDRESS} label={t("Copy the address", "نسخ العنوان")} />
              </div>
              <ol className="mt-5 grid gap-3">
                {[
                  <>{t("Open ", "افتح ")}<a href={CLAUDE_CONNECTORS} target="_blank" rel="noopener noreferrer" className={link}>{t("Claude's connectors page", "صفحة الموصلات في Claude")}<span className="sr-only"> {t("(opens in a new tab)", "(تفتح في تبويب جديد)")}</span></a>{t(", with your own Claude account.", "، بحسابك أنت في Claude.")}</>,
                  <>{t("Press ", "اضغط ")}<Name>Add</Name>{t(", then ", " ثم ")}<Name>Add custom connector</Name>{t(". Paste the address, press ", ". الصق العنوان واضغط ")}<Name>Continue</Name>{t(", then ", " ثم ")}<Name>Add</Name>.</>,
                  <>{t("Press ", "اضغط ")}<Name>Connect</Name>{t(". Diwan opens: sign in if it asks you, press “Allow”, then confirm with your password.", ". يفتح Diwan: سجّل الدخول إن طُلب منك، واضغط «السماح»، ثم أكّد بكلمة مرورك.")}</>,
                ].map((step, i) => (
                  <li key={i} className="flex items-start gap-3 text-sm leading-relaxed">
                    <span aria-hidden className="grid h-6 w-6 flex-none place-items-center rounded-full bg-dk-tint text-xs font-bold text-dk-brand-ink">{i + 1}</span>
                    <span className="min-w-0">{step}</span>
                  </li>
                ))}
              </ol>
              <NoteFold className="mt-4" title={t("Privacy and what Claude can read", "الخصوصية وما يمكن أن يقرأه Claude")}>
                <ul className="grid list-disc gap-1.5 ps-5">
                  <li>{t("It gives store names, links, plans, totals and ticket subjects. When you ask about a store's merchant, also their name, email and mobile, up to 30 merchants an hour. Lists and searches never give them.", "يعطي أسماء المتاجر وروابطها وباقاتها والمجاميع ومواضيع التذاكر. وعند السؤال عن تاجر متجر يعطي أيضًا اسمه وبريده وجواله، حتى 30 تاجرًا في الساعة، أما القوائم ونتائج البحث فلا تعطيها أبدًا.")}</li>
                  <li>{t("Never customers' names, emails, mobiles or addresses, a merchant's address, the messages inside a ticket, receipts, CliQ details or passwords.", "ولا يعطي أبدًا أسماء العملاء أو بريدهم أو جوالاتهم أو عناوينهم، أو عنوان التاجر، أو الرسائل داخل التذاكر، أو الإيصالات، أو بيانات كليك، أو كلمات المرور.")}</li>
                  <li>{t("Store names and ticket subjects are shown as merchants wrote them. Emails and phone numbers in them are hidden where we can spot them, but a person's name typed there can reach Claude.", "تظهر أسماء المتاجر ومواضيع التذاكر كما كتبها التجار. نُخفي ما نتعرّف عليه فيها من بريد وأرقام هواتف، لكن اسم شخص كُتب هناك قد يصل إلى Claude.")}</li>
                  <li>{t("The answers go to Claude and stay in your chat there. Keep that chat to yourself.", "تذهب الإجابات إلى Claude وتبقى في محادثتك هناك. لا تشاركها مع أحد.")}</li>
                  <li>{t(`A connection lasts ${STAFF_CLAUDE_DAYS} days. It ends sooner if your password changes or your access is taken away.`, `يدوم الربط ${STAFF_CLAUDE_DAYS} يومًا. وينتهي قبلها إن تغيّرت كلمة مرورك أو أُزيلت صلاحية دخولك.`)}</li>
                  <li>{t("The staff log shows each question: which kind and which store, never your words or the answer.", "يعرض سجل الفريق كل سؤال: نوعه والمتجر الذي يخصه، دون كلماتك أو الجواب.")}</li>
                  <li>{t("For each connection we keep who allowed it, when, and on which browser, system and country.", "نحفظ لكل ربط من سمح به ومتى، والمتصفح والنظام والبلد الذي سُمح به منه.")}</li>
                </ul>
              </NoteFold>
            </section>

            <h2 className={heading}>{t("What you connected", "ما ربطته أنت")}</h2>
            <List list={d.mine} busy={busy} onEnd={(c) => void disconnect(c, true)} none={t("You have nothing connected.", "لم تربط شيئًا.")} />
            {d.others && (
              <>
                <h2 className={heading}>{t("The rest of the team", "بقية الفريق")}</h2>
                <List list={d.others} busy={busy} onEnd={(c) => void disconnect(c, false)} none={t("Nobody else has anything connected.", "لم يربط أحد غيرك شيئًا.")} who />
              </>
            )}
          </>
        )}
      </Loaded>
    </div>
  );
}

function List({ list, busy, onEnd, none, who = false }: { list: StaffConnection[]; busy: string; onEnd: (c: StaffConnection) => void; none: string; who?: boolean }) {
  const t = useT();
  const f = useFmt();
  const { lang } = usePrefs();
  if (!list.length) return <Empty compact title={none} />;
  const button = (c: StaffConnection) => (
    <Btn kind="ghost" disabled={!!busy} aria-busy={busy === c.id} onClick={() => onEnd(c)} aria-label={who ? t(`Disconnect ${c.who.name}'s ${c.app}`, `فصل ${c.app} الخاص بـ ${c.who.name}`) : t(`Disconnect ${c.app}`, `فصل ${c.app}`)}>
      {t("Disconnect", "فصل")}
    </Btn>
  );
  return (
    <DataTable head={[t("App", "التطبيق"), t("Last question", "آخر سؤال"), t("Ends", "ينتهي"), ""]}>
      {list.map((c) => (
        <tr key={c.id}>
          <td className={td}>
            <bdi className="font-semibold">{c.app}</bdi>
            {/* who allowed it, when and where, so the team can tell its own from one it doesn't know */}
            <span className="block text-xs text-dk-muted">{t("Allowed by ", "سمح به ")}<bdi>{c.who.name}</bdi></span>
            {c.who.email && <span className="block max-w-[240px] text-xs text-dk-muted"><HiddenEmail lang={lang} email={c.who.email} /></span>}
            <span className="block text-xs text-dk-muted">{t("Connected ", "رُبط ")}{f.dateTime(c.madeAt)}</span>
            {allowedOnWords(c.on, lang) && <span className="block text-xs text-dk-muted">{t("From ", "من ")}<bdi dir={lang === "ar" ? "rtl" : "ltr"}>{allowedOnWords(c.on, lang)}</bdi></span>}
            {/* on a phone the button stands where the table is in view, not past its edge */}
            <span className="mt-2 block sm:hidden">{button(c)}</span>
          </td>
          <td className={`${td} text-dk-muted`}>{c.usedAt ? f.ago(c.usedAt) : t("None yet", "لا شيء بعد")}</td>
          <td className={`${td} whitespace-nowrap text-dk-muted`}>{f.date(c.endsAt)}</td>
          <td className={`${td} hidden text-end sm:table-cell`}>{button(c)}</td>
        </tr>
      ))}
    </DataTable>
  );
}
