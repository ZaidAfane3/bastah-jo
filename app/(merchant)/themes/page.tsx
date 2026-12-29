import type { Metadata } from "next";
import { Suspense } from "react";
import { DashSkeleton } from "@/components/DashSkeleton";
import { ThemeStore } from "@/components/ThemeStore";

export const metadata: Metadata = {
  title: "بسطة | متجر الثيمات",
  description: "Ready-made designs for your store.",
};

export default function ThemesPage() {
  /* it follows the address (?theme=…&pay=1 opens a checkout) */
  return (
    <Suspense fallback={<DashSkeleton variant="themes" />}>
      <ThemeStore />
    </Suspense>
  );
}
