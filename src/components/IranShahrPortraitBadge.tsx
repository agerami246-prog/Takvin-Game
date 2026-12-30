/**
 * @file IranShahrPortraitBadge.tsx
 * @description Lightweight reusable 2D portrait slot for Iran-Shahr literary/historical characters.
 * Loads `/assets/iran_shahr/portraits/{portraitId}.png` and falls back cleanly to a Persian
 * turquoise-gold emblem without showing broken image icons until designer PNG assets are uploaded.
 */

import React, { useEffect, useState } from 'react';
import {
  getIranShahrPortraitMeta,
  isIranShahrPortraitPathAvailable,
  type IranShahrExtendedPortraitId,
} from '../utils/iranShahrAssetLoaderEngine';

export interface IranShahrPortraitBadgeProps {
  readonly portraitId: IranShahrExtendedPortraitId;
  readonly assetPathOverride?: string;
  readonly altFa?: string;
  readonly size?: 'sm' | 'md' | 'lg' | 'card';
  readonly shape?: 'circle' | 'octagon' | 'arch';
  readonly className?: string;
  readonly frameClassName?: string;
  readonly fallbackEmblem?: React.ReactNode;
  readonly showCaption?: boolean;
}

const SIZE_CLASSES: Readonly<
  Record<'sm' | 'md' | 'lg' | 'card', { readonly frame: string; readonly glyph: string }>
> = {
  sm: { frame: 'w-11 h-11', glyph: 'text-base' },
  md: { frame: 'w-14 h-14 sm:w-16 sm:h-16', glyph: 'text-xl sm:text-2xl' },
  lg: { frame: 'w-20 h-20 sm:w-24 sm:h-24', glyph: 'text-3xl sm:text-4xl' },
  card: { frame: 'w-full aspect-[4/3]', glyph: 'text-4xl' },
};

const OCTAGON_CLIP_STYLE: React.CSSProperties = {
  clipPath: 'polygon(30% 0%, 70% 0%, 100% 30%, 100% 70%, 70% 100%, 30% 100%, 0% 70%, 0% 30%)',
};

export const IranShahrPortraitBadge: React.FC<IranShahrPortraitBadgeProps> = ({
  portraitId,
  assetPathOverride,
  altFa,
  size = 'md',
  shape = 'octagon',
  className = '',
  frameClassName,
  fallbackEmblem,
  showCaption = false,
}) => {
  const [imgFailed, setImgFailed] = useState(false);

  const meta = getIranShahrPortraitMeta(portraitId);
  const src = assetPathOverride ?? meta.assetPath;
  const isAssetAvailable = assetPathOverride
    ? isIranShahrPortraitPathAvailable(assetPathOverride)
    : meta.isAvailable;

  useEffect(() => {
    setImgFailed(false);
  }, [portraitId, src]);

  const dims = SIZE_CLASSES[size];
  const isOctagon = shape === 'octagon';
  const isArch = shape === 'arch';
  const shapeRadiusClass = isOctagon
    ? ''
    : isArch
      ? 'rounded-t-[40%] rounded-b-xl'
      : 'rounded-full';

  return (
    <figure className={`inline-flex flex-col items-center gap-1 shrink-0 ${className}`}>
      <div
        style={isOctagon ? OCTAGON_CLIP_STYLE : undefined}
        className={`relative ${dims.frame} ${shapeRadiusClass} ${
          frameClassName ??
          'bg-gradient-to-br from-amber-300 via-teal-400 to-amber-500 p-[2px] shadow-[0_6px_18px_rgba(13,148,136,0.28)]'
        }`}
      >
        <div
          style={isOctagon ? OCTAGON_CLIP_STYLE : undefined}
          className={`relative h-full w-full ${shapeRadiusClass} overflow-hidden bg-gradient-to-b ${meta.gradientClass} flex items-center justify-center`}
        >
          {isAssetAvailable && !imgFailed ? (
            <img
              src={src}
              alt={altFa ?? meta.nameFa}
              loading="lazy"
              decoding="async"
              referrerPolicy="no-referrer"
              onError={() => setImgFailed(true)}
              className="h-full w-full object-cover object-top"
            />
          ) : fallbackEmblem ? (
            <div
              aria-hidden="true"
              className="flex h-full w-full items-center justify-center select-none"
            >
              {fallbackEmblem}
            </div>
          ) : (
            <div
              aria-hidden="true"
              className="flex h-full w-full flex-col items-center justify-center select-none"
            >
              <span className={`${dims.glyph} font-black leading-none ${meta.accentClass} drop-shadow`}>
                {meta.glyph}
              </span>
            </div>
          )}
        </div>
      </div>
      {showCaption && (
        <figcaption className="text-[11px] font-medium text-amber-200/90 leading-tight text-center whitespace-nowrap">
          {altFa ?? meta.nameFa}
        </figcaption>
      )}
    </figure>
  );
};

export default IranShahrPortraitBadge;
