// An answer as a screen reader should say it: the words without the markdown around them. The answer on the screen is
// drawn from the text itself and is not touched. Line by line and with bounded patterns, so a long answer costs nothing.

const TABELLSKILLE = /^\s*\|?\s*:?-{2,}:?\s*(\|\s*:?-{2,}:?\s*)*\|?\s*$/;
const KODEGJERDE = /^\s*(```|~~~)/;

function linje(l: string): string {
  const uten = l.replace(/^\s*(?:#{1,6}|>|[-*+])\s+/, "").trim();
  if (!uten.startsWith("|")) return uten;
  return uten.replace(/^\|/, "").replace(/\|$/, "").split("|").map((c) => c.trim()).filter(Boolean).join(", ");
}

const ord = (t: string) => t
  .replace(/!?\[([^\]\n]{0,500})\]\([^)\s]{0,2000}\)/g, "$1")
  .replace(/(\*\*|__|~~)(?=\S)([^\n]{1,2000}?)\1/g, "$2")
  .replace(/(^|[^\w*])\*(?=[^\s*])([^*\n]{1,2000})\*(?!\w)/gm, "$1$2")
  .replace(/`([^`\n]{1,2000})`/g, "$1");

export function opplest(markdown: string): string {
  let iKode = false;
  const ut: string[] = [];
  for (const l of markdown.split("\n")) {
    if (KODEGJERDE.test(l)) { iKode = !iKode; continue; }
    if (iKode) { ut.push(l); continue; }
    if (l.includes("-") && TABELLSKILLE.test(l)) continue;
    ut.push(ord(linje(l)));
  }
  return ut.join("\n").trim();
}
