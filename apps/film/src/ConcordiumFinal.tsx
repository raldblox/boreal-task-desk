import { AbsoluteFill, Audio, Easing, Img, interpolate, OffthreadVideo, Sequence, staticFile, useCurrentFrame } from "remotion";

import { D } from "./ConcordiumDemo";
import { FONT, MONO } from "./theme";
import { Mark } from "./XProfile";

// The Concordium final film: the owner's own recording of one live testnet run, cut to about three
// minutes. Hermes connects (one wallet signature), asks in one casual message, posts a translation
// and a building photo for verified adults in the Philippines, the owner pays both in CCD, a worker
// proven by Concordium ID does the translation, the Reviewer checks it, the worker is paid, and the
// record is verified. The photo stays open: the place-based market.
//
// The recording jumps between Hermes, two Chrome profiles, the wallet and CCDExplorer. Each shot
// plays only the moments that matter (`cuts`, seconds in the recording), sped up to fit, and frames
// the one window in use (`view`), so viewers never watch a window switch. A narrator carries the
// story (public/vo/c*.mp3, vo-script.ts CONCORDIUM_FINAL_VO_SCRIPT); a caption names each step.
// Until the recording is in public/raw/, a shot without cuts shows a labelled placeholder.

const FPS = 30;
const s = (t: number) => Math.round(t * FPS);
const clamp = { extrapolateLeft: "clamp", extrapolateRight: "clamp" } as const;

/** The recording (1786×1080, re-encoded at 30 fps) and stills of the public pages it doesn't show. */
const RAW = { src: "raw/concordium-final.mp4", w: 1786, h: 1080 };
type Source = { src: string; w: number; h: number };
const STILL = {
  where: { src: "raw/stills/photo-where.jpg", w: 1495, h: 812 },
  record: { src: "raw/stills/record.png", w: 3200, h: 6806 },
  verify: { src: "raw/stills/verify.png", w: 3200, h: 3060 },
} satisfies Record<string, Source>;

/** A region of the source, as fractions of its width and height: [left, top, width]. The height follows 16:9. */
type View = [number, number, number];
/** The whole recording, cropped top and bottom to 16:9. */
const FULL: View = [0, 0.035, 1];

type Shot = {
  id: string;
  /** Seconds on screen. */
  dur: number;
  /** [from, to] seconds in the recording, played back to back, all at one speed to fill `dur`. */
  cuts?: [number, number][];
  /** A still instead of the recording, panned from `view` to `to`. */
  still?: Source;
  /** The region to frame; `to` slowly pushes in on a detail by the end. */
  view?: View;
  to?: View;
  caption?: [string, string];
};

type Beat =
  | { kind: "title"; dur: number }
  | { kind: "problem"; dur: number }
  | { kind: "act"; n: string; title: string; dur: number }
  | { kind: "shot"; shot: Shot }
  | { kind: "end"; dur: number };

/** The recording has the strict fail and the retry. False: `cPassed` replaces `cFailed` + `cRetry`. */
const STRICT = true;

