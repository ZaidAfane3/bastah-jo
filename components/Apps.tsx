"use client";

import Link from "next/link";
import { CLAUDE_STAR, SHOW_CLAUDE_ICON } from "./claudeConnect";
import { brandName, type Lang } from "./content";
import { dkBtn } from "./dash/Button";
import { DkIcon } from "./dash/Icon";
import { PageHead } from "./dash/PageHead";
import { DashboardBar } from "./DashboardBar";
import { usePageTitle } from "./pageTitle";
import { usePrefs } from "./Prefs";

/* Store > «التطبيقات» / "Apps" (owner, 29 Dec 2026): the apps a merchant can connect to his store, a card each. The page
   only lists them. Claude's card opens its own settings page (ClaudeSettings.tsx). An app with no page yet says «قريبًا»
   and has nothing to press: give it its `href` here once its page is there. */

const words = {
  en: { page: "Apps", title: "Your store's ", accent: "apps", note: "Connect the apps you use to your store.", open: "Open", soon: "Coming soon" },
  ar: { page: "التطبيقات", title: "تطبيقات ", accent: "متجرك", note: "اربط متجرك بالتطبيقات التي تستخدمها.", open: "فتح", soon: "قريبًا" },
};

type App = { key: string; name: Record<Lang, string>; line: Record<Lang, string>; logo: React.ReactNode; href?: string };

/* the apps' own logos, in their own colours */
const analyticsLogo = (
  <svg viewBox="0 0 24 24" width="28" height="28" aria-hidden="true">
    <rect x="16" y="2" width="6" height="20" rx="3" fill="#F9AB00" />
    <rect x="9" y="9" width="6" height="13" rx="3" fill="#E37400" />
    <circle cx="5" cy="19" r="3" fill="#E37400" />
  </svg>
);
const metaLogo = (
  <svg viewBox="0 0 24 24" width="30" height="30" fill="#0081FB" aria-hidden="true">
    <path d="M6.915 4.03c-1.968 0-3.683 1.28-4.871 3.113C.704 9.208 0 11.883 0 14.449c0 .706.07 1.369.21 1.973a6.624 6.624 0 0 0 .265.86 5.297 5.297 0 0 0 .371.761c.696 1.159 1.818 1.927 3.593 1.927 1.497 0 2.633-.671 3.965-2.444.76-1.012 1.144-1.626 2.663-4.32l.756-1.339.186-.325c.061.1.121.196.183.3l2.152 3.595c.724 1.21 1.665 2.556 2.47 3.314 1.046.987 1.992 1.22 3.06 1.22 1.075 0 1.876-.355 2.455-.843a3.743 3.743 0 0 0 .81-.973c.542-.939.861-2.127.861-3.745 0-2.72-.681-5.357-2.084-7.45-1.282-1.912-2.957-2.93-4.716-2.93-1.047 0-2.088.467-3.053 1.308-.652.57-1.257 1.29-1.82 2.05-.69-.875-1.335-1.547-1.958-2.056-1.182-.966-2.315-1.303-3.454-1.303zm10.16 2.053c1.147 0 2.188.758 2.992 1.999 1.132 1.748 1.647 4.195 1.647 6.4 0 1.548-.368 2.9-1.839 2.9-.58 0-1.027-.23-1.664-1.004-.496-.601-1.343-1.878-2.832-4.358l-.617-1.028a44.908 44.908 0 0 0-1.255-1.98c.07-.109.141-.224.211-.327 1.12-1.667 2.118-2.602 3.358-2.602zm-10.201.553c1.265 0 2.058.791 2.675 1.446.307.327.737.871 1.234 1.579l-1.02 1.566c-.757 1.163-1.882 3.017-2.837 4.338-1.191 1.649-1.81 1.817-2.486 1.817-.524 0-1.038-.237-1.383-.794-.263-.426-.464-1.13-.464-2.046 0-2.221.63-4.535 1.66-6.088.454-.687.964-1.226 1.533-1.533a2.264 2.264 0 0 1 1.088-.285z" />
  </svg>
);

export const APPS: App[] = [
  {
    key: "claude",
    name: { en: "Claude", ar: "Claude" },
    line: { en: "Ask about your orders, products and reports in your own words.", ar: "اسأل عن طلباتك ومنتجاتك وتقاريرك بكلماتك." },
    /* eslint-disable-next-line @next/next/no-img-element -- a small fixed logo */
    logo: SHOW_CLAUDE_ICON ? <img src={CLAUDE_STAR} alt="" width={30} height={30} /> : <DkIcon name="chat" size={28} />,
    href: "/settings/claude",
  },
  {
    key: "meta-pixel",
    name: { en: "Meta Pixel", ar: "بكسل ميتا" },
    line: { en: "See which of your Facebook and Instagram ads bring visitors and orders.", ar: "اعرف أيّ إعلاناتك على فيسبوك وإنستغرام تجلب الزوار والطلبات." },
    logo: metaLogo,
  },
  {
    key: "google-analytics",
    name: { en: "Google Analytics", ar: "Google Analytics" },
    line: { en: "See where your store's visitors come from and what they open.", ar: "اعرف من أين يأتي زوار متجرك وماذا يفتحون." },
    logo: analyticsLogo,
  },
];

export function Apps() {
  const { lang } = usePrefs();
  const w = words[lang];
  usePageTitle(`${brandName(lang)} | ${w.page}`);
  return (
    <div className="dash min-h-screen bg-page">
      <DashboardBar active="store" subtabs={[w.page]} activeSub={0} />
      <main data-lang-fade className="mx-auto max-w-[1280px] px-5 pb-[60px] pt-[26px] md:px-7">
        <PageHead icon="grid" eyebrow={w.page} title={w.title} accent={w.accent} note={w.note} />
        <ul className="grid gap-[18px] sm:grid-cols-2 lg:grid-cols-3">
          {APPS.map((a, i) => (
            <li
              key={a.key}
              style={{ animationDelay: `${i * 60}ms` }}
              className="flex flex-col rounded-[28px] border border-fg/10 bg-card p-5 animate-[fadeIn_0.5s_cubic-bezier(.22,1,.36,1)_both] sm:p-6"
            >
              <span className="grid h-14 w-14 place-items-center rounded-2xl border border-fg/10 bg-white">{a.logo}</span>
              <h2 className="mt-4 text-[17px] !font-bold">
                <bdi>{a.name[lang]}</bdi>
              </h2>
              <p className="mb-5 mt-1.5 text-sm leading-relaxed text-muted">{a.line[lang]}</p>
              <div className="mt-auto flex min-h-[38px] items-center">
                {a.href ? (
                  <Link href={a.href} className={dkBtn("ink")}>
                    {w.open}
                    <span className="sr-only"> {a.name[lang]}</span>
                  </Link>
                ) : (
                  <span className="rounded-full bg-silver px-3 py-1 text-xs font-semibold text-fg/70">{w.soon}</span>
                )}
              </div>
            </li>
          ))}
        </ul>
      </main>
    </div>
  );
}
