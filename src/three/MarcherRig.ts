import * as THREE from 'three';
import type { InstrumentDefinition, UniformColors } from '../types/band';

/**
 * Shared reusable Three.js geometries using smooth anatomical CapsuleGeometry
 * and sculpted Lathe/Cylinder shapes so 100+ real-looking marching band humans
 * render at a silky 60 FPS with ZERO cyborg/robot artifacts!
 */
interface SharedGeoPool {
  shoe: THREE.BoxGeometry;
  bootTop: THREE.CylinderGeometry;
  calf: THREE.CapsuleGeometry;
  thigh: THREE.CapsuleGeometry;
  pelvis: THREE.CylinderGeometry;
  torso: THREE.CylinderGeometry;
  jacketHem: THREE.CylinderGeometry;
  bib: THREE.BoxGeometry;
  epaulette: THREE.BoxGeometry;
  collar: THREE.CylinderGeometry;
  shoulderCap: THREE.SphereGeometry;
  upperArm: THREE.CapsuleGeometry;
  forearm: THREE.CapsuleGeometry;
  gauntlet: THREE.CylinderGeometry;
  hand: THREE.SphereGeometry;
  neck: THREE.CylinderGeometry;
  head: THREE.SphereGeometry;
  hairBack: THREE.SphereGeometry;
  shakoBody: THREE.CylinderGeometry;
  shakoBand: THREE.CylinderGeometry;
  shakoVisor: THREE.CylinderGeometry;
  plumeBase: THREE.ConeGeometry;
  plumeTop: THREE.SphereGeometry;
  sash: THREE.BoxGeometry;
  majSkirt: THREE.CylinderGeometry;
  groundRing: THREE.RingGeometry;
}

let geoPool: SharedGeoPool | null = null;

function getGeoPool(): SharedGeoPool {
  if (geoPool) return geoPool;
  geoPool = {
    shoe: new THREE.BoxGeometry(0.11, 0.08, 0.24),
    bootTop: new THREE.CylinderGeometry(0.064, 0.056, 0.22, 10),
    calf: new THREE.CapsuleGeometry(0.058, 0.32, 6, 10),
    thigh: new THREE.CapsuleGeometry(0.076, 0.32, 6, 10),
    pelvis: new THREE.CylinderGeometry(0.165, 0.175, 0.16, 12),
    torso: new THREE.CylinderGeometry(0.215, 0.16, 0.50, 14),
    jacketHem: new THREE.CylinderGeometry(0.165, 0.185, 0.12, 14),
    bib: new THREE.BoxGeometry(0.22, 0.34, 0.05),
    epaulette: new THREE.BoxGeometry(0.13, 0.032, 0.09),
    collar: new THREE.CylinderGeometry(0.095, 0.11, 0.075, 12),
    shoulderCap: new THREE.SphereGeometry(0.076, 10, 10),
    upperArm: new THREE.CapsuleGeometry(0.052, 0.22, 6, 10),
    forearm: new THREE.CapsuleGeometry(0.044, 0.20, 6, 10),
    gauntlet: new THREE.CylinderGeometry(0.052, 0.045, 0.11, 10),
    hand: new THREE.SphereGeometry(0.045, 10, 8),
    neck: new THREE.CylinderGeometry(0.054, 0.064, 0.10, 10),
    head: new THREE.SphereGeometry(0.126, 16, 14),
    hairBack: new THREE.SphereGeometry(0.128, 14, 12, 0, Math.PI * 2, 0, Math.PI * 0.46),
    shakoBody: new THREE.CylinderGeometry(0.136, 0.122, 0.23, 16),
    shakoBand: new THREE.CylinderGeometry(0.126, 0.124, 0.035, 16),
    shakoVisor: new THREE.CylinderGeometry(0.132, 0.132, 0.022, 12, 1, false, -Math.PI * 0.42, Math.PI * 0.84),
    plumeBase: new THREE.ConeGeometry(0.044, 0.22, 10),
    plumeTop: new THREE.SphereGeometry(0.046, 10, 8),
    sash: new THREE.BoxGeometry(0.39, 0.062, 0.23),
    majSkirt: new THREE.CylinderGeometry(0.165, 0.27, 0.30, 14),
    groundRing: new THREE.RingGeometry(0.38, 0.48, 24),
  };
  return geoPool;
}

export interface MarcherRigHandle {
  root: THREE.Group;
  bodyPivot: THREE.Group;
  leftHip: THREE.Group;
  leftKnee: THREE.Group;
  rightHip: THREE.Group;
  rightKnee: THREE.Group;
  leftShoulder: THREE.Group;
  leftElbow: THREE.Group;
  rightShoulder: THREE.Group;
  rightElbow: THREE.Group;
  headGroup: THREE.Group;
  plumeMesh?: THREE.Group;
  instrumentGroup: THREE.Group;
  flagClothGeo?: THREE.PlaneGeometry;
  flagBasePos?: Float32Array;
  batonGroup?: THREE.Group;
  neighborRing: THREE.Mesh;
  selfRing: THREE.Mesh;
  instrumentId: string;
  category: string;
  isStationary: boolean;
}

// Reusable PBR fabric & metal materials cached by key
const matCache = new Map<string, THREE.MeshStandardMaterial>();
function getMat(
  key: string,
  color: string | number,
  roughness = 0.78,
  metalness = 0.02,
  extra?: Partial<THREE.MeshStandardMaterialParameters>
): THREE.MeshStandardMaterial {
  const fullKey = `${key}:${color}:${roughness}:${metalness}`;
  let m = matCache.get(fullKey);
  if (!m) {
    m = new THREE.MeshStandardMaterial({
      color,
      roughness,
      metalness,
      ...extra,
    });
    matCache.set(fullKey, m);
  }
  return m;
}

/**
 * Builds realistic 3D marching band instruments, PH DLC Bell Lyres,
 * Stationary Pit Marimba/Table Lyre/Drumset, and billowing Color Guard Silk Flags!
 */
