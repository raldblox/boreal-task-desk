/*
 * The home page's opening (components/plough-art.tsx, components/night-wheel.ts): the night turns
 * about the pole star, the Plough is traced in it, and the whole sky gathers into the hero, its
 * stars becoming the model's own, while the page loads what it needs (components/boot.ts); then
 * the header and the hero's words come in (globals.css: "the opening").
 *
 * It plays every time the home page loads at its top, on every screen size. A skip (any click,
 * key or scroll), reduced motion and a page opened part-way down get the page at once: a small
 * style, added to the head, cancels the opening's delays. The opening takes it away again when it
 * plays after a visit in the same tab.
 */

export const INTRO_OFF_ID = "intro-off";
export const INTRO_OFF_CSS =
  "[data-site-header]{animation:none!important}" +
  "[data-hero] .rise-in{animation-delay:calc(min(var(--i,0),8)*70ms)!important}" +
  ".plough-stage,.night-hero .sky-stars{animation:none!important}";

/** Show the page now: no opening, or the end of one. */
export function introOff() {
  if (document.getElementById(INTRO_OFF_ID)) return;
  const s = document.createElement("style");
  s.id = INTRO_OFF_ID;
  s.textContent = INTRO_OFF_CSS;
  document.head.appendChild(s);
}
