"use client";

import { countNum } from "@/components/arCount";
import { latin } from "@/components/digits";
import { field, useT } from "@/components/diwan/ui";
import { okPhotoModel, PHOTO_KEEP_MAX, PHOTO_LIMIT_MAX, PHOTO_MODEL_MAX, PHOTO_TOTAL_MAX, type PhotoAiSetting } from "@/components/photoAi";
import { PLAN_IDS, PLAN_NAMES } from "@/components/plans";
import { type Entry, onOffWord, Section, Switch, useBox, useSaver } from "./parts";

/* «حسّن الصورة» / "Improve photo" (owner, 30 Dec 2026; server/photoAi.ts): the switch, the model, the photos a month and
   the days an unused photo is kept. `ready`: the server has the AI service's key (OPENROUTER_API_KEY); without it
   merchants don't have it, whatever this says. */

type Texts = { model: string; total: string; keepDays: string; basic: string; growth: string; pro: string };
const textsOf = (v: PhotoAiSetting): Texts => ({ model: v.model, total: String(v.total), keepDays: String(v.keepDays), basic: String(v.limits.basic), growth: String(v.limits.growth), pro: String(v.limits.pro) });
const wholeOf = (text: string, min: number, max: number): number => {
  const typed = latin(text).trim();
  const n = /^\d{1,7}$/.test(typed) ? Number(typed) : NaN;
  return n >= min && n <= max ? n : NaN;
};

export function PhotoAiCard({ e, ready }: { e: Entry<"photo_ai">; ready: boolean }) {
  const t = useT();
  const s = useSaver("photo_ai", e);
  const [box, setBox] = useBox(s, textsOf);
  const name = t("Improve photo", "حسّن الصورة");
  const n = {
    total: wholeOf(box.total, 0, PHOTO_TOTAL_MAX),
    keepDays: wholeOf(box.keepDays, 1, PHOTO_KEEP_MAX),
    basic: wholeOf(box.basic, 0, PHOTO_LIMIT_MAX),
    growth: wholeOf(box.growth, 0, PHOTO_LIMIT_MAX),
    pro: wholeOf(box.pro, 0, PHOTO_LIMIT_MAX),
  };
  const modelBad = !okPhotoModel(box.model.trim());
  const input = (k: keyof typeof n, label: string, min: number, max: number) => {
    const bad = Number.isNaN(n[k]);
    return (
      <div key={k}>
        <label htmlFor={`photo-${k}`} className="mb-1 block text-xs font-semibold text-muted">{label}</label>
        <input id={`photo-${k}`} dir="ltr" type="text" inputMode="numeric" maxLength={7} className={field} value={box[k]} aria-invalid={bad} aria-describedby={bad ? `photo-${k}-bad` : undefined} onChange={(x) => setBox({ ...box, [k]: x.target.value })} />
        {bad && <p id={`photo-${k}-bad`} className="mt-1 text-xs text-red-600">{t(`A whole number from ${min} to ${countNum(max)}.`, `عدد صحيح من ${min} إلى ${countNum(max)}.`)}</p>}
      </div>
    );
  };
  return (
    <Section
      id="improve-photo"
      title={name}
      sub={t(
        "Merchants press “Improve photo” on a product photo, pick a style and get a more professional version from an outside AI service (OpenRouter). Every photo made counts, “Try again” too; one that failed doesn't.",
        "يضغط التاجر «حسّن الصورة» على صورة منتج ويختار نمطًا، فتصله نسخة أكثر احترافية من خدمة ذكاء اصطناعي خارجية (OpenRouter). تُحسب كل صورة تُنشأ، ومنها «حاول مجددًا»، ولا تُحسب التي تفشل.",
      )}
      word={onOffWord(t, s.fill.value.on, true)}
      good={s.fill.value.on && ready}
      needs={ready ? undefined : t("The AI service's key isn't on the server yet (OPENROUTER_API_KEY), so merchants don't see it, even when it is on.", "مفتاح خدمة الذكاء الاصطناعي (OPENROUTER_API_KEY) غير موجود على الخادم بعد، فلا يراها التجار حتى وهي مفعّلة.")}
      s={s}
      /* what fails its rule is still sent (NaN goes as null), so the server refuses it and the card says so */
      onSave={() => void s.save({ on: s.value.on, model: box.model.trim(), total: n.total, keepDays: n.keepDays, limits: { basic: n.basic, growth: n.growth, pro: n.pro } })}
    >
      <div className="flex items-center gap-3">
        <p className="flex-1 text-sm font-semibold">{onOffWord(t, s.value.on, true)}</p>
        <Switch on={s.value.on} label={name} onFlip={() => s.setValue({ ...s.value, on: !s.value.on })} />
      </div>
      <fieldset>
        <legend className="mb-2 text-sm font-semibold">{t("Free photos a month, by plan", "الصور المجانية في الشهر لكل باقة")}</legend>
        <div className="grid gap-3 sm:grid-cols-3">{PLAN_IDS.map((p) => input(p, t(PLAN_NAMES[p].en, PLAN_NAMES[p].ar), 0, PHOTO_LIMIT_MAX))}</div>
      </fieldset>
      <div className="grid gap-3 sm:grid-cols-2">
        {input("total", t("Photos a month for all of Bastah", "الصور في الشهر لكل بسطة"), 0, PHOTO_TOTAL_MAX)}
        {input("keepDays", t("Days an unused photo is kept", "أيام حفظ الصورة غير المستخدمة"), 1, PHOTO_KEEP_MAX)}
      </div>
      <div>
        <label htmlFor="photo-model" className="mb-1 block text-xs font-semibold text-muted">{t("AI model, as OpenRouter names it", "نموذج الذكاء الاصطناعي كما يسميه OpenRouter")}</label>
        <input id="photo-model" dir="ltr" type="text" maxLength={PHOTO_MODEL_MAX} autoComplete="off" spellCheck={false} className={field} value={box.model} aria-invalid={modelBad} aria-describedby={modelBad ? "photo-model-bad" : undefined} onChange={(x) => setBox({ ...box, model: x.target.value })} />
        {modelBad && <p id="photo-model-bad" className="mt-1 text-xs text-red-600">{t("Write it as maker/model, like meta/muse-image-2.", "اكتبه هكذا: الشركة/النموذج، مثل meta/muse-image-2.")}</p>}
      </div>
    </Section>
  );
}
