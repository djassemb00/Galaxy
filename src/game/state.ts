import { GALAXY_SEED, type Planet } from './galaxy';
import type { ResourceKind } from './procedural';

export type ItemId = ResourceKind | 'oxygen' | 'battery' | 'medkit' | 'fuel' | 'ration';
export type StructureKind = 'habitat' | 'generator';
export type CrewId = 'explorer-m' | 'explorer-f';
export type SuitColor = 'copper' | 'cyan' | 'white' | 'violet' | 'lime' | 'amber';
export type SuitFinish = 'graphite' | 'arctic' | 'dune';
export type PackStyle = 'none' | 'field' | 'survey';

export interface Stats { health: number; oxygen: number; food: number; energy: number }
export interface Position { x: number; z: number }
export const HOME_SHELTER_POSITION: Readonly<Position> = { x: -19, z: -35 };
export const SHELTER_RADIUS = 8; // metres from the centre of a habitat
export interface BuiltStructure { id: string; planetId: string; kind: StructureKind; x: number; z: number; rotation: number }
export interface Progress { gathered: number; scans: number; crafted: number; warps: number }
export interface GameSave {
  version: 1;
  seed: number;
  planetId: string;
  position: Position;
  shipPosition: Position;
  roverPosition: Position;
  shipFuel: number;
  inventory: Record<ItemId, number>;
  stats: Stats;
  crew: CrewId;
  suitColor: SuitColor;
  suitFinish: SuitFinish;
  packStyle: PackStyle;
  harvested: string[];
  discoveries: string[];
  structures: BuiltStructure[];
  progress: Progress;
}

export interface Recipe {
  id: string;
  label: string;
  description: string;
  output: string;
  cost: Partial<Record<ItemId, number>>;
  item?: ItemId;
  structure?: StructureKind;
  icon: 'oxygen' | 'battery' | 'health' | 'fuel' | 'ration' | 'habitat' | 'generator';
}

export const ITEM_LABELS: Record<ItemId, string> = {
  iron: 'حديد خام', crystal: 'بلورات طاقة', ice: 'جليد نقي', fiber: 'ألياف حيوية',
  oxygen: 'عبوة أكسجين', battery: 'بطارية ماسح', medkit: 'عدة إسعاف', fuel: 'خلية وقود', ration: 'حصة غذائية',
};

export const RESOURCE_COLORS: Record<ResourceKind, string> = {
  iron: '#edab78', crystal: '#77e7d4', ice: '#b1d9fa', fiber: '#b6d08c',
};

export const SUIT_COLORS: Record<SuitColor, { label: string; hex: string }> = {
  copper: { label: 'نحاسي', hex: '#e5a777' },
  cyan: { label: 'فيروزي', hex: '#83d9d9' },
  white: { label: 'أبيض', hex: '#e8ece7' },
  violet: { label: 'بنفسجي', hex: '#be9eeb' },
  lime: { label: 'ليموني', hex: '#b7dc8c' },
  amber: { label: 'كهرماني', hex: '#f4ca76' },
};

/** Suit-only pigments. The graphite choice retains the source model's original materials. */
export const SUIT_FINISHES: Record<SuitFinish, { label: string; primary: string; dark: string; trim: string }> = {
  graphite: { label: 'غرافيت', primary: '#35494d', dark: '#15232a', trim: '#879594' },
  arctic: { label: 'قطبي', primary: '#a9bfc3', dark: '#445966', trim: '#d5dfd9' },
  dune: { label: 'رملي', primary: '#a48a70', dark: '#473d39', trim: '#d7b997' },
};

/** Visual-only gear. The default retains the silhouettes of existing saves. */
export const PACK_STYLES: Record<PackStyle, { label: string; description: string }> = {
  none: { label: 'بلا حقيبة', description: 'الهيئة الأساسية' },
  field: { label: 'ميدانية', description: 'حقيبة ومشابك' },
  survey: { label: 'مسح', description: 'أسطوانتان وهوائي' },
};

export const RECIPES: Recipe[] = [
  { id: 'oxygen', label: 'عبوة أكسجين', description: 'استعد 45 وحدة أكسجين', output: '× 1', cost: { iron: 2, ice: 1 }, item: 'oxygen', icon: 'oxygen' },
  { id: 'battery', label: 'بطارية الماسح', description: 'أعد شحن طاقة البدلة', output: '× 1', cost: { crystal: 2, iron: 1 }, item: 'battery', icon: 'battery' },
  { id: 'medkit', label: 'عدة إسعاف', description: 'استعد 45 وحدة صحة', output: '× 1', cost: { fiber: 2, ice: 1 }, item: 'medkit', icon: 'health' },
  { id: 'ration', label: 'حصة غذائية', description: 'استعد 35 وحدة غذاء', output: '× 1', cost: { fiber: 2, ice: 1 }, item: 'ration', icon: 'ration' },
  { id: 'fuel', label: 'خلية وقود', description: 'وقود إضافي للمركبة', output: '× 1', cost: { crystal: 2, iron: 2 }, item: 'fuel', icon: 'fuel' },
  { id: 'habitat', label: 'وحدة سكنية', description: 'ابنِ مأوى على سطح الكوكب', output: 'بناء', cost: { iron: 4, crystal: 2, fiber: 1 }, structure: 'habitat', icon: 'habitat' },
  { id: 'generator', label: 'مولّد ميداني', description: 'ابنِ مصدر طاقة للمستوطنة', output: 'بناء', cost: { iron: 3, crystal: 3 }, structure: 'generator', icon: 'generator' },
];

