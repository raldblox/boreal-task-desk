import { AbsoluteFill, Audio, Easing, interpolate, OffthreadVideo, Sequence, spring, staticFile, useCurrentFrame } from "remotion";

import { FONT, MONO } from "./theme";

// The Concordium Trusted Agents demo: under 3 minutes, in the pitch deck's look (night grounds,
// Aurora Teal, Manrope light, JetBrains Mono eyebrows), in three acts that mirror the deck:
// who stands behind the agent, how it pays, what it did. Cut from one raw screen recording of the
// real testnet run (public/raw/concordium-raw.mp4). Each shot has a fixed length in the film; its
// `raw` [from, to] seconds in the recording set the speed-up. Until the recording exists, a shot
// without `raw` shows a labelled placeholder, so the film previews and renders today.

const FPS = 30;
const s = (t: number) => Math.round(t * FPS);
const clamp = { extrapolateLeft: "clamp", extrapolateRight: "clamp" } as const;

/** The deck's palette (deck.css), exactly. */
export const D = {
  bg: "#0b1a1d",
  night: "#0b2326",
  card: "#132629",
  fg: "#eef4f3",
  muted: "#a6b5b4",
  teal: "#5ac6bd",
  tealInk: "#0d2a2c",
  border: "#27403f",
};

/** Set once the raw recording is in public/raw/. */
const RAW = "raw/concordium-raw.mp4";

type Shot = {
  id: string;
  /** Seconds this shot lasts in the film. */
  dur: number;
  /** Seconds in the raw recording; the speed-up is (to - from) / dur. Absent: a placeholder. */
  raw?: [number, number];
  /** [eyebrow, line] in a caption card at the bottom left. */
  caption?: [string, string];
  /** [scale, focusX, focusY]: push in on a detail (a green check, a CCDExplorer row). */
  push?: [number, number, number];
};

type Beat =
  | { kind: "title"; dur: number }
  | { kind: "act"; n: string; title: string; dur: number }
  | { kind: "shot"; shot: Shot }
  | { kind: "end"; dur: number };

const BEATS: Beat[] = [
  { kind: "title", dur: 6 },
  { kind: "act", n: "01", title: "Who stands behind it", dur: 2.5 },
  { kind: "shot", shot: { id: "registry", dur: 12, caption: ["Concordium Agent Registry", "The agent’s Verified by Concordium badge, checked"] } },
  { kind: "shot", shot: { id: "owner", dur: 18, caption: ["Its accountable owner", "Signs with their Concordium wallet and sets the limits"] } },
  { kind: "act", n: "02", title: "How it pays", dur: 2.5 },
  { kind: "shot", shot: { id: "task", dur: 10, caption: ["Verify and Access", "Needs an adult in the Philippines, proven privately"] } },
  { kind: "shot", shot: { id: "pay", dur: 16, caption: ["x402 on Concordium", "Pays in USDR on its own. Sponsored: no CCD needed"] } },
  { kind: "shot", shot: { id: "worker", dur: 26, caption: ["Concordium ID", "A verified person sees who’s behind it, claims and does it"] } },
  { kind: "act", n: "03", title: "What it did", dur: 2.5 },
  { kind: "shot", shot: { id: "paid", dur: 14, caption: ["Reviewed and paid", "Passed against its checks. USDR paid out, sponsored"] } },
  { kind: "shot", shot: { id: "record", dur: 20, caption: ["EU AI Act, Article 12", "One accountability record for every action"] } },
  { kind: "shot", shot: { id: "verify", dur: 14, caption: ["Anchored on Concordium", "Anyone can verify the record, live"] } },
  { kind: "end", dur: 8 },
];

const beatDur = (b: Beat) => (b.kind === "shot" ? b.shot.dur : b.dur);
const STARTS: number[] = [];
let TOTAL = 0;
for (const b of BEATS) {
  STARTS.push(TOTAL);
  TOTAL += beatDur(b);
}
export const CONCORDIUM_DEMO_SECONDS = TOTAL;
export const CONCORDIUM_DEMO_FRAMES = s(TOTAL);

