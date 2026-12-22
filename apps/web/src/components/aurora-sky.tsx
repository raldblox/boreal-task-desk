"use client";

import { useEffect, useRef } from "react";

import { OPENING_TIME, skyDrift, skyState } from "@/components/aurora-activity";
import { H as LAND_H, W as LAND_W, Y_LAKE_BOTTOM, Y_WATER } from "@/components/boreal-backdrop";
import { galaxy } from "@/components/night-stars";
import { DECK_GLIDE } from "@/components/page-deck";
import { SKY_STIR, type SkyStir } from "@/components/sky-stir";

/*
 * The aurora over the home hero, rendered from the physics rather than drawn, on one WebGL canvas.
 *
 * Geometry. The observer stands above a lake at 65° N, looking north, the camera pitched 10° up,
 * with the Earth's curvature included (R = 6371 km). Each auroral arc is a thin sheet of light
 * hanging along the magnetic field: its foot runs east-west at a northward distance that folds
 * and sways with time, and with altitude it leans back toward the observer along field lines
 * dipping at I = 77° (cot I ≈ 0.23). Rays are field-aligned too, so in perspective they converge
 * toward the magnetic zenith. Each sheet is a soft slab about 4 km thick; along every line of
 * sight its profile is integrated exactly where the line passes near it, so the light gathered
 * grows smoothly where the line of sight runs along a sheet (the bright edges of folds) and never
 * flips between neighbouring pixels.
 *
 * Activity. How bright, rayed and folded the arcs are, where they lie, the westward travelling
 * surge, the hardness of the electrons, the red tops and the pulsating patches all come from a
 * substorm cycle (components/aurora-activity.ts): growth, onset and breakup, recovery.
 *
 * Emission. What a curtain looks like follows from where the electrons stop:
 *   - a bright ribbon along the lower border, near 100–125 km (lower when the electrons are
 *     harder), sharp underneath and fading over ten or twenty km above: O(¹S) 557.7 nm green,
 *     quenched by collisions below ~96 km;
 *   - a tall, faint veil above it, to 250 km and more, where the softer electrons stop. The rays
 *     live here: the ribbon is nearly even, the veil is striated;
 *   - under hard electrons, a pink hem just below the green (N₂ first positive and N₂⁺, prompt and
 *     never quenched);
 *   - above ~200 km on a strong night, O(¹D) 630.0 nm red, which takes 110 s to radiate: long
 *     enough to drift and blur, so the red has no rays.
 * Green trails the nitrogen light by oxygen's 0.7 s. The diffuse aurora and pulsating patches are
 * thin layers near 110 km, sampled once where the line of sight crosses them.
 *
 * Seeing it. The lines are given the colours a camera records (green as emerald, the hem magenta,
 * the tops crimson), dimmed by extinction through the air mass at their elevation, and exposed on
 * a film-like curve, so the brightest cores pale toward mint instead of clipping. With them: the
 * glow a bright display puts in the low air, and the Milky Way with its dust lanes.
 *
 * Drawing it. The canvas holds only light. The night itself (the sky's gradient, the stars, the
 * land and the lake) is the illustration behind and in front of it (components/night-land.tsx),
 * there from the page's first paint; the aurora then comes up over a few seconds, as it does.
 *   1. the aurora, at a fraction of the screen's pixels (the costly part; only the rows above the
 *      far waterline are drawn);
 *   2. that picture shrunk and blurred twice: the glow bright aurora has in air and in a lens;
 *   3. the screen: the aurora scaled up plus its glow; below the far waterline, the same picture
 *      mirrored about the waterline, rippled and dimmed: its image in the lake. Where there is
 *      no light the canvas is clear, so the stars show through faint aurora and drown in bright.
 */

const QUAD_VERT = `attribute vec2 p; void main() { gl_Position = vec4(p, 0.0, 1.0); }`;