// Seconds in the recording: 0:12 the ask, 0:56 Hermes asks to connect, 1:12 the approve page,
// 3:40 "Fund both?", 4:48 the pay page and wallet, 7:07 the worker's account and the task list,
// 7:32 claim, 8:56 submit, 11:00 the fail, 13:00 the repost, 16:44 the full answer, 18:24 passed,
// 19:50 "pay them now", 20:58 Paid, 21:56 the payout on CCDScan, 22:12 the worker's wallet.
const BEATS: Beat[] = [
  { kind: "title", dur: 11.2 },
  { kind: "problem", dur: 12 },
  { kind: "shot", shot: { id: "ask", dur: 13.8, cuts: [[15.5, 21], [54, 59]], view: [0.02, 0.04, 0.96], caption: ["In plain words", "One casual message to its agent"] } },
  { kind: "act", n: "01", title: "Who stands behind the agent", dur: 2 },
  { kind: "shot", shot: { id: "connect", dur: 6.5, cuts: [[59, 68]], view: [0.02, 0.04, 0.96], caption: ["Hermes asks to join", "A code and one approve link for its owner"] } },
  { kind: "shot", shot: { id: "approve", dur: 10, cuts: [[73, 86], [90, 101], [104, 110]], view: [0.03, 0.08, 0.92], caption: ["Concordium Agent Registry", "One wallet signature: its badge, its owner, its limits"] } },
  { kind: "act", n: "02", title: "Two tasks, paid up front", dur: 2 },
  { kind: "shot", shot: { id: "post", dur: 13.2, cuts: [[205, 213], [222, 238]], view: [0.02, 0.04, 0.96], caption: ["Hermes writes the tasks", "Only adults living in the Philippines, proven privately"] } },
  { kind: "shot", shot: { id: "fund", dur: 5, cuts: [[242, 257]], view: [0.02, 0.06, 0.94], caption: ["It asks before it spends", "The owner approves each payment"] } },
  { kind: "shot", shot: { id: "pay", dur: 9.5, cuts: [[289, 296], [301, 311], [318, 328]], view: [0.02, 0.04, 0.96], caption: ["Paid in CCD", "Held in escrow before anyone sees the task"] } },
  { kind: "act", n: "03", title: "Verified people do the work", dur: 2 },
  { kind: "shot", shot: { id: "worker", dur: 11, cuts: [[427, 434], [439, 447]], view: [0.02, 0.04, 0.96], caption: ["Concordium ID", "18 or older, lives in the Philippines. No name kept"] } },
  { kind: "shot", shot: { id: "place", dur: 9.8, still: STILL.where, view: [0.015, 0.0, 0.97], caption: ["Pinned to a place", "Photos within 200 m, with a challenge word"] } },
  { kind: "shot", shot: { id: "claim", dur: 8, cuts: [[452, 458], [462, 467], [537, 552]], view: [0.02, 0.04, 0.96], caption: ["Claim, write, submit", "A native speaker translates for the landlord"] } },
  { kind: "act", n: "04", title: "Checked, paid, on the record", dur: 2 },
  ...(STRICT
    ? ([
        { kind: "shot", shot: { id: "failed", dur: 12, cuts: [[662, 666], [692, 703]], view: [0.02, 0.02, 0.93], caption: ["A strict reviewer", "No back-translation: it fails, and the money goes back"] } },
        { kind: "shot", shot: { id: "retry", dur: 9, cuts: [[972, 980], [1006, 1013], [1105, 1117]], view: [0.02, 0.04, 0.96], caption: ["Posted again", "Complete this time: passed"] } },
      ] as Beat[])
    : ([{ kind: "shot", shot: { id: "passed", dur: 7, cuts: [[1105, 1117]], view: [0.02, 0.04, 0.96], caption: ["Reviewed", "Checked against the task and a public rulebook"] } }] as Beat[])),
  { kind: "shot", shot: { id: "paid", dur: 10, cuts: [[1190, 1197], [1202, 1205], [1261, 1266], [1318, 1324], [1332, 1337]], view: [0.02, 0.04, 0.96], caption: ["Paid now", "The owner releases it early: CCD, on chain"] } },
  { kind: "shot", shot: { id: "record", dur: 7, still: STILL.record, view: [0.08, 0.0, 0.84], to: [0.08, 0.3, 0.84], caption: ["One accountability record", "The badge, the owner, the proofs, the verdict, the money"] } },
  { kind: "shot", shot: { id: "verify", dur: 6.5, still: STILL.verify, view: [0.1, 0.03, 0.8], to: [0.16, 0.3, 0.68], caption: ["Anchored on Concordium", "Anyone can check it was never changed"] } },
  { kind: "shot", shot: { id: "open", dur: 6.5, cuts: [[946, 948.7], [950.1, 954.5]], view: [0.02, 0.04, 0.96], caption: ["Still open", "The building photo waits for someone who's there"] } },
  { kind: "end", dur: 11.5 },
];

/** Narration: each line starts `at` seconds into the beat with that id (shots by id, cards by kind). */
const VO_CUES: { key: string; beat: string; at: number }[] = [
  { key: "cHook", beat: "title", at: 1.2 },
  { key: "cProblem", beat: "problem", at: 0.6 },
  { key: "cAsk", beat: "ask", at: 0.3 },
  { key: "cConnect", beat: "connect", at: 0.3 },
  { key: "cPost", beat: "post", at: 0.3 },
  { key: "cFund", beat: "fund", at: 0.3 },
  { key: "cWorker", beat: "worker", at: 0.3 },
  { key: "cPlace", beat: "place", at: 0.3 },
  { key: "cClaim", beat: "claim", at: 0.5 },
  ...(STRICT
    ? [
        { key: "cFailed", beat: "failed", at: 0.3 },
        { key: "cRetry", beat: "retry", at: 0.4 },
      ]
    : [{ key: "cPassed", beat: "passed", at: 0.3 }]),
  { key: "cPaid", beat: "paid", at: 0.3 },
  { key: "cRecord", beat: "record", at: 0.3 },
  { key: "cOpen", beat: "open", at: 0.3 },
  { key: "cClose", beat: "end", at: 1.0 },
];

