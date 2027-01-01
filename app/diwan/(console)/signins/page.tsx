"use client";

import { useState } from "react";
import { askConfirm, tell } from "@/components/diwan/dialogs";
import { ShopAndOwner } from "@/components/diwan/shopBits";
import { SigninsSkeleton } from "@/components/diwan/skeletons";
import { Accent, Badge, Btn, DataTable, Empty, Loaded, PageHead, refusedWords, send, td, useApi, useFmt, useT } from "@/components/diwan/ui";

/* The sign-ins that must wait after too many wrong passwords (owner, 30 Dec 2026), and a button that ends one wait. Every
   lift is in the staff log. Live data from /api/diwan/signins (server/signinBlocks.ts). */

type Account = { type: "shop" | "staff"; id: string; name: string; owner: string; places: number; held: boolean; until: number };
type Address = { id: string; shown: string; diwan: boolean };
type Data = { accounts: Account[]; unknown: number; addresses: Address[] };

export default function SigninsPage() {
  const t = useT();
  const f = useFmt();
  const s = useApi<Data>("/api/diwan/signins");
  /* the one being lifted: its button only */
  const [busy, setBusy] = useState("");

  async function lift(type: Account["type"] | "address", id: string, who: string) {
    const sure = await askConfirm({
      title: t(`Let ${who} try again now?`, `السماح بالمحاولة الآن: ${who}؟`),
      body: t("Do this only when you are sure the owner is asking: the wait is what stops someone guessing the password. The right password is still needed.", "افعل ذلك فقط إن تأكدت أن صاحب الحساب هو من يطلب: هذا الانتظار هو ما يوقف من يحاول تخمين كلمة المرور. تبقى كلمة المرور الصحيحة مطلوبة."),
      confirm: t("Let them try", "اسمح بالمحاولة"),
    });
    if (!sure) return;
    setBusy(`${type}:${id}`);
    const r = await send("/api/diwan/signins", "POST", { type, id });
    setBusy("");
    /* "gone": it ended by itself meanwhile, which is what they wanted */
    if (!r.ok && r.data?.result !== "gone")
      await tell({
        title: t("It wasn't lifted", "لم يُرفع الإيقاف"),
        body: refusedWords(t, r) ?? (r.data?.result === "slow-down" ? t("You lifted many in the last hour. Wait a while and try again.", "رفعت الإيقاف عن كثيرين خلال الساعة الماضية. انتظر قليلًا ثم حاول مجددًا.") : t("Try again in a moment.", "حاول مجددًا بعد قليل.")),
      });
    s.reload();
  }
  const button = (type: Account["type"] | "address", id: string, who: string) => (
    <Btn kind="ghost" disabled={!!busy} aria-busy={busy === `${type}:${id}`} onClick={() => lift(type, id, who)} aria-label={t(`Let ${who} try again`, `اسمح بالمحاولة: ${who}`)}>
      {t("Lift block", "ارفع الإيقاف")}
    </Btn>
  );
  /* on a phone the button stands where the table is in view, not past its edge */
  const phone = (b: React.ReactNode) => <span className="mt-2 block sm:hidden">{b}</span>;
  const wide = `${td} hidden text-end sm:table-cell`;
  const heading = "mb-2 mt-6 text-[15px] font-bold";

  return (
    <div>
      <PageHead
        title={t("Blocked sign-ins", "الدخول الموقوف")}
        headline={
          <>
            {t("Sign-ins ", "دخول ")}
            <Accent>{t("on hold", "موقوف مؤقتًا")}</Accent>
          </>
        }
        /* the waits are kept in the server's memory (server/signinBlocks.ts): said, so an empty list after a restart is not a surprise */
        sub={t("Who must wait after too many wrong passwords. Kept in the server's memory: a restart lifts every wait.", "من عليه الانتظار بعد كلمات مرور خاطئة كثيرة. تُحفظ في ذاكرة الخادم، فإعادة تشغيله ترفع كل انتظار.")}
      />
      <Loaded s={s} skeleton={<SigninsSkeleton />}>
        {(d) => (
          <>
            {!d.accounts.length && !d.addresses.length && !d.unknown ? (
              <Empty title={t("Nobody is blocked now.", "لا أحد موقوف الآن.")} />
            ) : (
              <>
                {d.accounts.length > 0 && (
                  <DataTable head={[t("Who", "من"), t("Blocked", "الإيقاف"), t("Ends by itself", "ينتهي وحده"), ""]}>
                    {d.accounts.map((x) => (
                      <tr key={`${x.type}:${x.id}`}>
                        <td className={`${td} max-w-[16rem]`}>
                          {x.type === "shop" ? <ShopAndOwner id={x.id} shop={x.name} owner={x.owner} truncate /> : (
                            <>
                              <bdi className="font-semibold">{x.name}</bdi>
                              <span className="block text-xs text-dk-muted">{t("Diwan's team", "فريق Diwan")}</span>
                            </>
                          )}
                        </td>
                        <td className={td}>
                          {x.held ? <Badge tone="red">{t("From every new place", "من كل مكان جديد")}</Badge> : <Badge tone="amber">{f.count(x.places, ["place", "places"], { one: "مكان واحد", two: "مكانان", few: "أماكن", many: "مكانًا" })}</Badge>}
                          {phone(button(x.type, x.id, x.name || x.owner))}
                        </td>
                        <td className={`${td} whitespace-nowrap text-dk-muted`}>{f.time(new Date(x.until).toISOString())}</td>
                        <td className={wide}>{button(x.type, x.id, x.name || x.owner)}</td>
                      </tr>
                    ))}
                  </DataTable>
                )}
                {d.addresses.length > 0 && (
                  <section>
                    <h2 className={heading}>{t("Internet connections", "اتصالات الإنترنت")}</h2>
                    <p className="mb-3 text-[13px] text-dk-muted">{t("Too many wrong passwords from one connection, on any accounts. New browsers on it must wait up to 30 minutes.", "كلمات مرور خاطئة كثيرة من اتصال واحد، على أي حسابات. المتصفحات الجديدة عليه تنتظر حتى 30 دقيقة.")}</p>
                    <DataTable head={[t("Connection", "الاتصال"), t("Signing in to", "الدخول إلى"), ""]}>
                      {d.addresses.map((x) => (
                        <tr key={x.id}>
                          <td className={td}><bdi dir="ltr" className="font-semibold">{x.shown}</bdi>{phone(button("address", x.id, x.shown))}</td>
                          <td className={td}>{x.diwan ? "Diwan" : t("Stores", "المتاجر")}</td>
                          <td className={wide}>{button("address", x.id, x.shown)}</td>
                        </tr>
                      ))}
                    </DataTable>
                  </section>
                )}
                {d.unknown > 0 && (
                  <p className="mt-5 text-[13px] text-dk-muted">
                    {t("Also blocked, with an email or mobile that has no account:", "وموقوف أيضًا، ببريد أو جوال بلا حساب:")} {f.num(d.unknown)}
                  </p>
                )}
              </>
            )}
          </>
        )}
      </Loaded>
    </div>
  );
}
