/*
 * The shaders of the home page's moon (components/moon-story.tsx). Nothing here is a picture: the
 * near side is built once from its real geography (where the seas, the great rayed craters and the
 * highlands lie) into a texture of slopes and brightness, and every frame lights that surface from
 * wherever the sun is. The corona and the comet are drawn from how they fall off in light.
 */

export const QUAD = `
attribute vec2 a;
uniform vec4 box; // centre and half size, in clip space
varying vec2 v;
void main(){ v = a; gl_Position = vec4(box.xy + a * box.zw, 0.0, 1.0); }`;

const NOISE = `
float h1(vec2 p){ p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
vec2 h2(vec2 p){ return vec2(h1(p), h1(p + 17.17)); }
float vn(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(h1(i), h1(i + vec2(1,0)), f.x), mix(h1(i + vec2(0,1)), h1(i + vec2(1,1)), f.x), f.y); }
float fbm(vec2 p){ float s = 0.0, a = 0.5; for (int i = 0; i < 5; i++) { s += a * vn(p); p = p * 2.03 + 7.1; a *= 0.5; } return s; }`;

/*
 * The surface is made in small passes, each quick for the graphics driver to prepare (as one shader
 * it took seconds): the lie of the land, then the craters a size at a time, then the slopes and the
 * brightness. An equal-area map of the near side. Heights are packed in two bytes, the seas in one.
 */
const PACK = `
float unpack(vec4 t){ return (t.r * 255.0 + t.g) / 256.0 * 0.5 - 0.25; }
vec2 pack(float h){ float k = clamp((h + 0.25) * 2.0, 0.0, 0.9999) * 256.0; return vec2(floor(k) / 255.0, fract(k)); }`;
const BOWL = `
float bowl(float d, float deep){
  float inside = d < 1.0 ? -deep * (1.0 - d * d) * (0.75 + 0.25 * d) : 0.0;
  float k = (d - 1.0) * (d < 1.0 ? 7.0 : 3.6);
  return inside + 0.42 * deep * exp(-k * k);
}`;

/** The lie of the land: the seas, the rough highlands and the great craters by name. */
export const LAND = `
precision highp float;
varying vec2 v;
${NOISE}${PACK}${BOWL}
// A sea: soft-edged, its shore broken up by noise.
float sea(vec2 p, vec2 c, vec2 r){ return 1.0 - smoothstep(0.62, 1.26, length((p - c) / r)); }
float seas(vec2 p){
  p += (vec2(fbm(p * 3.4), fbm(p * 3.4 + 31.0)) - 0.5) * 0.22 + (vec2(fbm(p * 13.0 + 5.0), fbm(p * 13.0 + 47.0)) - 0.5) * 0.085;
  float m = sea(p, vec2(-0.25, 0.53), vec2(0.31, 0.29));        // Imbrium
  m = max(m, sea(p, vec2(0.27, 0.45), vec2(0.18, 0.17)));       // Serenitatis
  m = max(m, sea(p, vec2(0.47, 0.14), vec2(0.23, 0.18)));       // Tranquillitatis
  m = max(m, sea(p, vec2(0.79, 0.28), vec2(0.10, 0.10)));       // Crisium
  m = max(m, sea(p, vec2(0.72, -0.08), vec2(0.12, 0.19)));      // Fecunditatis
  m = max(m, sea(p, vec2(0.53, -0.25), vec2(0.10, 0.10)));      // Nectaris
  m = max(m, 0.95 * sea(p, vec2(-0.67, 0.22), vec2(0.24, 0.42))); // Procellarum
  m = max(m, 0.9 * sea(p, vec2(-0.36, -0.04), vec2(0.30, 0.17))); // Insularum
  m = max(m, sea(p, vec2(-0.58, -0.39), vec2(0.12, 0.12)));     // Humorum
  m = max(m, 0.9 * sea(p, vec2(-0.24, -0.33), vec2(0.21, 0.17))); // Nubium
  m = max(m, 0.7 * sea(p, vec2(0.03, 0.82), vec2(0.48, 0.055))); // Frigoris
  m = max(m, 0.7 * sea(p, vec2(0.06, 0.22), vec2(0.11, 0.08))); // Vaporum
  m = clamp(m + (fbm(p * 8.0 + 60.0) - 0.5) * 0.5 * m * (1.6 - m), 0.0, 1.0);
  return m;
}
float one(vec2 p, vec2 c, float r, float deep){
  float d = length(p - c) / r;
  return d > 3.0 ? 0.0 : bowl(d, deep * r) + (d < 0.22 ? deep * r * 0.35 * (1.0 - d / 0.22) : 0.0);
}
void main(){
  vec2 p = v;
  float m = seas(p);
  float h = (1.0 - m) * 0.022 * fbm(p * 9.0) + 0.004 * fbm(p * 42.0) - 0.012 * m;
  h += one(p, vec2(-0.13, -0.66), 0.052, 0.42) + one(p, vec2(-0.32, 0.17), 0.050, 0.4) + one(p, vec2(-0.58, 0.14), 0.024, 0.4);
  h += one(p, vec2(-0.09, 0.74), 0.052, 0.22) + one(p, vec2(-0.03, -0.16), 0.072, 0.24) + one(p, vec2(-0.02, -0.24), 0.052, 0.3);
  h += one(p, vec2(-0.12, -0.80), 0.105, 0.24) + one(p, vec2(0.40, -0.20), 0.050, 0.34) + one(p, vec2(0.83, -0.16), 0.055, 0.3);
  gl_FragColor = vec4(pack(h), m, 1.0);
}`;

