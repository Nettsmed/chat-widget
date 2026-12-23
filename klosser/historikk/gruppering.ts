// Earlier conversations as a list: which group each is in, what the search finds, and how its time reads. Pure.

/** One earlier conversation. */
export type HistorikkRad = {
  id: string;
  tittel: string;
  /** When something last happened in it, in ms. */
  sist: number;
  /** More for the search to read, never shown: every question that was asked in it. */
  sokbar?: string;
};

export type Gruppenavn = "iDag" | "iGaar" | "sisteUke" | "eldre";
export type Gruppe = { navn: Gruppenavn; rader: HistorikkRad[] };

const REKKE: readonly Gruppenavn[] = ["iDag", "iGaar", "sisteUke", "eldre"];

/** Midnight at the start of the reader's day, `n` days before today. By the calendar: a day can have 23 or 25 hours. */
function dognStart(naa: number, n: number): number {
  const d = new Date(naa);
  return new Date(d.getFullYear(), d.getMonth(), d.getDate() - n).getTime();
}

function gruppeFor(sist: number, naa: number): Gruppenavn {
  if (sist >= dognStart(naa, 0)) return "iDag";
  if (sist >= dognStart(naa, 1)) return "iGaar";
  return sist >= dognStart(naa, 6) ? "sisteUke" : "eldre";
}

/** Newest first, and only the groups that have something in them. */
export function grupper(rader: readonly HistorikkRad[], naa: number): Gruppe[] {
  const ut = new Map<Gruppenavn, HistorikkRad[]>();
  for (const r of [...rader].sort((a, b) => b.sist - a.sist)) {
    const navn = gruppeFor(r.sist, naa);
    ut.set(navn, [...(ut.get(navn) ?? []), r]);
  }
  return REKKE.flatMap((navn) => (ut.has(navn) ? [{ navn, rader: ut.get(navn)! }] : []));
}

/** Every word must be somewhere in the title or the questions, in any order. */
export function sokRader(rader: readonly HistorikkRad[], sok: string): readonly HistorikkRad[] {
  const ord = sok.toLowerCase().split(/\s+/).filter(Boolean);
  if (!ord.length) return rader;
  return rader.filter((r) => {
    const alt = `${r.tittel} ${r.sokbar ?? ""}`.toLowerCase();
    return ord.every((o) => alt.includes(o));
  });
}

/** Today and yesterday the clock, this week the day, before that the date; the year only when it is another. */
export function tidTekst(sist: number, naa: number, sprak: string): string {
  const gruppe = gruppeFor(sist, naa);
  const valg: Intl.DateTimeFormatOptions = gruppe === "iDag" || gruppe === "iGaar"
    ? { hour: "2-digit", minute: "2-digit" }
    : gruppe === "sisteUke" ? { weekday: "long" }
      : new Date(sist).getFullYear() === new Date(naa).getFullYear()
        ? { day: "numeric", month: "short" } : { day: "numeric", month: "short", year: "numeric" };
  return new Intl.DateTimeFormat(sprak, valg).format(sist);
}
