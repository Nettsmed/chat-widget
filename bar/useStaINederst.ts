// Stay at the bottom while the answer streams; scrolled up, stay put and offer «Nytt svar».
// The rules are the widget's own (src/scrollStickiness.ts), so both surfaces behave the same.
import { useCallback, useEffect, useLayoutEffect, useRef, useState, type RefObject } from "react";
import {
  beginProgrammaticPin, createStickRuntime, distanceFromBottom, endProgrammaticPin, notePointerDelta, notePointerDown,
  notePointerUp, noteWheel, onTranscriptScroll, programmaticPinStep, settleUserGesture, shouldFollowContent,
  shouldShowJumpToLatest, stickForSendOrJump, type ScrollBox, type StickRuntime,
} from "../src/scrollStickiness";

const boks = (el: HTMLElement): ScrollBox =>
  ({ scrollTop: el.scrollTop, scrollHeight: el.scrollHeight, clientHeight: el.clientHeight });

const ramme = (f: () => void) =>
  typeof requestAnimationFrame === "function" ? requestAnimationFrame(f) : setTimeout(f, 16);

export type StaINederst = {
  /** True when newer content sits below the fold and the user scrolled away. */
  visNyttSvar: boolean;
  /** «Nytt svar», or a new question: follow again and jump down. */
  tilBunns: () => void;
};

type Rt = { current: StickRuntime };

/** Jump to the bottom without the jump counting as a user scroll (the widget's two-frame pin). */
function festNederst(el: HTMLElement, rt: Rt) {
  rt.current = beginProgrammaticPin(rt.current);
  el.scrollTop = el.scrollHeight;
  let ventet = 0;
  const steg = () => {
    ventet += 1;
    // The user took over (wheel, drag): stop pinning, never pull the view back down.
    if (!shouldFollowContent(rt.current)) {
      rt.current = endProgrammaticPin(rt.current);
      return;
    }
    const svar = programmaticPinStep(distanceFromBottom(boks(el)), ventet);
    if (svar === "repin") el.scrollTop = el.scrollHeight;
    if (svar === "release") rt.current = endProgrammaticPin(rt.current);
    else ramme(steg);
  };
  ramme(steg);
}

/** Wheel, pointer, touch and scroll on `el` feed the runtime. Returns the cleanup. */
function lyttEtterGester(el: HTMLElement, rt: Rt, sett: (neste: StickRuntime) => void): () => void {
  let y: number | null = null;
  let forrige: ScrollBox | null = null;
  const yAv = (e: PointerEvent | TouchEvent) => ("touches" in e ? (e.touches[0]?.clientY ?? null) : e.clientY);
  // A finger is read from its touch events: the browser cancels its pointer as soon as it starts to scroll.
  const erFinger = (e: Event) => (e as PointerEvent).pointerType === "touch";
  const pa = (e: PointerEvent | TouchEvent) => {
    if (erFinger(e)) return;
    y = yAv(e);
    sett(notePointerDown(rt.current));
    // The stream can replace the element under the finger, and then its end does not bubble to `el`.
    if (e.type === "touchstart") e.target?.addEventListener("touchend", loft, { once: true, passive: true });
  };
  const flytt = (e: PointerEvent | TouchEvent) => {
    if (erFinger(e)) return;
    const ny = yAv(e);
    if (y !== null && ny !== null && rt.current.pointerIsDown) sett(notePointerDelta(rt.current, ny - y));
  };
  const av = (e: Event) => {
    if (erFinger(e)) return;
    y = null;
    sett(settleUserGesture(notePointerUp(rt.current)));
  };
  // `scrollend` is missing in some browsers: a quiet spell after the last wheel or scroll settles the gesture too.
  let stille: ReturnType<typeof setTimeout> | undefined;
  const ferdig = () => { if (!rt.current.pointerIsDown) sett(settleUserGesture(rt.current)); };
  const senere = () => { clearTimeout(stille); stille = setTimeout(ferdig, 200); };
  /** The finger is up, but the scroll may glide on: `scrollend` or a quiet spell settles it. */
  const loft = () => { y = null; sett(notePointerUp(rt.current)); senere(); };
  const hjul = (e: WheelEvent) => { sett(noteWheel(rt.current, e.deltaY)); senere(); };
  const rull = () => {
    const b = boks(el);
    sett(onTranscriptScroll(rt.current, b, forrige));
    forrige = b;
    if (rt.current.userIsScrolling) senere();
  };
  const lyttere: [string, EventListener][] = [
    ["pointerdown", pa as EventListener], ["pointermove", flytt as EventListener], ["pointerup", av],
    ["pointercancel", av], ["touchstart", pa as EventListener], ["touchmove", flytt as EventListener],
    ["touchend", loft], ["touchcancel", loft], ["wheel", hjul as EventListener],
    ["scroll", rull], ["scrollend", ferdig],
  ];
  for (const [navn, f] of lyttere) el.addEventListener(navn, f, { passive: true });
  return () => {
    clearTimeout(stille);
    for (const [navn, f] of lyttere) el.removeEventListener(navn, f);
  };
}

/** Pins `ref` to its bottom whenever `innhold` changes and the user has not scrolled up. */
export function useStaINederst(ref: RefObject<HTMLElement | null>, innhold: unknown): StaINederst {
  const rt = useRef<StickRuntime>(createStickRuntime());
  const [visNyttSvar, settVisNyttSvar] = useState(false);
  const fest = useCallback(() => { if (ref.current) festNederst(ref.current, rt); }, [ref]);

  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    if (shouldFollowContent(rt.current)) fest();
    else settVisNyttSvar(rt.current.stickToBottom ? false : shouldShowJumpToLatest(boks(el)));
  }, [innhold, fest, ref]);

  // The room changes (the keyboard, a taller field): stay at the bottom if it was there, else offer «Nytt svar».
  useEffect(() => {
    const el = ref.current;
    if (!el || typeof ResizeObserver === "undefined") return;
    let hoyde = el.clientHeight;
    const ro = new ResizeObserver(() => {
      if (el.clientHeight === hoyde) return;
      hoyde = el.clientHeight;
      if (shouldFollowContent(rt.current)) fest();
      else if (!rt.current.stickToBottom) settVisNyttSvar(shouldShowJumpToLatest(boks(el)));
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, [fest, ref]);

  useEffect(() => {
    if (!ref.current) return;
    return lyttEtterGester(ref.current, rt, (neste) => {
      rt.current = neste;
      if (neste.stickToBottom) settVisNyttSvar(false);
    });
  }, [ref]);

  const tilBunns = useCallback(() => {
    rt.current = stickForSendOrJump(rt.current);
    settVisNyttSvar(false);
    fest();
  }, [fest]);

  return { visNyttSvar, tilBunns };
}
