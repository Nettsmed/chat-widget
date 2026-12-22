"use client";
// The page behind the open sheet stands still. `overflow: hidden` on the page is not enough on iOS, so a touch that
// has nothing to scroll in the sheet is stopped as well.
import { useLayoutEffect, type RefObject } from "react";
import { fokuserFelt } from "./fokus";
import { lasRetning } from "./sveip";

const RULLER = /auto|scroll/;

/** True when something between `mal` and `ark` can scroll, so the touch is that element's. */
function kanRulle(mal: Element, ark: HTMLElement): boolean {
  for (let el: Element | null = mal; el && el !== ark; el = el.parentElement) {
    if (el.scrollTop > 0) return true;
    const stil = getComputedStyle(el);
    if (el.scrollHeight > el.clientHeight && RULLER.test(stil.overflowY)) return true;
    if (el.scrollWidth > el.clientWidth && RULLER.test(stil.overflowX)) return true;
  }
  return false;
}

/**
 * The element whose `overflow` the window uses: `<html>`, or `<body>` when `<html>` has none. Locking the other one
 * would make `<body>` a scroll container of its own, and the page would jump to its top.
 */
function sideRuller(): HTMLElement {
  const rot = document.documentElement;
  const { overflow } = getComputedStyle(rot);
  return overflow && overflow !== "visible" ? rot : document.body;
}

/**
 * iOS scrolls the page to the caret when the keyboard comes up again, whatever `overflow` says: put it back. A phone
 * that turns has one place for each width: iOS moves the page as it turns, and moves it as far the other way when it
 * turns back. After a new path (the app navigated) the page moves freely, since a router may scroll late or in steps,
 * and the next touch holds it again: the keyboard comes after one. A new query or hash is the same page, as an app
 * writes its filters there.
 */
function holdPlass(): () => void {
  const plasser = new Map<number, [x: number, y: number]>();
  let [sti, fri] = [location.pathname, false];
  const hold = () => {
    if (location.pathname !== sti) [sti, fri] = [location.pathname, true];
    if (fri) plasser.clear();
    const bredde = document.documentElement.clientWidth;
    const [left, top] = plasser.get(bredde) ?? [window.scrollX, window.scrollY];
    plasser.set(bredde, [left, top]);
    if (window.scrollX !== left || window.scrollY !== top) window.scrollTo({ left, top, behavior: "instant" });
  };
  hold();
  const beror = () => { hold(); fri = false; };
  window.addEventListener("scroll", hold);
  window.addEventListener("resize", hold);
  window.addEventListener("touchstart", beror, { capture: true, passive: true });
  return () => {
    window.removeEventListener("scroll", hold);
    window.removeEventListener("resize", hold);
    window.removeEventListener("touchstart", beror, { capture: true });
    hold();
  };
}

/** The sheets that hold the lock now, and the element it sits on (the one the first of them chose). */
const las: { side: HTMLElement | null; antall: number } = { side: null, antall: 0 };

/**
 * Stops the window from scrolling, with a rule in bar.css. An attribute and not an inline style: app dialogs save and
 * restore the inline `overflow`, and would keep the sheet's lock after it closed. Two sheets can be open at once: the
 * lock goes when the last of them lets go, and each keeps the page where it was.
 */
function lasVindu(): () => void {
  if (las.antall === 0) {
    las.side = sideRuller();
    las.side.setAttribute("data-cw-bar-las", "");
  }
  las.antall += 1;
  const slippPlass = holdPlass();
  let sluppet = false;
  return () => {
    if (sluppet) return;
    sluppet = true;
    slippPlass(); // before the lock goes: a scrollbar that comes back changes the width
    las.antall -= 1;
    if (las.antall > 0) return;
    las.side?.removeAttribute("data-cw-bar-las");
    las.side = null;
  };
}

/** Fields the keyboard comes up for. Other inputs (a checkbox, a date) need the click of their tap. */
const SKRIVEFELT = "textarea, input:not([type]), "
  + ["text", "search", "email", "url", "tel", "password", "number"].map((t) => `input[type='${t}']`).join(", ");

/**
 * A tap in a field focuses it from here, because iOS scrolls the page to a field it focuses itself. The browser then
 * sends no click, so the field gets it from here too.
 */
function fokuserUtenRulling(ark: HTMLElement): () => void {
  let start: Touch | null = null;
  const ned = (e: TouchEvent) => { start = e.touches.length === 1 ? e.touches[0]! : null; };
  const flytt = (e: TouchEvent) => {
    const t = e.touches[0];
    if (start && t && lasRetning(t.clientX - start.clientX, t.clientY - start.clientY) !== "vent") start = null;
  };
  const opp = (e: TouchEvent) => {
    const felt = (e.target as Element).closest<HTMLTextAreaElement | HTMLInputElement>(SKRIVEFELT);
    if (!felt || !start || !ark.contains(felt) || felt === document.activeElement) return;
    if (felt.disabled || felt.readOnly || !e.cancelable || e.defaultPrevented) return;
    e.preventDefault();
    fokuserFelt(felt, { preventScroll: true });
    felt.click();
  };
  ark.addEventListener("touchstart", ned, { passive: true });
  ark.addEventListener("touchmove", flytt, { passive: true });
  // On the window: after React's handlers, so a tap the app has taken itself is known.
  window.addEventListener("touchend", opp, { passive: false });
  return () => {
    ark.removeEventListener("touchstart", ned);
    ark.removeEventListener("touchmove", flytt);
    window.removeEventListener("touchend", opp);
  };
}

/** Locks the page while the sheet is mounted, and holds its place. Two fingers (zoom) are left alone. */
export function useSideLas(ark: RefObject<HTMLElement | null>) {
  // A layout effect: its cleanup runs before the layout effects of the same commit, so a card opened in the handler
  // that closes the sheet (AiInline) no longer sees the lock.
  useLayoutEffect(() => {
    const el = ark.current;
    if (!el) return;
    const losVindu = lasVindu();
    const slippFelt = fokuserUtenRulling(el);
    const stopp = (e: TouchEvent) => {
      if (e.touches.length === 1 && e.cancelable && !kanRulle(e.target as Element, el)) e.preventDefault();
    };
    el.addEventListener("touchmove", stopp, { passive: false });
    return () => {
      losVindu();
      slippFelt();
      el.removeEventListener("touchmove", stopp);
    };
  }, [ark]);
}