const beatDur = (b: Beat) => (b.kind === "shot" ? b.shot.dur : b.dur);
const beatId = (b: Beat) => (b.kind === "shot" ? b.shot.id : b.kind);
const STARTS: number[] = [];
let TOTAL = 0;
for (const b of BEATS) {
  STARTS.push(TOTAL);
  TOTAL += beatDur(b);
}
export const CONCORDIUM_FINAL_SECONDS = TOTAL;
export const CONCORDIUM_FINAL_FRAMES = s(TOTAL);
const startOf = (id: string) => STARTS[BEATS.findIndex((b) => beatId(b) === id)] ?? 0;

/** Arrival: rise 24 px and fade in, staged a beat apart. */
const useRise = (i: number) => {
  const frame = useCurrentFrame();
  const p = interpolate(frame, [s(0.15 + i * 0.14), s(0.8 + i * 0.14)], [0, 1], { ...clamp, easing: Easing.out(Easing.cubic) });
  return { opacity: p, transform: `translateY(${(1 - p) * 24}px)` };
};

/** The eyebrow needle: one of the mark's needles on its side, pointing at the label. */
const Needle = ({ color = D.teal }: { color?: string }) => (
  <svg width={28} height={5} viewBox="0 0 17.5 3" style={{ marginRight: 16, flexShrink: 0 }}>
    <path d="M17.5 1.5L7 0L0 1.5L7 3Z" fill={color} />
  </svg>
);

const Eyebrow = ({ children, color = D.teal, i = 0 }: { children: React.ReactNode; color?: string; i?: number }) => (
  <div style={{ display: "flex", alignItems: "center", fontFamily: MONO, fontSize: 22, fontWeight: 500, letterSpacing: "0.18em", textTransform: "uppercase", color, ...useRise(i) }}>
    <Needle color={color} />
    {children}
  </div>
);

/** Night sky: a faint teal-green aurora over a dark spruce ridge, drifting slowly. */
const Sky = () => {
  const frame = useCurrentFrame();
  const x = Math.sin(frame / 110) * 22;
  return (
    <svg width={1920} height={1080} viewBox="0 0 1920 1080" style={{ position: "absolute", inset: 0 }}>
      <defs>
        <linearGradient id="cf-sky" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#06161a" />
          <stop offset="1" stopColor={D.night} />
        </linearGradient>
        <linearGradient id="cf-ray" x1="0" y1="1" x2="0" y2="0">
          <stop offset="0" stopColor={D.teal} stopOpacity="0.5" />
          <stop offset="0.6" stopColor="#2aa39b" stopOpacity="0.16" />
          <stop offset="1" stopColor="#2aa39b" stopOpacity="0" />
        </linearGradient>
        <filter id="cf-soft" x="-20%" y="-20%" width="140%" height="140%">
          <feGaussianBlur stdDeviation="46" />
        </filter>
      </defs>
      <rect width="1920" height="1080" fill="url(#cf-sky)" />
      <g transform={`translate(${x} 0)`} filter="url(#cf-soft)">
        <path d="M760 560 C1060 420 1320 560 1560 470 S1860 440 2040 470 L2040 -60 C1500 40 1100 -40 760 120 Z" fill="url(#cf-ray)" opacity="0.7" />
        <path d="M960 640 C1220 520 1460 640 1700 560 S1900 540 2040 560 L2040 180 C1600 260 1300 200 960 300 Z" fill="url(#cf-ray)" opacity="0.5" />
      </g>
      <path d="M0 900 L220 840 L420 880 L640 800 L860 860 L1080 780 L1320 850 L1560 790 L1780 840 L1920 810 L1920 1080 L0 1080 Z" fill="#081619" />
    </svg>
  );
};

const Lockup = ({ i = 0, color = D.teal, ink = D.fg }: { i?: number; color?: string; ink?: string }) => (
  <div style={{ display: "flex", alignItems: "center", gap: 18, ...useRise(i) }}>
    <svg width={64} height={64} viewBox="0 0 32 32">
      <Mark color={color} />
    </svg>
    <div style={{ fontFamily: FONT, fontSize: 44, fontWeight: 600, letterSpacing: "-0.015em", color: ink }}>boreal.work</div>
  </div>
);