function buildInstrumentMesh(
  inst: InstrumentDefinition | undefined,
  secColor: string,
  flagColor: string,
  flagLogoTex?: THREE.Texture | null
): { group: THREE.Group; flagClothGeo?: THREE.PlaneGeometry; flagBasePos?: Float32Array; batonGroup?: THREE.Group } {
  const group = new THREE.Group();
  const id = (inst?.id ?? '').toLowerCase();
  const cat = inst?.category ?? 'brass';

  const brassMat = getMat('brass', '#facc15', 0.22, 0.86);
  const silverMat = getMat('silver', '#e2e8f0', 0.2, 0.85);
  const darkWoodMat = getMat('wood', '#1c1917', 0.55, 0.12);
  const rosewoodMat = getMat('rosewood', '#6b2f1a', 0.48, 0.08);
  const chromeMat = getMat('chrome', '#f8fafc', 0.16, 0.9);
  const drumHeadMat = getMat('drumhead', '#f8fafc', 0.45, 0.04);
  const drumShellMat = getMat('drumshell', secColor, 0.35, 0.25);
  const frameBlackMat = getMat('frameblk', '#18181b', 0.5, 0.45);

  // 1a. COLOR GUARD RIFLE (Competition white spinning wooden rifle with strap & bolt!)
  if (id.includes('rifle')) {
    const rifleWhiteMat = getMat('rifle-white', '#f8fafc', 0.35, 0.08);
    const strapMat = getMat('rifle-strap', '#18181b', 0.65, 0.12);
    const rifleGroup = new THREE.Group();
    rifleGroup.position.set(0.06, 1.32, 0.28);
    rifleGroup.rotation.z = -0.35;

    // Butt stock
    const butt = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.11, 0.045), rifleWhiteMat);
    butt.position.set(-0.32, -0.02, 0);
    butt.castShadow = true;
    // Neck + main body
    const body = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.068, 0.042), rifleWhiteMat);
    body.position.set(0.02, 0.01, 0);
    body.castShadow = true;
    // Tapered barrel tip
    const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.026, 0.34, 8), rifleWhiteMat);
    barrel.rotation.z = Math.PI / 2;
    barrel.position.set(0.36, 0.02, 0);
    // Black competition bolt & leather sling accent
    const bolt = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.024, 0.052), strapMat);
    bolt.position.set(-0.04, 0.05, 0);
    const strap = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.014, 0.048), strapMat);
    strap.position.set(0.04, -0.04, 0);
    rifleGroup.add(butt, body, barrel, bolt, strap);
    group.add(rifleGroup);
    return { group };
  }

  // 1b. COLOR GUARD SABRE (Polished chrome curved cavalry blade + sculpted knuckle-guard hilt!)
  if (id.includes('sabre') || id.includes('saber')) {
    const sabreGroup = new THREE.Group();
    sabreGroup.position.set(0.18, 1.34, 0.28);
    sabreGroup.rotation.z = -0.28;

    // Grip & pommel
    const grip = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, 0.16, 8), frameBlackMat);
    grip.position.set(-0.24, 0, 0);
    grip.rotation.z = Math.PI / 2;
    const guard = new THREE.Mesh(new THREE.TorusGeometry(0.075, 0.012, 8, 14, Math.PI), chromeMat);
    guard.position.set(-0.18, -0.01, 0);
    guard.rotation.z = Math.PI;
    // Tapered metallic blade
    const blade = new THREE.Mesh(new THREE.BoxGeometry(0.84, 0.026, 0.01), chromeMat);
    blade.position.set(0.24, 0.015, 0);
    blade.rotation.z = 0.05;
    blade.castShadow = true;
    const tip = new THREE.Mesh(new THREE.ConeGeometry(0.016, 0.12, 6), chromeMat);
    tip.rotation.z = -Math.PI / 2 + 0.05;
    tip.position.set(0.71, 0.036, 0);
    sabreGroup.add(grip, guard, blade, tip);
    group.add(sabreGroup);
    return { group };
  }

  // 1c. COLOR GUARD FLAG (6-ft silver pole + animated billowing silk cloth + optional Band Crest!)
  if (id.includes('flag') || cat === 'colorguard') {
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.016, 2.08, 8), silverMat);
    pole.position.set(0.22, 1.32, 0.24);
    pole.rotation.z = -0.18;
    pole.rotation.x = 0.12;
    pole.castShadow = true;
    group.add(pole);

    const silkGeo = new THREE.PlaneGeometry(0.92, 0.64, 8, 5);
    const silkMat = new THREE.MeshStandardMaterial({
      color: flagLogoTex ? '#ffffff' : flagColor || secColor || '#a855f7',
      map: flagLogoTex ?? null,
      emissive: flagColor || secColor || '#a855f7',
      emissiveIntensity: flagLogoTex ? 0.05 : 0.12,
      roughness: 0.48,
      metalness: 0.04,
      side: THREE.DoubleSide,
    });
    const silk = new THREE.Mesh(silkGeo, silkMat);
    silk.position.set(0.68, 1.90, 0.34);
    silk.rotation.y = 0.12;
    silk.castShadow = true;
    group.add(silk);

    const posAttr = silkGeo.attributes.position;
    const basePos = new Float32Array(posAttr.array.length);
    basePos.set(posAttr.array);
    return { group, flagClothGeo: silkGeo, flagBasePos: basePos };
  }

  // 2. MAJORETTE BATON
  if (cat === 'majorettes' || id.includes('majorette')) {
    const batonGroup = new THREE.Group();
    batonGroup.position.set(0.28, 1.24, 0.26);
    const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.76, 8), chromeMat);
    shaft.rotation.z = Math.PI * 0.34;
    const tip1 = new THREE.Mesh(new THREE.SphereGeometry(0.03, 8, 8), drumHeadMat);
    tip1.position.set(0.34, 0.17, 0);
    const tip2 = new THREE.Mesh(new THREE.SphereGeometry(0.024, 8, 8), drumHeadMat);
    tip2.position.set(-0.34, -0.17, 0);
    batonGroup.add(shaft, tip1, tip2);
    group.add(batonGroup);
    return { group, batonGroup };
  }

  // 3. SCHOOL BANNER
  if (id.includes('banner') || cat === 'props_crew') {
    const poleL = new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.016, 1.92, 6), brassMat);
    poleL.position.set(-0.28, 1.25, 0.26);
    const poleR = new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.016, 1.92, 6), brassMat);
    poleR.position.set(0.28, 1.25, 0.26);
    const cloth = new THREE.Mesh(
      new THREE.PlaneGeometry(0.56, 0.78),
      getMat('banner', secColor || '#f59e0b', 0.55, 0.08, { side: THREE.DoubleSide })
    );
    cloth.position.set(0, 1.72, 0.26);
    group.add(poleL, poleR, cloth);
    return { group };
  }

  // 4. DRUM MAJOR MACE
  if (cat === 'leadership') {
    const staff = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.013, 1.48, 8), chromeMat);
    staff.position.set(0.26, 1.12, 0.22);
    staff.rotation.z = -0.12;
    const globe = new THREE.Mesh(new THREE.SphereGeometry(0.062, 12, 10), brassMat);
    globe.position.set(0.35, 1.86, 0.22);
    group.add(staff, globe);
    return { group };
  }

  // 5. STATIONARY PIT: MARIMBA / TABLE LYRE / GLOCKENSPIEL
  if (id.includes('marimba') || id.includes('table-lyre') || id.includes('glock')) {
    const width = id.includes('marimba') ? 1.55 : id.includes('table-lyre') ? 1.15 : 0.95;
    const barColor = id.includes('marimba') ? rosewoodMat : silverMat;

    for (const sx of [-width * 0.44, width * 0.44]) {
      const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.024, 0.024, 0.92, 6), frameBlackMat);
      leg.position.set(sx, 0.46, 0.56);
      leg.castShadow = true;
      group.add(leg);
    }
    const crossBar = new THREE.Mesh(new THREE.BoxGeometry(width, 0.05, 0.06), frameBlackMat);
    crossBar.position.set(0, 0.88, 0.56);
    group.add(crossBar);

    const bed = new THREE.Mesh(new THREE.BoxGeometry(width, 0.065, 0.42), barColor);
    bed.position.set(0, 0.95, 0.56);
    bed.castShadow = true;
    group.add(bed);

    const tubeCount = 7;
    for (let i = 0; i < tubeCount; i++) {
      const t = i / (tubeCount - 1);
      const len = 0.48 - t * 0.24;
      const tube = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, len, 6), brassMat);
      tube.position.set(-width * 0.38 + t * width * 0.76, 0.88 - len / 2, 0.56);
      group.add(tube);
    }
    return { group };
  }

  // 6. STATIONARY PIT: FULL DRUMSET
  if (id.includes('drumset')) {
    const kick = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.32, 0.38, 14), drumShellMat);
    kick.rotation.x = Math.PI / 2;
    kick.position.set(0, 0.34, 0.62);
    kick.castShadow = true;
    const snare = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.16, 0.12, 12), silverMat);
    snare.position.set(-0.28, 0.72, 0.44);
    const tom = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.14, 0.16, 12), drumShellMat);
    tom.position.set(0.16, 0.78, 0.58);
    const cymStand = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 1.15, 6), chromeMat);
    cymStand.position.set(0.46, 0.58, 0.52);
    const cym = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.24, 0.015, 14), brassMat);
    cym.position.set(0.46, 1.16, 0.52);
    group.add(kick, snare, tom, cymStand, cym);
    return { group };
  }

  // 7. BELL LYRE (Philippine Drum & Lyre Corps!)
  if (id.includes('lyre')) {
    const staff = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.014, 0.85, 6), chromeMat);
    staff.position.set(0.06, 1.32, 0.30);
    const frameL = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.44, 0.03), chromeMat);
    frameL.position.set(-0.11, 1.56, 0.30);
    const frameR = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.44, 0.03), chromeMat);
    frameR.position.set(0.23, 1.56, 0.30);
    const bars = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.36, 0.035), silverMat);
    bars.position.set(0.06, 1.56, 0.30);
    bars.castShadow = true;
    const tasselL = new THREE.Mesh(new THREE.SphereGeometry(0.045, 8, 8), getMat('lyre-tassel', '#facc15', 0.6, 0.1));
    tasselL.position.set(-0.13, 1.78, 0.30);
    const tasselR = tasselL.clone();
    tasselR.position.set(0.25, 1.78, 0.30);
    group.add(staff, frameL, frameR, bars, tasselL, tasselR);
    return { group };
  }

  // 8. MARCHING BASS (BOMBO) / SNARE / TENORS / CYMBALS
  if (id.includes('bass') || id.includes('bombo')) {
    const shell = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.32, 0.28, 18), drumShellMat);
    shell.rotation.z = Math.PI / 2;
    shell.position.set(0, 1.08, 0.33);
    shell.castShadow = true;
    const headL = new THREE.Mesh(new THREE.CylinderGeometry(0.312, 0.312, 0.296, 18), drumHeadMat);
    headL.rotation.z = Math.PI / 2;
    headL.position.set(0, 1.08, 0.33);
    // Chrome hoops on both heads so the big round bass head pops cleanly when facing sideways!
    const rimL = new THREE.Mesh(new THREE.TorusGeometry(0.315, 0.016, 6, 18), chromeMat);
    rimL.rotation.y = Math.PI / 2;
    rimL.position.set(-0.145, 1.08, 0.33);
    const rimR = rimL.clone();
    rimR.position.set(0.145, 1.08, 0.33);
    // Two white felt bass drum mallets held on both sides
    const shaftL = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.008, 0.32, 6), frameBlackMat);
    shaftL.position.set(-0.21, 1.12, 0.24);
    shaftL.rotation.set(0.95, 0, 0.15);
    const feltL = new THREE.Mesh(new THREE.SphereGeometry(0.032, 8, 8), drumHeadMat);
    feltL.position.set(-0.20, 1.18, 0.36);
    const shaftR = shaftL.clone();
    shaftR.position.set(0.21, 1.12, 0.24);
    shaftR.rotation.set(0.95, 0, -0.15);
    const feltR = feltL.clone();
    feltR.position.set(0.20, 1.18, 0.36);
    group.add(headL, shell, rimL, rimR, shaftL, feltL, shaftR, feltR);
    return { group };
  }

  if (id.includes('snare') || id.includes('tenor') || id.includes('quad')) {
    const drum = new THREE.Mesh(new THREE.CylinderGeometry(0.19, 0.19, 0.24, 14), drumShellMat);
    drum.position.set(0, 1.02, 0.32);
    drum.castShadow = true;
    const topHead = new THREE.Mesh(new THREE.CylinderGeometry(0.192, 0.192, 0.03, 14), drumHeadMat);
    topHead.position.set(0, 1.14, 0.32);
    const rim = new THREE.Mesh(new THREE.TorusGeometry(0.195, 0.015, 6, 16), chromeMat);
    rim.rotation.x = Math.PI / 2;
    rim.position.set(0, 1.14, 0.32);
    const stickL = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.006, 0.34, 5), drumHeadMat);
    stickL.position.set(-0.1, 1.20, 0.27);
    stickL.rotation.set(1.2, 0, -0.35);
    const stickR = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.006, 0.34, 5), drumHeadMat);
    stickR.position.set(0.1, 1.20, 0.27);
    stickR.rotation.set(1.2, 0, 0.35);
    group.add(drum, topHead, rim, stickL, stickR);
    return { group };
  }

  if (id.includes('cymbal')) {
    const cL = new THREE.Mesh(new THREE.CylinderGeometry(0.20, 0.20, 0.014, 16), brassMat);
    cL.rotation.z = Math.PI / 2 - 0.15;
    cL.position.set(-0.14, 1.24, 0.29);
    const cR = new THREE.Mesh(new THREE.CylinderGeometry(0.20, 0.20, 0.014, 16), brassMat);
    cR.rotation.z = Math.PI / 2 + 0.15;
    cR.position.set(0.14, 1.24, 0.29);
    group.add(cL, cR);
    return { group };
  }

  // 9. SOUSAPHONE / TUBA
  if (id.includes('tuba') || id.includes('sousa')) {
    const coil = new THREE.Mesh(new THREE.TorusGeometry(0.27, 0.056, 10, 18), silverMat);
    coil.position.set(-0.04, 1.24, 0.06);
    coil.rotation.y = Math.PI * 0.45;
    const bell = new THREE.Mesh(new THREE.ConeGeometry(0.29, 0.38, 16, 1, true), brassMat);
    bell.position.set(-0.16, 1.72, 0.26);
    bell.rotation.x = Math.PI * 0.52;
    bell.castShadow = true;
    group.add(coil, bell);
    return { group };
  }

  // 10. TROMBONE
  if (id.includes('trombone')) {
    const slide = new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.016, 0.92, 6), brassMat);
    slide.rotation.x = Math.PI / 2;
    slide.position.set(0.06, 1.46, 0.48);
    const bell = new THREE.Mesh(new THREE.ConeGeometry(0.095, 0.22, 12), brassMat);
    bell.rotation.x = -Math.PI / 2;
    bell.position.set(-0.06, 1.50, 0.44);
    bell.castShadow = true;
    group.add(slide, bell);
    return { group };
  }

  // 11. FLUTE / CLARINET / SAXOPHONE
  if (id.includes('flute') || id.includes('piccolo')) {
    const tube = new THREE.Mesh(new THREE.CylinderGeometry(0.011, 0.011, 0.56, 6), silverMat);
    tube.rotation.z = Math.PI / 2;
    tube.position.set(0.22, 1.47, 0.16);
    group.add(tube);
    return { group };
  }

  if (id.includes('clarinet')) {
    const body = new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.026, 0.54, 8), darkWoodMat);
    body.rotation.x = 0.52;
    body.position.set(0, 1.32, 0.27);
    group.add(body);
    return { group };
  }

  if (id.includes('sax')) {
    const body = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.04, 0.48, 8), brassMat);
    body.rotation.x = 0.35;
    body.position.set(0.05, 1.25, 0.25);
    const bell = new THREE.Mesh(new THREE.ConeGeometry(0.065, 0.16, 10), brassMat);
    bell.position.set(0.05, 1.08, 0.35);
    bell.rotation.x = -0.6;
    group.add(body, bell);
    return { group };
  }

  // 12. DEFAULT BRASS: TRUMPET / MELLOPHONE / BARITONE
  const hornLen = id.includes('baritone') ? 0.52 : id.includes('mello') ? 0.46 : 0.42;
  const bellRad = id.includes('baritone') ? 0.11 : id.includes('mello') ? 0.095 : 0.068;
  const pipe = new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.016, hornLen, 6), brassMat);
  pipe.rotation.x = Math.PI / 2;
  pipe.position.set(0, 1.46, 0.34);
  const bell = new THREE.Mesh(new THREE.ConeGeometry(bellRad, 0.16, 12), brassMat);
  bell.rotation.x = -Math.PI / 2;
  bell.position.set(0, 1.46, 0.34 + hornLen * 0.5);
  bell.castShadow = true;
  group.add(pipe, bell);
  return { group };
}

