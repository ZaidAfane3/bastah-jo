import type { Metadata } from "next";
import { ClaudeSettings } from "@/components/ClaudeSettings";

export const metadata: Metadata = {
  title: "بسطة | بسطة في Claude",
  description: "Connect Claude to your store to ask about your orders, products and reports.",
};

export default function ClaudeSettingsPage() {
  return <ClaudeSettings />;
}
