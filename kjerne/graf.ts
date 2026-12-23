// One chart tool for every chat (docs/graf.md). The model names a tool it has already called and the columns to draw;
// the numbers are read here, from that tool's own answer, so the model never writes one. Pure: no React, no `ai`.

export type GrafEnhet = "kr" | "ore" | "minutter" | "timer" | "prosent" | "antall";
export type GrafType = "linje" | "soyle";

/** A finished chart. Plain data: it goes through the stream as a `data` part and can be stored as JSON. */
export type GrafData = {
  tittel: string;
  graftype: GrafType;
  akse: "tid" | "kategori";
  akseNavn: string;
  enhet: GrafEnhet;
  serier: readonly { navn: string }[];
  /** `x` is an ISO date on a time axis, else the name. `verdier` follows `serier`; `null` is a gap, never 0. */
  punkter: readonly { x: string; verdier: readonly (number | null)[] }[];
  /** How many points the answer had, when some were left out. */
  totalt?: number;
  /** The tool the numbers came from. */
  kilde: string;
};

export type GrafUtfall = { ok: true; graf: GrafData } | { ok: false; feil: string };

export type GrafKilder = {
  /** Remembers what a tool answered. Call it with the data the model gets, never with more. */
  husk: (verktoy: string, svar: unknown) => void;
  /** Builds the chart the model asked for. An error says what can be chosen, so the model can correct the call. */
  lag: (bestilling: unknown) => GrafUtfall;
};

/** The name of the `data` part, the same in every app. */
export const GRAF_DEL = "tallgraf";
export const MAKS_SERIER = 3;
export const MAKS_PUNKTER = 400;
export const MAKS_KATEGORIER = 20;

const ENHETER: readonly GrafEnhet[] = ["kr", "ore", "minutter", "timer", "prosent", "antall"];
const TEKST = { type: "string", minLength: 1, maxLength: 120 } as const;

const SKJEMA: { type: "object"; additionalProperties: false; required: string[]; properties: Record<string, object> } = {
  type: "object",
  additionalProperties: false,
  required: ["verktoy", "x", "serier", "tittel", "enhet"],
  properties: {
    verktoy: { ...TEKST, description: "Name of the tool that returned the numbers. Its latest answer is used." },
    rader: { ...TEKST, description: "Path to the list of rows in that answer, e.g. «data.punkter». Leave out when there is only one list." },
    x: { ...TEKST, description: "Column for the axis: a date (YYYY-MM or YYYY-MM-DD) or a name. A dot reaches into an object." },
    serier: {
      type: "array", minItems: 1, maxItems: MAKS_SERIER,
      items: {
        type: "object", additionalProperties: false, required: ["felt", "navn"],
        properties: { felt: { ...TEKST, description: "Column with the number." }, navn: { ...TEKST, description: "What the user calls it." } },
      },
    },
    tittel: { ...TEKST, description: "Short title in the user's language." },
    akseNavn: { ...TEKST, description: "What the axis shows, in the user's language, e.g. «Måned»." },
    enhet: { type: "string", enum: ENHETER, description: "Unit of the numbers as the tool returned them. «ore» is 1/100 kr." },
    graftype: { type: "string", enum: ["linje", "soyle"], description: "Over time: line (default) or bars. Names are always bars." },
    antall: { type: "integer", minimum: 1, maximum: MAKS_PUNKTER, description: "Only the latest N dates, or the N largest names." },
    rekkefolge: { type: "string", enum: ["verdi", "gitt"], description: "Names: largest first (default), or the order of the rows." },
  },
};

/** The tool as the model sees it. `skjema` is JSON Schema: `jsonSchema()` in the AI SDK, `input_schema` at Anthropic. */
export const GRAF_VERKTOY = {
  navn: "vis_tall_som_graf",
  beskrivelse:
    "Draws a chart under the answer from numbers another tool has already returned in this answer. First call the tool that has the numbers, " +
    "then this one in a later step. You choose the tool and its columns, never the numbers themselves. Use it when the user asks for a chart, " +
    "or for a development over time or a comparison that is easier to see than to read. All series share one axis and must have the same unit; " +
    "make two charts for two units. If a call is refused, the error says which rows and columns exist: correct it and call again. " +
    "When the chart is shown, do not repeat its points in a table or a list; say the main thing in a sentence or two.",
  skjema: SKJEMA,
} as const;

type Rad = Record<string, unknown>;
const erObjekt = (v: unknown): v is Rad => typeof v === "object" && v !== null && !Array.isArray(v);

/** Follows «a.b.c» through own properties only. */
function hent(v: unknown, sti: string): unknown {
  let naa: unknown = v;
  for (const del of sti.split(".")) {
    if (!erObjekt(naa) || !Object.hasOwn(naa, del)) return undefined;
    naa = naa[del];
  }
  return naa;
}

const erRader = (v: unknown): v is Rad[] => Array.isArray(v) && v.length > 0 && v.every(erObjekt);

