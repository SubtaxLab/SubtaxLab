import React from "react";
import {
  AbsoluteFill,
  Img,
  interpolate,
  spring,
  staticFile,
  useCurrentFrame,
  useVideoConfig,
} from "remotion";
import { loadFont as loadUnbounded } from "@remotion/google-fonts/Unbounded";
import { loadFont as loadSerif } from "@remotion/google-fonts/InstrumentSerif";
import { loadFont as loadMono } from "@remotion/google-fonts/JetBrainsMono";
import { loadFont as loadSans } from "@remotion/google-fonts/InterTight";

const unbounded = loadUnbounded("normal", {
  weights: ["600", "800"],
  subsets: ["latin"],
});
const serif = loadSerif("italic", {
  weights: ["400"],
  subsets: ["latin"],
});
const mono = loadMono("normal", {
  weights: ["400", "500"],
  subsets: ["latin"],
});
const sans = loadSans("normal", {
  weights: ["400", "600"],
  subsets: ["latin"],
});

export const FONTS = {
  display: unbounded.fontFamily,
  serif: serif.fontFamily,
  mono: mono.fontFamily,
  body: sans.fontFamily,
};

export const COLORS = {
  ink: "#07080C",
  panel: "#0E1118",
  panel2: "#141824",
  chalk: "#EEF1F4",
  signal: "#2BFFC6",
  cobalt: "#6C8CFF",
  bad: "#FF5C7A",
  muted: "rgba(238, 241, 244, 0.64)",
  line: "rgba(238, 241, 244, 0.14)",
  lineStrong: "rgba(238, 241, 244, 0.24)",
};

export const T = 12; // 0.4s metallic swoosh crossfade overlap

export const Crossfade: React.FC<{
  children: React.ReactNode;
  duration: number;
  fadeIn?: boolean;
  fadeOut?: boolean;
}> = ({ children, duration, fadeIn = true, fadeOut = true }) => {
  const frame = useCurrentFrame();
  const inOpacity = fadeIn
    ? interpolate(frame, [0, T], [0, 1], { extrapolateLeft: "clamp", extrapolateRight: "clamp" })
    : 1;
  const outOpacity = fadeOut
    ? interpolate(frame, [duration - T, duration], [1, 0], {
        extrapolateLeft: "clamp",
        extrapolateRight: "clamp",
      })
    : 1;

  return (
    <AbsoluteFill style={{ opacity: Math.min(inOpacity, outOpacity) }}>
      {children}
    </AbsoluteFill>
  );
};

export const MetallicOverlay: React.FC = () => {
  const frame = useCurrentFrame();
  const pos = interpolate(frame, [0, T], [-22, 122], {
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
  });
  const fade = interpolate(frame, [0, 2, T - 2, T], [0, 1, 1, 0], {
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
  });

  return (
    <div
      style={{
        position: "absolute",
        inset: 0,
        opacity: fade,
        background: `linear-gradient(
          105deg,
          transparent ${pos - 16}%,
          rgba(43, 255, 198, 0.0) ${pos - 10}%,
          rgba(43, 255, 198, 0.18) ${pos - 5}%,
          rgba(238, 241, 244, 0.52) ${pos - 2}%,
          rgba(255, 255, 255, 0.86) ${pos}%,
          rgba(108, 140, 255, 0.5) ${pos + 2}%,
          rgba(43, 255, 198, 0.16) ${pos + 6}%,
          transparent ${pos + 14}%
        )`,
        pointerEvents: "none",
      }}
    />
  );
};