const SKY_FRAG = `
precision highp float;
uniform vec2 uRes;
uniform float uF;
uniform float uPitch;
uniform float uTime;
uniform float uExposure;
uniform float uCy;
uniform vec2 uPointer;
uniform float uStir;
uniform vec3 uZ;
uniform vec3 uI;
uniform float uRays;
uniform float uFolds;
uniform vec2 uDrift;
uniform float uFoldT;
uniform vec2 uSurge;
uniform float uHard;
uniform float uRed;
uniform float uPulse;
uniform float uDiffuse;
uniform float uLight;
uniform float uRise;
uniform float uSteps;
uniform vec3 uGalN;
uniform vec3 uGalC;

const float RE = 6371.0;
const float COTI = 0.2309;
const int MAX_STEPS = 16;

float hash(float n) { return fract(sin(n) * 43758.5453123); }
float hash2(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123); }
float noise(float x) {
  float i = floor(x);
  float f = fract(x);
  f = f * f * (3.0 - 2.0 * f);
  return mix(hash(i), hash(i + 1.0), f);
}
float noise2(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash2(i), hash2(i + vec2(1.0, 0.0)), f.x), mix(hash2(i + vec2(0.0, 1.0)), hash2(i + vec2(1.0, 1.0)), f.x), f.y);
}

// Altitude at distance s along a ray of vertical component dy, on a spherical Earth.
float altAt(float s, float dy) { return sqrt(RE * RE + s * s + 2.0 * RE * s * dy) - RE; }
// Distance along that ray to the altitude h.
float distTo(float h, float dy) {
  float b = RE * dy;
  return -b + sqrt(b * b + (RE + h) * (RE + h) - RE * RE);
}
// Distance along the ray to where its field line's footprint lies c km north: the footprint is
// s*dz + h(s)*cot I, with h(s) to second order in s (qa, qb are that quadratic's coefficients).
float distToFoot(float c, float qa, float qb) { return c <= 0.0 ? 0.0 : 2.0 * c / (qb + sqrt(qb * qb + 4.0 * qa * c)); }

// Where the pointer is, as a bearing (tan of its azimuth), and how stirred the sky is (0 to 1).
float gBearing = 0.0;
float gStir = 0.0;
// How far each scale of fold has travelled (radians).
vec3 gFold = vec3(0.0);
// What the line of sight has gathered: the pink hem, oxygen green, oxygen red.
vec3 gL = vec3(0.0);

// An arc's foot: northward distance (km) as a function of eastward distance x. A long undulation
// and folds (hundreds of km down to ~150 km) travel along it and grow with activity; each smaller
// one bunches up on a flank of the larger, as shear-driven folds do, so they lean and overlap
// rather than ripple evenly. Curls (a few km) are left out of the shape: they are thinner than the
// sheet itself and far finer than the steps it is traced in, so near a fold's edge they only made
// the line of sight touch the sheet once or three times from one pixel to the next (a ragged,
// flickering thread). The westward travelling surge bulges it equatorward, with a
// steep western head and a long tail. Near the pointer's bearing it leans toward the viewer.
float arcFoot(float x, float Z, float ph, float t) {
  float F = uFolds;
  float s1 = sin(x * 0.0042 + ph + t * 0.011);
  float s2 = sin(x * 0.0125 - ph * 1.7 - gFold.x + 0.7 * s1);
  float s3 = sin(x * 0.039 + ph * 3.1 + gFold.y + 1.1 * s2);
  float v = (x - uSurge.x) / 55.0;
  v *= v < 0.0 ? 1.0 : 0.45;
  float surge = uSurge.y * 55.0 * exp(-v * v);
  float u = (x / Z - gBearing) / 0.25;
  float lean = gStir * 0.05 * Z * exp(-u * u);
  return Z + 60.0 * s1 + (12.0 + 26.0 * F) * s2 + (2.5 + 8.0 * F) * s3 - surge - lean;
}

// Striation along an arc at the drifted position d (km), about 1 on average: rays a few km across,
// each flickering on a scale of seconds. Rays too fine for the pixels at that distance (fine → 0)
// fade to their mean instead of shimmering.
float rays(float d, float t, float ph, float fine) {
  float n = 0.5 * noise(d / 6.5 + ph) + 0.32 * mix(0.5, noise(d / 2.6 + ph * 2.3), fine) + 0.18 * noise(d / 18.0 - t * 0.04);
  float r = pow(2.0 * n, 1.0 + 1.6 * uRays);
  float flicker = noise2(vec2(d / 3.2 + ph * 5.0, t * 1.4));
  return r * (1.0 + uRays * fine * (1.2 * flicker - 0.6));
}

// Chapman-like layer: a sharp bottom (scale lo), a lengthening tail above (scale hi growing with height).
float layer(float h, float hm, float lo, float hi) {
  float y = h < hm ? (h - hm) / lo : (h - hm) / (hi + 0.1 * (h - hm));
  return exp(1.0 - y - exp(-y));
}

// Kasten-Young air mass for an elevation (radians).
float airMass(float el) {
  float deg = max(degrees(el), 0.0);
  return 1.0 / (sin(max(el, 0.0)) + 0.50572 * pow(deg + 6.07995, -1.6364));
}

// Each sheet is a soft slab: its light falls off as exp(-(f/T)²) with f, how far (in km, north)
// the field line through a point lies from the arc's foot. T = 2.26 km makes it ~4 km thick
// (√π T). Light is gathered by integrating that profile along the line of sight, never by deciding
// whether a sample "crossed" the sheet: a decision flips between neighbouring pixels where the
// line of sight grazes a fold, and breaks the fold's edge into blocks.
const float SLAB_T = 2.2568;
// erf, to within 1e-3 (Winitzki).
float erfa(float x) {
  float x2 = x * x;
  float e = sqrt(1.0 - exp(-x2 * (1.2732395 + 0.147 * x2) / (1.0 + 0.147 * x2)));
  return x < 0.0 ? -e : e;
}
// ∫ exp(-(f/T)²) ds over a stretch of length L where f runs linearly from f0 to f1: km of slab.
// T is the profile's width: the sheet's own, or wider (see the march) so it is never sharper than
// a pixel; the light is scaled back so a wider profile holds the same total.
float slab(float f0, float f1, float L, float T) {
  float df = f1 - f0;
  float k = SLAB_T / T;
  if (abs(df) < 0.05 * T) {
    float fm = 0.5 * (f0 + f1) / T;
    return k * L * exp(-fm * fm);
  }
  return k * L * T * 0.8862269 * abs(erfa(f1 / T) - erfa(f0 / T)) / abs(df);
}
// How far the field line through the point s km along d lies north of the arc's foot.
float footOff(float s, vec3 d, float Z, float ph, float t) {
  return s * d.z + altAt(s, d.y) * COTI - arcFoot(s * d.x, Z, ph, t);
}

// The light of one arc's sheet near s km along the line of sight d; col is how many km of the
// sheet the line of sight passes through there (see the march in scene()).
void sheet(float s, vec3 d, float Z, float ph, float strength, float t, float col) {
  float h = altAt(s, d.y);
  float x = s * d.x;
  float fine = clamp(2.0 - s / uF, 0.0, 1.0);
  float dr = x + uDrift.x;
  // Nitrogen answers the electrons at once; oxygen's green takes 0.7 s to radiate, so it trails
  // where the rays were.
  float rNow = rays(dr, t, ph, fine);
  float rLag = 0.45 * rNow + 0.55 * rays(dr - 0.7 * uDrift.y, t - 0.7, ph, fine);
  float stretch = 0.35 + 0.65 * smoothstep(0.2, 0.85, noise(x / 170.0 - t * 0.010 + ph * 5.0));
  float near = (x / Z - gBearing) / 0.25;
  float stir = gStir * exp(-near * near);
  float sv = (x - uSurge.x) / 70.0;
  float inSurge = uSurge.y * exp(-sv * sv);
  float lum = col * strength * stretch * (1.0 + 0.9 * stir + 0.8 * inSurge);
  // Above ~500 km the air is too thin for much light at all: everything fades out by 700 km.
  lum *= 1.0 - smoothstep(480.0, 690.0, h);
  // The electrons' energy sets the curtain's height. Hard (around 10 keV) stops near 100 km in a
  // bright, compact ribbon; soft (below 1 keV) stops high, feeding the veil and the red. It
  // varies along the arc and hardens with the substorm.
  float E = clamp(0.2 + 0.5 * noise(x / 130.0 + ph * 3.0 - t * 0.007) + 0.45 * uHard + 0.25 * inSurge, 0.0, 1.0);
  float hm = 124.0 - 28.0 * E + 5.0 * (noise(x / 40.0 + ph + t * 0.01) - 0.5);
  float lo = mix(5.0, 2.8, E);
  float quench = 1.0 / (1.0 + exp(-(h - 96.0) / 2.5));
  // The ribbon: nearly even along the arc.
  float ribbon = layer(h, hm, lo, mix(13.0, 7.0, E)) * (0.55 + 0.85 * E) * mix(1.0, rLag, 0.22 + 0.3 * uRays);
  // The veil: rays come in bundles tens of km long with quiet stretches between, each ray its
  // own height, neighbours a few km apart differing by half.
  float bundle = smoothstep(0.25, 0.8, noise(dr / 48.0 + ph * 9.0 - t * 0.02));
  float reachUp = (16.0 + 34.0 * uRays * bundle) * (0.4 + 1.1 * noise(dr / 11.0 + ph * 7.0));
  float veil = layer(h, hm + 14.0, 11.0, reachUp) * (0.07 + 0.13 * bundle) * (1.2 - 0.5 * E) * mix(1.0, rLag, 0.5 + 0.5 * uRays);
  gL.y += lum * (ribbon + veil) * quench;
  gL.x += lum * layer(h, hm - 2.5, lo * 0.8, 3.5) * (0.12 + 0.75 * E * E) * mix(1.0, rNow, 0.4);
  float red = layer(h, 275.0, 40.0, 60.0) / (1.0 + exp(-(h - 220.0) / 16.0));
  gL.z += lum * 0.13 * red * (0.06 + uRed) * (1.4 - E);
}

// The light a camera gathers looking along d (y up, z north), tracing each arc in n steps.
vec3 scene(vec3 d, float t, float n) {
  float dy = d.y;
  float el = asin(clamp(dy, -1.0, 1.0));
  float X = airMass(max(el, 0.0));
  gL = vec3(0.0);

  // Airglow: van Rhijn brightening toward the horizon, layer at 95 km, with faint gravity-wave
  // bands (~60 km apart, drifting ~60 m/s) across it. A bright display lights the low air too.
  float k = RE / (RE + 95.0);
  float vr = 1.0 / sqrt(max(1.0 - k * k * (1.0 - dy * dy), 0.02));
  float sg = distTo(95.0, max(dy, 0.0));
  vec2 gp = vec2(sg * d.x, sg * d.z);
  float band = sin(dot(gp, vec2(0.6, 0.8)) * 0.1 - t * 0.006) * smoothstep(0.35, 0.8, noise2(gp / 300.0 + 4.0)) * smoothstep(0.12, 0.5, dy);
  // All of it comes up with the aurora (uRise), so nothing lights before it does.
  vec3 sky = (vec3(0.0, 0.0022, 0.0012) * vr * max(band, 0.0) + uLight * vec3(0.0004, 0.0032, 0.0020) * (vr - 1.0)) * uRise;

  // The Milky Way: a band about the galactic plane, brighter toward the centre, split by dust.
  if (dy > 0.0) {
    float gb = dot(d, uGalN);
    vec3 e1 = normalize(uGalC - uGalN * dot(uGalC, uGalN));
    vec3 e2 = cross(uGalN, e1);
    float gl = atan(dot(d, e2), dot(d, e1));
    float dust = smoothstep(0.42, 0.72, noise2(vec2(gl * 7.0, gb * 26.0))) * exp(-pow(gb / 0.07, 2.0));
    float mw = exp(-pow(gb / 0.17, 2.0)) * (0.5 + 0.5 * cos(gl)) * (1.0 - 0.65 * dust) * (0.7 + 0.3 * noise2(vec2(gl * 18.0, gb * 45.0)));
    sky += vec3(0.017, 0.021, 0.026) * mw * exp(-0.25 * X) * uRise;
  }

  float qb = d.z + dy * COTI;
  if (dy > -0.02 && qb > 0.02) {
    // Diffuse aurora and pulsating patches: thin layers near 110 km, sampled where the ray crosses them.
    float sd = distTo(110.0, dy);
    float mu = (sd + RE * dy) / (RE + 110.0);
    float slant = 1.0 / max(mu, 0.06);
    float zf = sd * d.z + 110.0 * COTI;
    float xd = sd * d.x;
    // Near the horizon a pixel spans hundreds of km of the layer: fade its detail to its mean there.
    float detail = smoothstep(0.08, 0.3, mu);
    float diff = exp(-pow((zf - 420.0) / 300.0, 2.0)) * (0.55 + 0.45 * mix(0.5, noise2(vec2(xd, zf) / 140.0 + t * 0.003), detail));
    float glow = uDiffuse * diff * slant * 0.07;
    // Each arc is the bright core of a wider band of precipitation, tens of km across and wider
    // on its equatorward side: the soft glow a curtain hangs in.
    vec3 off = zf - vec3(arcFoot(xd, uZ.x, 0.0, t), arcFoot(xd, uZ.y, 2.1, t), arcFoot(xd, uZ.z, 4.4, t));
    vec3 wide = mix(vec3(34.0), vec3(70.0), step(off, vec3(0.0)));
    glow += dot(uI, exp(-(off * off) / (wide * wide))) * slant * 0.03;
    // Patches tens of km across, each blinking on and off with its own period of 3 to 15 s.
    vec2 pp = vec2(xd, zf) / 48.0;
    pp += 0.7 * (vec2(noise2(pp * 0.7 + 3.1), noise2(pp * 0.7 + 8.7)) - 0.5);
    vec2 cell = floor(pp);
    vec2 jit = (vec2(hash2(cell + 7.1), hash2(cell + 3.3)) - 0.5) * 0.25;
    float rad = 0.2 + 0.2 * hash2(cell + 1.9);
    float blob = smoothstep(rad, rad * 0.45, length(fract(pp) - 0.5 - jit)) * step(0.42, hash2(cell));
    float period = 3.0 + 12.0 * hash2(cell + 5.5);
    float on = smoothstep(-0.3, 0.5, sin(6.2832 * (t / period + hash2(cell + 9.2))));
    glow += uPulse * mix(0.12, blob * on, detail) * exp(-pow((zf - 230.0) / 170.0, 2.0)) * slant * 0.1;
    gL.y += glow;

    // The arcs. Each is traced only along the stretch of the ray whose field lines can reach it
    // (its foot never strays more than reach km from its mean), between 88 and 700 km up: high
    // enough that even the red tops of the tallest rays have faded out on their own (traced only
    // to 420 km, they were still a third as bright there and ended in a hard edge overhead).
    float qa = COTI * (1.0 - dy * dy) / (2.0 * RE);
    float sLo = distTo(88.0, dy);
    float sHi = min(distTo(700.0, dy), 2600.0);
    float reach = 105.0 + 40.0 * uFolds + 60.0 * uSurge.y + 40.0 * gStir;
    for (int a = 0; a < 3; a++) {
      float Z = a == 0 ? uZ.x : (a == 1 ? uZ.y : uZ.z);
      float ph = a == 0 ? 0.0 : (a == 1 ? 2.1 : 4.4);
      float strength = a == 0 ? uI.x : (a == 1 ? uI.y : uI.z);
      float sa = max(sLo, distToFoot(Z - reach, qa, qb));
      float sb = min(sHi, distToFoot(Z + reach, qa, qb));
      if (sb <= sa || strength < 0.01) continue;
      float ds = (sb - sa) / n;
      float fp = 0.0;
      // A contact: consecutive steps near the sheet, gathered into one, so a line of sight that
      // runs along a sheet for a long way (looking up the field) still costs one call to sheet().
      float runCol = 0.0;
      float runNear = 1e9;
      float runAt = sa;
      for (int i = 0; i <= MAX_STEPS + 1; i++) {
        if (float(i) > n + 1.0) break;
        bool last = float(i) > n;
        float s = sa + ds * float(i);
        float fc = last ? 1e9 : footOff(s, d, Z, ph, t);
        // A step that crosses the sheet or comes within 24 km of it (a fold can bend back toward
        // the line of sight between two samples) is gone over in four, the slab's light integrated
        // exactly on each, and the contact's light taken where the line of sight is nearest it.
        bool cross = fp * fc < 0.0;
        // A second crossing is a second contact (another fold, at another height): light the first.
        if (cross && runNear == 0.0 && i > 0) {
          sheet(runAt, d, Z, ph, strength, t, min(runCol, 16.0));
          runCol = 0.0;
          runNear = 1e9;
        }
        if (!last && i > 0 && (cross || min(abs(fp), abs(fc)) < 24.0)) {
          float q = 0.25 * ds;
          float s0 = s - ds;
          // Anti-aliasing by prefiltering: one pixel of the aurora's picture spans s/uF km at this
          // distance, and across a fold's edge the sheet's offset changes up to about twice that
          // from one pixel to the next. Widening the profile to match keeps every edge at least a
          // pixel soft, so a sheet thinner than a pixel can't come out as a staircase.
          float px = 1.8 * s / uF;
          float wide = sqrt(SLAB_T * SLAB_T + px * px);
          float fa = fp;
          if (abs(fa) < runNear) {
            runNear = abs(fa);
            runAt = s0;
          }
          for (int k = 1; k <= 4; k++) {
            float sk = s0 + q * float(k);
            float fk = k == 4 ? fc : footOff(sk, d, Z, ph, t);
            runCol += slab(fa, fk, q, wide);
            if (fa * fk < 0.0) {
              if (runNear > 0.0) runAt = sk - q + q * fa / (fa - fk);
              runNear = 0.0;
            } else if (abs(fk) < runNear) {
              runNear = abs(fk);
              runAt = sk;
            }
            fa = fk;
          }
        } else if (runCol > 0.0) {
          // Brightest where the line of sight runs along the sheet (a fold's edge), up to about
          // four times face-on.
          if (runCol > 0.02) sheet(runAt, d, Z, ph, strength, t, min(runCol, 16.0));
          runCol = 0.0;
          runNear = 1e9;
        }
        fp = fc;
      }
    }
  }

  // Extinction through the air mass, then each line in the colour a camera gives it, on a
  // film-like curve: the brightest cores pale toward mint rather than clip.
  vec3 L = gL * vec3(exp(-0.20 * X), exp(-0.14 * X), exp(-0.09 * X));
  vec3 light = (L.y * vec3(0.12, 1.0, 0.34) + L.x * vec3(1.0, 0.2, 0.55) + L.z * vec3(1.0, 0.06, 0.17)) * uExposure;
  return sky + 1.0 - exp(-light);
}

void main() {
  float t = uTime;
  float cp = cos(uPitch), sp = sin(uPitch);
  gFold = vec3(0.02, 0.05, 0.12) * t + vec3(0.05, 0.16, 0.4) * uFoldT;

  // The pointer, through the same lens.
  vec2 pc = uPointer - vec2(0.5 * uRes.x, uCy);
  vec3 pcam = normalize(vec3(pc.x, pc.y, uF));
  vec3 pd = vec3(pcam.x, pcam.y * cp + pcam.z * sp, -pcam.y * sp + pcam.z * cp);
  gBearing = pd.x / max(pd.z, 0.1);
  gStir = uStir;

  vec2 c = gl_FragCoord.xy - vec2(0.5 * uRes.x, uCy);
  vec3 cam = normalize(vec3(c.x, c.y, uF));
  vec3 d = vec3(cam.x, cam.y * cp + cam.z * sp, -cam.y * sp + cam.z * cp);
  // Only the light is drawn (the night is the page behind this canvas): how much brighter it
  // makes a sky of the night's own brightness, so faint light adds as gently as it does there.
  vec3 night = vec3(0.004, 0.011, 0.015);
  gl_FragColor = vec4(pow(night + scene(d, t, uSteps), vec3(1.0 / 2.2)) - pow(night, vec3(1.0 / 2.2)), 1.0);
}
`;

