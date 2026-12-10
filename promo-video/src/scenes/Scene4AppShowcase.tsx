import React from "react";
import { AbsoluteFill, interpolate, spring, useCurrentFrame, useVideoConfig } from "remotion";
import { ArchitecturalBackdrop, BrowserMockup, COLORS, FONTS } from "../theme";

export const Scene4AppShowcase: React.FC = () => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();

  const headIn = spring({ frame, fps, config: { damping: 18, stiffness: 115 } });
  const mainFrameIn = spring({ frame: Math.max(0, frame - 10), fps, config: { damping: 16, stiffness: 95 } });
  const secondaryIn = spring({ frame: Math.max(0, frame - 26), fps, config: { damping: 16, stiffness: 95 } });
  const statsIn = spring({ frame: Math.max(0, frame - 36), fps, config: { damping: 18, stiffness: 110 } });

  const zoomDash = interpolate(frame, [10, 172], [1.0, 1.06], {
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
  });
  const floatDashY = interpolate(frame, [10, 172], [12, -12], {
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
  });

  return (
    <AbsoluteFill>
      <ArchitecturalBackdrop accent="cobalt" />

      <div
        style={{
          position: "absolute",
          inset: "58px 72px 84px",
          display: "grid",
          gridTemplateColumns: "0.78fr 1.42fr",
          gap: 48,
          alignItems: "center",
        }}
      >
        {/* Left HUD metrics matching real on-chain Robinhood Chain values */}
        <div style={{ display: "flex", flexDirection: "column", gap: 28 }}>
          <div
            style={{
              opacity: headIn,
              transform: `translateY(${(1 - headIn) * 28}px)`,
            }}
          >
            <div
              style={{
                fontFamily: FONTS.mono,
                fontSize: 15,
                letterSpacing: "0.08em",
                color: COLORS.signal,
                marginBottom: 12,
              }}
            >
              ■ LIVE WEB APP · ROBINHOOD CHAIN
            </div>
            <div
              style={{
                fontFamily: FONTS.display,
                fontWeight: 800,
                fontSize: 64,
                lineHeight: 0.98,
                letterSpacing: "-0.03em",
                color: COLORS.chalk,
              }}
            >
              Real ETH escrow.{" "}
              <span style={{ fontFamily: FONTS.serif, fontStyle: "italic", fontWeight: 400, color: COLORS.signal }}>
                Zero
              </span>{" "}
              custodial risk.
            </div>
          </div>

          <div
            style={{
              display: "grid",
              gridTemplateColumns: "1fr",
              gap: 14,
              opacity: statsIn,
              transform: `translateY(${(1 - statsIn) * 28}px)`,
            }}
          >
            {[
              { value: "0 BYTES", label: "Plaintext uploaded to servers" },
              { value: "2.5% FEE", label: "Charged on PASS settlement only" },
              { value: "0.05 ETH", label: "Pilot bounty cap · full refund on FAIL" },
            ].map((stat) => (
              <div
                key={stat.value}
                style={{
                  backgroundColor: COLORS.panel,
                  border: `1px solid ${COLORS.lineStrong}`,
                  borderLeft: `3px solid ${COLORS.signal}`,
                  padding: "18px 22px",
                  display: "flex",
                  justifyContent: "space-between",
                  alignItems: "center",
                  gap: 16,
                }}
              >
                <span
                  style={{
                    fontFamily: FONTS.display,
                    fontWeight: 800,
                    fontSize: 28,
                    color: COLORS.signal,
                  }}
                >
                  {stat.value}
                </span>
                <span
                  style={{
                    fontFamily: FONTS.body,
                    fontSize: 20,
                    color: COLORS.muted,
                    textAlign: "right",
                  }}
                >
                  {stat.label}
                </span>
              </div>
            ))}
          </div>
        </div>

        {/* Right dual layered live app captures */}
        <div style={{ position: "relative", height: 740, display: "flex", alignItems: "center", justifyContent: "center" }}>
          {/* Background Docs frame */}
          <div
            style={{
              position: "absolute",
              right: -12,
              bottom: 10,
              opacity: secondaryIn * 0.92,
              transform: `translate3d(${(1 - secondaryIn) * 60}px, ${-floatDashY * 0.6}px, 0)`,
            }}
          >
            <BrowserMockup
              capturePath="captures/docs.png"
              url="subtexlab.xyz/app.html#/docs"
              width={860}
              rotateY={-7}
              rotateX={4}
              glowColor="rgba(108, 140, 255, 0.25)"
            />
          </div>

          {/* Foreground Dashboard frame */}
          <div
            style={{
              position: "absolute",
              left: 0,
              top: 12,
              opacity: mainFrameIn,
              transform: `translate3d(${(1 - mainFrameIn) * 50}px, ${floatDashY}px, 0) scale(${interpolate(mainFrameIn, [0, 1], [0.94, 1])})`,
            }}
          >
            <BrowserMockup
              capturePath="captures/dashboard.png"
              url="subtexlab.xyz/app.html#/dashboard"
              width={920}
              rotateY={-5}
              rotateX={3}
              imageScale={zoomDash}
              glowColor="rgba(43, 255, 198, 0.24)"
            />
          </div>
        </div>
      </div>
    </AbsoluteFill>
  );
};