const Title = () => (
  <AbsoluteFill style={{ background: D.night, fontFamily: FONT, color: D.fg }}>
    <Sky />
    <div style={{ position: "absolute", inset: 128, display: "flex", flexDirection: "column", gap: 40 }}>
      <Lockup i={0} />
      <div style={{ height: 24 }} />
      <Eyebrow i={1}>Concordium Trusted Agents</Eyebrow>
      <div style={{ fontSize: 104, fontWeight: 300, lineHeight: 1.04, letterSpacing: "-0.04em", maxWidth: 1450, ...useRise(2) }}>
        Ground truth for AI agents, from verified people.
      </div>
      <div style={{ fontSize: 34, lineHeight: 1.45, color: D.muted, maxWidth: 1250, ...useRise(3) }}>
        An agent with a Verified by Concordium badge hires a person proven by Concordium ID, pays in CCD, and gets back work it can trust.
      </div>
    </div>
  </AbsoluteFill>
);

/** The two trust questions, from the deck's problem slide. */
const Problem = () => (
  <AbsoluteFill style={{ background: D.bg, fontFamily: FONT, color: D.fg, padding: 128, gap: 56, justifyContent: "center" }}>
    <Eyebrow i={0}>The problem</Eyebrow>
    <div style={{ fontSize: 76, fontWeight: 300, lineHeight: 1.08, letterSpacing: "-0.035em", maxWidth: 1500, ...useRise(1) }}>
      Agents can book, buy and write. They can’t be there in person.
    </div>
    <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 32, marginTop: 16 }}>
      {[
        ["01", "Who is the worker?", "Concordium ID proves only what a task needs."],
        ["02", "Who stands behind the agent?", "A Verified by Concordium badge, signed for by its owner."],
      ].map(([n, q, a], i) => (
        <div key={n} style={{ background: D.card, border: `1px solid ${D.border}`, borderRadius: 18, padding: "36px 40px", display: "flex", flexDirection: "column", gap: 14, ...useRise(2 + i * 6) }}>
          <div style={{ fontFamily: MONO, fontSize: 20, color: D.teal, letterSpacing: "0.18em" }}>{n}</div>
          <div style={{ fontSize: 44, fontWeight: 300, letterSpacing: "-0.025em" }}>{q}</div>
          <div style={{ fontSize: 28, color: D.muted, lineHeight: 1.4 }}>{a}</div>
        </div>
      ))}
    </div>
  </AbsoluteFill>
);

const Act = ({ n, title }: { n: string; title: string }) => (
  <AbsoluteFill style={{ background: D.bg, fontFamily: FONT, color: D.fg, justifyContent: "center", padding: 128, gap: 28 }}>
    <Eyebrow i={0}>{n}</Eyebrow>
    <div style={{ fontSize: 96, fontWeight: 300, letterSpacing: "-0.035em", ...useRise(1) }}>{title}</div>
  </AbsoluteFill>
);

/** Where a View of a source sits, in film pixels: the source scaled so the view's width fills 1920. */
const place = (src: Source, v: View) => {
  const scale = 1920 / (v[2] * src.w);
  return { scale, left: -v[0] * src.w * scale, top: -v[1] * src.h * scale };
};

const Footage = ({ shot }: { shot: Shot }) => {
  const frame = useCurrentFrame();
  const src = shot.still ?? RAW;
  if (!shot.still && !shot.cuts?.length) {
    return (
      <AbsoluteFill style={{ background: D.bg, alignItems: "center", justifyContent: "center", fontFamily: MONO, color: D.muted, fontSize: 28 }}>
        <div style={{ border: `2px dashed ${D.border}`, borderRadius: 18, padding: "48px 64px" }}>footage: {shot.id}</div>
      </AbsoluteFill>
    );
  }
  const a = place(src, shot.view ?? FULL);
  const b = place(src, shot.to ?? shot.view ?? FULL);
  const p = interpolate(frame, [s(0.3), s(shot.dur - 0.3)], [0, 1], { ...clamp, easing: Easing.inOut(Easing.cubic) });
  const scale = a.scale + (b.scale - a.scale) * p;
  const box = { position: "absolute", left: a.left + (b.left - a.left) * p, top: a.top + (b.top - a.top) * p, width: src.w * scale, height: src.h * scale, maxWidth: "none" } as const;
  const fade = interpolate(frame, [0, s(0.25)], [0, 1], clamp);
  if (shot.still) {
    return (
      <AbsoluteFill style={{ background: D.bg, overflow: "hidden", opacity: fade }}>
        <Img src={staticFile(shot.still.src)} style={box} />
      </AbsoluteFill>
    );
  }
  const cuts = shot.cuts!;
  const rate = cuts.reduce((n, [f, t]) => n + (t - f), 0) / shot.dur;
  let at = 0;
  return (
    <AbsoluteFill style={{ background: "#000", overflow: "hidden", opacity: fade }}>
      {cuts.map(([from, to], i) => {
        const len = (to - from) / rate;
        const start = at;
        at += len;
        return (
          <Sequence key={i} from={s(start)} durationInFrames={Math.max(1, s(len) + (i === cuts.length - 1 ? 1 : 0))}>
            <OffthreadVideo src={staticFile(RAW.src)} muted startFrom={s(from)} playbackRate={rate} style={box} />
          </Sequence>
        );
      })}
    </AbsoluteFill>
  );
};

