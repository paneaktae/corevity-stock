import { describe, expect, it } from 'vitest';
import { Box3, Vector3 } from 'three';
import { equipment, equipmentGroups } from '../shared/space-equipment';
import { equipmentModel } from '../src/components/space3d/models';
import { extraModels } from '../src/components/space3d/extra';
import type { Facing } from '../shared/space-facing';

const size = (type: string, w: number, d: number, facing: Facing = 0) =>
  new Box3().setFromObject(equipmentModel(type, w, d, extraModels, facing)).getSize(new Vector3());

describe('gym space equipment', () => {
  it('has unique keys in known groups and footprints the layout can save', () => {
    expect(new Set(equipment.map((entry) => entry.key)).size).toBe(equipment.length);
    const groups = new Set(equipmentGroups.map((group) => group.key));
    for (const entry of equipment) {
      expect(groups.has(entry.group)).toBe(true);
      expect(entry.key.length).toBeLessThanOrEqual(60);
      expect(Math.min(entry.w, entry.d)).toBeGreaterThanOrEqual(10);
      expect(Math.max(entry.w, entry.d)).toBeLessThanOrEqual(2000);
    }
  });
  it('builds a 3D model for every type that stays close to its footprint', () => {
    const tooBig = equipment.flatMap((entry) => {
      const box = size(entry.key, entry.w / 100, entry.d / 100);
      // Handles, plates and bars may stick out a little.
      return box.x > (entry.w / 100) * 1.15 + 0.15 || box.z > (entry.d / 100) * 1.15 + 0.15 || box.y <= 0 || box.y > 3
        ? [`${entry.key}: ${box.x.toFixed(2)}x${box.z.toFixed(2)}x${box.y.toFixed(2)} for ${entry.w}x${entry.d}`]
        : [];
    });
    expect(tooBig).toEqual([]);
  });
  it('has its own model for every type except the custom item', () => {
    const plain = size('Other', 1, 1);
    const missing = equipment.filter((entry) => entry.key !== 'Other' && size(entry.key, 1, 1).equals(plain));
    expect(missing.map((entry) => entry.key)).toEqual([]);
  });
  it('turns the model with a rotated footprint', () => {
    const normal = size('Treadmills', 0.9, 2.1);
    for (const facing of [90, 270] as const) {
      const turned = size('Treadmills', 2.1, 0.9, facing);
      expect(turned.x).toBeCloseTo(normal.z, 3);
      expect(turned.z).toBeCloseTo(normal.x, 3);
    }
    const down = size('Treadmills', 0.9, 2.1, 180);
    expect(down.x).toBeCloseTo(normal.x, 3);
    expect(down.z).toBeCloseTo(normal.z, 3);
  });
  it('puts the front of the model on the side it faces', () => {
    // The treadmill console is at the front: its centre sits on the facing side of the model.
    const centre = (facing: Facing) => new Box3().setFromObject(equipmentModel('Treadmills', facing % 180 ? 2.1 : 0.9, facing % 180 ? 0.9 : 2.1, extraModels, facing)).getCenter(new Vector3());
    expect(centre(0).z).toBeLessThan(centre(180).z);
    expect(centre(90).x).toBeGreaterThan(centre(270).x);
  });
});