/** One size of crater, added to what is there: fewer and shallower on the seas. */
export const CRATERS = `
precision highp float;
varying vec2 v;
uniform sampler2D map;
uniform float f, a, o, most;
${NOISE}${PACK}${BOWL}
void main(){
  vec4 was = texture2D(map, v * 0.5 + 0.5);
  float h = 0.0, limit = mix(most, 0.16, was.b);
  vec2 g = v * f + o * 9.7, c = floor(g);
  for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) {
    vec2 id = c + vec2(float(x), float(y));
    float s = 0.13 + 0.34 * h1(id + 8.8) * h1(id + 5.1);
    h += step(h1(id + 3.3), limit) * a * s * 2.2 * bowl(length(g - id - h2(id)) / s, 1.0);
  }
  gl_FragColor = vec4(pack(unpack(was) + h), was.b, 1.0);
}`;

/** What the light needs: slope east, slope north, brightness. */
export const FACE = `
precision highp float;
varying vec2 v;
uniform sampler2D map;
uniform float texel;
${NOISE}${PACK}
// The bright streaks thrown out by a young crater.
float rays(vec2 p, vec2 c, float r, float seed){
  vec2 d = p - c; float l = length(d), t = atan(d.y, d.x);
  float s = pow(vn(vec2(t * 5.5 + seed, seed)), 2.2) * 1.5 + 0.55 * pow(vn(vec2(t * 15.0, l * 9.0 + seed)), 2.0);
  return s * exp(-l / r) * smoothstep(0.0, r * 0.12, l) + 0.75 * exp(-pow(l / (r * 0.16), 2.0));
}
void main(){
  vec2 p = v;
  vec2 u = v * 0.5 + 0.5;
  vec4 here = texture2D(map, u);
  float h = unpack(here), m = here.b;
  vec2 g = vec2(unpack(texture2D(map, u + vec2(texel, 0.0))) - h, unpack(texture2D(map, u + vec2(0.0, texel))) - h) / (2.0 * texel);
  float b = mix(0.80 + 0.30 * (fbm(p * 7.0) - 0.5), 0.47 + 0.30 * (fbm(p * 5.0 + 4.0) - 0.5), m);
  b += 0.10 * (fbm(p * 34.0) - 0.5);
  b += 0.34 * rays(p, vec2(-0.13, -0.66), 0.42, 2.0) + 0.30 * rays(p, vec2(-0.32, 0.17), 0.15, 5.0);
  b += 0.28 * rays(p, vec2(-0.58, 0.14), 0.09, 8.0) + 0.42 * rays(p, vec2(-0.66, 0.39), 0.05, 11.0) + 0.24 * rays(p, vec2(0.62, 0.02), 0.06, 14.0);
  gl_FragColor = vec4(clamp(g * 0.5 + 0.5, 0.0, 1.0), clamp(b, 0.0, 1.0), 1.0);
}`;