// Shrink a picture to a quarter of its size, averaging 4×4 of its pixels; uCut keeps only what is
// brighter than the night sky, so only the aurora glows.
const BLUR_FRAG = `
precision mediump float;
uniform sampler2D uSrc;
uniform vec2 uTexel;
uniform vec2 uSize;
uniform float uCut;
void main() {
  vec2 uv = gl_FragCoord.xy / uSize;
  vec3 c = texture2D(uSrc, uv + uTexel * vec2(-1.0, -1.0)).rgb + texture2D(uSrc, uv + uTexel * vec2(1.0, -1.0)).rgb
    + texture2D(uSrc, uv + uTexel * vec2(-1.0, 1.0)).rgb + texture2D(uSrc, uv + uTexel * vec2(1.0, 1.0)).rgb;
  gl_FragColor = vec4(max(c * 0.25 - uCut, 0.0), 1.0);
}
`;

// The screen: the aurora and its glow; below the far waterline, their image in the lake.
const SCREEN_FRAG = `
precision highp float;
uniform sampler2D uSky;
uniform sampler2D uGlow;
uniform sampler2D uHaze;
uniform vec2 uRes;
uniform vec2 uWater;
uniform float uTime;

float hash2(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123); }
float noise2(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash2(i), hash2(i + vec2(1.0, 0.0)), f.x), mix(hash2(i + vec2(0.0, 1.0)), hash2(i + vec2(1.0, 1.0)), f.x), f.y);
}
vec3 lit(vec2 q) {
  vec2 uv = q / uRes;
  return texture2D(uSky, uv).rgb + 0.4 * texture2D(uGlow, uv).rgb + 0.55 * texture2D(uHaze, uv).rgb;
}

void main() {
  vec2 p = gl_FragCoord.xy;
  vec3 col = vec3(0.0);
  if (p.y >= uWater.x) {
    col = lit(p);
  } else if (p.y >= uWater.y) {
    // The lake is a mirror: each point shows the sky as far above the waterline as it lies below
    // it. Water is never quite flat, so the image shivers along rows of ripples, finer toward the
    // far shore, and every light is drawn out toward the viewer. Seen this low, calm water
    // reflects most of the light.
    float depth = (uWater.x - p.y) / (uWater.x - uWater.y);
    vec2 w = p / uRes.y;
    float ripple = noise2(vec2(w.x * (30.0 - 16.0 * depth) + uTime * 0.05, w.y * (260.0 - 150.0 * depth) + uTime * 0.4)) - 0.5;
    float amp = uRes.y * (0.001 + 0.006 * depth);
    vec2 q = vec2(p.x + ripple * amp * 0.6, min(2.0 * uWater.x - p.y + ripple * amp * 2.0, uRes.y - 1.0));
    float smear = uRes.y * 0.007 * (0.4 + depth);
    col = (0.5 * lit(q) + 0.3 * lit(q - vec2(0.0, smear)) + 0.2 * lit(q - vec2(0.0, 2.0 * smear))) * mix(0.92, 0.72, depth);
  }
  // Light over the page's own night, premultiplied: the stars behind show through faint aurora
  // and drown in bright aurora, as they do.
  float a = clamp(max(col.r, max(col.g, col.b)) * 1.15, 0.0, 1.0);
  col = clamp(col + (hash2(p) - 0.5) / 255.0 * step(0.01, a), 0.0, a);
  gl_FragColor = vec4(col, a);
}
`;

