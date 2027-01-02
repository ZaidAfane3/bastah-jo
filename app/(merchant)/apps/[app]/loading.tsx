"use client";

import { usePathname } from "next/navigation";
import { DashSkeleton } from "@/components/DashSkeleton";

/* Shown while one app's page opens: the way back, the app and its picture (without this file the list's shape showed).
   Which app is read from the address: on a phone each one's card is as tall as its own words. */
const SHAPES = { claude: "appClaude", chatgpt: "appChatgpt", perplexity: "appPerplexity", "meta-pixel": "appPixel" } as const;
export default function Loading() {
  const app = usePathname()?.split("/").pop();
  return <DashSkeleton variant={SHAPES[app as keyof typeof SHAPES] ?? "app"} />;
}