/** The moon under the sun, and in an eclipse the corona round it. */
export const MOON = `
precision highp float;
varying vec2 v;
uniform sampler2D map;
uniform vec3 sun;
uniform float span, px, alpha, corona, jewel, time, earth;
${NOISE}
void main(){
  vec2 q = v * span;
  float rr = length(q), disc = 1.0 - smoothstep(1.0 - px, 1.0 + px, rr);
  vec3 col = vec3(0.0); float a = disc;
  if (disc > 0.0) {
    float z = sqrt(max(0.0, 1.0 - min(1.0, rr * rr)));
    vec3 n0 = vec3(q, z);
    vec3 t = texture2D(map, q * sqrt(1.0 / (1.0 + z)) * 0.5 + 0.5).rgb;
    vec2 g = (t.rg - 0.5) * 2.0;
    vec3 ex = normalize(vec3(1.0, 0.0, 0.0) - n0 * n0.x + 1e-4), ey = normalize(vec3(0.0, 1.0, 0.0) - n0 * n0.y + 1e-4);
    vec3 n = normalize(n0 - 1.25 * (g.x * ex + g.y * ey));
    // The moon's dust throws light back the way it came, so it stays bright right out to its edge.
    float day = dot(n0, sun), mu = max(dot(n, sun), 0.0);
    float lit = 1.5 * mu / (mu + 0.55 * z + 0.28) * smoothstep(-0.03, 0.10, day);
    vec3 tint = mix(vec3(0.93, 0.945, 0.96), vec3(1.0, 0.972, 0.925), smoothstep(0.35, 0.8, t.b));
    col = tint * pow(t.b, 1.25) * lit * 1.12;
    // The night side: only what the Earth lends it.
    col += vec3(0.33, 0.52, 0.60) * t.b * earth * (0.35 + 0.65 * z);
    col += vec3(0.006, 0.014, 0.018);
    col *= disc;
  }
  if (corona > 0.0) {
    float th = atan(q.y, q.x), out1 = max(rr - 1.0, 0.0);
    vec2 u = q / max(rr, 1e-3);
    float broad = fbm(u * 1.7 + 3.0), fine = fbm(vec2(th * 9.0, rr * 0.7 - time * 0.010)), hair = fbm(vec2(th * 34.0, rr * 1.3));
    float reach = mix(5.6, 1.9, smoothstep(0.30, 0.72, broad * 0.75 + 0.35 * abs(u.x)));
    float glow = exp(-out1 * reach) * (0.42 + 0.75 * fine + 0.35 * (hair - 0.5)) + 0.55 * exp(-out1 * 17.0);
    glow *= smoothstep(span, span * 0.42, rr) * (1.0 - disc) * corona;
    vec3 c = vec3(0.86, 0.93, 0.98) * glow * 0.92;
    float flame = smoothstep(0.55, 0.78, vn(vec2(th * 3.2 + 1.0, 2.0)));
    c += vec3(1.0, 0.36, 0.42) * exp(-out1 * mix(150.0, 52.0, flame)) * (1.0 - disc) * corona * (0.10 + 0.65 * flame);
    // The first light back over the edge: through the valleys as beads, then as one jewel.
    vec2 j = vec2(0.743, 0.669); float d = length(q - j), along = acos(clamp(dot(u, j), -1.0, 1.0));
    float rim = exp(-abs(rr - 1.0) * 95.0) * exp(-along * along * 26.0 / (0.15 + jewel)) * (0.55 + 0.9 * vn(vec2(th * 46.0, 1.0)));
    vec2 k = abs(q - j);
    float needle = exp(-k.x * 70.0) * exp(-k.y * 4.6) + exp(-k.y * 70.0) * exp(-k.x * 6.4);
    c += vec3(1.0, 0.985, 0.95) * jewel * (1.8 * rim + 2.6 * exp(-d * d * 190.0) + 0.42 * exp(-d * 6.5) + 0.7 * needle);
    col += c; a = max(a, min(1.0, max(c.r, max(c.g, c.b))));
  }
  gl_FragColor = vec4(min(col * alpha, 1.0), a * alpha);
}`;

