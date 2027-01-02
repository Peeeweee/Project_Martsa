import { DEFAULT_VENUES, type FieldThemePalette } from '../data/themes';
import { getBakedMarcherSprite } from '../three/MarcherSpriteBaker';
import type { Stage3DProjector } from '../three/BandScene3D';
import type {
  CameraAngleId,
  InstrumentDefinition,
  NodeDisplayMode,
  Performer,
  PropObject,
  UniformColors,
  VenueConfig,
  ViewMode,
} from '../types/band';

export interface ViewportTransform {
  width: number;
  height: number;
  zoom: number;
  panX: number;
  panY: number;
  viewMode: ViewMode;
  cameraAngle?: CameraAngleId;
  /** Continuous 360° horizontal orbit rotation in degrees (0 = Front, 90 = Right, 180 = Back, 270 = Left) */
  orbitYawDeg?: number;
  /** Vertical perspective tilt (0 = pure Top-Down Bird's Eye, 1 = classic 2.5D Stadium Bleachers) */
  orbitTilt?: number;
  venue: VenueConfig;
  /** Optional True 3D Three.js projector/raycaster for 02 Stage 3D Stadium Mode */
  stage3DProjector?: Stage3DProjector | null;
}

export interface ProjectedPoint {
  sx: number;
  sy: number;
  scale: number; // relative size factor based on depth
}

/**
 * Returns the camera yaw rotation in radians for visual facing arrows & instruments.
 */
export function getCameraYaw(cameraAngle?: CameraAngleId, orbitYawDeg = 0): number {
  let base = 0;
  switch (cameraAngle) {
    case 'back-field':
      base = Math.PI;
      break;
    case 'left-sideline':
      base = Math.PI / 2;
      break;
    case 'right-sideline':
      base = -Math.PI / 2;
      break;
  }
  return base + (orbitYawDeg * Math.PI) / 180;
}

/**
 * Rotates a field coordinate (fx, fy) into rigid camera-centered world units (rx, ry)
 * around the venue center — zero shearing or diamond distortion at any 360° orbit angle!
 */
function fieldToCameraWorld(
  fx: number,
  fy: number,
  venue: VenueConfig,
  cameraAngle?: CameraAngleId,
  orbitYawDeg = 0
): { rx: number; ry: number } {
  const wx = fx - venue.width / 2;
  const wy = fy - venue.height / 2;
  const yaw = getCameraYaw(cameraAngle, orbitYawDeg);
  const cos = Math.cos(yaw);
  const sin = Math.sin(yaw);
  return {
    rx: wx * cos - wy * sin,
    ry: wx * sin + wy * cos,
  };
}

function cameraWorldToField(
  rx: number,
  ry: number,
  venue: VenueConfig,
  cameraAngle?: CameraAngleId,
  orbitYawDeg = 0
): { x: number; y: number } {
  const yaw = -getCameraYaw(cameraAngle, orbitYawDeg);
  const cos = Math.cos(yaw);
  const sin = Math.sin(yaw);
  return {
    x: rx * cos - ry * sin + venue.width / 2,
    y: rx * sin + ry * cos + venue.height / 2,
  };
}

/**
 * Returns depth value (smaller = farther, larger = closer to camera) for accurate Painter's Algorithm sorting
 * from any Camera POV or 360° Orbit angle!
 */
export function getCameraDepth(fx: number, fy: number, vp: ViewportTransform): number {
  return fieldToCameraWorld(fx, fy, vp.venue, vp.cameraAngle, vp.orbitYawDeg ?? 0).ry;
}

function getCameraProjectionParams(vp: ViewportTransform) {
  const { width, height, zoom, panX, panY, viewMode, cameraAngle, venue } = vp;
  const orbitYaw = vp.orbitYawDeg ?? 0;
  const orbitTilt = viewMode === 'top-down' || cameraAngle === 'top-down' ? 0 : (vp.orbitTilt ?? 1);
  const padX = 54;
  const padY = 48;
  const availW = Math.max(240, width - padX * 2);
  const availH = Math.max(200, height - padY * 2);

  const extra = venue.extraSpace;
  const totalW = venue.width + (extra?.left ?? 0) + (extra?.right ?? 0);
  const totalH = venue.height + (extra?.front ?? 0) + (extra?.back ?? 0);

  // Smooth bounding-box span for any 360° yaw angle so the stadium stays perfectly framed as you spin!
  const yaw = getCameraYaw(cameraAngle, orbitYaw);
  const absCos = Math.abs(Math.cos(yaw));
  const absSin = Math.abs(Math.sin(yaw));
  const fitW = totalW * absCos + totalH * absSin;
  const fitH = totalW * absSin + totalH * absCos;

  const isTopDown = orbitTilt <= 0.04;
  const baseTiltY = cameraAngle === 'high-bleachers' ? 0.86 : 0.74;
  const tiltY = isTopDown ? 1 : 1 - (1 - baseTiltY) * orbitTilt;
  const baseUnit = Math.min(availW / fitW, (availH * (isTopDown ? 1 : 1.08)) / (fitH * tiltY)) * zoom;

  // True pinhole perspective coefficient (keeps all yard lines 100% straight at every 360° angle!)
  const perspStrength = cameraAngle === 'high-bleachers' ? 0.18 : 0.30;
  const perspK = isTopDown ? 0 : (perspStrength * orbitTilt) / Math.max(20, fitH);

  // Center offset when asymmetric extra space (e.g. Front Pit or Back Backdrop) is active
  const shiftWx = ((extra?.right ?? 0) - (extra?.left ?? 0)) / 2;
  const shiftWy = ((extra?.front ?? 0) - (extra?.back ?? 0)) / 2;
  const shiftRx = shiftWx * Math.cos(yaw) - shiftWy * Math.sin(yaw);
  const shiftRy = shiftWx * Math.sin(yaw) + shiftWy * Math.cos(yaw);

  const centerX = width / 2 + panX - shiftRx * baseUnit * 0.5;
  const centerY = height / 2 + panY - shiftRy * baseUnit * tiltY * 0.5;

  return { baseUnit, tiltY, perspK, centerX, centerY, orbitYaw };
}

/**
 * True rigid 3D turntable perspective projection supporting smooth 360° orbit + Top-Down <-> Bleachers tilt!
 */
export function projectPoint(
  fx: number,
  fy: number,
  vp: ViewportTransform
): ProjectedPoint {
  if (vp.stage3DProjector) {
    return vp.stage3DProjector.project(fx, fy);
  }
  const { baseUnit, tiltY, perspK, centerX, centerY, orbitYaw } = getCameraProjectionParams(vp);
  const { rx, ry } = fieldToCameraWorld(fx, fy, vp.venue, vp.cameraAngle, orbitYaw);
  const denom = Math.max(0.35, 1 - perspK * ry);
  const depthFactor = 1 / denom;

  return {
    sx: centerX + rx * baseUnit * depthFactor,
    sy: centerY + ry * baseUnit * tiltY * depthFactor,
    scale: baseUnit * depthFactor,
  };
}

/**
 * Exact closed-form analytical inverse of projectPoint so clicking & dragging performers
 * works with pixel accuracy at EVERY 360° orbit angle and tilt!
 */
export function unprojectPoint(
  sx: number,
  sy: number,
  vp: ViewportTransform
): { x: number; y: number } {
  if (vp.stage3DProjector) {
    return vp.stage3DProjector.unproject(sx, sy);
  }
  const { baseUnit, tiltY, perspK, centerX, centerY, orbitYaw } = getCameraProjectionParams(vp);
  const dy = sy - centerY;
  const ryDenom = baseUnit * tiltY + dy * perspK;
  const ry = Math.abs(ryDenom) > 0.0001 ? dy / ryDenom : 0;
  const depthFactor = 1 / Math.max(0.35, 1 - perspK * ry);
  const rx = (sx - centerX) / Math.max(0.0001, baseUnit * depthFactor);

  return cameraWorldToField(rx, ry, vp.venue, vp.cameraAngle, orbitYaw);
}

function drawQuad(
  ctx: CanvasRenderingContext2D,
  pts: ProjectedPoint[],
  fillStyle?: string,
  strokeStyle?: string,
  lineWidth = 1
) {
  ctx.beginPath();
  ctx.moveTo(pts[0].sx, pts[0].sy);
  for (let i = 1; i < pts.length; i++) {
    ctx.lineTo(pts[i].sx, pts[i].sy);
  }
  ctx.closePath();
  if (fillStyle) {
    ctx.fillStyle = fillStyle;
    ctx.fill();
  }
  if (strokeStyle) {
    ctx.strokeStyle = strokeStyle;
    ctx.lineWidth = lineWidth;
    ctx.stroke();
  }
}

/**
 * Draws the venue surface (Football Field, Gym, Parade, Stage, Custom)
 * using projectPoint so it renders cleanly in BOTH 2.5D Stadium and Top-Down views!
 */
export interface InteractiveFieldMarker {
  id: string;
  axis: 'x' | 'y';
  coord: number;
  label: string;
  x: number;
  y: number;
  isMid?: boolean;
}

/**
 * Returns the exact clickable Front & Side field markers for the current venue
 * so clicking any marker highlights its alignment line and checks player positioning!
 */