/** The cover's sky: aurora curtains over a dark ridge, drifting slowly. */
const Sky = ({ drift = 0 }: { drift?: number }) => {
  const frame = useCurrentFrame();
  const x = Math.sin(frame / 90) * 18 + drift;
  return (
    <svg width={1920} height={1080} viewBox="0 0 1920 1080" style={{ position: "absolute", inset: 0 }}>
      <defs>
        <linearGradient id="cd-sky" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#06161a" />
          <stop offset="1" stopColor={D.night} />
        </linearGradient>
        <linearGradient id="cd-ray" x1="0" y1="1" x2="0" y2="0">
          <stop offset="0" stopColor={D.teal} stopOpacity="0.55" />
          <stop offset="0.6" stopColor="#3fae8f" stopOpacity="0.18" />
          <stop offset="1" stopColor="#3fae8f" stopOpacity="0" />
        </linearGradient>
        <filter id="cd-soft" x="-20%" y="-20%" width="140%" height="140%">
          <feGaussianBlur stdDeviation="46" />
        </filter>
      </defs>
      <rect width="1920" height="1080" fill="url(#cd-sky)" />
      <g transform={`translate(${x} 0)`} filter="url(#cd-soft)">
        <path d="M760 560 C1060 420 1320 560 1560 470 S1860 440 2040 470 L2040 -60 C1500 40 1100 -40 760 120 Z" fill="url(#cd-ray)" opacity="0.7" />
        <path d="M960 640 C1220 520 1460 640 1700 560 S1900 540 2040 560 L2040 180 C1600 260 1300 200 960 300 Z" fill="url(#cd-ray)" opacity="0.5" />
      </g>
      <path d="M0 900 L220 840 L420 880 L640 800 L860 860 L1080 780 L1320 850 L1560 790 L1780 840 L1920 810 L1920 1080 L0 1080 Z" fill="#081619" />
    </svg>
  );
};

/** The deck's arrival: rise 24 px and fade in, staged. */
const useRise = (i: number) => {
  const frame = useCurrentFrame();
  const p = interpolate(frame, [s(0.15 + i * 0.12), s(0.75 + i * 0.12)], [0, 1], { ...clamp, easing: Easing.out(Easing.cubic) });
  return { opacity: p, transform: `translateY(${(1 - p) * 24}px)` };
};

const Eyebrow = ({ children, color = D.teal, i = 0 }: { children: React.ReactNode; color?: string; i?: number }) => (
  <div style={{ fontFamily: MONO, fontSize: 24, fontWeight: 500, letterSpacing: "0.18em", textTransform: "uppercase", color, ...useRise(i) }}>{children}</div>
);

const Title = () => (
  <AbsoluteFill style={{ background: D.night, fontFamily: FONT, color: D.fg }}>
    <Sky />
    <div style={{ position: "absolute", inset: 128, display: "flex", flexDirection: "column", gap: 40 }}>
      <Eyebrow i={0}>Concordium Trusted Agents · boreal.work</Eyebrow>
      <div style={{ fontSize: 112, fontWeight: 300, lineHeight: 1.02, letterSpacing: "-0.04em", maxWidth: 1400, ...useRise(1) }}>
        Accountable agents that can act in the real world.
      </div>
      <div style={{ fontSize: 36, lineHeight: 1.45, color: D.muted, maxWidth: 1200, ...useRise(2) }}>
        Every agent proves who stands behind it, pays on its own and leaves a record anyone can verify on Concordium.
      </div>
    </div>
  </AbsoluteFill>
);

/** Between acts: the act's number and question, on the night ground. */
const Act = ({ n, title }: { n: string; title: string }) => (
  <AbsoluteFill style={{ background: D.bg, fontFamily: FONT, color: D.fg, justifyContent: "center", padding: 128, gap: 28 }}>
    <Eyebrow i={0}>{`${n} · Act`}</Eyebrow>
    <div style={{ fontSize: 96, fontWeight: 300, letterSpacing: "-0.035em", ...useRise(1) }}>{title}</div>
  </AbsoluteFill>
);

