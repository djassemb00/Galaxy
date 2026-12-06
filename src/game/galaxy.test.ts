import { describe, expect, it } from 'vitest';
import { AU_KM, GALAXY_RADIUS_LY, HOME_SYSTEM, LIGHT_YEAR_KM, distanceLy, equilibriumTemperatureC, findPlanet, generateNeighborhood, generateSector, orbitPeriodYears } from './galaxy';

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

  it('rejects fractional sector coordinates', () => {
    expect(() => generateSector(1, 0.4, 0)).toThrow();
  });
});
