"use client";

import { useT } from "@/components/diwan/ui";
import { type Entry, OnOffSetting } from "./parts";

/* The cards that are one switch each, for every store. With the three ways to pay (Payments.tsx) they are all the
   switches of this page (owner, 29 Dec 2026: DIWAN_SWITCHES in components/diwan/platformSettings.ts). */

/* Whether merchants may get their 2-step sign-in code by WhatsApp to a phone they verified, besides email (owner,
   15 Dec 2026). Off, greyed and "Coming soon" (`soon`) until WhatsApp is set up on the server; without it, the phone is not offered whatever this says
   (server/whatsapp.ts). Off: accounts that chose the phone get their codes by email (server/twoStep.ts). */
export function TwoStepPhone({ e, soon }: { e: Entry<"two_step_phone">; soon: boolean }) {
  const t = useT();
  return (
    <OnOffSetting
      k="two_step_phone"
      e={e}
      id="two-step-whatsapp"
      soon={soon}
      name={t("2-step codes by WhatsApp", "رمز التحقق بخطوتين عبر واتساب")}
      sub={t("On: merchants can choose to get their 2-step sign-in code on WhatsApp, on a mobile they verify, instead of by email. It needs WhatsApp set up on the server (Meta's WhatsApp Business account and an approved code template): without it, WhatsApp is not offered even when this is on. Off: codes come by email only, also for merchants who chose WhatsApp.", "عند التفعيل: يستطيع التاجر أن يختار استلام رمز التحقق بخطوتين عبر واتساب على جوال يؤكّده، بدل البريد الإلكتروني. يحتاج ذلك إلى إعداد واتساب على الخادم (حساب واتساب للأعمال من Meta وقالب رمز معتمد): بدونه لا يظهر خيار واتساب حتى لو كان هذا مفعّلًا. عند الإيقاف: يصل الرمز بالبريد الإلكتروني فقط، حتى لمن اختار واتساب.")}
    />
  );
}

/* The Store link page's «اربط نطاقك الخاص» / "Connect your own domain" (owner, 16 Dec 2026; components/CustomDomainCard.tsx):
   on or off for every store (off: the card is gone and app/api/shop/domain refuses every call; domains already connected
   keep their rows). On (owner, 30 Dec 2026). Serving a store at its domain needs the server's own setup
   (docs/ON-LAUNCH.md "Custom domains"). */
export function CustomDomains({ e }: { e: Entry<"custom_domains"> }) {
  const t = useT();
  return (
    <OnOffSetting
      k="custom_domains"
      e={e}
      id="own-domain"
      name={t("Connect your own domain", "ربط نطاق خاص")}
      sub={t(
        "On: merchants can connect a domain they already own from their Store link page, with a DNS record (CNAME) that Bastah checks. example.com opens the store at www.example.com; a sub-name like shop.example.com opens it too. Off: the card is hidden and nothing new can be connected; domains that already work keep opening their stores. A domain only opens a store once the server's custom domain setup is done.",
        "عند التفعيل: يستطيع التاجر ربط نطاق يملكه من صفحة رابط المتجر، بسجل DNS من نوع CNAME تتحقق منه بسطة. النطاق example.com يفتح المتجر على www.example.com، ويمكن ربط اسم فرعي مثل shop.example.com. عند الإيقاف: تختفي البطاقة ولا يمكن ربط نطاق جديد، وتبقى النطاقات العاملة تفتح متاجرها. لا يفتح النطاق المتجر إلا بعد إكمال إعداد النطاقات الخاصة على الخادم.",
      )}
    />
  );
}

/* The Products page's «استيراد من إنستغرام» / "Import from Instagram" (owner, 15 Dec 2026; components/InstagramImport.tsx):
   on or off for every store (off: the button is gone and app/api/instagram refuses every call). */
export function InstagramImport({ e }: { e: Entry<"instagram_import"> }) {
  const t = useT();
  return (
    <OnOffSetting
      k="instagram_import"
      e={e}
      id="instagram"
      name={t("Import from Instagram", "الاستيراد من إنستغرام")}
      sub={t(
        "Merchants connect their Instagram business or creator account with an access token, pick from their posts and add them as hidden products in one go: the caption's first line becomes the name, the rest the description, the post's pictures the product's pictures.",
        "يربط التاجر حساب إنستغرام التجاري أو حساب صانع المحتوى برمز وصول، ويختار من منشوراته ويضيفها منتجات مخفية دفعة واحدة: السطر الأول من الوصف يصبح اسم المنتج، والباقي وصفه، وصور المنشور صور المنتج.",
      )}
    />
  );
}

