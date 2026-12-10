import React from "react";
import { AbsoluteFill, interpolate, spring, useCurrentFrame, useVideoConfig } from "remotion";
import { ArrowUpRight } from "lucide-react";
import { ArchitecturalBackdrop, COLORS, FONTS, SubtexLogo } from "../theme";

export const Scene6ClosingCta: React.FC = () => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();

  const logoIn = spring({ frame, fps, config: { damping: 16, stiffness: 110 } });
  const titleIn = spring({ frame: Math.max(0, frame - 12), fps, config: { damping: 16, stiffness: 105 } });
  const btnIn = spring({ frame: Math.max(0, frame - 26), fps, config: { damping: 15, stiffness: 115 } });
  const metaIn = interpolate(frame, [38, 60], [0, 1], { extrapolateLeft: "clamp", extrapolateRight: "clamp" });

  const pulseGlow = interpolate(Math.sin(frame * 0.12), [-1, 1], [0.22, 0.45]);

  return (
    <AbsoluteFill>
      <ArchitecturalBackdrop accent="teal" />

      {/* Center focal teal aura */}
      <div
        style={{
          position: "absolute",
          inset: 0,
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          pointerEvents: "none",
        }}
      >
        <div
          style={{
            width: 900,
            height: 900,
            background: `radial-gradient(circle, rgba(43,255,198,${pulseGlow * 0.35}) 0%, rgba(108,140,255,0.08) 42%, transparent 70%)`,
          }}
        />
      </div>

      <AbsoluteFill
        style={{
          display: "flex",
          flexDirection: "column",
          alignItems: "center",
          justifyContent: "center",
          textAlign: "center",
          padding: "0 96px",
          gap: 32,
        }}
      >
        <div
          style={{
            opacity: logoIn,
            transform: `scale(${interpolate(logoIn, [0, 1], [0.78, 1])})`,
          }}
        >
          <SubtexLogo size={116} animateDraw idSuffix="cta" />
        </div>

        <div
          style={{
            opacity: titleIn,
            transform: `translateY(${(1 - titleIn) * 32}px)`,
          }}
        >
          <div
            style={{
              fontFamily: FONTS.display,
              fontWeight: 800,
              fontSize: 96,
              lineHeight: 0.96,
              letterSpacing: "-0.04em",
              color: COLORS.chalk,
            }}
          >
            Run it sealed.
          </div>
          <div
            style={{
              fontFamily: FONTS.serif,
              fontStyle: "italic",
              fontSize: 88,
              lineHeight: 1.04,
              background: `linear-gradient(90deg, ${COLORS.signal}, ${COLORS.cobalt})`,
              WebkitBackgroundClip: "text",
              color: "transparent",
              marginTop: 6,
            }}
          >
            Prove it clean.
          </div>
        </div>

        <div
          style={{
            opacity: btnIn,
            transform: `translateY(${(1 - btnIn) * 24}px) scale(${interpolate(btnIn, [0, 1], [0.92, 1])})`,
            display: "flex",
            alignItems: "center",
            gap: 20,
            marginTop: 8,
          }}
        >
          <div
            style={{
              backgroundColor: COLORS.signal,
              color: COLORS.ink,
              padding: "22px 42px",
              fontFamily: FONTS.mono,
              fontWeight: 500,
              fontSize: 22,
              letterSpacing: "0.08em",
              textTransform: "uppercase",
              display: "inline-flex",
              alignItems: "center",
              gap: 12,
              boxShadow: `0 0 60px rgba(43, 255, 198, ${pulseGlow})`,
            }}
          >
            <span>SEAL A CAPSULE</span>
            <ArrowUpRight size={24} strokeWidth={2.5} />
          </div>

          <div
            style={{
              border: `1px solid ${COLORS.lineStrong}`,
              backgroundColor: COLORS.panel,
              color: COLORS.chalk,
              padding: "22px 34px",
              fontFamily: FONTS.mono,
              fontSize: 20,
              letterSpacing: "0.06em",
            }}
          >
            SUBTEXLAB.XYZ
          </div>
        </div>

        <div
          style={{
            opacity: metaIn,
            marginTop: 14,
            fontFamily: FONTS.mono,
            fontSize: 15,
            letterSpacing: "0.08em",
            color: COLORS.muted,
            textTransform: "uppercase",
          }}
        >
          LIVE ON ROBINHOOD CHAIN · SUBTEXESCROW 0XBB30…E9BE · PASS PAYS · FAIL REFUNDS IN FULL
        </div>
      </AbsoluteFill>
    </AbsoluteFill>
  );
};