/**
 * Creates a sculpted, natural-looking 3D human marching band performer
 * (Pyware / OpenMarch style: real matte fabric uniform, crisp white front bib,
 * gold shoulder epaulettes, natural human skin & hair, shako hat + feather plume,
 * white gauntlets, and majorette skirt & tall white boots — ZERO robot/cyborg look!).
 */
export function createMarcherRig(
  inst: InstrumentDefinition | undefined,
  uniformColors: UniformColors,
  isStationary: boolean,
  gender?: 'male' | 'female',
  flagLogoTex?: THREE.Texture | null
): MarcherRigHandle {
  const geo = getGeoPool();
  const cat = inst?.category ?? 'brass';
  const secColor = inst?.defaultColor ?? '#f59e0b';

  const root = new THREE.Group();
  const bodyPivot = new THREE.Group();
  root.add(bodyPivot);

  const isGuard = cat === 'colorguard';
  const isMajorette = cat === 'majorettes';
  const isDM = cat === 'leadership';
  // Explicit gender overrides defaults (Majorettes default female; other sections default male)
  const isFemale = gender ? gender === 'female' : isMajorette;
  const wearsSkirt = isFemale && (isMajorette || isGuard);

  // Subtle natural height & frame proportion difference for realistic mixed-gender bands
  if (isFemale) {
    bodyPivot.scale.set(0.94, 0.96, 0.94);
  }

  const jacketColor = isGuard
    ? uniformColors.flag || secColor
    : isMajorette
    ? '#f43f5e'
    : uniformColors.jacket;
  const trouserColor = isGuard ? '#1e293b' : wearsSkirt && isMajorette ? '#e5b893' : uniformColors.trousers;

  // Matte wool fabric materials (high roughness, near-zero metalness so uniforms look like real cloth!)
  const jacketMat = getMat('jacket', jacketColor, 0.82, 0.02);
  const trouserMat = getMat('trouser', trouserColor, 0.84, 0.02);
  const bibMat = getMat('bib', uniformColors.bib || '#f8fafc', 0.72, 0.03);
  const goldTrimMat = getMat('goldtrim', '#facc15', 0.28, 0.78);
  const shoeMat = getMat('shoe', isMajorette ? '#f8fafc' : '#111827', 0.35, 0.1);
  const skinMat = getMat('skin', '#f1c9a5', 0.68, 0.01);
  const hairMat = getMat('hair', '#271c15', 0.85, 0.02);
  const gloveMat = getMat('glove', '#f8fafc', 0.68, 0.02);
  const shakoMat = getMat('shako', isDM ? uniformColors.bib || '#f8fafc' : uniformColors.jacket, 0.55, 0.05);
  const visorMat = getMat('visor', '#09090b', 0.18, 0.25);
  const plumeMat = getMat('plume', isDM ? '#38bdf8' : uniformColors.plume, 0.78, 0.02);
  const sashMat = getMat('sash', secColor, 0.52, 0.08);

  // --- LEGS (Smooth Anatomical Thighs + Calves + Marching Shoes / Majorette Boots) ---
  const buildLeg = (sideX: number) => {
    const hip = new THREE.Group();
    hip.position.set(sideX, 0.90, 0);

    const thigh = new THREE.Mesh(geo.thigh, trouserMat);
    thigh.position.y = -0.22;
    thigh.castShadow = true;
    hip.add(thigh);

    const knee = new THREE.Group();
    knee.position.y = -0.44;
    hip.add(knee);

    const calf = new THREE.Mesh(geo.calf, wearsSkirt && isMajorette ? skinMat : trouserMat);
    calf.position.y = -0.21;
    calf.castShadow = true;
    knee.add(calf);

    if (wearsSkirt && isMajorette) {
      // Classic tall white Majorette marching boot!
      const boot = new THREE.Mesh(geo.bootTop, shoeMat);
      boot.position.y = -0.30;
      knee.add(boot);
    }

    const shoe = new THREE.Mesh(geo.shoe, shoeMat);
    shoe.position.set(0, -0.42, 0.05);
    shoe.castShadow = true;
    knee.add(shoe);

    return { hip, knee };
  };

  const leftLeg = buildLeg(-0.105);
  const rightLeg = buildLeg(0.105);
  bodyPivot.add(leftLeg.hip, rightLeg.hip);

  // --- PELVIS, TAILORED UNIFORM COAT, FRONT BIB & EPAULETTES ---
  const pelvis = new THREE.Mesh(geo.pelvis, wearsSkirt ? jacketMat : trouserMat);
  pelvis.position.y = 0.92;
  pelvis.castShadow = true;
  bodyPivot.add(pelvis);

  if (wearsSkirt) {
    const skirt = new THREE.Mesh(geo.majSkirt, jacketMat);
    skirt.position.y = 0.86;
    skirt.castShadow = true;
    bodyPivot.add(skirt);
  } else {
    const hem = new THREE.Mesh(geo.jacketHem, jacketMat);
    hem.position.y = 0.97;
    bodyPivot.add(hem);
  }

  const torso = new THREE.Mesh(geo.torso, jacketMat);
  torso.position.y = 1.24;
  if (isFemale) {
    torso.scale.set(0.90, 1, 0.92);
  }
  torso.castShadow = true;
  bodyPivot.add(torso);

  // Crisp White Marching Bib Front + Gold Collar + Shoulder Epaulettes (Classic Band Uniform!)
  if (!isGuard) {
    const bib = new THREE.Mesh(geo.bib, bibMat);
    bib.position.set(0, 1.27, 0.165);
    bodyPivot.add(bib);

    const collar = new THREE.Mesh(geo.collar, bibMat);
    collar.position.set(0, 1.50, 0);
    bodyPivot.add(collar);

    const epL = new THREE.Mesh(geo.epaulette, goldTrimMat);
    epL.position.set(-0.22, 1.495, 0);
    const epR = new THREE.Mesh(geo.epaulette, goldTrimMat);
    epR.position.set(0.22, 1.495, 0);
    bodyPivot.add(epL, epR);
  }

  // Diagonal Section Sash / Baldric
  const sash = new THREE.Mesh(geo.sash, sashMat);
  sash.position.set(0, 1.26, 0.02);
  sash.rotation.z = 0.58;
  bodyPivot.add(sash);

  // --- ARMS (Smooth Sleeves + White Marching Gauntlets + Gloved Hands) ---
  const buildArm = (sideX: number) => {
    const shoulder = new THREE.Group();
    shoulder.position.set(sideX, 1.45, 0);

    const cap = new THREE.Mesh(geo.shoulderCap, jacketMat);
    shoulder.add(cap);

    const upper = new THREE.Mesh(geo.upperArm, jacketMat);
    upper.position.y = -0.15;
    upper.castShadow = true;
    shoulder.add(upper);

    const elbow = new THREE.Group();
    elbow.position.y = -0.30;
    shoulder.add(elbow);

    const lower = new THREE.Mesh(geo.forearm, wearsSkirt && isMajorette ? skinMat : jacketMat);
    lower.position.y = -0.13;
    lower.castShadow = true;
    elbow.add(lower);

    if (!isGuard && !(wearsSkirt && isMajorette)) {
      const gauntlet = new THREE.Mesh(geo.gauntlet, gloveMat);
      gauntlet.position.y = -0.21;
      elbow.add(gauntlet);
    }

    const hand = new THREE.Mesh(geo.hand, wearsSkirt || isGuard ? skinMat : gloveMat);
    hand.position.y = -0.27;
    elbow.add(hand);

    return { shoulder, elbow };
  };

  const armOffset = isFemale ? 0.222 : 0.245;
  const leftArm = buildArm(-armOffset);
  const rightArm = buildArm(armOffset);
  bodyPivot.add(leftArm.shoulder, rightArm.shoulder);

  // --- NATURAL HUMAN HEAD, HAIR, SHAKO HAT & LAYERED FEATHER PLUME ---
  const headGroup = new THREE.Group();
  headGroup.position.y = 1.54;
  bodyPivot.add(headGroup);

  const neck = new THREE.Mesh(geo.neck, skinMat);
  neck.position.y = 0.03;
  headGroup.add(neck);

  const head = new THREE.Mesh(geo.head, skinMat);
  head.position.y = 0.14;
  head.castShadow = true;
  headGroup.add(head);

  // Subtle realistic eyes on the front (+Z) so front-facing direction is unmistakable!
  const eyeGeo = new THREE.SphereGeometry(0.017, 6, 6);
  const eyeL = new THREE.Mesh(eyeGeo, visorMat);
  eyeL.position.set(-0.044, 0.145, 0.118);
  const eyeR = new THREE.Mesh(eyeGeo, visorMat);
  eyeR.position.set(0.044, 0.145, 0.118);
  headGroup.add(eyeL, eyeR);

  let plumeMesh: THREE.Group | undefined;
  if (!isGuard && !isMajorette) {
    // Shako sits slightly higher on the crown so the entire front face stays bright and unobstructed!
    const shako = new THREE.Mesh(geo.shakoBody, shakoMat);
    shako.position.y = 0.315;
    shako.castShadow = true;
    headGroup.add(shako);

    const band = new THREE.Mesh(geo.shakoBand, goldTrimMat);
    band.position.y = 0.22;
    headGroup.add(band);

    const visor = new THREE.Mesh(geo.shakoVisor, visorMat);
    visor.position.set(0, 0.212, 0.048);
    visor.rotation.x = 0.18;
    headGroup.add(visor);

    plumeMesh = new THREE.Group();
    plumeMesh.position.set(0, 0.435, 0.065);
    const pCone = new THREE.Mesh(geo.plumeBase, plumeMat);
    pCone.position.y = 0.10;
    const pTop = new THREE.Mesh(geo.plumeTop, plumeMat);
    pTop.position.y = 0.20;
    plumeMesh.add(pCone, pTop);
    headGroup.add(plumeMesh);

    // Neat low ponytail / bun tucked cleanly behind the head for female shako marchers!
    if (isFemale) {
      const bun = new THREE.Mesh(new THREE.SphereGeometry(0.056, 10, 8), hairMat);
      bun.position.set(0, 0.11, -0.135);
      const tail = new THREE.Mesh(new THREE.ConeGeometry(0.042, 0.16, 10), hairMat);
      tail.position.set(0, 0.03, -0.165);
      tail.rotation.x = 0.35;
      headGroup.add(bun, tail);
    }
  } else {
    // Sleek hair cap + ponytail/bun for Female Color Guard & Majorettes; clean short trim for Male
    const hair = new THREE.Mesh(geo.hairBack, hairMat);
    hair.position.set(0, 0.15, -0.028);
    if (isFemale) {
      const bun = new THREE.Mesh(new THREE.SphereGeometry(0.062, 10, 8), hairMat);
      bun.position.set(0, 0.12, -0.14);
      const tail = new THREE.Mesh(new THREE.ConeGeometry(0.048, 0.22, 10), hairMat);
      tail.position.set(0, 0.01, -0.17);
      tail.rotation.x = 0.28;
      headGroup.add(bun, tail);
    }
    hair.rotation.x = -0.82;
    headGroup.add(hair);
    const bun = new THREE.Mesh(new THREE.SphereGeometry(0.055, 10, 8), hairMat);
    bun.position.set(0, 0.155, -0.125);
    headGroup.add(bun);
    if (isMajorette) {
      // Gold Majorette Tiara / Headband
      const tiara = new THREE.Mesh(geo.shakoBand, goldTrimMat);
      tiara.position.set(0, 0.22, 0.02);
      tiara.scale.set(0.92, 0.65, 0.92);
      headGroup.add(tiara);
    }
  }

  // --- HELD 3D INSTRUMENT / FLAG / PIT ---
  const instBuilt = buildInstrumentMesh(inst, secColor, uniformColors.flag, flagLogoTex);
  bodyPivot.add(instBuilt.group);

  // --- GROUND RINGS ---
  const neighborRing = new THREE.Mesh(
    geo.groundRing,
    new THREE.MeshBasicMaterial({ color: '#38bdf8', side: THREE.DoubleSide, transparent: true, opacity: 0.85 })
  );
  neighborRing.rotation.x = -Math.PI / 2;
  neighborRing.position.y = 0.025;
  neighborRing.visible = false;
  root.add(neighborRing);

  const selfRing = new THREE.Mesh(
    geo.groundRing,
    new THREE.MeshBasicMaterial({ color: '#facc15', side: THREE.DoubleSide, transparent: true, opacity: 0.92 })
  );
  selfRing.rotation.x = -Math.PI / 2;
  selfRing.position.y = 0.03;
  selfRing.scale.setScalar(1.25);
  selfRing.visible = false;
  root.add(selfRing);

  return {
    root,
    bodyPivot,
    leftHip: leftLeg.hip,
    leftKnee: leftLeg.knee,
    rightHip: rightLeg.hip,
    rightKnee: rightLeg.knee,
    leftShoulder: leftArm.shoulder,
    leftElbow: leftArm.elbow,
    rightShoulder: rightArm.shoulder,
    rightElbow: rightArm.elbow,
    headGroup,
    plumeMesh,
    instrumentGroup: instBuilt.group,
    flagClothGeo: instBuilt.flagClothGeo,
    flagBasePos: instBuilt.flagBasePos,
    batonGroup: instBuilt.batonGroup,
    neighborRing,
    selfRing,
    instrumentId: inst?.id ?? '',
    category: cat,
    isStationary,
  };
}