export const ArchitecturalBackdrop: React.FC<{ accent?: "teal" | "cobalt" | "split" }> = ({
  accent = "teal",
}) => {
  const frame = useCurrentFrame();
  const shift = interpolate(frame, [0, 200], [0, 40]);

  return (
    <AbsoluteFill style={{ backgroundColor: COLORS.ink, overflow: "hidden" }}>
      {/* Subtle architectural grid */}
      <div
        style={{
          position: "absolute",
          inset: -80,
          backgroundImage: `
            linear-gradient(to right, rgba(238,241,244,0.035) 1px, transparent 1px),
            linear-gradient(to bottom, rgba(238,241,244,0.035) 1px, transparent 1px)
          `,
          backgroundSize: "96px 96px",
          transform: `translate3d(0, ${-shift * 0.25}px, 0)`,
        }}
      />
      {/* Ambient radial glow */}
      <div
        style={{
          position: "absolute",
          width: 1100,
          height: 1100,
          left: accent === "cobalt" ? 960 : -140,
          top: -280,
          background:
            accent === "cobalt"
              ? "radial-gradient(circle, rgba(108,140,255,0.14) 0%, transparent 65%)"
              : "radial-gradient(circle, rgba(43,255,198,0.12) 0%, transparent 65%)",
          pointerEvents: "none",
        }}
      />
      {accent === "split" && (
        <div
          style={{
            position: "absolute",
            width: 900,
            height: 900,
            right: -120,
            bottom: -240,
            background: "radial-gradient(circle, rgba(108,140,255,0.13) 0%, transparent 65%)",
          }}
        />
      )}
    </AbsoluteFill>
  );
};

export const SubtexLogo: React.FC<{
  size?: number;
  animateDraw?: boolean;
  idSuffix?: string;
}> = ({ size = 120, animateDraw = false, idSuffix = "main" }) => {
  const frame = useCurrentFrame();
  const draw = animateDraw
    ? interpolate(frame, [0, 28], [1, 0], { extrapolateLeft: "clamp", extrapolateRight: "clamp" })
    : 0;
  const fillOp = animateDraw
    ? interpolate(frame, [14, 28], [0, 1], { extrapolateLeft: "clamp", extrapolateRight: "clamp" })
    : 1;

  return (
    <svg width={size} height={size} viewBox="0 0 100 100" aria-hidden="true">
      <defs>
        <linearGradient id={`sx-silver-${idSuffix}`} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#EEF0F3" />
          <stop offset="1" stopColor="#9AA1AC" />
        </linearGradient>
        <linearGradient id={`sx-z-${idSuffix}`} x1="1" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#17C3A2" />
          <stop offset="1" stopColor="#2F3FA8" />
        </linearGradient>
        <linearGradient id={`sx-facet-${idSuffix}`} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#6FE3CC" />
          <stop offset="1" stopColor="#3A56C4" />
        </linearGradient>
      </defs>
      <polyline
        points="58,10 12,12 12,52 88,46 88,88 42,90"
        fill="none"
        stroke={`url(#sx-silver-${idSuffix})`}
        strokeWidth="7"
        strokeLinejoin="miter"
        strokeLinecap="square"
        strokeDasharray="320"
        strokeDashoffset={320 * draw}
      />
      <polygon
        points="44,10 93,7 30,83 58,81 54,91 8,93 71,18 40,19"
        fill={`url(#sx-z-${idSuffix})`}
        opacity={fillOp}
      />
      <polygon points="12,52 26,22 35,26" fill={`url(#sx-facet-${idSuffix})`} opacity={0.9 * fillOp} />
      <polygon points="88,46 74,75 65,72" fill={`url(#sx-facet-${idSuffix})`} opacity={0.9 * fillOp} />
    </svg>
  );
};

