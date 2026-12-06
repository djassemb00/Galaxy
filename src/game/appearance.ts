import { SUIT_COLORS, SUIT_FINISHES, type CrewId, type SuitColor, type SuitFinish } from './state';

/** Identify paintable suit pieces in the two bundled CC0 explorer models.
 * Hair, skin and eyes are intentionally never recoloured. */
const accentMaterials: Record<CrewId, ReadonlySet<string>> = {
  'explorer-m': new Set(['SciFi_Light', 'SciFi_Light_Accent']),
  'explorer-f': new Set(['LightBlue', 'Blue']),
};

type Pigment = 'primary' | 'dark' | 'trim';
const finishMaterials: Record<CrewId, Readonly<Record<string, Pigment>>> = {
  'explorer-m': { SciFi_Main: 'primary', SciFi_MainDark: 'dark', Grey: 'trim' },
  'explorer-f': { Metal: 'primary', Black: 'dark', Grey: 'trim' },
};

/** Return a replacement PBR colour, or undefined to retain the source material. */
export function suitMaterialColor(crew: CrewId, materialName: string, color: SuitColor, finish: SuitFinish): string | undefined {
  if (accentMaterials[crew].has(materialName)) return SUIT_COLORS[color].hex;
  if (finish === 'graphite') return undefined;
  const pigment = finishMaterials[crew][materialName];
  return pigment ? SUIT_FINISHES[finish][pigment] : undefined;
}
