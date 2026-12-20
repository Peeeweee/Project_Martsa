import type { InstrumentDefinition, Performer, UniformColors, VenueConfig } from '../types/band';

interface Cam3D {
  x: number;
  y: number;
  eyeH: number; // height in yards (~1.85 yds = 5.5 ft)
  yaw: number;  // radians in field space
  fov: number;
  w: number;
  h: number;
  horizonY: number;
}

interface Proj3D {
  sx: number;
  sy: number;
  depth: number;
  scale: number;
}

function project3D(wx: number, wy: number, wz: number, cam: Cam3D): Proj3D | null {
  const dx = wx - cam.x;
  const dy = wy - cam.y;
  const cos = Math.cos(cam.yaw);
  const sin = Math.sin(cam.yaw);

  // Camera forward = (cos, sin), camera right = (-sin, cos)
  const depth = dx * cos + dy * sin;
  if (depth < 0.45) return null; // behind or too close to eye
  const right = -dx * sin + dy * cos;

  const focal = (cam.w * 0.52) / Math.tan(cam.fov / 2);
  const sx = cam.w / 2 + (right / depth) * focal;
  const sy = cam.horizonY - ((wz - cam.eyeH) / depth) * focal;
  const scale = focal / depth;
  return { sx, sy, depth, scale };
}

/**
 * Renders a true First-Person 3D Eye-Level POV standing literally inside the selected
 * performer's shoes looking across the stadium — showing yard lines, stadium bleachers,
 * glowing emerald target beacon for the Next Set, and depth-sorted 3D bandmates!
 */
