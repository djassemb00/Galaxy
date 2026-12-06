import { describe, expect, it, vi } from 'vitest';
import { GALAXY_SEED, HOME_SYSTEM, generateSector, resolvePlanet, sectorForSystem } from './galaxy';
import { RECIPES, advanceSurvival, canCraft, craft, mission, newGame, readSave, thermalDamageRate, useItem, writeSave } from './state';

describe('survival and crafting', () => {
  it('does not craft without resources or make inventory negative', () => {
    const save = newGame();
    const recipe = RECIPES.find(item => item.id === 'oxygen')!;
    expect(canCraft(save.inventory, recipe)).toBe(false);
    expect(craft(save, recipe)).toBeNull();
    expect(save.inventory.iron).toBe(0);
  });

  it('spends the right ingredients and creates a usable oxygen canister', () => {
    const save = newGame();
    save.inventory.iron = 2;
    const recipe = RECIPES.find(item => item.id === 'oxygen')!;
    const result = craft(save, recipe)!;
    expect(result.inventory.iron).toBe(0);
    expect(result.inventory.ice).toBe(0);
    expect(result.inventory.oxygen).toBe(2);
    expect(result.progress.crafted).toBe(1);
    expect(save.inventory.iron).toBe(2); // pure reducer
    result.stats.oxygen = 22;
    expect(useItem(result, 'oxygen')?.stats.oxygen).toBe(70);
  });

  it('lets gathered fiber and ice restore food through a crafted ration', () => {
    const save = newGame();
    save.inventory.fiber = 2;
    save.stats.food = 40;
    const ration = RECIPES.find(item => item.id === 'ration')!;
    const result = craft(save, ration)!;
    expect(result.inventory.ration).toBe(1);
    expect(useItem(result, 'ration')?.stats.food).toBe(75);
  });

  it('requires a position for constructions and stores their planet', () => {
    const save = newGame();
    save.inventory.iron = 4;
    save.inventory.crystal = 2;
    save.inventory.fiber = 1;
    const recipe = RECIPES.find(item => item.id === 'habitat')!;
    expect(craft(save, recipe)).toBeNull();
    const result = craft(save, recipe, { x: 14, z: 39 })!;
    expect(result.structures[0]).toMatchObject({ planetId: 'auro-7', kind: 'habitat', x: 14, z: 39 });
  });

  it('makes extreme temperature hazardous without harming temperate worlds', () => {
    expect(thermalDamageRate(-45)).toBe(0);
    expect(thermalDamageRate(65)).toBe(0);
    expect(thermalDamageRate(-64)).toBeGreaterThan(0);
    expect(thermalDamageRate(170)).toBeGreaterThan(thermalDamageRate(-64));
    expect(thermalDamageRate(900)).toBeLessThanOrEqual(2.2);
  });

  it('damages unprotected explorers, but permits recovery in a shelter', () => {
    const original = { ...newGame().stats, health: 60 };
    const cold = HOME_SYSTEM.planets[2];
    const hot = { ...cold, temperatureC: 170 };
    const exposed = advanceSurvival(original, cold, 30, false, false);
    expect(exposed.health).toBeCloseTo(60 - thermalDamageRate(cold.temperatureC) * 30);
    expect(advanceSurvival(original, hot, 30, false, false).health).toBeLessThan(exposed.health);
    expect(advanceSurvival(original, cold, 30, false, true).health).toBeCloseTo(64.2);
    expect(original.health).toBe(60); // no mutation of the caller's snapshot
  });

  it('still takes damage from empty oxygen or food inside a shelter', () => {
    const stats = { ...newGame().stats, health: 30, oxygen: 0, food: 0 };
    const result = advanceSurvival(stats, HOME_SYSTEM.planets[2], 10, false, true);
    expect(result.health).toBeCloseTo(17);
    expect(result.oxygen).toBe(0);
    expect(advanceSurvival({ ...stats, health: 99 }, HOME_SYSTEM.planets[1], 20, false, true).health).toBeLessThan(99);
  });

  it('ignores corrupt structures and clamps persisted resources', () => {
    const saved = { ...newGame(), inventory: { ...newGame().inventory, iron: -40 }, structures: [
      { id: 'valid', planetId: 'auro-7', kind: 'habitat', x: 14, z: 28, rotation: 0 },
      { id: 'bad', planetId: 'auro-7', kind: 'habitat', x: 'Infinity', z: 28, rotation: 0 },
      { id: 'bad2', planetId: 'auro-7', kind: 'generator', x: 14, z: 2000000, rotation: 0 },
    ] };
    vi.stubGlobal('localStorage', { getItem: () => JSON.stringify(saved) });
    try {
      const restored = readSave();
      expect(restored.structures).toHaveLength(1);
      expect(restored.structures[0].id).toBe('valid');
      expect(restored.inventory.iron).toBe(0);
    } finally { vi.unstubAllGlobals(); }
  });

  it('restores the new appearance without changing a save file version', () => {
    const data = new Map<string, string>();
    vi.stubGlobal('localStorage', {
      getItem: (key: string) => data.get(key) ?? null,
      setItem: (key: string, value: string) => data.set(key, value),
    });
    try {
      const saved = { ...newGame(), crew: 'explorer-f' as const, suitColor: 'violet' as const, suitFinish: 'arctic' as const, packStyle: 'survey' as const };
      writeSave(saved);
      expect(readSave()).toMatchObject({ version: 1, crew: 'explorer-f', suitColor: 'violet', suitFinish: 'arctic', packStyle: 'survey' });
    } finally { vi.unstubAllGlobals(); }
  });

  it('keeps old character saves compatible and ignores invalid palette names', () => {
    let saved: unknown = { ...newGame(), suitColor: 'cyan', suitFinish: undefined, packStyle: undefined };
    vi.stubGlobal('localStorage', { getItem: () => JSON.stringify(saved) });
    try {
      expect(readSave()).toMatchObject({ suitColor: 'cyan', suitFinish: 'graphite', packStyle: 'none' });
      saved = { ...newGame(), suitColor: '__proto__', suitFinish: 'invalid', packStyle: '__proto__' };
      expect(readSave()).toMatchObject({ suitColor: 'copper', suitFinish: 'graphite', packStyle: 'none' });
    } finally { vi.unstubAllGlobals(); }
  });

  it('restores a landing world outside the starting chart with fuel and coordinates', () => {
    const remote = generateSector(GALAXY_SEED, 3, -2)[0].planets[0];
    const saved = { ...newGame(), planetId: remote.id, shipFuel: 37, position: { x: 325, z: -90 } };
    vi.stubGlobal('localStorage', { getItem: () => JSON.stringify(saved) });
    try {
      const restored = readSave();
      expect(restored.planetId).toBe(remote.id);
      expect(restored.shipFuel).toBe(37);
      expect(restored.position).toEqual({ x: 325, z: -90 });
      expect(resolvePlanet(restored.planetId, restored.seed)?.planet).toEqual(remote);
      expect(sectorForSystem(resolvePlanet(restored.planetId, restored.seed)!.system.id)).toEqual({ x: 3, z: -2 });
    } finally { vi.unstubAllGlobals(); }
  });

  it('tracks mission milestones in order', () => {
    const save = newGame();
    expect(mission(save).step).toBe(1);
    save.progress.gathered = 3;
    expect(mission(save).step).toBe(2);
    save.progress.scans = 1;
    save.progress.crafted = 1;
    save.progress.warps = 1;
    expect(mission(save).step).toBe(5);
  });
});
