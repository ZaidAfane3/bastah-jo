"use client";

import { createContext, useCallback, useContext, type ReactNode } from "react";
import { PLANS_DEFAULT } from "@/components/plans";
import { plansSaid, plansText, type PlansSaid } from "./freeOrders";

const Said = createContext(plansSaid(PLANS_DEFAULT));

/** Hands the website's page what its sentences say of the plans, as the server read them from Diwan (server/websitePlans.ts) */
export function PlansSeed({ value, children }: { value: PlansSaid; children: ReactNode }) {
  return <Said.Provider value={value}>{children}</Said.Provider>;
}

/** Puts it in a text (freeOrders.ts) */
export function usePlansText(): (text: string) => string {
  const said = useContext(Said);
  return useCallback((text: string) => plansText(text, said), [said]);
}