/** Every list of rows in the answer, by its path. The answer itself has the path «». */
function finnRader(v: unknown, sti = "", dybde = 0): { sti: string; rader: Rad[] }[] {
  if (erRader(v)) return [{ sti, rader: v }];
  if (!erObjekt(v) || dybde > 4) return [];
  return Object.entries(v).flatMap(([k, under]) => finnRader(under, sti ? `${sti}.${k}` : k, dybde + 1));
}

function kolonner(rader: readonly Rad[], prefiks = "", dybde = 0): string[] {
  const ut = new Set<string>();
  for (const rad of rader.slice(0, 50)) {
    for (const [k, v] of Object.entries(rad)) {
      if (erObjekt(v) && dybde < 2) for (const under of kolonner([v], `${prefiks}${k}.`, dybde + 1)) ut.add(under);
      else if (!Array.isArray(v)) ut.add(prefiks + k);
    }
  }
  return [...ut].slice(0, 60);
}

/** A number, or a string that is nothing but one («-4.2»). `undefined` when it is something else. */
function tall(v: unknown): number | null | undefined {
  if (v === null || v === undefined || v === "") return null;
  if (typeof v === "number") return Number.isFinite(v) ? v : undefined;
  return typeof v === "string" && /^-?\d+(\.\d+)?$/.test(v.trim()) ? Number(v) : undefined;
}

/** What the column's own name says of its unit. It wins over the model: øre read as kroner is wrong by a hundred. */
function enhetAvNavn(felt: string): GrafEnhet | undefined {
  const navn = felt.split(".").at(-1) ?? "";
  if (/(^ore|Ore|_ore|øre)$/.test(navn)) return "ore";
  if (/(^minutter|Minutter|_minutter|^minutes|Minutes|_minutes)$/.test(navn)) return "minutter";
  if (/(prosent|percent|pct)$/i.test(navn)) return "prosent";
  return undefined;
}

const DATO = /^\d{4}-(0[1-9]|1[0-2])(-(0[1-9]|[12]\d|3[01])([T ].*)?)?$/;
const ORDNET = /^\d/;

type Bestilling = {
  verktoy: string; rader?: string; x: string; serier: { felt: string; navn: string }[]; tittel: string; akseNavn: string;
  enhet: GrafEnhet; graftype?: GrafType; antall?: number; rekkefolge?: "verdi" | "gitt";
};

const erTekst = (v: unknown): v is string => typeof v === "string" && v.trim() !== "" && v.length <= 120;

/** The order as typed data, or what is wrong with it. The model's input is never trusted to follow the schema. */
function lesBestilling(b: unknown): Bestilling | string {
  if (!erObjekt(b)) return "The input must be an object.";
  for (const felt of ["verktoy", "x", "tittel"]) if (!erTekst(b[felt])) return `«${felt}» must be a text of 1 to 120 characters.`;
  for (const felt of ["rader", "akseNavn"]) if (b[felt] !== undefined && !erTekst(b[felt])) return `«${felt}» must be a text.`;
  const { serier, enhet, graftype, antall, rekkefolge } = b;
  if (!Array.isArray(serier) || serier.length < 1 || serier.length > MAKS_SERIER) return `«serier» must have 1 to ${MAKS_SERIER} series.`;
  if (!serier.every((s): s is { felt: string; navn: string } => erObjekt(s) && erTekst(s.felt) && erTekst(s.navn))) {
    return "Every series needs «felt» and «navn».";
  }
  if (!ENHETER.includes(enhet as GrafEnhet)) return `«enhet» must be one of ${ENHETER.join(", ")}.`;
  if (graftype !== undefined && graftype !== "linje" && graftype !== "soyle") return "«graftype» must be linje or soyle.";
  if (rekkefolge !== undefined && rekkefolge !== "verdi" && rekkefolge !== "gitt") return "«rekkefolge» must be verdi or gitt.";
  if (antall !== undefined && !(Number.isInteger(antall) && (antall as number) >= 1)) return "«antall» must be a whole number from 1.";
  return { ...b, akseNavn: b.akseNavn ?? b.x } as Bestilling;
}

/** The unit the columns agree on, or `null` when two units would share the axis. */
function fellesEnhet(b: Bestilling): GrafEnhet | null {
  const enheter = new Set(b.serier.map((s) => enhetAvNavn(s.felt) ?? b.enhet));
  return enheter.size === 1 ? [...enheter][0]! : null;
}

type Punkt = { x: string; verdier: (number | null)[] };

/** The rows as points, or the first cell that cannot be drawn. */
function lesPunkter(rader: readonly Rad[], b: Bestilling): Punkt[] | string {
  const punkter: Punkt[] = [];
  for (const rad of rader) {
    const x = hent(rad, b.x);
    if (typeof x !== "string" && typeof x !== "number") continue;
    const verdier: (number | null)[] = [];
    for (const s of b.serier) {
      const v = tall(hent(rad, s.felt));
      if (v === undefined) return `«${s.felt}» is not a number in every row.`;
      verdier.push(v);
    }
    punkter.push({ x: String(x), verdier });
  }
  return punkter;
}

