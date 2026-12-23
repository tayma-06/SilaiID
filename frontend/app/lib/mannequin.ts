import * as THREE from 'three';
import { designDetails } from './designDetails';

type Values = Record<string, any>;
type Section = { y: number; x: number; z: number; cx?: number; cz?: number };
export type Measurements = { height: number; bust: number; waist: number; hip: number; shoulder: number; length: number };

const positive = (value: unknown, fallback: number) => Number.isFinite(Number(value)) && Number(value) > 0 ? Number(value) : fallback;
const mix = THREE.MathUtils.lerp;

// Model coordinates are metres. Height never scales circumference measurements.
export function resolveMeasurements(profile: Values, heightCm: number): Measurements {
  return {
    height: THREE.MathUtils.clamp(positive(heightCm, 165), 80, 230) / 100,
    bust: positive(profile.bust, 90) / 100,
    waist: positive(profile.waist, 76) / 100,
    hip: positive(profile.hip, 98) / 100,
    shoulder: positive(profile.shoulder, 38) / 100,
    length: positive(profile.length, 105) / 100,
  };
}

// Ramanujan's ellipse perimeter: measured girth, with estimated width/depth split.
export function ellipseRadii(circumference: number, depthRatio: number) {
  const h = ((1 - depthRatio) / (1 + depthRatio)) ** 2;
  const x = circumference / (Math.PI * (1 + depthRatio) * (1 + 3 * h / (10 + Math.sqrt(4 - 3 * h))));
  return { x, z: x * depthRatio };
}

function sample(sections: Section[], y: number): Section {
  let i = 0;
  while (i < sections.length - 2 && sections[i + 1].y < y) i++;
  const a = sections[i], b = sections[i + 1];
  const t = THREE.MathUtils.clamp((y - a.y) / (b.y - a.y), 0, 1);
  // Monotone cubic interpolation keeps measured stations exact without overshoot.
  const interpolate = (key: 'x' | 'z' | 'cx' | 'cz') => {
    const at = (j: number) => sections[j][key] || 0;
    const slope = (j: number) => {
      if (j === 0) return (at(1) - at(0)) / (sections[1].y - sections[0].y);
      if (j === sections.length - 1) return (at(j) - at(j - 1)) / (sections[j].y - sections[j - 1].y);
      const left = (at(j) - at(j - 1)) / (sections[j].y - sections[j - 1].y);
      const right = (at(j + 1) - at(j)) / (sections[j + 1].y - sections[j].y);
      return left * right <= 0 ? 0 : 2 * left * right / (left + right);
    };
    const d = b.y - a.y;
    return (2 * t ** 3 - 3 * t * t + 1) * at(i) + (t ** 3 - 2 * t * t + t) * d * slope(i)
      + (-2 * t ** 3 + 3 * t * t) * at(i + 1) + (t ** 3 - t * t) * d * slope(i + 1);
  };
  return { y, x: interpolate('x'), z: interpolate('z'), cx: interpolate('cx'), cz: interpolate('cz') };
}

type SurfaceOptions = {
  radial?: number;
  deform?: (point: THREE.Vector3, angle: number, y: number) => void;
  omit?: (angle: number, y: number) => boolean;
};

