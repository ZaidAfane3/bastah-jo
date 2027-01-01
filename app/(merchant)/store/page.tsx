import type { Metadata } from "next";
import { onPhone } from "@/server/onPhone";
import { StoreBootScript } from "@/app/[slug]/StoreBootScript";
import { HEADER_FIT_SCRIPT } from "@/components/storefront/headerFit";
import { StorePreview } from "./StorePreview";

export const metadata: Metadata = {
  title: "بسطة | معاينة المتجر",
  description: "Preview of the starter storefront.",
};

/* A ready theme's preview (?theme=<id>) and the original design (?original=1) are read here, so the page's first HTML is
   that store's own loading screen (StorePreview), laid out for a phone when it is one; everything else is read in the browser */
export default async function StorePage(props: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const q = await props.searchParams;
  const theme = typeof q.theme === "string" ? q.theme.slice(0, 80) : undefined;
  const phone = await onPhone();
  return (
    <>
      {/* (on a phone, as on the public store: a cover under a see-through header is in its place from the first paint) */}
      {phone && theme && <StoreBootScript code={HEADER_FIT_SCRIPT} />}
      <StorePreview address={{ theme, original: q.original === "1" }} phone={phone} />
    </>
  );
}
