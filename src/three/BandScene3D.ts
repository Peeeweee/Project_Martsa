import * as THREE from 'three';
import { FIELD_THEMES } from '../data/themes';
import type {
  CameraAngleId,
  FieldThemeId,
  InstrumentDefinition,
  Performer,
  UniformColors,
  VenueConfig,
} from '../types/band';
import {
  animateMarcherRig,
  createMarcherRig,
  type MarcherRigHandle,
} from './MarcherRig';

export type LightingMood = 'golden' | 'midday' | 'night';

export interface ProjectedLabel {
  id: string;
  text: string;
  sx: number;
  sy: number;
  depth: number;
  kind: 'neighbor' | 'bandmate' | 'next-spot';
}

/**
 * Generates a crisp high-resolution 2D CanvasTexture for the 3D field floor:
 * mowed turf stripes (or asphalt/gym court), major/minor yard lines, hashes, and sidelines.
 */
function buildFieldTexture(venue: VenueConfig, fieldTheme: FieldThemeId, sunlightMode: boolean): THREE.CanvasTexture {
  const texW = 2048;
  const texH = 1024;
  const c = document.createElement('canvas');
  c.width = texW;
  c.height = texH;
  const ctx = c.getContext('2d')!;
  const theme = FIELD_THEMES[fieldTheme] ?? FIELD_THEMES['turf-green'];

  // Base surface + mowed 5-yard stripes
  const baseA = sunlightMode ? '#16a34a' : theme.surface;
  const baseB = sunlightMode ? '#15803d' : theme.surfaceAlt;
  const cols = Math.max(8, Math.round(venue.width / 5));
  const stripeW = texW / cols;
  for (let i = 0; i < cols; i++) {
    ctx.fillStyle = i % 2 === 0 ? baseA : baseB;
    ctx.fillRect(i * stripeW, 0, stripeW + 1, texH);
  }

  // Subtle turf grain
  ctx.fillStyle = 'rgba(255,255,255,0.025)';
  for (let i = 0; i < 600; i++) {
    ctx.fillRect((i * 197) % texW, (i * 353) % texH, 3, 2);
  }

  const toX = (wx: number) => (wx / venue.width) * texW;
  const toY = (wy: number) => (wy / venue.height) * texH;

  // Yard lines every 5 yards
  for (let gx = 0; gx <= venue.width; gx += 5) {
    const isMajor = gx % 10 === 0;
    ctx.strokeStyle = isMajor ? 'rgba(255,255,255,0.82)' : 'rgba(250,204,21,0.48)';
    ctx.lineWidth = isMajor ? 4 : 2;
    if (!isMajor) ctx.setLineDash([12, 10]);
    else ctx.setLineDash([]);
    ctx.beginPath();
    ctx.moveTo(toX(gx), 0);
    ctx.lineTo(toX(gx), texH);
    ctx.stroke();
  }
  ctx.setLineDash([]);

  // Outer sidelines
  ctx.strokeStyle = 'rgba(255,255,255,0.92)';
  ctx.lineWidth = 6;
  ctx.strokeRect(3, 3, texW - 6, texH - 6);

  // Front & Back Hashes
  ctx.strokeStyle = 'rgba(255,255,255,0.55)';
  ctx.lineWidth = 3;
  ctx.setLineDash([16, 16]);
  for (const frac of [0.35, 0.65]) {
    ctx.beginPath();
    ctx.moveTo(0, toY(venue.height * frac));
    ctx.lineTo(texW, toY(venue.height * frac));
    ctx.stroke();
  }
  ctx.setLineDash([]);

  // Crisp painted yard numbers along front & back sidelines
  const markers = venue.markers;
  const frontMax = Math.max(20, Math.min(100, markers?.frontMarkerMax ?? 50));
  const markerCount = Math.max(1, Math.min(21, Math.round(frontMax / 10) * 2 - 1));
  const startX = venue.type === 'football' ? 10 : 0;
  const endX = venue.type === 'football' ? venue.width - 10 : venue.width;
  const playableW = endX - startX;
  const intervals = markerCount + 1;

  ctx.fillStyle = 'rgba(255,255,255,0.85)';
  ctx.font = '800 36px ui-monospace, SFMono-Regular, monospace';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  for (let i = 1; i <= markerCount; i++) {
    const wx = startX + (playableW * i) / intervals;
    const distFromCenter = Math.abs(i - Math.ceil(markerCount / 2));
    const val = Math.max(5, frontMax - distFromCenter * 10);
    ctx.fillText(String(val), toX(wx), texH * 0.88);
    ctx.fillText(String(val), toX(wx), texH * 0.12);
  }

  const tex = new THREE.CanvasTexture(c);
  tex.anisotropy = 8;
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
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
  private hemiLight: THREE.HemisphereLight;

  private fieldGroup = new THREE.Group();
  private markersGroup = new THREE.Group();
  private stadiumGroup = new THREE.Group();
  private performersGroup = new THREE.Group();
  private beaconGroup = new THREE.Group();

  private rigs = new Map<string, MarcherRigHandle>();
  private rigSignature = '';
  private fieldSignature = '';
  private lastLightingKey = '';
  private smoothCamPos = new THREE.Vector3();
  private camInitialized = false;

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

    // Lighting
    this.hemiLight = new THREE.HemisphereLight('#bae6fd', '#14532d', 0.85);
    this.scene.add(this.hemiLight);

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
    const w = Math.max(16, Math.round(width));
    const h = Math.max(16, Math.round(height));
    if (this.canvas.width !== w || this.canvas.height !== h) {
      this.renderer.setPixelRatio(1);
      this.renderer.setSize(w, h, false);
      this.camera.aspect = w / h;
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

  private syncFieldAndStadium(venue: VenueConfig, fieldTheme: FieldThemeId, sunlightMode: boolean) {
    const sig = `${venue.type}:${venue.width}:${venue.height}:${fieldTheme}:${sunlightMode}:${JSON.stringify(venue.markers ?? {})}`;
    if (this.fieldSignature === sig) return;
    this.fieldSignature = sig;

    this.fieldGroup.clear();
    this.markersGroup.clear();
    this.stadiumGroup.clear();

    const W = venue.width;
    const H = venue.height;

    // 1. Outer Stadium Apron Ground
    const apron = new THREE.Mesh(
      new THREE.PlaneGeometry(W + 90, H + 90),
      new THREE.MeshStandardMaterial({
        color: sunlightMode ? '#14532d' : '#0b2418',
        roughness: 0.92,
      })
    );
    apron.rotation.x = -Math.PI / 2;
    apron.position.set(W / 2, -0.02, H / 2);
    apron.receiveShadow = true;
    this.fieldGroup.add(apron);

    // 2. Main Textured Field Surface
    const tex = buildFieldTexture(venue, fieldTheme, sunlightMode);
    const fieldMesh = new THREE.Mesh(
      new THREE.PlaneGeometry(W, H),
      new THREE.MeshStandardMaterial({ map: tex, roughness: 0.85, metalness: 0.02 })
    );
    fieldMesh.rotation.x = -Math.PI / 2;
    fieldMesh.position.set(W / 2, 0, H / 2);
    fieldMesh.receiveShadow = true;
    this.fieldGroup.add(fieldMesh);

    // 3. 3D Standing Sideline Markers (Yard Tents, Cones, Pylons & Tall Center 50 Cone!)
    const markers = venue.markers;
    if (markers) {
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
          ? -1.2
          : markers.frontMarkerPosition === 'on-zero'
          ? 0
          : 1.5;

      const addMarker = (mx: number, mz: number, style: string, color: string) => {
        const mat = new THREE.MeshStandardMaterial({ color, roughness: 0.45 });
        let mesh: THREE.Object3D;
        if (style === 'tall-cone') {
          const g = new THREE.Group();
          const cone = new THREE.Mesh(new THREE.ConeGeometry(0.28, 1.05, 12), mat);
          cone.position.y = 0.525;
          cone.castShadow = true;
          const stripe = new THREE.Mesh(
            new THREE.CylinderGeometry(0.14, 0.19, 0.16, 12),
            new THREE.MeshBasicMaterial({ color: '#ffffff' })
          );
          stripe.position.y = 0.52;
          g.add(cone, stripe);
          mesh = g;
        } else if (style === 'cone') {
          const cone = new THREE.Mesh(new THREE.ConeGeometry(0.24, 0.42, 12), mat);
          cone.position.y = 0.21;
          cone.castShadow = true;
          mesh = cone;
        } else if (style === 'pylon') {
          const pylon = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.65, 0.22), mat);
          pylon.position.y = 0.325;
          pylon.castShadow = true;
          mesh = pylon;
        } else {
          // Classic A-Frame Yard Tent Marker
          const tent = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.48, 0.24), mat);
          tent.position.y = 0.24;
          tent.castShadow = true;
          mesh = tent;
        }
        mesh.position.set(mx, 0, mz);
        this.markersGroup.add(mesh);
      };

      const centerIdx = Math.ceil(markerCount / 2);
      for (let i = 1; i <= markerCount; i++) {
        const mx = startX + (playableW * i) / intervals;
        const isCenter = i === centerIdx;
        const st = isCenter ? cStyle : mStyle;
        const col = isCenter ? cColor : mColor;
        addMarker(mx, H + offsetY, st, col);
        addMarker(mx, -offsetY, st, col);
      }
    }

    // 4. Stadium Bleachers & Light Towers (Front Press Box & Back Stands)
    const standMat = new THREE.MeshStandardMaterial({
      color: sunlightMode ? '#475569' : '#1e293b',
      roughness: 0.85,
    });
    const tierMat = new THREE.MeshStandardMaterial({
      color: sunlightMode ? '#64748b' : '#334155',
      roughness: 0.8,
    });
    for (const side of [-1, 1]) {
      const zBase = side === 1 ? H + 14 : -14;
      for (let t = 0; t < 4; t++) {
        const tier = new THREE.Mesh(new THREE.BoxGeometry(W + 12, 1.6, 3.2), t % 2 === 0 ? standMat : tierMat);
        tier.position.set(W / 2, 0.8 + t * 1.5, zBase + side * t * 3.0);
        this.stadiumGroup.add(tier);
      }
      // 3 Stadium Floodlight Towers per side
      for (const fx of [W * 0.2, W * 0.5, W * 0.8]) {
        const pole = new THREE.Mesh(
          new THREE.CylinderGeometry(0.32, 0.45, 22, 8),
          standMat
        );
        pole.position.set(fx, 11, zBase + side * 13);
        const lamp = new THREE.Mesh(
          new THREE.BoxGeometry(4.2, 1.4, 0.6),
          new THREE.MeshBasicMaterial({ color: sunlightMode ? '#f8fafc' : '#fef9c3' })
        );
        lamp.position.set(fx, 22, zBase + side * 12.6);
        this.stadiumGroup.add(pole, lamp);
      }
    }
  }

  private syncPerformers(
    performers: Performer[],
    instMap: Map<string, InstrumentDefinition>,
    uniformColors: UniformColors
  ) {
    const sig = `${uniformColors.jacket}:${uniformColors.trousers}:${uniformColors.plume}:${uniformColors.bib}:${uniformColors.flag}|${performers
      .map((p) => `${p.id}:${p.instrumentId}:${p.isStationary ? 1 : 0}`)
      .join(',')}`;
    if (this.rigSignature === sig) return;
    this.rigSignature = sig;

    this.performersGroup.clear();
    this.rigs.clear();

    for (const p of performers) {
      const inst = instMap.get(p.instrumentId);
      const rig = createMarcherRig(inst, uniformColors, Boolean(p.isStationary));
      this.rigs.set(p.id, rig);
      this.performersGroup.add(rig.root);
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
    } = opts;

    this.resize(width, height);
    this.syncLighting(sunlightMode ? 'midday' : 'night', venue);
    this.syncFieldAndStadium(venue, fieldTheme, sunlightMode);
    this.syncPerformers(allPerformers, instMap, uniformColors);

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
    } = opts;

    this.resize(width, height);
    this.syncLighting(lightingMood, venue);
    this.syncFieldAndStadium(venue, fieldTheme, lightingMood !== 'night');
    this.syncPerformers(performers, instMap, uniformColors);
    this.beaconGroup.visible = false;

    const cx = venue.width / 2;
    const cz = venue.height / 2;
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

    // Apply optional live 3D orbit offset around field center!
    if (Math.abs(orbitYawDeg) > 0.1 && cameraAngle !== 'top-down') {
      const rad = (orbitYawDeg * Math.PI) / 180;
      const dx = targetPos.x - cx;
      const dz = targetPos.z - cz;
      targetPos.x = cx + dx * Math.cos(rad) - dz * Math.sin(rad);
      targetPos.z = cz + dx * Math.sin(rad) + dz * Math.cos(rad);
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
