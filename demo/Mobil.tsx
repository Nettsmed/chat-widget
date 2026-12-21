// What a real app puts in the bar's mobile slots, faked: a mic, ☰ with recent conversations and their status, and
// «Ny samtale». Not part of the package. The app keeps the conversations by `BarTraad.id`.
import { useRef, useState } from "react";
import type { AiBarHandle, BarTraad } from "../bar";

const nyId = () => `s${Math.random().toString(36).slice(2, 8)}`;
const tom = (): BarTraad => ({ id: nyId(), turer: [] });

/** Conversations by id, the one shown, and which have an ended answer the user has not opened. */
export function useSamtaler() {
  const [alle, settAlle] = useState<readonly BarTraad[]>(() => [tom()]);
  const [vist, settVist] = useState(() => alle[0]!.id!);
  const [apen, settApen] = useState(false);
  const [lest, settLest] = useState<ReadonlySet<string>>(new Set());
  const traad = alle.find((t) => t.id === vist) ?? alle[0]!;
  const siste = (t: BarTraad) => t.turer[t.turer.length - 1];
  const status = (t: BarTraad): string => {
    const s = siste(t);
    if (!s) return "Tom";
    if (s.tilstand === "venter" || s.tilstand === "strommer") return "Jobber";
    if (s.tilstand === "feil") return "Feilet";
    return s.tilstand === "ferdig" && !lest.has(s.id) && !(apen && t.id === vist) ? "Ferdig, ikke lest" : "Samtale";
  };
  const merkLest = () => settLest((f) => new Set([...f, ...(siste(traad) ? [siste(traad)!.id] : [])]));
  return {
    traad, status,
    alle: alle.filter((t) => t.turer.length > 0),
    lagre: (t: BarTraad) => settAlle((f) => [t, ...f.filter((x) => x.id !== t.id)]),
    velg: (id: string) => { merkLest(); settVist(id); },
    ny: () => { const t = tom(); settAlle((f) => [t, ...f]); settVist(t.id!); },
    apenEndret: (a: boolean) => { merkLest(); settApen(a); },
  };
}

const STREK = { fill: "none", stroke: "currentColor", strokeWidth: 1.75, strokeLinecap: "round" } as const;
const Ikon = ({ d }: { d: string }) => (
  <svg width="20" height="20" viewBox="0 0 24 24" aria-hidden="true" {...STREK}><path d={d} /></svg>
);

export const MenyKnapp = ({ antall, onClick }: { antall: number; onClick: () => void }) => (
  <button type="button" className="cw-bar-icon demo-meny" aria-label="Nylige" onClick={onClick}>
    <Ikon d="M4 6h16M4 12h16M4 18h16" />{antall ? <i>{antall}</i> : null}
  </button>
);

export const NyKnapp = ({ onClick }: { onClick: () => void }) => (
  <button type="button" className="cw-bar-icon" aria-label="Ny samtale" onClick={onClick}>
    <Ikon d="M5 12h14M12 5v14" />
  </button>
);

/** «Records» for a moment, then adds the words to the field. */
export function Dikter({ bar }: { bar: React.RefObject<AiBarHandle | null> }) {
  const [tar, settTar] = useState(false);
  const t = useRef(0);
  const trykk = () => {
    if (tar) return;
    settTar(true);
    t.current = window.setTimeout(() => { settTar(false); bar.current?.leggTilTekst("hva haster i dag?"); }, 900);
  };
  return (
    <button type="button" className="cw-bar-icon" aria-label="Dikter" aria-pressed={tar} onClick={trykk}>
      <Ikon d="M12 2a3 3 0 0 0-3 3v7a3 3 0 0 0 6 0V5a3 3 0 0 0-3-3ZM19 10v2a7 7 0 0 1-14 0v-2M12 19v3" />
    </button>
  );
}

type NyligeProps = {
  samtaler: ReturnType<typeof useSamtaler>; bar: React.RefObject<AiBarHandle | null>; lukk: () => void;
};

export const Nylige = ({ samtaler, bar, lukk }: NyligeProps) => (
  <div className="demo-nylige" role="dialog" aria-label="Nylige">
    <b>Nylige</b>
    {samtaler.alle.map((t) => (
      <button key={t.id} type="button" onClick={() => { samtaler.velg(t.id!); lukk(); bar.current?.apne(); }}>
        <span>{t.turer[0]?.sporsmal}</span><small>{samtaler.status(t)}</small>
      </button>
    ))}
    <button type="button" onClick={() => { samtaler.ny(); lukk(); bar.current?.fokuser(); }}>＋ Ny samtale</button>
  </div>
);
