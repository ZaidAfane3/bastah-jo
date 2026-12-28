import type { Metadata } from "next";
import { MetaPixelPage } from "@/components/MetaPixelPage";

export const metadata: Metadata = {
  title: "بسطة | بكسل ميتا",
  description: "See which of your Facebook and Instagram ads bring visitors and orders to your store.",
};

export default function Page() {
  return <MetaPixelPage />;
}
