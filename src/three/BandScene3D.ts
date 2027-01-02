import * as THREE from 'three';
import { FIELD_THEMES } from '../data/themes';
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
import {
  animateMarcherRig,
  createMarcherRig,
  type MarcherRigHandle,
} from './MarcherRig';

export type LightingMood = 'golden' | 'midday' | 'night';

export interface Stage3DProjector {
  project: (wx: number, wy: number) => { sx: number; sy: number; scale: number };
  unproject: (sx: number, sy: number) => { x: number; y: number };
}

export interface ProjectedLabel {
  id: string;
  text: string;
  sx: number;
  sy: number;
  depth: number;
  kind: 'neighbor' | 'bandmate' | 'next-spot';
}

/**
 * Generates a crisp high-resolution 2D CanvasTexture covering the FULL arena
 * (main field + Extra Competition Space: Front Pit, Back Backdrop, Left/Right Wings),
 * rendering 100% of 2D marker & grid settings: horizontal/vertical grid lines,
 * Side Markers (5..45), Mid-Markers (15/25/35/45), Front Marker Position (inside/on-zero/outside),
 * Hashes, Center Mark, Zone Labels, and Custom Floor Tarp / School Logo!
 */
function buildFieldTexture(
  venue: VenueConfig,
  fieldTheme: FieldThemeId,
  sunlightMode: boolean,
  tarpImg?: HTMLImageElement | null,
  bandLogoImg?: HTMLImageElement | null
): { tex: THREE.CanvasTexture; totalW: number; totalH: number; offsetX: number; offsetZ: number } {
  const extra = venue.extraSpace ?? { front: 0, back: 0, left: 0, right: 0 };
  const padL = Math.max(4, extra.left);
  const padR = Math.max(4, extra.right);
  const padB = Math.max(4, extra.back);
  const padF = Math.max(6, extra.front);

  const totalW = venue.width + padL + padR;
  const totalH = venue.height + padB + padF;
  const texW = 2048;
  const texH = Math.max(768, Math.min(2048, Math.round((totalH / totalW) * texW)));

  const c = document.createElement('canvas');
  c.width = texW;
  c.height = texH;
  const ctx = c.getContext('2d')!;
  const theme = FIELD_THEMES[fieldTheme] ?? FIELD_THEMES['turf-green'];
  const markers = venue.markers;

  const toX = (wx: number) => ((wx + padL) / totalW) * texW;
  const toY = (wy: number) => ((wy + padB) / totalH) * texH;

  // 1. Outer Apron Background (respects selected Field Surface Theme in Golden, Midday & Night!)
  const isGreenTurf = fieldTheme === 'turf-green';
  ctx.fillStyle = isGreenTurf && sunlightMode ? '#14532d' : theme.outsideBg;
  ctx.fillRect(0, 0, texW, texH);

  // 2. Extra Competition Space Dashed Zones (Front Pit, Back Backdrop, Left/Right Wings)
  const drawExtraZone = (x1: number, y1: number, x2: number, y2: number, label: string) => {
    const px1 = toX(x1);
    const py1 = toY(y1);
    const px2 = toX(x2);
    const py2 = toY(y2);
    ctx.fillStyle = 'rgba(255,255,255,0.045)';
    ctx.fillRect(px1, py1, px2 - px1, py2 - py1);
    ctx.strokeStyle = 'rgba(255,255,255,0.34)';
    ctx.lineWidth = 3;
    ctx.setLineDash([12, 10]);
    ctx.strokeRect(px1, py1, px2 - px1, py2 - py1);
    ctx.setLineDash([]);
    ctx.fillStyle = 'rgba(255,255,255,0.58)';
    ctx.font = '700 20px "JetBrains Mono", ui-monospace, monospace';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(label, (px1 + px2) / 2, (py1 + py2) / 2);
  };

  if (extra.front > 0) {
    drawExtraZone(0, venue.height, venue.width, venue.height + extra.front, 'FRONT PIT · STATIONARY MARIMBA / TABLE LYRE ZONE');
  }
  if (extra.back > 0) {
    drawExtraZone(0, -extra.back, venue.width, 0, 'BACKDROP & STAGING SPACE');
  }
  if (extra.left > 0) {
    drawExtraZone(-extra.left, 0, 0, venue.height, 'LEFT WING');
  }
  if (extra.right > 0) {
    drawExtraZone(venue.width, 0, venue.width + extra.right, venue.height, 'RIGHT WING');
  }

  // 3. Main Playable Field Surface — Adapts to Venue Layout (Football, Indoor Gym, Street Parade, Open Stage) & Field Surface Theme!
  const fx0 = toX(0);
  const fy0 = toY(0);
  const fw = toX(venue.width) - fx0;
  const fh = toY(venue.height) - fy0;
  const baseA = isGreenTurf && sunlightMode ? '#1e7a3d' : theme.surface;
  const baseB = isGreenTurf && sunlightMode ? '#186a34' : theme.surfaceAlt;

  if (venue.type === 'gym') {
    // Authentic Horizontal Hardwood Gym Court Planks + Basketball Court Markings!
    const planks = 26;
    const plankH = fh / planks;
    for (let i = 0; i < planks; i++) {
      ctx.fillStyle = i % 2 === 0 ? baseA : baseB;
      ctx.fillRect(fx0, fy0 + i * plankH, fw, plankH + 1);
    }
    // Center Court Jump Circle & Half-Court Line
    ctx.strokeStyle = 'rgba(255,255,255,0.88)';
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.moveTo(fx0 + fw / 2, fy0);
    ctx.lineTo(fx0 + fw / 2, fy0 + fh);
    ctx.stroke();

    const rCenter = Math.min(fw, fh) * 0.16;
    ctx.beginPath();
    ctx.arc(fx0 + fw / 2, fy0 + fh / 2, rCenter, 0, Math.PI * 2);
    ctx.stroke();

    // Left & Right Basketball Keys + 3-Point Arcs
    const keyW = fw * 0.17;
    const keyH = fh * 0.34;
    const keyY = fy0 + (fh - keyH) / 2;
    ctx.fillStyle = 'rgba(229, 72, 43, 0.18)';
    ctx.fillRect(fx0, keyY, keyW, keyH);
    ctx.fillRect(fx0 + fw - keyW, keyY, keyW, keyH);
    ctx.strokeRect(fx0, keyY, keyW, keyH);
    ctx.strokeRect(fx0 + fw - keyW, keyY, keyW, keyH);

    // 3-Point Arcs
    const rThree = fh * 0.38;
    ctx.beginPath();
    ctx.arc(fx0 + keyW * 0.35, fy0 + fh / 2, rThree, -Math.PI * 0.44, Math.PI * 0.44);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(fx0 + fw - keyW * 0.35, fy0 + fh / 2, rThree, Math.PI * 0.56, Math.PI * 1.44);
    ctx.stroke();
  } else if (venue.type === 'parade') {
    if (fieldTheme === 'turf-green' || fieldTheme === 'high-contrast') {
      const isCityOval = fieldTheme === 'high-contrast';
      // BIG, Full-Scale 3D Oval Circuit (260 x 136 — fits 200-300+ marchers ON the oval road!)
      // Supports BOTH Sports Oval Track (green infield) & City Street Oval (concrete urban plaza)!
      ctx.fillStyle = isCityOval ? '#1f2937' : '#1b5e20';
      ctx.fillRect(0, 0, texW, texH);

      const wxPad = venue.width * 0.035;
      const wyPad = venue.height * 0.05;
      const pxL = toX(wxPad);
      const pxR = toX(venue.width - wxPad);
      const pyT = toY(wyPad);
      const pyB = toY(venue.height - wyPad);
      const ovW = pxR - pxL;
      const ovH = pyB - pyT;
      const trackPx = toY(venue.height * 0.22) - toY(0);

      const traceOval = (insetPx: number) => {
        const x = pxL + insetPx;
        const y = pyT + insetPx;
        const w = Math.max(10, ovW - insetPx * 2);
        const h = Math.max(10, ovH - insetPx * 2);
        const r = Math.min(w / 2, h / 2);
        ctx.beginPath();
        ctx.moveTo(x + r, y);
        ctx.lineTo(x + w - r, y);
        ctx.arc(x + w - r, y + r, r, -Math.PI / 2, Math.PI / 2);
        ctx.lineTo(x + r, y + h);
        ctx.arc(x + r, y + r, r, Math.PI / 2, (Math.PI * 3) / 2);
        ctx.closePath();
      };

      // 1. Wide Outer Oval Road Surface
      traceOval(0);
      ctx.fillStyle = isCityOval ? '#18181b' : '#2d2d34';
      ctx.fill();

      // Track lane divider rings + dashed yellow parade centerline right down the middle of the road!
      for (const frac of [0.25, 0.5, 0.75]) {
        ctx.strokeStyle = frac === 0.5 ? 'rgba(250, 204, 21, 0.90)' : 'rgba(255, 255, 255, 0.28)';
        ctx.lineWidth = frac === 0.5 ? 5 : 2.2;
        if (frac === 0.5) ctx.setLineDash([20, 16]);
        else ctx.setLineDash([]);
        traceOval(trackPx * frac);
        ctx.stroke();
      }
      ctx.setLineDash([]);

      // 2. Inner Center: Green Mowed Grass Infield (Sports Oval) OR Urban Civic Plaza (City Street Oval)!
      ctx.save();
      traceOval(trackPx);
      ctx.clip();
      if (isCityOval) {
        ctx.fillStyle = '#334155';
        ctx.fillRect(pxL, pyT, ovW, ovH);
        // Subtle civic plaza paving grid + central monument circle
        ctx.strokeStyle = 'rgba(255,255,255,0.09)';
        ctx.lineWidth = 2;
        for (let gx = pxL; gx <= pxR; gx += 48) {
          ctx.beginPath();
          ctx.moveTo(gx, pyT);
          ctx.lineTo(gx, pyB);
          ctx.stroke();
        }
        for (let gy = pyT; gy <= pyB; gy += 48) {
          ctx.beginPath();
          ctx.moveTo(pxL, gy);
          ctx.lineTo(pxR, gy);
          ctx.stroke();
        }
        ctx.strokeStyle = 'rgba(250, 204, 21, 0.35)';
        ctx.lineWidth = 5;
        ctx.beginPath();
        ctx.arc((pxL + pxR) / 2, (pyT + pyB) / 2, Math.min(ovW, ovH) * 0.16, 0, Math.PI * 2);
        ctx.stroke();
      } else {
        const cols = 14;
        const stripeW = (pxR - pxL) / cols;
        for (let i = 0; i < cols; i++) {
          ctx.fillStyle = i % 2 === 0 ? '#2e7d32' : '#256c29';
          ctx.fillRect(pxL + i * stripeW, pyT, stripeW + 1, ovH);
        }
        const rad = ovH / 2;
        const straightL = pxL + rad;
        const straightR = pxR - rad;
        const infieldTop = pyT + trackPx;
        const infieldBot = pyB - trackPx;
        ctx.strokeStyle = 'rgba(255,255,255,0.42)';
        ctx.lineWidth = 3;
        for (let i = 0; i <= 6; i++) {
          const lx = straightL + ((straightR - straightL) * i) / 6;
          ctx.beginPath();
          ctx.moveTo(lx, infieldTop);
          ctx.lineTo(lx, infieldBot);
          ctx.stroke();
        }
      }
      ctx.restore();

      // 3. Crisp White Outer & Inner Curbs
      ctx.strokeStyle = isCityOval ? 'rgba(226,232,240,0.92)' : 'rgba(255,255,255,0.95)';
      ctx.lineWidth = isCityOval ? 7 : 5.5;
      traceOval(0);
      ctx.stroke();
      traceOval(trackPx);
      ctx.stroke();
    } else {
      // Seamless full-width Street Parade Asphalt Road (draws 0..texW so RepeatWrapping scrolling NEVER has broken seams!)
      ctx.fillStyle = baseA;
      ctx.fillRect(0, fy0, texW, fh);
      ctx.fillStyle = baseB;
      ctx.fillRect(0, fy0 + fh * 0.10, texW, fh * 0.80);
      ctx.fillStyle = 'rgba(226, 232, 240, 0.28)';
      ctx.fillRect(0, fy0, texW, fh * 0.07);
      ctx.fillRect(0, fy0 + fh * 0.93, texW, fh * 0.07);
      ctx.strokeStyle = 'rgba(255,255,255,0.85)';
      ctx.lineWidth = 5;
      ctx.beginPath();
      ctx.moveTo(0, fy0 + fh * 0.075);
      ctx.lineTo(texW, fy0 + fh * 0.075);
      ctx.moveTo(0, fy0 + fh * 0.925);
      ctx.lineTo(texW, fy0 + fh * 0.925);
      ctx.stroke();
      const dashCount = 32;
      const tileW = texW / dashCount;
      ctx.fillStyle = '#facc15';
      for (let i = 0; i < dashCount; i++) {
        ctx.fillRect(i * tileW + tileW * 0.15, fy0 + fh / 2 - 4, tileW * 0.52, 8);
      }
      ctx.fillStyle = 'rgba(255,255,255,0.14)';
      ctx.font = '900 30px "JetBrains Mono", ui-monospace, monospace';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      const chevCount = 8;
      for (let i = 0; i < chevCount; i++) {
        const cx = (i + 0.5) * (texW / chevCount);
        ctx.fillText('»', cx, fy0 + fh * 0.29);
        ctx.fillText('»', cx, fy0 + fh * 0.71);
      }
    }
  } else if (venue.type === 'stage') {
    // Open Stage Deck + Performance Panel Tiles + Front Audience Footlight Lip!
    const panels = 12;
    const panelW = fw / panels;
    for (let i = 0; i < panels; i++) {
      ctx.fillStyle = i % 2 === 0 ? baseA : baseB;
      ctx.fillRect(fx0 + i * panelW, fy0, panelW + 1, fh);
    }
    // Front Stage Edge Lip / Footlight Strip
    ctx.fillStyle = 'rgba(250, 204, 21, 0.35)';
    ctx.fillRect(fx0, fy0 + fh - 14, fw, 14);
  } else {
    // Classic Football Field / Custom Stadium Mowed Stripes
    const cols = Math.max(8, Math.round(venue.width / 5));
    const stripeW = fw / cols;
    for (let i = 0; i < cols; i++) {
      ctx.fillStyle = i % 2 === 0 ? baseA : baseB;
      ctx.fillRect(fx0 + i * stripeW, fy0, stripeW + 1, fh);
    }
    // Endzone tint on Football Field
    if (venue.type === 'football') {
      const ezW = toX(10) - fx0;
      ctx.fillStyle = 'rgba(0,0,0,0.16)';
      ctx.fillRect(fx0, fy0, ezW, fh);
      ctx.fillRect(fx0 + fw - ezW, fy0, ezW, fh);
    }
  }

  // 3b. Custom Floor Tarp / School Court Logo Overlay!
  if (tarpImg && tarpImg.complete && tarpImg.naturalWidth > 0) {
    ctx.save();
    ctx.globalAlpha = Math.max(0.15, Math.min(1, venue.tarpOpacity ?? 0.55));
    ctx.drawImage(tarpImg, fx0, fy0, fw, fh);
    ctx.restore();
  }

  // 3c. Custom School / Band Crest Logo stamped crisply on the 50-yard center mark!
  if (bandLogoImg && bandLogoImg.complete && bandLogoImg.naturalWidth > 0) {
    const maxW = fw * 0.16;
    const maxH = fh * 0.34;
    const ratio = bandLogoImg.naturalWidth / Math.max(1, bandLogoImg.naturalHeight);
    let drawW = maxW;
    let drawH = drawW / ratio;
    if (drawH > maxH) {
      drawH = maxH;
      drawW = drawH * ratio;
    }
    const cxLogo = fx0 + fw / 2;
    const cyLogo = fy0 + fh / 2;
    ctx.save();
    ctx.globalAlpha = 0.84;
    ctx.drawImage(bandLogoImg, cxLogo - drawW / 2, cyLogo - drawH / 2, drawW, drawH);
    ctx.restore();
  }

  // 3d. Street Parade Mode: Return seamless Civic Avenue texture immediately (ZERO football yard numbers or seams!)
  if (venue.type === 'parade') {
    const tex = new THREE.CanvasTexture(c);
    tex.anisotropy = 8;
    tex.colorSpace = THREE.SRGBColorSpace;
    return {
      tex,
      totalW,
      totalH,
      offsetX: (padR - padL) / 2,
      offsetZ: (padF - padB) / 2,
    };
  }

  // 4. Horizontal & Vertical Precision Grid Lines (`markers.showGrid` & `markers.gridStep`)
  const step = Math.max(2, markers?.gridStep || 5);
  if (markers?.showGrid !== false) {
    // Horizontal lines (front-to-back steps!)
    for (let gy = step; gy < venue.height; gy += step) {
      const isMajorY = gy % 10 === 0;
      ctx.strokeStyle = isMajorY ? 'rgba(255,255,255,0.22)' : 'rgba(255,255,255,0.11)';
      ctx.lineWidth = isMajorY ? 2.2 : 1.4;
      ctx.beginPath();
      ctx.moveTo(fx0, toY(gy));
      ctx.lineTo(fx0 + fw, toY(gy));
      ctx.stroke();
    }
  }

  // Vertical yard lines every `step` yards
  for (let gx = 0; gx <= venue.width; gx += step) {
    const isMajor = gx % 10 === 0;
    ctx.strokeStyle = isMajor ? 'rgba(255,255,255,0.85)' : 'rgba(250,204,21,0.52)';
    ctx.lineWidth = isMajor ? 3.8 : 2.2;
    if (!isMajor) ctx.setLineDash([12, 10]);
    else ctx.setLineDash([]);
    ctx.beginPath();
    ctx.moveTo(toX(gx), fy0);
    ctx.lineTo(toX(gx), fy0 + fh);
    ctx.stroke();
  }
  ctx.setLineDash([]);

  // 5. Crisp Outer Sidelines
  ctx.strokeStyle = 'rgba(255,255,255,0.95)';
  ctx.lineWidth = 5;
  ctx.strokeRect(fx0, fy0, fw, fh);

  // 6. Front & Back Hashes (`markers.showHashes`)
  if (markers?.showHashes !== false) {
    ctx.strokeStyle = 'rgba(255,255,255,0.82)';
    ctx.lineWidth = 3.6;
    ctx.setLineDash([16, 14]);
    for (const frac of [0.35, 0.65]) {
      ctx.beginPath();
      ctx.moveTo(fx0, toY(venue.height * frac));
      ctx.lineTo(fx0 + fw, toY(venue.height * frac));
      ctx.stroke();
    }
    ctx.setLineDash([]);
  }

  // 7. Center 50-Yard Mark (`markers.showCenterMark`)
  if (markers?.showCenterMark !== false) {
    ctx.strokeStyle = 'rgba(255,255,255,0.95)';
    ctx.lineWidth = 5;
    const cxPx = toX(venue.width / 2);
    const cyPx = toY(venue.height / 2);
    ctx.beginPath();
    ctx.moveTo(cxPx - 20, cyPx);
    ctx.lineTo(cxPx + 20, cyPx);
    ctx.moveTo(cxPx, cyPx - 20);
    ctx.lineTo(cxPx, cyPx + 20);
    ctx.stroke();
  }

  // 8. Front & Back Yard Numbers + Mid-Markers (15/25/35/45) respecting `frontMarkerPosition`!
  const frontMax = Math.max(20, Math.min(100, markers?.frontMarkerMax ?? 50));
  const markerCount = Math.max(1, Math.min(21, Math.round(frontMax / 10) * 2 - 1));
  const startX = venue.type === 'football' ? 10 : 0;
  const endX = venue.type === 'football' ? venue.width - 10 : venue.width;
  const playableW = endX - startX;
  const intervals = markerCount + 1;

  const frontPos = markers?.frontMarkerPosition ?? 'inside';
  const frontNumY =
    frontPos === 'outside'
      ? venue.height + 2.4
      : frontPos === 'on-zero'
      ? venue.height
      : venue.height - 3.6;
  const backNumY = frontPos === 'outside' ? -2.4 : frontPos === 'on-zero' ? 0 : 3.6;

  const drawOutlinedText = (text: string, px: number, py: number, fill: string, strokeW = 5) => {
    ctx.lineJoin = 'round';
    ctx.strokeStyle = 'rgba(6, 18, 10, 0.65)';
    ctx.lineWidth = strokeW;
    ctx.strokeText(text, px, py);
    ctx.fillStyle = fill;
    ctx.fillText(text, px, py);
  };

  if (markers?.showNumbers !== false) {
    ctx.font = '900 46px "JetBrains Mono", ui-monospace, monospace';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    for (let i = 1; i <= markerCount; i++) {
      const wx = startX + (playableW * i) / intervals;
      const distFromCenter = Math.abs(i - Math.ceil(markerCount / 2));
      const val = Math.max(5, frontMax - distFromCenter * 10);
      drawOutlinedText(String(val), toX(wx), toY(frontNumY), '#ffffff', 6);
      drawOutlinedText(String(val), toX(wx), toY(backNumY), '#ffffff', 6);
    }
  }

  // Mid-Yard Markers (15, 25, 35, 45 in `midMarkerColor`!)
  if (markers?.showMidMarkers) {
    const midCol = markers.midMarkerColor || '#facc15';
    ctx.font = '900 38px "JetBrains Mono", ui-monospace, monospace';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    const midYFront = frontPos === 'outside' ? venue.height + 5.0 : venue.height - 7.0;
    const midYBack = frontPos === 'outside' ? -5.0 : 7.0;
    for (let i = 1; i < markerCount; i++) {
      const wx1 = startX + (playableW * i) / intervals;
      const wx2 = startX + (playableW * (i + 1)) / intervals;
      const midWx = (wx1 + wx2) / 2;
      const d1 = Math.abs(i - Math.ceil(markerCount / 2));
      const d2 = Math.abs(i + 1 - Math.ceil(markerCount / 2));
      const v1 = Math.max(5, frontMax - d1 * 10);
      const v2 = Math.max(5, frontMax - d2 * 10);
      const midVal = Math.round((v1 + v2) / 2);
      drawOutlinedText(String(midVal), toX(midWx), toY(midYFront), midCol, 5);
      drawOutlinedText(String(midVal), toX(midWx), toY(midYBack), midCol, 5);
    }
  }

  // 9. Side Markers along Left & Right Edges (`5, 10, 15..45`)!
  if (markers?.showSideMarkers) {
    const sMax = Math.max(5, markers.sideMarkerMax || 45);
    const sStep = Math.max(1, markers.sideMarkerStep || 5);
    const stepsCount = Math.floor(sMax / sStep);
    ctx.font = '900 36px "JetBrains Mono", ui-monospace, monospace';
    ctx.textBaseline = 'middle';
    for (let i = 1; i <= stepsCount; i++) {
      const val = i * sStep;
      const wy = venue.height - (val / sMax) * venue.height;
      const py = toY(wy);
      ctx.textAlign = 'right';
      drawOutlinedText(String(val), toX(-1.2), py, '#ffffff', 5);
      ctx.textAlign = 'left';
      drawOutlinedText(String(val), toX(venue.width + 1.2), py, '#ffffff', 5);
    }
  }

  const tex = new THREE.CanvasTexture(c);
  tex.anisotropy = 8;
  tex.colorSpace = THREE.SRGBColorSpace;
  return {
    tex,
    totalW,
    totalH,
    offsetX: (padR - padL) / 2,
    offsetZ: (padF - padB) / 2,
  };
}