export function newGame(): GameSave {
  return {
    version: 1, seed: GALAXY_SEED, planetId: 'auro-7', position: { x: 0, z: 18 },
    shipPosition: { x: 8, z: -13 }, roverPosition: { x: -22, z: -18 }, shipFuel: 100,
    inventory: { iron: 0, crystal: 0, ice: 1, fiber: 0, oxygen: 1, battery: 1, medkit: 0, fuel: 1, ration: 0 },
    stats: { health: 100, oxygen: 100, food: 100, energy: 100 },
    crew: 'explorer-m', suitColor: 'copper', suitFinish: 'graphite', packStyle: 'none', harvested: [], discoveries: [], structures: [],
    progress: { gathered: 0, scans: 0, crafted: 0, warps: 0 },
  };
}

const SAVE_KEY = 'madar-v1-save';
const finite = (value: unknown, fallback: number, min: number, max: number) =>
  typeof value === 'number' && Number.isFinite(value) ? Math.max(min, Math.min(max, value)) : fallback;

export function readSave(): GameSave {
  const initial = newGame();
  try {
    const raw = localStorage.getItem(SAVE_KEY);
    if (!raw) return initial;
    const stored = JSON.parse(raw) as Partial<GameSave>;
    if (stored.version !== 1) return initial;
    const inventory = { ...initial.inventory };
    for (const key of Object.keys(inventory) as ItemId[]) inventory[key] = Math.floor(finite(stored.inventory?.[key], inventory[key], 0, 999));
    const stats = { ...initial.stats };
    for (const key of Object.keys(stats) as (keyof Stats)[]) stats[key] = finite(stored.stats?.[key], stats[key], 0, 100);
    const position = (value: Position | undefined, fallback: Position) => ({
      x: finite(value?.x, fallback.x, -1_000_000, 1_000_000),
      z: finite(value?.z, fallback.z, -1_000_000, 1_000_000),
    });
    return {
      ...initial,
      seed: GALAXY_SEED,
      planetId: typeof stored.planetId === 'string' ? stored.planetId : initial.planetId,
      position: position(stored.position, initial.position),
      shipPosition: position(stored.shipPosition, initial.shipPosition),
      roverPosition: position(stored.roverPosition, initial.roverPosition),
      shipFuel: finite(stored.shipFuel, 100, 0, 100),
      inventory, stats,
      crew: stored.crew === 'explorer-f' ? 'explorer-f' : 'explorer-m',
      suitColor: typeof stored.suitColor === 'string' && Object.prototype.hasOwnProperty.call(SUIT_COLORS, stored.suitColor) ? stored.suitColor as SuitColor : 'copper',
      suitFinish: typeof stored.suitFinish === 'string' && Object.prototype.hasOwnProperty.call(SUIT_FINISHES, stored.suitFinish) ? stored.suitFinish as SuitFinish : 'graphite',
      packStyle: typeof stored.packStyle === 'string' && Object.prototype.hasOwnProperty.call(PACK_STYLES, stored.packStyle) ? stored.packStyle as PackStyle : 'none',
      harvested: Array.isArray(stored.harvested) ? stored.harvested.filter((v): v is string => typeof v === 'string').slice(-5000) : [],
      discoveries: Array.isArray(stored.discoveries) ? stored.discoveries.filter((v): v is string => typeof v === 'string').slice(-500) : [],
      structures: Array.isArray(stored.structures) ? stored.structures.filter((s): s is BuiltStructure =>
        Boolean(s && typeof s.id === 'string' && typeof s.planetId === 'string' && (s.kind === 'habitat' || s.kind === 'generator') && Number.isFinite(s.x) && Number.isFinite(s.z) && Number.isFinite(s.rotation) && Math.abs(s.x) <= 1_000_000 && Math.abs(s.z) <= 1_000_000)
      ).slice(-200) : [],
      progress: {
        gathered: Math.floor(finite(stored.progress?.gathered, 0, 0, 100_000)),
        scans: Math.floor(finite(stored.progress?.scans, 0, 0, 100_000)),
        crafted: Math.floor(finite(stored.progress?.crafted, 0, 0, 100_000)),
        warps: Math.floor(finite(stored.progress?.warps, 0, 0, 100_000)),
      },
    };
  } catch { return initial; }
}