function ordne(punkter: Punkt[], b: Bestilling, tid: boolean): Punkt[] {
  if (tid) return punkter.sort((a, c) => (a.x < c.x ? -1 : a.x > c.x ? 1 : 0)).slice(-Math.min(b.antall ?? MAKS_PUNKTER, MAKS_PUNKTER));
  const gitt = b.rekkefolge === "gitt" || (b.rekkefolge === undefined && punkter.every((p) => ORDNET.test(p.x)));
  if (!gitt) punkter.sort((a, c) => (c.verdier[0] ?? -Infinity) - (a.verdier[0] ?? -Infinity) || 0);
  return punkter.slice(0, Math.min(b.antall ?? MAKS_KATEGORIER, MAKS_KATEGORIER));
}

const feil = (tekst: string): GrafUtfall => ({ ok: false, feil: tekst });

function velgRader(svar: unknown, sti: string | undefined): Rad[] | string {
  const lister = finnRader(svar);
  if (!lister.length) return "That answer has no list of rows to draw.";
  if (sti === undefined && lister.length === 1) return lister[0]!.rader;
  // The model sees the answer with or without a wrapper of the app's, so the end of the path is enough when only one list has it.
  const treff = lister.filter((l) => l.sti === sti || (sti !== undefined && l.sti.endsWith(`.${sti}`)));
  if (treff.length === 1) return treff[0]!.rader;
  return `Choose «rader»: ${lister.slice(0, 10).map((l) => `«${l.sti}» (${kolonner(l.rader).slice(0, 12).join(", ")})`).join("; ")}.`;
}

function bygg(svar: unknown, b: Bestilling): GrafUtfall {
  const rader = velgRader(svar, b.rader);
  if (typeof rader === "string") return feil(rader);
  const ukjente = [b.x, ...b.serier.map((s) => s.felt)].filter((felt) => rader.every((r) => hent(r, felt) === undefined));
  if (ukjente.length) return feil(`No column ${ukjente.map((u) => `«${u}»`).join(", ")}. Columns: ${kolonner(rader).join(", ")}.`);
  const enhet = fellesEnhet(b);
  if (enhet === null) return feil("The series have different units and cannot share an axis. Make one chart for each unit.");
  const alle = lesPunkter(rader, b);
  if (typeof alle === "string") return feil(alle);
  if (!alle.some((p) => p.verdier.some((v) => v !== null))) return feil("The columns have no numbers to draw.");
  const tid = alle.every((p) => DATO.test(p.x));
  if (tid && new Set(alle.map((p) => p.x)).size < alle.length) {
    return feil(`Several rows have the same «${b.x}». A time axis needs one row for each date: choose another list, or ask the tool for totals.`);
  }
  const punkter = ordne([...alle], b, tid);
  return { ok: true, graf: {
    tittel: b.tittel, graftype: tid ? b.graftype ?? "linje" : "soyle", akse: tid ? "tid" : "kategori", akseNavn: b.akseNavn, enhet,
    serier: b.serier.map((s) => ({ navn: s.navn })), punkter, kilde: b.verktoy,
    ...(punkter.length < alle.length ? { totalt: alle.length } : {}),
  } };
}

/** One per answer: remembers what the tools said, and draws from that alone. */
export function lagGrafKilder(): GrafKilder {
  const svar = new Map<string, unknown>();
  return {
    husk(verktoy, s) {
      let data = s;
      if (typeof s === "string") try { data = JSON.parse(s); } catch { /* text, with no rows in it */ }
      svar.set(verktoy, data);
    },
    lag(bestilling) {
      const b = lesBestilling(bestilling);
      if (typeof b === "string") return feil(b);
      if (svar.has(b.verktoy)) return bygg(svar.get(b.verktoy), b);
      return feil(svar.size
        ? `«${b.verktoy}» has not answered yet. These have: ${[...svar.keys()].join(", ")}.`
        : "No tool has answered yet. Call the one that has the numbers first, then this one in the next step.");
    },
  };
}

/** Whether a `data` part is a chart this version can draw. A thread read from storage may hold anything. */
export function erGrafData(v: unknown): v is GrafData {
  if (!erObjekt(v) || !Array.isArray(v.serier) || !Array.isArray(v.punkter)) return false;
  const n = v.serier.length;
  return typeof v.tittel === "string" && typeof v.akseNavn === "string" && typeof v.kilde === "string" && n >= 1 && n <= MAKS_SERIER
    && (v.graftype === "linje" || v.graftype === "soyle") && (v.akse === "tid" || v.akse === "kategori")
    && ENHETER.includes(v.enhet as GrafEnhet) && v.serier.every((s) => erObjekt(s) && typeof s.navn === "string")
    && v.punkter.length > 0 && v.punkter.every((p) => erObjekt(p) && typeof p.x === "string" && Array.isArray(p.verdier)
      && (v.akse !== "tid" || DATO.test(p.x)) && p.verdier.length === n && p.verdier.every((t) => t === null || Number.isFinite(t)));
}
