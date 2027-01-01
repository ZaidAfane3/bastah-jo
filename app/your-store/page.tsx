import { YourStorePage } from "@/components/YourStore";
import { yourStoreMeta } from "@/components/yourStoreMeta";

/* The example store address the site shows everywhere (.../your-store). No store may take it (components/safe.ts), so it
   has a page of its own: "this could be your store", with a box to check a name (components/YourStore.tsx). Public and
   open to search engines; /yourstore is sent here (next.config.mjs). In English: app/en/your-store. */
/* made again each hour, for the year in the footer (components/SiteYear.tsx) */
export const revalidate = 3600;

export const metadata = yourStoreMeta("ar");

export default function YourStore() {
  return <YourStorePage />;
}
