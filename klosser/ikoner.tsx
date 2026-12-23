// Line icons drawn in `currentColor`, so they take the token colour of their button.
const STREK = {
  fill: "none", stroke: "currentColor", strokeWidth: 1.8, strokeLinecap: "round", strokeLinejoin: "round",
} as const;

export const SendIkon = () => (
  <svg width="16" height="16" viewBox="0 0 16 16" aria-hidden="true" {...STREK}><path d="M8 13V3M4 7l4-4 4 4" /></svg>
);

export const StoppIkon = () => (
  <svg width="12" height="12" viewBox="0 0 12 12" aria-hidden="true">
    <rect width="12" height="12" rx="2" fill="currentColor" />
  </svg>
);

export const PilNedIkon = () => (
  <svg width="14" height="14" viewBox="0 0 16 16" aria-hidden="true" {...STREK}><path d="M8 3v10M13 8l-5 5-5-5" /></svg>
);

export const FerdigIkon = () => (
  <svg width="14" height="14" viewBox="0 0 16 16" aria-hidden="true" {...STREK}><path d="M3 8.5l3.5 3.5L13 4.5" /></svg>
);

export const LukkIkon = () => (
  <svg width="18" height="18" viewBox="0 0 18 18" aria-hidden="true" {...STREK}><path d="M14 4 4 14M4 4l10 10" /></svg>
);

export const GnistIkon = () => (
  <svg width="18" height="18" viewBox="0 0 24 24" aria-hidden="true" {...STREK}>
    <path d="M12 3l1.9 5.6L19.5 10.5l-5.6 1.9L12 18l-1.9-5.6L4.5 10.5l5.6-1.9z" />
  </svg>
);

export const OppIkon = () => (
  <svg width="14" height="14" viewBox="0 0 16 16" aria-hidden="true" {...STREK}><path d="M3 10l5-5 5 5" /></svg>
);

/** The ✕ of a chip: smaller than the sheet's own. */
export const SmaaLukkIkon = () => (
  <svg width="10" height="10" viewBox="0 0 10 10" aria-hidden="true" {...STREK}><path d="M8 2 2 8M2 2l6 6" /></svg>
);

/** An arrow round: start over. */
export const ForfraIkon = () => (
  <svg width="18" height="18" viewBox="0 0 18 18" aria-hidden="true" {...STREK}>
    <path d="M14.5 9a5.5 5.5 0 1 1-1.7-4M14.5 2.8V5.6h-2.8" />
  </svg>
);

/** Two arrows away from each other, or towards: more or less of the conversation. */
export const HoydeIkon = ({ stor }: { stor: boolean }) => (
  <svg width="16" height="16" viewBox="0 0 16 16" aria-hidden="true" {...STREK}>
    <path d={stor ? "M4.5 2 8 5.5 11.5 2M4.5 14 8 10.5l3.5 3.5" : "M4.5 5.5 8 2l3.5 3.5M4.5 10.5 8 14l3.5-3.5"} />
  </svg>
);

/** An arrow out of a frame: the conversation on its own page. */
export const EgenSideIkon = () => (
  <svg width="16" height="16" viewBox="0 0 16 16" aria-hidden="true" {...STREK}>
    <path d="M9.5 2.5h4v4M13.5 2.5 8 8M7 3.5H3.5a1 1 0 0 0-1 1v8a1 1 0 0 0 1 1h8a1 1 0 0 0 1-1V9" />
  </svg>
);

/** A clock that runs backwards: earlier conversations. */
export const HistorikkIkon = () => (
  <svg width="18" height="18" viewBox="0 0 18 18" aria-hidden="true" {...STREK}>
    <path d="M3.4 6.2A6.3 6.3 0 1 1 2.7 9M3 2.8v3.6h3.6M9 5.6V9l2.4 1.6" />
  </svg>
);

/** A plus: a new conversation. */
export const NyIkon = () => (
  <svg width="16" height="16" viewBox="0 0 16 16" aria-hidden="true" {...STREK}><path d="M8 3v10M3 8h10" /></svg>
);

export const SlettIkon = () => (
  <svg width="16" height="16" viewBox="0 0 16 16" aria-hidden="true" {...STREK}>
    <path d="M3 4.5h10M6.5 4.5V3h3v1.5M4.5 4.5l.5 8.5h6l.5-8.5M7 7v3.5M9 7v3.5" />
  </svg>
);
