import type { DkIconName } from "../dash/Icon";
import type { Perm } from "./perms";

/* Diwan's sidebar. Each page lives at app/diwan/(console)/<path>/page.tsx; a link shows only to staff whose role has
   its permission (the API routes check it again). Overview stands alone at the top; the daily pages sit under three
   sections, each with its own icon, closed until its button is pressed (Shell.tsx). The rest are rows at the sidebar's foot, as in the merchant's menu (owner, 29 Dec 2026): the
   platform's settings, the staff, and one row for the logs, whose page has a tab for each log. Each page has a two-tone
   icon of its own (`icon`), the same one its page header's pill shows. */
export type NavGroup = "stores" | "support" | "merchants";
/** The pages that show a red number of what is new to this staff member since they last opened the page (server/badges.ts
    says what counts on each). Only where things come in from outside or from the rest of the team: no page of totals,
    settings or logs, where "new" means nothing. */
export const BADGE_TABS = ["shops", "payments", "ship", "tickets", "complaints", "documents", "feedback"] as const;
export type BadgeTab = (typeof BADGE_TABS)[number];
export const isBadgeTab = (v: unknown): v is BadgeTab => typeof v === "string" && (BADGE_TABS as readonly string[]).includes(v);
export type NavItem = { href: string; en: string; ar: string; perm: Perm; group: NavGroup | "foot" | "logs" | null; badge?: BadgeTab; icon: DkIconName };

export const DIWAN_NAV: NavItem[] = [
  { href: "/diwan", en: "Overview", ar: "نظرة عامة", perm: "shops.read", group: null, icon: "grid" },
  { href: "/diwan/shops", en: "Stores", ar: "المتاجر", perm: "shops.read", group: "stores", badge: "shops", icon: "home" },
  /* the stores by plan: on the free start, choosing one, paused, on each plan, past the paid date (no red number: owner) */
  /* who asked to be told when Bastah opens, while Waitlist mode is on (owner, 1 Jan 2027; server/waitlist.ts) */
  { href: "/diwan/waitlist", en: "Waitlist", ar: "قائمة الانتظار", perm: "shops.read", group: "stores", icon: "clock" },
  { href: "/diwan/plans", en: "Plans", ar: "الباقات", perm: "billing", group: "stores", icon: "tag" },
  { href: "/diwan/payments", en: "Payments", ar: "المدفوعات", perm: "billing", group: "stores", badge: "payments", icon: "card" },
  { href: "/diwan/ship", en: "Bastah Ship", ar: "شحن بسطة", perm: "settings", group: "stores", badge: "ship", icon: "truck" },
  { href: "/diwan/themes", en: "Themes", ar: "الثيمات", perm: "marketplace", group: "stores", icon: "palette" },
  /* the photos «حسّن الصورة» made (owner, 30 Dec 2026; server/photoAi.ts) */
  { href: "/diwan/photos", en: "Photos", ar: "الصور", perm: "shops.read", group: "stores", icon: "image" },
  { href: "/diwan/funnel", en: "Onboarding funnel", ar: "مراحل البدء", perm: "shops.read", group: "stores", icon: "funnel" },
  { href: "/diwan/tickets", en: "Tickets", ar: "التذاكر", perm: "tickets", group: "support", badge: "tickets", icon: "chat" },
  { href: "/diwan/complaints", en: "Store reports", ar: "بلاغات المتاجر", perm: "complaints", group: "support", badge: "complaints", icon: "flag" },
  { href: "/diwan/documents", en: "Documents", ar: "المستندات", perm: "documents", group: "support", badge: "documents", icon: "doc" },
  /* no red count in the menu here (the mock-up): bug reports and ideas are read when there is time, not
     waited on like a ticket. The server still counts them (BADGE_TABS) for anything else that asks. */
  { href: "/diwan/feedback", en: "Bugs and ideas", ar: "الأخطاء والأفكار", perm: "tickets", group: "support", icon: "bug" },
  /* what merchants write to support about and can't see themselves (owner, 30 Dec 2026): an email that never went, a sign-in
     that must wait after wrong passwords */
  { href: "/diwan/emails", en: "Emails", ar: "رسائل البريد", perm: "shops.read", group: "support", icon: "alert" },
  { href: "/diwan/signins", en: "Blocked sign-ins", ar: "الدخول الموقوف", perm: "shops.status", group: "support", icon: "policies" },
  /* marketing: what Bastah's team sends to merchants' dashboards */
  { href: "/diwan/announcements", en: "Announcements", ar: "الإعلانات", perm: "announce", group: "merchants", icon: "mega" },
  { href: "/diwan/popups", en: "Pop-ups", ar: "النوافذ المنبثقة", perm: "announce", group: "merchants", icon: "panelLeft" },
  { href: "/diwan/pages", en: "Articles for merchants", ar: "مقالات للتجار", perm: "announce", group: "merchants", icon: "pages" },
  /* Bastah's own email campaigns to merchants (server/merchantCampaigns.ts): counts only, never their addresses */
  { href: "/diwan/merchant-campaigns", en: "Campaigns to merchants", ar: "حملات للتجار", perm: "announce", group: "merchants", icon: "mail" },
  /* the marketing campaigns stores send to their customers: what went out, and a stop for one still sending */
  { href: "/diwan/campaigns", en: "Store campaigns", ar: "حملات المتاجر", perm: "shops.read", group: "merchants", icon: "send" },
  { href: "/diwan/settings", en: "Platform settings", ar: "إعدادات المنصة", perm: "settings", group: "foot", icon: "cog" },
  { href: "/diwan/staff", en: "Staff", ar: "الفريق", perm: "staff", group: "foot", icon: "users" },
  /* Claude for Bastah's own team (owner, 1 Jan 2027; components/diwan/staffClaude.ts) */
  { href: "/diwan/claude", en: "Diwan in Claude", ar: "Diwan في Claude", perm: "shops.read", group: "foot", icon: "link" },
  /* the two logs: what Diwan's team did, and what merchants did with their accounts and stores (LogPage.tsx's tabs) */
  { href: "/diwan/activity", en: "Staff log", ar: "سجل الفريق", perm: "audit.read", group: "logs", icon: "log" },
  { href: "/diwan/merchant-log", en: "Merchant log", ar: "سجل التجار", perm: "shops.read", group: "logs", icon: "log" },
];

