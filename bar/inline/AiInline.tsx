"use client";
// AI on marked text, for any editor: a pill, a card with the app's actions, the answer as removed and added text, and
// an undo line. The app gives the marked text and where it stands, the stream, and the function that writes to the
// document. The card never writes itself (docs/bar-contract.md § The inline card).
import {
  useEffect, useImperativeHandle, useLayoutEffect, useMemo, useRef, useState, type ReactNode, type Ref, type RefObject,
} from "react";
import { useErMobil } from "../../klosser/useErMobil";
import { Kort } from "./Kort";
import { STANDARD_INLINE_TEKSTER, type InlineTekster } from "./tekster";
import type {
  AiInlineHandle, InlineEkstra, InlineForslag, InlineHandling, InlineMarkering, InlineSend, InlineSlag,
  InlineUtfall,
} from "./types";
import { useAngrelinje, type Angrelinje } from "./useAngrelinje";
import { useHoldtTast } from "./useHoldtTast";
import { useInlineOkt, type InlineOkt } from "./useInlineOkt";
import { plasserKort, plasserPille, synligDel, usePlassering, visFeltet, visKortet } from "./usePlassering";
import { Valgliste } from "./Valgliste";

export type InlineApenInfo<M> = {
  markering: InlineMarkering<M>;
  /**
   * On close: the focus was in the card, so the app should give it back to the editor. Never on a phone (touch, and
   * under `mobilBredde`), where that opens the keyboard and moves the page.
   */
  fokus: boolean;
};

export type AiInlineProps<M> = {
  /** The marked text now, or `null`. The open card keeps the one it opened on. */
  markering: InlineMarkering<M> | null;
  handlinger: readonly InlineHandling[];
  send: InlineSend<M>;
  /** Writes the suggestion to the document. Called only when the user accepts. */
  godta: (forslag: InlineForslag<M>) => InlineUtfall | Promise<InlineUtfall>;
  /** The app's own buttons on a finished answer. */
  ekstra?: readonly InlineEkstra<M>[];
  /** How a text reads without its formatting (markdown → plain). For showing only; `godta` gets the text as it came. */
  renTekst?: (tekst: string) => string;
  /** What an answer to the free field is. `forklaring` for a reader, who has no text to change. Default `endring`. */
  friSlag?: InlineSlag;
  /** Draws an explanation in place of plain text: markdown, and links to where it stands. */
  tegnForklaring?: (tekst: string) => ReactNode;
  /** False: no free instruction field. Default true. */
  friInstruks?: boolean;
  /**
   * px at the foot of the window that the app's own bar covers, measured by the app. The pill stays above them when it
   * can, and never moves onto the marked text or the phone's menu for it. Default 0: no change.
   */
  bunnOpptatt?: number;
  /** False: no pill, for an app that opens the card from its own toolbar with `ref.apne()`. Default true. */
  visPille?: boolean;
  /** False: the card binds no `document` key (⌘J/Ctrl+J), and the pill shows none. Default true. */
  snarveier?: boolean;
  /** The card opened (also when it moves to a new marked text), or closed. */
  onApenEndret?: (apen: boolean, info: InlineApenInfo<M>) => void;
  tekster?: Partial<InlineTekster>;
  /** Below this width (px) the pill sits under the text and the card does not open the keyboard. Default 760. */
  mobilBredde?: number;
  className?: string;
  ref?: Ref<AiInlineHandle<M>>;
};

const PILLE_VENTER_MS = 150;
const SKRIVEFELT = "input, textarea, select, iframe, [contenteditable]:not([contenteditable='false'])";
/** What a user scrolls with: wheel, finger, keys, the scrollbar. */
const GESTER = ["wheel", "touchmove", "keydown", "pointerdown"] as const;

/**
 * Touch: the keyboard is on the screen, and the selection has a menu of its own. Apart from the width: a narrow window
 * can have a mouse, and a phone on its side is wide.
 */
const erTouch = () => typeof matchMedia === "function" && matchMedia("(pointer: coarse)").matches;

/** The bar's sheet is open (it locks the page): what the card does to the focus or the page would happen behind it. */
const arkApent = () => document.querySelector("[data-cw-bar-las]") !== null;

