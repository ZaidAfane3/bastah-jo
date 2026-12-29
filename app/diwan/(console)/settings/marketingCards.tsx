"use client";

import { LIMITS, wholeIn } from "@/components/diwan/platformSettings";
import { latin } from "@/components/digits";
import { field, useT } from "@/components/diwan/ui";
import { type Entry, Section, useBox, useSaver } from "./parts";

/* The card about a store's campaigns (the ones that are one switch each: switchCards.tsx) */

/* How often a store may send campaigns (server/campaigns.ts): one campaign in this many days. 3 is the owner's number
   (22 Dec 2026). */
export function CampaignLimitsCard({ e }: { e: Entry<"campaign_limits"> }) {
  const t = useT();
  const s = useSaver("campaign_limits", e);
  /* the box keeps what is typed; the saved value changes only on Save */
  const [typed, setTyped] = useBox(s, (x) => String(x.gapDays));
  const days = wholeIn(typed, 1, LIMITS.campaignGapDaysMax);
  return (
    <Section
      id="campaign-limits"
      title={t("Store campaigns: how often", "حملات المتاجر: كم مرة")}
      sub={t(
        "Stops stores spamming their customers: a store can start one campaign, then the next only after the days set here. The merchant sees when.",
        "يمنع المتاجر من إغراق عملائها بالرسائل: يبدأ المتجر حملة واحدة، ثم التالية بعد عدد الأيام المحدد هنا فقط. ويرى التاجر موعدها.",
      )}
      s={s}
      /* a number that fails the rules is still sent (NaN goes as null), so the server refuses it and the card says so */
      onSave={() => void s.save({ gapDays: days ?? NaN })}
    >
      <div>
        <label htmlFor="campaign-limit-days" className="mb-1 block text-xs font-semibold text-muted">{t("Days between two campaigns of the same store", "عدد الأيام بين حملتين للمتجر نفسه")}</label>
        <input
          id="campaign-limit-days"
          dir="ltr"
          type="text"
          inputMode="numeric"
          maxLength={3}
          className={`${field} w-32`}
          value={typed}
          aria-invalid={days === null}
          aria-describedby={days === null ? "campaign-limit-days-bad" : undefined}
          onChange={(x) => setTyped(latin(x.target.value))}
        />
        {days === null && <p id="campaign-limit-days-bad" className="mt-1 text-xs text-red-600">{t(`A whole number from 1 to ${LIMITS.campaignGapDaysMax}.`, `عدد صحيح من 1 إلى ${LIMITS.campaignGapDaysMax}.`)}</p>}
      </div>
      <p className="text-xs text-muted">{t("3 days is the owner's number.", "3 أيام رقم المالك.")}</p>
    </Section>
  );
}
