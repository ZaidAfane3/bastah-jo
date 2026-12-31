"use client";

import { useEffect } from "react";
import { watchKeptPage } from "./keptPage";

/** Back to a page the browser kept (components/keptPage.ts), on every page (app/layout.tsx) */
export function KeptPage() {
  useEffect(watchKeptPage, []);
  return null;
}
