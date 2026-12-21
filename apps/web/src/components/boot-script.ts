/**
 * Decides, before first paint, whether the home page's opening plays (components/boot-curtain.tsx):
 * the first full load of the home page in a tab, at its top, unless less motion is asked for.
 * Sets html[data-boot="play"], then "played" once the curtain's own lift has finished, even if
 * React never hydrates. The end is taken from the curtain's animation, not a clock started here:
 * this runs before anything is painted, and on a slow load a clock would end the opening before
 * anyone saw it. "played" keeps the hero's hand-over entrance running (globals.css: "the
 * curtain"), where "done" would restart it. Last resorts, so nothing can hold the page: 3.5 s
 * after the curtain's first animation starts (its first frame, however late that is), or 9 s if
 * it never starts. Plain ES5: it is inlined as is.
 */
const SESSION_KEY = "bw-boot";

export const BOOT_SCRIPT = `(function(){try{var d=document.documentElement;if(location.pathname!=="/"||location.hash||sessionStorage.getItem("${SESSION_KEY}")||matchMedia("(prefers-reduced-motion: reduce)").matches)return;sessionStorage.setItem("${SESSION_KEY}","1");d.dataset.boot="play";var end=function(){if(d.dataset.boot==="play")d.dataset.boot="played"},t=setTimeout(end,9000),go=0;document.addEventListener("animationstart",function(e){if(!go&&e.animationName.indexOf("boot-")===0){go=1;clearTimeout(t);t=setTimeout(end,3500)}},true);document.addEventListener("animationend",function(e){if(e.animationName==="boot-lift")end()},true)}catch(e){}})()`;
