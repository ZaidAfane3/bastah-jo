"use client";

import { MerchantLogBarSkeleton } from "@/components/diwan/skeletons";
import { useEffect, useState } from "react";
import { usePrefs } from "@/components/Prefs";
import { MERCHANT_GROUPS } from "@/components/diwan/logGroups";
import { LOG_FIELDS, LogPage, useLog } from "@/components/diwan/LogPage";
import { MerchantLineText, merchantActionWords, type MerchantLine } from "@/components/diwan/merchantLogWords";
import { ShopLink } from "@/components/diwan/shopBits";
import { useFmt, useT } from "@/components/diwan/ui";

/* The merchant log: what merchants did with their accounts and stores (signing up and in, their password, email,
   mobile and 2-step, their setup steps, going live, their store's name, link, theme, delivery and ways to pay), newest first. Never
   their products, orders or customers. Signing in and out fills the log, so it is left out until asked for. It is only added to, so this page only reads it; "Load more" adds older lines. */

type Data = { rows: MerchantLine[]; next: string | null; actions: string[]; shopName: string | null };

export default function MerchantLogPage() {
  const t = useT();
  const f = useFmt();
  const { lang } = usePrefs();
  const log = useLog<Data>("/api/diwan/merchant-log", LOG_FIELDS);
  /* the choices stay while new lines load */
  const [actions, setActions] = useState<string[]>([]);
  useEffect(() => {
    if (log.s.data) setActions(log.s.data.actions);
  }, [log.s.data]);

  return (
    <LogPage
      bar={<MerchantLogBarSkeleton />}
      title={t("Merchant log", "سجل التجار")}
      searchHint={t("Store or owner name, or a kind of line", "اسم المتجر أو المالك، أو نوع السطر")}
      csv={{
        name: "bastah-merchant-log",
        head: [t("When", "الوقت"), t("Store", "المتجر"), t("What", "ماذا")],
        row: (r) => [f.dateTime(r.at), r.shop?.name ?? "", merchantActionWords(t, r.action)],
      }}
      href="/diwan/merchant-log"
      id="ml"
      log={log}
      groups={MERCHANT_GROUPS}
      hides="signin"
      actions={actions.map((a) => ({ value: a, label: merchantActionWords(t, a) }))}
      line={(r) => ({
        who: r.shop ? <ShopLink id={r.shop.id}><bdi>{r.shop.name || t("Unnamed store", "متجر بلا اسم")}</bdi></ShopLink> : undefined,
        what: <MerchantLineText row={r} t={t} lang={lang} />,
      })}
    />
  );
}
