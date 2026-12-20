import React, { useEffect, useRef } from 'react';
import { DEFAULT_INSTRUMENTS } from '../data/instruments';
import { DEFAULT_VENUES, FIELD_THEMES } from '../data/themes';
import {
  drawArenaBackdrop,
  drawPerformerSprite,
  drawProjectedVenue,
  type ViewportTransform,
} from '../utils/stadiumRenderer';
import type { FieldThemeId, Performer, UniformColors } from '../types/band';

interface Props {
  uniformColors: UniformColors;
  fieldTheme: FieldThemeId;
}

/**
 * Live 2.5D Uniform & Flag Color Preview showing a Trumpet player, Snare Drummer,
 * and Color Guard flag performer standing on your chosen field surface!
 */
export const MiniUniformPreview: React.FC<Props> = ({ uniformColors, fieldTheme }) => {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const wrapRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    const wrap = wrapRef.current;
    if (!canvas || !wrap) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const width = Math.max(260, wrap.clientWidth || 400);
    const height = 112;
    const dpr = window.devicePixelRatio || 1;
    canvas.width = Math.floor(width * dpr);
    canvas.height = Math.floor(height * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    const demoVenue = {
      ...DEFAULT_VENUES.football,
      markers: {
        ...DEFAULT_VENUES.football.markers,
        showNumbers: false,
        showMidMarkers: false,
        showSideMarkers: false,
      },
    };
    const vp: ViewportTransform = {
      width,
      height,
      zoom: 2.35,
      panX: 0,
      panY: -12,
      viewMode: 'stadium-25d',
      cameraAngle: 'front-press',
      venue: demoVenue,
    };

    const theme = FIELD_THEMES[fieldTheme] ?? FIELD_THEMES['turf-green'];
    drawArenaBackdrop(ctx, width, height, theme.outsideBg);
    drawProjectedVenue(ctx, vp, theme);

    const instMap = new Map(DEFAULT_INSTRUMENTS.map((i) => [i.id, i]));
    const demoPerformers: Performer[] = [
      {
        id: 'demo_tp',
        code: 'BRASS',
        name: 'Trumpet',
        instrumentId: 'trumpet',
        x: 52,
        y: 34,
        facingAngle: Math.PI / 2,
        elevation: 0,
      },
      {
        id: 'demo_sn',
        code: 'DRUMLINE',
        name: 'Snare',
        instrumentId: 'snare',
        x: 60,
        y: 34,
        facingAngle: Math.PI / 2,
        elevation: 0,
      },
      {
        id: 'demo_fg',
        code: 'GUARD',
        name: 'Color Guard',
        instrumentId: 'cg_flag',
        x: 68,
        y: 34,
        facingAngle: Math.PI / 2,
        elevation: 0,
      },
    ];

    for (const p of demoPerformers) {
      drawPerformerSprite(
        ctx,
        p,
        instMap.get(p.instrumentId),
        vp,
        false,
        'code',
        false,
        undefined,
        24,
        uniformColors,
        0.4
      );
    }
  }, [uniformColors, fieldTheme]);

  return (
    <div
      ref={wrapRef}
      className="relative w-full h-[112px] rounded-2xl overflow-hidden border-2 select-none"
      style={{ borderColor: 'var(--border-strong)' }}
    >
      <canvas ref={canvasRef} className="w-full h-full block" />
      <div className="absolute top-2 left-2.5 px-2 py-0.5 rounded-full bg-black/65 text-white font-mono-meta text-[9px] font-bold tracking-wider uppercase">
        LIVE UNIFORM &amp; FLAG PREVIEW
      </div>
    </div>
  );
};
