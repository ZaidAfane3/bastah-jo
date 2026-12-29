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
   keep their rows). On as a sample, not decided. Serving a store at its domain needs the server's own setup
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
        "On: merchants can connect a domain they already own (like example.com, which opens at www.example.com too, or a sub-name like shop.example.com) from their Store link page, with DNS records that Bastah checks (an A record for the domain itself, a CNAME for www or the sub-name). Off: the card is hidden and nothing can be connected or checked. A domain only opens a store once the server's custom domain setup is done.",
        "عند التفعيل: يستطيع التاجر ربط نطاق يملكه (مثل example.com، ويفتح على www.example.com أيضًا، أو اسم فرعي مثل shop.example.com) من صفحة رابط المتجر، بسجلات DNS تتحقق منها بسطة (سجل A للنطاق نفسه، وسجل CNAME لـ www أو للاسم الفرعي). عند الإيقاف: تختفي البطاقة ولا يمكن ربط أي نطاق أو التحقق منه. لا يفتح النطاق المتجر إلا بعد إكمال إعداد النطاقات الخاصة على الخادم.",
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

/* Automatic reminders of abandoned carts (Marketing > Automatic reminders; owner, 16 Dec 2026: automatic only, no button
   that sends to all): whether any store's reminders go out. The limits every store's keep are in the code
   (platformSettings.ts CART_REMINDER_LIMITS). The sweep that sends them reads this each time (server/storeCarts.ts). */
export function CartReminders({ e }: { e: Entry<"cart_reminders"> }) {
  const t = useT();
  return (
    <OnOffSetting
      k="cart_reminders"
      e={e}
      id="cart-reminders"
      name={t("Automatic cart reminders", "التذكيرات التلقائية للسلات")}
      sub={t(
        "Each store turns its own automatic reminders on and picks when they go and what they say (Marketing > Automatic reminders). Off: no reminder goes out from any store, and the merchant's page says they are off.",
        "يشغّل كل متجر تذكيراته التلقائية بنفسه ويختار موعدها ومحتواها (التسويق > التذكيرات التلقائية). عند الإيقاف لا يُرسل أي تذكير من أي متجر، وتقول صفحة التاجر إنها متوقفة.",
      )}
      feminine
    />
  );
}

/* Whether campaigns count who opened them and who pressed their button: the stores' (server/campaigns.ts) and Bastah's own
   to merchants (server/merchantCampaigns.ts, opens only). Counts only, never who. Off: a campaign started from now goes
   without the tiny picture and the counted button, and opens that come in are not counted. */
export function CampaignTracking({ e }: { e: Entry<"campaign_tracking"> }) {
  const t = useT();
  return (
    <OnOffSetting
      k="campaign_tracking"
      e={e}
      id="email-counts"
      name={t("Count email opens and clicks", "عدّ فتح الرسائل والنقر عليها")}
      sub={t(
        "Store campaigns show how many readers opened them and pressed their button, and campaigns to merchants how many opened them (counts only, never who). Some mail apps open every email by themselves, so the share is a rough guide. Off: campaigns started from now carry no counting, and nobody sees these numbers for them.",
        "تُظهر حملات المتاجر كم قارئًا فتحها وضغط زرّها، وحملات التجار كم منهم فتحها (أعداد فقط، دون أسماء). بعض تطبيقات البريد تفتح كل رسالة وحدها، فالنسبة تقريبية. إن أوقفته: لا تحمل الحملات التي تبدأ بعدها أي عدّ، ولا يرى أحد هذه الأرقام لها.",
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