export function drawFirstPerson3DPOV(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  me: Performer,
  allPerformers: Performer[],
  instMap: Map<string, InstrumentDefinition>,
  neighborIds: Set<string>,
  nextSpot: { x: number; y: number } | null,
  venue: VenueConfig,
  uniformColors: UniformColors,
  lookYawOffsetDeg: number,
  elapsedSec: number
) {
  const horizonY = height * 0.42;
  const cam: Cam3D = {
    x: me.x,
    y: me.y,
    eyeH: 1.85,
    yaw: me.facingAngle + (lookYawOffsetDeg * Math.PI) / 180,
    fov: (66 * Math.PI) / 180,
    w: width,
    h: height,
    horizonY,
  };

  // 1. Stadium Sky Gradient
  const skyGrad = ctx.createLinearGradient(0, 0, 0, horizonY);
  skyGrad.addColorStop(0, '#0f172a');
  skyGrad.addColorStop(0.6, '#1e3a5f');
  skyGrad.addColorStop(1, '#38bdf8');
  ctx.fillStyle = skyGrad;
  ctx.fillRect(0, 0, width, horizonY);

  // 2. Distant Stadium Bleachers & Press Box Silhouette along horizon
  ctx.fillStyle = '#0f172a';
  ctx.fillRect(0, horizonY - 26, width, 26);
  // Subtle stadium light towers
  for (let i = 0; i < 4; i++) {
    const lx = ((i + 0.5) / 4) * width;
    ctx.fillStyle = 'rgba(254, 249, 195, 0.85)';
    ctx.beginPath();
    ctx.roundRect(lx - 14, horizonY - 46, 28, 8, 3);
    ctx.fill();
    ctx.strokeStyle = 'rgba(148, 163, 184, 0.35)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(lx, horizonY - 38);
    ctx.lineTo(lx, horizonY - 26);
    ctx.stroke();
  }

  // 3. 3D Turf Ground Plane
  const turfGrad = ctx.createLinearGradient(0, horizonY, 0, height);
  turfGrad.addColorStop(0, '#14532d');
  turfGrad.addColorStop(0.45, '#166534');
  turfGrad.addColorStop(1, '#15803d');
  ctx.fillStyle = turfGrad;
  ctx.fillRect(0, horizonY, width, height - horizonY);

  // 4. 3D Projected Yard Lines (every 5 yds) & Sidelines/Hashes
  const drawGroundSegment = (
    x1: number,
    y1: number,
    x2: number,
    y2: number,
    color: string,
    lineW: number,
    dash?: number[]
  ) => {
    // Subdivide long lines so clipping near camera stays smooth
    const steps = 10;
    ctx.save();
    ctx.strokeStyle = color;
    ctx.lineWidth = lineW;
    if (dash) ctx.setLineDash(dash);
    ctx.beginPath();
    let started = false;
    for (let s = 0; s <= steps; s++) {
      const f = s / steps;
      const p = project3D(x1 + (x2 - x1) * f, y1 + (y2 - y1) * f, 0, cam);
      if (!p) {
        started = false;
        continue;
      }
      if (!started) {
        ctx.moveTo(p.sx, p.sy);
        started = true;
      } else {
        ctx.lineTo(p.sx, p.sy);
      }
    }
    ctx.stroke();
    ctx.restore();
  };

  for (let gx = 0; gx <= venue.width; gx += 5) {
    const isMajor = gx % 10 === 0;
    drawGroundSegment(
      gx,
      0,
      gx,
      venue.height,
      isMajor ? 'rgba(255,255,255,0.52)' : 'rgba(250,204,21,0.38)',
      isMajor ? 1.8 : 1.1,
      isMajor ? undefined : [6, 6]
    );
  }
  // Front & Back Sidelines + Hashes
  drawGroundSegment(0, venue.height, venue.width, venue.height, 'rgba(255,255,255,0.8)', 2.4);
  drawGroundSegment(0, 0, venue.width, 0, 'rgba(255,255,255,0.7)', 2.0);
  drawGroundSegment(0, venue.height * 0.65, venue.width, venue.height * 0.65, 'rgba(255,255,255,0.4)', 1.3, [8, 8]);
  drawGroundSegment(0, venue.height * 0.35, venue.width, venue.height * 0.35, 'rgba(255,255,255,0.4)', 1.3, [8, 8]);

  // 5. Glowing 3D Emerald Target Beacon & Path Line to Next Set Spot!
  if (nextSpot && Math.hypot(nextSpot.x - me.x, nextSpot.y - me.y) > 0.4) {
    drawGroundSegment(me.x, me.y, nextSpot.x, nextSpot.y, '#10b981', 4, [10, 6]);
    const base = project3D(nextSpot.x, nextSpot.y, 0, cam);
    const top = project3D(nextSpot.x, nextSpot.y, 2.4, cam);
    if (base && top) {
      const pulse = 0.7 + 0.3 * Math.sin(elapsedSec * 5);
      // Glowing vertical beacon beam
      const grad = ctx.createLinearGradient(0, top.sy, 0, base.sy);
      grad.addColorStop(0, 'rgba(16, 185, 129, 0)');
      grad.addColorStop(1, `rgba(16, 185, 129, ${(0.55 * pulse).toFixed(2)})`);
      ctx.fillStyle = grad;
      const beamW = Math.max(8, Math.min(44, base.scale * 0.8));
      ctx.fillRect(base.sx - beamW / 2, top.sy, beamW, Math.max(10, base.sy - top.sy));

      // Ground target ring
      ctx.strokeStyle = '#34d399';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.ellipse(base.sx, base.sy, beamW * 0.85, beamW * 0.25, 0, 0, Math.PI * 2);
      ctx.stroke();

      // Floating "NEXT SPOT" label
      ctx.font = '800 10px ui-monospace, SFMono-Regular, monospace';
      ctx.fillStyle = '#10b981';
      ctx.textAlign = 'center';
      ctx.fillText('NEXT SPOT', base.sx, top.sy - 6);
    }
  }

  // 6. Depth-Sorted 3D Bandmates Standing Around You!
  const visible: Array<{ p: Performer; foot: Proj3D; head: Proj3D }> = [];
  for (const other of allPerformers) {
    if (other.id === me.id) continue;
    const foot = project3D(other.x, other.y, 0, cam);
    const head = project3D(other.x, other.y, 1.9, cam);
    if (!foot || !head) continue;
    if (foot.sx < -80 || foot.sx > width + 80) continue;
    visible.push({ p: other, foot, head });
  }
  visible.sort((a, b) => b.foot.depth - a.foot.depth);

  for (const { p, foot, head } of visible) {
    const hPx = Math.max(8, foot.sy - head.sy);
    const wPx = hPx * 0.34;
    const isNeighbor = neighborIds.has(p.id);
    const inst = instMap.get(p.instrumentId);
    const secColor = inst?.defaultColor ?? '#f59e0b';

    // Blue neighbor ring on turf!
    if (isNeighbor) {
      ctx.strokeStyle = '#38bdf8';
      ctx.fillStyle = 'rgba(56, 189, 248, 0.28)';
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.ellipse(foot.sx, foot.sy, wPx * 1.15, wPx * 0.35, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }

    // Ground shadow
    ctx.fillStyle = 'rgba(0,0,0,0.32)';
    ctx.beginPath();
    ctx.ellipse(foot.sx, foot.sy, wPx * 0.6, wPx * 0.18, 0, 0, Math.PI * 2);
    ctx.fill();

    // Trousers
    ctx.fillStyle = uniformColors.trousers;
    ctx.fillRect(foot.sx - wPx * 0.32, foot.sy - hPx * 0.46, wPx * 0.26, hPx * 0.46);
    ctx.fillRect(foot.sx + wPx * 0.06, foot.sy - hPx * 0.46, wPx * 0.26, hPx * 0.46);

    // Uniform jacket + section sash
    ctx.fillStyle = inst?.category === 'colorguard' ? '#f8fafc' : uniformColors.jacket;
    ctx.beginPath();
    ctx.roundRect(foot.sx - wPx * 0.48, foot.sy - hPx * 0.82, wPx * 0.96, hPx * 0.38, Math.max(2, wPx * 0.15));
    ctx.fill();

    ctx.fillStyle = secColor;
    ctx.fillRect(foot.sx - wPx * 0.36, foot.sy - hPx * 0.76, wPx * 0.72, hPx * 0.1);

    // Head + Shako plume
    const headR = Math.max(2.5, wPx * 0.32);
    ctx.fillStyle = '#e5c1a1';
    ctx.beginPath();
    ctx.arc(foot.sx, head.sy + headR, headR, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = uniformColors.plume;
    ctx.beginPath();
    ctx.ellipse(foot.sx, head.sy - headR * 0.65, headR * 0.45, headR * 1.05, 0, 0, Math.PI * 2);
    ctx.fill();

    // Floating Code Tag for nearby / neighbor bandmates
    if (isNeighbor || foot.depth < 24) {
      const label = p.code;
      ctx.font = `800 ${Math.max(9, Math.min(12, Math.round(hPx * 0.16)))}px ui-monospace, SFMono-Regular, monospace`;
      const tw = ctx.measureText(label).width + 10;
      ctx.fillStyle = isNeighbor ? '#0284c7' : 'rgba(9, 9, 11, 0.76)';
      ctx.beginPath();
      ctx.roundRect(foot.sx - tw / 2, head.sy - headR * 2.3 - 12, tw, 15, 6);
      ctx.fill();
      ctx.fillStyle = '#ffffff';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(label, foot.sx, head.sy - headR * 2.3 - 4.5);
    }
  }

  // 7. First-Person Compass HUD Banner at Top Center
  const normDeg = ((((cam.yaw * 180) / Math.PI) % 360) + 360) % 360;
  const dirText =
    normDeg >= 45 && normDeg < 135
      ? 'LOOKING FRONT · PRESS BOX'
      : normDeg >= 135 && normDeg < 225
      ? 'LOOKING SIDE 1 (LEFT)'
      : normDeg >= 225 && normDeg < 315
      ? 'LOOKING BACK SIDELINE'
      : 'LOOKING SIDE 2 (RIGHT)';

  ctx.font = '800 11px ui-monospace, SFMono-Regular, monospace';
  const hud = `3D EYE-LEVEL POV · ${me.code} · ${dirText}`;
  const hw = ctx.measureText(hud).width + 24;
  ctx.fillStyle = 'rgba(9, 9, 11, 0.78)';
  ctx.beginPath();
  ctx.roundRect(width / 2 - hw / 2, 14, hw, 26, 999);
  ctx.fill();
  ctx.fillStyle = '#38bdf8';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(hud, width / 2, 27);
}