/** Where the horizon (elevation 0) falls, as a fraction of the height from the top. */
const HORIZON = 0.62;

/**
 * Quality of the aurora's own picture, highest first: its width and pixel budget, and the steps
 * each arc is traced in. It is soft, so it renders at a fraction of the screen's pixels and is
 * scaled up; slow frames step down a level, fast ones step back up.
 */
const LEVELS = [
  { w: 1040, px: 620_000, steps: 14 },
  { w: 880, px: 450_000, steps: 13 },
  { w: 740, px: 320_000, steps: 12 },
  { w: 620, px: 220_000, steps: 11 },
  { w: 500, px: 150_000, steps: 10 },
  { w: 400, px: 100_000, steps: 8 },
];

/**
 * The lens: pitched 10° up on wide screens; on narrow ones a wider lens (at least 64° across),
 * tilted further up so the horizon stays at the same height on the screen.
 */
function camera(width: number, height: number) {
  const tall = ((HORIZON - 0.5) * height) / Math.tan((10 * Math.PI) / 180);
  const f = Math.min(tall, width / (2 * Math.tan((32 * Math.PI) / 180)));
  return { f, pitch: Math.atan(((HORIZON - 0.5) * height) / f) };
}

/**
 * Where an SVG height in the land (night-land.tsx) falls, in pixels up from the bottom of the
 * first screen: the land is drawn `xMidYMax slice` in a box 40 px wider than the screen each side.
 */
function landUp(ySvg: number, cssW: number, screenH: number) {
  const s = Math.max((cssW + 80) / LAND_W, screenH / LAND_H);
  return (LAND_H - ySvg) * s;
}

/*
 * One sky clock for the whole site, in seconds of aurora time. The live sky advances it while it
 * is on screen; the still sky on other pages draws the moment it stopped, so both show the same
 * aurora, and coming back home resumes from there. Kept in memory across client navigations and
 * in sessionStorage across reloads; a first visit opens during a breakup (OPENING_TIME).
 */
const SKY_KEY = "boreal-sky-time-v2";
const SKY_PAUSED = "boreal:sky-paused";
let skyClock: number | null = null;

function skyTime(): number {
  if (skyClock !== null) return skyClock;
  try {
    const saved = Number(sessionStorage.getItem(SKY_KEY));
    if (saved > 0) return (skyClock = saved);
  } catch {
    // Storage blocked: start fresh.
  }
  return (skyClock = OPENING_TIME);
}

function setSkyTime(t: number, persist: boolean) {
  skyClock = t;
  if (!persist) return;
  try {
    sessionStorage.setItem(SKY_KEY, t.toFixed(2));
  } catch {
    // Storage blocked: memory still carries it within this visit.
  }
}

type Uniforms = Record<string, WebGLUniformLocation | null>;

/** Compile and start linking a program without waiting for it; `attribs` fixes attribute slots. */
function program(gl: WebGLRenderingContext, vert: string, frag: string, attribs: string[]) {
  const p = gl.createProgram()!;
  for (const [type, src] of [[gl.VERTEX_SHADER, vert], [gl.FRAGMENT_SHADER, frag]] as const) {
    const s = gl.createShader(type)!;
    gl.shaderSource(s, src);
    gl.compileShader(s);
    gl.attachShader(p, s);
  }
  attribs.forEach((name, i) => gl.bindAttribLocation(p, i, name));
  gl.linkProgram(p);
  return p;
}

function uniforms(gl: WebGLRenderingContext, p: WebGLProgram): Uniforms {
  const out: Uniforms = {};
  const n = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS) as number;
  for (let i = 0; i < n; i++) {
    const name = gl.getActiveUniform(p, i)!.name;
    out[name] = gl.getUniformLocation(p, name);
  }
  return out;
}

/** A texture to render into, with its framebuffer; `size` (re)allocates it. */
function target(gl: WebGLRenderingContext) {
  const tex = gl.createTexture()!;
  gl.bindTexture(gl.TEXTURE_2D, tex);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  const fbo = gl.createFramebuffer()!;
  gl.bindFramebuffer(gl.FRAMEBUFFER, fbo);
  gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, tex, 0);
  const t = {
    tex,
    fbo,
    w: 0,
    h: 0,
    size(w: number, h: number) {
      if (w === t.w && h === t.h) return;
      t.w = w;
      t.h = h;
      gl.bindTexture(gl.TEXTURE_2D, tex);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, w, h, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
    },
  };
  return t;
}

