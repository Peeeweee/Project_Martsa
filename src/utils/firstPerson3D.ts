import type {
  CameraAngleId,
  FieldThemeId,
  InstrumentDefinition,
  Performer,
  PropObject,
  SectionCategory,
  UniformColors,
  VenueConfig,
} from '../types/band';
import { BandScene3D, type LightingMood, type Stage3DProjector } from '../three/BandScene3D';

let sharedScene3D: BandScene3D | null = null;
let webglFailed = false;

function getSharedBand3D(): BandScene3D | null {
  if (webglFailed) return null;
  if (!sharedScene3D) {
    try {
      sharedScene3D = new BandScene3D(640, 360);
    } catch (err) {
      console.warn('WebGL unavailable, falling back to 2D perspective POV:', err);
      webglFailed = true;
      return null;
    }
  }
  return sharedScene3D;
}

/**
 * Renders the entire marching band in True 3D Real View (Three.js WebGL)
 * onto any 2D canvas context — powering `03 Timeline` 3D Real View & video recording!
 */
export function drawTimeline3DRealView(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  cameraAngle: CameraAngleId,
  performers: Performer[],
  instMap: Map<string, InstrumentDefinition>,
  venue: VenueConfig,
  fieldTheme: FieldThemeId,
  uniformColors: UniformColors,
  elapsedSec: number,
  bpm: number,
  isMoving: boolean,
  lightingMood: LightingMood = 'golden',
  orbitYawDeg = 0,
  orbitTilt = 1,
  zoom = 1,
  props: PropObject[] = [],
  bandLogoUrl?: string,
  flagImageUrl?: string,
  backdropImageUrl?: string,
  paradeLandmarks?: {
    judgesStand?: 'none' | 'right' | 'left';
    showCrosswalk?: boolean;
    showPinchPoint?: boolean;
    leadVehicle?: 'none' | 'banner-jeep' | 'fiesta-float' | 'sound-truck';
    bannerText?: string;
    bannerImageUrl?: string;
    bannerWidthScale?: number;
    bannerHeightScale?: number;
  }
): boolean {
  const engine = getSharedBand3D();
  if (!engine) return false;

  engine.renderStadiumOverview({
    width,
    height,
    cameraAngle,
    performers,
    instMap,
    venue,
    fieldTheme,
    uniformColors,
    elapsedSec,
    bpm,
    isMoving,
    lightingMood,
    orbitYawDeg,
    orbitTilt,
    zoom,
    props,
    bandLogoUrl,
    flagImageUrl,
    backdropImageUrl,
    paradeLandmarks,
  });
  ctx.drawImage(engine.canvas, 0, 0, width, height);
  return true;
}

/**
 * Renders the interactive True 3D Stadium directly onto `02 Stage` (`FieldCanvas`)
 * and returns the exact 3D projection & ground-plane raycast handle!
 */