/** A comet: its head, the curved tail of dust and the thin straight one of gas. x runs down the tail. */
export const TAIL_VERT = `
attribute vec2 a;
uniform vec2 head, along, view; // px
uniform float len;
varying vec2 v;
void main(){
  v = vec2(a.x * 0.58 + 0.42, a.y * 0.42);
  vec2 side = vec2(-along.y, along.x), p = head + along * v.x * len + side * v.y * len;
  gl_Position = vec4(p.x / view.x * 2.0 - 1.0, 1.0 - p.y / view.y * 2.0, 0.0, 1.0);
}`;
export const TAIL = `
precision highp float;
varying vec2 v;
uniform float alpha, time;
${NOISE}
void main(){
  float x = max(v.x, 0.0), fade = pow(max(0.0, 1.0 - x), 1.9) * smoothstep(0.0, 0.012, v.x);
  float y = v.y - 0.23 * x * x, w = 0.010 + 0.15 * pow(x, 0.86);
  float streak = 0.62 + 0.7 * fbm(vec2(y / w * 3.0, x * 1.4 - time * 0.02));
  float dust = exp(-y * y / (w * w)) * fade * streak * 0.62 * smoothstep(1.0, 0.35, x + 0.25);
  float gy = v.y + 0.035 * x + 0.004 * sin(x * 24.0 - time * 0.5) * x, gw = 0.0042 + 0.017 * x;
  float gas = exp(-gy * gy / (gw * gw)) * pow(max(0.0, 1.0 - x), 1.35) * smoothstep(0.0, 0.01, v.x) * (0.45 + 0.6 * fbm(vec2(gy * 160.0, x * 9.0 - time * 0.12)));
  float d = length(v), head = 1.5 * exp(-d * d * 14000.0) + 0.62 * exp(-d * 82.0) + 0.16 * exp(-d * 26.0);
  vec3 c = vec3(1.0, 0.95, 0.86) * dust + vec3(0.56, 0.80, 0.98) * gas * 0.62 + vec3(0.90, 0.99, 0.97) * head;
  c *= alpha;
  gl_FragColor = vec4(min(c, 1.0), min(1.0, max(c.r, max(c.g, c.b))));
}`;

/*
 * The one cloud of stars that every picture on the page is made of. Each star has a place in each
 * picture (the hero, the ring round the moon, the comet's tail, the corona, the galaxy) and
 * travels from one to the next, a little out of step with its neighbours.
 */