type Punkt = { clientX: number; clientY: number };
/** The finger was lifted where it came down. */
const stoStille = (a: Punkt | null | undefined, b: Punkt | null | undefined) =>
  !a || !b || Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY) <= 20;

/** True once the marked text has stood still, so the pill does not follow a selection being dragged. */
function useRo(nokkel: string | null): boolean {
  const [rolig, settRolig] = useState<string | null>(null);
  useEffect(() => {
    if (nokkel === null) return settRolig(null);
    const t = setTimeout(() => settRolig(nokkel), PILLE_VENTER_MS);
    return () => clearTimeout(t);
  }, [nokkel]);
  return nokkel !== null && rolig === nokkel;
}

/** The user writes in another field, so the page is theirs to place. A focused button or dialog is no such field. */
function skriverAnnetSted(kort: HTMLElement | null): boolean {
  let naa = document.activeElement;
  while (naa?.shadowRoot?.activeElement) naa = naa.shadowRoot.activeElement;
  if (!naa || kort?.contains(naa)) return false;
  // A closed web component hides what in it has the focus: taken for a field.
  return naa.matches(SKRIVEFELT) || (naa.localName.includes("-") && !naa.shadowRoot);
}

/** Follows the user's gestures: is the card still in view after them, and when did they last scroll the page? */
function useBrukerensRull(
  apent: boolean, kortRef: RefObject<HTMLElement | null>, synlig: RefObject<boolean>, bruker: RefObject<boolean>,
  rullet: RefObject<number>,
) {
  useEffect(() => {
    if (!apent) return;
    let ruller = false;
    const les = (e: Event) => {
      if (ruller && !kortRef.current?.contains(e.target as Node)) rullet.current = Date.now(); // not in the answer
      const r = kortRef.current?.getBoundingClientRect();
      const { topp, bunn } = synligDel();
      if (r) synlig.current = !bruker.current || (r.top >= topp && r.bottom <= bunn + 1);
    };
    const merk = (e: Event) => {
      bruker.current = true;
      ruller = e.type === "wheel" || e.type === "touchmove";
    };
    document.addEventListener("scroll", les, { capture: true, passive: true });
    for (const g of GESTER) document.addEventListener(g, merk, { capture: true, passive: true });
    return () => {
      document.removeEventListener("scroll", les, { capture: true });
      for (const g of GESTER) document.removeEventListener(g, merk, { capture: true });
    };
  }, [apent, kortRef, synlig, bruker, rullet]);
}

/** Focus and view per phase. The focus is taken when the user opens or starts, and never from another field later. */
function useFokus<M>(
  okt: InlineOkt<M> | null, mobil: boolean, kortRef: RefObject<HTMLElement | null>,
  feltRef: RefObject<HTMLInputElement | null>,
) {
  const fase = okt?.fase;
  const mobilRef = useRef(mobil);
  mobilRef.current = mobil;
  const startet = okt?.bestilling;
  // Once the user has scrolled the card out of view, the page is never pulled back to it. Only after a gesture: the
  // card's own smooth scroll also passes places where the card is not in view.
  const synlig = useRef(true);
  const bruker = useRef(false);
  const rullet = useRef(0); // when the user last scrolled the page
  useLayoutEffect(() => {
    const kort = kortRef.current;
    // Behind an open sheet the card takes no focus and moves no page: Enter would accept what nobody sees.
    if (!fase || !kort || arkApent()) return;
    const naa = document.activeElement;
    const ledig = !naa || naa === document.body || (kort.contains(naa) && naa !== kort);
    if (fase === "liste" && !mobilRef.current && !erTouch()) {
      (feltRef.current ?? kort.querySelector<HTMLElement>("[data-valg]"))?.focus({ preventScroll: true });
    } else if (fase === "liste" || fase === "skriver" || ledig) kort.focus({ preventScroll: true });
    if (fase === "liste" || fase === "skriver") {
      synlig.current = true;
      bruker.current = false;
      // The document's selection keeps the phone's own menu (Copy, Paste) up, over the card. The app marks the text.
      if (erTouch()) getSelection()?.removeAllRanges();
    }
    if (synlig.current && !skriverAnnetSted(kort)) visKortet(kort);
  }, [okt?.nr, fase, startet, kortRef, feltRef]);
  useTastatur(fase !== undefined && erTouch(), kortRef, synlig, rullet);

  useBrukerensRull(fase !== undefined, kortRef, synlig, bruker, rullet);
  // A growing answer, or an error line under it, stays in view while the card was in view before it grew.
  useLayoutEffect(() => {
    if ((fase !== "skriver" && !okt?.brukFeil) || arkApent()) return;
    if (synlig.current && !skriverAnnetSted(kortRef.current)) visKortet(kortRef.current);
  }, [fase, okt?.tekst, okt?.statuser, okt?.brukFeil, kortRef]);
}

