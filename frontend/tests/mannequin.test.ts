import { describe, expect, test, vi } from 'vitest';
import * as THREE from 'three';
import { createMannequin, disposeMannequin, fitWarnings } from '../app/lib/mannequin';

const profile = { bust: 90, waist: 76, hip: 98, shoulder: 38, length: 105 };
const design = { garment: 'Dress', silhouette: 'Straight', sleeves: 'Sleeveless', neckline: 'Round', color: '#315d91' };
const build = (body = profile, height = 165, outfit: Record<string, any> = design) => createMannequin(outfit, body, height, '#dedbd4', true);

// Measure the generated mesh, independently of its ellipse/radius implementation.
function circumference(model: THREE.Group, name: string, y: number) {
  const mesh = model.getObjectByName(name) as THREE.Mesh;
  const positions = mesh.geometry.getAttribute('position');
  const points: THREE.Vector3[] = [];
  for (let i = 0; i < positions.count; i++) if (Math.abs(positions.getY(i) - y) < 1e-6) points.push(new THREE.Vector3().fromBufferAttribute(positions, i));
  expect(points.length).toBeGreaterThan(40);
  return points.slice(1).reduce((sum, point, i) => sum + point.distanceTo(points[i]), 0) * 100;
}

describe('measurement-driven mannequin geometry', () => {
  test.each([profile, { bust: 125, waist: 112, hip: 138, shoulder: 46, length: 115 }])('preserves actual body circumferences for %j', body => {
    const model = build(body);
    for (const [key, level] of [['bust', .755], ['waist', .645], ['hip', .545]] as const) {
      expect(circumference(model, 'body-torso', 1.65 * level)).toBeCloseTo(body[key], 1);
    }
    disposeMannequin(model);
  });

  test('changing height lengthens anatomy without enlarging measured girths', () => {
    for (const height of [145, 185]) {
      const model = build(profile, height);
      const bounds = new THREE.Box3().setFromObject(model);
      expect(bounds.max.y).toBeCloseTo(height / 100, 5);
      expect(bounds.min.y).toBeCloseTo(0, 4);
      expect(circumference(model, 'body-torso', height / 100 * .755)).toBeCloseTo(90, 1);
      disposeMannequin(model);
    }
  });

  test('finished dimensions control garment girth and shoulder-to-hem length', () => {
    const model = build(profile, 165, { ...design, finished_dimensions: { bust: 100, waist: 86, hip: 108, length: 92 } });
    expect(circumference(model, 'garment-shell', 1.65 * .755)).toBeCloseTo(100, 1);
    expect(circumference(model, 'garment-shell', 1.65 * .645)).toBeCloseTo(86, 1);
    expect(circumference(model, 'garment-shell', 1.65 * .545)).toBeCloseTo(108, 1);
    const shell = model.getObjectByName('garment-shell') as THREE.Mesh;
    shell.geometry.computeBoundingBox();
    expect(shell.geometry.boundingBox!.min.y).toBeCloseTo(1.65 * .835 - .92, 5);
    disposeMannequin(model);
  });

  test('outfit changes with the body and flags dimensions below body size', () => {
    const large = { ...profile, bust: 120, waist: 108, hip: 132 };
    const model = build(large);
    expect(circumference(model, 'garment-shell', 1.65 * .755)).toBeCloseTo(125, 1);
    expect(fitWarnings({ finished_dimensions: { bust: 95, waist: 76, hip: null } }, large)).toEqual(['bust', 'waist']);
    expect(fitWarnings({ finished_dimensions: {} }, profile)).toEqual([]);
    disposeMannequin(model);
  });

  test.each(['Top', 'Kurti', 'Dress', 'Kameez'])('%s has finite vertices and normals at both height limits', garment => {
    for (const height of [80, 230]) {
      const model = build(profile, height, { ...design, garment, sleeves: 'Full', sleeve_style: 'Bell' });
      model.traverse(object => {
        if (!(object instanceof THREE.Mesh)) return;
        for (const name of ['position', 'normal', 'uv']) {
          expect(Array.from(object.geometry.getAttribute(name).array).every(Number.isFinite)).toBe(true);
        }
      });
      const shell = model.getObjectByName('garment-shell') as THREE.Mesh;
      shell.geometry.computeBoundingBox();
      expect(shell.geometry.boundingBox!.min.y).toBeGreaterThan(0);
      disposeMannequin(model);
    }
  });

  test('hiding the outfit keeps the measured body and releases shared resources once', () => {
    const model = createMannequin(design, profile, 165, '#dedbd4', false);
    expect(model.getObjectByName('outfit')).toBeUndefined();
    const mesh = model.getObjectByName('body-torso') as THREE.Mesh;
    const dispose = vi.spyOn(mesh.material as THREE.Material, 'dispose');
    disposeMannequin(model);
    expect(dispose).toHaveBeenCalledTimes(1);
    expect(model.children).toHaveLength(0);
  });
});
