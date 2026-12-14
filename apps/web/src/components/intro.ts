/*
 * The home page's opening (components/plough-art.tsx): the Plough lights up in the sky behind,
 * zooms into the hero as a model in three dimensions, and the sky's stars stream after it, while
 * the page loads what it needs (components/boot.ts); only then do the header and the hero's words
 * come in (globals.css: "the opening").
 *
 * It plays each time the home page loads at its top. A skip (any click, key or scroll), reduced
 * motion, small screens and a page opened part-way down get the page at once: a small style,
 * added to the head, cancels the opening's delays. The opening takes it away again when it plays
 * after a visit in the same tab.
 */

export const INTRO_OFF_ID = "intro-off";
export const INTRO_OFF_CSS =
  "[data-site-header]{animation:none!important}" +
  "[data-hero] .rise-in{animation-delay:calc(min(var(--i,0),8)*70ms)!important}" +
  ".plough-stage{animation:none!important}";

/** Show the page now: no opening, or the end of one. */
export function introOff() {
  if (document.getElementById(INTRO_OFF_ID)) return;
  const s = document.createElement("style");
  s.id = INTRO_OFF_ID;
  s.textContent = INTRO_OFF_CSS;
  document.head.appendChild(s);
}
