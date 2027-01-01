import React, { useEffect, useMemo, useRef } from 'react';
import { useBandStore } from '../store/useBandStore';
import { FIELD_THEMES } from '../data/themes';
import { drawPerformerSprite, type ViewportTransform } from '../utils/stadiumRenderer';

/**
 * Live 60 FPS animated mini-parade showcase inside the 01 Roster hero card!
 * As you add/remove instruments below, your uniformed marchers, flags, and drums
 * immediately march in rhythm across the live editorial stadium strip.
 */
export const MiniParadePreview: React.FC = () => {
  const { performers, instruments, fieldTheme, venue, uniformColors, drillMode, paradeConfig, sets } = useBandStore();
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const liveBpm = drillMode === 'parade'
    ? (paradeConfig.cadenceBpm || sets[0]?.bpm || 120)
    : (sets[0]?.bpm || 120);

  const instMap = useMemo(
    () => new Map(instruments.map((i) => [i.id, i])),
    [instruments]
  );

  // Sample up to 48 performers cleanly across all sections so 36–48 player corps see 100% of their band live!
  const showcasePerformers = useMemo(() => {
    if (performers.length <= 48) return performers;
    const step = performers.length / 48;
    const picked = [];
    for (let i = 0; i < 48; i++) {
      picked.push(performers[Math.floor(i * step)]);
    }
    return picked;
  }, [performers]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let animId = 0;
    const startTime = performance.now();

    const render = (now: number) => {
      const elapsed = (now - startTime) / 1000;
      const rect = canvas.getBoundingClientRect();
      const w = Math.max(300, rect.width);
      const h = Math.max(150, rect.height);
      const dpr = window.devicePixelRatio || 1;

      if (canvas.width !== Math.floor(w * dpr) || canvas.height !== Math.floor(h * dpr)) {
        canvas.width = Math.floor(w * dpr);
        canvas.height = Math.floor(h * dpr);
      }
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

      const theme = FIELD_THEMES[fieldTheme];

      if (drillMode === 'parade') {
        // Dark asphalt city street with sidewalk curbs & animated scrolling yellow dashed center divider
        ctx.fillStyle = '#181b22';
        ctx.fillRect(0, 0, w, h);

        // Top & bottom concrete sidewalk curbs
        const curbH = Math.max(12, h * 0.11);
        ctx.fillStyle = '#334155';
        ctx.fillRect(0, 0, w, curbH);
        ctx.fillRect(0, h - curbH, w, curbH);

        // Crisp white road edge lines
        ctx.strokeStyle = 'rgba(248, 250, 252, 0.72)';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(0, curbH + 2);
        ctx.lineTo(w, curbH + 2);
        ctx.moveTo(0, h - curbH - 2);
        ctx.lineTo(w, h - curbH - 2);
        ctx.stroke();

        // Animated scrolling yellow dashed street divider (locked to live BPM!)
        const dashPeriod = 54;
        const speedPx = (liveBpm / 120) * 38;
        const dashScroll = (elapsed * speedPx) % dashPeriod;
        ctx.strokeStyle = '#facc15';
        ctx.lineWidth = 3;
        ctx.beginPath();
        for (let x = -dashPeriod - dashScroll; x < w + dashPeriod; x += dashPeriod) {
          ctx.moveTo(x, h / 2);
          ctx.lineTo(x + 26, h / 2);
        }
        ctx.stroke();
      } else {
        // Turf strip background (Showdown Field mode)
        ctx.fillStyle = theme.surface;
        ctx.fillRect(0, 0, w, h);

        // Animated scrolling yard stripes (gives living parade motion!)
        const stripeW = 48;
        const scrollOffset = (elapsed * 22) % (stripeW * 2);
        ctx.fillStyle = theme.surfaceAlt;
        for (let x = -stripeW * 2 + scrollOffset; x < w + stripeW; x += stripeW * 2) {
          ctx.fillRect(x, 0, stripeW, h);
        }

        // Angled yard lines
        ctx.strokeStyle = theme.lineMajor;
        ctx.lineWidth = 1.4;
        ctx.beginPath();
        for (let x = -stripeW * 2 + scrollOffset; x < w + stripeW * 2; x += stripeW) {
          ctx.moveTo(x + 16, 0);
          ctx.lineTo(x - 16, h);
        }
        ctx.stroke();

        // Hash marks
        ctx.strokeStyle = theme.hashMark;
        ctx.lineWidth = 1.2;
        ctx.beginPath();
        for (let x = 10; x < w; x += 24) {
          ctx.moveTo(x, h * 0.28);
          ctx.lineTo(x, h * 0.32);
          ctx.moveTo(x, h * 0.72);
          ctx.lineTo(x, h * 0.76);
        }
        ctx.stroke();
      }

      // Empty state message
      if (showcasePerformers.length === 0) {
        ctx.fillStyle = theme.labelText;
        ctx.font = '600 12px ui-monospace, SFMono-Regular, monospace';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText('ADD INSTRUMENTS BELOW TO WATCH YOUR BAND MARCH LIVE', w / 2, h / 2);
      } else {
        // Arrange showcase performers in 2 or 3 crisp marching ranks
        const rows = showcasePerformers.length > 14 ? 3 : showcasePerformers.length > 6 ? 2 : 1;
        const cols = Math.ceil(showcasePerformers.length / rows);

        const miniVp: ViewportTransform = {
          width: w,
          height: h,
          zoom: 1,
          panX: 0,
          panY: 0,
          viewMode: 'top-down',
          venue: { ...venue, width: 100, height: 34 },
        };

        // Draw back-to-front with subtle rhythmic march bobbing!
        showcasePerformers.forEach((p, idx) => {
          const row = Math.floor(idx / cols);
          const col = idx % cols;
          const itemsInRow = row === rows - 1 ? showcasePerformers.length - row * cols : cols;

          const normX = itemsInRow <= 1 ? 50 : 12 + (col / (itemsInRow - 1)) * 76;
          const normY = rows === 1 ? 22 : 11 + (row / (rows - 1)) * 16;

          // Rhythmic march bob locked to live BPM
          const bob = Math.abs(Math.sin(elapsed * Math.PI * (liveBpm / 60) + col * 0.35)) * 1.1;

          drawPerformerSprite(
            ctx,
            {
              ...p,
              x: normX,
              y: normY - bob,
              facingAngle: 0, // marching right!
            },
            instMap.get(p.instrumentId),
            miniVp,
            false,
            'uniform',
            false,
            undefined,
            24,
            uniformColors
          );
        });
      }

      animId = requestAnimationFrame(render);
    };

    animId = requestAnimationFrame(render);
    return () => cancelAnimationFrame(animId);
  }, [showcasePerformers, instMap, fieldTheme, venue, uniformColors, drillMode, liveBpm]);

  return (
    <div className="relative w-full h-44 sm:h-48 rounded-2xl overflow-hidden border-2" style={{ borderColor: 'var(--border-strong)' }}>
      <canvas ref={canvasRef} className="w-full h-full block" />
      <div
        className="absolute top-2.5 left-3 px-2.5 py-1 rounded-full font-mono-meta text-[10px] font-bold tracking-wider uppercase backdrop-blur-md"
        style={{ backgroundColor: 'rgba(9,9,11,0.72)', color: '#ffffff' }}
      >
        {drillMode === 'parade'
          ? `LIVE STREET PARADE PREVIEW · ${liveBpm} BPM`
          : `LIVE FORMATION PREVIEW · ${liveBpm} BPM`}
      </div>
      {performers.length > 48 && (
        <div
          className="absolute bottom-2.5 right-3 px-2.5 py-0.5 rounded-full font-mono-meta text-[10px] backdrop-blur-md"
          style={{ backgroundColor: 'rgba(9,9,11,0.68)', color: '#ffffff' }}
        >
          Showing 48 of {performers.length} marchers
        </div>
      )}
    </div>
  );
};
