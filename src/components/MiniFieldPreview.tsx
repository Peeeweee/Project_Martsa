import React, { useEffect, useRef } from 'react';
import { DEFAULT_VENUES, FIELD_THEMES } from '../data/themes';
import {
  drawArenaBackdrop,
  drawProjectedVenue,
  type ViewportTransform,
} from '../utils/stadiumRenderer';
import type { FieldThemeId, VenueConfig, VenueMarkersConfig } from '../types/band';

interface Props {
  venue: VenueConfig;
  fieldTheme: FieldThemeId;
  markersOverride?: Partial<VenueMarkersConfig>;
  height?: number;
  label?: string;
}

/**
 * Live 2.5D Mini Field & Markers Preview powered by the exact same
 * `drawProjectedVenue` renderer used on 02 Stage — updates instantaneously
 * as you switch presets, marker toggles, mid-marker color, side range, or themes!
 */
export const MiniFieldPreview: React.FC<Props> = ({
  venue,
  fieldTheme,
  markersOverride,
  height = 135,
  label = 'LIVE FIELD & MARKERS PREVIEW',
}) => {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const wrapRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    const wrap = wrapRef.current;
    if (!canvas || !wrap) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const width = Math.max(260, wrap.clientWidth || 400);
    const dpr = window.devicePixelRatio || 1;
    canvas.width = Math.floor(width * dpr);
    canvas.height = Math.floor(height * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    const baseMarkers = venue.markers ?? DEFAULT_VENUES[venue.type].markers;
    const mergedVenue: VenueConfig = {
      ...venue,
      markers: { ...baseMarkers, ...(markersOverride ?? {}) },
    };

    const posMode = mergedVenue.markers?.frontMarkerPosition ?? 'inside';
    const vp: ViewportTransform = {
      width,
      height,
      zoom: posMode === 'outside' ? 0.88 : posMode === 'on-zero' ? 0.95 : 1.04,
      panX: 0,
      panY: 2,
      viewMode: 'stadium-25d',
      cameraAngle: 'front-press',
      venue: mergedVenue,
    };

    const theme = FIELD_THEMES[fieldTheme] ?? FIELD_THEMES['turf-green'];
    drawArenaBackdrop(ctx, width, height, theme.outsideBg);
    drawProjectedVenue(ctx, vp, theme);
  }, [venue, fieldTheme, markersOverride, height]);

  return (
    <div
      ref={wrapRef}
      className="relative w-full rounded-2xl overflow-hidden border-2 select-none"
      style={{ borderColor: 'var(--border-strong)', height }}
    >
      <canvas ref={canvasRef} className="w-full h-full block" />
      <div className="absolute top-2 left-2.5 px-2 py-0.5 rounded-full bg-black/65 text-white font-mono-meta text-[9px] font-bold tracking-wider uppercase">
        {label}
      </div>
    </div>
  );
};
