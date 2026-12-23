const STREK = {
  fill: "none", stroke: "currentColor", strokeWidth: 1.8, strokeLinecap: "round", strokeLinejoin: "round",
} as const;

/** A speech bubble: the corner button. */
export const SnakkIkon = () => (
  <svg width="20" height="20" viewBox="0 0 20 20" aria-hidden="true" {...STREK}>
    <path d="M3.5 4.5h13v9h-7l-3.5 3v-3h-2.5z" />
  </svg>
);
