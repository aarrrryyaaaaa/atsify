import { useEffect, useState } from 'react';
import { interpolate } from 'flubber';

interface AtsifySplashLoaderProps {
  engineReady: boolean;
  onDone: () => void;
}

// Single outer contour paths on a 256x256 viewBox for crisp SVG path morphing.
const PATH_NIB =
  'M 128 22 L 35 110 L 59 152 L 37 234 L 84.7 234 L 96 192 L 160 192 L 171.3 234 L 219 234 L 197 152 L 221 110 Z';
const PATH_DOC = 'M 54 24 L 166 24 L 204 62 L 204 232 L 54 232 Z';
const PATH_BLADE = 'M 86 48 L 226 48 L 170 208 L 30 208 Z';

const morphNibToDoc = interpolate(PATH_NIB, PATH_DOC, { maxSegmentLength: 3 });
const morphDocToBlade = interpolate(PATH_DOC, PATH_BLADE, { maxSegmentLength: 3 });
const morphBladeToNib = interpolate(PATH_BLADE, PATH_NIB, { maxSegmentLength: 3 });

function easeInOutCubic(t: number): number {
  return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
}

function sampleMorphSequence(elapsedMs: number): {
  outerPath: string;
  innerDetailOpacity: number;
  scale: number;
} {
  // Timeline (ms):
  // 0..220    : Hold canonical Nib
  // 220..700  : Morph Nib -> Document sheet
  // 700..820  : Hold Document sheet
  // 820..1260 : Morph Document -> Parallelogram blade
  // 1260..1360: Hold Blade
  // 1360..1820: Morph Blade -> Canonical Nib
  // 1820..2020: Rest at Canonical Nib before revealing app
  if (elapsedMs < 220) {
    return { outerPath: PATH_NIB, innerDetailOpacity: 1, scale: 1 };
  }
  if (elapsedMs < 700) {
    const p = easeInOutCubic((elapsedMs - 220) / 480);
    return {
      outerPath: morphNibToDoc(p),
      innerDetailOpacity: Math.max(0, 1 - p * 2.4),
      scale: 1 - Math.sin(p * Math.PI) * 0.04,
    };
  }
  if (elapsedMs < 820) {
    return { outerPath: PATH_DOC, innerDetailOpacity: 0, scale: 1 };
  }
  if (elapsedMs < 1260) {
    const p = easeInOutCubic((elapsedMs - 820) / 440);
    return {
      outerPath: morphDocToBlade(p),
      innerDetailOpacity: 0,
      scale: 1 + Math.sin(p * Math.PI) * 0.03,
    };
  }
  if (elapsedMs < 1360) {
    return { outerPath: PATH_BLADE, innerDetailOpacity: 0, scale: 1 };
  }
  if (elapsedMs < 1820) {
    const p = easeInOutCubic((elapsedMs - 1360) / 460);
    return {
      outerPath: morphBladeToNib(p),
      innerDetailOpacity: Math.max(0, (p - 0.55) / 0.45),
      scale: 1,
    };
  }
  return { outerPath: PATH_NIB, innerDetailOpacity: 1, scale: 1 };
}

export function AtsifySplashLoader({ engineReady, onDone }: AtsifySplashLoaderProps) {
  const [outerPath, setOuterPath] = useState(PATH_NIB);
  const [innerOpacity, setInnerOpacity] = useState(1);
  const [morphScale, setMorphScale] = useState(1);
  const [cycleDone, setCycleDone] = useState(false);
  const [exiting, setExiting] = useState(false);

  useEffect(() => {
    const reduced = window.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches;
    if (reduced) {
      const t = window.setTimeout(() => setCycleDone(true), 420);
      return () => window.clearTimeout(t);
    }

    let rafId = 0;
    const start = performance.now();
    const TOTAL_MS = 2020;

    const tick = (now: number) => {
      const elapsed = now - start;
      const sample = sampleMorphSequence(elapsed);
      setOuterPath(sample.outerPath);
      setInnerOpacity(sample.innerDetailOpacity);
      setMorphScale(sample.scale);

      if (elapsed >= TOTAL_MS) {
        setCycleDone(true);
        return;
      }
      rafId = window.requestAnimationFrame(tick);
    };

    rafId = window.requestAnimationFrame(tick);
    return () => window.cancelAnimationFrame(rafId);
  }, []);

  useEffect(() => {
    if (!cycleDone || !engineReady) return;
    setExiting(true);
    const tDone = window.setTimeout(() => onDone(), 340);
    return () => window.clearTimeout(tDone);
  }, [cycleDone, engineReady, onDone]);

  return (
    <div
      className={`ats-splash ${exiting ? 'ats-splash--exit' : ''}`}
      role="status"
      aria-live="polite"
      aria-label="Memuat Atsify"
    >
      <svg
        className="ats-splash__morph"
        viewBox="0 0 256 256"
        fill="none"
        aria-hidden="true"
        style={{ transform: `scale(${morphScale})` }}
      >
        <path d={outerPath} fill="#D94F2A" />
        <g style={{ opacity: innerOpacity }}>
          <path
            d="M 123 20 L 123 81 A 16 16 0 1 0 133 81 L 133 20 Z"
            fill="#FBF7F0"
          />
          <path d="M 128 134 L 104 176 L 152 176 Z" fill="#FBF7F0" />
        </g>
      </svg>
    </div>
  );
}
