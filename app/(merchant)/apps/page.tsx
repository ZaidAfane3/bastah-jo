import type { Metadata } from "next";
import { Apps } from "@/components/Apps";

export const metadata: Metadata = {
  title: "بسطة | ربط التطبيقات",
  description: "The apps a merchant can connect to his store.",
};

export default function AppsPage() {
  return <Apps />;
}
