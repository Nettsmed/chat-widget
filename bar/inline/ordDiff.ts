// A small word diff for the card. Pure. The parts always add up: `lik` + `fjernet` is the old text and `lik` + `lagt`
// the new one, character for character.

export type DiffDel = { slag: "lik" | "fjernet" | "lagt"; tekst: string };

/** Above this many cells (old words × new words) the diff falls back to old block and new block. */
const MAKS_CELLER = 4_000_000;
/** Below this share of kept words in the new text, several scattered changes read worse than two blocks. */
const MIN_FELLES = 0.3;

const BIT = /\s+|[\p{L}\p{N}\p{M}_]+|[^\s\p{L}\p{N}\p{M}_]/gu;
const HAR_ORD = /[\p{L}\p{N}]/u;

type Endring = { fjernet: string; lagt: string };
type Bolk = { lik: string } | Endring;

const deler = (tekst: string): string[] => tekst.match(BIT) ?? [];

/** Longest common subsequence as a table of lengths from (i, j) to the end. */
function lcs(a: readonly string[], b: readonly string[]): Uint32Array {
  const bredde = b.length + 1;
  const t = new Uint32Array((a.length + 1) * bredde);
  for (let i = a.length - 1; i >= 0; i--) {
    for (let j = b.length - 1; j >= 0; j--) {
      const her = i * bredde + j;
      t[her] = a[i] === b[j]
        ? (t[her + bredde + 1] ?? 0) + 1
        : Math.max(t[her + bredde] ?? 0, t[her + 1] ?? 0);
    }
  }
  return t;
}

/** Alternating equal and changed runs for the part between the common start and end. */
function bolker(a: readonly string[], b: readonly string[]): Bolk[] {
  const t = lcs(a, b);
  const bredde = b.length + 1;
  const ut: Bolk[] = [];
  const endring = (): Endring => {
    const siste = ut[ut.length - 1];
    if (siste && !("lik" in siste)) return siste;
    const ny = { fjernet: "", lagt: "" };
    ut.push(ny);
    return ny;
  };
  let i = 0;
  let j = 0;
  while (i < a.length || j < b.length) {
    if (i < a.length && j < b.length && a[i] === b[j]) {
      const siste = ut[ut.length - 1];
      if (siste && "lik" in siste) siste.lik += a[i];
      else ut.push({ lik: a[i] ?? "" });
      i++;
      j++;
    } else if (j >= b.length || (i < a.length && (t[(i + 1) * bredde + j] ?? 0) >= (t[i * bredde + j + 1] ?? 0))) {
      endring().fjernet += a[i++];
    } else endring().lagt += b[j++];
  }
  return ut;
}

/** «a b» → «c d» reads as one change, not two around a kept space: a run without words joins its neighbours. */
function slaaSammen(inn: readonly Bolk[]): Bolk[] {
  const ut: Bolk[] = [];
  for (const [i, b] of inn.entries()) {
    const forrige = ut[ut.length - 1];
    const neste = inn[i + 1];
    if ("lik" in b && !HAR_ORD.test(b.lik) && forrige && !("lik" in forrige) && neste && !("lik" in neste)
      && (forrige.fjernet || neste.fjernet) && (forrige.lagt || neste.lagt)) {
      forrige.fjernet += b.lik;
      forrige.lagt += b.lik;
    } else if (!("lik" in b) && forrige && !("lik" in forrige)) {
      forrige.fjernet += b.fjernet;
      forrige.lagt += b.lagt;
    } else ut.push({ ...b });
  }
  return ut;
}

const blokker = (gammel: string, ny: string): DiffDel[] => [
  ...(gammel ? [{ slag: "fjernet" as const, tekst: gammel }] : []),
  ...(ny ? [{ slag: "lagt" as const, tekst: ny }] : []),
];

const antallOrd = (d: readonly string[]) => d.filter((x) => HAR_ORD.test(x)).length;

/** The parts of `gammel` → `ny`, removed before added. Two blocks when the text is very long or shares too little. */
export function ordDiff(gammel: string, ny: string): DiffDel[] {
  if (gammel === ny) return gammel ? [{ slag: "lik", tekst: gammel }] : [];
  const a = deler(gammel);
  const b = deler(ny);
  let start = 0;
  while (start < a.length && start < b.length && a[start] === b[start]) start++;
  let slutt = 0;
  while (slutt < a.length - start && slutt < b.length - start
    && a[a.length - 1 - slutt] === b[b.length - 1 - slutt]) slutt++;
  const midtA = a.slice(start, a.length - slutt);
  const midtB = b.slice(start, b.length - slutt);
  if (midtA.length * midtB.length > MAKS_CELLER) return blokker(gammel, ny);

  const lik = (d: readonly string[]): Bolk[] => (d.length ? [{ lik: d.join("") }] : []);
  const alle = slaaSammen([...lik(a.slice(0, start)), ...bolker(midtA, midtB), ...lik(a.slice(a.length - slutt))]);
  const felles = antallOrd(alle.flatMap((x) => ("lik" in x ? deler(x.lik) : [])));
  const endringer = alle.filter((x) => !("lik" in x)).length;
  if (endringer > 1 && felles < MIN_FELLES * antallOrd(b)) return blokker(gammel, ny);
  return alle.flatMap((x) => ("lik" in x ? [{ slag: "lik" as const, tekst: x.lik }] : blokker(x.fjernet, x.lagt)));
}
