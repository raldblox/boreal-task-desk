/**
 * Decides, before first paint, whether the home page's opening plays (components/boot-curtain.tsx):
 * the first full load of the home page in a tab, at its top, unless less motion is asked for.
 * Sets html[data-boot="play"], and "done" after the opening's 2.4 seconds even if React never
 * hydrates, so nothing can hold the page. Plain ES5: it is inlined as is.
 */
const SESSION_KEY = "bw-boot";

export const BOOT_SCRIPT = `(function(){try{var d=document.documentElement;if(location.pathname!=="/"||location.hash||sessionStorage.getItem("${SESSION_KEY}")||matchMedia("(prefers-reduced-motion: reduce)").matches)return;sessionStorage.setItem("${SESSION_KEY}","1");d.dataset.boot="play";setTimeout(function(){if(d.dataset.boot==="play")d.dataset.boot="done"},2500)}catch(e){}})()`;