export const STAR_VERT = `
precision highp float;
attribute vec4 s; // four seeds
attribute vec3 o; // where it stood on the hero (page px), and 1 for the hero's own seven
uniform vec2 view, comet, along, core;
uniform vec3 moon; // x, y, radius
uniform vec4 burn; // comet: length, light, behind the moon; how solid the moon is
uniform float dpr, p, time, scroll, jewel, unit, still, words;
uniform vec3 kinds[7]; // the work's clusters: x, y, lit
varying float l; varying float r; varying vec3 tint;
mat2 rot(float a){ float c = cos(a), q = sin(a); return mat2(c, q, -q, c); }
float ease(float x){ x = clamp(x, 0.0, 1.0); return x * x * x * (x * (x * 6.0 - 15.0) + 10.0); }
float late;
float leg(float n){ return ease((p - n - late * 0.34) / 0.66); }
// Around the moon, on a tilted disc: x, y from its centre, and z towards us.
vec3 orbit(float a, float far, float tilt, float roll){
  float th = a * 6.2832 + time * 0.10 / pow(far, 1.5);
  vec2 q = rot(roll) * vec2(cos(th) * far, sin(th) * far * tilt);
  return vec3(q * moon.z, sin(th));
}
vec2 bend(vec2 a, vec2 b, float k, float by){ vec2 d = b - a; return a + d * k + vec2(-d.y, d.x) * sin(3.1416 * k) * by; }
void main(){
  float a = s.x, b = s.y, e = s.z, d = s.w;
  late = fract(e * 7.31 + b * 3.7);
  float g1 = fract(a * 73.1) + fract(d * 91.7) + fract(e * 57.3) - 1.5, g2 = fract(b * 61.3) + fract(a * 37.9) + fract(d * 43.1) - 1.5;
  float k1 = leg(0.0), k2 = leg(1.0), k3 = leg(2.0), k4 = leg(3.0), k5 = leg(4.0), k6 = leg(5.0);
  float big = pow(d, 7.0), size = 0.62 + 0.5 * d + 1.5 * big, glow = 0.30 + 0.45 * d + 0.9 * big;
  vec2 at; float z = 1.0, light;
  vec3 ivory = vec3(1.0, 0.95, 0.86), ice = vec3(0.80, 0.91, 1.0), teal = vec3(0.45, 0.93, 0.87);
  tint = mix(ivory, ice, smoothstep(0.25, 0.7, fract(e * 13.7)));

  // The moon is built from the hero's stars: some land on its face, the rest keep circling it.
  bool face = b < 0.5;
  vec3 ring = orbit(a, 1.24 + 0.78 * pow(e, 1.6) + 0.02 * g1, 0.17, -0.34);
  if (face) {
    float up = b * 4.0 - 1.0, w = sqrt(max(0.0, 1.0 - up * up)), th = a * 6.2832 + p * 1.5;
    ring = vec3(cos(th) * w, up, sin(th) * w) * vec3(moon.z, moon.z, 1.0);
  }
  float shell = smoothstep(0.30, 0.55, p) * (1.0 - smoothstep(0.70, 0.98, p));
  float l1 = face ? glow * mix(1.0, 0.75 * step(0.0, ring.z) * (0.35 + 0.65 * smoothstep(-1.0, 1.0, ring.x / moon.z)), k1) * mix(1.0, shell, k1) : glow * 0.62;
  if (p < 1.0) {
    vec2 from = vec2(o.x, o.y - scroll) - moon.xy;
    at = moon.xy + rot(-2.6 * k1 * (1.0 - k1) - 1.1 * (1.0 - k1) * k1) * mix(from, ring.xy, k1);
    z = mix(1.0, ring.z, smoothstep(0.6, 1.0, k1));
    light = l1 * (o.z > 0.5 ? 1.0 : smoothstep(0.02 + 0.2 * late, 0.12 + 0.3 * late, p));
    size = mix(o.z > 0.5 ? 3.0 : size * 0.8, size * (face ? 0.8 : 0.9), k1);
  } else if (p < 3.0) {
    // The comet's dust, thrown back from its head, away from the sun.
    float run = fract(a + time * (0.014 + 0.02 * d)), fan = g2 * 0.17 * pow(run, 0.8) + 0.23 * run * run;
    vec2 tail = comet + (along * run * 1.1 + vec2(-along.y, along.x) * fan) * burn.x;
    float lt = burn.y * glow * pow(1.0 - run, 1.5) * smoothstep(0.0, 0.03, run) * 0.62;
    if (p < 2.0) {
      at = bend(moon.xy + ring.xy, tail, k2, 0.22 * (b - 0.2)); light = mix(l1, lt, k2); z = mix(ring.z, 1.0, k2);
      if (face) light = lt * k2;
    } else {
      // What it leaves behind keeps going round: the path there and back.
      vec3 path = orbit(a, 1.20 + 0.020 * g1 + 0.34 * pow(e, 9.0), 0.24, 0.30);
      at = bend(tail, moon.xy + path.xy, k3, -0.2 * b); light = mix(lt, glow * 0.4, k3); z = mix(burn.z, path.z, k3);
    }
    tint = mix(tint, ivory, 0.5 * k2 * (1.0 - k3));
  } else {
    vec3 path = orbit(a, 1.20 + 0.020 * g1 + 0.34 * pow(e, 9.0), 0.24, 0.30);
    // The corona: streaming off the edge, along the sun's rays.
    float go = fract(e + time * (0.022 + 0.03 * d)), th = a * 6.2832;
    th += 0.16 * sin(th * 7.0) + 0.05 * sin(th * 19.0 + 1.0);
    vec2 ray = vec2(cos(th), sin(th)) * moon.z * (1.01 + 2.3 * go * (0.45 + 0.55 * pow(abs(sin(th * 2.5 + 0.6)), 2.0)));
    float lr = glow * pow(1.0 - go, 1.7) * smoothstep(0.0, 0.05, go) * (0.55 + 0.5 * jewel);
    if (p < 4.0) {
      at = moon.xy + bend(path.xy, ray, k4, 0.25); light = mix(glow * 0.4, lr, k4); z = mix(path.z, 1.0, k4);
    } else {
      // The galaxy: a heart, two arms, and in them a cluster for each kind of work.
      vec2 q; float lg = glow, lit = 0.0; vec3 tone = tint;
      float G = 505.0 * unit;
      if (b < 0.17) {
        float far = 0.115 * sqrt(-log(1.0 - 0.985 * a)); th = e * 6.2832 + time * 0.03;
        q = core + rot(-0.22) * vec2(cos(th), sin(th) * 0.66) * far * G; lg *= 0.42; size *= mix(1.0, 0.72, k5); tone = mix(ivory, tint, 0.25);
      } else if (b < 0.33) {
        int n = int(floor(fract(e * 3.3) * 6.999)); vec3 c = kinds[0];
        for (int i = 1; i < 7; i++) if (i == n) c = kinds[i];
        q = c.xy + rot(-0.22) * vec2(g1, g2 * 0.62) * 84.0 * unit; lit = c.z; size *= mix(1.0, 0.85, k5); lg *= 0.62 + 1.05 * lit; tone = mix(tint, teal, 0.55 * lit);
      } else {
        float run = fract(a + time * 0.0022), far = 0.07 + 0.97 * pow(run, 1.12);
        th = 3.1416 * step(0.5, fract(e * 5.1)) + log(far / 0.08) * 2.9 + g1 * (0.34 + 0.30 * step(0.72, d));
        q = core + rot(-0.22) * vec2(cos(th) * far, sin(th) * far * 0.45 + g2 * 0.018) * G;
        size *= mix(1.0, 0.8, k5); lg *= 0.85 * smoothstep(0.0, 0.05, run) * mix(0.55, 1.0, smoothstep(0.0, 0.3, run)) * (1.0 - smoothstep(0.72, 1.0, run)); tone = mix(tint, ice, 0.4);
      }
      vec2 mid = mix(moon.xy, core, k5), from = moon.xy + ray - moon.xy, to = q - core;
      at = mid + rot(-2.3 * (1.0 - k5) * k5 * 1.6) * mix(from, to, k5) * (1.0 + 0.9 * sin(3.1416 * k5) * (0.4 + d));
      light = mix(lr, lg, k5) * (1.0 + 0.8 * sin(3.1416 * k5)); tint = mix(tint, tone, k5);
      // On to the last slide: it thins out into the night it was made from.
      at += (at - core) * (0.9 + d) * k6; light *= 1.0 - k6;
    }
  }
  // Behind the moon, and out of the way of the words.
  float off = length(at - moon.xy);
  if (z < 0.0) light *= mix(1.0, smoothstep(moon.z * 0.985, moon.z * 1.01, off), burn.w);
  light *= mix(1.0, mix(0.16, 1.0, smoothstep(view.x * 0.40, view.x * 0.53, at.x)), words);
  light *= 0.86 + 0.14 * sin(time * (0.8 + 2.0 * d) + a * 40.0);
  l = light; r = size * dpr;
  gl_PointSize = light < 0.004 ? 0.0 : r * 5.0 + 1.0;
  gl_Position = vec4(at.x / view.x * 2.0 - 1.0, 1.0 - at.y / view.y * 2.0, 0.0, 1.0);
}`;
/** A star as a lens sees it: a small bright core in a soft fall of light. */
export const STAR = `
precision mediump float;
varying float l; varying float r; varying vec3 tint;
void main(){
  float d = length(gl_PointCoord - 0.5) * (r * 5.0 + 1.0) / r;
  float k = l * (exp(-d * d * 1.9) + 0.13 * exp(-d * 1.7) * smoothstep(2.5, 1.2, d));
  gl_FragColor = vec4(mix(tint, vec3(1.0), 0.45 * exp(-d * d * 3.0)) * k, 0.0);
}`;

