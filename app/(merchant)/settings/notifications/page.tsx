import type { Metadata } from "next";
import { NotificationPrefs } from "@/components/NotificationPrefs";

export const metadata: Metadata = {
  title: "بسطة | الإشعارات",
  description: "Choose which events should reach you by email.",
};

export default function NotificationsPage() {
  return <NotificationPrefs />;
}
