import { Easing, interpolate, spring } from 'remotion';

export const EASE_OUT_EXPO = Easing.bezier(0.16, 1, 0.3, 1);
export const EASE_SMOOTH_GLIDE = Easing.bezier(0.25, 0.1, 0.25, 1);
export const EASE_DRAMATIC = Easing.bezier(0.7, 0, 0.3, 1);

export const PALETTE = {
  canvas: '#FBF7F0',
  surface: '#FFFFFF',
  tint: '#F5EADB',
  highlight: '#FCE8DD',
  hairline: '#E4CDBA',
  borderStrong: '#D98A5F',
  vermilion: '#D94F2A',
  vermilionDark: '#BC3E1C',
  apricot: '#E6833A',
  ochre: '#F2A949',
  umber: '#3D2117',
  pitchInk: '#1C120E',
  sienna: '#7A5342',
  onAccent: '#FFFDF9',
};

export const poly = (shear: number) =>
  `polygon(${shear}px 0%, 100% 0%, calc(100% - ${shear}px) 100%, 0% 100%)`;

export function fadeIn(
  frame: number,
  fps: number,
  delaySec = 0,
  durationSec = 0.4,
): number {
  const start = delaySec * fps;
  const end = start + durationSec * fps;
  return interpolate(frame, [start, end], [0, 1], {
    extrapolateLeft: 'clamp',
    extrapolateRight: 'clamp',
    easing: EASE_OUT_EXPO,
  });
}

export function slideIn(
  frame: number,
  fps: number,
  delaySec = 0,
  distance = 40,
  durationSec = 0.45,
): number {
  const start = delaySec * fps;
  const end = start + durationSec * fps;
  return interpolate(frame, [start, end], [distance, 0], {
    extrapolateLeft: 'clamp',
    extrapolateRight: 'clamp',
    easing: EASE_OUT_EXPO,
  });
}

export function scaleIn(
  frame: number,
  fps: number,
  delaySec = 0,
  from = 0.9,
  to = 1.0,
  durationSec = 0.45,
): number {
  const start = delaySec * fps;
  const end = start + durationSec * fps;
  return interpolate(frame, [start, end], [from, to], {
    extrapolateLeft: 'clamp',
    extrapolateRight: 'clamp',
    easing: EASE_OUT_EXPO,
  });
}

export function blurIn(
  frame: number,
  fps: number,
  delaySec = 0,
  durationSec = 0.4,
  maxBlur = 8,
): number {
  const start = delaySec * fps;
  const end = start + durationSec * fps;
  return interpolate(frame, [start, end], [maxBlur, 0], {
    extrapolateLeft: 'clamp',
    extrapolateRight: 'clamp',
    easing: EASE_OUT_EXPO,
  });
}

export function springPop(
  frame: number,
  fps: number,
  delaySec = 0,
  config?: { damping?: number; stiffness?: number; mass?: number },
): number {
  const delayFrames = Math.round(delaySec * fps);
  if (frame < delayFrames) return 0;
  return spring({
    frame: frame - delayFrames,
    fps,
    config: {
      damping: config?.damping ?? 13,
      stiffness: config?.stiffness ?? 200,
      mass: config?.mass ?? 0.6,
    },
  });
}

export function compoundExit(
  frame: number,
  fps: number,
  durationInFrames: number,
  fadeDurSec = 0.35,
) {
  const fadeFrames = fadeDurSec * fps;
  const start = Math.max(0, durationInFrames - fadeFrames);
  const opacity = interpolate(frame, [start, durationInFrames], [1, 0], {
    extrapolateLeft: 'clamp',
    extrapolateRight: 'clamp',
    easing: EASE_SMOOTH_GLIDE,
  });
  const scale = interpolate(frame, [start, durationInFrames], [1, 0.96], {
    extrapolateLeft: 'clamp',
    extrapolateRight: 'clamp',
    easing: EASE_SMOOTH_GLIDE,
  });
  const blur = interpolate(frame, [start, durationInFrames], [0, 5], {
    extrapolateLeft: 'clamp',
    extrapolateRight: 'clamp',
    easing: EASE_SMOOTH_GLIDE,
  });
  return { opacity, scale, blur };
}

export function glideBetween(
  frame: number,
  startFrame: number,
  endFrame: number,
  from: number,
  to: number,
): number {
  return interpolate(frame, [startFrame, endFrame], [from, to], {
    extrapolateLeft: 'clamp',
    extrapolateRight: 'clamp',
    easing: EASE_OUT_EXPO,
  });
}
