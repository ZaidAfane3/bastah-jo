import type { Metadata } from "next";
import { PhotoCredits } from "@/components/PhotoCredits";

export const metadata: Metadata = {
  title: "بسطة | رصيد الصور",
  description: "Your photo credits: what is left, and buying more by CliQ.",
};

export default function PhotoCreditsPage() {
  return <PhotoCredits />;
}
