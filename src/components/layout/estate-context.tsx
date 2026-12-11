"use client";

import { createContext, useContext } from "react";

export type EstateScope = "owner" | "beneficiary" | "verifier";

export interface EstateContext {
  scope: Exclude<EstateScope, "owner">;
  estateId: string;
  ownerName: string;
}

export const EstateSelection = createContext<EstateContext | null>(null);

export function useEstateSelection(scope: EstateContext["scope"]) {
  const context = useContext(EstateSelection);
  return context?.scope === scope ? context.estateId : undefined;
}
