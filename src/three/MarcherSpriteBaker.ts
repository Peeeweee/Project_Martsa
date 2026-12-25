import * as THREE from 'three';
import type { CameraAngleId, InstrumentDefinition, UniformColors } from '../types/band';
import { animateMarcherRig, createMarcherRig } from './MarcherRig';

/**
 * 3D-to-2D Studio Sprite Baker for `02 Stage` (FieldCanvas):
 * Uses a tiny offscreen Three.js WebGL studio (3-point lighting, alpha background)
 * to render crisp, Pyware-grade 3D-lit human marcher + instrument snapshots from
 * 8 facing angles and caches them as lightweight 2D canvases (< 0.4ms per frame to draw 60+ players!).
 */
class MarcherSpriteBaker {
  private renderer: THREE.WebGLRenderer | null = null;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private stageGroup = new THREE.Group();
  private cache = new Map<string, HTMLCanvasElement>();
  private cacheVersion = 0;
  private webglBroken = false;
  private spriteSize = 144;

  constructor() {
    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(34, 1, 0.1, 40);

    // Warm, bright 3-Point Studio Lighting so uniforms, skin, brass horns & silk flags pop cleanly!
    const hemi = new THREE.HemisphereLight('#ffffff', '#64748b', 1.45);
    const key = new THREE.DirectionalLight('#fffdf5', 1.85);
    key.position.set(4, 7, 5);
    const fill = new THREE.DirectionalLight('#e0f2fe', 0.95);
    fill.position.set(-5, 4, 4);
    this.scene.add(hemi, key, fill, this.stageGroup);
  }

  private ensureRenderer(): THREE.WebGLRenderer | null {
    if (this.webglBroken) return null;
    if (this.renderer) return this.renderer;
    try {
      const c = document.createElement('canvas');
      this.renderer = new THREE.WebGLRenderer({
        canvas: c,
        antialias: true,
        alpha: true,
        preserveDrawingBuffer: true,
      });
      this.renderer.setPixelRatio(1);
      this.renderer.setSize(this.spriteSize, this.spriteSize, false);
      this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
      this.renderer.toneMappingExposure = 1.16;
      return this.renderer;
    } catch {
      this.webglBroken = true;
      return null;
    }
  }

  public getSprite(
    inst: InstrumentDefinition | undefined,
    uniformColors: UniformColors,
    facingAngle: number,
    isStationary: boolean,
    cameraAngle: CameraAngleId,
    isTopDown: boolean
  ): HTMLCanvasElement | null {
    const renderer = this.ensureRenderer();
    if (!renderer) return null;

    // Authentic marching drumline exception: Bass Drums / Bombos stand sideways when facing Front
    // so their big round drum heads project straight toward the audience / Press Box!
    const isBassDrum = (inst?.id ?? '').toLowerCase().includes('bass') || (inst?.id ?? '').toLowerCase().includes('bombo');
    const norm = (((facingAngle % (Math.PI * 2)) + Math.PI * 2) % (Math.PI * 2));
    const isFacingFront = Math.abs(norm - Math.PI / 2) < 0.35;
    const effectiveAngle = isBassDrum && isFacingFront ? 0 : norm;

    const bucket = Math.round((effectiveAngle / (Math.PI * 2)) * 8) % 8;
    const camKey = isTopDown ? 'top' : cameraAngle;

    const key = `${this.cacheVersion}|${inst?.id ?? 'def'}|${inst?.defaultColor ?? ''}|${
      uniformColors.jacket
    }|${uniformColors.trousers}|${uniformColors.bib}|${uniformColors.plume}|${uniformColors.flag}|${
      isStationary ? 1 : 0
    }|${camKey}|${bucket}`;

    const existing = this.cache.get(key);
    if (existing) return existing;

    // Cap cache size to keep memory lean
    if (this.cache.size > 320) {
      this.cache.clear();
    }

    this.stageGroup.clear();
    const rig = createMarcherRig(inst, uniformColors, isStationary);
    animateMarcherRig(rig, {
      elapsedSec: 0.35,
      bpm: 120,
      isMoving: false,
      isNeighbor: false,
      isSelf: false,
    });

    const quantizedAngle = (bucket / 8) * Math.PI * 2;
    rig.root.rotation.y = Math.atan2(Math.cos(quantizedAngle), Math.sin(quantizedAngle));
    this.stageGroup.add(rig.root);

    // Position studio camera to match the 02 Stage perspective angle!
    if (isTopDown || cameraAngle === 'top-down') {
      this.camera.position.set(0, 4.6, 1.05);
      this.camera.lookAt(0, 0.9, 0);
    } else if (cameraAngle === 'high-bleachers') {
      this.camera.position.set(0, 3.1, 3.6);
      this.camera.lookAt(0, 1.02, 0);
    } else if (cameraAngle === 'back-field') {
      this.camera.position.set(0, 2.2, -4.1);
      this.camera.lookAt(0, 1.02, 0);
    } else if (cameraAngle === 'left-sideline') {
      this.camera.position.set(-4.1, 2.2, 0.8);
      this.camera.lookAt(0, 1.02, 0);
    } else if (cameraAngle === 'right-sideline') {
      this.camera.position.set(4.1, 2.2, 0.8);
      this.camera.lookAt(0, 1.02, 0);
    } else {
      // front-press (default classic 2.5D Press Box angle)
      this.camera.position.set(0, 2.15, 4.15);
      this.camera.lookAt(0, 1.02, 0);
    }

    renderer.setClearColor(0x000000, 0);
    renderer.clear();
    renderer.render(this.scene, this.camera);

    // Snapshot into a fast 2D canvas
    const snap = document.createElement('canvas');
    snap.width = this.spriteSize;
    snap.height = this.spriteSize;
    const sctx = snap.getContext('2d');
    if (sctx) {
      sctx.drawImage(renderer.domElement, 0, 0);
    }

    this.cache.set(key, snap);
    return snap;
  }
}

let singletonBaker: MarcherSpriteBaker | null = null;

export function getBakedMarcherSprite(
  inst: InstrumentDefinition | undefined,
  uniformColors: UniformColors,
  facingAngle: number,
  isStationary: boolean,
  cameraAngle: CameraAngleId,
  isTopDown: boolean
): HTMLCanvasElement | null {
  if (!singletonBaker) {
    singletonBaker = new MarcherSpriteBaker();
  }
  return singletonBaker.getSprite(inst, uniformColors, facingAngle, isStationary, cameraAngle, isTopDown);
}