function lytt(mal: EventTarget, typer: string[], hor: (e: Event) => void): () => void {
  for (const t of typer) mal.addEventListener(t, hor, { capture: true, passive: true });
  return () => { for (const t of typer) mal.removeEventListener(t, hor, { capture: true }); };
}

const knepet = (vv: VisualViewport) => Math.abs(vv.scale - 1) >= 0.01;

/** The field being typed in when the keyboard is `oppe`, else the whole card if the user has not left it. */
function visIgjen(kort: HTMLElement | null, oppe: boolean, synlig: boolean) {
  if (skriverAnnetSted(kort)) return;
  const felt = document.activeElement?.closest(".cw-inline-composer");
  if (felt && oppe) visFeltet(felt);
  else if (!felt && synlig) visKortet(kort);
}

/** The phone's keyboard came up or went down: the card's field, or the whole card, back into view. Touch only. */
function useTastatur(
  apen: boolean, kortRef: RefObject<HTMLElement | null>, synlig: RefObject<boolean>, rullet: RefObject<number>,
) {
  useEffect(() => {
    const vv = window.visualViewport;
    if (!apen || !vv) return;
    let { width: bredde, height: forrige } = vv;
    let [full, ramme, skrevetTil, tastatur, stor] = [forrige, 0, 0, false, false];
    const endret = () => {
      if (knepet(vv)) return;
      stor ||= vv.width !== bredde || Math.abs(vv.height - forrige) > 100;
      if (vv.width !== bredde) [bredde, full, forrige] = [vv.width, vv.height, vv.height]; // turned: no keyboard
      const krympet = vv.height < forrige;
      [forrige, full] = [vv.height, Math.max(full, vv.height)];
      // The browser's own bar takes less than a keyboard, and then the user may have scrolled away.
      tastatur ||= krympet && full - vv.height > 100;
      senere();
    };
    // Safari on iOS 27 can move the page while the user types, or a moment after, and «Send» then lies in the strip
    // its bar takes, where no tap reaches the page.
    const feltetFram = () => {
      tastatur = true;
      senere();
    };
    const skrevet = (e: Event) => {
      if (knepet(vv) || full - vv.height <= 100 || !kortRef.current?.contains(e.target as Node)) return;
      skrevetTil = Date.now() + 1000;
      feltetFram();
    };
    const flyttet = () => { if (Date.now() <= skrevetTil && !knepet(vv)) feltetFram(); };
    const senere = () => {
      cancelAnimationFrame(ramme);
      // After `usePlassering`, which puts the card at the text in the next frame.
      ramme = requestAnimationFrame(() => { ramme = requestAnimationFrame(vis); });
    };
    const vis = () => {
      // Safari's bar comes and goes in the user's own scroll: the page is then theirs.
      visIgjen(kortRef.current, tastatur, synlig.current && (stor || Date.now() - rullet.current > 500));
      tastatur = stor = false;
    };
    const av = [
      lytt(vv, ["resize"], endret), lytt(vv, ["scroll"], flyttet), lytt(document, ["input"], skrevet),
      lytt(document, ["scroll"], flyttet), lytt(document, ["wheel", "touchmove"], () => { skrevetTil = 0; }),
    ];
    return () => {
      cancelAnimationFrame(ramme);
      for (const f of av) f();
    };
  }, [apen, kortRef, synlig, rullet]);
}

/** With several cards on the page, the key belongs to the one whose parent is the innermost around the focus. */
function erAnnenEditor(rot: HTMLElement | null, mal: Element): boolean {
  const min = rot?.parentElement;
  return [...document.querySelectorAll(".cw-inline")].some((r) => {
    const annen = r.parentElement;
    return annen !== min && !!annen?.contains(mal) && (!min?.contains(mal) || min.contains(annen));
  });
}