export const BrowserMockup: React.FC<{
  capturePath: string;
  url?: string;
  width?: number;
  rotateY?: number;
  rotateX?: number;
  imageScale?: number;
  imageShiftY?: number;
  glowColor?: string;
}> = ({
  capturePath,
  url = "subtexlab.xyz",
  width = 1140,
  rotateY = -6,
  rotateX = 4,
  imageScale = 1,
  imageShiftY = 0,
  glowColor = "rgba(43, 255, 198, 0.22)",
}) => {
  return (
    <div
      style={{
        width,
        backgroundColor: COLORS.panel,
        border: `1px solid ${COLORS.lineStrong}`,
        boxShadow: `0 40px 100px rgba(0, 0, 0, 0.78), 0 0 80px ${glowColor}`,
        transform: `perspective(1400px) rotateY(${rotateY}deg) rotateX(${rotateX}deg)`,
        overflow: "hidden",
      }}
    >
      {/* Sharp architectural browser chrome */}
      <div
        style={{
          height: 44,
          backgroundColor: "#0B0D13",
          borderBottom: `1px solid ${COLORS.line}`,
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          padding: "0 18px",
        }}
      >
        <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
          <span style={{ width: 8, height: 8, backgroundColor: COLORS.signal, display: "inline-block" }} />
          <span style={{ width: 8, height: 8, backgroundColor: "rgba(238,241,244,0.28)", display: "inline-block" }} />
          <span style={{ width: 8, height: 8, backgroundColor: "rgba(238,241,244,0.16)", display: "inline-block" }} />
        </div>
        <div
          style={{
            fontFamily: FONTS.mono,
            fontSize: 13,
            letterSpacing: "0.06em",
            textTransform: "uppercase",
            color: COLORS.muted,
          }}
        >
          {url}
        </div>
        <div
          style={{
            fontFamily: FONTS.mono,
            fontSize: 11,
            color: COLORS.signal,
            letterSpacing: "0.06em",
          }}
        >
          LIVE · 4663
        </div>
      </div>

      {/* Captured website frame */}
      <div style={{ position: "relative", overflow: "hidden", aspectRatio: "16 / 10" }}>
        <Img
          src={staticFile(capturePath)}
          style={{
            width: "100%",
            height: "100%",
            objectFit: "cover",
            objectPosition: `50% ${50 + imageShiftY}%`,
            transform: `scale(${imageScale})`,
            display: "block",
          }}
        />
        {/* Subtle bottom vignette inside frame */}
        <div
          style={{
            position: "absolute",
            inset: 0,
            background: "linear-gradient(180deg, transparent 78%, rgba(7,8,12,0.45) 100%)",
            pointerEvents: "none",
          }}
        />
      </div>
    </div>
  );
};

export const GlobalHudOverlay: React.FC = () => {
  const frame = useCurrentFrame();
  const { durationInFrames } = useVideoConfig();
  const progress = (frame / durationInFrames) * 100;
  const blink = Math.floor(frame / 15) % 2 === 0 ? 1 : 0.3;

  return (
    <AbsoluteFill style={{ pointerEvents: "none", zIndex: 80 }}>
      {/* Top 2px gradient progress strip matching website scroll-progress */}
      <div
        style={{
          position: "absolute",
          top: 0,
          left: 0,
          height: 3,
          width: `${progress}%`,
          background: `linear-gradient(90deg, ${COLORS.signal}, ${COLORS.cobalt})`,
        }}
      />
      {/* Bottom edge subtle telemetry bar */}
      <div
        style={{
          position: "absolute",
          bottom: 24,
          left: 64,
          right: 64,
          display: "flex",
          justifyContent: "space-between",
          alignItems: "center",
          fontFamily: FONTS.mono,
          fontSize: 13,
          letterSpacing: "0.08em",
          textTransform: "uppercase",
          color: "rgba(238,241,244,0.45)",
        }}
      >
        <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
          <span
            style={{
              width: 8,
              height: 8,
              backgroundColor: COLORS.signal,
              opacity: blink,
              display: "inline-block",
            }}
          />
          <span>SUBTEXLAB / SEALED ESCROW PROTOCOL</span>
        </div>
        <span>ROBINHOOD CHAIN · ON-CHAIN ETH SETTLEMENT</span>
      </div>
    </AbsoluteFill>
  );
};

export const usePopSpring = (delay = 0, damping = 18) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  return spring({
    frame: Math.max(0, frame - delay),
    fps,
    config: { damping, stiffness: 120, mass: 0.9 },
  });
};
