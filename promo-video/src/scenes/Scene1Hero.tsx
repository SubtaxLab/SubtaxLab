import React from "react";
import { AbsoluteFill, interpolate, spring, useCurrentFrame, useVideoConfig } from "remotion";
import {
  ArchitecturalBackdrop,
  BrowserMockup,
  COLORS,
  FONTS,
  SubtexLogo,
} from "../theme";

export const Scene1Hero: React.FC = () => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();

  const logoIn = spring({ frame, fps, config: { damping: 18, stiffness: 110 } });
  const titleIn = spring({ frame: Math.max(0, frame - 12), fps, config: { damping: 17, stiffness: 115 } });
  const cardIn = spring({ frame: Math.max(0, frame - 24), fps, config: { damping: 16, stiffness: 95 } });

  const zoomHero = interpolate(frame, [24, 162], [1.0, 1.07], {
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
  });
  const tiltY = interpolate(frame, [24, 162], [-8, -2], {
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
  });
  const tiltX = interpolate(frame, [24, 162], [5, 1.5], {
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
  });

  return (
    <AbsoluteFill>
      <ArchitecturalBackdrop accent="teal" />

      <div
        style={{
          position: "absolute",
          inset: "68px 72px 84px",
          display: "grid",
          gridTemplateColumns: "0.92fr 1.28fr",
          gap: 56,
          alignItems: "center",
        }}
      >
        {/* Left kinetic brand column */}
        <div style={{ display: "flex", flexDirection: "column", gap: 24 }}>
          <div
            style={{
              display: "flex",
              alignItems: "center",
              gap: 18,
              opacity: logoIn,
              transform: `translateY(${(1 - logoIn) * 24}px)`,
            }}
          >
            <SubtexLogo size={68} animateDraw idSuffix="hero" />
            <div
              style={{
                borderLeft: `1px solid ${COLORS.lineStrong}`,
                paddingLeft: 18,
                fontFamily: FONTS.mono,
                fontSize: 15,
                letterSpacing: "0.08em",
                textTransform: "uppercase",
                color: COLORS.signal,
              }}
            >
              ■ ROBINHOOD CHAIN · ETH ESCROW
            </div>
          </div>

          <div
            style={{
              opacity: titleIn,
              transform: `translateY(${(1 - titleIn) * 38}px)`,
            }}
          >
            <div
              style={{
                fontFamily: FONTS.display,
                fontWeight: 800,
                fontSize: 96,
                lineHeight: 0.92,
                letterSpacing: "-0.04em",
                color: COLORS.chalk,
              }}
            >
              SUBTEX
            </div>
            <div style={{ display: "flex", alignItems: "baseline", gap: 22, marginTop: 4 }}>
              <span
                style={{
                  fontFamily: FONTS.serif,
                  fontStyle: "italic",
                  fontSize: 64,
                  color: COLORS.signal,
                  lineHeight: 1,
                }}
              >
                the sealed
              </span>
              <span
                style={{
                  fontFamily: FONTS.display,
                  fontWeight: 800,
                  fontSize: 96,
                  lineHeight: 0.92,
                  letterSpacing: "-0.04em",
                  WebkitTextStroke: `2.5px ${COLORS.chalk}`,
                  color: "transparent",
                }}
              >
                LAB
              </span>
            </div>
          </div>

          <p
            style={{
              fontFamily: FONTS.body,
              fontSize: 28,
              lineHeight: 1.4,
              color: COLORS.muted,
              margin: 0,
              maxWidth: 640,
              opacity: interpolate(frame, [26, 46], [0, 1], { extrapolateLeft: "clamp", extrapolateRight: "clamp" }),
              transform: `translateY(${interpolate(frame, [26, 46], [20, 0], { extrapolateLeft: "clamp", extrapolateRight: "clamp" })}px)`,
            }}
          >
            Encrypted in your browser. Bounty locked on-chain.{" "}
            <span style={{ color: COLORS.chalk, fontWeight: 600 }}>
              PASS pays automatically. FAIL refunds in full.
            </span>
          </p>

          <div
            style={{
              display: "flex",
              gap: 14,
              marginTop: 6,
              opacity: interpolate(frame, [38, 56], [0, 1], { extrapolateLeft: "clamp", extrapolateRight: "clamp" }),
            }}
          >
            {["01 AES-GCM BROWSER SEAL", "02 NO SERVER PLAINTEXT", "03 PAY ON PASS"].map((tag) => (
              <div
                key={tag}
                style={{
                  border: `1px solid ${COLORS.lineStrong}`,
                  backgroundColor: COLORS.panel,
                  padding: "10px 14px",
                  fontFamily: FONTS.mono,
                  fontSize: 13,
                  letterSpacing: "0.06em",
                  color: COLORS.chalk,
                }}
              >
                {tag}
              </div>
            ))}
          </div>
        </div>

        {/* Right 3D live website hero frame */}
        <div
          style={{
            display: "flex",
            justifyContent: "center",
            opacity: cardIn,
            transform: `translate3d(${(1 - cardIn) * 80}px, ${(1 - cardIn) * 24}px, 0) scale(${interpolate(cardIn, [0, 1], [0.92, 1])})`,
          }}
        >
          <BrowserMockup
            capturePath="captures/hero.png"
            url="subtexlab.xyz — run it sealed"
            width={1020}
            rotateY={tiltY}
            rotateX={tiltX}
            imageScale={zoomHero}
            glowColor="rgba(43, 255, 198, 0.25)"
          />
        </div>
      </div>
    </AbsoluteFill>
  );
};