/** ⌘J / Ctrl+J opens the card on marked text, before the editor or the bar sees the key. Pressed again it closes. */
function useSnarvei(aktiv: boolean, trykk: () => boolean, rotRef: RefObject<HTMLElement | null>) {
  const siste = useRef(trykk);
  siste.current = trykk;
  useEffect(() => {
    if (!aktiv) return;
    const tast = (e: KeyboardEvent) => {
      if (e.isComposing || !(e.metaKey || e.ctrlKey) || e.altKey || e.shiftKey || e.key.toLowerCase() !== "j") return;
      if (arkApent()) return; // the sheet has the page: the bar's own ⌘J answers
      const mal = e.target instanceof Element ? e.target : null;
      // The card answers its own keys, and in the bar's field ⌘J is the bar's.
      if (mal && (rotRef.current?.contains(mal) || mal.closest(".cw-bar") || erAnnenEditor(rotRef.current, mal))) return;
      if (!e.repeat && !siste.current()) return;
      e.preventDefault();
      e.stopImmediatePropagation(); // another card listens on `document` too
    };
    document.addEventListener("keydown", tast, true);
    return () => document.removeEventListener("keydown", tast, true);
  }, [aktiv, rotRef]);
}

/** A press outside closes the list. A running or finished answer stands until the user or the app closes it. */
function useTrykkUtenfor(aktiv: boolean, rotRef: RefObject<HTMLElement | null>, utenfor: () => void) {
  const siste = useRef(utenfor);
  siste.current = utenfor;
  useEffect(() => {
    if (!aktiv) return;
    // A finger may be about to scroll, and what is typed must stand: it counts when it is lifted.
    let finger: PointerEvent | null = null;
    const trykk = (e: PointerEvent) => {
      finger = null;
      if (!(e.target instanceof Node) || rotRef.current?.contains(e.target)) return;
      if (e.pointerType === "touch") finger = e;
      else siste.current();
    };
    const loftet = (e: PointerEvent) => {
      if (finger && stoStille(finger, e)) siste.current();
      finger = null;
    };
    const avbrutt = () => { finger = null; }; // the browser took it for a scroll
    document.addEventListener("pointerdown", trykk, true);
    document.addEventListener("pointerup", loftet, true);
    document.addEventListener("pointercancel", avbrutt, true);
    return () => {
      document.removeEventListener("pointerdown", trykk, true);
      document.removeEventListener("pointerup", loftet, true);
      document.removeEventListener("pointercancel", avbrutt, true);
    };
  }, [aktiv, rotRef]);
}

function Linje({ linje, tekster }: { linje: Angrelinje; tekster: InlineTekster }) {
  const t = linje.tilstand;
  const ref = useRef<HTMLDivElement>(null);
  const vises = t !== null;
  // `position: fixed` follows the layout, not what shows: iOS pans the page under it when the keyboard is up.
  useLayoutEffect(() => {
    const vv = window.visualViewport;
    if (!vises || !vv) return;
    const flytt = () => {
      if (ref.current) ref.current.style.marginTop = Math.abs(vv.scale - 1) < 0.01 ? `${vv.offsetTop}px` : "";
    };
    flytt();
    vv.addEventListener("resize", flytt);
    vv.addEventListener("scroll", flytt);
    return () => {
      vv.removeEventListener("resize", flytt);
      vv.removeEventListener("scroll", flytt);
    };
  }, [vises]);
  return (
    <div ref={ref} className="cw-inline-linje" role="status" data-feil={t?.feil ? "true" : undefined} hidden={!t}>
      {t ? <span>{t.melding}</span> : null}
      {t?.angre ? (
        <>
          <button type="button" onClick={linje.angre}>{tekster.angre}</button>
          <small aria-hidden="true">{t.igjen} s</small>
        </>
      ) : null}
    </div>
  );
}