export function drawStage3DInteractive(
  ctx: CanvasRenderingContext2D,
  opts: {
    width: number;
    height: number;
    cameraAngle: CameraAngleId;
    zoom: number;
    panX: number;
    panY: number;
    orbitYawDeg?: number;
    orbitTilt?: number;
    performers: Performer[];
    props: PropObject[];
    selectedPropId: string | null;
    selectedIds: Set<string>;
    hoveredIds: Set<string>;
    soloCategory: SectionCategory | 'all' | null;
    instMap: Map<string, InstrumentDefinition>;
    venue: VenueConfig;
    fieldTheme: FieldThemeId;
    uniformColors: UniformColors;
    elapsedSec: number;
    isAnimating: boolean;
    lightingMood: LightingMood;
    focusWorldPos?: { x: number; y: number } | null;
    selfId?: string | null;
    bandLogoUrl?: string;
    flagImageUrl?: string;
    backdropImageUrl?: string;
    paradeLandmarks?: {
    judgesStand?: 'none' | 'right' | 'left';
    showCrosswalk?: boolean;
    showPinchPoint?: boolean;
    leadVehicle?: 'none' | 'banner-jeep' | 'fiesta-float' | 'sound-truck';
    bannerText?: string;
    bannerImageUrl?: string;
    bannerWidthScale?: number;
    bannerHeightScale?: number;
  };
  }
): Stage3DProjector | null {
  const engine = getSharedBand3D();
  if (!engine) return null;
  const projector = engine.renderStage3D(opts);
  ctx.drawImage(engine.canvas, 0, 0, opts.width, opts.height);
  return projector;
}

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
  elapsedSec: number,
  sunlightMode = false,
  fieldTheme: FieldThemeId = 'turf-green',
  bpm = 120,
  isMoving = false,
  lightingMood?: LightingMood,
  props?: PropObject[],
  bandLogoUrl?: string,
  flagImageUrl?: string,
  backdropImageUrl?: string
) {
  // === PRIMARY ENGINE: TRUE THREE.JS WEBGL 3D REAL-HUMAN BAND VIEW ===
  const engine = getSharedBand3D();
  if (engine) {
    const labels = engine.renderMarcherPOV({
      width,
      height,
      me,
      allPerformers,
      instMap,
      neighborIds,
      nextSpot,
      venue,
      fieldTheme,
      uniformColors,
      lookYawOffsetDeg,
      elapsedSec,
      bpm,
      isMoving,
      sunlightMode,
      lightingMood,
      props,
      bandLogoUrl,
      flagImageUrl,
      backdropImageUrl,
    });
    ctx.drawImage(engine.canvas, 0, 0, width, height);

    // Draw Zero-Overlap Smart Floating Labels (neighbors, nearby bandmates, NEXT SPOT)
    for (const lbl of labels) {
      ctx.font = '800 10px ui-monospace, SFMono-Regular, monospace';
      const tw = ctx.measureText(lbl.text).width + 12;
      ctx.fillStyle =
        lbl.kind === 'next-spot'
          ? 'rgba(6, 95, 70, 0.92)'
          : lbl.kind === 'neighbor'
          ? 'rgba(2, 132, 199, 0.92)'
          : 'rgba(9, 9, 11, 0.78)';
      ctx.beginPath();
      ctx.roundRect(lbl.sx - tw / 2, lbl.sy - 9, tw, 17, 6);
      ctx.fill();
      ctx.fillStyle = lbl.kind === 'next-spot' ? '#6ee7b7' : '#ffffff';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(lbl.text, lbl.sx, lbl.sy - 0.5);
    }

    // First-Person Compass HUD Banner (Full-screen 3D Eye mode only; Quad mode draws its own unified corner badge with zero overlap!)
    if (width >= 560) {
      const yaw = me.facingAngle + (lookYawOffsetDeg * Math.PI) / 180;
      const normDeg = ((((yaw * 180) / Math.PI) % 360) + 360) % 360;
      const dirText =
        venue.type === 'parade'
          ? normDeg >= 45 && normDeg < 135
            ? 'EYES RIGHT (CURB)'
            : normDeg >= 135 && normDeg < 225
            ? 'FACING REAR (COUNTERMARCH)'
            : normDeg >= 225 && normDeg < 315
            ? 'EYES LEFT (CURB)'
            : 'FACING DOWN AVENUE'
          : normDeg >= 45 && normDeg < 135
          ? 'LOOKING FRONT · PRESS BOX'
          : normDeg >= 135 && normDeg < 225
          ? 'LOOKING SIDE 1 (LEFT)'
          : normDeg >= 225 && normDeg < 315
          ? 'LOOKING BACK SIDELINE'
          : 'LOOKING SIDE 2 (RIGHT)';

      ctx.font = '800 11px ui-monospace, SFMono-Regular, monospace';
      const hud = `3D EYE-LEVEL · ${me.code} · ${dirText}`;
      const hw = ctx.measureText(hud).width + 24;
      ctx.fillStyle = 'rgba(9, 9, 11, 0.78)';
      ctx.beginPath();
      ctx.roundRect(width / 2 - hw / 2, 12, hw, 24, 999);
      ctx.fill();
      ctx.fillStyle = '#38bdf8';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(hud, width / 2, 24);
    }
    return labels;
  }

  // === FALLBACK (Only if WebGL is unavailable on device) ===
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

  // 1. Stadium Sky Gradient (Daytime Sun Mode vs Night Stadium Lights!)
  const skyGrad = ctx.createLinearGradient(0, 0, 0, horizonY);
  if (sunlightMode) {
    skyGrad.addColorStop(0, '#0284c7');
    skyGrad.addColorStop(0.55, '#7dd3fc');
    skyGrad.addColorStop(1, '#e0f2fe');
  } else {
    skyGrad.addColorStop(0, '#0f172a');
    skyGrad.addColorStop(0.6, '#1e3a5f');
    skyGrad.addColorStop(1, '#38bdf8');
  }
  ctx.fillStyle = skyGrad;
  ctx.fillRect(0, 0, width, horizonY);

  // Bright Sun Disc when Sunlight Mode is ON
  if (sunlightMode) {
    ctx.fillStyle = '#fef08a';
    ctx.beginPath();
    ctx.arc(width * 0.84, horizonY * 0.28, 16, 0, Math.PI * 2);
    ctx.fill();
  }

  // 2. Distant Stadium Bleachers & Press Box Silhouette along horizon
  ctx.fillStyle = sunlightMode ? '#64748b' : '#0f172a';
  ctx.fillRect(0, horizonY - 26, width, 26);
  // Subtle stadium light towers
  for (let i = 0; i < 4; i++) {
    const lx = ((i + 0.5) / 4) * width;
    ctx.fillStyle = sunlightMode ? '#f8fafc' : 'rgba(254, 249, 195, 0.85)';
    ctx.beginPath();
    ctx.roundRect(lx - 14, horizonY - 46, 28, 8, 3);
    ctx.fill();
    ctx.strokeStyle = sunlightMode ? 'rgba(71, 85, 105, 0.5)' : 'rgba(148, 163, 184, 0.35)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(lx, horizonY - 38);
    ctx.lineTo(lx, horizonY - 26);
    ctx.stroke();
  }

  // 3. 3D Turf Ground Plane
  const turfGrad = ctx.createLinearGradient(0, horizonY, 0, height);
  if (sunlightMode) {
    turfGrad.addColorStop(0, '#16a34a');
    turfGrad.addColorStop(0.5, '#22c55e');
    turfGrad.addColorStop(1, '#15803d');
  } else {
    turfGrad.addColorStop(0, '#14532d');
    turfGrad.addColorStop(0.45, '#166534');
    turfGrad.addColorStop(1, '#15803d');
  }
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

  // 4b. 3D Standing Sideline Markers (10/20/30/40, Tall Center 50 Cone, 15/25/35/45 Mid-Markers & Side 0..45!)
  const markers = venue.markers;
  if (markers) {
    const W = venue.width;
    const H = venue.height;
    const frontMax = Math.max(20, Math.min(100, markers.frontMarkerMax ?? 50));
    const markerCount = Math.max(1, Math.min(21, Math.round(frontMax / 10) * 2 - 1));
    const startX = venue.type === 'football' ? 10 : 0;
    const endX = venue.type === 'football' ? W - 10 : W;
    const playableW = endX - startX;
    const intervals = markerCount + 1;
    const mStyle = markers.markerStyle ?? 'painted';
    const mColor = markers.markerElementColor || '#111827';
    const cStyle = markers.centerMarkerStyle ?? 'tall-cone';
    const cColor = markers.centerMarkerColor || '#f97316';

    const draw3DMarker = (
      mx: number,
      my: number,
      label: string,
      style: 'painted' | 'tent' | 'cone' | 'tall-cone' | 'pylon',
      color: string,
      isCenter = false
    ) => {
      const base = project3D(mx, my, 0, cam);
      const top = project3D(mx, my, isCenter && style === 'tall-cone' ? 1.15 : 0.72, cam);
      if (!base || !top || base.sx < -40 || base.sx > width + 40) return;
      const h = Math.max(7, Math.min(54, base.sy - top.sy));

      ctx.save();
      if (style === 'tall-cone') {
        const bw = h * 0.65;
        ctx.fillStyle = color;
        ctx.strokeStyle = 'rgba(0,0,0,0.4)';
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.roundRect(base.sx - bw / 2, base.sy - h * 0.14, bw, h * 0.2, 2);
        ctx.fill();
        ctx.beginPath();
        ctx.moveTo(base.sx - bw * 0.36, base.sy - h * 0.08);
        ctx.lineTo(base.sx - bw * 0.1, top.sy);
        ctx.lineTo(base.sx + bw * 0.1, top.sy);
        ctx.lineTo(base.sx + bw * 0.36, base.sy - h * 0.08);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
        // Bold center badge right above the cone
        const fp = Math.max(9, Math.min(16, h * 0.42));
        ctx.font = `900 ${fp}px ui-monospace, monospace`;
        const tw = ctx.measureText(label).width + 8;
        ctx.fillStyle = 'rgba(9,9,11,0.85)';
        ctx.beginPath();
        ctx.roundRect(base.sx - tw / 2, top.sy - fp - 5, tw, fp + 3, 4);
        ctx.fill();
        ctx.fillStyle = color;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(label, base.sx, top.sy - fp / 2 - 3.5);
      } else if (style === 'tent') {
        const bw = h * 1.15;
        ctx.fillStyle = color;
        ctx.strokeStyle = 'rgba(255,255,255,0.5)';
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(base.sx - bw * 0.5, base.sy);
        ctx.lineTo(base.sx - bw * 0.35, top.sy);
        ctx.lineTo(base.sx + bw * 0.35, top.sy);
        ctx.lineTo(base.sx + bw * 0.5, base.sy);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = color.toLowerCase() === '#ffffff' || color.toLowerCase() === '#facc15' ? '#09090b' : '#ffffff';
        ctx.font = `900 ${Math.max(8, Math.min(15, h * 0.58))}px Inter, sans-serif`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(label, base.sx, base.sy - h * 0.46);
      } else if (style === 'cone') {
        const r = Math.max(5, Math.min(20, h * 0.55));
        ctx.fillStyle = color;
        ctx.beginPath();
        ctx.ellipse(base.sx, base.sy, r, r * 0.42, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.beginPath();
        ctx.moveTo(base.sx - r * 0.85, base.sy);
        ctx.quadraticCurveTo(base.sx, base.sy - r * 0.9, base.sx + r * 0.85, base.sy);
        ctx.closePath();
        ctx.fill();
        const fp = Math.max(8.5, Math.min(14, h * 0.48));
        ctx.font = `800 ${fp}px ui-monospace, monospace`;
        ctx.fillStyle = '#ffffff';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'bottom';
        ctx.fillText(label, base.sx, base.sy - r * 0.75);
      } else if (style === 'pylon') {
        const pw = Math.max(4, h * 0.34);
        ctx.fillStyle = color;
        ctx.beginPath();
        ctx.roundRect(base.sx - pw / 2, top.sy, pw, h, 2);
        ctx.fill();
        ctx.fillStyle = '#ffffff';
        ctx.font = `800 ${Math.max(8.5, Math.min(14, h * 0.46))}px ui-monospace, monospace`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'bottom';
        ctx.fillText(label, base.sx, top.sy - 2);
      } else {
        // Painted Yard-Line Number Sign
        const fp = Math.max(9, Math.min(17, h * 0.6));
        ctx.font = `800 ${fp}px Inter, sans-serif`;
        const tw = ctx.measureText(label).width + 8;
        ctx.fillStyle = 'rgba(9, 9, 11, 0.72)';
        ctx.beginPath();
        ctx.roundRect(base.sx - tw / 2, base.sy - fp - 3, tw, fp + 4, 4);
        ctx.fill();
        ctx.fillStyle = '#ffffff';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(label, base.sx, base.sy - fp / 2 - 1);
      }
      ctx.restore();
    };

    if (markers.showNumbers) {
      for (let i = 1; i <= markerCount; i++) {
        const frac = i / intervals;
        const xPos = startX + frac * playableW;
        const ydDist = Math.round(Math.min(frac, 1 - frac) * (frontMax * 2));
        const isMiddle = Math.abs(frac - 0.5) < 0.01;
        const styleToUse = isMiddle && cStyle !== 'same' ? cStyle : mStyle;
        const colorToUse = isMiddle && cStyle !== 'same' ? cColor : mColor;
        draw3DMarker(xPos, H + 0.8, String(ydDist), styleToUse, colorToUse, isMiddle);
        draw3DMarker(xPos, -0.8, String(ydDist), styleToUse, colorToUse, isMiddle);
      }
    }

    if (markers.showMidMarkers) {
      const midColor = markers.midMarkerColor || '#facc15';
      for (let i = 1; i < markerCount; i++) {
        const frac = (i + 0.5) / intervals;
        const xPos = startX + frac * playableW;
        const ydDist = Math.round(Math.min(frac, 1 - frac) * (frontMax * 2));
        for (const my of [H - 2.2, 2.2]) {
          const p = project3D(xPos, my, 0, cam);
          if (!p || p.sx < -20 || p.sx > width + 20) continue;
          const fp = Math.max(8, Math.min(14, p.scale * 0.42));
          ctx.fillStyle = midColor;
          ctx.font = `800 ${fp}px ui-monospace, monospace`;
          ctx.textAlign = 'center';
          ctx.textBaseline = 'bottom';
          ctx.fillText(String(ydDist), p.sx, p.sy - 2);
        }
      }
    }

    if (markers.showSideMarkers) {
      const sideMax = Math.max(5, Math.min(200, markers.sideMarkerMax ?? 45));
      const sideStep = Math.max(1, Math.min(sideMax, markers.sideMarkerStep ?? 5));
      const stepsCount = Math.floor(sideMax / sideStep);
      for (let k = 0; k <= stepsCount; k++) {
        const val = k * sideStep;
        const yPos = H - (k / Math.max(1, stepsCount)) * H;
        for (const sxWorld of [-1.2, W + 1.2]) {
          const p = project3D(sxWorld, yPos, 0, cam);
          if (!p || p.sx < -20 || p.sx > width + 20) continue;
          const fp = Math.max(8, Math.min(13, p.scale * 0.36));
          ctx.fillStyle = 'rgba(255,255,255,0.85)';
          ctx.font = `700 ${fp}px ui-monospace, monospace`;
          ctx.textAlign = 'center';
          ctx.textBaseline = 'bottom';
          ctx.fillText(String(val), p.sx, p.sy - 2);
        }
      }
    }
  }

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
