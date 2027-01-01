import type { Metadata } from "next";
import { SignupForm } from "@/components/SignupForm";
import { shareMeta } from "@/components/shareMeta";
import { waitlistOn } from "@/server/waitlist";

/* read on each visit: Diwan's Waitlist mode (server/waitlist.ts) changes what the page offers */
export const dynamic = "force-dynamic";

const OPEN = { title: "بسطة | إنشاء حساب", description: "أنشئ حسابك في بسطة وأطلق متجرك الإلكتروني في دقائق." };
const WAITLIST = { title: "بسطة | قائمة الانتظار", description: "بسطة تفتح قريبًا. انضم إلى قائمة الانتظار وسنراسلك فور أن تستطيع فتح متجرك الإلكتروني." };

async function waitlist(): Promise<boolean> {
  /* a database that can't be read answers as open: the server still refuses the account (app/api/auth/signup) */
  return waitlistOn().catch(() => false);
}

export async function generateMetadata(): Promise<Metadata> {
  const m = (await waitlist()) ? WAITLIST : OPEN;
  return {
    title: m.title,
    description: m.description,
    /* one address for the page, whichever tab it opens on (?tab=login) */
    alternates: { canonical: "/signup" },
    ...shareMeta({ title: m.title, description: m.description, url: "/signup" }),
  };
}

/* the tab is chosen here, before the page is drawn: read in the browser after, the page first showed "Create account"
   and then jumped to "Sign in" (owner, 16 Dec 2026) */
export default async function SignupPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const q = await searchParams;
  const login = q.tab === "login" || (q.next === "demo" && !q.tab);
  return <SignupForm initialTab={login ? "login" : "create"} waitlist={await waitlist()} />;
}
