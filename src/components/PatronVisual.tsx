import React, { useEffect, useState } from 'react';
import type { PatronImageTransform } from '../types';
import { isPrebakedTransparentPatron, resolvePatronImageSrc } from '../data/patronAssets';
import { removeExteriorBackgroundToPng } from '../utils/imageTools';

interface Props {
  src: string;
  alt: string;
  transform?: PatronImageTransform;
  heightClass?: string;
  fallbackColor?: string;
}

const DEFAULT_TRANSFORM: PatronImageTransform = {
  scale: 1,
  offsetX: 0,
  offsetY: 0,
  dropShadow: true,
  removeWhiteBg: true,
};

/**
 * Displays full-height patron cutout artwork with zero box/frame around it,
 * resolving bundled patron assets safely across root domains and GitHub Pages subpaths,
 * automatically converting pure-white studio JPGs into clean transparent PNG cutouts
 * via cached Canvas border flood-fill, or showing a clean Coptic cross emblem if no patron image is set.
 */
export const PatronVisual: React.FC<Props> = ({
  src,
  alt,
  transform = DEFAULT_TRANSFORM,
  heightClass = 'h-32',
  fallbackColor = '#92400E',
}) => {
  const resolvedSrc = resolvePatronImageSrc(src);
  const [processedSrc, setProcessedSrc] = useState<string>('');
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let active = true;
    setFailed(false);

    if (!resolvedSrc) {
      setProcessedSrc('');
      return;
    }

    if (
      !transform.removeWhiteBg ||
      resolvedSrc.startsWith('data:image/png') ||
      isPrebakedTransparentPatron(src, resolvedSrc)
    ) {
      setProcessedSrc(resolvedSrc);
      return;
    }

    removeExteriorBackgroundToPng(resolvedSrc, { tolerance: 28, maxHeight: 520 })
      .then((cutout) => {
        if (active) setProcessedSrc(cutout);
      })
      .catch(() => {
        if (active) setProcessedSrc(resolvedSrc);
      });

    return () => {
      active = false;
    };
  }, [src, resolvedSrc, transform.removeWhiteBg]);

  if (!resolvedSrc || failed) {
    return (
      <div
        className={`${heightClass} aspect-[3/4] flex items-center justify-center select-none pointer-events-none`}
        aria-hidden="true"
      >
        <svg viewBox="0 0 80 100" className="h-[72%] w-auto opacity-80 drop-shadow-sm">
          {/* Traditional Coptic Cross Emblem */}
          <g fill="none" stroke={fallbackColor} strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
            <path d="M40 14 V86 M18 44 H62" strokeWidth="4" />
            <circle cx="40" cy="44" r="10" fill="#FDFBF7" strokeWidth="2.5" />
            <circle cx="40" cy="14" r="3.5" fill={fallbackColor} />
            <circle cx="40" cy="86" r="3.5" fill={fallbackColor} />
            <circle cx="18" cy="44" r="3.5" fill={fallbackColor} />
            <circle cx="62" cy="44" r="3.5" fill={fallbackColor} />
            <path d="M31 35 L25 29 M49 35 L55 29 M31 53 L25 59 M49 53 L55 59" strokeWidth="2" />
          </g>
        </svg>
      </div>
    );
  }

  const displaySrc = processedSrc || resolvedSrc;

  return (
    <div
      className={`${heightClass} flex items-end justify-center shrink-0 overflow-visible select-none pointer-events-none`}
    >
      <img
        src={displaySrc}
        alt={alt}
        referrerPolicy="no-referrer"
        onError={() => setFailed(true)}
        style={{
          transform: `translate(${transform.offsetX}px, ${transform.offsetY}px) scale(${transform.scale})`,
          transformOrigin: 'center bottom',
          filter: transform.dropShadow ? 'drop-shadow(0 6px 10px rgba(24, 20, 14, 0.24))' : undefined,
        }}
        className="h-full w-auto max-w-full object-contain object-bottom transition-transform duration-150"
      />
    </div>
  );
};
