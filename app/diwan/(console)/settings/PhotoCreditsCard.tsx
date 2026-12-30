"use client";

import { field, useFmt, useT } from "@/components/diwan/ui";
import { cleanPhotoCredits, packPrice, PACK_MAX, PACKS, type PhotoCreditsSetting } from "@/components/photoCredits";
import { typedCount, typedMoney } from "@/components/records";
import { type Entry, Section, useBox, useSaver } from "./parts";

/* «رصيد الصور» / "Photo credits" (owner, 30 Dec 2026; components/photoCredits.ts): what a photo costs, the smallest pack and
   the three packs. The server works out a pack's price from these. A request already sent keeps its own pack and price. */

type Texts = { each: string; min: string; packs: string[] };
const textsOf = (v: PhotoCreditsSetting): Texts => ({ each: String(v.each), min: String(v.min), packs: v.packs.map(String) });
const numOf = (text: string): number => (/^\d+(\.\d+)?$/.test(text) ? Number(text) : NaN);

export function PhotoCreditsCard({ e }: { e: Entry<"photo_credits"> }) {
  const t = useT();
  const f = useFmt();
  const s = useSaver("photo_credits", e);
  const [box, setBox] = useBox(s, textsOf);
  const typed = { each: numOf(box.each), min: numOf(box.min), packs: box.packs.map(numOf) };
  const ok = cleanPhotoCredits(typed);
  const input = (id: string, label: string, value: string, set: (v: string) => void, note?: string, money = false) => (
    <div>
      <label htmlFor={`credits-${id}`} className="mb-1 block text-xs font-semibold text-muted">{label}</label>
      <input id={`credits-${id}`} dir="ltr" type="text" inputMode={money ? "decimal" : "numeric"} className={field} value={value} aria-describedby={ok ? undefined : "credits-bad"} onChange={(x) => set(money ? typedMoney(x.target.value) : typedCount(x.target.value).slice(0, 9))} />
      {note && <p className="mt-1 text-xs tabular-nums text-muted">{note}</p>}
    </div>
  );
  return (
    <Section
      id="photo-credits"
      title={t("Photo credits", "رصيد الصور")}
      sub={t(
        "Merchants buy these by CliQ, to the plans' CliQ name, and use them once their free photos of the month are used. You confirm each payment in Payments. The switch of “Improve photo” stops both; the credits stay.",
        "يشتريه التجار عبر كليك، إلى اسم كليك الخاص بالباقات، ويُستخدم بعد أن تنتهي صورهم المجانية لهذا الشهر. تؤكد كل دفعة من صفحة المدفوعات. مفتاح «حسّن الصورة» يوقف الاثنين، ويبقى الرصيد.",
      )}
      s={s}
      /* what fails its rule is still sent, so the server refuses it and the card says so */
      onSave={() => void s.save(typed)}
    >
      <div className="grid gap-3 sm:grid-cols-2">
        {input("each", t("Price of one photo, JOD", "سعر الصورة الواحدة بالدينار"), box.each, (each) => setBox({ ...box, each }), undefined, true)}
        {input("min", t("Fewest photos in a pack", "أقل عدد من الصور"), box.min, (min) => setBox({ ...box, min }))}
      </div>
      <fieldset>
        <legend className="mb-2 text-sm font-semibold">{t("The three packs, in photos", "الأعداد الثلاثة المعروضة")}</legend>
        <div className="grid gap-3 sm:grid-cols-3">
          {Array.from({ length: PACKS }, (_, i) => (
            <div key={i}>
              {input(`pack-${i}`, t(`Pack ${i + 1}`, `العدد ${i + 1}`), box.packs[i] ?? "", (v) => setBox({ ...box, packs: box.packs.map((p, at) => (at === i ? v : p)) }), ok ? t(`Price: ${f.jod(packPrice(ok, ok.packs[i]))}`, `السعر: ${f.jod(packPrice(ok, ok.packs[i]))}`) : undefined)}
            </div>
          ))}
        </div>
      </fieldset>
      {!ok && (
        <p id="credits-bad" className="text-xs text-red-600">
          {t(
            `The price needs to be over 0 with up to 3 decimals. The packs are three different whole numbers, smallest first, none under the fewest, up to ${f.num(PACK_MAX)}.`,
            `السعر أكبر من 0 وبثلاث منازل عشرية على الأكثر. والأعداد الثلاثة صحيحة ومختلفة، من الأصغر إلى الأكبر، ولا يقل أي منها عن أقل عدد، وحتى ${f.num(PACK_MAX)}.`,
          )}
        </p>
      )}
    </Section>
  );
}
