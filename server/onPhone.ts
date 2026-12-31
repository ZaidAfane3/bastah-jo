import { headers } from "next/headers";

/* A phone, from the browser's name (or its hint), so a store's first drawing is the phone layout (app/[slug]/page.tsx and
   the store preview, app/(merchant)/store/page.tsx) */
export async function onPhone(): Promise<boolean> {
  const h = await headers();
  if (h.get("sec-ch-ua-mobile") === "?1") return true;
  return /Mobi|iPhone|iPod|Android.+Mobile|Windows Phone/i.test(h.get("user-agent") ?? "");
}
