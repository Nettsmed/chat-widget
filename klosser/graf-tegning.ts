// Numbers and positions for the chart: how a value and a date are written, and where the axis goes. Pure.
import type { GrafData, GrafEnhet } from "../kjerne/graf";

const DELER: Record<GrafEnhet, number> = { kr: 1, ore: 100, minutter: 60, timer: 1, prosent: 1, antall: 1 };

/** The value in the unit people read: øre as kroner, minutes as hours. */
export const iVisning = (v: number, enhet: GrafEnhet) => v / DELER[enhet];

export function skrivVerdi(v: number, enhet: GrafEnhet, sprak: string): string {
  const n = iVisning(v, enhet);
  if (enhet === "kr" || enhet === "ore") {
    return new Intl.NumberFormat(sprak, { style: "currency", currency: "NOK", maximumFractionDigits: 0 }).format(n);
  }
  if (enhet === "prosent") return new Intl.NumberFormat(sprak, { style: "percent", maximumFractionDigits: 1 }).format(n / 100);
  if (enhet === "antall") return new Intl.NumberFormat(sprak, { maximumFractionDigits: 2 }).format(n);
  return new Intl.NumberFormat(sprak, { style: "unit", unit: "hour", maximumFractionDigits: 2 }).format(n);
}

/** A tick on the axis, already in the unit people read. */
export function skrivAkse(n: number, enhet: GrafEnhet, sprak: string): string {
  if (enhet === "prosent") return new Intl.NumberFormat(sprak, { style: "percent", maximumFractionDigits: 1 }).format(n / 100);
  return new Intl.NumberFormat(sprak, { notation: Math.abs(n) >= 10_000 ? "compact" : "standard", maximumFractionDigits: 2 }).format(n);
}

/** Round steps around the values. Bars start at 0; a line does too, unless all of it lies far from 0. */
export function akseSteg(verdier: readonly number[], fraNull: boolean): number[] {
  const lavest = Math.min(...verdier);
  const hoyest = Math.max(...verdier);
  const naerNull = fraNull || (lavest >= 0 ? lavest < hoyest * 0.8 : hoyest > lavest * 0.8);
  const min = naerNull ? Math.min(0, lavest) : lavest;
  const maks = naerNull ? Math.max(0, hoyest) : hoyest;
  const raa = (maks - min || Math.abs(maks) || 1) / 4;
  const tier = 10 ** Math.floor(Math.log10(raa));
  const steg = [1, 2, 2.5, 5, 10].map((f) => f * tier).find((s) => s >= raa * 0.999) ?? tier * 10;
  const start = Math.floor(min / steg + 1e-9);
  const slutt = Math.max(Math.ceil(maks / steg - 1e-9), start + 1);
  return Array.from({ length: slutt - start + 1 }, (_, i) => Number(((start + i) * steg).toPrecision(12)));
}

export const tidspunkt = (x: string) => Date.parse(`${x.length === 7 ? `${x}-01` : x.slice(0, 10)}T00:00:00Z`);

/** Writes the dates as months when there is at most one in each, else as days; with the year when they span two. */
export function skrivDato(graf: GrafData, sprak: string): { kort: (x: string) => string; hel: (x: string) => string } {
  const maaneder = graf.punkter.map((p) => p.x.slice(0, 7));
  const iMaaneder = graf.punkter.length > 1 && new Set(maaneder).size === maaneder.length;
  const flereAar = new Set(maaneder.map((m) => m.slice(0, 4))).size > 1;
  const med = (o: Intl.DateTimeFormatOptions) => {
    const f = new Intl.DateTimeFormat(sprak, { ...o, timeZone: "UTC" });
    return (x: string) => f.format(tidspunkt(x));
  };
  const dag: Intl.DateTimeFormatOptions = iMaaneder ? {} : { day: "numeric" };
  return {
    kort: med({ ...dag, month: "short", ...(flereAar ? { year: "2-digit" } : {}) }),
    hel: med({ ...dag, month: "long", year: "numeric" }),
  };
}

/** Which points get a date under the axis: as many as fit, always the last. */
export function etiketter(xer: readonly number[], minAvstand: number): Set<number> {
  const ut = new Set<number>();
  let forrige = Infinity;
  for (let i = xer.length - 1; i >= 0; i--) {
    if (forrige - xer[i]! < minAvstand) continue;
    ut.add(i);
    forrige = xer[i]!;
  }
  return ut;
}

/** The line as paths, broken where a value is missing. */
export function linjestykker(xer: readonly number[], yer: readonly (number | null)[]): string[] {
  const ut: string[] = [];
  let naa = "";
  yer.forEach((y, i) => {
    if (y === null) {
      if (naa) ut.push(naa);
      naa = "";
    } else naa += `${naa ? "L" : "M"}${xer[i]!.toFixed(1)} ${y.toFixed(1)}`;
  });
  return naa ? [...ut, naa] : ut;
}
