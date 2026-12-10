import React from "react";
import { AbsoluteFill, interpolate, spring, useCurrentFrame, useVideoConfig } from "remotion";
import { Lock, Users, Cpu, Gavel, CheckCircle2 } from "lucide-react";
import { ArchitecturalBackdrop, COLORS, FONTS } from "../theme";

const STAGES = [
  {
    id: "01",
    label: "SEAL",
    desc: "Encrypt files locally in your browser & lock ETH in SubtexEscrow.",
    Icon: Lock,
    accent: false,
  },
  {
    id: "02",
    label: "MATCH",
    desc: "Assign an applicant runner and share the encrypted bundle privately.",
    Icon: Users,
    accent: false,
  },
  {
    id: "03",
    label: "RUN",
    desc: "Runner verifies SHA-256 against the on-chain cipherHash & executes.",
    Icon: Cpu,
    accent: false,
  },
  {
    id: "04",
    label: "VERDICT",
    desc: "SubtexLab arbiter reviews deliverables & signs PASS or FAIL on-chain.",
    Icon: Gavel,
    accent: false,
  },
  {
    id: "05",
    label: "SETTLE",
    desc: "PASS pays runner automatically. FAIL refunds requester in full.",
    Icon: CheckCircle2,
    accent: true,
  },
];

export const Scene3Pipeline: React.FC = () => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();

  const headIn = spring({ frame, fps, config: { damping: 18, stiffness: 120 } });
  const beamProgress = interpolate(frame, [20, 125], [0, 100], {
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
  });

  return (
    <AbsoluteFill>
      <ArchitecturalBackdrop accent="teal" />

      <div
        style={{
          position: "absolute",
          inset: "68px 72px 88px",
          display: "flex",
          flexDirection: "column",
          justifyContent: "space-between",
        }}
      >
        <div
          style={{
            opacity: headIn,
            transform: `translateY(${(1 - headIn) * 32}px)`,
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
            ■ HOW IT WORKS · 02 / FIVE STAGES
          </div>
          <div
            style={{
              fontFamily: FONTS.display,
              fontWeight: 800,
              fontSize: 74,
              lineHeight: 0.98,
              letterSpacing: "-0.035em",
              color: COLORS.chalk,
            }}
          >
            From{" "}
            <span style={{ fontFamily: FONTS.serif, fontStyle: "italic", fontWeight: 400, color: COLORS.signal }}>
              sealed capsule
            </span>{" "}
            to automatic settlement.
          </div>
        </div>

        {/* Connecting pipeline beam */}
        <div style={{ position: "relative", paddingTop: 20 }}>
          <div
            style={{
              position: "absolute",
              top: 90,
              left: 90,
              right: 90,
              height: 2,
              backgroundColor: COLORS.line,
            }}
          >
            <div
              style={{
                height: "100%",
                width: `${beamProgress}%`,
                background: `linear-gradient(90deg, ${COLORS.cobalt}, ${COLORS.signal})`,
                boxShadow: `0 0 18px ${COLORS.signal}`,
              }}
            />
          </div>

          <div
            style={{
              display: "grid",
              gridTemplateColumns: "repeat(5, minmax(0, 1fr))",
              gap: 20,
              position: "relative",
              zIndex: 2,
            }}
          >
            {STAGES.map((stage, idx) => {
              const delay = 14 + idx * 14;
              const s = spring({
                frame: Math.max(0, frame - delay),
                fps,
                config: { damping: 16, stiffness: 120 },
              });
              const active = beamProgress >= idx * 24;
              const Icon = stage.Icon;

              return (
                <div
                  key={stage.id}
                  style={{
                    backgroundColor: stage.accent ? "rgba(43, 255, 198, 0.08)" : COLORS.panel,
                    border: `1px solid ${
                      stage.accent || active ? COLORS.signal : COLORS.lineStrong
                    }`,
                    padding: "28px 24px",
                    minHeight: 370,
                    display: "flex",
                    flexDirection: "column",
                    justifyContent: "space-between",
                    opacity: s,
                    transform: `translateY(${(1 - s) * 44}px) scale(${interpolate(s, [0, 1], [0.95, 1])})`,
                    boxShadow: stage.accent ? "0 0 50px rgba(43,255,198,0.16)" : "none",
                  }}
                >
                  <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                    <span
                      style={{
                        fontFamily: FONTS.mono,
                        fontSize: 15,
                        color: stage.accent || active ? COLORS.signal : COLORS.muted,
                        letterSpacing: "0.08em",
                      }}
                    >
                      {stage.id}
                    </span>
                    <div
                      style={{
                        width: 48,
                        height: 48,
                        border: `1px solid ${stage.accent || active ? COLORS.signal : COLORS.line}`,
                        backgroundColor: COLORS.ink,
                        display: "grid",
                        placeItems: "center",
                      }}
                    >
                      <Icon size={24} color={stage.accent || active ? COLORS.signal : COLORS.chalk} />
                    </div>
                  </div>

                  <div style={{ display: "flex", flexDirection: "column", gap: 14 }}>
                    <div
                      style={{
                        fontFamily: FONTS.display,
                        fontWeight: 800,
                        fontSize: 34,
                        letterSpacing: "-0.02em",
                        color: stage.accent ? COLORS.signal : COLORS.chalk,
                      }}
                    >
                      {stage.label}
                    </div>
                    <div
                      style={{
                        fontFamily: FONTS.body,
                        fontSize: 21,
                        lineHeight: 1.42,
                        color: COLORS.muted,
                      }}
                    >
                      {stage.desc}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        <div
          style={{
            display: "flex",
            justifyContent: "space-between",
            borderTop: `1px solid ${COLORS.line}`,
            paddingTop: 22,
            fontFamily: FONTS.mono,
            fontSize: 15,
            color: COLORS.muted,
            letterSpacing: "0.06em",
          }}
        >
          <span>SELF-REFUND GRACE WINDOW: 3 DAYS AFTER DEADLINE</span>
          <span style={{ color: COLORS.signal }}>ON-CHAIN PROOF · SUBTEXESCROW.SOL</span>
        </div>
      </div>
    </AbsoluteFill>
  );
};