export function AiInline<M>(p: AiInlineProps<M>) {
  const tekster = { ...STANDARD_INLINE_TEKSTER, ...p.tekster };
  const mobil = useErMobil(p.mobilBredde ?? 760);
  const rotRef = useRef<HTMLDivElement>(null);
  const kortRef = useRef<HTMLDivElement>(null);
  const pilleRef = useRef<HTMLButtonElement>(null);
  const pilleFinger = useRef<Punkt | null>(null);
  const feltRef = useRef<HTMLInputElement>(null);
  // A press outside gives the focus to what was pressed, so the app must not take it back.
  const trykketUtenfor = useRef(false);
  const linje = useAngrelinje(tekster);
  useHoldtTast(kortRef);
  const styring = useInlineOkt<M>({
    handlinger: p.handlinger, send: p.send, godta: p.godta, tekster, linje, friSlag: p.friSlag,
    onEndret: (apen, markering) => p.onApenEndret?.(apen, {
      markering,
      fokus: !apen && !erTouch() && !trykketUtenfor.current
        && !!kortRef.current?.contains(document.activeElement),
    }),
  });
  const { okt } = styring;

  const apne = (m: InlineMarkering<M> | null = p.markering) => {
    if (m) styring.apne(m);
    return m !== null;
  };
  const siste = useRef(apne);
  siste.current = apne;
  const { start, lukk, fjernAngre } = styring;
  useImperativeHandle(p.ref, () => ({
    apne: (m) => siste.current(m),
    start: (s, m) => {
      const ok = siste.current(m);
      if (ok) start(s);
      return ok;
    },
    lukk,
    fjernAngre,
  }), [start, lukk, fjernAngre]);

  const markert = p.markering?.tekst.trim() ? p.markering : null;
  const visPille = useRo(markert && !okt && p.visPille !== false ? markert.tekst : null);
  usePlassering(rotRef, kortRef, okt?.markering.anker ?? null, plasserKort, `${okt?.nr}`);
  // A new `markering` or a new `bunnOpptatt` places the pill again: the same words can be marked another place.
  const pilleNaar = useMemo(() => ({}), [markert, p.bunnOpptatt]);
  const pilleAnker = visPille && markert ? markert.anker : null;
  usePlassering(rotRef, pilleRef, pilleAnker, plasserPille(mobil || erTouch(), p.bunnOpptatt), pilleNaar);
  useFokus(okt, mobil, kortRef, feltRef);
  useTrykkUtenfor(okt?.fase === "liste", rotRef, () => {
    trykketUtenfor.current = true;
    lukk();
    trykketUtenfor.current = false;
  });
  const snarveier = p.snarveier !== false;
  useSnarvei(snarveier, () => {
    if (!markert) return false;
    if (!okt) apne(markert);
    else if (!okt.opptatt) lukk();
    return true;
  }, rotRef);

  const visTaster = !mobil;
  return (
    <div ref={rotRef} className={["cw-inline", p.className].filter(Boolean).join(" ")}
      data-flate={mobil ? "mobil" : "desktop"}>
      {visPille ? (
        // The press must not take the selection from the editor: not the mouse's, and not the tap's.
        <button ref={pilleRef} type="button" className="cw-inline-pille" onMouseDown={(e) => e.preventDefault()}
          onTouchStart={(e) => { pilleFinger.current = e.changedTouches?.[0] ?? null; }}
          onTouchEnd={(e) => {
            if (!e.cancelable || !stoStille(pilleFinger.current, e.changedTouches?.[0])) return;
            e.preventDefault();
            apne();
          }} onClick={() => apne()}>
          {tekster.pille} {snarveier && visTaster ? <kbd className="cw-inline-tast" aria-hidden="true">⌘J</kbd> : null}
        </button>
      ) : null}
      {okt ? (
        <Kort key={okt.nr} kortRef={kortRef} okt={okt} styring={styring} ekstra={p.ekstra ?? []}
          renTekst={p.renTekst ?? ((t) => t)} tegnForklaring={p.tegnForklaring} tekster={tekster} visTaster={visTaster}
          liste={(
            <Valgliste handlinger={p.handlinger} friInstruks={p.friInstruks !== false} tekster={tekster}
              merke={okt.markering.tekst.trim() ? tekster.markert : tekster.vedMarkoren} feltRef={feltRef}
              start={start} lukk={lukk} />
          )} />
      ) : null}
      <Linje linje={linje} tekster={tekster} />
    </div>
  );
}
