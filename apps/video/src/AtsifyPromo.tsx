import React from 'react';
import {
  AbsoluteFill,
  Audio,
  Sequence,
  interpolate,
  staticFile,
  useCurrentFrame,
  useVideoConfig,
} from 'remotion';
import manifest from './vo-manifest.json';
import {
  EASE_OUT_EXPO,
  PALETTE,
  blurIn,
  compoundExit,
  fadeIn,
  glideBetween,
  poly,
  scaleIn,
  slideIn,
  springPop,
} from './animations';
import {
  AtsifyMorphMark,
  CalligraphicSignature,
  NIB_OUTER,
  sampleLogoMorph,
} from './brandPaths';
import { PaperStage } from './components/PaperStage';
import { RealContractSheet } from './components/RealContractSheet';

const SubtitleBanner: React.FC<{
  text: string;
  durationInFrames: number;
  isVertical: boolean;
}> = ({ text, durationInFrames, isVertical }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();

  const enterOpacity = fadeIn(frame, fps, 0.14, 0.28);
  const exitOpacity = interpolate(
    frame,
    [Math.max(0, durationInFrames - 10), durationInFrames],
    [1, 0],
    { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' },
  );

  return (
    <div
      style={{
        position: 'absolute',
        left: isVertical ? 54 : 160,
        right: isVertical ? 54 : 160,
        bottom: isVertical ? 112 : 42,
        display: 'flex',
        justifyContent: 'center',
        pointerEvents: 'none',
        opacity: enterOpacity * exitOpacity,
      }}
    >
      <div
        style={{
          background: PALETTE.borderStrong,
          padding: 1.5,
          clipPath: poly(16),
          maxWidth: isVertical ? 960 : 1280,
        }}
      >
        <div
          style={{
            background: 'rgba(255, 255, 255, 0.96)',
            padding: isVertical ? '16px 36px' : '12px 36px',
            clipPath: poly(15),
            textAlign: 'center',
            fontFamily: "'Plus Jakarta Sans', system-ui, sans-serif",
            fontSize: isVertical ? 26 : 22,
            fontWeight: 600,
            lineHeight: 1.4,
            color: PALETTE.umber,
          }}
        >
          {text}
        </div>
      </div>
    </div>
  );
};

/* ============================================================================
   SCENE 1 — HOOK: Editorial Typography + Flubber Logo Morph
   ============================================================================ */
const SceneHook: React.FC<{ durationInFrames: number; isVertical: boolean }> = ({
  durationInFrames,
  isVertical,
}) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const exit = compoundExit(frame, fps, durationInFrames, 0.35);

  const line1Y = slideIn(frame, fps, 0.08, 42, 0.5);
  const line1Op = fadeIn(frame, fps, 0.08, 0.35);
  const line2Y = slideIn(frame, fps, 0.24, 42, 0.5);
  const line2Op = fadeIn(frame, fps, 0.24, 0.35);
  const bodyOp = fadeIn(frame, fps, 0.5, 0.45);
  const bodyBlur = blurIn(frame, fps, 0.5, 0.45, 5);

  const morphT = interpolate(frame, [16, 172], [0, 1], {
    extrapolateLeft: 'clamp',
    extrapolateRight: 'clamp',
  });
  const morph = sampleLogoMorph(morphT);
  const cardScale = scaleIn(frame, fps, 0.12, 0.92, 1, 0.55);
  const cardOp = fadeIn(frame, fps, 0.12, 0.4);
  const wordmarkOp = fadeIn(frame, fps, 3.8, 0.45);

  return (
    <PaperStage>
      <AbsoluteFill
        style={{
          opacity: exit.opacity,
          transform: `scale(${exit.scale})`,
          filter: `blur(${exit.blur}px)`,
          padding: isVertical ? '160px 72px 240px' : '90px 120px 140px',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
        }}
      >
        <div
          style={{
            width: '100%',
            maxWidth: 1560,
            display: 'grid',
            gridTemplateColumns: isVertical ? '1fr' : '1.15fr 0.85fr',
            gap: isVertical ? 64 : 84,
            alignItems: 'center',
          }}
        >
          {/* Editorial Headline */}
          <div style={{ textAlign: isVertical ? 'center' : 'left' }}>
            <div style={{ overflow: 'hidden' }}>
              <h1
                style={{
                  margin: 0,
                  fontFamily: "'Space Grotesk', sans-serif",
                  fontWeight: 700,
                  fontSize: isVertical ? 76 : 84,
                  lineHeight: 1.04,
                  letterSpacing: '-0.03em',
                  color: PALETTE.umber,
                  opacity: line1Op,
                  transform: `translateY(${line1Y}px)`,
                }}
              >
                Dokumen penting.
              </h1>
            </div>
            <div style={{ overflow: 'hidden', marginTop: 8 }}>
              <h1
                style={{
                  margin: 0,
                  fontFamily: "'Space Grotesk', sans-serif",
                  fontWeight: 700,
                  fontSize: isVertical ? 76 : 84,
                  lineHeight: 1.04,
                  letterSpacing: '-0.03em',
                  color: PALETTE.vermilion,
                  opacity: line2Op,
                  transform: `translateY(${line2Y}px)`,
                }}
              >
                Tetap di tangan Anda.
              </h1>
            </div>

            <p
              style={{
                marginTop: 28,
                fontSize: isVertical ? 28 : 26,
                lineHeight: 1.5,
                color: PALETTE.sienna,
                maxWidth: isVertical ? '100%' : 620,
                opacity: bodyOp,
                filter: `blur(${bodyBlur}px)`,
              }}
            >
              Tanda tangani kontrak dan ubah format berkas langsung dari perangkat Anda.
            </p>
          </div>

          {/* Minimalist SVG Logo Morph Showcase */}
          <div
            style={{
              display: 'flex',
              justifyContent: 'center',
              opacity: cardOp,
              transform: `scale(${cardScale})`,
            }}
          >
            <div
              style={{
                width: isVertical ? 440 : 460,
                height: isVertical ? 440 : 460,
                background: PALETTE.surface,
                border: `2px solid ${PALETTE.borderStrong}`,
                display: 'flex',
                flexDirection: 'column',
                alignItems: 'center',
                justifyContent: 'center',
                gap: 24,
              }}
            >
              <AtsifyMorphMark
                outerPath={morph.outerPath}
                innerOpacity={morph.innerDetailOpacity}
                size={isVertical ? 210 : 220}
                fill={PALETTE.vermilion}
                cutoutFill={PALETTE.surface}
              />
              <div
                style={{
                  fontFamily: "'Space Grotesk', sans-serif",
                  fontWeight: 700,
                  fontSize: 38,
                  letterSpacing: '-0.02em',
                  color: PALETTE.umber,
                  opacity: wordmarkOp,
                }}
              >
                Atsify
              </div>
            </div>
          </div>
        </div>
      </AbsoluteFill>
    </PaperStage>
  );
};

