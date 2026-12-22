const STREK = {
  fill: "none", stroke: "currentColor", strokeWidth: 1.8, strokeLinecap: "round", strokeLinejoin: "round",
} as const;

/** A speech bubble: the corner button. */
export const SnakkIkon = () => (
  <svg width="20" height="20" viewBox="0 0 20 20" aria-hidden="true" {...STREK}>
    <path d="M3.5 4.5h13v9h-7l-3.5 3v-3h-2.5z" />
  </svg>
);

/** An arrow round: start over. */
export const ForfraIkon = () => (
  <svg width="18" height="18" viewBox="0 0 18 18" aria-hidden="true" {...STREK}>
    <path d="M14.5 9a5.5 5.5 0 1 1-1.7-4M14.5 2.8V5.6h-2.8" />
  </svg>
);