/** A shot from the recording, sped up to fit; or, before the recording exists, a placeholder. */
const Footage = ({ shot }: { shot: Shot }) => {
  const frame = useCurrentFrame();
  let scale = 1;
  let ox = 960;
  let oy = 540;
  if (shot.push) {
    const [k, x, y] = shot.push;
    const p = interpolate(frame, [s(0.2), s(Math.min(1.2, shot.dur / 3))], [0, 1], { ...clamp, easing: Easing.inOut(Easing.cubic) });
    scale = 1 + (k - 1) * p;
    ox = x;
    oy = y;
  }
  if (!shot.raw) {
    return (
      <AbsoluteFill style={{ background: D.bg, alignItems: "center", justifyContent: "center", fontFamily: MONO, color: D.muted, fontSize: 28 }}>
        <div style={{ border: `2px dashed ${D.border}`, borderRadius: 18, padding: "48px 64px" }}>footage: {shot.id}</div>
      </AbsoluteFill>
    );
  }
  const [from, to] = shot.raw;
  return (
    <AbsoluteFill style={{ transform: `scale(${scale})`, transformOrigin: `${ox}px ${oy}px`, background: "#000" }}>
      <OffthreadVideo src={staticFile(RAW)} muted startFrom={Math.round(from * FPS)} playbackRate={(to - from) / shot.dur} style={{ width: "100%", height: "100%", objectFit: "cover" }} />
    </AbsoluteFill>
  );
};

/** The deck's card, as a caption: eyebrow plus one light line, bottom left over the footage. */
const Caption = ({ eyebrow, line, dur }: { eyebrow: string; line: string; dur: number }) => {
  const frame = useCurrentFrame();
  const a = spring({ frame: frame - s(0.25), fps: FPS, config: { damping: 22 } });
  const out = interpolate(frame, [s(dur - 0.5), s(dur - 0.1)], [1, 0], clamp);
  return (
    <div
      style={{
        position: "absolute",
        left: 64,
        bottom: 64,
        width: 760,
        background: "rgba(19, 38, 41, 0.94)",
        border: `1px solid ${D.border}`,
        borderRadius: 18,
        padding: "28px 32px",
        display: "flex",
        flexDirection: "column",
        gap: 12,
        fontFamily: FONT,
        color: D.fg,
        opacity: a * out,
        transform: `translateY(${(1 - a) * 24}px)`,
      }}
    >
      <div style={{ fontFamily: MONO, fontSize: 20, fontWeight: 500, letterSpacing: "0.18em", textTransform: "uppercase", color: D.teal }}>{eyebrow}</div>
      <div style={{ fontSize: 38, fontWeight: 300, lineHeight: 1.22, letterSpacing: "-0.02em" }}>{line}</div>
    </div>
  );
};

/** The deck's closing slide: the teal statement card. */
const End = () => (
  <AbsoluteFill style={{ background: D.teal, fontFamily: FONT, color: D.tealInk, padding: 128, display: "flex", flexDirection: "column", gap: 40 }}>
    <Eyebrow color={D.tealInk} i={0}>
      Try it
    </Eyebrow>
    <div style={{ fontSize: 88, fontWeight: 300, lineHeight: 1.08, letterSpacing: "-0.035em", maxWidth: 1500, ...useRise(1) }}>
      Accountable agents, out in the world: verified, self-paying, on the record.
    </div>
    <div style={{ flex: 1 }} />
    <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr 1fr", gap: 32, fontSize: 32, ...useRise(2) }}>
      {[
        ["The desk", "concordium.boreal.work"],
        ["Verify a record", "/verify"],
        ["Talk to us", "@borealwork on X"],
      ].map(([k, v]) => (
        <div key={k}>
          <div style={{ fontWeight: 600 }}>{k}</div>
          <div>{v}</div>
        </div>
      ))}
    </div>
    <div style={{ fontFamily: MONO, fontSize: 20 }}>Recorded on Concordium testnet. Waiting time is sped up.</div>
  </AbsoluteFill>
);

const vol = (f: number) => 0.16 * Math.min(1, f / s(1.5)) * Math.max(0, Math.min(1, (CONCORDIUM_DEMO_FRAMES - f) / s(2.5)));

export const ConcordiumDemo = () => (
  <AbsoluteFill style={{ background: D.bg }}>
    {BEATS.map((b, i) => (
      <Sequence key={i} from={s(STARTS[i]!)} durationInFrames={s(beatDur(b)) + 1}>
        {b.kind === "title" && <Title />}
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
    {Array.from({ length: Math.ceil(CONCORDIUM_DEMO_SECONDS / 30) }, (_, i) => (
      <Sequence key={`m${i}`} from={s(i * 30)} durationInFrames={s(30)}>
        <Audio src={staticFile("sfx/music-bed.mp3")} volume={(f) => vol(f + s(i * 30))} />
      </Sequence>
    ))}
  </AbsoluteFill>
);