/* Google Analytics in merchants' stores (owner, 29 Dec 2026; components/googleAnalytics.ts): off, it stops in every store at
   the next page opened, and what merchants saved stays for when it is back on. */
export function GoogleAnalyticsSetting({ e }: { e: Entry<"google_analytics"> }) {
  const t = useT();
  return (
    <OnOffSetting
      k="google_analytics"
      e={e}
      id="google-analytics"
      name={t("Google Analytics in stores", "Google Analytics في المتاجر")}
      sub={t(
        "On: a merchant whose plan has it can connect their Google Analytics. Visitors in Europe and the UK are asked first. Off: it stops in every store, and merchants can't turn it on. Their saved IDs are kept for when it is back on.",
        "عند التفعيل: يستطيع التاجر الذي تشمله باقته ربط حسابه في Google Analytics، ويُسأل الزوار في أوروبا والمملكة المتحدة أولًا. عند الإيقاف: يتوقف في كل المتاجر، ولا يستطيع التجار تفعيله. وتبقى المعرّفات التي حفظوها لحين إعادة التفعيل.",
      )}
    />
  );
}

/* Meta Pixel in stores (components/metaPixel.ts), for every store at once: off, no store asks about it or sends Meta anything */
export function MetaPixelSetting({ e }: { e: Entry<"meta_pixel"> }) {
  const t = useT();
  return (
    <OnOffSetting
      k="meta_pixel"
      e={e}
      id="meta-pixel"
      name={t("Meta Pixel", "بكسل ميتا")}
      sub={t("Merchants on the plans that have it measure their Facebook and Instagram ads. Off: it stops in every store, and merchants keep their saved ID.", "يقيس التجار في الباقات التي تشمله إعلاناتهم على فيسبوك وإنستغرام. عند إيقافه يتوقف في كل المتاجر، ويبقى الرقم المحفوظ لدى التاجر.")}
    />
  );
}

/* «Diwan في Claude» (server/staffConnect), off until the team turns it on: while off nobody can connect, and every question
   is refused, with what was connected before too */
export function StaffClaudeSetting({ e }: { e: Entry<"staff_claude"> }) {
  const t = useT();
  return (
    <OnOffSetting
      k="staff_claude"
      e={e}
      id="diwan-claude"
      name={t("Diwan in Claude", "Diwan في Claude")}
      sub={t(
        "On: each member of the team can connect their own Claude to Diwan and ask about stores, payments and tickets. It only reads, and every question is in the staff log. Off: nobody can connect, and what was connected gets no answers.",
        "عند التفعيل: يستطيع كل عضو في الفريق ربط Claude الخاص به بـ Diwan والسؤال عن المتاجر والمدفوعات والتذاكر. يقرأ فقط، وكل سؤال في سجل الفريق. عند الإيقاف: لا يستطيع أحد الربط، وما رُبط من قبل لا يصله جواب.",
      )}
    />
  );
}

/* Waitlist mode (owner, 1 Jan 2027): on until the launch. On: nobody can open an account; the sign-up page's "Create
   account" tab is a waitlist form and Diwan > Waitlist lists who joined. Off: sign-up opens again. */
export function WaitlistSetting({ e }: { e: Entry<"waitlist"> }) {
  const t = useT();
  return (
    <OnOffSetting
      k="waitlist"
      e={e}
      id="waitlist"
      name={t("Waitlist mode", "وضع قائمة الانتظار")}
      sub={t(
        "On: nobody can open a new account. The sign-up page asks for a name, an email and what they sell, and puts them on Diwan's Waitlist so you can tell them when Bastah opens. Visitors can still browse every page of the website and try the demo, and merchants who have an account sign in as usual. Off: anyone can open an account again; the waitlist is kept. When you turn it off, update the website texts listed in docs/ON-LAUNCH.md too.",
        "عند التفعيل: لا يستطيع أحد فتح حساب جديد. تطلب صفحة التسجيل الاسم والبريد الإلكتروني وما يبيعه الشخص، وتضيفه إلى قائمة الانتظار في Diwan لتخبره عند افتتاح بسطة. يبقى الزوار قادرين على تصفّح كل صفحات الموقع وتجربة المنصة، ويدخل أصحاب الحسابات كالمعتاد. عند الإيقاف: يستطيع أي شخص فتح حساب من جديد، وتبقى قائمة الانتظار محفوظة. عند إيقافه، حدّث نصوص الموقع المذكورة في docs/ON-LAUNCH.md أيضًا.",
      )}
    />
  );
}
