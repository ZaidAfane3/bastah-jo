import type { DkIconName } from "../dash/Icon";
import type { Perm } from "./perms";

/* Diwan's sidebar. Each page lives at app/diwan/(console)/<path>/page.tsx; a link shows only to staff whose role has
   its permission (the API routes check it again). Overview stands alone at the top; the daily pages sit under three
   section names, each a button that opens and closes its section (Shell.tsx). The rest are icons at the sidebar's foot (owner, 29 Dec 2026): the
   platform's settings, the staff, and one icon for the logs, whose page has a tab for each log. Each page has a two-tone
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
  { href: "/diwan/shops", en: "Stores", ar: "المتاجر", perm: "shops.read", group: "stores", badge: "shops", icon: "store" },
  /* the stores by plan: on the free start, choosing one, paused, on each plan, past the paid date (no red number: owner) */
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
  /* marketing: what Bastah's team sends to merchants' dashboards */
  { href: "/diwan/announcements", en: "Announcements", ar: "الإعلانات", perm: "announce", group: "merchants", icon: "mega" },
  { href: "/diwan/popups", en: "Pop-ups", ar: "النوافذ المنبثقة", perm: "announce", group: "merchants", icon: "panelLeft" },
  { href: "/diwan/pages", en: "Pages", ar: "الصفحات", perm: "announce", group: "merchants", icon: "pages" },
  /* Bastah's own email campaigns to merchants (server/merchantCampaigns.ts): counts only, never their addresses */
  { href: "/diwan/merchant-campaigns", en: "Campaigns to merchants", ar: "حملات للتجار", perm: "announce", group: "merchants", icon: "mail" },
  /* the marketing campaigns stores send to their customers: what went out, and a stop for one still sending */
  { href: "/diwan/campaigns", en: "Store campaigns", ar: "حملات المتاجر", perm: "shops.read", group: "merchants", icon: "send" },
  { href: "/diwan/settings", en: "Platform settings", ar: "إعدادات المنصة", perm: "settings", group: "foot", icon: "cog" },
  { href: "/diwan/staff", en: "Staff", ar: "الفريق", perm: "staff", group: "foot", icon: "users" },
  /* the two logs: what Diwan's team did, and what merchants did with their accounts and stores (LogPage.tsx's tabs) */
  { href: "/diwan/activity", en: "Staff log", ar: "سجل الفريق", perm: "audit.read", group: "logs", icon: "log" },
  { href: "/diwan/merchant-log", en: "Merchant log", ar: "سجل التجار", perm: "shops.read", group: "logs", icon: "log" },
];

export const NAV_GROUPS: Record<NavGroup, { en: string; ar: string }> = {
  stores: { en: "Stores", ar: "المتاجر" },
  support: { en: "Support", ar: "الدعم" },
  merchants: { en: "Marketing", ar: "التسويق" },
};

/** Pages for Bastah's staff, not for a merchant: Diwan itself, the starter template designer (/design?template=1) and a
    Diwan theme's designer (/design?catalog=<id>). The
    merchant's boot work (the tour, his account's storage and sync, the founders' gift) stays off them. */
export function isStaffPage(path: string, search: string): boolean {
  const q = new URLSearchParams(search);
  return path === "/diwan" || path.startsWith("/diwan/") || (path === "/design" && (q.get("template") === "1" || !!q.get("catalog")));
}

/** The menu item a Diwan address belongs to (a store's own page belongs to Stores), for the top bar's trail and the
    page header's pill */
export function navItemFor(path: string): NavItem | undefined {
  if (path === "/diwan" || path === "/diwan/") return DIWAN_NAV[0];
  return DIWAN_NAV.filter((i) => i.href !== "/diwan").find((i) => path === i.href || path.startsWith(i.href + "/"));
}
