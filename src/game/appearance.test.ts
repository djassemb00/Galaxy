import { describe, expect, it } from 'vitest';
import { suitMaterialColor } from './appearance';
import { SUIT_COLORS, SUIT_FINISHES } from './state';

describe('explorer appearance', () => {
  it('paints only existing suit accents on both rigs', () => {
    expect(suitMaterialColor('explorer-m', 'SciFi_Light_Accent', 'violet', 'graphite')).toBe(SUIT_COLORS.violet.hex);
    expect(suitMaterialColor('explorer-m', 'SciFi_Light', 'lime', 'graphite')).toBe(SUIT_COLORS.lime.hex);
    expect(suitMaterialColor('explorer-f', 'LightBlue', 'amber', 'graphite')).toBe(SUIT_COLORS.amber.hex);
    expect(suitMaterialColor('explorer-f', 'Blue', 'cyan', 'graphite')).toBe(SUIT_COLORS.cyan.hex);
  });

  it('preserves the source model for graphite but repaints armour for alternate finishes', () => {
    expect(suitMaterialColor('explorer-m', 'SciFi_Main', 'copper', 'graphite')).toBeUndefined();
    expect(suitMaterialColor('explorer-f', 'Metal', 'copper', 'graphite')).toBeUndefined();
    expect(suitMaterialColor('explorer-m', 'SciFi_Main', 'copper', 'arctic')).toBe(SUIT_FINISHES.arctic.primary);
    expect(suitMaterialColor('explorer-m', 'SciFi_MainDark', 'copper', 'dune')).toBe(SUIT_FINISHES.dune.dark);
    expect(suitMaterialColor('explorer-f', 'Metal', 'copper', 'dune')).toBe(SUIT_FINISHES.dune.primary);
    expect(suitMaterialColor('explorer-f', 'Black', 'copper', 'arctic')).toBe(SUIT_FINISHES.arctic.dark);
    expect(suitMaterialColor('explorer-f', 'Grey', 'copper', 'arctic')).toBe(SUIT_FINISHES.arctic.trim);
  });

  it('does not change skin, hair or unrelated meshes', () => {
    for (const material of ['Skin', 'Hair_Black', 'DarkBrown', 'Brown', 'Eyes']) {
      expect(suitMaterialColor('explorer-f', material, 'lime', 'arctic')).toBeUndefined();
    }
    expect(suitMaterialColor('explorer-m', 'Unknown', 'amber', 'dune')).toBeUndefined();
  });
});
