import type { Metadata } from "next";
import { StaffAllow } from "@/components/diwan/StaffAllow";

export const metadata: Metadata = {
  title: "Diwan | ربط Claude",
  /* a page for one staff member answering one request, never for search engines, and its address is never sent on to another site */
  robots: { index: false, follow: false },
  referrer: "no-referrer",
};

/* Where Claude sends a staff member who connects it to Diwan (/diwan/allow?request=<id>, components/diwan/staffClaude.ts).
   Outside the console's frame on purpose: the staff cookie is never sent with a page opened from another site, so the
   frame's own check (app/diwan/(console)/layout.tsx) would always send them to sign in. The page holds nothing itself;
   what it shows and what it sends go through routes that need the full sign-in (app/api/diwan/claude/request). */
export default function StaffAllowPage() {
  return <StaffAllow />;
}
