import type { Metadata } from "next";
import { ConnectApp } from "@/components/ConnectApp";

export const metadata: Metadata = {
  title: "بسطة | ربط تطبيق بمتجرك",
  description: "Allow an AI app to read your store.",
  /* a page for one merchant answering one request, never for search engines, and its address is never sent on to another site */
  robots: { index: false, follow: false },
  referrer: "no-referrer",
};

/* Where an AI app sends a merchant who connects it (/connect?request=<id>, components/claudeConnect.ts): he signs in first
   if he has to (components/safe.ts pageAccess), then allows it or not (components/ConnectApp.tsx). */
export default function ConnectPage() {
  return <ConnectApp />;
}