export const NAV_GROUPS: Record<NavGroup, { en: string; ar: string; icon: DkIconName }> = {
  stores: { en: "Stores", ar: "المتاجر", icon: "store" },
  support: { en: "Support", ar: "الدعم", icon: "headset" },
  merchants: { en: "Marketing", ar: "التسويق", icon: "trend" },
};

/** Pages for Bastah's staff, not for a merchant: Diwan itself, the starter template designer (/design?template=1) and a
    Diwan theme's designer (/design?catalog=<id>). The
    merchant's boot work (the tour, his account's storage and sync, the founders' gift) stays off them. */
export function isStaffPage(path: string, search: string): boolean {
  const q = new URLSearchParams(search);
  return path === "/diwan" || path.startsWith("/diwan/") || (path === "/design" && (q.get("template") === "1" || !!q.get("catalog")));
}

/** What each page is for, in a line or two: the "?" beside its title (ui.tsx PageHead; owner, 29 Dec 2026) */
export const NAV_HELP: Record<string, { en: string; ar: string }> = {
  "/diwan": {
    en: "What is waiting for the team today: documents to review, open tickets and store reports. Below them are new stores, how far they get, the latest tickets and the sales of all stores.",
    ar: "ما ينتظر الفريق اليوم: المستندات التي تحتاج مراجعة، والتذاكر المفتوحة، وبلاغات المتاجر. وتحتها المتاجر الجديدة، ومراحل البدء، وأحدث التذاكر، ومبيعات كل المتاجر.",
  },
  "/diwan/shops": {
    en: "Every store on Bastah. Find a store and open it to see its details and history, contact the merchant, change its plan, give it free days (or take them back) or suspend it.",
    ar: "كل المتاجر على بسطة. ابحث عن متجر وافتحه لترى تفاصيله وسجله، وتتواصل مع التاجر، وتغيّر باقته أو تعطيه أيامًا مجانية أو تسترجعها أو توقفه.",
  },
  "/diwan/plans": {
    en: "Where each store stands with its plan: on the free start, choosing a plan, paid, near its end or closed. Open a store to give or change its plan. The prices are in Platform settings.",
    ar: "أين يقف كل متجر من باقته: في البداية المجانية، أو يختار باقة، أو دفع، أو اقترب موعد انتهائها، أو أُغلق. افتح المتجر لتعطيه باقة أو تغيّرها. الأسعار في إعدادات المنصة.",
  },
  "/diwan/photos": {
    en: "The product photos merchants improved with AI: the original beside the result, what each one cost, how much each store uses it, and every photo credit bought, used or returned. Under Stores you can add credits to a store or remove some, with a reason and your password. The limits, the packs and the on/off switch are in Platform settings.",
    ar: "صور المنتجات التي حسّنها التجار بالذكاء الاصطناعي: الأصلية بجانب النتيجة، وتكلفة كل صورة، وكم يستخدمها كل متجر، وكل رصيد صور اشتُري أو استُخدم أو أُعيد. من «المتاجر» تستطيع إضافة رصيد إلى متجر أو الخصم منه، مع السبب وكلمة مرورك. الحدود وأعداد الصور المعروضة للبيع وزر التشغيل والإيقاف في إعدادات المنصة.",
  },
  "/diwan/payments": {
    en: "What stores paid Bastah for plans, themes and photo credits. When a merchant sends a CliQ transfer it shows here with its receipt: check the bank first, then confirm or reject it. Each payment has a number, the same one the merchant sees: type it in the search to find it.",
    ar: "ما دفعته المتاجر لبسطة ثمن الباقات والثيمات ورصيد الصور. عندما يرسل التاجر تحويل كليك يظهر هنا مع إيصاله: تحقق من البنك أولًا، ثم أكّده أو ارفضه. لكل دفعة رقم، وهو نفسه الذي يراه التاجر: اكتبه في البحث لتجدها.",
  },
  "/diwan/ship": {
    en: "The orders Bastah Ship delivers. Mark each one as delivered or not delivered. Its price, cities and delivery speeds are under Settings.",
    ar: "الطلبات التي يوصلها شحن بسطة. حدّد لكل طلب إن وُصّل أو لم يُسلَّم. السعر والمدن وسرعات التوصيل في تبويب الإعدادات.",
  },
  "/diwan/themes": {
    en: "The theme store. Show or hide a theme, change its price, words and order, or make a new one.",
    ar: "متجر الثيمات. أظهر الثيم أو أخفِه، وغيّر سعره ونصوصه وترتيبه، أو أنشئ ثيمًا جديدًا.",
  },
  "/diwan/funnel": {
    en: "How far new stores get, from signing up to their first order, and how merchants heard about Bastah.",
    ar: "إلى أين تصل المتاجر الجديدة، من إنشاء الحساب إلى أول طلب، وكيف سمع التجار عن بسطة.",
  },
  "/diwan/tickets": {
    en: "Questions merchants send to support. Pick a ticket, reply to it and change its status.",
    ar: "أسئلة يرسلها التجار إلى الدعم. اختر تذكرة، ورُدّ عليها، وغيّر حالتها.",
  },
  "/diwan/complaints": {
    en: "What customers reported about stores, and reports staff add. Check each one, then close it. To suspend a store, open its page.",
    ar: "ما أبلغ عنه العملاء عن المتاجر، وما يضيفه الفريق من بلاغات. تحقق من كل بلاغ ثم أغلقه. لإيقاف متجر، افتح صفحته.",
  },
  "/diwan/documents": {
    en: "Papers merchants send for checking, like a proof of delivery. Open the file, then approve or reject it. The merchant is told.",
    ar: "أوراق يرسلها التجار للمراجعة، مثل إثبات التوصيل. افتح الملف ثم اقبله أو ارفضه، ويصل القرار إلى التاجر.",
  },
  "/diwan/feedback": {
    en: "Problems and ideas merchants send from the store designer. Open one to reply, and change its status as the work moves.",
    ar: "مشاكل وأفكار يرسلها التجار من مصمّم المتجر. افتح أي واحدة للرد عليها، وغيّر حالتها مع تقدّم العمل.",
  },
  "/diwan/emails": {
    en: "The stores with emails that are waiting to go or never went in the last 30 days. Open a store to see which ones and why. It never shows who an email was for. An email that went out and was returned later by the customer's mailbox doesn't show here, and neither do sign-in codes.",
    ar: "المتاجر التي لديها رسائل بريد تنتظر الإرسال أو لم تُرسل في آخر 30 يومًا. افتح متجرًا لترى أي رسائل ولماذا. لا يظهر هنا لمن كانت الرسالة. الرسالة التي أُرسلت ثم أعادها بريد العميل لا تظهر هنا، ولا رموز الدخول.",
  },
  "/diwan/waitlist": {
    en: "People who asked to be told when Bastah opens, from the sign-up page while Waitlist mode is on (Platform settings). Search them, export the list, mark who you told, or remove someone who asks.",
    ar: "من طلب أن نخبره عند افتتاح بسطة، من صفحة التسجيل أثناء تفعيل وضع قائمة الانتظار (إعدادات المنصة). ابحث فيهم، وصدّر القائمة، وعلّم من أخبرته، أو احذف من يطلب ذلك.",
  },
  "/diwan/signins": {
    en: "Who can't sign in for now because of too many wrong passwords. Each wait ends by itself within minutes. If you are sure it is the owner asking, let them try again now: they still need the right password. Wrong 2-step codes are not listed here.",
    ar: "من لا يستطيع الدخول الآن بسبب كلمات مرور خاطئة كثيرة. ينتهي كل انتظار وحده خلال دقائق. إن تأكدت أن صاحب الحساب هو من يطلب، فاسمح له بالمحاولة الآن، ويبقى عليه إدخال كلمة المرور الصحيحة. رموز التحقق بخطوتين الخاطئة لا تظهر هنا.",
  },
  "/diwan/announcements": {
    en: "Short news in the merchants' bell, and on their home page if you choose. Pick who sees it, and when it starts and ends.",
    ar: "أخبار قصيرة تظهر في جرس التجار، وفي صفحتهم الرئيسية إن أردت. اختر من يراها، ومتى تبدأ وتنتهي.",
  },
  "/diwan/popups": {
    en: "A window in the middle of the merchant's dashboard. Each store it is for sees it once, between its start and its end.",
    ar: "نافذة تظهر وسط لوحة تحكم التاجر. يراها كل متجر معنيّ مرة واحدة، بين بدايتها ونهايتها.",
  },
  "/diwan/pages": {
    en: "Guides and news you write for merchants. They read them under “From Bastah” and on their Help page. Customers never see them.",
    ar: "أدلة وأخبار تكتبها للتجار. يقرؤونها في «من بسطة» وفي صفحة المساعدة. لا يراها عملاؤهم أبدًا.",
  },
  "/diwan/merchant-campaigns": {
    en: "Emails Bastah sends to merchants. Write one, choose who gets it, send a test to yourself, then send it.",
    ar: "رسائل بريد ترسلها بسطة إلى التجار. اكتب الرسالة، واختر من تصله، وأرسل تجربة لنفسك، ثم أرسلها.",
  },
  "/diwan/campaigns": {
    en: "The campaigns stores send to their own customers. See how many went out, and stop one that is still sending. Numbers only, never who got it.",
    ar: "الحملات التي ترسلها المتاجر إلى عملائها. اعرف كم رسالة أُرسلت، وأوقف حملة ما زالت تُرسل. أعداد فقط، دون معرفة من وصلته.",
  },
  "/diwan/settings": {
    en: "What applies to every store: the ways to pay, the plans and their prices, support contacts, the starter template, and features you can switch on or off.",
    ar: "ما يسري على كل المتاجر: طرق الدفع، والباقات وأسعارها، ووسائل التواصل مع الدعم، والقالب الأساسي، والمزايا التي يمكنك تفعيلها أو إيقافها.",
  },
  "/diwan/staff": {
    en: "Who can sign in to Diwan. Add someone, reset a password or take their access away. Every member can do everything here.",
    ar: "من يستطيع الدخول إلى Diwan. أضف عضوًا، أو أعد تعيين كلمة مرور، أو أزل صلاحية الدخول. كل عضو يستطيع فعل كل شيء هنا.",
  },
  "/diwan/claude": {
    en: "Connect your own Claude to Diwan and ask about stores, payments and tickets in your own words. It only reads, and never sees a merchant's account details or a store's customer list. Store names and ticket subjects are shown as merchants wrote them. Here you see what is connected and can disconnect it.",
    ar: "اربط Claude الخاص بك بـ Diwan واسأل عن المتاجر والمدفوعات والتذاكر بكلماتك. يقرأ فقط، ولا يرى بيانات حساب التاجر أو قائمة عملاء المتجر. وتظهر أسماء المتاجر ومواضيع التذاكر كما كتبها التجار. ترى هنا ما هو مرتبط وتستطيع فصله.",
  },
  "/diwan/activity": {
    en: "What Diwan's staff did: signing in and every change they made, newest first. No one can edit or delete it.",
    ar: "ما فعله فريق Diwan: تسجيل الدخول وكل تغيير أجروه، الأحدث أولًا. لا يستطيع أحد تعديله أو حذفه.",
  },
  "/diwan/merchant-log": {
    en: "What merchants did with their accounts and stores, like signing up, changing a password or going live. Never their products, orders or customers.",
    ar: "ما فعله التجار بحساباتهم ومتاجرهم، مثل إنشاء الحساب أو تغيير كلمة المرور أو نشر المتجر. لا يشمل منتجاتهم أو طلباتهم أو عملاءهم.",
  },
};

/** The menu item a Diwan address belongs to (a store's own page belongs to Stores), for the top bar's trail and the
    page header's pill */
export function navItemFor(path: string): NavItem | undefined {
  if (path === "/diwan" || path === "/diwan/") return DIWAN_NAV[0];
  return DIWAN_NAV.filter((i) => i.href !== "/diwan").find((i) => path === i.href || path.startsWith(i.href + "/"));
}
