"use client";

import { createContext, useCallback, useContext, type ReactNode } from "react";
import { PLANS_DEFAULT } from "@/components/plans";
import { freeOrdersText } from "./freeOrders";

const FreeOrders = createContext(PLANS_DEFAULT.freeOrders);

/** Hands the website's page the number of free orders the server read from Diwan (server/websitePlans.ts) */
export function FreeOrdersSeed({ value, children }: { value: number; children: ReactNode }) {
  return <FreeOrders.Provider value={value}>{children}</FreeOrders.Provider>;
}

/** Puts that number in a text (freeOrders.ts) */
export function useFreeOrdersText(): (text: string) => string {
  const n = useContext(FreeOrders);
  return useCallback((text: string) => freeOrdersText(text, n), [n]);
}
