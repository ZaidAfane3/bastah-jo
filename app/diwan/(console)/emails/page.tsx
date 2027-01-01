"use client";

import { EMAIL_KINDS, whyFailed, type EmailKind } from "@/components/diwan/emailKinds";
import { ShopAndOwner, ShopOnly, useUrlParam } from "@/components/diwan/shopBits";
import { EmailsBarSkeleton, EmailsSkeleton } from "@/components/diwan/skeletons";
import { Accent, Badge, chip, DataTable, Empty, ListTop, Loaded, LoadMore, PageHead, td, useApi, useFmt, useMore, useT } from "@/components/diwan/ui";
import { oneOf, useListScroll, useListState } from "@/components/diwan/useListState";

/* The stores' emails that wait or never went (owner, 30 Dec 2026), to read only: which store, and inside it which emails and
   why. Never who one was for. Live data from /api/diwan/emails (server/emailTrouble.ts). */

type Store = { id: string; shopName: string; ownerName: string; waiting: number; oldest: string | null; failed: number; lastFailed: string | null };
type Stores = { rows: Store[]; next: string | null; stores: number; waiting: number; failed: number };
type One = {
  shopName: string;
  ownerName: string;
  waiting: { kind: EmailKind; order: number | null; count: number; since: string; next: string | null }[];
  failed: { kind: EmailKind; order: number | null; count: number; tries: number; status: number | null; at: string }[];
};

const SHOWN = ["all", "failed", "waiting"] as const;
const LIST = { show: oneOf(SHOWN) };

export default function EmailsPage() {
  const t = useT();
  const [shopParam, setShop] = useUrlParam("shop");
  const shop = /^\d+$/.test(shopParam) ? shopParam : "";
  return (
    <div>
      <PageHead
        title={t("Emails", "رسائل البريد")}
        headline={
          <>
            {t("Emails that ", "رسائل ")}
            <Accent>{t("didn't go", "لم تُرسل")}</Accent>
          </>
        }
        sub={t("What failed in the last 30 days and what is still waiting, store by store.", "ما فشل في آخر 30 يومًا وما زال ينتظر، لكل متجر.")}
      />
      {shop ? <OneStore id={shop} onClear={() => setShop("")} /> : <AllStores onOpen={setShop} />}
    </div>
  );
}

function AllStores({ onOpen }: { onOpen: (id: string) => void }) {
  const t = useT();
  const f = useFmt();
  const [list, setList] = useListState(LIST);
  const show = list.show as (typeof SHOWN)[number];
  const s = useMore<Stores>(`/api/diwan/emails?show=${show}`, (d) => d.next);
  useListScroll(s);
  const name = (x: (typeof SHOWN)[number]) => ({ all: t("All", "الكل"), failed: t("Failed", "فشلت"), waiting: t("Waiting", "تنتظر") })[x];
  const open = (r: Store) => (
    <button type="button" onClick={() => onOpen(r.id)} className="dk-link whitespace-nowrap text-[13px]">
      {/* the name starts with the words on screen (WCAG 2.5.3); the store's name is added for screen readers only */}
      {t("See emails", "اعرض الرسائل")}
      <span className="sr-only"> {t(`of ${r.shopName || r.ownerName}`, `لـ ${r.shopName || r.ownerName}`)}</span>
    </button>
  );
  const total = (x: (typeof SHOWN)[number]) => (s.data && x !== "all" ? ` ${f.num(s.data[x])}` : "");
  return (
    <>
      <ListTop s={s} none={!!s.data && !s.data.waiting && !s.data.failed} skeleton={<EmailsBarSkeleton />}>
        <div className="mb-4 flex flex-wrap gap-2">
          {SHOWN.map((x) => (
            <button key={x} type="button" aria-pressed={show === x} onClick={() => setList({ show: x })} className={chip(show === x)}>
              {name(x)}{total(x)}
            </button>
          ))}
        </div>
      </ListTop>
      <Loaded s={s} skeleton={<EmailsSkeleton />}>
        {(d) =>
          d.rows.length === 0 ? (
            show === "all" ? (
              <Empty title={t("Every email went out.", "كل الرسائل أُرسلت.")} sub={t("Nothing is waiting, and nothing failed in the last 30 days.", "لا شيء ينتظر، ولم يفشل شيء في آخر 30 يومًا.")} />
            ) : (
              <Empty title={show === "failed" ? t("No failed emails.", "لا رسائل فاشلة.") : t("No emails are waiting.", "لا رسائل تنتظر.")} />
            )
          ) : (
            <>
              <DataTable head={[t("Store", "المتجر"), t("Failed", "فشلت"), t("Waiting", "تنتظر"), ""]}>
                {d.rows.map((r) => (
                  <tr key={r.id}>
                    {/* on a phone the way in stands under the name: the last column is past the table's edge there */}
                    <td className={`${td} max-w-[16rem]`}>
                      <ShopAndOwner id={r.id} shop={r.shopName} owner={r.ownerName} truncate />
                      <span className="mt-1.5 block sm:hidden">{open(r)}</span>
                    </td>
                    <td className={td}>{r.failed ? <Count tone="red" n={r.failed} note={t(`last ${f.ago(r.lastFailed)}`, `آخرها ${f.ago(r.lastFailed)}`)} /> : <None />}</td>
                    <td className={td}>{r.waiting ? <Count tone="amber" n={r.waiting} note={t(`oldest ${f.ago(r.oldest)}`, `أقدمها ${f.ago(r.oldest)}`)} /> : <None />}</td>
                    <td className={`${td} hidden text-end sm:table-cell`}>{open(r)}</td>
                  </tr>
                ))}
              </DataTable>
              <LoadMore s={s} />
            </>
          )
        }
      </Loaded>
    </>
  );
}