/** The galaxy's own light, under its stars: the warm heart and the glow along its arms. */
export const GLOW = `
precision highp float;
varying vec2 v;
uniform float alpha, flash;
${NOISE}
void main(){
  float c = cos(0.22), q = sin(0.22);
  vec2 u = vec2(v.x, -v.y); u = vec2(c * u.x - q * u.y, q * u.x + c * u.y);
  float heart = exp(-length(u * vec2(1.0, 1.65)) * 15.0) * 0.85 + exp(-length(u * vec2(1.0, 1.9)) * 6.0) * 0.20;
  u.y /= 0.45; float far = length(u), th = atan(u.y, u.x);
  float arm = 0.5 + 0.5 * cos(2.0 * (th - log(max(far, 0.02) / 0.08) * 2.9));
  float lane = fbm(u * 5.0 + 3.0);
  float arms = pow(arm, 1.6) * exp(-far * 2.7) * smoothstep(0.95, 0.5, far) * smoothstep(0.30, 0.62, lane) * 0.24;
  float burst = flash * (exp(-length(v) * 8.0) * 1.3 + exp(-abs(v.y) * 60.0) * exp(-abs(v.x) * 2.4) * 0.6) * smoothstep(1.0, 0.6, length(v));
  vec3 col = vec3(1.0, 0.90, 0.76) * heart + vec3(0.58, 0.78, 0.92) * arms + vec3(1.0, 0.97, 0.92) * burst / max(alpha, 0.001);
  gl_FragColor = vec4(min(col * alpha, 1.0), 0.0);
}`;
