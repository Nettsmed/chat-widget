// The token list (docs/bar-contract.md § The token list). `bar.css` reads these and defines none; the app defines
// every one. After the contract row merges, adding or removing a token is a contract change.
export const BAR_TOKENS = [
  "--primary",
  "--primary-strong",
  "--primary-soft",
  "--ink",
  "--ink-muted",
  "--line",
  "--surface",
  "--surface-sunk",
  "--page",
  "--selected",
  "--danger",
  "--font-sans",
  "--font-mono",
  "--radius-control",
  "--radius-block",
  "--radius-pill",
  "--shadow-raised",
] as const;

export type BarToken = (typeof BAR_TOKENS)[number];