function surface(sections: Section[], options: SurfaceOptions = {}) {
  const radial = options.radial || 80;
  const levels: number[] = [];
  for (let i = 0; i < sections.length - 1; i++) {
    const count = Math.max(4, Math.ceil((sections[i + 1].y - sections[i].y) / .012));
    for (let j = 0; j < count; j++) levels.push(mix(sections[i].y, sections[i + 1].y, j / count));
  }
  levels.push(sections[sections.length - 1].y);
  const positions: number[] = [], uv: number[] = [], indices: number[] = [];
  for (const y of levels) {
    const s = sample(sections, y);
    for (let j = 0; j <= radial; j++) {
      const angle = j / radial * Math.PI * 2;
      const p = new THREE.Vector3((s.cx || 0) + s.x * Math.cos(angle), y, (s.cz || 0) + s.z * Math.sin(angle));
      options.deform?.(p, angle, y);
      positions.push(p.x, p.y, p.z);
      uv.push(j / radial, (y - levels[0]) / (levels[levels.length - 1] - levels[0]));
    }
  }
  for (let i = 0; i < levels.length - 1; i++) for (let j = 0; j < radial; j++) {
    if (options.omit?.((j + .5) / radial * Math.PI * 2, (levels[i] + levels[i + 1]) / 2)) continue;
    const a = i * (radial + 1) + j, b = a + radial + 1;
    indices.push(a, b, a + 1, b, b + 1, a + 1);
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  geometry.setIndex(indices); geometry.computeVertexNormals();
  // Weld the lighting across the UV seam without merging texture coordinates.
  const normals = geometry.getAttribute('normal');
  for (let i = 0; i < levels.length; i++) {
    const a = i * (radial + 1), b = a + radial;
    const n = new THREE.Vector3().fromBufferAttribute(normals, a).add(new THREE.Vector3().fromBufferAttribute(normals, b)).normalize();
    normals.setXYZ(a, n.x, n.y, n.z); normals.setXYZ(b, n.x, n.y, n.z);
  }
  return geometry;
}

function add(parent: THREE.Group, name: string, geometry: THREE.BufferGeometry, material: THREE.Material) {
  const mesh = new THREE.Mesh(geometry, material);
  mesh.name = name; mesh.castShadow = true; mesh.receiveShadow = true; parent.add(mesh);
  return mesh;
}

function ellipsoid(parent: THREE.Group, name: string, material: THREE.Material, center: number[], scale: number[]) {
  const mesh = add(parent, name, new THREE.SphereGeometry(1, 32, 24), material);
  mesh.position.set(center[0], center[1], center[2]); mesh.scale.set(scale[0], scale[1], scale[2]);
  return mesh;
}

function torsoSections(m: Measurements): Section[] {
  const h = m.height, hip = ellipseRadii(m.hip, .76), waist = ellipseRadii(m.waist, .72), bust = ellipseRadii(m.bust, .78);
  return [
    { y: h * .465, x: hip.x * .45, z: hip.z * .48 },
    { y: h * .50, x: hip.x * .87, z: hip.z * .89, cz: -.005 },
    { y: h * .545, ...hip, cz: -.009 },
    { y: h * .60, x: mix(hip.x, waist.x, .52), z: mix(hip.z, waist.z, .50) },
    { y: h * .645, ...waist },
    { y: h * .70, x: mix(waist.x, bust.x, .60), z: mix(waist.z, bust.z, .55) },
    { y: h * .755, ...bust, cz: .009 },
    { y: h * .79, x: bust.x * .93, z: bust.z * .78 },
    { y: h * .825, x: m.shoulder * .47, z: bust.z * .61 },
    { y: h * .846, x: m.shoulder * .33, z: h * .034 },
    { y: h * .865, x: h * .027, z: h * .027 },
    { y: h * .90, x: h * .025, z: h * .026 },
  ];
}

function armSections(m: Measurements, side: number): Section[] {
  const h = m.height;
  const radius = THREE.MathUtils.clamp(m.bust * .052, h * .023, h * .042);
  const shoulder = m.shoulder / 2;
  // The relaxed pose clears the widest torso so larger profiles do not intersect arms.
  const clearance = Math.max(shoulder, ellipseRadii(m.hip, .76).x + radius * .55, ellipseRadii(m.bust, .78).x);
  return [
    { y: h * .48, x: radius * .46, z: radius * .49, cx: side * (clearance + h * .048), cz: .015 },
    { y: h * .52, x: radius * .52, z: radius * .56, cx: side * (clearance + h * .047), cz: .012 },
    { y: h * .59, x: radius * .83, z: radius * .81, cx: side * (clearance + h * .041), cz: -.003 },
    { y: h * .65, x: radius * .73, z: radius * .77, cx: side * (clearance + h * .031), cz: -.012 },
    { y: h * .72, x: radius, z: radius * .97, cx: side * (mix(shoulder, clearance, .5) + h * .025) },
    { y: h * .79, x: radius * 1.07, z: radius, cx: side * shoulder },
    { y: h * .815, x: radius * .82, z: radius * .84, cx: side * (shoulder - .007) },
    { y: h * .831, x: .001, z: .001, cx: side * (shoulder - .016) },
  ];
}

export function fitWarnings(design: Values, profile: Values): string[] {
  const finished = design.finished_dimensions || {};
  return (['bust', 'waist', 'hip'] as const).filter(key => positive(finished[key], Infinity) < positive(profile[key], 0));
}

export function createMannequin(design: Values, profile: Values, heightCm: number, tone: string, withGarment: boolean, fabricMap?: THREE.Texture) {
  const m = resolveMeasurements(profile, heightCm), h = m.height;
  const details = designDetails(design);
  const root = new THREE.Group(); root.name = 'SilaiID measurement mannequin';
  root.userData = { heightCm: h * 100, measurements: m, units: 'metres', visualization: 'Parametric measurement preview; estimated anatomy and fabric drape, not a body scan or fit guarantee.' };
  const body = new THREE.MeshPhysicalMaterial({ color: tone, roughness: .38, metalness: .08, clearcoat: .22, clearcoatRoughness: .42 });
  const torso = torsoSections(m);
  add(root, 'body-torso', surface(torso), body);

  // An oval cranium, tapered jaw and subtly sculpted face replace the cartoon sphere.
  const headSections: Section[] = [
    { y: h * .874, x: .002, z: .002, cz: .015 },
    { y: h * .886, x: h * .023, z: h * .027, cz: .010 },
    { y: h * .907, x: h * .035, z: h * .039 },
    { y: h * .94, x: h * .041, z: h * .042, cz: -.003 },
    { y: h * .971, x: h * .038, z: h * .040, cz: -.005 },
    { y: h * .990, x: h * .027, z: h * .031, cz: -.005 },
    { y: h, x: .0001, z: .0001, cz: -.005 },
  ];
  const headGeometry = surface(headSections, { deform(p, angle, y) {
    const front = Math.max(0, Math.sin(angle)) ** 16;
    const nose = Math.exp(-(((y / h - .925) / .012) ** 2)) * Math.exp(-((p.x / (h * .009)) ** 2)) * h * .011;
    const brow = Math.exp(-(((y / h - .946) / .005) ** 2)) * h * .002;
    const lips = Math.exp(-(((y / h - .903) / .004) ** 2)) * Math.exp(-((p.x / (h * .016)) ** 2)) * h * .0025;
    p.z += front * (nose + brow + lips);
  } });
  add(root, 'mannequin-head', headGeometry, body);
  for (const side of [-1, 1]) {
    ellipsoid(root, 'ear', body, [side * h * .039, h * .931, -.002], [h * .007, h * .014, h * .009]);
    const hip = ellipseRadii(m.hip, .76), legX = hip.x * .49;
    const thigh = hip.x * .49;
    const leg: Section[] = [
      { y: h * .025, x: h * .016, z: h * .021, cx: side * legX, cz: .006 },
      { y: h * .07, x: h * .019, z: h * .023, cx: side * legX },
      { y: h * .16, x: h * .030, z: h * .033, cx: side * (legX + h * .005), cz: -.009 },
      { y: h * .23, x: h * .027, z: h * .030, cx: side * legX, cz: -.005 },
      { y: h * .285, x: h * .024, z: h * .027, cx: side * legX, cz: .008 },
      { y: h * .35, x: mix(h * .027, thigh, .55), z: mix(h * .029, hip.z * .78, .48), cx: side * legX },
      { y: h * .43, x: thigh, z: hip.z * .78, cx: side * legX, cz: -.007 },
      { y: h * .49, x: thigh * .99, z: hip.z * .81, cx: side * legX, cz: -.005 },
      { y: h * .52, x: thigh * .65, z: hip.z * .56, cx: side * legX },
    ];
    add(root, 'leg', surface(leg, { radial: 48 }), body);
    const foot = ellipsoid(root, 'foot', body, [side * legX, h * .022, h * .025], [h * .023, h * .022, h * .059]);
    foot.rotation.y = side * -.10;
    const arm = armSections(m, side);
    add(root, 'arm', surface(arm, { radial: 48 }), body);
    const wrist = arm[0].cx!;
    ellipsoid(root, 'palm', body, [wrist, h * .462, .018], [h * .015, h * .030, h * .009]);
    for (let finger = 0; finger < 4; finger++) {
      const length = [ .024, .031, .029, .023 ][finger] * h;
      const digit = ellipsoid(root, 'finger', body, [wrist + side * (finger - 1.5) * h * .007, h * .439 - length / 2, .024], [h * .0038, length / 2 + .005, h * .0045]);
      digit.rotation.x = -.13;
    }
    const thumb = ellipsoid(root, 'thumb', body, [wrist - side * h * .020, h * .457, .027], [h * .0055, h * .020, h * .006]);
    thumb.rotation.z = side * -.32;
  }

  if (!withGarment) return root;
  const outfit = new THREE.Group(); outfit.name = 'outfit'; root.add(outfit);
  const fabric = new THREE.MeshPhysicalMaterial({ color: fabricMap ? '#ffffff' : design.color || '#315d91', map: fabricMap, roughness: .82, sheen: .65, sheenRoughness: .8, sheenColor: new THREE.Color('#c1cad8'), side: THREE.DoubleSide });
  const finished = design.finished_dimensions || {};
  const getGirth = (key: 'bust' | 'waist' | 'hip', ease: number) => Math.max(m[key] + .018, positive(finished[key], (m[key] + ease) * 100) / 100);
  const bust = ellipseRadii(getGirth('bust', .05), .78), waist = ellipseRadii(getGirth('waist', .045), .72), hip = ellipseRadii(getGirth('hip', .05), .76);
  const shoulderY = h * .835;
  const lengthRatios = { mini: .43, knee: .55, midi: .66, maxi: .79, floor: .81 };
  const defaultLength = details.length !== 'unknown' ? h * lengthRatios[details.length] : design.garment === 'Top' ? h * .34 : design.garment === 'Kurti' ? Math.min(m.length, h * .48) : m.length;
  const length = positive(finished.length, defaultLength * 100) / 100;
  const hemY = THREE.MathUtils.clamp(shoulderY - length, h * .035, h * .69);
  const gathered = ['gathered', 'pleated', 'tiered'].includes(details.skirt);
  const flare = design.silhouette === 'Flared' || gathered ? .48 : design.silhouette === 'Straight' ? .015 : .20;
  const hem = { y: hemY, x: hip.x + Math.max(0, h * .545 - hemY) * flare, z: hip.z + Math.max(0, h * .545 - hemY) * flare * .65 };
  const upper: Section[] = [
    { y: h * .545, ...hip, cz: -.009 },
    { y: h * .60, x: mix(hip.x, waist.x, .52), z: mix(hip.z, waist.z, .50) },
    { y: h * .645, ...waist },
    { y: h * .70, x: mix(waist.x, bust.x, .60), z: mix(waist.z, bust.z, .55) },
    { y: h * .755, ...bust, cz: .009 },
    { y: h * .79, x: bust.x * .96, z: bust.z * .82 },
    { y: shoulderY, x: Math.max(m.shoulder, positive(finished.shoulder, m.shoulder * 100) / 100) * .50, z: bust.z * .64 },
  ];
  // A short top starts at its own body section; it must not double back through the hips.
  const start: Section = hemY > upper[0].y ? { ...sample(upper, hemY), y: hemY } : hem;
  const garmentSections = [start, ...upper.filter(s => s.y > hemY)];
  const waistY = h * (details.waist === 'empire' ? .71 : details.waist === 'dropped' ? .59 : .645);
  if (gathered) {
    const anchor = sample(upper, waistY);
    for (const section of garmentSections) if (section.y < waistY) {
      const drop = waistY - section.y;
      section.x = Math.max(section.x, anchor.x + drop * flare);
      section.z = Math.max(section.z, anchor.z + drop * flare * .65);
    }
  }
  const neckline = design.neckline || 'Round';
  const neckX = h * (neckline === 'Boat' ? .075 : neckline === 'Square' ? .058 : .046);
  const neckZ = h * .037;
  const endY = h * .862;
  garmentSections.push({ y: endY, x: neckX, z: neckZ });
  const necklinePoint = (angle: number) => {
    const front = Math.max(0, Math.sin(angle));
    const drop = neckline === 'V-neck' ? .075 * front ** 5 : neckline === 'Square' ? .058 * Math.min(1, front * 2) : neckline === 'Boat' ? .026 * front : neckline === 'Collar' ? .012 * front : .046 * front ** 2;
    return h * (.852 - drop);
  };
  const garmentDeform = (p: THREE.Vector3, angle: number, y: number) => {
    if (y > h * .755) {
      const t = (y - h * .755) / (endY - h * .755);
      p.y = y + (necklinePoint(angle) - endY) * t * t;
      // Sample at the lowered neckline, so the front opening follows the chest
      // instead of folding an inner ring down inside a high shoulder shelf.
      const fitted = sample(garmentSections, p.y);
      p.x = fitted.x * Math.cos(angle);
      p.z = (fitted.cz || 0) + fitted.z * Math.sin(angle);
    }
    // Folds start at the selected waist seam for gathered and pleated skirts.
    const drape = Math.max(0, ((gathered ? waistY : h * .55) - y) / h);
    const frequency = details.skirt === 'pleated' ? 28 : gathered ? 22 : 10;
    let fold = (Math.sin(angle * frequency + .4) + Math.sin(angle * 16) * .3) * drape * (gathered ? .06 : flare > .1 ? .024 : .007);
    const hemBlend = Math.max(0, 1 - (y - hemY) / (h * .14));
    if (details.hem === 'ruffle') fold += Math.sin(angle * 38) * .012 * hemBlend;
    if (details.hem === 'high_low') p.y += Math.max(0, Math.sin(angle)) * h * .10 * hemBlend;
    if (details.hem === 'asymmetric') p.y += (Math.cos(angle) + 1) * h * .045 * hemBlend;
    p.x += Math.cos(angle) * fold; p.z += Math.sin(angle) * fold;
  };
  const armhole = (angle: number, y: number) => {
    const side = Math.abs(Math.cos(angle));
    return y > h * .765 && y < h * .834 && side > .89 + .10 * ((y / h - .80) / .035) ** 2;
  };
  add(outfit, 'garment-shell', surface(garmentSections, { deform: garmentDeform, omit: armhole }), fabric);
  // Fine, fabric-colored piping follows the actual neckline and hem boundaries.
  const seam = new THREE.MeshStandardMaterial({ color: design.color || '#315d91', roughness: .85 });
  function piping(name: string, points: THREE.Vector3[], radius = .0012) {
    add(outfit, name, new THREE.TubeGeometry(new THREE.CatmullRomCurve3(points, true), 128, radius, 6, true), seam);
  }
  piping('neckline-seam', Array.from({ length: 80 }, (_, j) => {
    const a = j / 80 * Math.PI * 2;
    const p = new THREE.Vector3(neckX * Math.cos(a), endY, neckZ * Math.sin(a));
    garmentDeform(p, a, endY); return p;
  }));
  piping('hem-seam', Array.from({ length: 80 }, (_, j) => {
    const a = j / 80 * Math.PI * 2;
    const p = new THREE.Vector3(start.x * Math.cos(a), hemY, (start.cz || 0) + start.z * Math.sin(a));
    garmentDeform(p, a, hemY); return p;
  }), (design.decoration || []).includes('lace') ? .004 : .0014);

  const tiers = details.skirt === 'tiered' ? Math.max(2, details.tiers) : details.hem === 'ruffle' ? Math.max(2, details.tiers) : 1;
  for (let tier = 1; tier < tiers; tier++) {
    const y = hemY + (waistY - hemY) * (details.hem === 'ruffle' && tiers === 2 ? .23 : tier / tiers);
    if (y <= hemY || y >= waistY) continue;
    const section = sample(garmentSections, y);
    piping('skirt-tier-seam', Array.from({ length: 80 }, (_, j) => {
      const angle = j / 80 * Math.PI * 2;
      const p = new THREE.Vector3(section.x * Math.cos(angle), y, (section.cz || 0) + section.z * Math.sin(angle));
      garmentDeform(p, angle, y); return p;
    }), .0018);
    const lower = { ...section, y: y - h * .012, x: section.x + .008, z: section.z + .008 };
    add(outfit, 'gathered-tier-edge', surface([lower, { ...section, y: y + .001 }], { deform(p, angle, level) {
      garmentDeform(p, angle, level);
      p.y += Math.sin(angle * 38) * .002;
    } }), fabric);
  }

  if (design.sleeves !== 'Sleeveless') for (const side of [-1, 1]) {
    const arm = armSections(m, side);
    const fraction = design.sleeves === 'Short' ? .105 : design.sleeves === 'Full' ? .34 : .255;
    const sleeveLength = positive(finished.sleeve, h * fraction * 100) / 100;
    const cuffY = Math.max(h * .48, shoulderY - sleeveLength);
    const sleeve = [{ ...sample(arm, cuffY), y: cuffY }, ...arm.filter(s => s.y > cuffY)];
    const expanded = sleeve.map(s => {
      const t = (s.y - cuffY) / (arm[arm.length - 1].y - cuffY);
      const style = design.sleeve_style;
      const extra = style === 'Flutter' || style === 'Cape' ? .008 + (1 - t) ** 1.3 * .085 : style === 'Bell' ? .007 + (1 - t) ** 2 * .04 : style === 'Puff' || style === 'Gathered' ? .007 + Math.sin(t * Math.PI) * .022 : .007;
      return { ...s, x: s.x + extra, z: s.z + extra };
    });
    add(outfit, 'sleeve', surface(expanded, { radial: 64, deform(p, angle, y) {
      if (design.sleeve_style !== 'Flutter' && design.sleeve_style !== 'Cape') return;
      const edge = Math.max(0, 1 - (y - cuffY) / (shoulderY - cuffY));
      p.y += Math.sin(angle * 7) * .013 * edge;
      p.x += Math.cos(angle) * Math.sin(angle * 7) * .009 * edge;
      p.z += Math.sin(angle) * Math.sin(angle * 7) * .009 * edge;
    } }), fabric);
  }
  return root;
}

export function disposeMannequin(group: THREE.Group) {
  const geometries = new Set<THREE.BufferGeometry>(), materials = new Set<THREE.Material>(), textures = new Set<THREE.Texture>();
  group.traverse(object => {
    if (!(object instanceof THREE.Mesh)) return;
    geometries.add(object.geometry);
    for (const material of Array.isArray(object.material) ? object.material : [object.material]) {
      materials.add(material);
      for (const value of Object.values(material)) if (value instanceof THREE.Texture) textures.add(value);
    }
  });
  textures.forEach(texture => texture.dispose()); materials.forEach(material => material.dispose()); geometries.forEach(geometry => geometry.dispose()); group.clear();
}
