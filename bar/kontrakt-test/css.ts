// CSS rules of the bar contract, as pure functions over CSS text. Every finding reads «line: text».

const blank = (s: string) => s.replace(/[^\n]/g, " ");

/** CSS with comments blanked; line numbers are kept. */
export const utenKommentarer = (css: string) => css.replace(/\/\*[\s\S]*?\*\//g, blank);

type Linje = { n: number; tekst: string };
const linjer = (css: string): Linje[] => utenKommentarer(css).split("\n").map((tekst, i) => ({ n: i + 1, tekst }));
const vis = (l: Linje, hva: string) => `${l.n}: ${hva}: ${l.tekst.trim().slice(0, 100)}`;

// A custom-property declaration: after `{`, `;` or at a line start (`.a--b:hover` is not one).
const DEKLARASJON = /(^|[{;])\s*--[\w-]+\s*:/;
const HEX = /(?<=[:\s,(])#[0-9a-fA-F]{3,8}\b/;
const FARGEFUNKSJON = /\b(rgba?|hsla?|oklch|oklab|lab|lch|hwb|color)\(|gradient\(/;
const NAVN = "white|black|red|green|blue|gray|grey|orange|yellow|purple|pink|brown|cyan|magenta|navy|teal|silver";
const NAVNEFARGE = new RegExp(
  `(color|background|border|fill|stroke|outline|shadow)[\\w-]*\\s*:[^;]*\\b(${NAVN})\\b`, "i");
const FONT = /(^|[{;\s])font(-family)?\s*:\s*([^;}]*)/;
const RADIUS = /(^|[{;\s])border(-[a-z]+)*-radius\s*:\s*([^;}]*)/;
const BARE_TOKEN = /^var\(--[\w-]+\)$/;

/** Each `var(...)`: its token and whether it carries a fallback. */
const varer = (tekst: string) =>
  [...tekst.matchAll(/var\(\s*(--[\w-]+)\s*(,)?/g)].map((m) => ({ token: m[1] ?? "", fallback: m[2] === "," }));

/** `color-mix()` mixes only tokens and `transparent`. */
function blandingFeil(tekst: string): boolean {
  return [...tekst.matchAll(/color-mix\(\s*in\s+[\w-]+\s*,([^;]*)\)/g)].some((m) =>
    (m[1] ?? "").split(",").some((arg) => {
      const farge = arg.trim().replace(/\s+\d+(\.\d+)?%$/, "");
      return farge !== "transparent" && !BARE_TOKEN.test(farge);
    }));
}

function linjeFeil(l: Linje, tokens: readonly string[]): string[] {
  const t = l.tekst;
  const feil: string[] = [];
  if (DEKLARASJON.test(t)) feil.push(vis(l, "defines a custom property"));
  if (HEX.test(t) || FARGEFUNKSJON.test(t.replace(/color-mix\(/g, "")) || NAVNEFARGE.test(t)) {
    feil.push(vis(l, "literal colour"));
  }
  if (blandingFeil(t)) feil.push(vis(l, "color-mix of something other than a token and transparent"));
  for (const v of varer(t)) {
    if (!tokens.includes(v.token)) feil.push(vis(l, `token outside the list (${v.token})`));
    if (v.fallback) feil.push(vis(l, `fallback in var(${v.token}, …)`));
  }
  const font = FONT.exec(t)?.[3]?.trim();
  if (font !== undefined && !/^(var\(--[\w-]+\)|inherit)$/.test(font)) feil.push(vis(l, "literal font"));
  const radius = RADIUS.exec(t)?.[3]?.trim();
  if (radius !== undefined && !/^(var\(--[\w-]+\)|0|inherit)$/.test(radius)) feil.push(vis(l, "literal radius"));
  return feil;
}

/** Everything in `css` that breaks the bar's token rules. Empty means the file keeps the contract. */
export function cssBrudd(css: string, tokens: readonly string[]): string[] {
  return linjer(css).flatMap((l) => linjeFeil(l, tokens));
}

/** The custom properties `css` declares. */
export function definerteTokens(css: string): Set<string> {
  return new Set([...utenKommentarer(css).matchAll(/(?:^|[{;])\s*(--[\w-]+)\s*:/gm)].map((m) => m[1] ?? ""));
}
