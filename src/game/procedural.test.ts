import { describe, expect, it } from 'vitest';
import { HOME_SYSTEM } from './galaxy';
import { CHUNK_SIZE, generateSettlement, heightAt, scatterChunk, settlementAt } from './procedural';

const world = HOME_SYSTEM.planets[0];

describe('streamed local surface', () => {
  it('is deterministic and continuous at tile boundaries', () => {
    const boundary = CHUNK_SIZE;
    expect(heightAt(boundary, 23, world)).toBe(heightAt(1 * CHUNK_SIZE, 23, world));
    expect(heightAt(200, -80, world)).toBe(heightAt(200, -80, world));
    expect(heightAt(200, -80, HOME_SYSTEM.planets[1])).not.toBe(heightAt(200, -80, world));
  });

  it('keeps the landing area level and places reachable starter resources', () => {
    expect(Math.abs(heightAt(0, 18, world))).toBeLessThan(1);
    const positions = [scatterChunk(world, -1, 0), scatterChunk(world, 0, 0)].flat();
    const starters = positions.filter(item => item.id.includes(':starter:'));
    expect(starters.length).toBeGreaterThanOrEqual(5);
    expect(starters.some(item => item.kind === 'iron')).toBe(true);
    expect(starters.some(item => item.kind === 'crystal')).toBe(true);
    expect(new Set(positions.map(item => item.id)).size).toBe(positions.length);
  });

  it('creates reproducible settlements from several modular building types', () => {
    const coordinates: [number, number][] = [];
    for (let x = 2; x < 15; x++) for (let z = 2; z < 15; z++) {
      if (settlementAt(world, x, z)) coordinates.push([x, z]);
    }
    expect(coordinates.length).toBeGreaterThan(0);
    const [x, z] = coordinates[0];
    const plan = generateSettlement(world, x, z)!;
    expect(plan).toEqual(generateSettlement(world, x, z));
    expect(plan.buildings.length).toBeGreaterThanOrEqual(4);
    expect(plan.paths.length).toBe(plan.buildings.length - 1);
    expect(plan.buildings[0].kind).toBe('dome');
    expect(generateSettlement(world, 0, 0)).toBeNull();
  });
});
