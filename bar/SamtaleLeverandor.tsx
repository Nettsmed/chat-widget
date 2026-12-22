"use client";
// Puts the conversation store above the pages: every `AiBar` below takes it from here.
import { createContext, useContext, type ReactNode } from "react";
import type { SamtaleLager } from "../kjerne/samtaler";

const Kontekst = createContext<SamtaleLager | null>(null);

/** Mount it above every layout that has an `AiBar`: the store, and so the running answers, outlive the bar. */
export function SamtaleLeverandor({ lager, children }: { lager: SamtaleLager; children?: ReactNode }) {
  return <Kontekst.Provider value={lager}>{children}</Kontekst.Provider>;
}

/** The store of the nearest `SamtaleLeverandor`, or null. */
export const useSamtaleLager = (): SamtaleLager | null => useContext(Kontekst);
