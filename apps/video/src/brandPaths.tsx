import React from 'react';
import { interpolate as flubberInterpolate } from 'flubber';
import { Easing, interpolate } from 'remotion';

export const NIB_OUTER =
  'M 128 22 L 35 110 L 59 152 L 37 234 L 84.7 234 L 96 192 L 160 192 L 171.3 234 L 219 234 L 197 152 L 221 110 Z';
export const DOC_OUTER = 'M 54 24 L 166 24 L 204 62 L 204 232 L 54 232 Z';
export const BLADE_OUTER = 'M 86 48 L 226 48 L 170 208 L 30 208 Z';

const nibToDoc = flubberInterpolate(NIB_OUTER, DOC_OUTER, { maxSegmentLength: 3 });
const docToBlade = flubberInterpolate(DOC_OUTER, BLADE_OUTER, { maxSegmentLength: 3 });
const bladeToNib = flubberInterpolate(BLADE_OUTER, NIB_OUTER, { maxSegmentLength: 3 });

const EASE_MORPH = Easing.bezier(0.65, 0, 0.35, 1);

/** Evaluates a 3-stage logo morph timeline normalized between t = 0..1. */
export function sampleLogoMorph(t: number): {
  outerPath: string;
  innerDetailOpacity: number;
} {
  const clamped = Math.max(0, Math.min(1, t));
  if (clamped < 0.1) {
    return { outerPath: NIB_OUTER, innerDetailOpacity: 1 };
  }
  if (clamped < 0.36) {
    const p = EASE_MORPH(
      interpolate(clamped, [0.1, 0.36], [0, 1], {
        extrapolateLeft: 'clamp',
        extrapolateRight: 'clamp',
      }),
    );
    return { outerPath: nibToDoc(p), innerDetailOpacity: Math.max(0, 1 - p * 2.5) };
  }
  if (clamped < 0.44) {
    return { outerPath: DOC_OUTER, innerDetailOpacity: 0 };
  }
  if (clamped < 0.68) {
    const p = EASE_MORPH(
      interpolate(clamped, [0.44, 0.68], [0, 1], {
        extrapolateLeft: 'clamp',
        extrapolateRight: 'clamp',
      }),
    );
    return { outerPath: docToBlade(p), innerDetailOpacity: 0 };
  }
  if (clamped < 0.74) {
    return { outerPath: BLADE_OUTER, innerDetailOpacity: 0 };
  }
  const p = EASE_MORPH(
    interpolate(clamped, [0.74, 0.96], [0, 1], {
      extrapolateLeft: 'clamp',
      extrapolateRight: 'clamp',
    }),
  );
  return {
    outerPath: bladeToNib(p),
    innerDetailOpacity: Math.max(0, (p - 0.52) / 0.48),
  };
}

export const AtsifyMorphMark: React.FC<{
  outerPath: string;
  innerOpacity: number;
  size: number;
  fill?: string;
  cutoutFill?: string;
}> = ({ outerPath, innerOpacity, size, fill = '#D94F2A', cutoutFill = '#FBF7F0' }) => (
  <svg width={size} height={size} viewBox="0 0 256 256" fill="none">
    <path d={outerPath} fill={fill} />
    <g style={{ opacity: innerOpacity }}>
      <path d="M 123 20 L 123 81 A 16 16 0 1 0 133 81 L 133 20 Z" fill={cutoutFill} />
      <path d="M 128 134 L 104 176 L 152 176 Z" fill={cutoutFill} />
    </g>
  </svg>
);

/** Variable-weight calligraphic fountain-pen signature (tapered ribbon strokes + terminal underline). */
export const CalligraphicSignature: React.FC<{
  width: number;
  height: number;
  color?: string;
  strokeReveal?: number;
}> = ({ width, height, color = '#3D2117', strokeReveal = 1 }) => {
  const dashOffset = Math.round((1 - Math.max(0, Math.min(1, strokeReveal))) * 760);
  return (
    <svg width={width} height={height} viewBox="0 0 360 130" fill="none">
      {/* Main calligraphic ascender + rhythmic cursive loops */}
      <path
        d="M 28 96 C 42 52, 68 18, 92 20 C 106 21, 90 66, 74 96 C 98 64, 128 44, 138 56 C 146 66, 122 92, 136 94 C 154 96, 174 56, 192 54 C 204 53, 196 86, 212 88 C 230 90, 248 56, 270 52 C 284 49, 278 82, 298 76 C 312 72, 324 58, 336 48"
        stroke={color}
        strokeWidth="5.2"
        strokeLinecap="round"
        strokeLinejoin="round"
        strokeDasharray="760"
        strokeDashoffset={dashOffset}
      />
      {/* Decisive pen tail underline stroke */}
      <path
        d="M 46 112 C 132 104, 232 98, 326 92"
        stroke={color}
        strokeWidth="2.8"
        strokeLinecap="round"
        strokeDasharray="340"
        strokeDashoffset={Math.round((1 - Math.max(0, Math.min(1, strokeReveal))) * 340)}
        opacity={0.82}
      />
    </svg>
  );
};
