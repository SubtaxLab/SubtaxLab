import React from "react";
import { AbsoluteFill, Img, interpolate, spring, staticFile, useCurrentFrame, useVideoConfig } from "remotion";
import { ShieldCheck, ShieldAlert } from "lucide-react";
import { ArchitecturalBackdrop, COLORS, FONTS } from "../theme";

export const Scene2Contrast: React.FC = () => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();

  const headIn = spring({ frame, fps, config: { damping: 18, stiffness: 120 } });
  const leftCard = spring({ frame: Math.max(0, frame - 12), fps, config: { damping: 17, stiffness: 110 } });
  const rightCard = spring({ frame: Math.max(0, frame - 24), fps, config: { damping: 17, stiffness: 110 } });
  const previewIn = spring({ frame: Math.max(0, frame - 32), fps, config: { damping: 16, stiffness: 95 } });

  const vaultZoom = interpolate(frame, [32, 162], [1.0, 1.05], {
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
  });

  return (
    <AbsoluteFill>
      <ArchitecturalBackdrop accent="split" />

      <div
        style={{
          position: "absolute",
          inset: "64px 72px 84px",
          display: "flex",
          flexDirection: "column",
          justifyContent: "space-between",
          gap: 32,
        }}
      >
        <div
          style={{
            display: "flex",
            justifyContent: "space-between",
            alignItems: "flex-end",
            opacity: headIn,
            transform: `translateY(${(1 - headIn) * 30}px)`,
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
              ■ THE PROBLEM · 01 / SEALED PRIVACY
            </div>
            <div
              style={{
                fontFamily: FONTS.display,
                fontWeight: 800,
                fontSize: 72,
                lineHeight: 0.98,
                letterSpacing: "-0.035em",
                color: COLORS.chalk,
              }}
            >
              Open boards leak.{" "}
              <span style={{ color: COLORS.signal }}>Sealed capsules</span>{" "}
              <span style={{ fontFamily: FONTS.serif, fontStyle: "italic", fontWeight: 400 }}>
                don&apos;t.
              </span>
            </div>
          </div>
        </div>

        <div
          style={{
            display: "grid",
            gridTemplateColumns: "0.78fr 0.78fr 1.44fr",
            gap: 24,
            flex: 1,
            alignItems: "center",
          }}
        >
          {/* Open Board warning panel */}
          <div
            style={{
              height: "100%",
              backgroundColor: COLORS.panel,
              border: `1px solid rgba(255, 92, 122, 0.45)`,
              padding: 32,
              display: "flex",
              flexDirection: "column",
              justifyContent: "space-between",
              opacity: leftCard,
              transform: `translateY(${(1 - leftCard) * 40}px)`,
            }}
          >
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
              <span style={{ fontFamily: FONTS.mono, fontSize: 14, color: COLORS.bad, letterSpacing: "0.08em" }}>
                OPEN BOARD
              </span>
              <ShieldAlert size={28} color={COLORS.bad} />
            </div>

            <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
              <div style={{ fontFamily: FONTS.display, fontWeight: 700, fontSize: 32, color: COLORS.chalk }}>
                Everyone reads it.
              </div>
              <div style={{ fontFamily: FONTS.body, fontSize: 22, color: COLORS.muted, lineHeight: 1.45 }}>
                Posting sensitive tasks on public boards leaks source code, benchmarks, and targets immediately.
              </div>
            </div>

            <div
              style={{
                borderTop: `1px solid rgba(255, 92, 122, 0.28)`,
                paddingTop: 16,
                fontFamily: FONTS.mono,
                fontSize: 13,
                color: COLORS.bad,
              }}
            >
              RISK · UNRELEASED WORK EXPOSED
            </div>
          </div>

          {/* Sealed Capsule shield panel */}
          <div
            style={{
              height: "100%",
              backgroundColor: COLORS.panel,
              border: `1px solid ${COLORS.signal}`,
              padding: 32,
              display: "flex",
              flexDirection: "column",
              justifyContent: "space-between",
              boxShadow: "0 0 60px rgba(43, 255, 198, 0.10)",
              opacity: rightCard,
              transform: `translateY(${(1 - rightCard) * 40}px)`,
            }}
          >
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
              <span style={{ fontFamily: FONTS.mono, fontSize: 14, color: COLORS.signal, letterSpacing: "0.08em" }}>
                SEALED CAPSULE
              </span>
              <ShieldCheck size={28} color={COLORS.signal} />
            </div>

            <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
              <div style={{ fontFamily: FONTS.display, fontWeight: 700, fontSize: 32, color: COLORS.chalk }}>
                Built for silence.
              </div>
              <div style={{ fontFamily: FONTS.body, fontSize: 22, color: COLORS.muted, lineHeight: 1.45 }}>
                Browser AES-GCM encryption ensures only hashes hit the chain. Plaintext stays private.
              </div>
            </div>

            <div
              style={{
                borderTop: `1px solid rgba(43, 255, 198, 0.28)`,
                paddingTop: 16,
                fontFamily: FONTS.mono,
                fontSize: 13,
                color: COLORS.signal,
              }}
            >
              PRIVATE PACKAGE · ON-CHAIN ESCROW
            </div>
          </div>

          {/* Full uncropped 16:10 vault.png capture */}
          <div
            style={{
              backgroundColor: COLORS.panel,
              border: `1px solid ${COLORS.lineStrong}`,
              boxShadow: "0 30px 90px rgba(0, 0, 0, 0.7)",
              opacity: previewIn,
              transform: `perspective(1200px) rotateY(-5deg) translate3d(${(1 - previewIn) * 60}px, 0, 0)`,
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
              }}
            >
              <span style={{ color: COLORS.signal }}>■ SUBTEX / ESCROW VAULT</span>
              <span style={{ color: COLORS.muted }}>PROTOCOL · NOTES · TRUST</span>
            </div>
            <div style={{ overflow: "hidden", aspectRatio: "16 / 10", backgroundColor: COLORS.ink }}>
              <Img
                src={staticFile("captures/vault.png")}
                style={{
                  width: "100%",
                  height: "100%",
                  objectFit: "cover",
                  transform: `scale(${vaultZoom})`,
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
