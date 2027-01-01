import type { Metadata } from "next";
import { SignupForm } from "@/components/SignupForm";
import { shareMeta } from "@/components/shareMeta";
import { pageLanguages } from "@/components/site/sitePages";

export const metadata: Metadata = {
  title: "إنشاء حساب | بسطة",
  description: "أنشئ حسابك في بسطة وابدأ متجرك الإلكتروني في ست خطوات بسيطة، بالعربية أو الإنجليزية أو كلتيهما. لا تحتاج إلى برمجة، وأول 5 طلبات مجانية.",
  /* one address for the page, whichever tab it opens on (?tab=login); in English it is /en/signup */
  alternates: { canonical: "/signup", languages: pageLanguages("/signup") },
  ...shareMeta({ title: "إنشاء حساب | بسطة", description: "أنشئ حسابك في بسطة وابدأ متجرك الإلكتروني في ست خطوات بسيطة، بالعربية أو الإنجليزية أو كلتيهما. لا تحتاج إلى برمجة، وأول 5 طلبات مجانية.", url: "/signup" }),
};

/* the tab is chosen here, before the page is drawn: read in the browser after, the page first showed "Create account"
   and then jumped to "Sign in" (owner, 16 Dec 2026) */
export default async function SignupPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const q = await searchParams;
  const login = q.tab === "login" || (q.next === "demo" && !q.tab);
  return <SignupForm initialTab={login ? "login" : "create"} />;
}