const smooth = (a: number, b: number, x: number) => {
  const k = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return k * k * (3 - 2 * k);
};

/**
 * How far the home page looks up, as a share of the screen's height: over the hero the frame is
 * all sky (the Plough 30 to 37 degrees up in the north-north-west, Polaris near the top), the
 * horizon a fifth of a screen below its bottom edge. The camera looks down as the page scrolls,
 * until at the finale it rests on the land, the lake and the aurora over them.
 *
 * The look is a shift of the lens, not a turn of it (as a view camera's rising front): the
 * picture slides as a whole, so the stars and the land (SVG, moved by CSS) and the aurora (drawn
 * through the same shifted lens) always stay together. globals.css starts the hero there
 * (.night-hero .look), before any script.
 */
export const LOOK_UP = 0.6;

/**
 * How much this device can take. Low: a software renderer, an old mobile or integrated GPU, 2 GB
 * of memory or less, two cores, or data saver on: the still sky. Mid: phones and tablets, and
 * machines with 4 GB or four cores: the live sky, lighter. High: everything else.
 */
function deviceTier(gl: WebGLRenderingContext): "low" | "mid" | "high" {
  const nav = navigator as Navigator & { deviceMemory?: number; connection?: { saveData?: boolean } };
  if (nav.connection?.saveData) return "low";
  const memory = nav.deviceMemory ?? 8;
  const cores = nav.hardwareConcurrency ?? 8;
  const info = gl.getExtension("WEBGL_debug_renderer_info");
  const gpu = info ? String(gl.getParameter(info.UNMASKED_RENDERER_WEBGL)) : "";
  if (/SwiftShader|llvmpipe|Software|Mali-[4T]|Mali-G(31|51|52)|Adreno \(TM\) [2-5]\d\d|PowerVR|Intel\(R\) HD Graphics [2-4]\d{3}/i.test(gpu)) return "low";
  if (memory <= 2 || cores <= 2) return "low";
  if (window.matchMedia("(pointer: coarse)").matches || memory <= 4 || cores <= 4) return "mid";
  return "high";
}

/**
 * Run the aurora on a canvas that is on screen. Returns how to stop it. The shaders compile off
 * the main thread where the browser allows; until its first frame the canvas is clear, so the
 * page never waits on it.
 */
