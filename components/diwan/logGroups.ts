/* The groups of Diwan's two logs, for the chips over each (LogPage) and the routes that read them (app/api/diwan/activity
   and merchant-log): ?show= holds one or more, "a,b". A kind of line belongs to the first group whose start its name has. */

export type LogGroups = Record<string, { en: string; ar: string; is: readonly string[] }>;

export const MERCHANT_GROUPS = {
  signin: { en: "Sign-ins", ar: "تسجيلات الدخول", is: ["signin", "signout"] },
  account: { en: "Account", ar: "الحساب", is: ["signup", "password.", "email.", "phone.", "profile.", "twostep."] },
  paid: { en: "Getting paid", ar: "طرق الدفع", is: ["store.pays"] },
  store: { en: "Store", ar: "المتجر", is: ["store.", "domain."] },
  bastah: { en: "Themes and support", ar: "الثيمات والدعم", is: ["theme.", "ticket.", "document."] },
  customers: { en: "Messages to customers", ar: "رسائل العملاء", is: ["campaign.", "customer."] },
  apps: { en: "Apps", ar: "التطبيقات", is: ["app.", "analytics."] },
} satisfies LogGroups;

export const STAFF_GROUPS = {
  signin: { en: "Sign-ins", ar: "تسجيلات الدخول", is: ["staff.login", "staff.logout", "staff.code_failed", "staff.email_confirmed", "staff.setup_wrong_key", "staff.devices_forgotten", "signin."] },
  team: { en: "Team", ar: "الفريق", is: ["staff."] },
  payments: { en: "Payments and plans", ar: "المدفوعات والباقات", is: ["shop.payment", "shop.plan", "shop.credits", "shop.days", "payments.", "subscriptions.", "plan."] },
  stores: { en: "Stores", ar: "المتاجر", is: ["shop.", "shops.", "store_order.", "ship.", "waitlist."] },
  support: { en: "Support", ar: "الدعم", is: ["ticket.", "tickets.", "complaint.", "store_report.", "document."] },
  marketing: { en: "Marketing", ar: "التسويق", is: ["announcement.", "popup.", "campaign.", "merchant_campaign.", "page.", "website."] },
  themes: { en: "Themes", ar: "الثيمات", is: ["theme.", "marketplace."] },
  claude: { en: "Claude", ar: "Claude", is: ["claude."] },
  settings: { en: "Settings", ar: "الإعدادات", is: ["settings.", "flag.", "media."] },
} satisfies LogGroups;

/** The group a kind of line is in; none for one no group knows (it shows under "Everything") */
export const groupOf = (groups: LogGroups, action: string): string | undefined => Object.keys(groups).find((g) => groups[g].is.some((p) => action.startsWith(p)));

/** The groups ?show= asks for, only known ones, each once; none: nothing was chosen */
export const shownGroups = (show: string, groups: LogGroups): string[] => Object.keys(groups).filter((g) => show.split(",").includes(g));