const None = () => <span className="text-dk-muted">0</span>;
function Count({ tone, n, note }: { tone: "red" | "amber"; n: number; note: string }) {
  const f = useFmt();
  return (
    <span className="flex flex-wrap items-center gap-x-2 gap-y-1">
      <Badge tone={tone}>{f.num(n)}</Badge>
      <span className="text-xs text-dk-muted">{note}</span>
    </span>
  );
}

function OneStore({ id, onClear }: { id: string; onClear: () => void }) {
  const t = useT();
  const f = useFmt();
  const s = useApi<One>(`/api/diwan/emails?shop=${id}`);
  const what = (x: { kind: EmailKind; order: number | null; count: number }) => (
    <>
      <span className="font-semibold">{t(EMAIL_KINDS[x.kind].en, EMAIL_KINDS[x.kind].ar)}</span>
      {x.order !== null && <span className="block text-xs text-dk-muted">{t("Order", "طلب")} <bdi dir="ltr">#{x.order}</bdi></span>}
      {x.count > 1 && <span className="block text-xs text-dk-muted">{f.count(x.count, ["email", "emails"], { one: "رسالة واحدة", two: "رسالتان", few: "رسائل", many: "رسالة" })}</span>}
    </>
  );
  const heading = "mb-2 mt-6 text-[15px] font-bold";
  return (
    <>
      <ShopOnly id={id} name={s.data ? s.data.shopName || s.data.ownerName : null} onClear={onClear} />
      <Loaded s={s} skeleton={<EmailsSkeleton />} missing={{ title: t("There is no such store.", "لا يوجد متجر كهذا."), back: { href: "/diwan/emails", label: t("All emails", "كل الرسائل") } }}>
        {(d) =>
          !d.waiting.length && !d.failed.length ? (
            <Empty title={t("Every email of this store went out.", "كل رسائل هذا المتجر أُرسلت.")} />
          ) : (
            <>
              {d.failed.length > 0 && (
                <section>
                  <h2 className={heading}>{t("Failed", "فشلت")}</h2>
                  <DataTable head={[t("Email", "الرسالة"), t("Why", "السبب"), t("When", "متى")]}>
                    {d.failed.map((x, i) => {
                      const why = whyFailed(x.status);
                      return (
                        <tr key={i}>
                          <td className={td}>{what(x)}</td>
                          <td className={td}>
                            {t(why.en, why.ar)}
                            {x.tries > 1 && x.count === 1 && <span className="block text-xs text-dk-muted">{t("Tried", "حوولت")} {f.count(x.tries, ["time", "times"], { one: "مرة واحدة", two: "مرتين", few: "مرات", many: "مرة" })}</span>}
                          </td>
                          <td className={`${td} whitespace-nowrap text-dk-muted`}>{f.dateTime(x.at)}</td>
                        </tr>
                      );
                    })}
                  </DataTable>
                </section>
              )}
              {d.waiting.length > 0 && (
                <section>
                  <h2 className={heading}>{t("Waiting", "تنتظر")}</h2>
                  <DataTable head={[t("Email", "الرسالة"), t("Waiting since", "تنتظر منذ"), t("Next try", "المحاولة القادمة")]}>
                    {d.waiting.map((x, i) => (
                      <tr key={i}>
                        <td className={td}>{what(x)}</td>
                        <td className={`${td} whitespace-nowrap text-dk-muted`}>{f.dateTime(x.since)}</td>
                        <td className={`${td} whitespace-nowrap text-dk-muted`}>{x.next && new Date(x.next).getTime() > Date.now() ? f.dateTime(x.next) : t("In its turn", "في دورها")}</td>
                      </tr>
                    ))}
                  </DataTable>
                </section>
              )}
            </>
          )
        }
      </Loaded>
    </>
  );
}