function runSky(canvas: HTMLCanvasElement, live: boolean) {
  const gl = canvas.getContext("webgl", { antialias: false, alpha: true, premultipliedAlpha: true, depth: false, stencil: false, powerPreference: "low-power" });
  const root = canvas.closest<HTMLElement>(".night-root");
  let dead = false;
  let stop = () => {};

  // The page's shape, read once and again only when it changes size: reading layout every frame
  // while also writing styles makes the browser lay the page out again mid-scroll.
  let docRoom = 1;
  let finaleTop = Infinity;
  let finaleStop = 1;
  let viewH = 1;
  // The finale, when it is pinned and the see-through footer rises over it (desktop).
  let pinned: HTMLElement | null = null;
  const measurePage = () => {
    viewH = window.innerHeight || 1;
    docRoom = Math.max(1, document.documentElement.scrollHeight - viewH);
    // The finale is pinned (sticky): where it starts is where its wrapper does.
    const el = document.querySelector<HTMLElement>("[data-finale]");
    pinned = el && getComputedStyle(el).position === "sticky" ? el : null;
    const box = el && "deckSticky" in el.dataset ? el.parentElement : el;
    const header = document.querySelector("[data-site-header]")?.getBoundingClientRect().height ?? 0;
    finaleTop = box ? box.getBoundingClientRect().top + window.scrollY : Infinity;
    finaleStop = Math.max(1, finaleTop - header);
  };
  measurePage();
  const pageSize = new ResizeObserver(measurePage);
  pageSize.observe(document.body);
  // How far down the page the reader is, 0 to 1.
  const scrolled = () => Math.min(1, Math.max(0, window.scrollY / docRoom));
  // How much of the page's last screen (the finale, app/page.tsx) is in view, 0 to 1.
  const finale = () => Math.min(1, Math.max(0, 1 - (finaleTop - window.scrollY) / viewH));
  // How far the camera has come down from the hero's sky to the finale's land, 0 to 1. Between them
  // it keeps to the clear sky, sinking only a little, so no mountain or tree ever comes up behind
  // the words; the land arrives once, with the turn to the finale.
  const descent = () => {
    const y = window.scrollY;
    const turn = Math.max(1, finaleStop - viewH);
    if (y <= turn) return 0.03 * Math.max(0, y / turn);
    return 0.03 + 0.97 * Math.min(1, (y - turn) / Math.max(1, finaleStop - turn));
  };

  // What the scroll moves, written straight onto those elements (not as a custom property on the
  // night root, which would restyle its whole SVG subtree every frame): the land's depths, the
  // hero's scrim and the reading shade.
  const layers = root ? [...root.querySelectorAll<HTMLElement>(".look")].map((el) => ({ el, k: Number(el.style.getPropertyValue("--k")) || 1 })) : [];
  const heroScrim = root?.querySelector<HTMLElement>(".sky-scrim-hero") ?? null;
  const readShade = root?.querySelector<HTMLElement>("[data-read-shade]") ?? null;
  let shaded = -1;
  const shade = (p: number, end: number) => {
    // Past the hero the words get an even shade; it clears as the finale comes up, whose own
    // gradient (globals.css, .finale-shade) shades only where its words are.
    const read = 0.5 * smooth(0.015, 0.09, p) * (1 - 0.94 * smooth(0.2, 0.95, end));
    if (Math.abs(read - shaded) < 0.004) return;
    shaded = read;
    if (readShade) readShade.style.opacity = read.toFixed(3);
    if (heroScrim) heroScrim.style.opacity = (1 - smooth(0.015, 0.09, p)).toFixed(3);
  };

  // As the footer rises over the pinned finale, the finale's words and cards fade out under it, so
  // only the sky shows through the footer's tint (globals.css, .site-footer[data-cover]) and
  // nothing reads behind its text.
  let covered = -1;
  const cover = () => {
    if (!pinned) return;
    const k = Math.min(1, Math.max(0, (window.scrollY - finaleStop) / (viewH * 0.45)));
    const o = 1 - k * k * (3 - 2 * k);
    if (o === covered) return;
    covered = o;
    pinned.style.opacity = o === 1 ? "" : o.toFixed(3);
  };

  // Where the camera looks (live, on the home page): `drop` is how far the horizon sits below
  // where it is at the finale, in CSS pixels; each depth of the land moves by drop × its --k.
  let shownDrop = "";
  const placeLook = (drop: number) => {
    const px = drop.toFixed(1);
    if (px === shownDrop) return;
    shownDrop = px;
    for (const { el, k } of layers) el.style.translate = `0 ${(drop * k).toFixed(1)}px`;
  };
  // The aurora shows on the finale only (live, on the home page): its layer fades in once the slide
  // has come to rest there and out as soon as it is left (globals.css, .aurora-veil). Everywhere
  // above, the Plough and the words have the dark to themselves, and the GPU isn't drawing it.
  const veil = live ? canvas.parentElement : null;
  let shownSky = false;
  let hiddenAt = -1e9;
  let movedAt = -1e9;
  const onMoved = () => {
    movedAt = performance.now();
  };
  if (live) window.addEventListener("scroll", onMoved, { passive: true });
  /** Whether the page is at its finale or past it (the footer slide is see-through over it): where
   *  the deck lands it, flush under the header, give or take a few pixels. A slide turn toward it
   *  counts from the moment it starts, so the aurora comes in with the turn. */
  let heading: number | null = null;
  const onGlide = (e: Event) => {
    heading = (e as CustomEvent<{ to: number }>).detail.to;
  };
  if (live) window.addEventListener(DECK_GLIDE, onGlide);
  const there = (y: number) => y >= finaleStop - Math.max(8, viewH * 0.02);
  const onFinale = () => {
    // A turn that has landed (or been taken over by an ordinary scroll) no longer decides.
    if (heading !== null && Math.abs(window.scrollY - heading) < 2) heading = null;
    return there(heading ?? window.scrollY);
  };
  /** Shown now: on the finale or on the way there. */
  const atFinale = (now: number) => onFinale() && (heading !== null || now - movedAt > 160);
  const showSky = (on: boolean) => {
    if (!veil || on === shownSky) return;
    shownSky = on;
    if (on) veil.dataset.shown = "";
    else {
      delete veil.dataset.shown;
      hiddenAt = performance.now();
    }
  };
  /** Faded right out (the fade takes 600 ms): nothing to draw. */
  const unseen = (now: number) => !shownSky && now - hiddenAt > 700;
  const heroDrop = () => LOOK_UP * (canvas.getBoundingClientRect().height || viewH);

  // No WebGL: the illustration alone, still looking down as the page scrolls.
  if (!gl) {
    if (!live) return () => pageSize.disconnect();
    const onScroll = () => {
      placeLook(heroDrop() * (1 - descent()));
      shade(scrolled(), finale());
      cover();
    };
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => {
      pageSize.disconnect();
      window.removeEventListener("scroll", onMoved);
      window.removeEventListener(DECK_GLIDE, onGlide);
      window.removeEventListener("scroll", onScroll);
    };
  }
  // Low-end devices, and people who ask for less motion, get the still sky: one frame, no loop.
  const tier = deviceTier(gl);
  const calm = !live || tier === "low" || window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  const programs = {
    sky: program(gl, QUAD_VERT, SKY_FRAG, ["p"]),
    blur: program(gl, QUAD_VERT, BLUR_FRAG, ["p"]),
    screen: program(gl, QUAD_VERT, SCREEN_FRAG, ["p"]),
  };
  const parallel = gl.getExtension("KHR_parallel_shader_compile");
  const all = Object.values(programs);
  const wait = () => {
    if (dead) return;
    if (parallel && !all.every((p) => gl.getProgramParameter(p, parallel.COMPLETION_STATUS_KHR))) return void setTimeout(wait, 20);
    // If a shader fails on this GPU, the CSS night stays.
    const failed = all.find((p) => !gl.getProgramParameter(p, gl.LINK_STATUS));
    if (failed) console.warn("The night sky's shaders did not link:", gl.getProgramInfoLog(failed));
    else stop = start();
  };

  const start = () => {
    const uni = { sky: uniforms(gl, programs.sky), blur: uniforms(gl, programs.blur), screen: uniforms(gl, programs.screen) };
    const quad = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, quad);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
    const sky = target(gl);
    const glow = target(gl);
    const haze = target(gl);
    gl.clearColor(0, 0, 0, 0);

    // Mid-range devices start a few steps down and draw fewer frames; the live loop adjusts.
    let level = calm ? (tier === "low" ? 4 : 0) : tier === "mid" ? 3 : 0;
    const frameGap = tier === "mid" ? 40 : 30;
    let cssW = 0;
    let screenH = 0;
    let scale = 1;
    let dpr = 1;
    const resize = () => {
      const rect = canvas.getBoundingClientRect();
      cssW = Math.max(1, rect.width);
      screenH = Math.max(1, rect.height);
      // The screen itself only scales the aurora up and ripples the lake: 1.5 pixels per CSS pixel
      // is as sharp as that gets, within a budget of about 2 megapixels.
      dpr = Math.min(window.devicePixelRatio || 1, 1.5, Math.sqrt(2_000_000 / (cssW * screenH)));
      canvas.width = Math.round(cssW * dpr);
      canvas.height = Math.round(screenH * dpr);
      const q = LEVELS[level];
      scale = Math.min(dpr, q.w / cssW, Math.sqrt(q.px / (cssW * screenH)));
      sky.size(Math.max(2, Math.round(cssW * scale)), Math.max(2, Math.round(screenH * scale)));
      glow.size(Math.ceil(sky.w / 4), Math.ceil(sky.h / 4));
      haze.size(Math.ceil(glow.w / 4), Math.ceil(glow.h / 4));
    };

    // The pointer and how stirred the sky is; the live sky eases toward them.
    let pointerX = 0.5;
    let pointerY = 0.7;
    let targetX = 0.5;
    let targetY = 0.7;
    let stir = 0;

    const fullScreen = (p: WebGLProgram) => {
      gl.useProgram(p);
      gl.bindBuffer(gl.ARRAY_BUFFER, quad);
      gl.enableVertexAttribArray(0);
      gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
    };
    const shrink = (from: ReturnType<typeof target>, to: ReturnType<typeof target>, cut: number) => {
      gl.bindFramebuffer(gl.FRAMEBUFFER, to.fbo);
      gl.viewport(0, 0, to.w, to.h);
      gl.bindTexture(gl.TEXTURE_2D, from.tex);
      gl.uniform2f(uni.blur.uTexel, 1 / from.w, 1 / from.h);
      gl.uniform2f(uni.blur.uSize, to.w, to.h);
      gl.uniform1f(uni.blur.uCut, cut);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
    };
    let lightShown = -1;
    let shown = false;
    // The aurora comes up over a few seconds from its first frame, as a real one does, and with it
    // everything it lights: the glow in the low air, the lake, the snow. The rise counts frames,
    // not the wall clock, at most 1/20 s each: a page busy hydrating can't make it leap ahead.
    // On the home page the aurora is drawn full and faded in by CSS instead (globals.css,
    // .aurora-canvas), so the GPU isn't redrawing it while the hero's opening plays.
    let rise = calm || live ? 1 : 0;
    let lastNow = -1;
    // Looking down (live, on the home page): the night stays behind the whole page; over the hero
    // the camera looks up into the sky, and as the page scrolls it comes down to the land and the
    // lake. `drop` (CSS pixels, see LOOK_UP) shifts the lens; the land's layers move by the same.
    let drop = live ? heroDrop() * (1 - descent()) : 0;
    // The reward for reading to the end: once the finale is up and the aurora fading in, a substorm
    // builds where the arcs already are, as a real one does: they brighten, break into rays and
    // folds, a surge runs west along them, the hem turns pink under the hardest electrons, and the
    // tallest rays take on oxygen's red a few seconds later. The arcs don't move nearer: the fade is
    // the whole entrance. It lets go slowly on the way back up.
    // `reward` runs 0 to 1; what is drawn uses its eased value.
    let reward = 0;
    let breakAt = -1;
    const draw = (t: number, now: number) => {
      if (!calm && lastNow >= 0) rise = Math.min(1, rise + Math.min(Math.max(now - lastNow, 0), 0.05) / 4.5);
      lastNow = now;
      const up = rise * rise * (3 - 2 * rise);
      const r = reward * reward * (3 - 2 * reward);
      const base = skyState(t);
      // The breakup's own clock, in sky seconds since it began: a flash within a few seconds that
      // overshoots and settles, arcs spreading poleward over half a minute, a surge running west
      // at 3 km/s, and oxygen's red coming in last, over about 8 s, as its slow light does.
      const since = breakAt >= 0 ? Math.max(0, t - breakAt) : 0;
      const flash = 1 - Math.exp(-since / 2.5);
      const burst = flash * (1 + 0.25 * Math.exp(-since / 9));
      const spread = 1 - Math.exp(-since / 30);
      const mix = (a: number, b: number) => a + (b - a) * r;
      const state =
        r > 0
          ? {
              ...base,
              // Bright, but short of the tone curve's white; the arcs stay where they are.
              arcI: [mix(base.arcI[0], 1.7 * burst), mix(base.arcI[1], 1.15 * burst), mix(base.arcI[2], 0.8 * burst)] as [number, number, number],
              rays: mix(base.rays, 1),
              folds: mix(base.folds, 1),
              surgeX: mix(base.surgeX, 260 - 3 * since),
              surge: mix(base.surge, 0.9 * flash * Math.exp(-since / 45)),
              hard: mix(base.hard, 0.9 * flash * (1 - 0.3 * spread)),
              red: mix(base.red, 0.62 * (1 - Math.exp(-since / 8))),
              diffuse: mix(base.diffuse, 0.75),
              light: mix(base.light, Math.min(1, 0.85 * burst)),
            }
          : { ...base };
      const drift = skyDrift(t);
      const g = galaxy(t);
      const W = canvas.width;
      const H = canvas.height;
      const water = landUp(Y_WATER, cssW, screenH) - drop;
      const lakeBottom = landUp(Y_LAKE_BOTTOM, cssW, screenH) - drop;

      // 1. The aurora, small, above the far waterline only.
      const cam = camera(sky.w, sky.h);
      const u = uni.sky;
      fullScreen(programs.sky);
      gl.bindFramebuffer(gl.FRAMEBUFFER, sky.fbo);
      gl.viewport(0, 0, sky.w, sky.h);
      gl.clear(gl.COLOR_BUFFER_BIT);
      gl.enable(gl.SCISSOR_TEST);
      gl.scissor(0, Math.max(0, Math.floor(water * scale) - 2), sky.w, sky.h);
      gl.uniform2f(u.uRes, sky.w, sky.h);
      // The shifted lens: the screen's middle sees `drop` above the lens's own axis.
      gl.uniform1f(u.uCy, sky.h / 2 - drop * (sky.h / screenH));
      gl.uniform1f(u.uF, cam.f);
      gl.uniform1f(u.uPitch, cam.pitch);
      gl.uniform1f(u.uTime, t);
      gl.uniform1f(u.uExposure, 0.06 * up);
      gl.uniform1f(u.uRise, up);
      gl.uniform2f(u.uPointer, pointerX * sky.w, pointerY * sky.h);
      gl.uniform1f(u.uStir, stir);
      gl.uniform3f(u.uZ, ...state.arcZ);
      gl.uniform3f(u.uI, ...state.arcI);
      gl.uniform1f(u.uRays, state.rays);
      gl.uniform1f(u.uFolds, state.folds);
      gl.uniform2f(u.uDrift, drift.rayKm, drift.raySpeed);
      gl.uniform1f(u.uFoldT, drift.foldT);
      gl.uniform2f(u.uSurge, state.surgeX, state.surge);
      gl.uniform1f(u.uHard, state.hard);
      gl.uniform1f(u.uRed, state.red);
      gl.uniform1f(u.uPulse, state.pulse);
      gl.uniform1f(u.uDiffuse, state.diffuse);
      gl.uniform1f(u.uLight, state.light * up);
      gl.uniform1f(u.uSteps, LEVELS[level].steps);
      gl.uniform3f(u.uGalN, ...g.pole);
      gl.uniform3f(u.uGalC, ...g.centre);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
      gl.disable(gl.SCISSOR_TEST);

      // 2. Its glow: the brighter light, blurred near and far.
      gl.useProgram(programs.blur);
      gl.activeTexture(gl.TEXTURE0);
      gl.uniform1i(uni.blur.uSrc, 0);
      shrink(sky, glow, 0.1);
      shrink(glow, haze, 0);

      // 3. The screen: aurora, glow, and the lake mirroring both.
      gl.useProgram(programs.screen);
      gl.bindFramebuffer(gl.FRAMEBUFFER, null);
      gl.viewport(0, 0, W, H);
      [sky, glow, haze].forEach((tx, i) => {
        gl.activeTexture(gl.TEXTURE0 + i);
        gl.bindTexture(gl.TEXTURE_2D, tx.tex);
      });
      gl.uniform1i(uni.screen.uSky, 0);
      gl.uniform1i(uni.screen.uGlow, 1);
      gl.uniform1i(uni.screen.uHaze, 2);
      gl.uniform2f(uni.screen.uRes, W, H);
      gl.uniform2f(uni.screen.uWater, Math.max(water, -1) * dpr, Math.max(lakeBottom, -2) * dpr);
      gl.uniform1f(uni.screen.uTime, t);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
      gl.activeTexture(gl.TEXTURE0);

      if (!shown) {
        shown = true;
        canvas.dataset.ready = "1";
      }
      // The snow's share of the aurora's light, rising with it from the illustration's own 0.35.
      // A style change repaints the land, so only on a change the eye would notice; the browser
      // glides between values (globals.css: @property --aurora-light), so the steps don't show.
      const snow = 0.35 + (state.light - 0.35) * up;
      if (root && Math.abs(snow - lightShown) > 0.06) {
        lightShown = snow;
        root.style.setProperty("--aurora-light", snow.toFixed(2));
      }
    };

    resize();
    draw(skyTime(), calm ? 0 : performance.now() / 1000);

    // Still (less motion, or a device that can't keep up): the sky as it was when the live one
    // last stopped. On the home page the camera still comes down as the page scrolls: the land
    // moves at once, the drawn sky slides with it and is drawn again once the page rests.
    if (calm) {
      let drawnAt = drop;
      const redraw = () => {
        drawnAt = drop;
        draw(skyTime(), 0);
        canvas.style.translate = "";
      };
      const ro = new ResizeObserver(() => {
        resize();
        redraw();
      });
      ro.observe(canvas);
      window.addEventListener(SKY_PAUSED, redraw);
      let rest = 0;
      const onScroll = () => {
        if (!live) return;
        const down = descent();
        drop = heroDrop() * (1 - down);
        placeLook(drop);
        shade(scrolled(), finale());
        cover();
        if (!onFinale()) showSky(false);
        else if (heading !== null && !shownSky) {
          redraw();
          showSky(true);
        }
        canvas.style.translate = `0 ${(drop - drawnAt).toFixed(1)}px`;
        clearTimeout(rest);
        // Once the page rests: drawn where the camera now is, and shown if that is the finale.
        rest = window.setTimeout(() => {
          redraw();
          showSky(onFinale());
        }, 160);
      };
      if (live) {
        onScroll();
        window.addEventListener("scroll", onScroll, { passive: true });
      }
      return () => {
        clearTimeout(rest);
        ro.disconnect();
        pageSize.disconnect();
        window.removeEventListener(SKY_PAUSED, redraw);
        window.removeEventListener("scroll", onScroll);
        window.removeEventListener("scroll", onMoved);
        window.removeEventListener(DECK_GLIDE, onGlide);
      };
    }

    // Live: the clock only runs while the sky is on screen, so leaving and coming back resumes it.
    let t = skyTime();
    const ro = new ResizeObserver(() => {
      resize();
      draw(t, performance.now() / 1000);
    });
    ro.observe(canvas);
    let visible = true;
    const pause = () => {
      setSkyTime(t, true);
      window.dispatchEvent(new Event(SKY_PAUSED));
    };
    const io = new IntersectionObserver(([entry]) => {
      visible = entry.isIntersecting;
      if (!visible) pause();
    });
    io.observe(canvas);

    // The aurora answers the pointer on the finale, where it is the reward: where the pointer
    // moves, the arcs brighten and lean toward the viewer, then settle over a couple of seconds. No
    // click needed. Everywhere above it, where people read, the sky keeps to itself.
    let lastMove = 0;
    const inFinale = (e: PointerEvent) => e.target instanceof Element && !!e.target.closest("[data-finale]");
    const onMove = (e: PointerEvent) => {
      if (e.pointerType === "touch") return;
      if (!inFinale(e)) return;
      const rect = canvas.getBoundingClientRect();
      if (e.clientY > rect.bottom || e.clientY < rect.top) return;
      const x = (e.clientX - rect.left) / Math.max(rect.width, 1);
      const y = (rect.bottom - e.clientY) / Math.max(rect.height, 1);
      const now = performance.now();
      const speed = Math.hypot(x - targetX, y - targetY) / Math.max(now - lastMove, 8);
      lastMove = now;
      targetX = x;
      targetY = y;
      stir = Math.min(1, stir + Math.min(speed * 600, 2) * 0.11);
    };
    window.addEventListener("pointermove", onMove, { passive: true });
    // The hero's chart asks the sky to stir toward a star when someone points at or focuses it
    // (components/plough-art.tsx), so the picture and the aurora answer together.
    const onStir = (e: Event) => {
      const { x: cx, y: cy, amount } = (e as CustomEvent<SkyStir>).detail;
      const rect = canvas.getBoundingClientRect();
      targetX = Math.min(1, Math.max(0, (cx - rect.left) / Math.max(rect.width, 1)));
      targetY = Math.min(1, Math.max(0, (rect.bottom - cy) / Math.max(rect.height, 1)));
      stir = Math.min(1, stir + amount);
    };
    window.addEventListener(SKY_STIR, onStir);

    // Quality at the start: three frames timed through to the GPU's finish (a one-pixel read waits
    // for it). Over ~17 ms, a level down; under ~6 ms, a level up (a level costs about 1.4× the
    // one below, so that still leaves room). The median decides, so a single hiccup doesn't.
    let pinned = false;
    const probe = new Uint8Array(4);
    const samples: number[] = [];
    let gpuMs = 0;
    const measure = (t: number, now: number) => {
      const begun = performance.now();
      draw(t, now);
      gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, probe);
      samples.push(performance.now() - begun);
      if (samples.length < 3) return;
      gpuMs = [...samples].sort((a, b) => a - b)[1];
      samples.length = 0;
      const next = pinned ? level : gpuMs > 17 ? level + 1 : gpuMs < 6 ? level - 1 : level;
      if (next !== level && next >= 0 && next < LEVELS.length) {
        level = next;
        resize();
      }
    };

    let raf = 0;
    let last = 0;
    let frames = 0;
    let slow = 0;
    let frozen = false;
    let lookAt = -1;
    // Until the finale comes up the aurora is out of sight and not drawn; fading out, it is drawn
    // again only when the camera moves (so it never comes apart from the stars and the land). The
    // hero's opening, its picture and the reading in between get the GPU's time; the aurora moves
    // (and answers the pointer) at the page's end.
    let drawnDrop = Number.NaN;
    const loop = (now: number) => {
      raf = requestAnimationFrame(loop);
      if (!visible || document.hidden) {
        last = 0;
        return;
      }
      const p = scrolled();
      const end = finale();
      const down = descent();
      // The camera follows the scroll every frame, eased like a camera on a slow head.
      const want = heroDrop() * (1 - down);
      const tick = lookAt < 0 ? 0 : Math.min((now - lookAt) / 1000, 0.1);
      const step = lookAt < 0 ? 1 : Math.min(1, tick / 0.35);
      lookAt = now;
      drop += (want - drop) * step;
      if (Math.abs(want - drop) < 0.3) drop = want;
      placeLook(drop);
      shade(p, end);
      cover();
      // Shown as the turn to the finale starts (drawn first, where the camera now is; while it
      // fades in it follows the camera every frame); hidden as soon as the page heads back up.
      const home = atFinale(now);
      if (home && !shownSky) {
        drawnDrop = drop;
        draw(t, now / 1000);
        showSky(true);
      } else if (!home && !onFinale()) showSky(false);
      if (live && unseen(now)) {
        reward = 0;
        breakAt = -1;
        drawnDrop = Number.NaN;
        return;
      }
      // Fallen back to the still sky: drawn again only once the camera rests.
      if (frozen) {
        if (drop === want && Math.abs(drop - drawnDrop) >= 0.5) {
          drawnDrop = drop;
          draw(t, now / 1000);
        }
        return;
      }
      // The reward starts as the aurora fades in; it builds over about 3 s and fades over 7.
      reward = Math.min(1, Math.max(0, reward + (shownSky ? tick / 3 : -tick / 7)));
      if (reward > 0 && breakAt < 0) breakAt = t;
      if (reward === 0) breakAt = -1;
      if (live && !shownSky) {
        if (Math.abs(drop - drawnDrop) < 0.5) return;
        drawnDrop = drop;
        draw(t, now / 1000);
        return;
      }
      drawnDrop = Number.NaN;
      if (last && now - last < frameGap) return;
      const gap = last ? now - last : frameGap;
      const dt = last ? Math.min(gap / 1000, 0.1) : 0;
      last = now;
      frames++;
      // After the start, slowness is read from the frames themselves, never by stalling the GPU:
      // a level down when frames keep arriving late; at the lowest level, the still sky.
      if (frames > 40) {
        slow = slow * 0.95 + (gap > frameGap * 1.6 ? 0.05 : 0);
        if (slow > 0.5 && !pinned) {
          slow = 0;
          if (level < LEVELS.length - 1) {
            level++;
            resize();
          } else {
            frozen = true;
            return;
          }
        }
      }
      t += dt;
      setSkyTime(t, false);
      // Ease toward the pointer; the stir dies away over a couple of seconds.
      pointerX += (targetX - pointerX) * Math.min(1, dt * 3);
      pointerY += (targetY - pointerY) * Math.min(1, dt * 3);
      stir *= Math.exp(-dt / 1.8);
      // Time the GPU on frames 10, 20 and 30 only, to settle the starting level.
      if (frames === 10 || frames === 20 || frames === 30) measure(t, now / 1000);
      else draw(t, now / 1000);
    };
    raf = requestAnimationFrame(loop);
    const onHide = () => document.hidden && pause();
    document.addEventListener("visibilitychange", onHide);
    // For measuring: the current quality and GPU time, and a way to pin a level.
    Object.assign(canvas, {
      skyStats: () => ({ level, gpuMs, dpr, screen: [canvas.width, canvas.height], aurora: [sky.w, sky.h], steps: LEVELS[level].steps }),
      skyLevel: (n: number | null) => {
        pinned = n !== null;
        if (n !== null) level = Math.max(0, Math.min(LEVELS.length - 1, n));
        resize();
        draw(t, performance.now() / 1000);
      },
    });
    return () => {
      cancelAnimationFrame(raf);
      io.disconnect();
      ro.disconnect();
      pageSize.disconnect();
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("scroll", onMoved);
      window.removeEventListener(DECK_GLIDE, onGlide);
      window.removeEventListener(SKY_STIR, onStir);
      document.removeEventListener("visibilitychange", onHide);
      pause();
    };
  };

  wait();
  return () => {
    dead = true;
    stop();
    pinned?.style.removeProperty("opacity");
  };
}

