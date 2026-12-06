import { describe, expect, it } from 'vitest';
import { AU_KM, GALAXY_RADIUS_LY, GALAXY_SEED, HOME_SYSTEM, LIGHT_YEAR_KM, WARP_RANGE_LY, chartSystems, distanceLy, equilibriumTemperatureC, findPlanet, generateNeighborhood, generateSector, orbitPeriodYears, resolvePlanet, sectorForSystem, warpFuelCost } from './galaxy';

describe('galactic generation and scale separation', () => {
  it('keeps physical units explicit instead of putting light-years in the scene', () => {
    expect(GALAXY_RADIUS_LY).toBe(50_000);
    expect(AU_KM).toBeGreaterThan(149_000_000);
    expect(LIGHT_YEAR_KM).toBeGreaterThan(9e12);
    expect(orbitPeriodYears(1, 1)).toBeCloseTo(1);
    expect(equilibriumTemperatureC(1, 1)).toBeCloseTo(4.85);
  });

  it('produces identical systems and unique ordered planets from the same sector seed', () => {
    const first = generateSector(240719, 2, -3);
    expect(generateSector(240719, 2, -3)).toEqual(first);
    expect(generateSector(240720, 2, -3)).not.toEqual(first);
    for (const system of first) {
      expect(system.planets.length).toBeGreaterThanOrEqual(2);
      expect(system.planets.every((planet, index) => index === 0 || planet.orbitAU > system.planets[index - 1].orbitAU)).toBe(true);
      expect(new Set(system.planets.map(planet => planet.id)).size).toBe(system.planets.length);
      expect(system.planets.every(planet => planet.landable === !['gas', 'neptunian'].includes(planet.kind))).toBe(true);
    }
  });

  it('generates the nearby neighbourhood lazily with a fixed landing world', () => {
    const systems = generateNeighborhood();
    expect(systems[0].id).toBe(HOME_SYSTEM.id);
    expect(distanceLy(HOME_SYSTEM, systems[0])).toBe(0);
    expect(findPlanet(systems, 'auro-7')?.planet.kind).toBe('desert');
    expect(findPlanet(systems, 'zeph-5')?.planet.landable).toBe(false);
    expect(findPlanet(systems, 'not-a-world')).toBeUndefined();
    expect(systems.map(system => system.id).length).toBe(new Set(systems.map(system => system.id)).size);
  });

  it('opens deterministic sector charts beyond the starting neighbourhood', () => {
    const chart = chartSystems(GALAXY_SEED, 3, -2);
    expect(chart).toEqual(chartSystems(GALAXY_SEED, 3, -2));
    expect(chart.length).toBeGreaterThan(15);
    expect(chart.some(system => system.id.startsWith('s3_-2_'))).toBe(true);
    expect(chart.some(system => system.id === HOME_SYSTEM.id)).toBe(false);
    expect(new Set(chart.map(system => system.id)).size).toBe(chart.length);
    expect(new Set(chart.map(system => system.planets[0].name)).size).toBeGreaterThan(5);
  });

  it('resolves remote planets from their IDs without retaining every sector in memory', () => {
    const far = generateSector(GALAXY_SEED, 3, -2)[0];
    const planet = far.planets[0];
    expect(sectorForSystem(far.id)).toEqual({ x: 3, z: -2 });
    expect(sectorForSystem(HOME_SYSTEM.id)).toEqual({ x: 0, z: 0 });
    expect(resolvePlanet(planet.id)).toEqual({ planet, system: far });
    expect(resolvePlanet('auro-7')?.system.id).toBe(HOME_SYSTEM.id);
    expect(resolvePlanet('s3_-2_9-p1')).toBeUndefined();
    expect(resolvePlanet('s9999_0_0-p1')).toBeUndefined();
    expect(resolvePlanet('s3_-2_0-p99')).toBeUndefined();
    expect(resolvePlanet('unknown')).toBeUndefined();
  });

  it('charges by jump distance and disallows crossing the galaxy at once', () => {
    const near = generateSector(GALAXY_SEED, 1, 0)[0];
    const far = generateSector(GALAXY_SEED, 3, 0)[0];
    expect(warpFuelCost(HOME_SYSTEM, HOME_SYSTEM)).toBe(8);
    expect(distanceLy(HOME_SYSTEM, near)).toBeLessThan(WARP_RANGE_LY);
    expect(warpFuelCost(HOME_SYSTEM, near)).toBeGreaterThan(8);
    expect(warpFuelCost(HOME_SYSTEM, near)).toBe(warpFuelCost(near, HOME_SYSTEM));
    expect(distanceLy(HOME_SYSTEM, far)).toBeGreaterThan(WARP_RANGE_LY);
    expect(warpFuelCost(HOME_SYSTEM, far)).toBeNull();
  });

  it('rejects fractional sector coordinates', () => {
    expect(() => generateSector(1, 0.4, 0)).toThrow();
    expect(() => chartSystems(1, 0, 0.5)).toThrow();
  });
});