/* ============================================================================
   SCENE 2 — IMPORT & MULTI-PAGE PREVIEW (Centered, Unclipped, Real Contract)
   ============================================================================ */
const SceneImportDoc: React.FC<{ durationInFrames: number; isVertical: boolean }> = ({
  durationInFrames,
  isVertical,
}) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const exit = compoundExit(frame, fps, durationInFrames, 0.35);

  const winScale = scaleIn(frame, fps, 0.05, 0.94, 1.0, 0.55);
  const winOp = fadeIn(frame, fps, 0.05, 0.35);

  // Clean file drop badge before document pages settle
  const chipDropY = glideBetween(frame, 8, 44, -90, 0);
  const chipOp =
    interpolate(frame, [6, 20], [0, 1], { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' }) *
    interpolate(frame, [46, 62], [1, 0], { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' });

  const sheetOp = fadeIn(frame, fps, 1.4, 0.45);
  const activePage = frame >= 150 ? 2 : 1;

  const formats = ['PDF', 'DOCX', 'XLSX', 'PPTX', 'PNG', 'JPG'];

  return (
    <PaperStage>
      <AbsoluteFill
        style={{
          opacity: exit.opacity,
          transform: `scale(${exit.scale})`,
          filter: `blur(${exit.blur}px)`,
          padding: isVertical ? '120px 44px 230px' : '58px 110px 128px',
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'center',
          justifyContent: 'center',
          gap: isVertical ? 26 : 20,
        }}
      >
        {/* Clean unclipped Desktop/Mobile App Frame */}
        <div
          style={{
            width: '100%',
            maxWidth: isVertical ? 960 : 1420,
            height: isVertical ? 1160 : 750,
            background: PALETTE.surface,
            border: `2px solid ${PALETTE.borderStrong}`,
            display: 'flex',
            flexDirection: 'column',
            opacity: winOp,
            transform: `scale(${winScale})`,
            overflow: 'hidden',
          }}
        >
          {/* App Topbar */}
          <div
            style={{
              height: 68,
              padding: '0 28px',
              borderBottom: `1.5px solid ${PALETTE.hairline}`,
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              background: PALETTE.surface,
              flexShrink: 0,
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
              <AtsifyMorphMark outerPath={NIB_OUTER} innerOpacity={1} size={32} cutoutFill={PALETTE.surface} />
              <span style={{ fontFamily: "'Space Grotesk', sans-serif", fontWeight: 700, fontSize: 24 }}>
                Atsify
              </span>
            </div>

            <div style={{ display: 'flex', gap: 8 }}>
              <div
                style={{
                  padding: '8px 22px',
                  background: PALETTE.vermilion,
                  color: PALETTE.onAccent,
                  fontSize: 13,
                  fontWeight: 700,
                  clipPath: poly(12),
                }}
              >
                TANDA TANGAN
              </div>
              <div
                style={{
                  padding: '8px 22px',
                  background: PALETTE.tint,
                  color: PALETTE.sienna,
                  fontSize: 13,
                  fontWeight: 700,
                  clipPath: poly(12),
                }}
              >
                BRANKAS
              </div>
              <div
                style={{
                  padding: '8px 22px',
                  background: PALETTE.tint,
                  color: PALETTE.sienna,
                  fontSize: 13,
                  fontWeight: 700,
                  clipPath: poly(12),
                }}
              >
                KONVERSI
              </div>
            </div>
          </div>

          {/* Workspace Body */}
          <div
            style={{
              flex: 1,
              background: PALETTE.tint,
              padding: isVertical ? 22 : 24,
              display: 'grid',
              gridTemplateColumns: isVertical ? '1fr' : '210px 1fr',
              gap: 20,
              minHeight: 0,
              position: 'relative',
            }}
          >
            {/* File Drop Indicator */}
            {chipOp > 0.01 && (
              <div
                style={{
                  position: 'absolute',
                  inset: 0,
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  zIndex: 20,
                  opacity: chipOp,
                  transform: `translateY(${chipDropY}px)`,
                  pointerEvents: 'none',
                }}
              >
                <div
                  style={{
                    background: PALETTE.surface,
                    border: `2px solid ${PALETTE.vermilion}`,
                    padding: '18px 38px',
                    clipPath: poly(18),
                    fontWeight: 700,
                    fontSize: 22,
                    color: PALETTE.umber,
                  }}
                >
                  Perjanjian-Kerjasama-2026.pdf
                </div>
              </div>
            )}

            {/* Left Page Rail (hidden vertical strip collapses horizontally on vertical layout) */}
            {!isVertical && (
              <div
                style={{
                  background: PALETTE.surface,
                  border: `1.5px solid ${PALETTE.hairline}`,
                  padding: 14,
                  display: 'flex',
                  flexDirection: 'column',
                  gap: 12,
                  opacity: sheetOp,
                }}
              >
                <div style={{ fontSize: 13, fontWeight: 700, color: PALETTE.sienna }}>Halaman (2)</div>
                {[1, 2].map((pg) => (
                  <div
                    key={pg}
                    style={{
                      padding: 10,
                      border: `2px solid ${activePage === pg ? PALETTE.vermilion : PALETTE.hairline}`,
                      background: activePage === pg ? PALETTE.highlight : PALETTE.canvas,
                    }}
                  >
                    <div style={{ fontSize: 12, fontWeight: 700 }}>Halaman {pg}</div>
                    <div style={{ fontSize: 11, color: PALETTE.sienna, marginTop: 4 }}>
                      {pg === 1 ? 'Pasal & Ketentuan' : 'Lembar Pengesahan'}
                    </div>
                  </div>
                ))}
              </div>
            )}

            {/* Real Contract Preview Centerpiece */}
            <div
              style={{
                display: 'flex',
                justifyContent: 'center',
                alignItems: 'stretch',
                minHeight: 0,
                opacity: sheetOp,
              }}
            >
              <div style={{ width: '100%', maxWidth: isVertical ? 820 : 880, height: '100%' }}>
                <RealContractSheet pageNumber={activePage} compact />
              </div>
            </div>
          </div>
        </div>

        {/* Clean Supported Formats Row */}
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 10, justifyContent: 'center' }}>
          {formats.map((fmt, idx) => {
            const p = springPop(frame, fps, 1.8 + idx * 0.08, { damping: 16, stiffness: 220, mass: 0.5 });
            return (
              <div
                key={fmt}
                style={{
                  background: PALETTE.surface,
                  border: `1.5px solid ${PALETTE.borderStrong}`,
                  padding: '6px 22px',
                  clipPath: poly(10),
                  fontFamily: "'JetBrains Mono', monospace",
                  fontSize: 14,
                  fontWeight: 700,
                  color: PALETTE.umber,
                  opacity: p,
                  transform: `translateY(${(1 - p) * 16}px)`,
                }}
              >
                {fmt}
              </div>
            );
          })}
        </div>
      </AbsoluteFill>
    </PaperStage>
  );
};

/* ============================================================================
   SCENE 3 — SIGNATURE DETECTION: Keynote Diagonal Before / After Reveal
   ============================================================================ */
const SceneDetectTtd: React.FC<{ durationInFrames: number; isVertical: boolean }> = ({
  durationInFrames,
  isVertical,
}) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const exit = compoundExit(frame, fps, durationInFrames, 0.35);

  const cardOp = fadeIn(frame, fps, 0.06, 0.4);
  const cardScale = scaleIn(frame, fps, 0.06, 0.94, 1.0, 0.5);

  // Smooth one-shot diagonal split wipe across the full card (0 -> 100%)
  const wipe = interpolate(frame, [46, 176], [0, 100], {
    extrapolateLeft: 'clamp',
    extrapolateRight: 'clamp',
    easing: EASE_OUT_EXPO,
  });

  const bracketOp = fadeIn(frame, fps, 5.2, 0.4);
  const footerOp = fadeIn(frame, fps, 5.8, 0.4);

  const boxWidth = isVertical ? 900 : 1260;
  const boxHeight = isVertical ? 760 : 610;
  const slant = 90;

  // Reveal clean area from left to right using an exact diagonal parallelogram wipe
  const rightTop = Math.min(108, wipe * 1.08);
  const rightBot = Math.max(-8, wipe * 1.08 - (slant / boxWidth) * 100);

  return (
    <PaperStage>
      <AbsoluteFill
        style={{
          opacity: exit.opacity,
          transform: `scale(${exit.scale})`,
          filter: `blur(${exit.blur}px)`,
          padding: isVertical ? '140px 54px 230px' : '64px 120px 136px',
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'center',
          justifyContent: 'center',
          gap: 24,
        }}
      >
        {/* Clean Frame Header */}
        <div
          style={{
            width: boxWidth,
            maxWidth: '100%',
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'baseline',
            opacity: cardOp,
          }}
        >
          <h2
            style={{
              margin: 0,
              fontFamily: "'Space Grotesk', sans-serif",
              fontSize: isVertical ? 40 : 42,
              fontWeight: 700,
              color: PALETTE.umber,
            }}
          >
            Ekstraksi Tanda Tangan Otomatis
          </h2>
          <div style={{ fontSize: 16, fontWeight: 700, color: PALETTE.vermilion }}>
            {wipe < 92 ? 'Membersihkan latar kertas...' : 'PNG Transparan Siap Pakai'}
          </div>
        </div>

        {/* Full-Stage Before/After Split Card (Zero Empty Panels) */}
        <div
          style={{
            width: boxWidth,
            maxWidth: '100%',
            height: boxHeight,
            border: `2px solid ${PALETTE.borderStrong}`,
            background: PALETTE.surface,
            position: 'relative',
            overflow: 'hidden',
            opacity: cardOp,
            transform: `scale(${cardScale})`,
            display: 'flex',
            flexDirection: 'column',
          }}
        >
          <div style={{ position: 'relative', flex: 1 }}>
            {/* BEFORE Layer: Shadowed Photo Paper + Raw Ink */}
            <div
              style={{
                position: 'absolute',
                inset: 0,
                background: 'linear-gradient(135deg, #D8CCB8 0%, #EFE5D6 52%, #DDD0BF 100%)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
              }}
            >
              {/* Faint paper signature baseline */}
              <div
                style={{
                  position: 'absolute',
                  width: '62%',
                  height: 2,
                  background: 'rgba(61,33,23,0.18)',
                  transform: 'translateY(82px) rotate(-1.2deg)',
                }}
              />
              <div style={{ transform: 'rotate(-1.2deg)' }}>
                <CalligraphicSignature
                  width={isVertical ? 600 : 720}
                  height={isVertical ? 220 : 260}
                  color="#4B3429"
                />
              </div>
              <div
                style={{
                  position: 'absolute',
                  top: 22,
                  left: 24,
                  background: PALETTE.tint,
                  color: PALETTE.umber,
                  padding: '6px 18px',
                  clipPath: poly(10),
                  fontSize: 13,
                  fontWeight: 700,
                }}
              >
                Foto Kertas / PDF
              </div>
            </div>

            {/* AFTER Layer: Immaculate Warm Checkerboard + Crisp Ink Cutout */}
            <div
              style={{
                position: 'absolute',
                inset: 0,
                backgroundColor: '#FBF7F0',
                backgroundImage:
                  'linear-gradient(45deg, #EFE4D4 25%, transparent 25%), linear-gradient(-45deg, #EFE4D4 25%, transparent 25%), linear-gradient(45deg, transparent 75%, #EFE4D4 75%), linear-gradient(-45deg, transparent 75%, #EFE4D4 75%)',
                backgroundSize: '28px 28px',
                backgroundPosition: '0 0, 0 14px, 14px -14px, -14px 0',
                clipPath: `polygon(-10% 0%, ${rightTop}% 0%, ${rightBot}% 100%, -10% 100%)`,
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
              }}
            >
              <div style={{ position: 'relative', padding: '18px 28px' }}>
                <CalligraphicSignature
                  width={isVertical ? 600 : 720}
                  height={isVertical ? 220 : 260}
                  color={PALETTE.umber}
                />
                {/* Precision corner crop box */}
                <div
                  style={{
                    position: 'absolute',
                    inset: 0,
                    border: `2px solid ${PALETTE.vermilion}`,
                    opacity: bracketOp,
                  }}
                />
              </div>

              <div
                style={{
                  position: 'absolute',
                  top: 22,
                  right: 24,
                  background: PALETTE.vermilion,
                  color: PALETTE.onAccent,
                  padding: '6px 20px',
                  clipPath: poly(10),
                  fontSize: 13,
                  fontWeight: 700,
                }}
              >
                Hasil Transparan
              </div>
            </div>

            {/* Sharp Vermilion Wipe Divider */}
            {wipe > 0.5 && wipe < 99.5 && (
              <div
                style={{
                  position: 'absolute',
                  top: -20,
                  bottom: -20,
                  left: `${wipe}%`,
                  width: 4,
                  background: PALETTE.vermilion,
                  transform: 'skewX(-9deg)',
                }}
              />
            )}
          </div>

          {/* Calm Action Footer inside Card */}
          <div
            style={{
              height: 68,
              borderTop: `1.5px solid ${PALETTE.hairline}`,
              background: PALETTE.surface,
              padding: '0 26px',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              opacity: footerOp,
            }}
          >
            <div style={{ display: 'flex', gap: 10 }}>
              {['Umber', 'Gelap', 'Stempel'].map((tone, i) => (
                <div
                  key={tone}
                  style={{
                    padding: '6px 18px',
                    clipPath: poly(8),
                    background: i === 0 ? PALETTE.vermilion : PALETTE.tint,
                    color: i === 0 ? PALETTE.onAccent : PALETTE.umber,
                    fontSize: 13,
                    fontWeight: 700,
                  }}
                >
                  {tone}
                </div>
              ))}
            </div>
            <div
              style={{
                padding: '9px 26px',
                background: PALETTE.umber,
                color: PALETTE.onAccent,
                clipPath: poly(12),
                fontSize: 13.5,
                fontWeight: 700,
              }}
            >
              Simpan ke Brankas
            </div>
          </div>
        </div>
      </AbsoluteFill>
    </PaperStage>
  );
};

/* ============================================================================
   SCENE 4 — SIGN PLACEMENT + CLEAN FORMAT CONVERTER CASCADE
   ============================================================================ */
const SceneSignConvert: React.FC<{ durationInFrames: number; isVertical: boolean }> = ({
  durationInFrames,
  isVertical,
}) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const exit = compoundExit(frame, fps, durationInFrames, 0.35);

  const leftOp = fadeIn(frame, fps, 0.06, 0.4);
  const leftScale = scaleIn(frame, fps, 0.06, 0.94, 1.0, 0.5);
  const sigDrop = springPop(frame, fps, 0.55, { damping: 14, stiffness: 180, mass: 0.6 });

  const convRows = [
    { pair: 'DOCX ke PDF', info: 'Dokumen Kantor' },
    { pair: 'XLSX ke CSV', info: 'Lembar Kerja' },
    { pair: 'PNG ke WEBP', info: 'Gambar Web' },
    { pair: 'SVG ke PNG', info: 'Grafis Vektor' },
  ];

  return (
    <PaperStage>
      <AbsoluteFill
        style={{
          opacity: exit.opacity,
          transform: `scale(${exit.scale})`,
          filter: `blur(${exit.blur}px)`,
          padding: isVertical ? '120px 52px 230px' : '74px 100px 144px',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
        }}
      >
        <div
          style={{
            width: '100%',
            maxWidth: 1560,
            display: 'grid',
            gridTemplateColumns: isVertical ? '1fr' : '1.08fr 0.92fr',
            gap: isVertical ? 36 : 56,
            alignItems: 'center',
          }}
        >
          {/* Left: Signed Page Confirmation */}
          <div
            style={{
              height: isVertical ? 640 : 690,
              opacity: leftOp,
              transform: `scale(${leftScale})`,
            }}
          >
            <RealContractSheet pageNumber={2} signed sigProgress={sigDrop} compact={isVertical} />
          </div>

          {/* Right: Clean Conversion Rows (Zero Crate Names, Zero Fake Timers) */}
          <div style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
            <div style={{ opacity: fadeIn(frame, fps, 3.0, 0.4) }}>
              <h2
                style={{
                  margin: 0,
                  fontFamily: "'Space Grotesk', sans-serif",
                  fontSize: isVertical ? 38 : 42,
                  color: PALETTE.umber,
                }}
              >
                Konversi Berkas Instan
              </h2>
              <div style={{ fontSize: 18, color: PALETTE.sienna, marginTop: 6 }}>
                Pilih format tujuan dan simpan berkas seketika.
              </div>
            </div>

            {convRows.map((row, idx) => {
              const p = springPop(frame, fps, 3.5 + idx * 0.24, {
                damping: 15,
                stiffness: 200,
                mass: 0.55,
              });
              const done = frame > (3.9 + idx * 0.24) * fps;
              return (
                <div
                  key={row.pair}
                  style={{
                    background: done ? PALETTE.vermilion : PALETTE.borderStrong,
                    padding: 2,
                    clipPath: poly(18),
                    opacity: p,
                    transform: `translateX(${(1 - p) * 54}px)`,
                  }}
                >
                  <div
                    style={{
                      background: PALETTE.surface,
                      padding: isVertical ? '16px 28px' : '18px 34px',
                      clipPath: poly(17),
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                    }}
                  >
                    <div>
                      <div style={{ fontSize: 13, color: PALETTE.sienna, fontWeight: 600 }}>
                        {row.info}
                      </div>
                      <div
                        style={{
                          fontFamily: "'Space Grotesk', sans-serif",
                          fontWeight: 700,
                          fontSize: isVertical ? 24 : 26,
                          color: PALETTE.umber,
                        }}
                      >
                        {row.pair}
                      </div>
                    </div>
                    <div
                      style={{
                        padding: '6px 18px',
                        background: done ? PALETTE.vermilion : PALETTE.tint,
                        color: done ? PALETTE.onAccent : PALETTE.sienna,
                        clipPath: poly(10),
                        fontSize: 13,
                        fontWeight: 700,
                      }}
                    >
                      {done ? 'Selesai' : 'Siap'}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </AbsoluteFill>
    </PaperStage>
  );
};

/* ============================================================================
   SCENE 5 — CLOSE: Converge Devices into Atsify Nib Lockup
   ============================================================================ */
const SceneClose: React.FC<{ isVertical: boolean }> = ({ isVertical }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();

  const converge = glideBetween(frame, 8, 72, 1, 0);
  const morphT = interpolate(frame, [16, 86], [0.74, 1.0], {
    extrapolateLeft: 'clamp',
    extrapolateRight: 'clamp',
  });
  const morph = sampleLogoMorph(morphT);

  const lockupOp = fadeIn(frame, fps, 1.3, 0.55);
  const lockupScale = scaleIn(frame, fps, 1.3, 0.94, 1.0, 0.6);
  const platformsOp = fadeIn(frame, fps, 2.4, 0.5);

  return (
    <PaperStage>
      <AbsoluteFill
        style={{
          padding: isVertical ? '160px 60px 240px' : '90px 120px 150px',
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'center',
          justifyContent: 'center',
          gap: 32,
        }}
      >
        {/* Subtle converging geometric frames flanking centerpiece Nib */}
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            gap: isVertical ? 28 : 56,
          }}
        >
          {/* Left architectural window card glides inward */}
          <div
            style={{
              width: isVertical ? 120 : 180,
              height: isVertical ? 90 : 120,
              border: `2px solid ${PALETTE.borderStrong}`,
              background: PALETTE.surface,
              opacity: converge * 0.85,
              transform: `translateX(${converge * -70}px) scale(${0.8 + converge * 0.2})`,
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              fontSize: 14,
              fontWeight: 700,
              color: PALETTE.sienna,
            }}
          >
            Desktop
          </div>

          <AtsifyMorphMark
            outerPath={morph.outerPath}
            innerOpacity={morph.innerDetailOpacity}
            size={isVertical ? 180 : 196}
            fill={PALETTE.vermilion}
            cutoutFill={PALETTE.canvas}
          />

          {/* Right mobile silhouette card glides inward */}
          <div
            style={{
              width: isVertical ? 90 : 110,
              height: isVertical ? 140 : 165,
              border: `2px solid ${PALETTE.borderStrong}`,
              background: PALETTE.surface,
              opacity: converge * 0.85,
              transform: `translateX(${converge * 70}px) scale(${0.8 + converge * 0.2})`,
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              fontSize: 14,
              fontWeight: 700,
              color: PALETTE.sienna,
            }}
          >
            Seluler
          </div>
        </div>

        {/* Minimalist Brand Wordmark Lockup */}
        <div
          style={{
            textAlign: 'center',
            opacity: lockupOp,
            transform: `scale(${lockupScale})`,
          }}
        >
          <div
            style={{
              fontFamily: "'Space Grotesk', sans-serif",
              fontWeight: 700,
              fontSize: isVertical ? 96 : 108,
              lineHeight: 1,
              letterSpacing: '-0.03em',
              color: PALETTE.umber,
            }}
          >
            Atsify
          </div>
          <div
            style={{
              marginTop: 14,
              fontSize: isVertical ? 28 : 28,
              color: PALETTE.sienna,
              fontWeight: 600,
            }}
          >
            Tanda Tangan &amp; Konversi Berkas
          </div>
        </div>

        {/* Platforms row */}
        <div
          style={{
            display: 'flex',
            flexWrap: 'wrap',
            gap: 12,
            justifyContent: 'center',
            opacity: platformsOp,
          }}
        >
          {['Windows', 'Android', 'Web'].map((plat) => (
            <div
              key={plat}
              style={{
                background: PALETTE.surface,
                border: `1.5px solid ${PALETTE.borderStrong}`,
                padding: '9px 28px',
                clipPath: poly(12),
                fontWeight: 700,
                fontSize: 17,
                color: PALETTE.umber,
              }}
            >
              {plat}
            </div>
          ))}
        </div>
      </AbsoluteFill>
    </PaperStage>
  );
};

/* ============================================================================
   MAIN COMPOSITION — Synchronized 1-to-1 with Existing Approved Voiceover
   ============================================================================ */
export const AtsifyPromo: React.FC = () => {
  const { width, height } = useVideoConfig();
  const isVertical = height > width;
  const scenes = manifest.scenes;

  return (
    <AbsoluteFill style={{ backgroundColor: PALETTE.canvas }}>
      {scenes.map((scene) => (
        <Sequence
          key={scene.id}
          from={scene.startFrame}
          durationInFrames={scene.durationInFrames}
        >
          {scene.id === 'hook' && (
            <SceneHook durationInFrames={scene.durationInFrames} isVertical={isVertical} />
          )}
          {scene.id === 'import-doc' && (
            <SceneImportDoc durationInFrames={scene.durationInFrames} isVertical={isVertical} />
          )}
          {scene.id === 'detect-ttd' && (
            <SceneDetectTtd durationInFrames={scene.durationInFrames} isVertical={isVertical} />
          )}
          {scene.id === 'sign-convert' && (
            <SceneSignConvert durationInFrames={scene.durationInFrames} isVertical={isVertical} />
          )}
          {scene.id === 'close' && <SceneClose isVertical={isVertical} />}

          <Audio src={staticFile(scene.file)} volume={1.0} />
          <SubtitleBanner
            text={scene.subtitle}
            durationInFrames={scene.durationInFrames}
            isVertical={isVertical}
          />
        </Sequence>
      ))}

      {/* Subtle tactile SFX cues aligned with key visual beats */}
      <Sequence from={232} durationInFrames={30}>
        <Audio src={staticFile('sfx/sfx-click.wav')} volume={0.18} />
      </Sequence>
      <Sequence from={544} durationInFrames={45}>
        <Audio src={staticFile('sfx/sfx-shutter.wav')} volume={0.18} />
      </Sequence>
      <Sequence from={796} durationInFrames={45}>
        <Audio src={staticFile('sfx/sfx-stamp.wav')} volume={0.22} />
      </Sequence>
    </AbsoluteFill>
  );
};
