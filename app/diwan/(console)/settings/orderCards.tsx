"use client";

import { LIMITS, wholeIn } from "@/components/diwan/platformSettings";
import { latin } from "@/components/digits";
import { field, useT } from "@/components/diwan/ui";
import { type Entry, Section, useBox, useSaver } from "./parts";

/* The card about a store's orders */

/* The "did it arrive?" reminder (server/arrivedReminders.ts): how many days an order is out for delivery before the
   merchant's bell asks him. 3 is the owner's number (29 Dec 2026). */
export function ArrivedReminderCard({ e }: { e: Entry<"arrived_reminder"> }) {
  const t = useT();
  const s = useSaver("arrived_reminder", e);
  /* the box keeps what is typed; the saved value changes only on Save */
  const [typed, setTyped] = useBox(s, (x) => String(x.days));
  const days = wholeIn(typed, 1, LIMITS.arrivedDaysMax);
  return (
    <Section
      id="arrived"
      title={t("“Did it arrive?” reminder", "تذكير «هل وصل الطلب؟»")}
      sub={t(
        "The merchant marks each order delivered himself. When one stays out for delivery this long, his bell asks him once if it arrived.",
        "يغيّر التاجر حالة كل طلب إلى «تم التوصيل» بنفسه. وإذا بقي الطلب «خرج للتوصيل» هذه المدة، يسأله الجرس مرة واحدة إن كان قد وصل.",
      )}
      s={s}
      /* a number that fails the rules is still sent (NaN goes as null), so the server refuses it and the card says so */
      onSave={() => void s.save({ days: days ?? NaN })}
    >
      <div>
        <label htmlFor="arrived-days" className="mb-1 block text-xs font-semibold text-muted">{t("Days out for delivery before asking", "عدد أيام الخروج للتوصيل قبل السؤال")}</label>
        <input
          id="arrived-days"
          dir="ltr"
          type="text"
          inputMode="numeric"
          maxLength={2}
          className={`${field} w-32`}
          value={typed}
          aria-invalid={days === null}
          aria-describedby={days === null ? "arrived-days-bad" : undefined}
          onChange={(x) => setTyped(latin(x.target.value))}
        />
        {days === null && <p id="arrived-days-bad" className="mt-1 text-xs text-red-600">{t(`A whole number from 1 to ${LIMITS.arrivedDaysMax}.`, `عدد صحيح من 1 إلى ${LIMITS.arrivedDaysMax}.`)}</p>}
      </div>
    </Section>
  );
}