export function getInteractiveFieldMarkers(venue: VenueConfig): InteractiveFieldMarker[] {
  const W = venue.width;
  const H = venue.height;
  const markers = venue.markers ?? DEFAULT_VENUES[venue.type].markers;
  const frontMax = Math.max(20, Math.min(100, markers.frontMarkerMax ?? 50));
  const markerCount = Math.max(1, Math.min(21, Math.round(frontMax / 10) * 2 - 1));
  const startX = venue.type === 'football' ? 10 : 0;
  const endX = venue.type === 'football' ? W - 10 : W;
  const playableW = endX - startX;
  const posMode = markers.frontMarkerPosition ?? 'inside';
  const botY = posMode === 'outside' ? H * 1.065 : posMode === 'on-zero' ? H * 1.02 : H * 0.87;
  const midBotY = posMode === 'outside' ? H * 1.115 : posMode === 'on-zero' ? H * 1.055 : H * 0.8;

  const list: InteractiveFieldMarker[] = [];

  if (markerCount > 0 && markers.showNumbers) {
    const intervals = markerCount + 1;
    for (let i = 1; i <= markerCount; i++) {
      const frac = i / intervals;
      const xPos = startX + frac * playableW;
      const ydDist = Math.round(Math.min(frac, 1 - frac) * (frontMax * 2));
      const sidePrefix = ydDist === frontMax ? '' : frac < 0.5 ? 'Left ' : 'Right ';
      list.push({
        id: `fx_${i}`,
        axis: 'x',
        coord: xPos,
        label: `${sidePrefix}${ydDist} Line`,
        x: xPos,
        y: botY,
      });
    }
    if (markers.showMidMarkers) {
      for (let i = 1; i < markerCount; i++) {
        const frac = (i + 0.5) / intervals;
        const xPos = startX + frac * playableW;
        const ydDist = Math.round(Math.min(frac, 1 - frac) * (frontMax * 2));
        const sidePrefix = frac < 0.5 ? 'Left ' : 'Right ';
        list.push({
          id: `fmx_${i}`,
          axis: 'x',
          coord: xPos,
          label: `${sidePrefix}${ydDist} Mid-Line`,
          x: xPos,
          y: midBotY,
          isMid: true,
        });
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
      list.push({
        id: `sy_l_${k}`,
        axis: 'y',
        coord: yPos,
        label: `Side ${val} Line`,
        x: -2.2,
        y: yPos,
      });
      list.push({
        id: `sy_r_${k}`,
        axis: 'y',
        coord: yPos,
        label: `Side ${val} Line`,
        x: W + 2.2,
        y: yPos,
      });
    }
  }

  return list;
}

/** Draws a physical 2.5D Yard-Line Tent, Disc Cone, Tall Center Traffic Cone, or Pylon marker */
function drawPhysicalFieldMarker(
  ctx: CanvasRenderingContext2D,
  sx: number,
  sy: number,
  scale: number,
  style: 'tent' | 'cone' | 'tall-cone' | 'pylon',
  color: string,
  label: string
) {
  const s = Math.max(0.75, Math.min(2.4, scale / 8.5));
  ctx.save();

  if (style === 'tall-cone') {
    // High-Visibility Tall Stacked-Base Training Cone (for Center 50 so every player spots the center!)
    const baseW = 13.5 * s;
    const h = 22 * s;
    // Shadow
    ctx.fillStyle = 'rgba(0,0,0,0.4)';
    ctx.beginPath();
    ctx.ellipse(sx, sy + 2.2 * s, baseW * 0.72, 3.6 * s, 0, 0, Math.PI * 2);
    ctx.fill();
    // Square rounded base (matching real stacked sports cones!)
    ctx.fillStyle = color;
    ctx.strokeStyle = 'rgba(0,0,0,0.35)';
    ctx.lineWidth = 1.1;
    ctx.beginPath();
    ctx.roundRect(sx - baseW / 2, sy - 2.6 * s, baseW, 4.6 * s, 2 * s);
    ctx.fill();
    ctx.stroke();
    // Tapered tall cone body
    ctx.beginPath();
    ctx.moveTo(sx - baseW * 0.38, sy - 1.5 * s);
    ctx.lineTo(sx - 2.1 * s, sy - h);
    ctx.lineTo(sx + 2.1 * s, sy - h);
    ctx.lineTo(sx + baseW * 0.38, sy - 1.5 * s);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    // Vertical glossy light reflection down the cone
    ctx.fillStyle = 'rgba(255,255,255,0.34)';
    ctx.beginPath();
    ctx.moveTo(sx - 1.4 * s, sy - 2.2 * s);
    ctx.lineTo(sx - 0.8 * s, sy - h + 1 * s);
    ctx.lineTo(sx + 0.5 * s, sy - h + 1 * s);
    ctx.lineTo(sx + 0.6 * s, sy - 2.2 * s);
    ctx.closePath();
    ctx.fill();
    // Bold Center label pill right below the cone base
    const fontPx = Math.max(8.5, Math.min(16, 9 * s));
    ctx.font = `900 ${fontPx}px ui-monospace, monospace`;
    const tw = ctx.measureText(label).width + 8;
    ctx.fillStyle = '#09090b';
    ctx.beginPath();
    ctx.roundRect(sx - tw / 2, sy + 3 * s, tw, fontPx + 3.5, 4);
    ctx.fill();
    ctx.fillStyle = color;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(label, sx, sy + 3 * s + (fontPx + 3.5) / 2);
  } else if (style === 'tent') {
    // Classic A-Frame Yard-Line Tent Marker (like real marching band sidelines!)
    const w = 15 * s;
    const h = 13 * s;
    // Ground shadow
    ctx.fillStyle = 'rgba(0,0,0,0.38)';
    ctx.beginPath();
    ctx.ellipse(sx, sy + 2 * s, w * 0.65, 3.2 * s, 0, 0, Math.PI * 2);
    ctx.fill();
    // Side leg depth
    ctx.fillStyle = '#09090b';
    ctx.beginPath();
    ctx.moveTo(sx - w * 0.56, sy + 1 * s);
    ctx.lineTo(sx - w * 0.36, sy - h);
    ctx.lineTo(sx - w * 0.18, sy - h);
    ctx.lineTo(sx - w * 0.38, sy + 1 * s);
    ctx.closePath();
    ctx.fill();
    // Front angled face
    ctx.fillStyle = color;
    ctx.strokeStyle = 'rgba(255,255,255,0.45)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(sx - w * 0.48, sy + 1.5 * s);
    ctx.lineTo(sx - w * 0.34, sy - h);
    ctx.lineTo(sx + w * 0.34, sy - h);
    ctx.lineTo(sx + w * 0.48, sy + 1.5 * s);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    // Crisp high-contrast number on tent face
    ctx.fillStyle = color.toLowerCase() === '#ffffff' || color.toLowerCase() === '#facc15' ? '#09090b' : '#ffffff';
    ctx.font = `900 ${Math.max(8, Math.min(18, 9.2 * s))}px Inter, sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(label, sx, sy - h * 0.46);
  } else if (style === 'cone') {
    // Ribbed Sports Training Disc Cone (Yellow / Blue / Pink / Orange / White!)
    const r = 8.2 * s;
    // Shadow
    ctx.fillStyle = 'rgba(0,0,0,0.34)';
    ctx.beginPath();
    ctx.ellipse(sx, sy + 1.5 * s, r * 1.05, r * 0.45, 0, 0, Math.PI * 2);
    ctx.fill();
    // Outer cone skirt
    ctx.fillStyle = color;
    ctx.strokeStyle = 'rgba(0,0,0,0.32)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.ellipse(sx, sy, r, r * 0.48, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    // Upper ribbed dome
    ctx.beginPath();
    ctx.moveTo(sx - r * 0.85, sy - 0.5 * s);
    ctx.quadraticCurveTo(sx, sy - 7.5 * s, sx + r * 0.85, sy - 0.5 * s);
    ctx.closePath();
    ctx.fill();
    // Glossy ridge highlight
    ctx.strokeStyle = 'rgba(255,255,255,0.45)';
    ctx.lineWidth = 1.1;
    ctx.beginPath();
    ctx.ellipse(sx, sy - 2.3 * s, r * 0.56, r * 0.22, 0, 0, Math.PI * 2);
    ctx.stroke();
    // Top hollow center hole
    ctx.fillStyle = 'rgba(0,0,0,0.45)';
    ctx.beginPath();
    ctx.ellipse(sx, sy - 4.1 * s, r * 0.22, r * 0.1, 0, 0, Math.PI * 2);
    ctx.fill();
    // Crisp number tag just below cone
    ctx.fillStyle = '#ffffff';
    ctx.font = `800 ${Math.max(8, Math.min(16, 8.8 * s))}px ui-monospace, monospace`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'top';
    ctx.fillText(label, sx, sy + r * 0.52);
  } else {
    // Tall Stadium Pylon
    const pw = 5.5 * s;
    const ph = 14 * s;
    ctx.fillStyle = 'rgba(0,0,0,0.32)';
    ctx.beginPath();
    ctx.ellipse(sx, sy + 1.2 * s, pw * 0.9, 2.2 * s, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.roundRect(sx - pw / 2, sy - ph, pw, ph, 1.5 * s);
    ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.75)';
    ctx.fillRect(sx - pw / 2, sy - ph * 0.65, pw, 2.2 * s);
    ctx.fillStyle = '#ffffff';
    ctx.font = `800 ${Math.max(8, Math.min(16, 8.8 * s))}px ui-monospace, monospace`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'top';
    ctx.fillText(label, sx, sy + 3 * s);
  }

  ctx.restore();
}

/**
 * Draws the glowing alignment laser line when the user clicks any field marker,
 * plus green "✓ ON LINE" rings or amber offset pills for players near that line!
 */
export function drawInspectedMarkerLine(
  ctx: CanvasRenderingContext2D,
  marker: InteractiveFieldMarker,
  performers: Performer[],
  vp: ViewportTransform
) {
  const { venue } = vp;
  const a =
    marker.axis === 'x'
      ? projectPoint(marker.coord, 0, vp)
      : projectPoint(0, marker.coord, vp);
  const b =
    marker.axis === 'x'
      ? projectPoint(marker.coord, venue.height, vp)
      : projectPoint(venue.width, marker.coord, vp);

  ctx.save();
  // Glowing neon cyan alignment beam across the entire field!
  ctx.strokeStyle = 'rgba(34, 211, 238, 0.35)';
  ctx.lineWidth = 10;
  ctx.beginPath();
  ctx.moveTo(a.sx, a.sy);
  ctx.lineTo(b.sx, b.sy);
  ctx.stroke();

  ctx.strokeStyle = '#22d3ee';
  ctx.lineWidth = 2.6;
  ctx.beginPath();
  ctx.moveTo(a.sx, a.sy);
  ctx.lineTo(b.sx, b.sy);
  ctx.stroke();

  // Evaluate every performer near this marker line
  for (const p of performers) {
    const delta = marker.axis === 'x' ? p.x - marker.coord : p.y - marker.coord;
    const absDelta = Math.abs(delta);
    if (absDelta > 4.0) continue;
    const pt = projectPoint(p.x, p.y, vp);
    const onLine = absDelta <= 0.65;
    const ringR = Math.max(12, Math.min(34, pt.scale * 1.45));

    ctx.beginPath();
    ctx.ellipse(
      pt.sx,
      pt.sy,
      ringR,
      vp.viewMode === 'stadium-25d' ? ringR * 0.5 : ringR,
      0,
      0,
      Math.PI * 2
    );
    ctx.strokeStyle = onLine ? '#10b981' : '#f59e0b';
    ctx.fillStyle = onLine ? 'rgba(16, 185, 129, 0.22)' : 'rgba(245, 158, 11, 0.18)';
    ctx.lineWidth = 2.6;
    ctx.fill();
    ctx.stroke();

    if (!onLine) {
      // Dashed perpendicular error line from player to exact marker line
      const targetPt =
        marker.axis === 'x'
          ? projectPoint(marker.coord, p.y, vp)
          : projectPoint(p.x, marker.coord, vp);
      ctx.strokeStyle = '#f59e0b';
      ctx.lineWidth = 1.6;
      ctx.setLineDash([4, 3]);
      ctx.beginPath();
      ctx.moveTo(pt.sx, pt.sy);
      ctx.lineTo(targetPt.sx, targetPt.sy);
      ctx.stroke();
      ctx.setLineDash([]);

      const badge = `${absDelta.toFixed(1)} off`;
      ctx.font = '800 9.5px ui-monospace, monospace';
      const tw = ctx.measureText(badge).width + 8;
      ctx.fillStyle = '#f59e0b';
      ctx.beginPath();
      ctx.roundRect(pt.sx - tw / 2, pt.sy - 36, tw, 14, 7);
      ctx.fill();
      ctx.fillStyle = '#09090b';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(badge, pt.sx, pt.sy - 29);
    }
  }

  ctx.restore();
}

const tarpImageCache = new Map<string, HTMLImageElement>();

export function drawProjectedVenue(
  ctx: CanvasRenderingContext2D,
  vp: ViewportTransform,
  theme: FieldThemePalette
) {
  const { venue } = vp;
  const W = venue.width;
  const H = venue.height;
  const markers = venue.markers ?? DEFAULT_VENUES[venue.type].markers;
  const step = Math.max(2, Math.min(20, markers.gridStep || 5));
  const frontMax = Math.max(20, Math.min(100, markers.frontMarkerMax ?? 50));
  // Always derive exact major line count from frontMax so numbers are ALWAYS crisp 10/20/30/40/50 & 15/25/35/45 on EVERY venue!
  const markerCount = Math.max(1, Math.min(21, Math.round(frontMax / 10) * 2 - 1));

  const p = (x: number, y: number) => projectPoint(x, y, vp);

  const posMode = markers.frontMarkerPosition ?? 'inside';
  const hasMarkerApron =
    (markers.showNumbers || markers.showMidMarkers) &&
    (posMode === 'outside' || posMode === 'on-zero');
  const markerApronPad = posMode === 'outside' ? H * 0.14 : H * 0.08;
  const extra = venue.extraSpace;
  const extFront = Math.max(extra?.front ?? 0, hasMarkerApron ? markerApronPad : 0);
  const extBack = Math.max(extra?.back ?? 0, hasMarkerApron ? markerApronPad : 0);
  const extLeft = extra?.left ?? 0;
  const extRight = extra?.right ?? 0;
  const hasExtendedApron = extFront > 0 || extBack > 0 || extLeft > 0 || extRight > 0;

  // Outer field drop shadow & Extended Competition Aprons (Front Pit, Back Backdrop & Side Wings!)
  const corners = [p(0, 0), p(W, 0), p(W, H), p(0, H)];
  const outerCorners = hasExtendedApron
    ? [
        p(-extLeft, -extBack),
        p(W + extRight, -extBack),
        p(W + extRight, H + extFront),
        p(-extLeft, H + extFront),
      ]
    : corners;
  ctx.save();
  ctx.shadowColor = 'rgba(0,0,0,0.28)';
  ctx.shadowBlur = 22;
  ctx.shadowOffsetY = 8;
  drawQuad(ctx, outerCorners, hasExtendedApron ? theme.endzone : theme.surface);
  ctx.restore();

  if (hasExtendedApron) {
    // Draw main playable court/field surface cleanly inside the extended sideline aprons!
    drawQuad(ctx, corners, theme.surface);
    // Subtle outer apron border line
    ctx.save();
    ctx.strokeStyle = 'rgba(255,255,255,0.26)';
    ctx.lineWidth = 1.3;
    ctx.setLineDash([6, 4]);
    ctx.beginPath();
    ctx.moveTo(outerCorners[0].sx, outerCorners[0].sy);
    for (let k = 1; k < 4; k++) ctx.lineTo(outerCorners[k].sx, outerCorners[k].sy);
    ctx.closePath();
    ctx.stroke();
    ctx.setLineDash([]);

    // Helpful subtle labels for user-enabled Front Pit, Back Backdrop & Wing Staging Zones
    ctx.fillStyle = 'rgba(255,255,255,0.45)';
    ctx.font = '700 9.5px ui-monospace, SFMono-Regular, monospace';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    if ((extra?.front ?? 0) >= 4) {
      const fp = p(W / 2, H + (extra?.front ?? 0) * 0.56);
      ctx.fillText('FRONT PIT · STATIONARY MARIMBA / TABLE LYRE ZONE', fp.sx, fp.sy);
    }
    if ((extra?.back ?? 0) >= 4) {
      const bp = p(W / 2, -(extra?.back ?? 0) * 0.52);
      ctx.fillText('BACKDROP & STAGING SPACE', bp.sx, bp.sy);
    }
    if ((extra?.left ?? 0) >= 4) {
      const lp = p(-(extra?.left ?? 0) * 0.5, H / 2);
      ctx.fillText('LEFT WING', lp.sx, lp.sy);
    }
    if ((extra?.right ?? 0) >= 4) {
      const rp = p(W + (extra?.right ?? 0) * 0.5, H / 2);
      ctx.fillText('RIGHT WING', rp.sx, rp.sy);
    }
    ctx.restore();
  }

  // Custom Floor Tarp / School Court Logo Overlay (OpenMarch / Pyware Indoor style!)
  if (venue.tarpImageUrl) {
    let img = tarpImageCache.get(venue.tarpImageUrl);
    if (!img) {
      img = new Image();
      img.src = venue.tarpImageUrl;
      tarpImageCache.set(venue.tarpImageUrl, img);
    }
    if (img.complete && img.naturalWidth > 0) {
      const minSx = Math.min(...corners.map((c) => c.sx));
      const maxSx = Math.max(...corners.map((c) => c.sx));
      const minSy = Math.min(...corners.map((c) => c.sy));
      const maxSy = Math.max(...corners.map((c) => c.sy));
      ctx.save();
      ctx.beginPath();
      ctx.moveTo(corners[0].sx, corners[0].sy);
      for (let k = 1; k < 4; k++) ctx.lineTo(corners[k].sx, corners[k].sy);
      ctx.closePath();
      ctx.clip();
      ctx.globalAlpha = Math.max(0.1, Math.min(1, venue.tarpOpacity ?? 0.55));
      ctx.drawImage(img, minSx, minSy, maxSx - minSx, maxSy - minSy);
      ctx.restore();
    }
  }

  const startX = venue.type === 'football' ? 10 : 0;
  const endX = venue.type === 'football' ? W - 10 : W;
  const playableW = endX - startX;

  // Football turf bands & endzones
  if (venue.type === 'football') {
    for (let yd = 10; yd < 110; yd += 10) {
      drawQuad(ctx, [p(yd, 0), p(yd + 5, 0), p(yd + 5, H), p(yd, H)], theme.surfaceAlt);
    }
    drawQuad(ctx, [p(0, 0), p(10, 0), p(10, H), p(0, H)], theme.endzone);
    drawQuad(ctx, [p(110, 0), p(120, 0), p(120, H), p(110, H)], theme.endzone);
  }

  // Customizable Fine Grid (applies to ALL venues!)
  if (markers.showGrid) {
    ctx.strokeStyle = theme.lineMinor;
    ctx.lineWidth = 1;
    ctx.beginPath();
    for (let x = startX; x <= endX; x += step) {
      const a = p(x, 0);
      const b = p(x, H);
      ctx.moveTo(a.sx, a.sy);
      ctx.lineTo(b.sx, b.sy);
    }
    for (let y = 0; y <= H; y += step) {
      const a = p(startX, y);
      const b = p(endX, y);
      ctx.moveTo(a.sx, a.sy);
      ctx.lineTo(b.sx, b.sy);
    }
    ctx.stroke();
  }

  // Customizable Major Marker Lines & Numbers (Showdown courts/fields only — Street Parade uses road lane divider!)
  if (markerCount > 0 && venue.type !== 'parade') {
    const intervals = markerCount + 1;
    for (let i = 1; i <= markerCount; i++) {
      const frac = i / intervals;
      const xPos = startX + frac * playableW;
      const a = p(xPos, 0);
      const b = p(xPos, H);
      const isMiddle = Math.abs(frac - 0.5) < 0.01;
      ctx.strokeStyle = theme.lineMajor;
      ctx.lineWidth = isMiddle ? 2.2 : 1.2;
      ctx.beginPath();
      ctx.moveTo(a.sx, a.sy);
      ctx.lineTo(b.sx, b.sy);
      ctx.stroke();

      if (markers.showNumbers) {
        const ydDist = Math.round(Math.min(frac, 1 - frac) * (frontMax * 2));
        // Clean compact numbers on 0 / outside sideline so they never collide with mid-markers!
        const lbl =
          posMode !== 'inside'
            ? String(ydDist)
            : ydDist === frontMax
              ? String(frontMax)
              : frac < 0.5
                ? `< ${ydDist}`
                : `${ydDist} >`;
        const topY = posMode === 'outside' ? -H * 0.065 : posMode === 'on-zero' ? -H * 0.02 : H * 0.13;
        const botY = posMode === 'outside' ? H * 1.065 : posMode === 'on-zero' ? H * 1.02 : H * 0.87;
        const topPos = p(xPos, topY);
        const botPos = p(xPos, botY);
        const mStyle = markers.markerStyle ?? 'painted';
        const mColor = markers.markerElementColor || '#111827';
        const cStyle = markers.centerMarkerStyle ?? 'tall-cone';
        const cColor = markers.centerMarkerColor || '#f97316';

        if (isMiddle && cStyle !== 'same') {
          drawPhysicalFieldMarker(ctx, botPos.sx, botPos.sy, botPos.scale, cStyle, cColor, String(ydDist));
          drawPhysicalFieldMarker(ctx, topPos.sx, topPos.sy, topPos.scale * 0.85, cStyle, cColor, String(ydDist));
        } else if (mStyle !== 'painted') {
          drawPhysicalFieldMarker(ctx, botPos.sx, botPos.sy, botPos.scale, mStyle, mColor, String(ydDist));
          drawPhysicalFieldMarker(ctx, topPos.sx, topPos.sy, topPos.scale * 0.85, mStyle, mColor, String(ydDist));
        } else {
          ctx.fillStyle = theme.labelText;
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          const scaleMult = posMode !== 'inside' ? 1.02 : frontMax >= 80 ? 1.05 : 1.45;
          const fontSize = Math.max(7.5, Math.min(20, topPos.scale * scaleMult));
          ctx.font = `700 ${fontSize}px Inter, sans-serif`;
          ctx.fillText(lbl, topPos.sx, topPos.sy);
          ctx.font = `700 ${Math.max(10, Math.min(24, botPos.scale * 1.6))}px Inter, sans-serif`;
          ctx.fillText(lbl, botPos.sx, botPos.sy);
        }
      }
    }

    // PH-Style Dual-Color Mid-Yard Markers (15, 25, 35, 45, 45, 35, 25, 15 in a 2nd color!)
    if (markers.showMidMarkers) {
      const midColor = markers.midMarkerColor || '#facc15';
      for (let i = 1; i < markerCount; i++) {
        const frac = (i + 0.5) / intervals;
        const xPos = startX + frac * playableW;
        const a = p(xPos, 0);
        const b = p(xPos, H);

        ctx.save();
        ctx.strokeStyle = midColor;
        ctx.globalAlpha = 0.82;
        ctx.lineWidth = 1.5;
        ctx.setLineDash([6, 5]);
        ctx.beginPath();
        ctx.moveTo(a.sx, a.sy);
        ctx.lineTo(b.sx, b.sy);
        ctx.stroke();
        ctx.restore();

        // Always draw mid-marker numbers whenever Mid-Markers toggle is ON!
        const ydDist = Math.round(Math.min(frac, 1 - frac) * (frontMax * 2));
        const midLbl = String(ydDist);
        const topY = posMode === 'outside' ? -H * 0.115 : posMode === 'on-zero' ? -H * 0.055 : H * 0.2;
        const botY = posMode === 'outside' ? H * 1.115 : posMode === 'on-zero' ? H * 1.055 : H * 0.8;
        const topPos = p(xPos, topY);
        const botPos = p(xPos, botY);
        ctx.fillStyle = midColor;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        const midScaleMult = posMode !== 'inside' ? 0.88 : frontMax >= 80 ? 0.92 : 1.25;
        const midFontSize = Math.max(7, Math.min(12.5, topPos.scale * midScaleMult));
        ctx.font = `800 ${midFontSize}px Inter, sans-serif`;
        ctx.fillText(midLbl, topPos.sx, topPos.sy);
        ctx.font = `800 ${Math.max(10.5, botPos.scale * 1.35)}px Inter, sans-serif`;
        ctx.fillText(midLbl, botPos.sx, botPos.sy);
      }
    }
  }

  // Customizable Side Markers (e.g., 0 - 45 along Left & Right Sidelines!)
  if (markers.showSideMarkers) {
    const sideMax = Math.max(5, Math.min(200, markers.sideMarkerMax ?? 45));
    const sideStep = Math.max(1, Math.min(sideMax, markers.sideMarkerStep ?? 5));
    const stepsCount = Math.floor(sideMax / sideStep);

    ctx.fillStyle = theme.labelText;
    ctx.strokeStyle = theme.lineMajor;
    ctx.lineWidth = 1.2;

    for (let k = 0; k <= stepsCount; k++) {
      const val = k * sideStep;
      // 0 at front sideline (y = H), sideMax at back sideline (y = 0)
      const yPos = H - (val / sideMax) * H;
      const leftPt = p(startX, yPos);
      const rightPt = p(endX, yPos);

      // Tick marks on left & right sidelines
      ctx.beginPath();
      ctx.moveTo(leftPt.sx - 6, leftPt.sy);
      ctx.lineTo(leftPt.sx, leftPt.sy);
      ctx.moveTo(rightPt.sx, rightPt.sy);
      ctx.lineTo(rightPt.sx + 6, rightPt.sy);
      ctx.stroke();

      // Always draw side numbers whenever Side Markers toggle is ON!
      ctx.font = `700 ${Math.max(9, Math.min(11.5, leftPt.scale * 1.1))}px ui-monospace, SFMono-Regular, monospace`;
      ctx.textBaseline = 'middle';
      ctx.textAlign = 'right';
      ctx.fillText(String(val), leftPt.sx - 9, leftPt.sy);
      ctx.textAlign = 'left';
      ctx.fillText(String(val), rightPt.sx + 9, rightPt.sy);
    }
  }

  // Football goal lines
  if (venue.type === 'football') {
    [10, 110].forEach((yd) => {
      const a = p(yd, 0);
      const b = p(yd, H);
      ctx.strokeStyle = theme.lineMajor;
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.moveTo(a.sx, a.sy);
      ctx.lineTo(b.sx, b.sy);
      ctx.stroke();
    });
  }

  // Customizable Hash Marks / Lane Guides (non-parade venues)
  if (markers.showHashes && venue.type !== 'parade') {
    ctx.strokeStyle = theme.hashMark;
    ctx.lineWidth = 1.3;
    ctx.beginPath();
    const tickStep = Math.max(1, Math.round(playableW / 40));
    for (let x = startX + tickStep; x < endX; x += tickStep) {
      const bh1 = p(x, H * 0.35);
      const bh2 = p(x, H * 0.37);
      ctx.moveTo(bh1.sx, bh1.sy);
      ctx.lineTo(bh2.sx, bh2.sy);

      const fh1 = p(x, H * 0.63);
      const fh2 = p(x, H * 0.65);
      ctx.moveTo(fh1.sx, fh1.sy);
      ctx.lineTo(fh2.sx, fh2.sy);
    }
    ctx.stroke();
  }

  // Parade Sidewalk Curbs + Yellow Dashed Center Road Divider
  if (venue.type === 'parade') {
    const curbDepth = Math.max(1.5, H * 0.08);
    drawQuad(ctx, [p(0, 0), p(W, 0), p(W, curbDepth), p(0, curbDepth)], '#334155');
    drawQuad(ctx, [p(0, H - curbDepth), p(W, H - curbDepth), p(W, H), p(0, H)], '#334155');
    ctx.save();
    ctx.strokeStyle = '#facc15';
    ctx.lineWidth = 2.5;
    ctx.setLineDash([12, 10]);
    const a = p(0, H / 2);
    const b = p(W, H / 2);
    ctx.beginPath();
    ctx.moveTo(a.sx, a.sy);
    ctx.lineTo(b.sx, b.sy);
    ctx.stroke();
    ctx.restore();
  }

  // Center Circle / Crosshair Mark (Gym, Stage, Custom)
  if (markers.showCenterMark && venue.type !== 'football' && venue.type !== 'parade') {
    const center = p(W / 2, H / 2);
    ctx.strokeStyle = theme.lineMajor;
    ctx.lineWidth = 1.8;
    if (venue.type === 'gym') {
      ctx.beginPath();
      ctx.ellipse(
        center.sx,
        center.sy,
        6 * center.scale,
        6 * center.scale * (vp.viewMode === 'stadium-25d' ? 0.72 : 1),
        0,
        0,
        Math.PI * 2
      );
      ctx.stroke();
    } else {
      // Crisp stage center X crosshair
      ctx.beginPath();
      ctx.moveTo(center.sx - 8, center.sy);
      ctx.lineTo(center.sx + 8, center.sy);
      ctx.moveTo(center.sx, center.sy - 8);
      ctx.lineTo(center.sx, center.sy + 8);
      ctx.stroke();
    }
  }

  // Crisp outer field border
  drawQuad(ctx, corners, undefined, theme.lineMajor, 2.4);

  // Front Sideline / Audience Label (skip inside tiny PiP mini-maps so it never overlaps the PiP badge!)
  if (vp.width >= 280) {
    const frontCenter = p(W / 2, H);
    ctx.fillStyle = theme.labelText;
    ctx.font = `600 10px ui-monospace, SFMono-Regular, Menlo, monospace`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'top';
    ctx.fillText(
      venue.type === 'parade' ? 'SPECTATORS / CURBSIDE' : 'FRONT SIDELINE · AUDIENCE VIEW',
      frontCenter.sx,
      frontCenter.sy + 10
    );
  }
}

/**
 * Draws a 3D-extruded standing prop (wooden backdrop wall, podium, arch, etc.)
 * in Stadium 2.5D mode, or a crisp footprint in Top-Down mode.
 */
export function drawPropObject(
  ctx: CanvasRenderingContext2D,
  pr: PropObject,
  vp: ViewportTransform,
  isSelected: boolean
) {
  const cos = Math.cos(pr.rotation);
  const sin = Math.sin(pr.rotation);
  const hw = pr.width / 2;
  const hh = pr.height / 2;

  // 4 base corners in field coordinates
  const localCorners = [
    [-hw, -hh],
    [hw, -hh],
    [hw, hh],
    [-hw, hh],
  ];
  const basePts = localCorners.map(([lx, ly]) =>
    projectPoint(pr.x + lx * cos - ly * sin, pr.y + lx * sin + ly * cos, vp)
  );

  const centerPt = projectPoint(pr.x, pr.y, vp);

  if (vp.viewMode === 'top-down') {
    drawQuad(
      ctx,
      basePts,
      pr.color + 'dd',
      isSelected ? '#ffffff' : 'rgba(255,255,255,0.75)',
      isSelected ? 2.5 : 1.5
    );
    ctx.fillStyle = '#ffffff';
    ctx.font = `600 ${Math.max(9, Math.min(12, centerPt.scale * 1.1))}px Inter, sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(pr.label, centerPt.sx, centerPt.sy);
    return;
  }

  // Stadium 2.5D Extruded 3D Standing Prop
  const wallH = (pr.wallHeight ?? (pr.type === 'backdrop' ? 7 : pr.type === 'podium' ? 3 : 5)) * centerPt.scale;
  const topPts = basePts.map((pt) => ({ ...pt, sy: pt.sy - wallH }));

  // Soft ground shadow
  ctx.save();
  ctx.fillStyle = 'rgba(0, 0, 0, 0.25)';
  drawQuad(
    ctx,
    basePts.map((pt) => ({ ...pt, sx: pt.sx + 5, sy: pt.sy + 4 }))
  );
  ctx.restore();

  // Back/side walls (draw all vertical faces cleanly)
  const faces = [
    [0, 1],
    [1, 2],
    [3, 0],
    [2, 3], // front face last so it's on top
  ];

  faces.forEach(([i, j], faceIdx) => {
    const quad = [basePts[i], basePts[j], topPts[j], topPts[i]];
    const shade = faceIdx === 3 ? pr.color : faceIdx === 1 ? '#1e293b' : pr.color + 'cc';
    drawQuad(ctx, quad, shade, isSelected ? '#ffffff' : 'rgba(0,0,0,0.45)', isSelected ? 2 : 1);

    // Subtle wood plank horizontal grain for backdrops!
    if (pr.type === 'backdrop' && faceIdx === 3) {
      ctx.strokeStyle = 'rgba(0,0,0,0.18)';
      ctx.lineWidth = 1;
      for (let t = 0.2; t < 1; t += 0.2) {
        const yLeft = basePts[i].sy - wallH * t;
        const yRight = basePts[j].sy - wallH * t;
        ctx.beginPath();
        ctx.moveTo(basePts[i].sx, yLeft);
        ctx.lineTo(basePts[j].sx, yRight);
        ctx.stroke();
      }
    }
  });

  // Top roof cap
  drawQuad(
    ctx,
    topPts,
    pr.color,
    isSelected ? '#ffffff' : 'rgba(255,255,255,0.45)',
    isSelected ? 2.2 : 1
  );

  // Label on the front face
  const labelX = (basePts[2].sx + basePts[3].sx) / 2;
  const labelY = (basePts[2].sy + basePts[3].sy) / 2 - wallH * 0.5;
  ctx.fillStyle = '#ffffff';
  ctx.font = `700 ${Math.max(9, Math.min(12, centerPt.scale * 1.15))}px Inter, sans-serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(pr.label, labelX, labelY);
}

/**
 * Draws crisp 2D HUD overlays (Name/Code pill, Avatar bubble, Facing Arrow, Absent Hole ring)
 * directly over a real Three.js 3D marcher in True 3D `02 Stage` mode!
 */
export function drawPerformer3DOverlay(
  ctx: CanvasRenderingContext2D,
  p: Performer,
  inst: InstrumentDefinition | undefined,
  vp: ViewportTransform,
  isSelected: boolean,
  displayMode: NodeDisplayMode,
  showFacingArrow: boolean,
  avatarImg: HTMLImageElement | undefined,
  placedLabels?: Array<{ x: number; y: number; w: number; h: number }>
) {
  const pt = projectPoint(p.x, p.y, vp);
  const color = inst?.defaultColor ?? '#f59e0b';
  const s = Math.max(0.62, Math.min(2.2, pt.scale / 11));
  const x = pt.sx;
  const y = pt.sy;

  if (showFacingArrow) {
    const visualAngle = p.facingAngle + getCameraYaw(vp.cameraAngle, vp.orbitYawDeg ?? 0);
    const len = 18 * s;
    const tipX = x + Math.cos(visualAngle) * len;
    const tipY = y + Math.sin(visualAngle) * len * 0.65;
    ctx.save();
    ctx.strokeStyle = '#fde047';
    ctx.fillStyle = '#fde047';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(tipX, tipY);
    ctx.stroke();
    const headAngle = Math.atan2(tipY - y, tipX - x);
    ctx.beginPath();
    ctx.moveTo(tipX, tipY);
    ctx.lineTo(tipX - Math.cos(headAngle - 0.5) * 6 * s, tipY - Math.sin(headAngle - 0.5) * 6 * s);
    ctx.lineTo(tipX - Math.cos(headAngle + 0.5) * 6 * s, tipY - Math.sin(headAngle + 0.5) * 6 * s);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }

  if (p.isAbsent) {
    ctx.save();
    ctx.strokeStyle = '#f59e0b';
    ctx.fillStyle = 'rgba(245, 158, 11, 0.18)';
    ctx.lineWidth = 2;
    ctx.setLineDash([4, 3]);
    ctx.beginPath();
    ctx.ellipse(x, y, 11 * s, 5 * s, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.restore();
  }

  if (displayMode === 'avatar') {
    const r = Math.max(9, 10.5 * s);
    const ay = y - 34 * s;
    if (avatarImg && avatarImg.complete) {
      ctx.save();
      ctx.beginPath();
      ctx.arc(x, ay, r, 0, Math.PI * 2);
      ctx.clip();
      ctx.drawImage(avatarImg, x - r, ay - r, r * 2, r * 2);
      ctx.restore();
    } else {
      ctx.fillStyle = '#18181b';
      ctx.beginPath();
      ctx.arc(x, ay, r, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#ffffff';
      ctx.font = `800 ${Math.max(7.5, r * 0.72)}px ui-monospace, monospace`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      const initials = p.name
        ? p.name.split(' ').map((w) => w[0]).join('').slice(0, 2).toUpperCase()
        : p.code.replace('-', '').slice(0, 3);
      ctx.fillText(initials, x, ay + 0.5);
    }
    ctx.beginPath();
    ctx.arc(x, ay, r, 0, Math.PI * 2);
    ctx.strokeStyle = isSelected ? '#ffffff' : color;
    ctx.lineWidth = 2.2;
    ctx.stroke();
  }

  if (displayMode === 'code' || displayMode === 'name' || (displayMode === 'avatar' && p.name)) {
    const baseText = displayMode === 'code' ? p.code : p.name ? p.name : p.code;
    const text = p.isStationary ? `🔒 ${baseText}` : baseText;
    const fontSize = Math.max(8.5, Math.min(16, Math.round(9.5 * s)));
    ctx.font = `700 ${fontSize}px "JetBrains Mono", ui-monospace, monospace`;
    const padX = Math.max(4, Math.round(fontSize * 0.45));
    const pillH = Math.max(12, Math.round(fontSize * 1.35));
    const tw = ctx.measureText(text).width + padX * 2;
    const ly = y + Math.max(8, 10 * s);

    // Smart Google-Maps-style collision culling: never pile unreadable overlapping pills on top of each other!
    // Selected players ALWAYS show; unselected overlapping labels appear automatically as you zoom in!
    if (placedLabels && !isSelected) {
      const collides = placedLabels.some(
        (b) => Math.abs(x - b.x) < (tw + b.w) * 0.48 && Math.abs(ly - b.y) < (pillH + b.h) * 0.52
      );
      if (collides) return;
    }
    if (placedLabels) {
      placedLabels.push({ x, y: ly, w: tw, h: pillH });
    }

    if (isSelected || p.isStationary) {
      // Crisp high-contrast pill for Selected & Stationary Pit players
      ctx.fillStyle = isSelected ? '#e5482b' : 'rgba(14, 116, 144, 0.88)';
      ctx.beginPath();
      ctx.roundRect(x - tw / 2, ly - pillH / 2, tw, pillH, Math.min(8, pillH / 2));
      ctx.fill();
      ctx.fillStyle = '#ffffff';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(text, x, ly + 0.5);
    } else {
      // Clean, airy, zero-clutter outlined label directly on the turf (no heavy black blob!)
      ctx.save();
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.lineWidth = 3;
      ctx.strokeStyle = 'rgba(9, 10, 12, 0.82)';
      ctx.lineJoin = 'round';
      ctx.strokeText(text, x, ly + 0.5);
      ctx.fillStyle = 'rgba(248, 250, 252, 0.94)';
      ctx.fillText(text, x, ly + 0.5);
      ctx.restore();
    }
  }
}

/**
 * Draws a standing marching band performer sprite (with uniform, shako plume,
 * held instrument / colorguard flag / majorette baton) in Stadium 2.5D mode,
 * or a crisp top-down uniform badge in Top-Down mode!
 */
export function drawPerformerSprite(
  ctx: CanvasRenderingContext2D,
  p: Performer,
  inst: InstrumentDefinition | undefined,
  vp: ViewportTransform,
  isSelected: boolean,
  displayMode: NodeDisplayMode,
  showFacingArrow: boolean,
  avatarImg: HTMLImageElement | undefined,
  totalPerformers: number,
  uniformColors?: UniformColors,
  animTimeSec = 0
) {
  const uJacket = uniformColors?.jacket ?? '#18181b';
  const uTrousers = uniformColors?.trousers ?? '#111827';
  const uBib = uniformColors?.bib ?? '#f8fafc';
  const uPlume = uniformColors?.plume ?? '#ffffff';
  const uFlag = uniformColors?.flag ?? inst?.defaultColor ?? '#a855f7';
  const act = p.currentAction ?? '';
  const isKneel = act === 'Kneel';
  const isFlagToss = act === 'Flag Toss';
  const isBatonTwirl = act === 'Baton Twirl' || act === '360° Spin';
  const isHornsUp = act === 'Horns Up';
  const is360Spin = act === '360° Spin';
  const pt = projectPoint(p.x, p.y, vp);
  const color = inst?.defaultColor ?? '#f59e0b';
  const cat = inst?.category ?? 'brass';
  const instId = p.instrumentId;

  // Scale sprite proportionally with zoom so zooming in makes performers & names BIGGER and easier to read!
  const densityFactor = totalPerformers > 90 ? 0.78 : totalPerformers > 60 ? 0.9 : 1.05;
  const s = Math.max(0.55, Math.min(3.6, (pt.scale / 9.5) * densityFactor));

  const x = pt.sx;
  const y = pt.sy;

  // Selection ground ring
  if (isSelected) {
    ctx.save();
    ctx.beginPath();
    ctx.ellipse(x, y, 13 * s, 6.5 * s, 0, 0, Math.PI * 2);
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 2.5;
    ctx.stroke();
    ctx.fillStyle = 'rgba(255,255,255,0.22)';
    ctx.fill();
    ctx.restore();
  }

  // Optional facing arrow on ground (rotated accurately with Camera POV & 360° Orbit!)
  const visualAngle = p.facingAngle + getCameraYaw(vp.cameraAngle, vp.orbitYawDeg ?? 0);
  if (showFacingArrow) {
    const dirX = Math.cos(visualAngle);
    const dirY = Math.sin(visualAngle) * (vp.viewMode === 'stadium-25d' ? 0.65 : 1);
    const len = 18 * s;
    const tipX = x + dirX * len;
    const tipY = y + dirY * len;
    ctx.save();
    ctx.strokeStyle = '#fde047';
    ctx.fillStyle = '#fde047';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(tipX, tipY);
    ctx.stroke();
    // Arrowhead
    const headAngle = Math.atan2(dirY, dirX);
    ctx.beginPath();
    ctx.moveTo(tipX, tipY);
    ctx.lineTo(tipX - Math.cos(headAngle - 0.5) * 6 * s, tipY - Math.sin(headAngle - 0.5) * 6 * s);
    ctx.lineTo(tipX - Math.cos(headAngle + 0.5) * 6 * s, tipY - Math.sin(headAngle + 0.5) * 6 * s);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }

  // Ground shadow
  ctx.fillStyle = 'rgba(0, 0, 0, 0.34)';
  ctx.beginPath();
  ctx.ellipse(x, y + 1 * s, 7.5 * s, 3.2 * s, 0, 0, Math.PI * 2);
  ctx.fill();

  // Animated cyan spin ring when 360° Spin action is active!
  if (is360Spin) {
    ctx.save();
    ctx.strokeStyle = 'rgba(34, 211, 238, 0.85)';
    ctx.lineWidth = 2;
    ctx.setLineDash([5, 4]);
    ctx.lineDashOffset = -animTimeSec * 28;
    ctx.beginPath();
    ctx.ellipse(x, y, 11 * s, 5.2 * s, 0, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }

  const facingRight = Math.cos(visualAngle) >= 0 ? 1 : -1;

  // Rehearsal "Absent Hole" Mode: render dashed amber hole ring + faded ghost silhouette!
  if (p.isAbsent) {
    ctx.save();
    ctx.strokeStyle = '#f59e0b';
    ctx.fillStyle = 'rgba(245, 158, 11, 0.14)';
    ctx.lineWidth = 2;
    ctx.setLineDash([4, 3]);
    ctx.beginPath();
    ctx.ellipse(x, y, 11.5 * s, 5.5 * s, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.restore();
  }

  // Apply realistic kneeling stance if action === 'Kneel' (and dim if Absent Hole!)
  ctx.save();
  if (p.isAbsent) {
    ctx.globalAlpha = 0.28;
  }
  if (isKneel) {
    ctx.translate(x, y);
    ctx.scale(1.06, 0.7);
    ctx.translate(-x, -y);
  }

  // === PYWARE-GRADE 3D-LIT HUMAN MARCHER SPRITE (Replaces 2D Stickmen on 02 Stage!) ===
  const resolvedUniform: UniformColors = uniformColors ?? {
    jacket: uJacket,
    trousers: uTrousers,
    bib: uBib,
    plume: uPlume,
    flag: uFlag,
  };
  const baked3D = getBakedMarcherSprite(
    inst,
    resolvedUniform,
    p.facingAngle,
    Boolean(p.isStationary),
    vp.cameraAngle ?? 'front-press',
    vp.viewMode === 'top-down'
  );

  if (baked3D) {
    const drawSize = 46 * s;
    ctx.drawImage(baked3D, x - drawSize * 0.5, y - drawSize * 0.86, drawSize, drawSize);
    ctx.restore();
  } else if (cat === 'colorguard') {
    // Color Guard performer (sleek costume + tall waving flag or rifle!)
    // Legs
    ctx.strokeStyle = '#e2c2a2';
    ctx.lineWidth = 2.2 * s;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(x - 2.2 * s, y - 9 * s);
    ctx.lineTo(x - 3 * s, y);
    ctx.moveTo(x + 2.2 * s, y - 9 * s);
    ctx.lineTo(x + 3 * s, y);
    ctx.stroke();

    // Tunic / Dress
    ctx.fillStyle = '#f8fafc';
    ctx.beginPath();
    ctx.moveTo(x - 4 * s, y - 18 * s);
    ctx.lineTo(x + 4 * s, y - 18 * s);
    ctx.lineTo(x + 5.2 * s, y - 8.5 * s);
    ctx.lineTo(x - 5.2 * s, y - 8.5 * s);
    ctx.closePath();
    ctx.fill();

    // Accent sash
    ctx.fillStyle = color;
    ctx.fillRect(x - 3.6 * s, y - 17 * s, 7.2 * s, 3.5 * s);

    // Outstretched expressive arms
    ctx.strokeStyle = '#e2c2a2';
    ctx.lineWidth = 1.9 * s;
    ctx.beginPath();
    ctx.moveTo(x - 4 * s, y - 16.5 * s);
    ctx.lineTo(x - 9.5 * s, y - 15 * s);
    ctx.moveTo(x + 4 * s, y - 16.5 * s);
    ctx.lineTo(x + 9 * s, y - 18 * s);
    ctx.stroke();

    // Head
    ctx.fillStyle = '#e2c2a2';
    ctx.beginPath();
    ctx.arc(x, y - 21.5 * s, 3.1 * s, 0, Math.PI * 2);
    ctx.fill();

    if (instId === 'parade_banner') {
      // Wide Twin-Pole School / Fiesta Parade Banner!
      ctx.strokeStyle = '#fde047';
      ctx.lineWidth = 1.6 * s;
      ctx.beginPath();
      ctx.moveTo(x - 8 * s, y - 8 * s);
      ctx.lineTo(x - 8 * s, y - 32 * s);
      ctx.moveTo(x + 8 * s, y - 8 * s);
      ctx.lineTo(x + 8 * s, y - 32 * s);
      ctx.stroke();
      ctx.fillStyle = uFlag;
      ctx.strokeStyle = '#facc15';
      ctx.lineWidth = 1.4 * s;
      ctx.beginPath();
      ctx.roundRect(x - 8 * s, y - 31 * s, 16 * s, 10 * s, 1.5 * s);
      ctx.fill();
      ctx.stroke();
    } else if (instId === 'cg_rifle') {
      // Spinning Rifle / Sabre (tosses upward & spins when Flag Toss is active!)
      const tossLift = isFlagToss ? Math.abs(Math.sin(animTimeSec * 3.6)) * 22 * s : 0;
      ctx.save();
      ctx.translate(x, y - 19 * s - tossLift);
      if (isFlagToss) ctx.rotate(animTimeSec * 9);
      ctx.strokeStyle = '#f8fafc';
      ctx.lineWidth = 2.2 * s;
      ctx.beginPath();
      ctx.moveTo(-10 * s, -4 * s);
      ctx.lineTo(11 * s, 4 * s);
      ctx.stroke();
      ctx.restore();
    } else {
      // Tall Flag Pole + Billowing Silk Flag (visibly launches & spins in mid-air on Flag Toss!)
      const tossLift = isFlagToss ? Math.abs(Math.sin(animTimeSec * 3.4)) * 22 * s : 0;
      ctx.save();
      if (isFlagToss) {
        const pivotX = x - 8 * s * facingRight;
        const pivotY = y - 22 * s - tossLift;
        ctx.translate(pivotX, pivotY);
        ctx.rotate(animTimeSec * 7.5 * facingRight);
        ctx.translate(-pivotX, -(y - 22 * s));
      }
      const poleBaseX = x - 6 * s * facingRight;
      const poleBaseY = y - 10 * s;
      const poleTopX = x - 11 * s * facingRight;
      const poleTopY = y - 34 * s;
      ctx.strokeStyle = '#e4e4e7';
      ctx.lineWidth = 1.6 * s;
      ctx.beginPath();
      ctx.moveTo(poleBaseX, poleBaseY);
      ctx.lineTo(poleTopX, poleTopY);
      ctx.stroke();

      // Waving silk flag (uses customizable Guard Flag color!)
      ctx.fillStyle = uFlag;
      ctx.beginPath();
      ctx.moveTo(poleTopX, poleTopY);
      ctx.quadraticCurveTo(
        poleTopX - 9 * s * facingRight,
        poleTopY - 2 * s,
        poleTopX - 15 * s * facingRight,
        poleTopY + 3 * s
      );
      ctx.lineTo(poleTopX - 13 * s * facingRight, poleTopY + 11.5 * s);
      ctx.quadraticCurveTo(
        poleTopX - 6 * s * facingRight,
        poleTopY + 9 * s,
        poleTopX + 1.5 * s * facingRight,
        poleTopY + 10.5 * s
      );
      ctx.closePath();
      ctx.fill();

      // Flag stripe accent
      ctx.fillStyle = 'rgba(255,255,255,0.65)';
      ctx.beginPath();
      ctx.arc(poleTopX - 7 * s * facingRight, poleTopY + 5.5 * s, 2.2 * s, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
  } else if (cat === 'majorettes') {
    // Majorette / Baton Twirler
    ctx.strokeStyle = '#e2c2a2';
    ctx.lineWidth = 2.1 * s;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(x - 2 * s, y - 9 * s);
    ctx.lineTo(x - 2.6 * s, y);
    ctx.moveTo(x + 2 * s, y - 9 * s);
    ctx.lineTo(x + 2.6 * s, y);
    ctx.stroke();

    // Sparkling Magenta/White Majorette Costume
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.moveTo(x - 3.8 * s, y - 18 * s);
    ctx.lineTo(x + 3.8 * s, y - 18 * s);
    ctx.lineTo(x + 5 * s, y - 9 * s);
    ctx.lineTo(x - 5 * s, y - 9 * s);
    ctx.closePath();
    ctx.fill();

    // Outstretched arms + spinning silver baton
    ctx.strokeStyle = '#e2c2a2';
    ctx.lineWidth = 1.8 * s;
    ctx.beginPath();
    ctx.moveTo(x - 10 * s, y - 17 * s);
    ctx.lineTo(x + 10 * s, y - 17 * s);
    ctx.stroke();

    // Silver Baton (rapidly twirls with glowing halo when Baton Twirl is active!)
    ctx.save();
    const batonCx = x + 9.5 * s;
    const batonCy = y - 17.5 * s - (isBatonTwirl ? Math.abs(Math.sin(animTimeSec * 4)) * 10 * s : 0);
    ctx.translate(batonCx, batonCy);
    if (isBatonTwirl) {
      ctx.rotate(animTimeSec * 14);
      ctx.strokeStyle = 'rgba(244, 114, 182, 0.55)';
      ctx.lineWidth = 1.4 * s;
      ctx.beginPath();
      ctx.arc(0, 0, 7 * s, 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 1.8 * s;
    ctx.beginPath();
    ctx.moveTo(-3.5 * s, -6.5 * s);
    ctx.lineTo(3.5 * s, 6.5 * s);
    ctx.stroke();
    ctx.restore();

    // Head
    ctx.fillStyle = '#e2c2a2';
    ctx.beginPath();
    ctx.arc(x, y - 21.5 * s, 3 * s, 0, Math.PI * 2);
    ctx.fill();
  } else {
    // === UNIFORMED MARCHING BAND MUSICIAN / DRUMLINE / DRUM MAJOR / PROPS CREW ===
    const isCrew = cat === 'props_crew';
    const isDM = cat === 'leadership';

    // Marching trousers (customizable!)
    ctx.strokeStyle = uTrousers;
    ctx.lineWidth = 2.6 * s;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(x - 2.1 * s, y - 10.5 * s);
    ctx.lineTo(x - 2.4 * s, y - 0.5 * s);
    ctx.moveTo(x + 2.1 * s, y - 10.5 * s);
    ctx.lineTo(x + 2.4 * s, y - 0.5 * s);
    ctx.stroke();

    // Uniform Jacket (customizable!)
    ctx.fillStyle = isCrew ? '#1e293b' : uJacket;
    ctx.beginPath();
    ctx.roundRect(x - 4.4 * s, y - 19.5 * s, 8.8 * s, 9.8 * s, 2 * s);
    ctx.fill();

    // Chest bib + colored section sash
    if (isCrew) {
      // High-vis vest stripes for Props Crew
      ctx.fillStyle = '#94a3b8';
      ctx.fillRect(x - 3.6 * s, y - 18.5 * s, 7.2 * s, 7.5 * s);
      ctx.fillStyle = '#facc15';
      ctx.fillRect(x - 3.6 * s, y - 14 * s, 7.2 * s, 1.8 * s);
    } else {
      ctx.fillStyle = uBib;
      ctx.beginPath();
      ctx.moveTo(x - 3.2 * s, y - 19 * s);
      ctx.lineTo(x + 3.2 * s, y - 19 * s);
      ctx.lineTo(x + 2 * s, y - 12 * s);
      ctx.lineTo(x - 2 * s, y - 12 * s);
      ctx.closePath();
      ctx.fill();

      // Colored shoulder/sash accent so sections are instantly distinguishable
      ctx.strokeStyle = color;
      ctx.lineWidth = 2 * s;
      ctx.beginPath();
      ctx.moveTo(x - 3.6 * s, y - 18.8 * s);
      ctx.lineTo(x + 3.2 * s, y - 12.2 * s);
      ctx.stroke();
    }

    // Head
    ctx.fillStyle = '#e5c1a1';
    ctx.beginPath();
    ctx.arc(x, y - 22.3 * s, 2.9 * s, 0, Math.PI * 2);
    ctx.fill();

    // Marching Shako Hat + Tall Plume (customizable!)
    if (!isCrew) {
      ctx.fillStyle = isDM ? uBib : uJacket;
      ctx.fillRect(x - 2.9 * s, y - 26.8 * s, 5.8 * s, 3.6 * s);
      // Tall Plume
      ctx.fillStyle = isDM ? '#38bdf8' : uPlume;
      ctx.beginPath();
      ctx.ellipse(x, y - 30.2 * s, 1.5 * s, 3.6 * s, 0, 0, Math.PI * 2);
      ctx.fill();
    }

    // === HELD INSTRUMENTS ===
    if (instId === 'tuba') {
      // Iconic Big White/Gold Sousaphone Bell!
      ctx.strokeStyle = '#f8fafc';
      ctx.lineWidth = 2.6 * s;
      ctx.beginPath();
      ctx.arc(x - 1.5 * s, y - 21 * s, 5.2 * s, 0, Math.PI * 2);
      ctx.stroke();
      ctx.fillStyle = '#fbbf24';
      ctx.beginPath();
      ctx.arc(x - 1.5 * s, y - 21 * s, 2.2 * s, 0, Math.PI * 2);
      ctx.fill();
    } else if (cat === 'brass') {
      // Gold Brass Horn / Trumpet / Trombone (snaps upward with golden flash on Horns Up!)
      const bellY = isHornsUp ? y - 22.8 * s : y - 16.5 * s;
      ctx.strokeStyle = '#fbbf24';
      ctx.lineWidth = 2 * s;
      ctx.beginPath();
      ctx.moveTo(x, y - 17.5 * s);
      ctx.lineTo(x + 7.5 * s * facingRight, bellY);
      ctx.stroke();
      // Horn bell
      ctx.fillStyle = isHornsUp ? '#fef08a' : '#f59e0b';
      ctx.beginPath();
      ctx.arc(x + 8 * s * facingRight, bellY, isHornsUp ? 2.6 * s : 2 * s, 0, Math.PI * 2);
      ctx.fill();
      if (isHornsUp) {
        // Brass gleam burst!
        const pulse = 0.65 + 0.35 * Math.sin(animTimeSec * 8);
        ctx.strokeStyle = `rgba(254, 240, 138, ${pulse.toFixed(2)})`;
        ctx.lineWidth = 1.3 * s;
        ctx.beginPath();
        ctx.arc(x + 8.5 * s * facingRight, bellY, 4.8 * s, 0, Math.PI * 2);
        ctx.stroke();
      }
    } else if (cat === 'woodwinds') {
      if (instId === 'flute') {
        // Horizontal Silver Flute
        ctx.strokeStyle = '#e2e8f0';
        ctx.lineWidth = 1.6 * s;
        ctx.beginPath();
        ctx.moveTo(x - 2 * s, y - 19 * s);
        ctx.lineTo(x + 8.5 * s, y - 19.8 * s);
        ctx.stroke();
      } else if (instId === 'alto_sax' || instId === 'tenor_sax') {
        // Curved Gold Saxophone
        ctx.strokeStyle = '#facc15';
        ctx.lineWidth = 2 * s;
        ctx.beginPath();
        ctx.moveTo(x + 1 * s, y - 18 * s);
        ctx.quadraticCurveTo(x + 5 * s, y - 13 * s, x + 2.5 * s, y - 12 * s);
        ctx.stroke();
      } else {
        // Clarinet
        ctx.strokeStyle = '#0f172a';
        ctx.lineWidth = 1.8 * s;
        ctx.beginPath();
        ctx.moveTo(x, y - 19 * s);
        ctx.lineTo(x + 4 * s * facingRight, y - 13 * s);
        ctx.stroke();
      }
    } else if (cat === 'percussion') {
      if (instId === 'drumset') {
        // Stationary Back-Stage Drumset / Trap Kit (Kick Drum + Toms + Gold Cymbals!)
        // Kick drum center
        ctx.fillStyle = '#0f172a';
        ctx.strokeStyle = '#ef4444';
        ctx.lineWidth = 1.6 * s;
        ctx.beginPath();
        ctx.arc(x, y - 9.5 * s, 5.4 * s, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        // Twin brass cymbals on left & right stands
        ctx.fillStyle = '#facc15';
        ctx.beginPath();
        ctx.ellipse(x - 7.5 * s, y - 16.5 * s, 4.2 * s, 1.4 * s, -0.15, 0, Math.PI * 2);
        ctx.ellipse(x + 7.5 * s, y - 16.5 * s, 4.2 * s, 1.4 * s, 0.15, 0, Math.PI * 2);
        ctx.fill();
        // Rack toms
        ctx.fillStyle = '#f8fafc';
        ctx.strokeStyle = '#dc2626';
        ctx.lineWidth = 1.2 * s;
        ctx.beginPath();
        ctx.roundRect(x - 4.5 * s, y - 15.5 * s, 4 * s, 3 * s, 1 * s);
        ctx.roundRect(x + 0.5 * s, y - 15.5 * s, 4 * s, 3 * s, 1 * s);
        ctx.fill();
        ctx.stroke();
      } else if (instId === 'timpani') {
        // Twin Copper Concert Timpani Kettledrums
        ctx.fillStyle = '#d97706';
        ctx.strokeStyle = '#78350f';
        ctx.lineWidth = 1.2 * s;
        ctx.beginPath();
        ctx.arc(x - 5.2 * s, y - 9.5 * s, 4.2 * s, 0, Math.PI * 2);
        ctx.arc(x + 5.2 * s, y - 9.5 * s, 4.2 * s, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = '#fef3c7';
        ctx.beginPath();
        ctx.ellipse(x - 5.2 * s, y - 11.2 * s, 3.6 * s, 1.8 * s, 0, 0, Math.PI * 2);
        ctx.ellipse(x + 5.2 * s, y - 11.2 * s, 3.6 * s, 1.8 * s, 0, 0, Math.PI * 2);
        ctx.fill();
      } else if (
        instId === 'marimba' ||
        instId === 'table_lyre' ||
        instId === 'concert_glock' ||
        instId === 'synth_amp' ||
        instId === 'pit'
      ) {
        // Stationary Front Pit Marimba / Table Lyre / Concert Glockenspiel / Synthesizer Stand!
        const isMarimba = instId === 'marimba';
        const isSynth = instId === 'synth_amp';
        const frameW = isMarimba ? 17 * s : isSynth ? 16 * s : 14 * s;
        const barColor = isMarimba ? '#9f1239' : isSynth ? '#4c1d95' : '#0284c7';
        const keyColor = isMarimba ? '#fbbf24' : '#f8fafc';
        // Stand legs
        ctx.strokeStyle = '#334155';
        ctx.lineWidth = 1.6 * s;
        ctx.beginPath();
        ctx.moveTo(x - frameW * 0.42, y - 9 * s);
        ctx.lineTo(x - frameW * 0.46, y + 1 * s);
        ctx.moveTo(x + frameW * 0.42, y - 9 * s);
        ctx.lineTo(x + frameW * 0.46, y + 1 * s);
        ctx.stroke();
        // Resonator frame
        ctx.fillStyle = barColor;
        ctx.strokeStyle = '#0f172a';
        ctx.lineWidth = 1.1 * s;
        ctx.beginPath();
        ctx.roundRect(x - frameW / 2, y - 13 * s, frameW, 5.2 * s, 1.4 * s);
        ctx.fill();
        ctx.stroke();
        // Keyboard chime/wood bars across the table
        ctx.strokeStyle = keyColor;
        ctx.lineWidth = 1.1 * s;
        const barCount = isMarimba ? 6 : 5;
        for (let b = 0; b < barCount; b++) {
          const bx = x - frameW * 0.38 + (b / (barCount - 1)) * (frameW * 0.76);
          ctx.beginPath();
          ctx.moveTo(bx, y - 12.2 * s);
          ctx.lineTo(bx, y - 8.6 * s);
          ctx.stroke();
        }
      } else if (instId === 'bell_lyre') {
        // Iconic PH Drum & Lyre Corps Vertical Chrome Bell Lyre / Glockenspiel!
        ctx.strokeStyle = '#e2e8f0';
        ctx.lineWidth = 1.6 * s;
        ctx.beginPath();
        ctx.moveTo(x + 4.5 * s, y - 10 * s);
        ctx.lineTo(x + 4.5 * s, y - 28 * s);
        ctx.stroke();
        // Lyre silver bell bars
        ctx.fillStyle = '#38bdf8';
        ctx.strokeStyle = '#f8fafc';
        ctx.lineWidth = 1.3 * s;
        ctx.beginPath();
        ctx.roundRect(x + 1.5 * s, y - 27 * s, 6.5 * s, 12 * s, 2 * s);
        ctx.fill();
        ctx.stroke();
        // Horizontal metal chime bars
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 1 * s;
        for (let b = 0; b < 4; b++) {
          ctx.beginPath();
          ctx.moveTo(x + 2.5 * s, y - 24.5 * s + b * 2.5 * s);
          ctx.lineTo(x + 7 * s, y - 24.5 * s + b * 2.5 * s);
          ctx.stroke();
        }
      } else if (instId === 'bass_drum' || instId === 'bombo') {
        // Big Vertical Marching Bass Drum / PH Bombo
        ctx.fillStyle = '#f8fafc';
        ctx.strokeStyle = color;
        ctx.lineWidth = 1.8 * s;
        ctx.beginPath();
        ctx.ellipse(x + 2 * s, y - 14.5 * s, 5 * s, 5.8 * s, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      } else {
        // Snare / Tenor Drum strapped in front
        ctx.fillStyle = '#f8fafc';
        ctx.strokeStyle = color;
        ctx.lineWidth = 1.6 * s;
        ctx.beginPath();
        ctx.roundRect(x - 5.2 * s, y - 15.5 * s, 10.4 * s, 4.8 * s, 1.5 * s);
        ctx.fill();
        ctx.stroke();
      }
    } else if (isDM) {
      // Drum Major Mace
      ctx.strokeStyle = '#facc15';
      ctx.lineWidth = 1.8 * s;
      ctx.beginPath();
      ctx.moveTo(x + 5.5 * s, y - 28 * s);
      ctx.lineTo(x + 5.5 * s, y - 6 * s);
      ctx.stroke();
      ctx.fillStyle = '#fbbf24';
      ctx.beginPath();
      ctx.arc(x + 5.5 * s, y - 28.5 * s, 2.2 * s, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  // Close kneel transform scope (only if 2D fallback branch ran)
  if (!baked3D) {
    ctx.restore();
  }

  // === FLOATING AVATAR BUBBLE (always visibly distinct in Avatars mode!) ===
  if (displayMode === 'avatar') {
    const r = Math.max(9.5, 11.5 * s);
    const ay = y - 39 * s;

    // Small pointer pin connecting bubble to performer
    ctx.fillStyle = isSelected ? '#ffffff' : color;
    ctx.beginPath();
    ctx.moveTo(x - 3.5, ay + r - 1);
    ctx.lineTo(x + 3.5, ay + r - 1);
    ctx.lineTo(x, ay + r + 5);
    ctx.closePath();
    ctx.fill();

    if (avatarImg && avatarImg.complete) {
      ctx.save();
      ctx.beginPath();
      ctx.arc(x, ay, r, 0, Math.PI * 2);
      ctx.clip();
      ctx.drawImage(avatarImg, x - r, ay - r, r * 2, r * 2);
      ctx.restore();
    } else {
      // Stylish colored initials badge when no photo uploaded yet
      ctx.fillStyle = '#18181b';
      ctx.beginPath();
      ctx.arc(x, ay, r, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = '#ffffff';
      ctx.font = `800 ${Math.max(7.5, r * 0.72)}px ui-monospace, SFMono-Regular, monospace`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      const initials = p.name
        ? p.name
            .split(' ')
            .map((w) => w[0])
            .join('')
            .slice(0, 2)
            .toUpperCase()
        : p.code.replace('-', '').slice(0, 3);
      ctx.fillText(initials, x, ay + 0.5);
    }

    ctx.beginPath();
    ctx.arc(x, ay, r, 0, Math.PI * 2);
    ctx.strokeStyle = isSelected ? '#ffffff' : color;
    ctx.lineWidth = 2.4;
    ctx.stroke();
  }

  // === CLEAN FLOATING LABELS FOR CODES & NAMES MODES (scales smoothly bigger when zoomed in!) ===
  if (displayMode === 'code' || displayMode === 'name' || (displayMode === 'avatar' && p.name)) {
    const baseText =
      displayMode === 'code'
        ? p.code
        : p.name
          ? p.name
          : p.code;
    const text = p.isStationary ? `🔒 ${baseText}` : baseText;
    const isFallbackCode = displayMode === 'name' && !p.name;
    const fontPx = Math.max(8.5, Math.min(22, 9.5 * s));
    const pillH = fontPx + 4.5;
    ctx.font = `700 ${fontPx}px ui-monospace, SFMono-Regular, monospace`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    const tw = ctx.measureText(text).width + Math.max(9, fontPx * 0.9);
    const ly = y + 3.5 * s;
    ctx.fillStyle = isSelected
      ? color
      : p.isStationary
        ? 'rgba(6, 182, 212, 0.92)'
        : isFallbackCode
          ? 'rgba(15, 23, 42, 0.58)'
          : 'rgba(15, 23, 42, 0.86)';
    ctx.beginPath();
    ctx.roundRect(x - tw / 2, ly, tw, pillH, Math.max(5, pillH * 0.35));
    ctx.fill();
    ctx.fillStyle = p.isStationary && !isSelected ? '#09090b' : '#ffffff';
    ctx.fillText(text, x, ly + pillH / 2 + 0.5);
  }
}

/**
 * Draws a rich stadium / arena radial spotlight backdrop around the venue surface.
 */
export function drawArenaBackdrop(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  outsideBg: string
) {
  ctx.fillStyle = outsideBg;
  ctx.fillRect(0, 0, width, height);

  // Subtle stadium overhead spotlight glow
  const grad = ctx.createRadialGradient(
    width / 2,
    height * 0.45,
    Math.min(width, height) * 0.08,
    width / 2,
    height * 0.5,
    Math.max(width, height) * 0.72
  );
  grad.addColorStop(0, 'rgba(255, 255, 255, 0.10)');
  grad.addColorStop(0.55, 'rgba(255, 255, 255, 0.02)');
  grad.addColorStop(1, 'rgba(0, 0, 0, 0.38)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, width, height);
}

/**
 * Draws the user's drawn Snake / Follow-the-Leader curve with glowing guide line & start/end markers.
 */
export function drawSnakePathOverlay(
  ctx: CanvasRenderingContext2D,
  path: Array<{ x: number; y: number }>,
  vp: ViewportTransform
) {
  if (path.length < 2) return;
  const pts = path.map((pt) => projectPoint(pt.x, pt.y, vp));

  ctx.save();
  // Soft glow underneath
  ctx.strokeStyle = 'rgba(250, 204, 21, 0.35)';
  ctx.lineWidth = 8;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.beginPath();
  ctx.moveTo(pts[0].sx, pts[0].sy);
  for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i].sx, pts[i].sy);
  ctx.stroke();

  // Crisp dashed centerline
  ctx.strokeStyle = '#fde047';
  ctx.lineWidth = 2.6;
  ctx.setLineDash([8, 6]);
  ctx.beginPath();
  ctx.moveTo(pts[0].sx, pts[0].sy);
  for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i].sx, pts[i].sy);
  ctx.stroke();
  ctx.setLineDash([]);

  // Start & End pins
  const first = pts[0];
  const last = pts[pts.length - 1];
  ctx.fillStyle = '#22c55e';
  ctx.strokeStyle = '#ffffff';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(first.sx, first.sy, 5.5, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = '#f59e0b';
  ctx.beginPath();
  ctx.arc(last.sx, last.sy, 5.5, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  ctx.restore();
}

/**
 * Draws glowing red warning rings under colliding performers.
 */
export function drawCollisionRings(
  ctx: CanvasRenderingContext2D,
  performers: Performer[],
  collidingIds: Set<string>,
  vp: ViewportTransform
) {
  if (collidingIds.size === 0) return;
  ctx.save();
  for (const p of performers) {
    if (!collidingIds.has(p.id)) continue;
    const pt = projectPoint(p.x, p.y, vp);
    const rx = Math.max(11, pt.scale * 1.45);
    const ry = vp.viewMode === 'stadium-25d' ? rx * 0.52 : rx;
    ctx.beginPath();
    ctx.ellipse(pt.sx, pt.sy, rx, ry, 0, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(239, 68, 68, 0.28)';
    ctx.fill();
    ctx.strokeStyle = '#ef4444';
    ctx.lineWidth = 2;
    ctx.stroke();
  }
  ctx.restore();
}

/**
 * Draws glowing dotted march trails while performers animate smoothly into a new formation.
 */
export function drawTransitionTrails(
  ctx: CanvasRenderingContext2D,
  fromPositions: Map<string, { x: number; y: number }>,
  currentPerformers: Performer[],
  vp: ViewportTransform,
  alpha: number
) {
  if (alpha <= 0.02) return;
  ctx.save();
  ctx.strokeStyle = `rgba(255, 255, 255, ${(alpha * 0.45).toFixed(2)})`;
  ctx.lineWidth = 1.4;
  ctx.setLineDash([4, 4]);
  ctx.beginPath();
  for (const p of currentPerformers) {
    const start = fromPositions.get(p.id);
    if (!start) continue;
    const a = projectPoint(start.x, start.y, vp);
    const b = projectPoint(p.x, p.y, vp);
    ctx.moveTo(a.sx, a.sy);
    ctx.lineTo(b.sx, b.sy);
  }
  ctx.stroke();
  ctx.restore();
}

/**
 * Draws a subtle amber pill above any performer who has a captured Choreography Action/Cue
 * (e.g., "Horns Up", "Flag Toss"), optional Sync Status rings (Green = Moved, Amber = Waiting),
 * and crisp mini green ✓ ("Done") / amber dot ("Waiting") status markers on Set 2+.
 */
export function drawSyncAndActionBadges(
  ctx: CanvasRenderingContext2D,
  performers: Performer[],
  movedIds: Set<string>,
  showSyncRings: boolean,
  vp: ViewportTransform,
  showDoneMarkers = false
) {
  ctx.save();
  // Prevent 52-pill flooding: if 6+ marchers share the exact same action (e.g. full-band "Salute Right"),
  // group it into ONE clean floating cue pill at the group centroid instead of hiding every head!
  const actionGroups = new Map<string, { sumX: number; minY: number; count: number }>();
  for (const p of performers) {
    if (!p.currentAction) continue;
    const pt = projectPoint(p.x, p.y, vp);
    const g = actionGroups.get(p.currentAction);
    if (g) {
      g.sumX += pt.sx;
      g.minY = Math.min(g.minY, pt.sy - Math.max(36, pt.scale * 3.8));
      g.count += 1;
    } else {
      actionGroups.set(p.currentAction, {
        sumX: pt.sx,
        minY: pt.sy - Math.max(36, pt.scale * 3.8),
        count: 1,
      });
    }
  }
  const bulkActions = new Set<string>();
  for (const [act, g] of actionGroups.entries()) {
    if (g.count >= 6) bulkActions.add(act);
  }

  for (const p of performers) {
    const pt = projectPoint(p.x, p.y, vp);
    const moved = movedIds.has(p.id);

    if (showSyncRings) {
      const rx = Math.max(10, pt.scale * 1.25);
      const ry = vp.viewMode === 'stadium-25d' ? rx * 0.5 : rx;
      ctx.beginPath();
      ctx.ellipse(pt.sx, pt.sy, rx, ry, 0, 0, Math.PI * 2);
      ctx.strokeStyle = moved ? '#10b981' : '#f59e0b';
      ctx.lineWidth = 2.2;
      ctx.stroke();
    }

    // Clean OpenMarch/Pyware-style ground status ring (never covers the marcher's head or uniform!)
    if (showDoneMarkers) {
      const rx = Math.max(8.5, pt.scale * 1.05);
      const ry = vp.viewMode === 'stadium-25d' ? rx * 0.45 : rx;
      ctx.beginPath();
      ctx.ellipse(pt.sx, pt.sy + 1, rx, ry, 0, 0, Math.PI * 2);
      ctx.strokeStyle = moved ? 'rgba(16, 185, 129, 0.78)' : 'rgba(245, 158, 11, 0.85)';
      ctx.lineWidth = moved ? 1.8 : 2.1;
      if (!moved) ctx.setLineDash([4, 3]);
      ctx.stroke();
      ctx.setLineDash([]);
    }

    const timingBadge = p.isAbsent
      ? { text: 'HOLE', bg: '#f59e0b', fg: '#09090b' }
      : p.currentTiming?.skipSet
      ? { text: 'SKIP →', bg: '#8b5cf6', fg: '#ffffff' }
      : (p.currentTiming?.loopCount ?? 1) > 1
      ? { text: `↻ ${p.currentTiming!.loopCount}x`, bg: '#06b6d4', fg: '#09090b' }
      : p.currentTiming?.lockHornFacing
      ? { text: 'SLIDE', bg: '#14b8a6', fg: '#09090b' }
      : p.currentAction && !bulkActions.has(p.currentAction)
      ? { text: p.currentAction, bg: '#f59e0b', fg: '#09090b' }
      : null;

    if (timingBadge) {
      ctx.font = '800 8.5px ui-monospace, SFMono-Regular, monospace';
      const tw = ctx.measureText(timingBadge.text).width + 10;
      const bx = pt.sx - tw / 2;
      const by = pt.sy - Math.max(36, pt.scale * 3.8);
      ctx.fillStyle = timingBadge.bg;
      ctx.beginPath();
      ctx.roundRect(bx, by, tw, 14, 5);
      ctx.fill();
      ctx.fillStyle = timingBadge.fg;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(timingBadge.text, pt.sx, by + 7.5);
    }
  }

  // Draw ONE crisp grouped banner per bulk action (e.g., "SALUTE RIGHT · 48 MARCHERS")
  let bannerIdx = 0;
  for (const act of bulkActions) {
    const g = actionGroups.get(act);
    if (!g) continue;
    const label = `${act.toUpperCase()} · ${g.count} MARCHERS`;
    ctx.font = '800 9.5px ui-monospace, SFMono-Regular, monospace';
    const tw = ctx.measureText(label).width + 16;
    const cx = Math.max(tw / 2 + 12, Math.min(vp.width - tw / 2 - 12, g.sumX / g.count));
    const by = Math.max(54 + bannerIdx * 22, g.minY - 12 - bannerIdx * 20);
    ctx.fillStyle = '#09090b';
    ctx.beginPath();
    ctx.roundRect(cx - tw / 2, by, tw, 18, 6);
    ctx.fill();
    ctx.strokeStyle = '#f59e0b';
    ctx.lineWidth = 1.4;
    ctx.stroke();
    ctx.fillStyle = '#fbbf24';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(label, cx, by + 9.5);
    bannerIdx++;
  }
  ctx.restore();
}

/**
 * Draws animated marching movement arrows on the turf beneath selected performers
 * showing how they travel from their previous Set spot to their current spot.
 * - Systematic 90° mode draws crisp straight orthogonal legs + pivot corner dot.
 * - Direct/Abstract/Arc modes draw smooth flowing chevrons along their travel vector.
 */
export function drawSelectedMovementArrows(
  ctx: CanvasRenderingContext2D,
  selectedPerformers: Performer[],
  lastSetMap: Map<string, { x: number; y: number }>,
  vp: ViewportTransform,
  elapsedSec: number
) {
  if (selectedPerformers.length === 0) return;

  const drawSegmentWithAnimatedChevrons = (
    p1: ProjectedPoint,
    p2: ProjectedPoint,
    color: string
  ) => {
    const dx = p2.sx - p1.sx;
    const dy = p2.sy - p1.sy;
    const len = Math.hypot(dx, dy);
    if (len < 6) return;

    const angle = Math.atan2(dy, dx);

    // Base glowing path line
    ctx.strokeStyle = color + '66';
    ctx.lineWidth = 4;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(p1.sx, p1.sy);
    ctx.lineTo(p2.sx, p2.sy);
    ctx.stroke();

    // Animated flowing chevrons sliding along the segment!
    const spacing = 18;
    const flowOffset = (elapsedSec * 28) % spacing;
    ctx.strokeStyle = color;
    ctx.lineWidth = 2.2;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';

    for (let d = flowOffset; d < len - 4; d += spacing) {
      const f = d / len;
      const cx = p1.sx + dx * f;
      const cy = p1.sy + dy * f;
      ctx.save();
      ctx.translate(cx, cy);
      ctx.rotate(angle);
      ctx.beginPath();
      ctx.moveTo(-4, -4);
      ctx.lineTo(2, 0);
      ctx.lineTo(-4, 4);
      ctx.stroke();
      ctx.restore();
    }
  };

  const styleColor = (style?: string) => {
    if (style === 'systematic') return '#38bdf8'; // Sky blue for snapped 90° lines
    if (style === 'arc') return '#c084fc';        // Purple for curved arc
    if (style === 'snake') return '#34d399';      // Emerald for snake
    if (style === 'ripple') return '#fb923c';     // Orange for ripple
    if (style === 'pinwheel') return '#f472b6';   // Pink for pinwheel
    return '#facc15';                             // Gold for direct/diagonal straight
  };

  const drawLeg = (
    from: { x: number; y: number },
    to: { x: number; y: number },
    style?: string,
    systematicOrder?: 'y-first' | 'x-first'
  ) => {
    const dist = Math.hypot(to.x - from.x, to.y - from.y);
    if (dist < 0.35) return;
    const isSystematic = style === 'systematic';
    const color = styleColor(style);
    const startPt = projectPoint(from.x, from.y, vp);
    const endPt = projectPoint(to.x, to.y, vp);

    if (isSystematic && Math.abs(to.x - from.x) > 0.5 && Math.abs(to.y - from.y) > 0.5) {
      // Crisp 90° L-step orthogonal march:
      // 'x-first' = Sideways (Left/Right) first -> pivot corner -> Forward/Backward!
      // 'y-first' = Forward/Backward first -> pivot corner -> Sideways (Left/Right)!
      const cornerPt =
        systematicOrder === 'x-first'
          ? projectPoint(to.x, from.y, vp)
          : projectPoint(from.x, to.y, vp);
      drawSegmentWithAnimatedChevrons(startPt, cornerPt, color);
      drawSegmentWithAnimatedChevrons(cornerPt, endPt, color);

      // Corner pivot dot
      ctx.fillStyle = '#ffffff';
      ctx.strokeStyle = color;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(cornerPt.sx, cornerPt.sy, 3.6, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    } else {
      drawSegmentWithAnimatedChevrons(startPt, endPt, color);
    }
  };

  ctx.save();
  for (const p of selectedPerformers) {
    const prev = lastSetMap.get(p.id);
    if (!prev) continue;
    const waypoints = p.currentWaypoints ?? [];
    const directDist = Math.hypot(p.x - prev.x, p.y - prev.y);
    if (directDist < 0.4 && waypoints.length === 0) continue;

    // Ghost start marker ring at previous Set spot
    const firstLegColor = styleColor(
      waypoints.length > 0 ? waypoints[0].moveStyle : p.currentMoveStyle
    );
    const startPt = projectPoint(prev.x, prev.y, vp);
    ctx.fillStyle = firstLegColor + '33';
    ctx.strokeStyle = firstLegColor;
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.arc(startPt.sx, startPt.sy, 4.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // Draw every recorded leg in sequence: Start -> WP1 -> WP2 -> ... -> Final
    let cur = { x: prev.x, y: prev.y };
    waypoints.forEach((wp, idx) => {
      drawLeg(cur, wp, wp.moveStyle, wp.systematicOrder);
      cur = wp;

      // Numbered Waypoint badge (1, 2, 3...) at each pinned stop!
      const wpPt = projectPoint(wp.x, wp.y, vp);
      const wpColor = styleColor(wp.moveStyle);
      ctx.fillStyle = '#09090b';
      ctx.strokeStyle = wpColor;
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.arc(wpPt.sx, wpPt.sy, 7.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = '#ffffff';
      ctx.font = '800 9px ui-monospace, SFMono-Regular, monospace';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(String(idx + 1), wpPt.sx, wpPt.sy + 0.5);
    });

    // Final leg from last waypoint (or Start) to performer's current position
    drawLeg(cur, p, p.currentMoveStyle, p.currentTiming?.systematicOrder);
  }
  ctx.restore();
}

/**
 * Draws the live connected Head-to-Tail Snake Chain on the turf with a glowing emerald
 * "HEAD · DRAG ME" pill on the leader and "TAIL" pill on the end performer.
 */
export function drawSnakeChainOverlay(
  ctx: CanvasRenderingContext2D,
  chainIds: string[],
  performers: Performer[],
  filesWide: number,
  vp: ViewportTransform
) {
  if (chainIds.length < 2) return;
  const perfMap = new Map(performers.map((p) => [p.id, p]));
  const width = Math.max(1, Math.min(4, Math.round(filesWide)));

  // Build rank spine centers
  const spinePts: ProjectedPoint[] = [];
  for (let i = 0; i < chainIds.length; i += width) {
    let sx = 0;
    let sy = 0;
    let cnt = 0;
    for (let j = 0; j < width && i + j < chainIds.length; j++) {
      const p = perfMap.get(chainIds[i + j]);
      if (p) {
        sx += p.x;
        sy += p.y;
        cnt++;
      }
    }
    if (cnt > 0) {
      spinePts.push(projectPoint(sx / cnt, sy / cnt, vp));
    }
  }
  if (spinePts.length < 2) return;

  ctx.save();
  // Glowing golden spine connecting Head -> Tail
  ctx.strokeStyle = 'rgba(250, 204, 21, 0.35)';
  ctx.lineWidth = Math.max(7, width * 5);
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.beginPath();
  ctx.moveTo(spinePts[0].sx, spinePts[0].sy);
  for (let i = 1; i < spinePts.length; i++) ctx.lineTo(spinePts[i].sx, spinePts[i].sy);
  ctx.stroke();

  ctx.strokeStyle = '#fde047';
  ctx.lineWidth = 2.6;
  ctx.setLineDash([6, 4]);
  ctx.beginPath();
  ctx.moveTo(spinePts[0].sx, spinePts[0].sy);
  for (let i = 1; i < spinePts.length; i++) ctx.lineTo(spinePts[i].sx, spinePts[i].sy);
  ctx.stroke();
  ctx.setLineDash([]);

  // Pulsing emerald HEAD ring + "HEAD · DRAG ME" pill
  const head = spinePts[0];
  ctx.beginPath();
  ctx.ellipse(head.sx, head.sy, 16, 8, 0, 0, Math.PI * 2);
  ctx.fillStyle = 'rgba(16, 185, 129, 0.35)';
  ctx.fill();
  ctx.strokeStyle = '#10b981';
  ctx.lineWidth = 2.6;
  ctx.stroke();

  const headLabel = 'HEAD · DRAG ME';
  ctx.font = '800 9.5px ui-monospace, SFMono-Regular, monospace';
  const htw = ctx.measureText(headLabel).width + 12;
  ctx.fillStyle = '#10b981';
  ctx.beginPath();
  ctx.roundRect(head.sx - htw / 2, head.sy - 46, htw, 16, 8);
  ctx.fill();
  ctx.fillStyle = '#ffffff';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(headLabel, head.sx, head.sy - 38);

  // Amber TAIL badge
  const tail = spinePts[spinePts.length - 1];
  const tailLabel = 'TAIL';
  const ttw = ctx.measureText(tailLabel).width + 10;
  ctx.fillStyle = '#f59e0b';
  ctx.beginPath();
  ctx.roundRect(tail.sx - ttw / 2, tail.sy + 12, ttw, 15, 7);
  ctx.fill();
  ctx.fillStyle = '#09090b';
  ctx.fillText(tailLabel, tail.sx, tail.sy + 19.5);

  ctx.restore();
}

/**
 * Draws a high-contrast neon cyan + white preview beam, ground rings, and count badge
 * ON TOP of performers whenever hovering a Select Line (Row / Col) choice!
 */
export function drawHoverPreviewLine(
  ctx: CanvasRenderingContext2D,
  previewIds: string[],
  performers: Performer[],
  vp: ViewportTransform,
  elapsedSec = 0
) {
  if (previewIds.length === 0) return;
  const perfMap = new Map(performers.map((p) => [p.id, p]));
  const matched = previewIds
    .map((id) => perfMap.get(id))
    .filter((p): p is Performer => Boolean(p));
  const pts = matched.map((p) => projectPoint(p.x, p.y, vp));

  if (pts.length === 0) return;

  ctx.save();
  // Animated glowing energy beam connecting the hovered Row / Column
  if (pts.length >= 2) {
    const beamGrad = ctx.createLinearGradient(
      pts[0].sx,
      pts[0].sy,
      pts[pts.length - 1].sx,
      pts[pts.length - 1].sy
    );
    beamGrad.addColorStop(0, 'rgba(229, 72, 43, 0.72)');
    beamGrad.addColorStop(0.5, 'rgba(56, 189, 248, 0.78)');
    beamGrad.addColorStop(1, 'rgba(16, 185, 129, 0.78)');

    ctx.strokeStyle = beamGrad;
    ctx.lineWidth = 9;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.beginPath();
    ctx.moveTo(pts[0].sx, pts[0].sy);
    for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i].sx, pts[i].sy);
    ctx.stroke();

    // Smooth flowing light dashes gliding along the row/column!
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.92)';
    ctx.lineWidth = 2.4;
    ctx.setLineDash([8, 8]);
    ctx.lineDashOffset = -elapsedSec * 46;
    ctx.beginPath();
    ctx.moveTo(pts[0].sx, pts[0].sy);
    for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i].sx, pts[i].sy);
    ctx.stroke();
    ctx.setLineDash([]);
  }

  // Cascading animated ripple wave + crisp order numbers (1, 2, 3...) along the hovered line!
  for (let i = 0; i < pts.length; i++) {
    const pt = pts[i];
    const wave = 0.5 + 0.5 * Math.sin(elapsedSec * 5.2 - i * 0.55);
    const rx = Math.max(12, pt.scale * 1.45) * (0.94 + wave * 0.22);
    const ry = vp.viewMode === 'stadium-25d' ? rx * 0.5 : rx;

    // Outer expanding sonar ripple
    const rippleT = ((elapsedSec * 1.35 - i * 0.14) % 1 + 1) % 1;
    const rippleRx = rx * (1 + rippleT * 0.65);
    const rippleRy = ry * (1 + rippleT * 0.65);
    ctx.beginPath();
    ctx.ellipse(pt.sx, pt.sy, rippleRx, rippleRy, 0, 0, Math.PI * 2);
    ctx.strokeStyle = `rgba(56, 189, 248, ${((1 - rippleT) * 0.65).toFixed(2)})`;
    ctx.lineWidth = 1.8;
    ctx.stroke();

    // Core luminous ring
    ctx.beginPath();
    ctx.ellipse(pt.sx, pt.sy, rx, ry, 0, 0, Math.PI * 2);
    ctx.fillStyle = i === 0 ? 'rgba(229, 72, 43, 0.32)' : 'rgba(34, 211, 238, 0.28)';
    ctx.fill();
    ctx.strokeStyle = i === 0 ? '#f06449' : '#38bdf8';
    ctx.lineWidth = 2.6;
    ctx.stroke();

    // Crisp sequence number badge (1, 2, 3...)
    const bx = pt.sx;
    const by = pt.sy - Math.max(22, pt.scale * 2.2);
    ctx.fillStyle = i === 0 ? '#e5482b' : '#0284c7';
    ctx.beginPath();
    ctx.arc(bx, by, 7.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 1.2;
    ctx.stroke();
    ctx.fillStyle = '#ffffff';
    ctx.font = '800 8.5px "JetBrains Mono", ui-monospace, monospace';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(String(i + 1), bx, by + 0.5);
  }

  // Clear floating "START → END (N PLAYERS)" badge above the end player
  const first = matched[0];
  const last = matched[matched.length - 1];
  const endPt = pts[pts.length - 1];
  const label =
    matched.length > 1
      ? `${first.code} → ${last.code} (${matched.length} PLAYERS)`
      : `${first.code} (1 PLAYER)`;
  ctx.font = '800 10.5px ui-monospace, SFMono-Regular, monospace';
  const tw = ctx.measureText(label).width + 16;
  ctx.fillStyle = '#06b6d4';
  ctx.strokeStyle = '#ffffff';
  ctx.lineWidth = 1.8;
  ctx.beginPath();
  ctx.roundRect(endPt.sx - tw / 2, endPt.sy - 50, tw, 20, 10);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = '#09090b';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(label, endPt.sx, endPt.sy - 40);

  ctx.restore();
}

/**
 * Draws translucent Ghost Onion-Skin silhouettes of a neighboring Set (Previous or Next)
 * plus subtle dotted connectors to each player's current spot for easy visual alignment!
 */
export function drawGhostOnionSkin(
  ctx: CanvasRenderingContext2D,
  ghostPerformers: Array<{ id: string; x: number; y: number }>,
  currentPerformers: Performer[],
  color: string,
  vp: ViewportTransform
) {
  if (ghostPerformers.length === 0) return;
  const curMap = new Map(currentPerformers.map((p) => [p.id, p]));

  ctx.save();
  for (const g of ghostPerformers) {
    const cur = curMap.get(g.id);
    const gpt = projectPoint(g.x, g.y, vp);

    if (cur && Math.hypot(cur.x - g.x, cur.y - g.y) > 0.4) {
      const cpt = projectPoint(cur.x, cur.y, vp);
      ctx.strokeStyle = color;
      ctx.globalAlpha = 0.35;
      ctx.lineWidth = 1.4;
      ctx.setLineDash([4, 4]);
      ctx.beginPath();
      ctx.moveTo(gpt.sx, gpt.sy);
      ctx.lineTo(cpt.sx, cpt.sy);
      ctx.stroke();
      ctx.setLineDash([]);
    }

    // Translucent ghost silhouette (ground ring + soft standing figure outline)
    const s = Math.max(0.55, Math.min(1.4, gpt.scale / 9.5));
    ctx.globalAlpha = 0.42;
    ctx.fillStyle = color;
    ctx.strokeStyle = color;
    ctx.lineWidth = 1.4;

    ctx.beginPath();
    ctx.ellipse(gpt.sx, gpt.sy, 8 * s, 3.8 * s, 0, 0, Math.PI * 2);
    ctx.stroke();

    // Minimal ghost body + head silhouette
    ctx.beginPath();
    ctx.roundRect(gpt.sx - 3.6 * s, gpt.sy - 17 * s, 7.2 * s, 11 * s, 2 * s);
    ctx.fill();
    ctx.beginPath();
    ctx.arc(gpt.sx, gpt.sy - 20.5 * s, 2.7 * s, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

export interface SelectionTransformBox {
  minX: number;
  maxX: number;
  minY: number;
  maxY: number;
  centerX: number;
  centerY: number;
  fieldCenterX: number;
  fieldCenterY: number;
  rotateHandle: { x: number; y: number };
  corners: Array<{ id: 'nw' | 'ne' | 'sw' | 'se'; x: number; y: number }>;
}

/**
 * Computes screen-space Figma/Canva-style bounding box + Rotate & Corner Stretch handles
 * for any 2+ selected performers!
 */
export function computeSelectionTransformBox(
  selectedPerformers: Performer[],
  vp: ViewportTransform
): SelectionTransformBox | null {
  if (selectedPerformers.length < 2) return null;

  let minX = Infinity;
  let maxX = -Infinity;
  let minY = Infinity;
  let maxY = -Infinity;
  let sumFX = 0;
  let sumFY = 0;

  for (const p of selectedPerformers) {
    const pt = projectPoint(p.x, p.y, vp);
    if (pt.sx < minX) minX = pt.sx;
    if (pt.sx > maxX) maxX = pt.sx;
    if (pt.sy < minY) minY = pt.sy;
    if (pt.sy > maxY) maxY = pt.sy;
    sumFX += p.x;
    sumFY += p.y;
  }

  const padX = 18;
  const padTop = 34;
  const padBot = 14;
  minX -= padX;
  maxX += padX;
  minY -= padTop;
  maxY += padBot;

  const centerX = (minX + maxX) / 2;
  const centerY = (minY + maxY) / 2;

  return {
    minX,
    maxX,
    minY,
    maxY,
    centerX,
    centerY,
    fieldCenterX: sumFX / selectedPerformers.length,
    fieldCenterY: sumFY / selectedPerformers.length,
    rotateHandle: { x: centerX, y: minY - 24 },
    corners: [
      { id: 'nw', x: minX, y: minY },
      { id: 'ne', x: maxX, y: minY },
      { id: 'sw', x: minX, y: maxY },
      { id: 'se', x: maxX, y: maxY },
    ],
  };
}

/**
 * Renders a sleek, box-free 3D-native group selection indicator:
 * - Warm Brass Vermilion luminous ground rings under every selected performer
 * - Subtle translucent turf tether linking the group along the grass (ZERO clunky 2D box!)
 * - Minimal floating `↻` Rotate knob + discreet corner stretch pips for instant rotation/spacing!
 */
export function drawSelectionTransformBox(
  ctx: CanvasRenderingContext2D,
  box: SelectionTransformBox,
  liveReadout?: string | null,
  selectedPerformers?: Performer[],
  vp?: ViewportTransform
) {
  ctx.save();

  // 1. Sleek ground-level luminous selection rings + subtle turf tether (NO ugly dashed box!)
  if (selectedPerformers && vp && selectedPerformers.length > 0) {
    const pts = selectedPerformers.map((p) => projectPoint(p.x, p.y, vp));

    if (pts.length >= 2) {
      ctx.strokeStyle = 'rgba(240, 100, 73, 0.42)';
      ctx.lineWidth = 2.2;
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      ctx.beginPath();
      ctx.moveTo(pts[0].sx, pts[0].sy);
      for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i].sx, pts[i].sy);
      ctx.stroke();
    }

    for (const pt of pts) {
      const rx = Math.max(11, pt.scale * 1.25);
      const ry = vp.viewMode === 'stadium-25d' ? rx * 0.48 : rx;
      ctx.beginPath();
      ctx.ellipse(pt.sx, pt.sy, rx, ry, 0, 0, Math.PI * 2);
      ctx.fillStyle = 'rgba(240, 100, 73, 0.22)';
      ctx.fill();
      ctx.strokeStyle = '#f06449';
      ctx.lineWidth = 2.2;
      ctx.stroke();
    }
  }

  // 2. Minimal floating Rotate Handle (↻) cleanly above the group (no stem line, no box!)
  ctx.fillStyle = 'rgba(17, 19, 23, 0.88)';
  ctx.strokeStyle = '#f06449';
  ctx.lineWidth = 1.8;
  ctx.beginPath();
  ctx.arc(box.rotateHandle.x, box.rotateHandle.y, 10, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = '#ffffff';
  ctx.font = '800 10.5px sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('↻', box.rotateHandle.x, box.rotateHandle.y + 0.5);

  // 3. Discreet 4px corner stretch pips (subtle dots instead of bulky squares, keeping corner-stretch active!)
  for (const c of box.corners) {
    ctx.fillStyle = 'rgba(255, 255, 255, 0.85)';
    ctx.strokeStyle = 'rgba(240, 100, 73, 0.85)';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.arc(c.x, c.y, 3.8, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  }

  // Live Angle / Scale Readout Pill while actively transforming!
  if (liveReadout) {
    ctx.font = '800 10.5px "JetBrains Mono", ui-monospace, monospace';
    const tw = ctx.measureText(liveReadout).width + 14;
    const rx = box.rotateHandle.x + 16;
    const ry = box.rotateHandle.y - 10;
    ctx.fillStyle = 'rgba(17, 19, 23, 0.92)';
    ctx.strokeStyle = '#f06449';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.roundRect(rx, ry, tw, 20, 8);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#ffffff';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillText(liveReadout, rx + 7, ry + 10.5);
  }

  ctx.restore();
}