/**
 * Animates a 3D MarcherRig at 60 FPS with BPM-synced marching stride,
 * exact instrument-holding arm poses, and real-time billowing silk flags!
 */
export function animateMarcherRig(
  rig: MarcherRigHandle,
  opts: {
    elapsedSec: number;
    bpm: number;
    isMoving: boolean;
    action?: string;
    isNeighbor: boolean;
    isSelf: boolean;
  }
) {
  const { elapsedSec, bpm, isMoving, action, isNeighbor, isSelf } = opts;
  rig.neighborRing.visible = isNeighbor;
  rig.selfRing.visible = isSelf;

  const act = (action ?? '').toLowerCase();
  const isKneel = act.includes('kneel');
  const isHornsUp = act.includes('horns up') || act.includes('flash');
  const isHornsDown = act.includes('horns down') || act.includes('carry') || act.includes('rest');
  const isFlagToss = act.includes('flag toss') || act.includes('toss');
  const isBatonTwirl = act.includes('baton') || act.includes('twirl');
  const is360Spin = act.includes('360') || act.includes('spin');
  const isBodySway = act.includes('sway') || act.includes('groove') || act.includes('dance');
  const isHornFlash = act.includes('180') || act.includes('flash');
  const isRankDip = act.includes('dip') || act.includes('crouch');
  const isSaluteRight = act.includes('salute right') || act.includes('eyes right');
  const isSaluteLeft = act.includes('salute left') || act.includes('eyes left');
  const isJazzRun = act.includes('jazz');
  const isHold = act.includes('hold');
  const isFlagSpin = isFlagToss || isBatonTwirl || is360Spin;
  const isHighStep = act.includes('high') || act.includes('mark');
  const isMarching = !rig.isStationary && !isKneel && !isHold && (isMoving || isHighStep || isJazzRun);

  // Reset per-frame dynamic pivots cleanly so switching actions never leaves stuck transforms
  rig.bodyPivot.rotation.set(0, 0, 0);
  rig.instrumentGroup.position.set(0, 0, 0);
  rig.instrumentGroup.rotation.set(0, 0, 0);
  rig.headGroup.rotation.x = 0;
  rig.headGroup.rotation.y = 0;

  // Authentic Military-Style Parade Salute: legs keep marching straight forward,
  // while head & instrument bells rotate cleanly ±65° toward the VIPs / Reviewing Stand!
  if (isSaluteRight || isSaluteLeft) {
    const saluteYaw = isSaluteRight ? -1.12 : 1.12;
    rig.headGroup.rotation.y = saluteYaw;
    rig.instrumentGroup.rotation.y = saluteYaw;
    rig.instrumentGroup.position.y = 0.06;
    rig.instrumentGroup.rotation.x = -0.18;
  }

  // 1. BPM-Synced Marching Stride + Real Action & Street-Dance Body Motion!
  const beatRad = elapsedSec * (Math.max(40, bpm) / 60) * Math.PI;
  if (is360Spin && !rig.isStationary) {
    // Full 360° pirouette every 4 beats (2 full radians cycles smoothly!)
    rig.bodyPivot.rotation.y = (elapsedSec * (Math.max(60, bpm) / 60) * Math.PI) % (Math.PI * 2);
  } else if (isHornFlash && !rig.isStationary) {
    // Mariners' Polytechnic-style crisp 180° horn-flash pivot every 4 beats!
    const phase = (elapsedSec * (Math.max(60, bpm) / 60) * 0.5) % 2;
    const flashYaw = phase < 1 ? Math.min(1, phase * 3.2) * Math.PI : Math.max(0, 1 - (phase - 1) * 3.2) * Math.PI;
    rig.bodyPivot.rotation.y = flashYaw;
  } else if (isBodySway && !rig.isStationary) {
    // Synchronized Filipino Street-Dance side-to-side torso sway & horn groove!
    rig.bodyPivot.rotation.z = Math.sin(beatRad * 0.5) * 0.18;
    rig.bodyPivot.rotation.y = Math.sin(beatRad * 0.5) * 0.22;
  }

  if (isKneel) {
    // Crisp one-knee competition kneel salute
    rig.bodyPivot.position.y = -0.38;
    rig.leftHip.rotation.x = -1.32;
    rig.leftKnee.rotation.x = 1.42;
    rig.rightHip.rotation.x = 0.36;
    rig.rightKnee.rotation.x = 1.52;
  } else if (isRankDip && !rig.isStationary) {
    // Rhythmic Street-Dance knee dip / low bounce on every beat!
    const dip = Math.max(0, Math.sin(beatRad * 0.5));
    rig.bodyPivot.position.y = -dip * 0.24;
    rig.leftHip.rotation.x = -dip * 0.72;
    rig.rightHip.rotation.x = -dip * 0.72;
    rig.leftKnee.rotation.x = dip * 1.15;
    rig.rightKnee.rotation.x = dip * 1.15;
  } else if (isJazzRun && isMarching) {
    // Athletic Jazz Run: elongated low stride, forward lean, minimal vertical bounce
    const stride = Math.sin(beatRad * 1.15) * 0.68;
    rig.bodyPivot.position.y = -0.05 + Math.abs(Math.sin(beatRad * 1.15)) * 0.025;
    rig.bodyPivot.rotation.x = 0.14;
    rig.leftHip.rotation.x = -stride;
    rig.rightHip.rotation.x = stride;
    rig.leftKnee.rotation.x = Math.max(0.12, stride * 0.85);
    rig.rightKnee.rotation.x = Math.max(0.12, -stride * 0.85);
    if (rig.plumeMesh) {
      rig.plumeMesh.rotation.x = -0.14 + Math.sin(beatRad * 2) * 0.06;
    }
  } else if (isMarching) {
    const highStepMult = isHighStep ? 1.5 : 1.0;
    const stride = Math.sin(beatRad) * 0.44 * highStepMult;
    rig.bodyPivot.position.y = Math.abs(Math.sin(beatRad)) * (isHighStep ? 0.065 : 0.045);
    rig.leftHip.rotation.x = -stride;
    rig.rightHip.rotation.x = stride;
    rig.leftKnee.rotation.x = Math.max(0, stride * (isHighStep ? 1.25 : 0.95));
    rig.rightKnee.rotation.x = Math.max(0, -stride * (isHighStep ? 1.25 : 0.95));
    if (rig.plumeMesh) {
      rig.plumeMesh.rotation.x = Math.sin(beatRad * 2) * 0.09;
    }
  } else {
    rig.bodyPivot.position.y = isHold ? 0 : Math.sin(elapsedSec * 2.0) * 0.006;
    rig.leftHip.rotation.x = 0;
    rig.rightHip.rotation.x = 0;
    rig.leftKnee.rotation.x = 0;
    rig.rightKnee.rotation.x = 0;
  }

  // 2. Exact Instrument-Holding Arm Poses + Dramatic Visual Cues!
  const id = rig.instrumentId.toLowerCase();
  const isRifleOrSabre = id.includes('rifle') || id.includes('sabre') || id.includes('saber');
  if (rig.category === 'colorguard') {
    if (isFlagToss || (isRifleOrSabre && isFlagSpin)) {
      // Real parabolic aerial Toss! Rifles & Sabres spin extra-fast (triple/quad rotation) in mid-air!
      const tossCycle = (elapsedSec * (isRifleOrSabre ? 0.95 : 0.85)) % 1;
      const inAir = tossCycle < 0.72;
      const airT = inAir ? tossCycle / 0.72 : 0;
      const arcY = inAir ? Math.sin(airT * Math.PI) * (isRifleOrSabre ? 2.05 : 1.75) : 0;
      const launchReach = inAir ? -2.25 + Math.abs(airT - 0.5) * 0.9 : -0.95;

      rig.leftShoulder.rotation.set(launchReach * 0.85, 0.25, 0.35);
      rig.leftElbow.rotation.set(-0.45, 0, 0);
      rig.rightShoulder.rotation.set(launchReach, -0.2, -0.32);
      rig.rightElbow.rotation.set(-0.35, 0, 0);
      rig.headGroup.rotation.x = inAir ? -0.45 * Math.sin(airT * Math.PI) : 0;

      rig.instrumentGroup.position.set(0, arcY, 0);
      rig.instrumentGroup.rotation.z = inAir ? airT * Math.PI * (isRifleOrSabre ? 6 : 2) : 0;
      rig.instrumentGroup.rotation.x = inAir ? Math.sin(airT * Math.PI) * 0.4 : 0;
    } else if (isRifleOrSabre) {
      // Crisp competition Rifle / Sabre spin flourish while marching or port-arms at attention
      const spinAmp = isMoving ? 0.55 : 0.08;
      rig.leftShoulder.rotation.set(-0.78, 0.28, 0.14);
      rig.leftElbow.rotation.set(-0.92, 0, 0);
      rig.rightShoulder.rotation.set(-0.88 + Math.sin(elapsedSec * 5.2) * spinAmp * 0.4, -0.22, -0.14);
      rig.rightElbow.rotation.set(-0.85, 0, 0);
      rig.instrumentGroup.rotation.z = isMoving ? Math.sin(elapsedSec * 5.2) * spinAmp : 0.04;
    } else {
      const spinSpeed = isFlagSpin ? 7.5 : 1.4;
      rig.leftShoulder.rotation.set(-0.68, 0.22, 0.16);
      rig.leftElbow.rotation.set(-0.78, 0, 0);
      rig.rightShoulder.rotation.set(-0.98 + Math.sin(elapsedSec * spinSpeed) * (isFlagSpin ? 0.55 : 0.06), -0.15, -0.18);
      rig.rightElbow.rotation.set(-0.62, 0, 0);
      rig.instrumentGroup.rotation.z = isFlagSpin ? Math.sin(elapsedSec * 6.5) * 0.95 : Math.sin(elapsedSec * 1.6) * 0.05;
    }
  } else if (rig.category === 'majorettes') {
    const twirlBoost = isBatonTwirl || isFlagToss;
    const tossPhase = twirlBoost ? (elapsedSec * 1.05) % 1 : 0;
    const batonArc = twirlBoost && tossPhase < 0.65 ? Math.sin((tossPhase / 0.65) * Math.PI) * 1.35 : 0;

    rig.leftShoulder.rotation.set(-0.22, 0, 0.42);
    rig.leftElbow.rotation.set(-0.85, 0, 0);
    rig.rightShoulder.rotation.set(twirlBoost ? -1.85 : -0.82, 0, -0.2);
    rig.rightElbow.rotation.set(twirlBoost ? -0.28 : -0.62, 0, 0);
    if (rig.batonGroup) {
      rig.batonGroup.position.y = 1.24 + batonArc;
      rig.batonGroup.rotation.x = elapsedSec * (twirlBoost ? 18 : isMoving ? 10 : 4);
      rig.batonGroup.rotation.z = twirlBoost ? elapsedSec * 9 : 0;
    }
  } else if (rig.category === 'leadership') {
    const saluteLift = isHornsUp ? -1.65 : -0.75;
    rig.leftShoulder.rotation.set(-0.15, 0, 0.15);
    rig.leftElbow.rotation.set(-0.35, 0, 0);
    rig.rightShoulder.rotation.set(saluteLift, 0, -0.12);
    rig.rightElbow.rotation.set(isHornsUp ? -0.35 : -0.55, 0, 0);
    rig.instrumentGroup.position.y = isHornsUp ? 0.28 : 0;
  } else if (rig.category === 'percussion' || rig.isStationary) {
    const strike = Math.abs(Math.sin(beatRad * 2)) * (isHornsUp ? 0.36 : 0.22);
    rig.leftShoulder.rotation.set(isHornsUp ? -0.95 : -0.58, 0.15, 0.14);
    rig.leftElbow.rotation.set(-0.95 + strike, 0, 0);
    rig.rightShoulder.rotation.set(isHornsUp ? -0.95 : -0.58, -0.15, -0.14);
    rig.rightElbow.rotation.set(-0.95 + (0.22 - strike), 0, 0);
  } else if (id.includes('flute')) {
    const lift = isHornsUp ? -1.36 : isHornsDown ? -0.45 : -1.08;
    rig.leftShoulder.rotation.set(lift, -0.2, -0.25);
    rig.leftElbow.rotation.set(isHornsDown ? -0.55 : -1.12, 0, 0);
    rig.rightShoulder.rotation.set(lift + 0.1, 0.35, -0.65);
    rig.rightElbow.rotation.set(isHornsDown ? -0.55 : -1.22, 0, 0);
    rig.instrumentGroup.position.y = isHornsUp ? 0.16 : isHornsDown ? -0.22 : 0;
    rig.instrumentGroup.rotation.x = isHornsUp ? -0.28 : isHornsDown ? 0.45 : 0;
  } else {
    // Brass & Woodwinds: Dramatic Horns Up box-push vs standard playing angle vs Horns Down carry!
    const hornAngle = isHornsUp ? -1.52 : isHornsDown ? -0.35 : -1.18;
    rig.leftShoulder.rotation.set(hornAngle, 0.24, 0.12);
    rig.leftElbow.rotation.set(isHornsUp ? -1.02 : isHornsDown ? -0.6 : -1.18, 0, 0);
    rig.rightShoulder.rotation.set(hornAngle, -0.24, -0.12);
    rig.rightElbow.rotation.set(isHornsUp ? -1.02 : isHornsDown ? -0.6 : -1.18, 0, 0);
    rig.headGroup.rotation.x = isHornsUp ? -0.18 : 0;
    rig.instrumentGroup.position.y = isHornsUp ? 0.18 : isHornsDown ? -0.24 : 0;
    rig.instrumentGroup.rotation.x = isHornsUp ? -0.34 : isHornsDown ? 0.55 : 0;
  }

  // 3. Real-Time Billowing Silk Flag Vertex Wave
  if (rig.flagClothGeo && rig.flagBasePos) {
    const pos = rig.flagClothGeo.attributes.position;
    const arr = pos.array as Float32Array;
    const base = rig.flagBasePos;
    const waveSpeed = isFlagSpin ? 11.0 : isMoving ? 7.5 : 4.2;
    const waveAmp = isFlagSpin ? 0.14 : isMoving ? 0.095 : 0.055;
    for (let i = 0; i < pos.count; i++) {
      const ix = i * 3;
      const bx = base[ix];
      const by = base[ix + 1];
      const pinFactor = Math.max(0, (bx + 0.46) / 0.92);
      arr[ix + 2] =
        base[ix + 2] +
        Math.sin(bx * 6.5 - elapsedSec * waveSpeed + by * 2.2) * waveAmp * pinFactor;
    }
    pos.needsUpdate = true;
    rig.flagClothGeo.computeVertexNormals();
  }
}