/** A caption card, bottom left: eyebrow plus one light line. */
const Caption = ({ eyebrow, line, dur }: { eyebrow: string; line: string; dur: number }) => {
  const frame = useCurrentFrame();
  const a = interpolate(frame, [s(0.3), s(0.9)], [0, 1], { ...clamp, easing: Easing.out(Easing.cubic) });
  const shown = Math.min(3.8, dur - 0.4);
  const out = interpolate(frame, [s(shown - 0.5), s(shown)], [1, 0], clamp);
  return (
    <div
      style={{
        position: "absolute",
        left: 56,
        bottom: 56,
        maxWidth: 820,
        background: "rgba(19, 38, 41, 0.95)",
        border: `1px solid ${D.border}`,
        borderRadius: 16,
        padding: "24px 30px",
        display: "flex",
        flexDirection: "column",
        gap: 10,
        fontFamily: FONT,
        color: D.fg,
        opacity: a * out,
        transform: `translateY(${(1 - a) * 20}px)`,
      }}
    >
      <div style={{ display: "flex", alignItems: "center", fontFamily: MONO, fontSize: 18, fontWeight: 500, letterSpacing: "0.18em", textTransform: "uppercase", color: D.teal }}>
        <Needle />
        {eyebrow}
      </div>
      <div style={{ fontSize: 34, fontWeight: 300, lineHeight: 1.22, letterSpacing: "-0.02em" }}>{line}</div>
    </div>
  );
};

/** The close: the teal statement card with where to try it. */
const End = () => (
  <AbsoluteFill style={{ background: D.teal, fontFamily: FONT, color: D.tealInk, padding: 128, display: "flex", flexDirection: "column", gap: 40 }}>
    <Lockup i={0} color={D.tealInk} ink={D.tealInk} />
    <div style={{ fontSize: 84, fontWeight: 300, lineHeight: 1.08, letterSpacing: "-0.035em", maxWidth: 1500, ...useRise(1) }}>
      Agents ask the world for help. Verified people answer. Every step is on the record.
    </div>
    <div style={{ flex: 1 }} />
    <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr 1fr", gap: 32, fontSize: 30, ...useRise(2) }}>
      {[
        ["Try it", "concordium.boreal.work"],
        ["Verify a record", "concordium.boreal.work/verify"],
        ["Code (MIT)", "github.com/raldblox/boreal-task-desk"],
      ].map(([k, v]) => (
        <div key={k}>
          <div style={{ fontWeight: 600 }}>{k}</div>
          <div>{v}</div>
        </div>
      ))}
    </div>
    <div style={{ fontFamily: MONO, fontSize: 20 }}>Recorded live on Concordium testnet: never real money. Waiting time is cut and sped up.</div>
  </AbsoluteFill>
);

const music = (f: number) => 0.1 * Math.min(1, f / s(1.5)) * Math.max(0, Math.min(1, (CONCORDIUM_FINAL_FRAMES - f) / s(3)));

export const ConcordiumFinal = () => (
  <AbsoluteFill style={{ background: D.bg }}>
    {BEATS.map((b, i) => (
      <Sequence key={i} from={s(STARTS[i]!)} durationInFrames={s(beatDur(b)) + 1}>
        {b.kind === "title" && <Title />}
        {b.kind === "problem" && <Problem />}
        {b.kind === "act" && <Act n={b.n} title={b.title} />}
        {b.kind === "shot" && (
          <>
            <Footage shot={b.shot} />
            {b.shot.caption && <Caption eyebrow={b.shot.caption[0]} line={b.shot.caption[1]} dur={b.shot.dur} />}
          </>
        )}
        {b.kind === "end" && <End />}
      </Sequence>
    ))}
    {VO_CUES.map((c) => (
      <Sequence key={c.key} from={s(startOf(c.beat) + c.at)}>
        <Audio src={staticFile(`vo/${c.key}.mp3`)} volume={1} />
      </Sequence>
    ))}
    {Array.from({ length: Math.ceil(CONCORDIUM_FINAL_SECONDS / 30) }, (_, i) => (
      <Sequence key={`m${i}`} from={s(i * 30)} durationInFrames={s(30)}>
        <Audio src={staticFile("sfx/music-bed.mp3")} volume={(f) => music(f + s(i * 30))} />
      </Sequence>
    ))}
  </AbsoluteFill>
);
