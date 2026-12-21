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

/**
 * The opening's star dust, drawn on the curtain's canvas (components/boot-curtain.tsx). Inlined
 * right after the canvas, so it starts on the first frame the visitor sees, with no wait for the
 * app's JavaScript. Its clock starts on that frame, as the curtain's CSS animations do. Timeline
 * (ms): a cloud of dust turns about the mark 0-1100 while its needles light; the dust pours into
 * the mark 1100-1450; light bursts from it and opens a horizon line 1450; the dust flies out and
 * fades 1450-2350, and seven grains land on the Plough's stars in the hero, where the page's own
 * stars take over. Draws only while html[data-boot] is "play" or "skip". Plain ES5.
 */
export const BOOT_DUST_SCRIPT = `(function(){try{
var d=document.documentElement;if(d.dataset.boot!=="play")return;
var c=document.getElementById("boot-dust");if(!c||!c.getContext)return;
var g=c.getContext("2d"),W=innerWidth,H=innerHeight,q=Math.min(2,window.devicePixelRatio||1);
c.width=W*q;c.height=H*q;g.scale(q,q);
var m=document.querySelector(".boot-mark"),b=m&&m.getBoundingClientRect();
var X=b&&b.width?b.left+b.width/2:W/2,Y=b&&b.width?b.top+b.height*0.45:H/2;
var small=W<640,R=Math.min(W,H)*(small?0.6:0.44),N=small?1300:2800,P=[],i,r=Math.random;
var C=["220,240,245","94,234,212","150,240,190"];
for(i=0;i<N;i++){var k=r(),rr=R*(0.07+0.93*Math.pow(r(),1.5));
P.push({a:r()*6.2832,r:rr,w:(0.00018+0.0004*r())*(0.5+0.7*R/(rr+R*0.25)),s:0.7+r()*r()*1.8,o:0.35+0.65*r(),c:k<0.72?0:k<0.9?1:2,v:R*(0.5+r()*1.3),x:X,y:Y,px:X,py:Y})}
var T=null,S=0,E=function(u){return u<0?0:u>1?1:u};
function stars(){var l=document.querySelectorAll(".plough-3d [data-glow]"),o=[],j,e;
for(j=0;j<l.length&&o.length<7;j++){e=l[j].getBoundingClientRect();var sx=e.left+e.width/2,sy=e.top+e.height/2;
if(e.width&&sx>0&&sx<W&&sy>0&&sy<H)o.push([sx,sy])}return o}
function frame(now){var st=d.dataset.boot;if(st!=="play"&&st!=="skip"){g.clearRect(0,0,W,H);return}
if(!S)S=now;var t=now-S;if(t>2700){g.clearRect(0,0,W,H);return}
g.clearRect(0,0,W,H);g.globalCompositeOperation="lighter";
var fin=E(t/450),col=E((t-1100)/350),bu=E((t-1450)/900);
if(t>=1450&&!T){T=stars();P.sort(function(p,n){return p.r-n.r});for(i=0;i<T.length;i++){P[i].t=T[i];P[i].fx=P[i].x;P[i].fy=P[i].y}}
for(var h=0;h<3;h++){g.fillStyle=g.strokeStyle="rgb("+C[h]+")";
for(i=0;i<N;i++){var p=P[i];if(p.c!==h&&!p.t)continue;if(p.t&&h!==1)continue;
var ang=p.a+p.w*t+col*col*1.4,rad,al=p.o*fin;
if(t<1450){rad=p.r*(1-0.12*E(t/1100))*(0.03+0.97*(1-col*col*col));p.px=p.x;p.py=p.y;p.x=X+Math.cos(ang)*rad;p.y=Y+Math.sin(ang)*rad*0.8;al*=1-0.85*Math.pow(col,3)}
else if(p.t){var u=E((t-1450)/650),e2=1-Math.pow(1-u,3);p.px=p.x;p.py=p.y;p.x=p.fx+(p.t[0]-p.fx)*e2;p.y=p.fy+(p.t[1]-p.fy)*e2;al=t<2150?1:1-E((t-2150)/450)}
else{var e3=1-Math.pow(1-bu,3);rad=R*0.03+p.v*e3;p.px=p.x;p.py=p.y;p.x=X+Math.cos(ang)*rad;p.y=Y+Math.sin(ang)*rad*0.62;al*=Math.pow(1-bu,1.6)}
if(al<=0.01)continue;g.globalAlpha=al;
if(p.t){g.beginPath();g.arc(p.x,p.y,t<2150?2.2:2.2+E((t-2150)/450)*3,0,6.2832);g.fill();g.globalAlpha=al*0.18;g.beginPath();g.arc(p.x,p.y,9,0,6.2832);g.fill()}
else if(col>0&&bu<0.35){g.lineWidth=p.s;g.beginPath();g.moveTo(p.px,p.py);g.lineTo(p.x,p.y);g.stroke()}
else g.fillRect(p.x,p.y,p.s,p.s)}}
var fl=t<1380?0:t<1450?E((t-1380)/70):1-E((t-1450)/500);
if(fl>0){var rg=g.createRadialGradient(X,Y,0,X,Y,R*(0.15+0.9*E((t-1380)/600)));rg.addColorStop(0,"rgba(230,255,250,"+0.55*fl+")");rg.addColorStop(0.35,"rgba(94,234,212,"+0.18*fl+")");rg.addColorStop(1,"rgba(94,234,212,0)");g.globalAlpha=1;g.fillStyle=rg;g.fillRect(0,0,W,H)}
if(t>=1420){var ho=E((t-1420)/520),hw=W*0.55*(1-Math.pow(1-ho,3)),ha=t<1950?1:1-E((t-1950)/500);
if(ha>0){var lg=g.createLinearGradient(X-hw,0,X+hw,0);lg.addColorStop(0,"rgba(94,234,212,0)");lg.addColorStop(0.5,"rgba(235,255,252,"+ha+")");lg.addColorStop(1,"rgba(94,234,212,0)");g.globalAlpha=1;g.fillStyle=lg;g.fillRect(X-hw,Y-0.75,hw*2,1.5);g.globalAlpha=0.22*ha;g.fillRect(X-hw,Y-14,hw*2,28)}}
requestAnimationFrame(frame)}
requestAnimationFrame(frame)}catch(e){}})()`.replace(/\n/g, "");
