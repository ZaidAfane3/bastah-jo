import type { Metadata } from "next";
import { PageLang } from "@/components/PageLang";
import { shareMeta } from "@/components/shareMeta";
import { pageLanguages } from "@/components/site/sitePages";
import SignupPage from "../../signup/page";

const title = "Create account | Bastah";
const description = "Create your Bastah account and launch your online store in minutes.";

export const metadata: Metadata = {
  title,
  description,
  alternates: { canonical: "/en/signup", languages: pageLanguages("/signup") },
  ...shareMeta({ title, description, url: "/en/signup", siteName: "Bastah", locale: "en_US" }),
};

/* Signing up and in, in English: the same page as /signup (it reads ?tab= and ?next= itself) */
export default function EnglishSignupPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  return (
    <PageLang lang="en">
      <SignupPage searchParams={searchParams} />
    </PageLang>
  );
}
