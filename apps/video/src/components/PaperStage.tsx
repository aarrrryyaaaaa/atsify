import React from 'react';
import { AbsoluteFill, interpolate, useCurrentFrame, useVideoConfig } from 'remotion';
import { PALETTE, poly } from '../animations';

export const PaperStage: React.FC<{
  children: React.ReactNode;
}> = ({ children }) => {
  const frame = useCurrentFrame();
  const { durationInFrames } = useVideoConfig();

  const shift = interpolate(frame, [0, durationInFrames], [0, 8], {
    extrapolateLeft: 'clamp',
    extrapolateRight: 'clamp',
  });

  return (
    <AbsoluteFill
      style={{
        backgroundColor: PALETTE.canvas,
        fontFamily: "'Plus Jakarta Sans', system-ui, sans-serif",
        color: PALETTE.umber,
        overflow: 'hidden',
      }}
    >
      {/* Layer 1: Warm sunlit gradient plane with gentle parallax */}
      <AbsoluteFill
        style={{
          background: `radial-gradient(circle at ${22 + shift}% 18%, rgba(252,232,221,0.72) 0%, rgba(245,234,219,0.28) 46%, transparent 74%), radial-gradient(circle at ${82 - shift * 0.6}% 84%, rgba(245,234,219,0.6) 0%, transparent 62%)`,
        }}
      />

      {/* Layer 2: Restrained architectural corner accent bands */}
      <div
        style={{
          position: 'absolute',
          top: -28,
          right: -40,
          width: 440,
          height: 84,
          background: PALETTE.tint,
          clipPath: poly(42),
          opacity: 0.72,
        }}
      />
      <div
        style={{
          position: 'absolute',
          bottom: -24,
          left: -50,
          width: 380,
          height: 70,
          background: PALETTE.highlight,
          clipPath: poly(36),
          opacity: 0.75,
        }}
      />

      {/* Layer 3: Main foreground scene content */}
      <AbsoluteFill>{children}</AbsoluteFill>
    </AbsoluteFill>
  );
};