export function writeSave(save: GameSave): void {
  try { localStorage.setItem(SAVE_KEY, JSON.stringify(save)); } catch { /* Private mode / quota. */ }
}

export function clearSave(): void {
  try { localStorage.removeItem(SAVE_KEY); } catch { /* No storage available. */ }
}

export function canCraft(inventory: GameSave['inventory'], recipe: Recipe): boolean {
  return Object.entries(recipe.cost).every(([item, amount]) => inventory[item as ItemId] >= amount);
}

export function craft(save: GameSave, recipe: Recipe, position?: Position, rotation = 0): GameSave | null {
  if (!canCraft(save.inventory, recipe)) return null;
  if (recipe.structure && !position) return null;
  const inventory = { ...save.inventory };
  for (const [item, amount] of Object.entries(recipe.cost)) inventory[item as ItemId] -= amount;
  if (recipe.item) inventory[recipe.item]++;
  const structures = recipe.structure && position ? [
    ...save.structures,
    { id: `built:${Date.now()}:${save.structures.length}`, planetId: save.planetId, kind: recipe.structure, x: position.x, z: position.z, rotation },
  ] : save.structures;
  return { ...save, inventory, structures, progress: { ...save.progress, crafted: save.progress.crafted + 1 } };
}

export function useItem(save: GameSave, item: 'oxygen' | 'battery' | 'medkit' | 'fuel' | 'ration'): GameSave | null {
  if (save.inventory[item] <= 0) return null;
  const stats = { ...save.stats };
  if (item === 'oxygen') stats.oxygen = Math.min(100, stats.oxygen + 48);
  if (item === 'battery') stats.energy = Math.min(100, stats.energy + 55);
  if (item === 'medkit') stats.health = Math.min(100, stats.health + 45);
  if (item === 'ration') stats.food = Math.min(100, stats.food + 35);
  return {
    ...save, inventory: { ...save.inventory, [item]: save.inventory[item] - 1 }, stats,
    shipFuel: item === 'fuel' ? Math.min(100, save.shipFuel + 55) : save.shipFuel,
  };
}

export function mission(save: GameSave): { step: number; title: string; detail: string; progress: string } {
  if (save.progress.gathered < 3) return { step: 1, title: 'أول عينات من السطح', detail: 'اجمع ٣ موارد من البيئة المحيطة.', progress: `${save.progress.gathered} / 3` };
  if (save.progress.scans < 1) return { step: 2, title: 'إشارة في الأفق', detail: 'امسح المنطقة بحثًا عن إشارة مجهولة.', progress: '0 / 1' };
  if (save.progress.crafted < 1) return { step: 3, title: 'ابدأ من الصفر', detail: 'اصنع أداة من الموارد التي جمعتها.', progress: '0 / 1' };
  if (save.progress.warps < 1) return { step: 4, title: 'رحلة إلى المجهول', detail: 'افتح خريطة المجرة وانتقل إلى عالم جديد.', progress: '0 / 1' };
  return { step: 5, title: 'المجرة بانتظارك', detail: 'استكشف الكواكب وابنِ مستوطنتك الخاصة.', progress: '∞' };
}

export function breathable(planet: Planet): boolean {
  return planet.kind === 'temperate' || planet.kind === 'ocean';
}

/** Suit thermal limits and damage rates are gameplay values, not human exposure tables. */
export function thermalDamageRate(temperatureC: number): number {
  const deviation = Math.max(0, temperatureC - 65, -45 - temperatureC);
  return Math.min(2.2, deviation * 0.006);
}

/** Integrate foot survival over simulation seconds (not a fixed cost per frame). */
export function advanceSurvival(stats: Stats, planet: Planet, seconds: number, sprinting: boolean, sheltered: boolean): Stats {
  const oxygen = Math.max(0, stats.oxygen - seconds * (breathable(planet) ? 0.004 : 0.16));
  const food = Math.max(0, stats.food - seconds * 0.032);
  const energy = Math.max(0, Math.min(100, stats.energy + seconds * (sprinting ? -1.5 : 0.31)));
  const deprivation = oxygen === 0 || food === 0 ? 1.3 : 0;
  const exposure = sheltered ? 0 : thermalDamageRate(planet.temperatureC);
  const recovery = sheltered && stats.health > 0 && deprivation === 0 ? 0.14 : 0;
  const health = Math.max(0, Math.min(100, stats.health + seconds * (recovery - deprivation - exposure)));
  return { health, oxygen, food, energy };
}