/**
 * The aurora and its image in the lake, over the home hero's first screen, as a layer of light
 * between the illustration's sky and its land (components/night-land.tsx). Up to 30 frames a
 * second while it's on screen and the tab is visible, at a quality that adapts to the device; it
 * answers the pointer. For people who ask for less motion: one frame, at the sky clock's moment.
 * Where WebGL isn't available, the illustration stands as it is. It also sets `--aurora-light`
 * (0–1) on its night root, which the snow in the land uses to catch the aurora's light.
 */
export function AuroraSky({ live = false, className = "" }: { live?: boolean; className?: string }) {
  const ref = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = ref.current;
    if (!canvas) return;
    // While the live night is up, the page says so (globals.css: the footer lets it show through).
    // An effect, not a :has() rule: a home page Next keeps mounted but hidden runs no effects.
    const html = document.documentElement;
    if (live) html.setAttribute("data-night-live", "");
    let stop: (() => void) | null = null;
    const begin = () => {
      if (!stop && canvas.getBoundingClientRect().width > 1) stop = runSky(canvas, live);
    };
    const shown = new ResizeObserver(begin);
    shown.observe(canvas);
    begin();
    return () => {
      shown.disconnect();
      stop?.();
      if (live) html.removeAttribute("data-night-live");
    };
  }, [live]);

  return (
    <div className={`${className} ${live ? "aurora-veil" : ""}`}>
      <canvas ref={ref} className="absolute inset-0 size-full" />
    </div>
  );
}
