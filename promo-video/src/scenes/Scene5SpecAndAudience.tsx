import React from "react";
import { AbsoluteFill, Img, interpolate, spring, staticFile, useCurrentFrame, useVideoConfig } from "remotion";
import { ArchitecturalBackdrop, COLORS, FONTS } from "../theme";

export const Scene5SpecAndAudience: React.FC = () => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();

  const headIn = spring({ frame, fps, config: { damping: 18, stiffness: 120 } });
  const leftIn = spring({ frame: Math.max(0, frame - 10), fps, config: { damping: 17, stiffness: 105 } });
  const rightIn = spring({ frame: Math.max(0, frame - 20), fps, config: { damping: 17, stiffness: 105 } });

  const zoomLeft = interpolate(frame, [10, 142], [1.0, 1.04], {
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
  });
  const zoomRight = interpolate(frame, [20, 142], [1.04, 1.0], {
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
  });

  return (
    <AbsoluteFill>
      <ArchitecturalBackdrop accent="split" />

      <div
        style={{
          position: "absolute",
          inset: "62px 72px 84px",
          display: "flex",
          flexDirection: "column",
          justifyContent: "space-between",
          gap: 28,
        }}
      >
        <div
          style={{
            display: "flex",
            justifyContent: "space-between",
            alignItems: "flex-end",
            opacity: headIn,
            transform: `translateY(${(1 - headIn) * 28}px)`,
          }}
        >
          <div>
            <div
              style={{
                fontFamily: FONTS.mono,
                fontSize: 15,
                letterSpacing: "0.08em",
                color: COLORS.signal,
                marginBottom: 10,
              }}
            >
              ■ SYSTEM SPECIFICATION · 03 / VERIFIABLE BY DESIGN
            </div>
            <div
              style={{
                fontFamily: FONTS.display,
                fontWeight: 800,
                fontSize: 68,
                lineHeight: 0.98,
                letterSpacing: "-0.035em",
                color: COLORS.chalk,
              }}
            >
              Three kinds of{" "}
              <span style={{ fontFamily: FONTS.serif, fontStyle: "italic", fontWeight: 400, color: COLORS.signal }}>
                dangerous
              </span>{" "}
              work.
            </div>
          </div>
          <div style={{ fontFamily: FONTS.mono, fontSize: 14, color: COLORS.muted, letterSpacing: "0.06em" }}>
            IMMUTABLE TREASURY · 0XF767…45CA
          </div>
        </div>

        {/* Uncropped 16:10 real website cards side-by-side */}
        <div
          style={{
            display: "grid",
            gridTemplateColumns: "1fr 1fr",
            gap: 32,
            alignItems: "center",
          }}
        >
          <div
            style={{
              border: `1px solid ${COLORS.lineStrong}`,
              backgroundColor: COLORS.panel,
              boxShadow: "0 28px 80px rgba(0,0,0,0.65)",
              opacity: leftIn,
              transform: `perspective(1200px) rotateY(4deg) translateY(${(1 - leftIn) * 40}px)`,
              overflow: "hidden",
            }}
          >
            <div
              style={{
                height: 38,
                backgroundColor: "#0B0D13",
                borderBottom: `1px solid ${COLORS.line}`,
                padding: "0 16px",
                display: "flex",
                justifyContent: "space-between",
                alignItems: "center",
                fontFamily: FONTS.mono,
                fontSize: 12,
                letterSpacing: "0.06em",
                color: COLORS.chalk,
              }}
            >
              <span>04 / WHO IT&apos;S FOR</span>
              <span style={{ color: COLORS.muted }}>BUILDERS · EVALS · AGENTS</span>
            </div>
            <div style={{ aspectRatio: "16 / 10", overflow: "hidden" }}>
              <Img
                src={staticFile("captures/who.png")}
                style={{
                  width: "100%",
                  height: "100%",
                  objectFit: "cover",
                  transform: `scale(${zoomLeft})`,
                  display: "block",
                }}
              />
            </div>
          </div>

          <div
            style={{
              border: `1px solid ${COLORS.signal}`,
              backgroundColor: COLORS.panel,
              boxShadow: "0 28px 80px rgba(43,255,198,0.16)",
              opacity: rightIn,
              transform: `perspective(1200px) rotateY(-4deg) translateY(${(1 - rightIn) * 40}px)`,
              overflow: "hidden",
            }}
          >
            <div
              style={{
                height: 38,
                backgroundColor: "#0B0D13",
                borderBottom: `1px solid rgba(43,255,198,0.28)`,
                padding: "0 16px",
                display: "flex",
                justifyContent: "space-between",
                alignItems: "center",
                fontFamily: FONTS.mono,
                fontSize: 12,
                letterSpacing: "0.06em",
                color: COLORS.signal,
              }}
            >
              <span>05 / SYSTEM SPECIFICATION</span>
              <span>2.5% ON PASS ONLY</span>
            </div>
            <div style={{ aspectRatio: "16 / 10", overflow: "hidden" }}>
              <Img
                src={staticFile("captures/monolith.png")}
                style={{
                  width: "100%",
                  height: "100%",
                  objectFit: "cover",
                  transform: `scale(${zoomRight})`,
                  display: "block",
                }}
              />
            </div>
          </div>
        </div>
      </div>
    </AbsoluteFill>
  );
};
