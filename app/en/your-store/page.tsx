import { PageLang } from "@/components/PageLang";
import { YourStorePage } from "@/components/YourStore";
import { yourStoreMeta } from "@/components/yourStoreMeta";

/* The page at the example store address in English (the Arabic page is app/your-store) */
/* made again each hour, for the year in the footer (components/SiteYear.tsx) */
export const revalidate = 3600;

export const metadata = yourStoreMeta("en");

export default function EnglishYourStore() {
  return (
    <PageLang lang="en">
      <YourStorePage />
    </PageLang>
  );
}
