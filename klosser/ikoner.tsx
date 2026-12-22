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