/**
 * Shared Three.js WebGL 3D Band Engine powering BOTH:
 * - 04 Player POV ("MARCHER CAM" & "3D Eye")
 * - 03 Timeline ("3D Real View" cinematic full-band simulation)
 */
export class BandScene3D {
  private renderer: THREE.WebGLRenderer;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private sunLight: THREE.DirectionalLight;
  private frontFillLight: THREE.DirectionalLight;
  private hemiLight: THREE.HemisphereLight;
  private tarpCache = new Map<string, HTMLImageElement>();
  private flagTexCache = new Map<string, THREE.CanvasTexture>();
  private podiumTexCache = new Map<string, THREE.CanvasTexture>();

  private fieldGroup = new THREE.Group();
  private fieldTex: THREE.CanvasTexture | null = null;
  private markersGroup = new THREE.Group();
  private stadiumGroup = new THREE.Group();
  private performersGroup = new THREE.Group();
  private absentHolesGroup = new THREE.Group();
  private propsGroup = new THREE.Group();
  private beaconGroup = new THREE.Group();

  private rigs = new Map<string, MarcherRigHandle>();
  private absentHoleMeshes = new Map<string, THREE.Group>();
  private paradeBannerMesh: THREE.Mesh | null = null;
  private paradeBannerColor = '';
  private lastBannerCfg: {
    text?: string;
    imageUrl?: string;
    widthScale?: number;
    heightScale?: number;
  } = {};
  private lastUniformColors: UniformColors = {
    jacket: '#1e3a8a',
    trousers: '#0f172a',
    bib: '#f8fafc',
    plume: '#facc15',
    flag: '#E5482B',
  };
  private rigSignature = '';
  private propSignature = '';
  private fieldSignature = '';
  private lastLightingKey = '';
  private smoothCamPos = new THREE.Vector3();
  private camInitialized = false;
  private raycaster = new THREE.Raycaster();
  private groundPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);

  private nextSpotBeam: THREE.Mesh;
  private nextSpotRing: THREE.Mesh;
  private pathLine: THREE.Line;
  private pathGeo: THREE.BufferGeometry;

  public readonly canvas: HTMLCanvasElement;

  constructor(width = 640, height = 360) {
    this.canvas = document.createElement('canvas');
    this.renderer = new THREE.WebGLRenderer({
      canvas: this.canvas,
      antialias: true,
      alpha: false,
      powerPreference: 'high-performance',
      preserveDrawingBuffer: true, // allows seamless blitting onto Quad Real View & video recording!
    });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.setSize(width, height, false);
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.08;

    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(58, width / Math.max(1, height), 0.2, 420);

    // Lighting: Hemisphere + Sun Shadow Light + Bright Front Fill Light (keeps marchers vivid & never dim!)
    this.hemiLight = new THREE.HemisphereLight('#ffffff', '#14532d', 1.15);
    this.scene.add(this.hemiLight);

    this.frontFillLight = new THREE.DirectionalLight('#fffdf8', 0.95);
    this.frontFillLight.position.set(50, 32, 95);
    this.scene.add(this.frontFillLight);

    this.sunLight = new THREE.DirectionalLight('#fffbeb', 1.35);
    this.sunLight.position.set(45, 58, 42);
    this.sunLight.castShadow = true;
    this.sunLight.shadow.mapSize.set(1024, 1024);
    this.sunLight.shadow.camera.near = 5;
    this.sunLight.shadow.camera.far = 180;
    const d = 68;
    this.sunLight.shadow.camera.left = -d;
    this.sunLight.shadow.camera.right = d;
    this.sunLight.shadow.camera.top = d;
    this.sunLight.shadow.camera.bottom = -d;
    this.sunLight.shadow.bias = -0.0005;
    this.scene.add(this.sunLight);
    this.scene.add(this.sunLight.target);

    this.scene.add(
      this.fieldGroup,
      this.markersGroup,
      this.stadiumGroup,
      this.performersGroup,
      this.absentHolesGroup,
      this.propsGroup,
      this.beaconGroup
    );

    // Next-Spot Emerald 3D Beacon + Path Line
    const beamMat = new THREE.MeshBasicMaterial({
      color: '#10b981',
      transparent: true,
      opacity: 0.34,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    this.nextSpotBeam = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.42, 3.0, 14, 1, true), beamMat);
    this.nextSpotBeam.position.y = 1.5;

    this.nextSpotRing = new THREE.Mesh(
      new THREE.RingGeometry(0.45, 0.62, 24),
      new THREE.MeshBasicMaterial({ color: '#34d399', side: THREE.DoubleSide })
    );
    this.nextSpotRing.rotation.x = -Math.PI / 2;
    this.nextSpotRing.position.y = 0.04;

    this.pathGeo = new THREE.BufferGeometry().setFromPoints([
      new THREE.Vector3(0, 0.06, 0),
      new THREE.Vector3(0, 0.06, 1),
    ]);
    this.pathLine = new THREE.Line(
      this.pathGeo,
      new THREE.LineBasicMaterial({ color: '#10b981', linewidth: 2 })
    );
    this.beaconGroup.add(this.nextSpotBeam, this.nextSpotRing, this.pathLine);
    this.beaconGroup.visible = false;
  }

  public resize(width: number, height: number) {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const w = Math.max(16, Math.round(width));
    const h = Math.max(16, Math.round(height));
    const pw = Math.round(w * dpr);
    const ph = Math.round(h * dpr);
    if (this.canvas.width !== pw || this.canvas.height !== ph) {
      this.renderer.setPixelRatio(dpr);
      this.renderer.setSize(w, h, false);
    }
    const nextAspect = w / h;
    if (Math.abs(this.camera.aspect - nextAspect) > 0.0001) {
      this.camera.aspect = nextAspect;
      this.camera.updateProjectionMatrix();
    }
  }

  private syncLighting(mood: LightingMood, venue: VenueConfig) {
    const key = `${mood}:${venue.width}:${venue.height}`;
    if (this.lastLightingKey === key) return;
    this.lastLightingKey = key;
    this.sunLight.target.position.set(venue.width / 2, 0, venue.height / 2);

    if (mood === 'golden') {
      // Dramatic Golden Hour Sunset Stadium Atmosphere!
      this.scene.background = new THREE.Color('#d97757');
      this.scene.fog = new THREE.Fog('#e69a73', 90, 270);
      this.hemiLight.color.set('#fde68a');
      this.hemiLight.groundColor.set('#14532d');
      this.hemiLight.intensity = 0.95;
      this.sunLight.color.set('#fed7aa');
      this.sunLight.intensity = 1.85;
      this.sunLight.position.set(venue.width + 26, 20, venue.height * 0.35);
    } else if (mood === 'midday') {
      this.scene.background = new THREE.Color('#7dd3fc');
      this.scene.fog = new THREE.Fog('#bae6fd', 95, 280);
      this.hemiLight.color.set('#e0f2fe');
      this.hemiLight.groundColor.set('#166534');
      this.hemiLight.intensity = 1.05;
      this.sunLight.color.set('#fffbeb');
      this.sunLight.intensity = 1.65;
      this.sunLight.position.set(45, 58, 42);
    } else {
      // Friday Night Stadium Lights!
      this.scene.background = new THREE.Color('#090d16');
      this.scene.fog = new THREE.Fog('#0b1120', 85, 250);
      this.hemiLight.color.set('#93c5fd');
      this.hemiLight.groundColor.set('#0f291e');
      this.hemiLight.intensity = 0.72;
      this.sunLight.color.set('#fef3c7');
      this.sunLight.intensity = 1.4;
      this.sunLight.position.set(45, 58, 42);
    }
  }

  private getLoadedImage(url?: string, onLoadInvalidate?: () => void): HTMLImageElement | null {
    if (!url) return null;
    const existing = this.tarpCache.get(url);
    if (existing) {
      return existing.complete && existing.naturalWidth > 0 ? existing : null;
    }
    const img = new Image();
    img.onload = () => {
      onLoadInvalidate?.();
    };
    img.src = url;
    this.tarpCache.set(url, img);
    return null;
  }

  private getFlagLogoTexture(flagColor: string, flagImageUrl?: string): THREE.CanvasTexture | null {
    if (!flagImageUrl) return null;
    const img = this.getLoadedImage(flagImageUrl, () => {
      this.rigSignature = '';
      this.flagTexCache.clear();
    });
    if (!img) return null;
    const key = `${flagColor}|${flagImageUrl.slice(0, 80)}|${flagImageUrl.length}`;
    const cached = this.flagTexCache.get(key);
    if (cached) return cached;

    const c = document.createElement('canvas');
    c.width = 512;
    c.height = 356;
    const ctx = c.getContext('2d')!;
    ctx.fillStyle = flagColor || '#a855f7';
    ctx.fillRect(0, 0, c.width, c.height);
    // Cover-fit uploaded silk flag design across the cloth cleanly
    const ratio = img.naturalWidth / Math.max(1, img.naturalHeight);
    const canvasRatio = c.width / c.height;
    let dw = c.width;
    let dh = c.height;
    if (ratio > canvasRatio) {
      dh = c.height;
      dw = dh * ratio;
    } else {
      dw = c.width;
      dh = dw / ratio;
    }
    ctx.drawImage(img, (c.width - dw) / 2, (c.height - dh) / 2, dw, dh);
    const tex = new THREE.CanvasTexture(c);
    tex.anisotropy = 4;
    tex.colorSpace = THREE.SRGBColorSpace;
    this.flagTexCache.set(key, tex);
    return tex;
  }

  private getBackdropTexture(bgHex: string, backdropImageUrl?: string): THREE.CanvasTexture | null {
    if (!backdropImageUrl) return null;
    const img = this.getLoadedImage(backdropImageUrl, () => {
      this.propSignature = '';
      this.podiumTexCache.clear();
    });
    if (!img) return null;
    const key = `bd|${bgHex}|${backdropImageUrl.slice(0, 80)}|${backdropImageUrl.length}`;
    const cached = this.podiumTexCache.get(key);
    if (cached) return cached;

    const c = document.createElement('canvas');
    c.width = 1024;
    c.height = 512;
    const ctx = c.getContext('2d')!;
    ctx.fillStyle = bgHex || '#1e293b';
    ctx.fillRect(0, 0, c.width, c.height);
    const ratio = img.naturalWidth / Math.max(1, img.naturalHeight);
    const canvasRatio = c.width / c.height;
    let dw = c.width;
    let dh = c.height;
    if (ratio > canvasRatio) {
      dh = c.height;
      dw = dh * ratio;
    } else {
      dw = c.width;
      dh = dw / ratio;
    }
    ctx.drawImage(img, (c.width - dw) / 2, (c.height - dh) / 2, dw, dh);
    const tex = new THREE.CanvasTexture(c);
    tex.anisotropy = 4;
    tex.colorSpace = THREE.SRGBColorSpace;
    this.podiumTexCache.set(key, tex);
    return tex;
  }

  private getPodiumLogoTexture(bgHex: string, bandLogoUrl?: string): THREE.CanvasTexture | null {
    if (!bandLogoUrl) return null;
    const img = this.getLoadedImage(bandLogoUrl, () => {
      this.propSignature = '';
      this.podiumTexCache.clear();
    });
    if (!img) return null;
    const key = `${bgHex}|${bandLogoUrl.slice(0, 80)}|${bandLogoUrl.length}`;
    const cached = this.podiumTexCache.get(key);
    if (cached) return cached;

    const c = document.createElement('canvas');
    c.width = 512;
    c.height = 384;
    const ctx = c.getContext('2d')!;
    ctx.fillStyle = bgHex || '#0ea5e9';
    ctx.fillRect(0, 0, c.width, c.height);
    ctx.strokeStyle = 'rgba(255,255,255,0.35)';
    ctx.lineWidth = 12;
    ctx.strokeRect(14, 14, c.width - 28, c.height - 28);
    const pad = 42;
    const maxW = c.width - pad * 2;
    const maxH = c.height - pad * 2;
    const ratio = img.naturalWidth / Math.max(1, img.naturalHeight);
    let dw = maxW;
    let dh = dw / ratio;
    if (dh > maxH) {
      dh = maxH;
      dw = dh * ratio;
    }
    ctx.drawImage(img, (c.width - dw) / 2, (c.height - dh) / 2, dw, dh);
    const tex = new THREE.CanvasTexture(c);
    tex.anisotropy = 4;
    tex.colorSpace = THREE.SRGBColorSpace;
    this.podiumTexCache.set(key, tex);
    return tex;
  }

  private syncFieldAndStadium(
    venue: VenueConfig,
    fieldTheme: FieldThemeId,
    sunlightMode: boolean,
    bandLogoUrl?: string,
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
  ) {
    this.lastBannerCfg = {
      text: paradeLandmarks?.bannerText,
      imageUrl: paradeLandmarks?.bannerImageUrl,
      widthScale: paradeLandmarks?.bannerWidthScale,
      heightScale: paradeLandmarks?.bannerHeightScale,
    };
    const logoKey = bandLogoUrl ? `${bandLogoUrl.length}:${bandLogoUrl.slice(-24)}` : '';
    const lmKey = `${paradeLandmarks?.judgesStand ?? 'none'}:${paradeLandmarks?.showCrosswalk ? 1 : 0}:${paradeLandmarks?.showPinchPoint ? 1 : 0}:${paradeLandmarks?.leadVehicle ?? 'none'}`;
    const sig = `${venue.type}:${venue.width}:${venue.height}:${fieldTheme}:${sunlightMode}:${venue.tarpImageUrl ?? ''}:${venue.tarpOpacity ?? ''}:${logoKey}:${lmKey}:${JSON.stringify(venue.extraSpace ?? {})}:${JSON.stringify(venue.markers ?? {})}`;
    if (this.fieldSignature === sig) return;
    this.fieldSignature = sig;

    this.fieldGroup.clear();
    this.markersGroup.clear();
    this.stadiumGroup.clear();

    const W = venue.width;
    const H = venue.height;

    const tarpImg = this.getLoadedImage(venue.tarpImageUrl, () => {
      this.fieldSignature = '';
    });
    const bandLogoImg = this.getLoadedImage(bandLogoUrl, () => {
      this.fieldSignature = '';
    });

    // 1. Outer Stadium Apron Ground (adapts to selected Field Surface Theme while keeping Golden/Midday/Night sky!)
    const activeTheme = FIELD_THEMES[fieldTheme] ?? FIELD_THEMES['turf-green'];
    const apronColor =
      fieldTheme === 'turf-green'
        ? sunlightMode
          ? '#14532d'
          : '#0b2418'
        : activeTheme.outsideBg;
    const apron = new THREE.Mesh(
      new THREE.PlaneGeometry(W + 120, H + 120),
      new THREE.MeshStandardMaterial({
        color: apronColor,
        roughness: 0.92,
      })
    );
    apron.rotation.x = -Math.PI / 2;
    apron.position.set(W / 2, -0.03, H / 2);
    apron.receiveShadow = true;
    this.fieldGroup.add(apron);

    // 2. Full Arena Textured Surface (Field + Extra Competition Space + All Markers + Tarp + 50-yd Band Logo!)
    const built = buildFieldTexture(venue, fieldTheme, sunlightMode, tarpImg, bandLogoImg);
    built.tex.wrapS = THREE.RepeatWrapping;
    built.tex.wrapT = THREE.ClampToEdgeWrapping;
    this.fieldTex = built.tex;
    const fieldMesh = new THREE.Mesh(
      new THREE.PlaneGeometry(built.totalW, built.totalH),
      new THREE.MeshStandardMaterial({ map: built.tex, roughness: 0.85, metalness: 0.02 })
    );
    fieldMesh.rotation.x = -Math.PI / 2;
    fieldMesh.position.set(W / 2 + built.offsetX, 0, H / 2 + built.offsetZ);
    fieldMesh.receiveShadow = true;
    this.fieldGroup.add(fieldMesh);

    // 3. 3D Standing Sideline Markers (only for Field/Showdown venues — Street Parades stay clean road curbs!)
    const markers = venue.markers;
    if (markers && venue.type !== 'parade') {
      const frontMax = Math.max(20, Math.min(100, markers.frontMarkerMax ?? 50));
      const markerCount = Math.max(1, Math.min(21, Math.round(frontMax / 10) * 2 - 1));
      const startX = venue.type === 'football' ? 10 : 0;
      const endX = venue.type === 'football' ? W - 10 : W;
      const playableW = endX - startX;
      const intervals = markerCount + 1;
      const mStyle = markers.markerStyle ?? 'tent';
      const mColor = markers.markerElementColor || '#111827';
      const cStyle = markers.centerMarkerStyle ?? 'tall-cone';
      const cColor = markers.centerMarkerColor || '#f97316';
      const offsetY =
        markers.frontMarkerPosition === 'inside'
          ? 1.8
          : markers.frontMarkerPosition === 'on-zero'
          ? 0.4
          : 2.2;

      const makeSignMat = (label: string, bgHex: string, accentHex = '#facc15') => {
        const sc = document.createElement('canvas');
        sc.width = 256;
        sc.height = 192;
        const sctx = sc.getContext('2d')!;
        sctx.fillStyle = bgHex;
        sctx.fillRect(0, 0, sc.width, sc.height);
        // Crisp high-visibility stadium frame
        sctx.strokeStyle = accentHex;
        sctx.lineWidth = 14;
        sctx.strokeRect(8, 8, sc.width - 16, sc.height - 16);
        const low = bgHex.toLowerCase();
        const isLightBg =
          low === '#ffffff' || low === '#facc15' || low === '#fde047' || low === '#f8fafc';
        sctx.fillStyle = isLightBg ? '#09090b' : '#ffffff';
        sctx.font = '900 122px "JetBrains Mono", ui-monospace, monospace';
        sctx.textAlign = 'center';
        sctx.textBaseline = 'middle';
        sctx.fillText(label, sc.width / 2, sc.height / 2 + 5);
        const tex = new THREE.CanvasTexture(sc);
        tex.anisotropy = 8;
        tex.colorSpace = THREE.SRGBColorSpace;
        return new THREE.MeshBasicMaterial({ map: tex });
      };

      const addMarker = (
        mx: number,
        mz: number,
        label: string,
        style: string,
        color: string,
        rotY = 0
      ) => {
        const mat = new THREE.MeshStandardMaterial({ color, roughness: 0.42 });
        const legMat = new THREE.MeshStandardMaterial({ color: '#1e293b', roughness: 0.55 });
        let mesh: THREE.Object3D;
        if (style === 'tall-cone') {
          const g = new THREE.Group();
          const base = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.12, 1.1), mat);
          base.position.y = 0.06;
          const cone = new THREE.Mesh(new THREE.ConeGeometry(0.48, 1.85, 14), mat);
          cone.position.y = 0.96;
          cone.castShadow = true;
          const stripe1 = new THREE.Mesh(
            new THREE.CylinderGeometry(0.22, 0.30, 0.26, 14),
            new THREE.MeshBasicMaterial({ color: '#ffffff' })
          );
          stripe1.position.y = 1.18;
          const stripe2 = new THREE.Mesh(
            new THREE.CylinderGeometry(0.34, 0.41, 0.22, 14),
            new THREE.MeshBasicMaterial({ color: '#ffffff' })
          );
          stripe2.position.y = 0.58;
          const signMat = makeSignMat(label, color, '#ffffff');
          const badge = new THREE.Mesh(new THREE.BoxGeometry(1.45, 1.05, 0.14), [
            mat,
            mat,
            mat,
            mat,
            signMat,
            signMat,
          ]);
          badge.position.y = 2.38;
          g.add(base, cone, stripe1, stripe2, badge);
          mesh = g;
        } else if (style === 'cone') {
          const g = new THREE.Group();
          const base = new THREE.Mesh(new THREE.BoxGeometry(0.86, 0.1, 0.86), mat);
          base.position.y = 0.05;
          const cone = new THREE.Mesh(new THREE.ConeGeometry(0.40, 1.05, 12), mat);
          cone.position.y = 0.56;
          cone.castShadow = true;
          const stripe = new THREE.Mesh(
            new THREE.CylinderGeometry(0.20, 0.28, 0.20, 12),
            new THREE.MeshBasicMaterial({ color: '#ffffff' })
          );
          stripe.position.y = 0.62;
          const signMat = makeSignMat(label, color, '#ffffff');
          const badge = new THREE.Mesh(new THREE.BoxGeometry(1.25, 0.90, 0.12), [
            mat,
            mat,
            mat,
            mat,
            signMat,
            signMat,
          ]);
          badge.position.y = 1.52;
          g.add(base, cone, stripe, badge);
          mesh = g;
        } else if (style === 'pylon') {
          const g = new THREE.Group();
          const pylon = new THREE.Mesh(new THREE.BoxGeometry(0.42, 1.35, 0.42), mat);
          pylon.position.y = 0.675;
          pylon.castShadow = true;
          const signMat = makeSignMat(label, color, '#ffffff');
          const cap = new THREE.Mesh(new THREE.BoxGeometry(1.25, 0.90, 0.14), [
            mat,
            mat,
            mat,
            mat,
            signMat,
            signMat,
          ]);
          cap.position.y = 1.82;
          g.add(pylon, cap);
          mesh = g;
        } else {
          // Elevated Competition Stadium Yard-Line Marker Board (crystal-clear at eye-level!)
          const g = new THREE.Group();
          const legL = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.08, 0.62, 8), legMat);
          legL.position.set(-0.56, 0.31, 0);
          const legR = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.08, 0.62, 8), legMat);
          legR.position.set(0.56, 0.31, 0);
          const signMat = makeSignMat(label, color, '#facc15');
          const board = new THREE.Mesh(new THREE.BoxGeometry(1.65, 1.18, 0.28), [
            mat,
            mat,
            mat,
            mat,
            signMat,
            signMat,
          ]);
          board.position.y = 1.14;
          board.castShadow = true;
          g.add(legL, legR, board);
          mesh = g;
        }
        mesh.position.set(mx, 0, mz);
        mesh.rotation.y = rotY;
        this.markersGroup.add(mesh);
      };

      const centerIdx = Math.ceil(markerCount / 2);
      for (let i = 1; i <= markerCount; i++) {
        const mx = startX + (playableW * i) / intervals;
        const isCenter = i === centerIdx;
        const distFromCenter = Math.abs(i - centerIdx);
        const val = String(Math.max(5, frontMax - distFromCenter * 10));
        const st = isCenter ? cStyle : mStyle;
        const col = isCenter ? cColor : mColor;
        addMarker(mx, H + offsetY, val, st, col, 0);
        addMarker(mx, -offsetY, val, st, col, 0);
      }

      // 3b. Standing 3D Side Markers along Left & Right Edges (`5, 10, 15..45`) facing inward!
      if (markers.showSideMarkers) {
        const sMax = Math.max(5, markers.sideMarkerMax || 45);
        const sStep = Math.max(1, markers.sideMarkerStep || 5);
        const stepsCount = Math.floor(sMax / sStep);
        for (let i = 1; i <= stepsCount; i++) {
          const val = String(i * sStep);
          const mz = H - (i * sStep / sMax) * H;
          addMarker(-1.8, mz, val, 'tent', mColor, Math.PI / 2);
          addMarker(W + 1.8, mz, val, 'tent', mColor, Math.PI / 2);
        }
      }
    }

    // 4. Back Stadium Bleachers & Light Towers (kept strictly behind the back backdrop so poles NEVER block the Front Pit!)
    const extraBack = venue.extraSpace?.back ?? 0;
    const standMat = new THREE.MeshStandardMaterial({
      color: sunlightMode ? '#475569' : '#1e293b',
      roughness: 0.85,
    });
    const tierMat = new THREE.MeshStandardMaterial({
      color: sunlightMode ? '#64748b' : '#334155',
      roughness: 0.8,
    });
    const zBack = -(extraBack + 14);
    for (let t = 0; t < 4; t++) {
      const tier = new THREE.Mesh(new THREE.BoxGeometry(W + 14, 1.6, 3.2), t % 2 === 0 ? standMat : tierMat);
      tier.position.set(W / 2, 0.8 + t * 1.5, zBack - t * 3.0);
      this.stadiumGroup.add(tier);
    }
    // 3 Back Stadium Floodlight Towers
    for (const fx of [W * 0.2, W * 0.5, W * 0.8]) {
      const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.45, 22, 8), standMat);
      pole.position.set(fx, 11, zBack - 13);
      const lamp = new THREE.Mesh(
        new THREE.BoxGeometry(4.2, 1.4, 0.6),
        new THREE.MeshBasicMaterial({ color: sunlightMode ? '#f8fafc' : '#fef9c3' })
      );
      lamp.position.set(fx, 22, zBack - 12.6);
      this.stadiumGroup.add(pole, lamp);
    }

    // 4B. 3D Stadium Jumbotron Scoreboard (Showdown) OR Festive Philippine Fiesta Banderitas (Street Parade)!
    if (venue.type !== 'parade') {
      const jumboG = new THREE.Group();
      const frame = new THREE.Mesh(
        new THREE.BoxGeometry(24, 9.2, 1.2),
        new THREE.MeshStandardMaterial({ color: '#0f172a', roughness: 0.55, metalness: 0.35 })
      );
      jumboG.add(frame);

      const jc = document.createElement('canvas');
      jc.width = 512;
      jc.height = 192;
      const jctx = jc.getContext('2d')!;
      jctx.fillStyle = '#09090b';
      jctx.fillRect(0, 0, 512, 192);
      jctx.fillStyle = '#E5482B';
      jctx.fillRect(0, 0, 512, 12);
      jctx.fillRect(0, 180, 512, 12);
      jctx.fillStyle = '#f8fafc';
      jctx.font = '900 44px "JetBrains Mono", ui-monospace, monospace';
      jctx.textAlign = 'center';
      jctx.textBaseline = 'middle';
      jctx.fillText('MARTSA! STADIUM', 256, 76);
      jctx.fillStyle = '#38bdf8';
      jctx.font = '800 24px "JetBrains Mono", ui-monospace, monospace';
      jctx.fillText('LIVE SHOWDOWN BROADCAST', 256, 132);
      const jTex = new THREE.CanvasTexture(jc);
      jTex.colorSpace = THREE.SRGBColorSpace;
      const screen = new THREE.Mesh(
        new THREE.PlaneGeometry(22.4, 7.8),
        new THREE.MeshBasicMaterial({ map: jTex })
      );
      screen.position.z = 0.64;
      jumboG.add(screen);

      jumboG.position.set(W / 2, 15.6, zBack - 12.2);
      this.stadiumGroup.add(jumboG);
    } else if (fieldTheme !== 'turf-green' && fieldTheme !== 'high-contrast') {
      // Overhead Festive Philippine Fiesta Banderitas strung across City Street!
      const bandColors = ['#E5482B', '#facc15', '#2563eb', '#10b981', '#f97316', '#ec4899'];
      const poleMat = new THREE.MeshStandardMaterial({ color: '#475569', roughness: 0.6 });
      const stringMat = new THREE.MeshBasicMaterial({ color: '#cbd5e1' });
      const flagGeom = new THREE.ConeGeometry(0.65, 1.3, 3);
      const flagMats = bandColors.map((c) => new THREE.MeshBasicMaterial({ color: c }));
      const lineXs = [W * 0.22, W * 0.42, W * 0.62, W * 0.82];
      const topZ = -2.2;
      const botZ = H + 2.2;
      const spanZ = botZ - topZ;
      const flagCount = 12;

      lineXs.forEach((lx, lineIdx) => {
        // Sidewalk support poles
        const pTop = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.18, 9.5, 6), poleMat);
        pTop.position.set(lx, 4.75, topZ);
        const pBot = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.18, 9.5, 6), poleMat);
        pBot.position.set(lx, 4.75, botZ);
        // Overhead cable
        const cable = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, spanZ, 4), stringMat);
        cable.rotation.x = Math.PI / 2;
        cable.position.set(lx, 9.1, (topZ + botZ) / 2);
        this.stadiumGroup.add(pTop, pBot, cable);

        // Hanging festive triangular pennants
        for (let f = 0; f < flagCount; f++) {
          const frac = (f + 0.5) / flagCount;
          const sag = Math.sin(frac * Math.PI) * 1.15;
          const fz = topZ + frac * spanZ;
          const pennant = new THREE.Mesh(flagGeom, flagMats[(f + lineIdx) % flagMats.length]);
          pennant.rotation.x = Math.PI; // point downward
          pennant.position.set(lx, 8.55 - sag, fz);
          this.stadiumGroup.add(pennant);
        }
      });
    }
    // 5. Street Parade Landmarks (3D Judges' Reviewing Stand + Crosswalk Intersection!)
    if (venue.type === 'parade' && paradeLandmarks) {
      if (paradeLandmarks.judgesStand && paradeLandmarks.judgesStand !== 'none') {
        const onRight = paradeLandmarks.judgesStand === 'right';
        // Place slightly further curb-side so Front Press camera NEVER clips the front rank's legs!
        const standZ = onRight ? H + 6.4 : -5.6;
        const standG = new THREE.Group();
        const deckMat = new THREE.MeshStandardMaterial({ color: '#1e293b', roughness: 0.7 });
        const canopyMat = new THREE.MeshStandardMaterial({ color: '#b45309', roughness: 0.45 });
        const poleMat = new THREE.MeshStandardMaterial({ color: '#e2e8f0', roughness: 0.35, metalness: 0.6 });

        // Elevated Reviewing Platform
        const deck = new THREE.Mesh(new THREE.BoxGeometry(16, 1.1, 4.0), deckMat);
        deck.position.y = 0.55;
        deck.castShadow = true;
        deck.receiveShadow = true;
        standG.add(deck);

        // 4 Canopy Support Poles
        for (const px of [-7.4, 7.4]) {
          for (const pz of [-1.8, 1.8]) {
            const pMesh = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.12, 4.2, 8), poleMat);
            pMesh.position.set(px, 3.5, pz);
            standG.add(pMesh);
          }
        }

        // Sloped Canopy Roof
        const roof = new THREE.Mesh(new THREE.BoxGeometry(17, 0.35, 5.2), canopyMat);
        roof.position.y = 5.65;
        roof.castShadow = true;
        standG.add(roof);

        // Crisp Readable Front Banner ("JUDGES' REVIEWING STAND")
        const bc = document.createElement('canvas');
        bc.width = 512;
        bc.height = 96;
        const bctx = bc.getContext('2d')!;
        bctx.fillStyle = '#09090b';
        bctx.fillRect(0, 0, 512, 96);
        bctx.strokeStyle = '#f59e0b';
        bctx.lineWidth = 8;
        bctx.strokeRect(4, 4, 504, 88);
        bctx.fillStyle = '#fef3c7';
        bctx.font = '900 32px "JetBrains Mono", ui-monospace, monospace';
        bctx.textAlign = 'center';
        bctx.textBaseline = 'middle';
        bctx.fillText("JUDGES' REVIEWING STAND", 256, 50);
        const bTex = new THREE.CanvasTexture(bc);
        bTex.colorSpace = THREE.SRGBColorSpace;
        const banner = new THREE.Mesh(
          new THREE.PlaneGeometry(14.5, 1.6),
          new THREE.MeshBasicMaterial({ map: bTex, side: THREE.DoubleSide })
        );
        banner.position.set(0, 4.75, onRight ? -2.25 : 2.25);
        standG.add(banner);

        standG.position.set(W / 2, 0, standZ);
        this.stadiumGroup.add(standG);
      }

      if (paradeLandmarks.showCrosswalk) {
        const isOval = fieldTheme === 'turf-green' || fieldTheme === 'high-contrast';
        if (!isOval) {
          const cwX = W / 2 + 18;
          const laneTop = H * 0.12;
          const laneBot = H * 0.88;
          const stripeMat = new THREE.MeshBasicMaterial({
            color: '#f8fafc',
            transparent: true,
            opacity: 0.82,
            side: THREE.DoubleSide,
          });
          const stripes = 6;
          const span = laneBot - laneTop;
          for (let i = 0; i < stripes; i++) {
            const zPos = laneTop + ((i + 0.5) / stripes) * span;
            const stripe = new THREE.Mesh(new THREE.PlaneGeometry(3.4, (span / stripes) * 0.52), stripeMat);
            stripe.rotation.x = -Math.PI / 2;
            stripe.position.set(cwX, 0.04, zPos);
            this.stadiumGroup.add(stripe);
          }
        }
      }

      // 5B. Street Pinch-Point / Narrow Bridge Barriers (narrows curb-to-curb to ~4-file choke point!)
      if (paradeLandmarks.showPinchPoint) {
        const isOval = fieldTheme === 'turf-green' || fieldTheme === 'high-contrast';
        const px = W / 2 + 26;
        const roadMidZ = isOval ? H * 0.855 : H * 0.5;
        const chokeHalfZ = isOval ? H * 0.055 : Math.max(4.5, H * 0.22);
        const barrierOrange = new THREE.MeshStandardMaterial({ color: '#f97316', roughness: 0.55 });
        const barrierWhite = new THREE.MeshStandardMaterial({ color: '#f8fafc', roughness: 0.5 });
        const coneMat = new THREE.MeshStandardMaterial({ color: '#ea580c', roughness: 0.45 });

        for (const side of [-1, 1]) {
          const bz = roadMidZ + side * (chokeHalfZ + 1.8);
          // 2 alternating orange/white Jersey barrier segments on each curb
          for (let k = 0; k < 2; k++) {
            const seg = new THREE.Mesh(
              new THREE.BoxGeometry(5.2, 1.35, 1.4),
              k % 2 === 0 ? barrierOrange : barrierWhite
            );
            seg.position.set(px + (k - 0.5) * 5.4, 0.68, bz);
            seg.castShadow = true;
            this.stadiumGroup.add(seg);
          }
          // Tapered safety cones leading into & out of the pinch-point
          for (const cxOff of [-6.8, 6.8]) {
            const cone = new THREE.Mesh(new THREE.ConeGeometry(0.42, 1.1, 10), coneMat);
            cone.position.set(px + cxOff, 0.55, bz + side * 0.9);
            cone.castShadow = true;
            this.stadiumGroup.add(cone);
          }
        }
      }

      // 5C. 3D Lead Escort Vehicle (Banner Jeep / Fiesta Float / Sound Truck) ahead of the corps!
      if (paradeLandmarks.leadVehicle && paradeLandmarks.leadVehicle !== 'none') {
        const isOval = fieldTheme === 'turf-green' || fieldTheme === 'high-contrast';
        const vx = W / 2 + 21;
        const vz = isOval ? H * 0.855 : H * 0.5;
        const vehG = new THREE.Group();
        const wheelMat = new THREE.MeshStandardMaterial({ color: '#09090b', roughness: 0.85 });
        const glassMat = new THREE.MeshStandardMaterial({ color: '#38bdf8', roughness: 0.2, metalness: 0.4 });
        const chromeMat = new THREE.MeshStandardMaterial({ color: '#e2e8f0', roughness: 0.25, metalness: 0.7 });

        const addWheels = (xs: number[], halfW: number) => {
          for (const wx of xs) {
            for (const sz of [-halfW, halfW]) {
              const wMesh = new THREE.Mesh(new THREE.CylinderGeometry(0.62, 0.62, 0.45, 14), wheelMat);
              wMesh.rotation.x = Math.PI / 2;
              wMesh.position.set(wx, 0.62, sz);
              wMesh.castShadow = true;
              vehG.add(wMesh);
            }
          }
        };

        if (paradeLandmarks.leadVehicle === 'fiesta-float') {
          // Festive Tiered Fiesta Parade Float with gold trim & floral arch!
          const baseMat = new THREE.MeshStandardMaterial({ color: '#b91c1c', roughness: 0.5 });
          const trimMat = new THREE.MeshStandardMaterial({ color: '#f59e0b', roughness: 0.35, metalness: 0.3 });
          const deck = new THREE.Mesh(new THREE.BoxGeometry(10.5, 1.3, 4.4), baseMat);
          deck.position.y = 1.15;
          deck.castShadow = true;
          const trim = new THREE.Mesh(new THREE.BoxGeometry(10.8, 0.28, 4.6), trimMat);
          trim.position.y = 1.85;
          const tier = new THREE.Mesh(new THREE.BoxGeometry(5.6, 1.2, 3.0), new THREE.MeshStandardMaterial({ color: '#047857', roughness: 0.5 }));
          tier.position.set(-1.2, 2.5, 0);
          tier.castShadow = true;
          const arch = new THREE.Mesh(new THREE.TorusGeometry(2.1, 0.28, 10, 24, Math.PI), trimMat);
          arch.position.set(0.6, 2.6, 0);
          arch.rotation.y = Math.PI / 2;
          vehG.add(deck, trim, tier, arch);
          addWheels([-3.4, 0, 3.4], 2.1);
        } else if (paradeLandmarks.leadVehicle === 'sound-truck') {
          // Escort PA Sound Truck with rear speaker stacks!
          const cabMat = new THREE.MeshStandardMaterial({ color: '#1e293b', roughness: 0.45 });
          const spkMat = new THREE.MeshStandardMaterial({ color: '#111827', roughness: 0.7 });
          const bed = new THREE.Mesh(new THREE.BoxGeometry(8.8, 1.0, 3.8), cabMat);
          bed.position.y = 1.1;
          bed.castShadow = true;
          const cab = new THREE.Mesh(new THREE.BoxGeometry(2.6, 2.2, 3.4), new THREE.MeshStandardMaterial({ color: '#0284c7', roughness: 0.4 }));
          cab.position.set(3.0, 2.4, 0);
          cab.castShadow = true;
          const wind = new THREE.Mesh(new THREE.BoxGeometry(0.12, 1.1, 2.9), glassMat);
          wind.position.set(4.32, 2.7, 0);
          // Twin PA Speaker Stacks facing back toward the band!
          for (const sz of [-1.0, 1.0]) {
            const stack = new THREE.Mesh(new THREE.BoxGeometry(1.5, 2.5, 1.25), spkMat);
            stack.position.set(-2.6, 2.85, sz);
            stack.castShadow = true;
            vehG.add(stack);
          }
          vehG.add(bed, cab, wind);
          addWheels([-2.8, 2.8], 1.85);
        } else {
          // School Banner Jeep (sleek open escort jeep + raised banner crossbar)
          const bodyMat = new THREE.MeshStandardMaterial({ color: '#f59e0b', roughness: 0.4 });
          const body = new THREE.Mesh(new THREE.BoxGeometry(6.2, 1.2, 3.2), bodyMat);
          body.position.y = 1.15;
          body.castShadow = true;
          const hood = new THREE.Mesh(new THREE.BoxGeometry(2.2, 0.7, 2.9), bodyMat);
          hood.position.set(2.0, 1.85, 0);
          const wind = new THREE.Mesh(new THREE.BoxGeometry(0.14, 1.0, 2.7), glassMat);
          wind.position.set(0.8, 2.35, 0);
          const poleL = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 2.8, 8), chromeMat);
          poleL.position.set(-2.4, 2.9, -1.35);
          const poleR = poleL.clone();
          poleR.position.z = 1.35;
          const banner = new THREE.Mesh(
            new THREE.BoxGeometry(0.14, 1.1, 2.85),
            new THREE.MeshStandardMaterial({ color: '#E5482B', roughness: 0.45 })
          );
          banner.position.set(-2.4, 3.65, 0);
          vehG.add(body, hood, wind, poleL, poleR, banner);
          addWheels([-1.9, 1.9], 1.55);
        }

        vehG.position.set(vx, 0, vz);
        this.stadiumGroup.add(vehG);
      }
    }
  }

  private syncPerformers(
    performers: Performer[],
    instMap: Map<string, InstrumentDefinition>,
    uniformColors: UniformColors,
    flagImageUrl?: string
  ) {
    this.lastUniformColors = uniformColors;
    const flagKey = flagImageUrl ? `${flagImageUrl.length}:${flagImageUrl.slice(-24)}` : '';
    const sig = `${uniformColors.jacket}:${uniformColors.trousers}:${uniformColors.plume}:${uniformColors.bib}:${uniformColors.flag}:${flagKey}|${performers
      .map((p) => `${p.id}:${p.instrumentId}:${p.isStationary ? 1 : 0}:${p.gender ?? ''}`)
      .join(',')}`;
    if (this.rigSignature === sig) return;
    this.rigSignature = sig;

    this.performersGroup.clear();
    this.rigs.clear();

    const flagLogoTex = this.getFlagLogoTexture(uniformColors.flag, flagImageUrl);

    for (const p of performers) {
      const inst = instMap.get(p.instrumentId);
      const rig = createMarcherRig(inst, uniformColors, Boolean(p.isStationary), p.gender, flagLogoTex);
      this.rigs.set(p.id, rig);
      this.performersGroup.add(rig.root);
    }
  }

  private syncAbsentHoles(performers: Performer[], _elapsedSec: number) {
    const activeAbsentIds = new Set<string>();

    for (const p of performers) {
      if (!p.isAbsent) continue;
      activeAbsentIds.add(p.id);
      let g = this.absentHoleMeshes.get(p.id);
      if (!g) {
        g = new THREE.Group();
        // Grounded, non-shining matte field marker (dark recessed disc + dashed amber ring + crisp X)
        const baseDisc = new THREE.Mesh(
          new THREE.CircleGeometry(0.68, 24),
          new THREE.MeshBasicMaterial({
            color: '#0f172a',
            side: THREE.DoubleSide,
            transparent: true,
            opacity: 0.52,
          })
        );
        baseDisc.rotation.x = -Math.PI / 2;
        baseDisc.position.y = 0.035;
        g.add(baseDisc);

        // 10 crisp segmented dashes around the perimeter
        const dashMat = new THREE.MeshBasicMaterial({
          color: '#d97706',
          side: THREE.DoubleSide,
        });
        const segCount = 10;
        const stepAngle = (Math.PI * 2) / segCount;
        for (let i = 0; i < segCount; i++) {
          const seg = new THREE.Mesh(
            new THREE.RingGeometry(0.56, 0.72, 6, 1, i * stepAngle, stepAngle * 0.55),
            dashMat
          );
          seg.rotation.x = -Math.PI / 2;
          seg.position.y = 0.045;
          g.add(seg);
        }

        // Crisp flat 'X' spot marker in the center of the empty hole
        const barGeo = new THREE.PlaneGeometry(0.58, 0.11);
        const barMat = new THREE.MeshBasicMaterial({
          color: '#f59e0b',
          side: THREE.DoubleSide,
        });
        const bar1 = new THREE.Mesh(barGeo, barMat);
        bar1.rotation.x = -Math.PI / 2;
        bar1.rotation.z = Math.PI / 4;
        bar1.position.y = 0.05;
        const bar2 = new THREE.Mesh(barGeo, barMat);
        bar2.rotation.x = -Math.PI / 2;
        bar2.rotation.z = -Math.PI / 4;
        bar2.position.y = 0.05;
        g.add(bar1, bar2);

        this.absentHoleMeshes.set(p.id, g);
        this.absentHolesGroup.add(g);
      }
      g.visible = true;
      g.position.set(p.x, 0, p.y);
      g.scale.setScalar(1);
    }

    for (const [id, mesh] of this.absentHoleMeshes.entries()) {
      if (!activeAbsentIds.has(id)) {
        mesh.visible = false;
      }
    }

    // Wide Horizontal 3D Cloth Band Banner stretched cleanly between Banner Bearers (BoxGeometry = NEVER mirrored from any angle!)
    const bannerBearers = performers.filter(
      (p) => !p.isAbsent && p.instrumentId.toLowerCase().includes('banner')
    );
    if (bannerBearers.length >= 2) {
      const a = bannerBearers[0];
      const b = bannerBearers[bannerBearers.length - 1];
      const span = Math.hypot(b.x - a.x, b.y - a.y);
      if (span >= 1.2 && span <= 26) {
        const bgHex = this.lastUniformColors.jacket || '#1e3a8a';
        const trimHex = this.lastUniformColors.plume || '#facc15';
        const label = (this.lastBannerCfg.text || 'MARTSA! CORPS').trim().toUpperCase().slice(0, 32);
        const imgUrl = this.lastBannerCfg.imageUrl || '';
        const wScale = Math.max(0.6, Math.min(2.0, this.lastBannerCfg.widthScale ?? 1.0));
        const hScale = Math.max(0.6, Math.min(1.8, this.lastBannerCfg.heightScale ?? 1.0));
        const loadedBannerImg = imgUrl
          ? this.getLoadedImage(imgUrl, () => {
              this.paradeBannerColor = '';
            })
          : null;
        const key = `${bgHex}:${trimHex}:${label}:${imgUrl.length}:${loadedBannerImg ? 1 : 0}`;
        if (!this.paradeBannerMesh || this.paradeBannerColor !== key) {
          if (this.paradeBannerMesh) {
            this.absentHolesGroup.remove(this.paradeBannerMesh);
          }
          const bc = document.createElement('canvas');
          bc.width = 512;
          bc.height = 160;
          const bctx = bc.getContext('2d')!;
          if (loadedBannerImg) {
            bctx.drawImage(loadedBannerImg, 0, 0, 512, 160);
          } else {
            bctx.fillStyle = bgHex;
            bctx.fillRect(0, 0, 512, 160);
            bctx.strokeStyle = trimHex;
            bctx.lineWidth = 10;
            bctx.strokeRect(5, 5, 502, 150);
            bctx.fillStyle = '#ffffff';
            const fontSize = label.length > 20 ? 28 : label.length > 13 ? 34 : 42;
            bctx.font = `900 ${fontSize}px "JetBrains Mono", ui-monospace, monospace`;
            bctx.textAlign = 'center';
            bctx.textBaseline = 'middle';
            bctx.fillText(label, 256, 82);
          }
          const bTex = new THREE.CanvasTexture(bc);
          bTex.colorSpace = THREE.SRGBColorSpace;
          const faceMat = new THREE.MeshBasicMaterial({ map: bTex });
          const edgeMat = new THREE.MeshBasicMaterial({ color: trimHex });
          // BoxGeometry maps BOTH front (+Z) and back (-Z) faces left-to-right so text is NEVER mirrored!
          this.paradeBannerMesh = new THREE.Mesh(
            new THREE.BoxGeometry(1, 1.35, 0.06),
            [edgeMat, edgeMat, edgeMat, edgeMat, faceMat, faceMat]
          );
          this.paradeBannerColor = key;
          this.absentHolesGroup.add(this.paradeBannerMesh);
        }
        const midX = (a.x + b.x) / 2;
        const midZ = (a.y + b.y) / 2;
        const angle = Math.atan2(b.y - a.y, b.x - a.x);
        this.paradeBannerMesh.visible = true;
        this.paradeBannerMesh.position.set(midX, 1.48 + (hScale - 1) * 0.35, midZ);
        this.paradeBannerMesh.scale.set(Math.max(2.2, (span + 0.4) * wScale), hScale, 1);
        this.paradeBannerMesh.rotation.set(0, -angle, 0);
      } else if (this.paradeBannerMesh) {
        this.paradeBannerMesh.visible = false;
      }
    } else if (this.paradeBannerMesh) {
      this.paradeBannerMesh.visible = false;
    }
  }

  /**
   * Renders a First-Person Eye-Level Marcher POV (standing in `me`'s shoes)
   * and returns de-overlapped 2D screen coordinates for nearby bandmate & Next-Spot labels!
   */
  public renderMarcherPOV(opts: {
    width: number;
    height: number;
    me: Performer;
    allPerformers: Performer[];
    instMap: Map<string, InstrumentDefinition>;
    neighborIds: Set<string>;
    nextSpot: { x: number; y: number } | null;
    venue: VenueConfig;
    fieldTheme: FieldThemeId;
    uniformColors: UniformColors;
    lookYawOffsetDeg: number;
    elapsedSec: number;
    bpm: number;
    isMoving: boolean;
    sunlightMode: boolean;
    lightingMood?: LightingMood;
    props?: PropObject[];
    bandLogoUrl?: string;
    flagImageUrl?: string;
    backdropImageUrl?: string;
  }): ProjectedLabel[] {
    const {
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
      props = [],
      bandLogoUrl,
      flagImageUrl,
      backdropImageUrl,
    } = opts;

    const resolvedMood: LightingMood = lightingMood ?? (sunlightMode ? 'midday' : 'night');
    this.resize(width, height);
    this.syncLighting(resolvedMood, venue);
    this.syncFieldAndStadium(venue, fieldTheme, resolvedMood !== 'night', bandLogoUrl);
    this.syncPerformers(allPerformers, instMap, uniformColors, flagImageUrl);
    this.syncProps(props, null, bandLogoUrl, backdropImageUrl);
    this.syncAbsentHoles(allPerformers, elapsedSec);

    if (this.fieldTex) {
      this.fieldTex.offset.x =
        venue.type === 'parade' && isMoving ? (elapsedSec * (Math.max(60, bpm) / 60) * 0.009) % 1 : 0;
    }

    // Position camera inside `me`'s eyes (1.68m eye height)
    const yaw = me.facingAngle + (lookYawOffsetDeg * Math.PI) / 180;
    const eyeY = (me.currentAction ?? '').toLowerCase().includes('kneel') ? 1.18 : 1.68;
    this.camera.fov = 62;
    this.camera.position.set(me.x, eyeY, me.y);
    this.camera.lookAt(me.x + Math.cos(yaw) * 18, eyeY - 0.55, me.y + Math.sin(yaw) * 18);
    this.camera.updateProjectionMatrix();
    this.camera.updateMatrixWorld();

    // Update all 3D marcher rigs
    for (const p of allPerformers) {
      const rig = this.rigs.get(p.id);
      if (!rig) continue;
      // Hide `me` so we don't see inside our own shako hat!
      rig.root.visible = p.id !== me.id && !p.isAbsent;
      if (!rig.root.visible) continue;

      rig.root.position.set(p.x, 0, p.y);
      rig.root.scale.setScalar(1.0);
      const isBass = p.instrumentId.toLowerCase().includes('bass') || p.instrumentId.toLowerCase().includes('bombo');
      const normA = (((p.facingAngle % (Math.PI * 2)) + Math.PI * 2) % (Math.PI * 2));
      const effA = isBass && Math.abs(normA - Math.PI / 2) < 0.35 ? 0 : p.facingAngle;
      rig.root.rotation.y = Math.atan2(Math.cos(effA), Math.sin(effA));

      animateMarcherRig(rig, {
        elapsedSec,
        bpm,
        isMoving,
        action: p.currentAction,
        isNeighbor: neighborIds.has(p.id),
        isSelf: false,
      });
    }

    // Update Next-Spot 3D Emerald Beacon
    if (nextSpot && Math.hypot(nextSpot.x - me.x, nextSpot.y - me.y) > 0.4) {
      this.beaconGroup.visible = true;
      const pulse = 0.88 + 0.16 * Math.sin(elapsedSec * 5);
      this.nextSpotBeam.position.set(nextSpot.x, 1.5, nextSpot.y);
      this.nextSpotBeam.scale.set(pulse, 1, pulse);
      this.nextSpotRing.position.set(nextSpot.x, 0.04, nextSpot.y);
      this.nextSpotRing.scale.setScalar(pulse);
      this.pathGeo.setFromPoints([
        new THREE.Vector3(me.x, 0.06, me.y),
        new THREE.Vector3(nextSpot.x, 0.06, nextSpot.y),
      ]);
    } else {
      this.beaconGroup.visible = false;
    }

    this.renderer.render(this.scene, this.camera);

    // Collect projected 2D labels + run vertical de-overlapping solver!
    const rawLabels: ProjectedLabel[] = [];
    const projVec = new THREE.Vector3();

    const projectWorld = (wx: number, wy: number, wz: number) => {
      projVec.set(wx, wy, wz);
      const dist = projVec.distanceTo(this.camera.position);
      projVec.project(this.camera);
      if (projVec.z > 1) return null; // behind camera
      const sx = (projVec.x * 0.5 + 0.5) * width;
      const sy = (-projVec.y * 0.5 + 0.5) * height;
      if (sx < -40 || sx > width + 40 || sy < -30 || sy > height + 20) return null;
      return { sx, sy, depth: dist };
    };

    if (this.beaconGroup.visible && nextSpot) {
      const pt = projectWorld(nextSpot.x, 3.15, nextSpot.y);
      if (pt) {
        rawLabels.push({ id: '__next__', text: 'NEXT SPOT', sx: pt.sx, sy: pt.sy, depth: pt.depth, kind: 'next-spot' });
      }
    }

    for (const p of allPerformers) {
      if (p.id === me.id || p.isAbsent) continue;
      const isNeighbor = neighborIds.has(p.id);
      const dist = Math.hypot(p.x - me.x, p.y - me.y);
      if (!isNeighbor && dist > 22) continue;
      const pt = projectWorld(p.x, 2.22, p.y);
      if (!pt) continue;
      rawLabels.push({
        id: p.id,
        text: p.code,
        sx: pt.sx,
        sy: pt.sy,
        depth: pt.depth,
        kind: isNeighbor ? 'neighbor' : 'bandmate',
      });
    }

    return deoverlapLabels(rawLabels);
  }

  /**
   * Renders the full marching band in True 3D Real View from any Stadium Camera Angle
   * (used by `03 Timeline` when `3D Real View` is toggled ON!).
   */
  public renderStadiumOverview(opts: {
    width: number;
    height: number;
    cameraAngle: CameraAngleId;
    performers: Performer[];
    instMap: Map<string, InstrumentDefinition>;
    venue: VenueConfig;
    fieldTheme: FieldThemeId;
    uniformColors: UniformColors;
    elapsedSec: number;
    bpm: number;
    isMoving: boolean;
    lightingMood?: LightingMood;
    orbitYawDeg?: number;
    orbitTilt?: number;
    zoom?: number;
    props?: PropObject[];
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
  }) {
    const {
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
      lightingMood = 'golden',
      orbitYawDeg = 0,
      orbitTilt = 1,
      zoom = 1,
      props = [],
      bandLogoUrl,
      flagImageUrl,
      backdropImageUrl,
      paradeLandmarks,
    } = opts;

    this.resize(width, height);
    this.syncLighting(lightingMood, venue);
    this.syncFieldAndStadium(venue, fieldTheme, lightingMood !== 'night', bandLogoUrl, paradeLandmarks);
    this.syncPerformers(performers, instMap, uniformColors, flagImageUrl);
    this.syncProps(props, null, bandLogoUrl, backdropImageUrl);
    this.syncAbsentHoles(performers, elapsedSec);

    if (this.fieldTex) {
      this.fieldTex.offset.x =
        venue.type === 'parade' && fieldTheme === 'street-asphalt' && isMoving
          ? (elapsedSec * (Math.max(60, bpm) / 60) * 0.0032) % 1
          : 0;
    }
    this.beaconGroup.visible = false;

    // In Street Parade mode, automatically keep the camera centered directly on the marching band!
    let cx = venue.width / 2;
    let cz = venue.height / 2;
    if (venue.type === 'parade' && performers.length > 0) {
      let sumX = 0;
      let sumZ = 0;
      let count = 0;
      for (const p of performers) {
        if (p.isAbsent) continue;
        sumX += p.x;
        sumZ += p.y;
        count++;
      }
      if (count > 0) {
        cx = sumX / count;
        cz = sumZ / count;
      }
    }
    this.camera.fov = 44;

    const targetPos = new THREE.Vector3();
    if (cameraAngle === 'top-down') {
      targetPos.set(cx, Math.max(venue.width, venue.height) * 0.92, cz + 0.01);
    } else if (cameraAngle === 'high-bleachers') {
      targetPos.set(cx, 38, venue.height + 44);
    } else if (cameraAngle === 'back-field') {
      targetPos.set(cx, 24, -36);
    } else if (cameraAngle === 'left-sideline') {
      targetPos.set(-34, 20, cz + 14);
    } else if (cameraAngle === 'right-sideline') {
      targetPos.set(venue.width + 34, 20, cz + 14);
    } else {
      targetPos.set(cx, 24, venue.height + 38);
    }

    // Apply full 360° horizontal orbit + vertical tilt (low portrait <-> bird's-eye) around field center!
    if (cameraAngle !== 'top-down') {
      const clampedTilt = Math.max(0.22, Math.min(2.0, orbitTilt));
      targetPos.y = Math.max(2.6, targetPos.y * clampedTilt);
      if (Math.abs(orbitYawDeg) > 0.05) {
        const rad = (orbitYawDeg * Math.PI) / 180;
        const dx = targetPos.x - cx;
        const dz = targetPos.z - cz;
        targetPos.x = cx + dx * Math.cos(rad) - dz * Math.sin(rad);
        targetPos.z = cz + dx * Math.sin(rad) + dz * Math.cos(rad);
      }
    }

    // Apply live zoom (0.6x..2.8x) smoothly by scaling distance from the field center!
    const clampedZoom = Math.max(0.55, Math.min(2.8, zoom));
    if (Math.abs(clampedZoom - 1) > 0.005) {
      const lookTarget = new THREE.Vector3(cx, 0.8, cz);
      targetPos.sub(lookTarget).multiplyScalar(1 / clampedZoom).add(lookTarget);
      targetPos.y = Math.max(2.6, targetPos.y);
    }

    // Smooth damped 3D camera swoop between angles!
    if (!this.camInitialized || this.smoothCamPos.distanceTo(targetPos) > 140) {
      this.smoothCamPos.copy(targetPos);
      this.camInitialized = true;
    } else {
      this.smoothCamPos.lerp(targetPos, 0.16);
    }

    this.camera.position.copy(this.smoothCamPos);
    this.camera.lookAt(cx, 0.8, cz);
    this.camera.updateProjectionMatrix();

    for (const p of performers) {
      const rig = this.rigs.get(p.id);
      if (!rig) continue;
      rig.root.visible = !p.isAbsent;
      if (!rig.root.visible) continue;

      rig.root.position.set(p.x, 0, p.y);
      // Scale marchers 1.55x on the full-field 3D Stage so uniforms, faces & instruments stay super clear and vivid!
      rig.root.scale.setScalar(1.55);
      const isBass = p.instrumentId.toLowerCase().includes('bass') || p.instrumentId.toLowerCase().includes('bombo');
      const normA = (((p.facingAngle % (Math.PI * 2)) + Math.PI * 2) % (Math.PI * 2));
      const effA = isBass && Math.abs(normA - Math.PI / 2) < 0.35 ? 0 : p.facingAngle;
      rig.root.rotation.y = Math.atan2(Math.cos(effA), Math.sin(effA));
      animateMarcherRig(rig, {
        elapsedSec,
        bpm,
        isMoving,
        action: p.currentAction,
        isNeighbor: false,
        isSelf: false,
      });
    }

    this.renderer.render(this.scene, this.camera);
  }

  private syncProps(
    props: PropObject[],
    selectedPropId: string | null,
    bandLogoUrl?: string,
    backdropImageUrl?: string
  ) {
    const logoKey = bandLogoUrl ? `${bandLogoUrl.length}:${bandLogoUrl.slice(-24)}` : '';
    const bdKey = backdropImageUrl ? `${backdropImageUrl.length}:${backdropImageUrl.slice(-24)}` : '';
    const sig = `${selectedPropId ?? ''}:${logoKey}:${bdKey}|${props
      .map((pr) => `${pr.id}:${pr.x.toFixed(2)}:${pr.y.toFixed(2)}:${pr.width}:${pr.height}:${pr.wallHeight ?? 3}:${pr.rotation}:${pr.color}`)
      .join(',')}`;
    if (this.propSignature === sig) return;
    this.propSignature = sig;

    this.propsGroup.clear();
    for (const pr of props) {
      const h = Math.max(0.8, pr.wallHeight ?? 3.2);
      const isSel = pr.id === selectedPropId;
      const baseMat = new THREE.MeshStandardMaterial({
        color: pr.color || '#a855f7',
        roughness: 0.55,
        metalness: 0.1,
        emissive: isSel ? '#38bdf8' : '#000000',
        emissiveIntensity: isSel ? 0.3 : 0,
      });

      const isPodium = pr.type === 'podium' || pr.label.toLowerCase().includes('podium');
      const isBackdrop =
        pr.type === 'backdrop' ||
        pr.type === 'banner' ||
        pr.label.toLowerCase().includes('backdrop');

      const faceTex = isBackdrop
        ? this.getBackdropTexture(pr.color || '#1e293b', backdropImageUrl)
        : isPodium
        ? this.getPodiumLogoTexture(pr.color || '#0ea5e9', bandLogoUrl)
        : null;

      let materials: THREE.Material | THREE.Material[] = baseMat;
      if (faceTex) {
        const logoFaceMat = new THREE.MeshStandardMaterial({
          map: faceTex,
          roughness: 0.42,
          metalness: 0.08,
          emissive: isSel ? '#38bdf8' : '#000000',
          emissiveIntensity: isSel ? 0.2 : 0,
        });
        // BoxGeometry face order: +x, -x, +y, -y, +z (front audience), -z (back field)
        materials = [baseMat, baseMat, baseMat, baseMat, logoFaceMat, logoFaceMat];
      }

      const mesh = new THREE.Mesh(
        new THREE.BoxGeometry(Math.max(0.8, pr.width), h, Math.max(0.6, pr.height)),
        materials
      );
      mesh.position.set(pr.x, h / 2, pr.y);
      mesh.rotation.y = -(pr.rotation || 0);
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      this.propsGroup.add(mesh);
    }
  }

  /**
   * Renders the interactive True 3D Stadium for `02 Stage` (FieldCanvas) with
   * smooth zoom & pan, real 3D props, glowing selection rings, Solo Spotlight,
   * and returns exact 3D projection & ground-plane raycast functions!
   */
  public renderStage3D(opts: {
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
  }): Stage3DProjector {
    const {
      width,
      height,
      cameraAngle,
      zoom,
      panX,
      panY,
      orbitYawDeg = 0,
      orbitTilt = 1,
      performers,
      props,
      selectedPropId,
      selectedIds,
      hoveredIds,
      soloCategory,
      instMap,
      venue,
      fieldTheme,
      uniformColors,
      elapsedSec,
      isAnimating,
      lightingMood,
      focusWorldPos,
      selfId,
      bandLogoUrl,
      flagImageUrl,
      backdropImageUrl,
      paradeLandmarks,
    } = opts;

    this.resize(width, height);
    this.syncLighting(lightingMood, venue);
    this.syncFieldAndStadium(venue, fieldTheme, lightingMood !== 'night', bandLogoUrl, paradeLandmarks);
    this.syncPerformers(performers, instMap, uniformColors, flagImageUrl);
    this.syncProps(props, selectedPropId, bandLogoUrl, backdropImageUrl);
    this.syncAbsentHoles(performers, elapsedSec);

    if (this.fieldTex) {
      this.fieldTex.offset.x =
        venue.type === 'parade' && fieldTheme === 'street-asphalt' && isAnimating
          ? (elapsedSec * 0.008) % 1
          : 0;
    }
    this.beaconGroup.visible = false;

    const safeZoom = Math.max(0.45, Math.min(4.5, zoom));
    // In Street/Oval Parade mode, anchor the 3D Stage camera directly on the marching band's center!
    let cx = venue.width / 2;
    let cz = venue.height / 2;
    if (venue.type === 'parade' && performers.length > 0) {
      let sx = 0;
      let sz = 0;
      let n = 0;
      for (const p of performers) {
        if (p.isAbsent) continue;
        sx += p.x;
        sz += p.y;
        n++;
      }
      if (n > 0) {
        cx = sx / n;
        cz = sz / n;
      }
    }

    // Map screen pan pixels smoothly into world yard offsets (intuitive 2D pan over 3D turf!)
    const yardsPerPx = (venue.width / Math.max(320, width)) / safeZoom;
    let panWorldX = -panX * yardsPerPx;
    let panWorldZ = -panY * yardsPerPx;
    if (cameraAngle === 'back-field') {
      panWorldX = -panWorldX;
      panWorldZ = -panWorldZ;
    } else if (cameraAngle === 'left-sideline') {
      const tmp = panWorldX;
      panWorldX = -panWorldZ;
      panWorldZ = tmp;
    } else if (cameraAngle === 'right-sideline') {
      const tmp = panWorldX;
      panWorldX = panWorldZ;
      panWorldZ = -tmp;
    }

    const tx = focusWorldPos ? focusWorldPos.x : cx + panWorldX;
    const tz = focusWorldPos ? focusWorldPos.y : cz + panWorldZ;

    // Base camera offset vector scaled smoothly by 1 / zoom so scrolling in dollies closer!
    let offX = 0;
    let offY = 26;
    let offZ = 42;
    if (cameraAngle === 'top-down') {
      offX = 0;
      offY = Math.max(venue.width, venue.height) * 0.92;
      offZ = 0.02;
    } else if (cameraAngle === 'high-bleachers') {
      offX = 0;
      offY = 40;
      offZ = 46;
    } else if (cameraAngle === 'back-field') {
      offX = 0;
      offY = 26;
      offZ = -42;
    } else if (cameraAngle === 'left-sideline') {
      offX = -46;
      offY = 22;
      offZ = 10;
    } else if (cameraAngle === 'right-sideline') {
      offX = 46;
      offY = 22;
      offZ = 10;
    }

    // Apply interactive 3D Orbit Yaw (rotate around band to view sideways/profile/back!) & Tilt (low portrait <-> bird's-eye!)
    if (cameraAngle !== 'top-down') {
      const clampedTilt = Math.max(0.22, Math.min(2.1, orbitTilt));
      offY *= clampedTilt;
      if (Math.abs(orbitYawDeg) > 0.05) {
        const rad = (orbitYawDeg * Math.PI) / 180;
        const cos = Math.cos(rad);
        const sin = Math.sin(rad);
        const rx = offX * cos - offZ * sin;
        const rz = offX * sin + offZ * cos;
        offX = rx;
        offZ = rz;
      }
    }

    this.camera.fov = 44;
    this.camera.position.set(
      tx + offX / safeZoom,
      Math.max(2.6, offY / safeZoom),
      tz + offZ / safeZoom
    );
    this.camera.lookAt(tx, 0.5, tz);
    this.camera.updateProjectionMatrix();
    this.camera.updateMatrixWorld();

    for (const p of performers) {
      const rig = this.rigs.get(p.id);
      if (!rig) continue;
      const instCat = instMap.get(p.instrumentId)?.category;
      const dimmedBySolo =
        soloCategory && soloCategory !== 'all' && instCat !== soloCategory;
      // Keep ALL players visible during Row/Col hover so no performer is ever hidden or forgotten!
      rig.root.visible = !p.isAbsent && !dimmedBySolo;
      if (!rig.root.visible) continue;

      rig.root.position.set(p.x, 0, p.y);
      // Scale marchers 1.55x on the full-field 3D Stage so uniforms, faces & instruments stay super clear and vivid!
      rig.root.scale.setScalar(1.55);
      const isBass =
        p.instrumentId.toLowerCase().includes('bass') ||
        p.instrumentId.toLowerCase().includes('bombo');
      const normA = (((p.facingAngle % (Math.PI * 2)) + Math.PI * 2) % (Math.PI * 2));
      // Stationary Front Pit / Wing / Back Ensemble players always face Front toward the audience!
      const effA = p.isStationary
        ? Math.PI / 2
        : isBass && Math.abs(normA - Math.PI / 2) < 0.35
        ? 0
        : p.facingAngle;
      rig.root.rotation.y = Math.atan2(Math.cos(effA), Math.sin(effA));

      const isSel = selectedIds.has(p.id) || hoveredIds.has(p.id);
      animateMarcherRig(rig, {
        elapsedSec,
        bpm: 120,
        isMoving: isAnimating,
        action: p.currentAction,
        isNeighbor: isSel,
        isSelf: selfId === p.id,
      });
    }

    this.renderer.render(this.scene, this.camera);

    const cam = this.camera;
    const rc = this.raycaster;
    const plane = this.groundPlane;
    const tmpProj = new THREE.Vector3();
    const tmpHit = new THREE.Vector3();
    const tmpNdc = new THREE.Vector2();
    const focalPx = (height * 0.5) / Math.tan((cam.fov * Math.PI) / 360);

    return {
      project: (wx: number, wy: number) => {
        tmpProj.set(wx, 0, wy);
        const dist = Math.max(1, tmpProj.distanceTo(cam.position));
        tmpProj.project(cam);
        return {
          sx: (tmpProj.x * 0.5 + 0.5) * width,
          sy: (-tmpProj.y * 0.5 + 0.5) * height,
          scale: focalPx / dist,
        };
      },
      unproject: (sx: number, sy: number) => {
        tmpNdc.set((sx / Math.max(1, width)) * 2 - 1, -(sy / Math.max(1, height)) * 2 + 1);
        rc.setFromCamera(tmpNdc, cam);
        if (rc.ray.intersectPlane(plane, tmpHit)) {
          return { x: tmpHit.x, y: tmpHit.z };
        }
        return { x: cx, y: cz };
      },
    };
  }

  public dispose() {
    this.renderer.dispose();
  }
}

/**
 * 2D Screen-Space Label Collision Solver (Phase V2-D):
 * Sorts labels nearest-first, then gently nudges any colliding label upward
 * so `TB-1`, `TB-2`, and `NEXT SPOT` NEVER stack on top of each other!
 */
export function deoverlapLabels(labels: ProjectedLabel[]): ProjectedLabel[] {
  const sorted = [...labels].sort((a, b) => a.depth - b.depth);
  const placed: Array<{ x: number; y: number; w: number; h: number }> = [];
  const result: ProjectedLabel[] = [];

  for (const lbl of sorted) {
    const w = Math.max(40, lbl.text.length * 7.5 + 16);
    const h = 19;
    let sy = lbl.sy;

    for (let attempt = 0; attempt < 6; attempt++) {
      const collides = placed.some(
        (b) => Math.abs(lbl.sx - b.x) < (w + b.w) * 0.5 && Math.abs(sy - b.y) < (h + b.h) * 0.52
      );
      if (!collides) break;
      sy -= h + 3;
    }

    placed.push({ x: lbl.sx, y: sy, w, h });
    result.push({ ...lbl, sy });
  }

  return result;
}
