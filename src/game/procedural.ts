import { hashSeed, randomFrom, type Planet, type PlanetKind } from './galaxy';

export const CHUNK_SIZE = 48; // metres in the local landing simulation
export type ResourceKind = 'iron' | 'crystal' | 'ice' | 'fiber';
export type DecorationKind = 'rock' | 'boulder' | 'rock-spire' | 'flora-spike' | 'flora-blob' | 'flora-lava' | 'flora-swirl' | 'flora-float' | 'flora-light' | 'flora-small' | 'bush';

export interface Placement {
  id: string;
  x: number;
  z: number;
  scale: number;
  rotation: number;
  kind: ResourceKind | DecorationKind;
  resource: boolean;
}

export interface BiomeTheme {
  ground: [string, string, string];
  fog: string;
  skyTop: string;
  skyHorizon: string;
  sun: string;
  accent: string;
  water?: string;
}

export const BIOMES: Record<PlanetKind, BiomeTheme> = {
  desert: { ground: ['#71574e', '#a1775f', '#c29973'], fog: '#ad8876', skyTop: '#182d3a', skyHorizon: '#d69375', sun: '#ffcf9e', accent: '#f4b97d' },
  temperate: { ground: ['#304a45', '#567364', '#88856a'], fog: '#789598', skyTop: '#142d3e', skyHorizon: '#a5b5a5', sun: '#fff0bb', accent: '#9fe7c2' },
  ice: { ground: ['#425665', '#7795a1', '#bdd4d2'], fog: '#a0c3cf', skyTop: '#162a44', skyHorizon: '#aecbdb', sun: '#e7f4ff', accent: '#a6ecf2' },
  volcanic: { ground: ['#22262c', '#4c3b38', '#766057'], fog: '#795149', skyTop: '#1d1c2b', skyHorizon: '#a65845', sun: '#ff9a62', accent: '#ffa470' },
  ocean: { ground: ['#3a5959', '#648988', '#a7a795'], fog: '#84b9bc', skyTop: '#173847', skyHorizon: '#a4c6c2', sun: '#fff0c2', accent: '#90e6df', water: '#347d8c' },
  gas: { ground: ['#866e5d', '#b3a089', '#dbc5a0'], fog: '#c0ad91', skyTop: '#343044', skyHorizon: '#d2a883', sun: '#ffdbab', accent: '#e5c9a2' },
  neptunian: { ground: ['#30485c', '#547890', '#80a2af'], fog: '#7899b6', skyTop: '#18253f', skyHorizon: '#7e9cbd', sun: '#d0ecff', accent: '#add6f7' },
};

function gridHash(seed: number, x: number, y: number): number {
  let n = Math.imul(x, 374761393) + Math.imul(y, 668265263) + seed;
  n = Math.imul(n ^ (n >>> 13), 1274126177);
  return ((n ^ (n >>> 16)) >>> 0) / 4294967295;
}

function smooth(t: number): number { return t * t * (3 - 2 * t); }
function lerp(a: number, b: number, t: number): number { return a + (b - a) * t; }

export function noise2D(x: number, z: number, seed: number): number {
  const ix = Math.floor(x);
  const iz = Math.floor(z);
  const u = smooth(x - ix);
  const v = smooth(z - iz);
  return lerp(
    lerp(gridHash(seed, ix, iz), gridHash(seed, ix + 1, iz), u),
    lerp(gridHash(seed, ix, iz + 1), gridHash(seed, ix + 1, iz + 1), u), v,
  ) * 2 - 1;
}

function fractal(x: number, z: number, seed: number): number {
  let sum = 0, amplitude = 1, frequency = 1;
  for (let octave = 0; octave < 4; octave++) {
    sum += amplitude * noise2D(x * frequency, z * frequency, seed + octave * 1013);
    amplitude *= 0.53;
    frequency *= 2.07;
  }
  return sum;
}

export function heightAt(x: number, z: number, planet: Planet): number {
  const seed = planet.seed;
  const low = fractal(x / 155, z / 155, seed) * 9;
  const detail = fractal(x / 37, z / 37, seed ^ 0x561a) * 3.2;
  const ridge = Math.pow(Math.abs(noise2D(x / 82, z / 82, seed ^ 0x42aa)), 3) * 10;
  const roughness = planet.kind === 'volcanic' ? 1.85 : planet.kind === 'ice' ? 1.1 : 1;
  const wild = (low + detail + ridge - 1.5) * roughness;
  // Flatten the initial landing site/outpost without changing the infinite terrain elsewhere.
  const radius = Math.hypot(x, z + 18);
  const transition = smooth(Math.max(0, Math.min(1, (radius - 42) / 37)));
  const landing = noise2D(x / 27, z / 27, seed + 19) * 0.22;
  const island = planet.kind === 'ocean' ? Math.max(0, 4 - Math.hypot(x, z) / 55) : 0;
  return landing * (1 - transition) + wild * transition + island;
}

/** A deterministic list for a tile. IDs/positions remain stable across reloads. */
export function scatterChunk(planet: Planet, chunkX: number, chunkZ: number): Placement[] {
  const rng = randomFrom(hashSeed(planet.seed, chunkX, chunkZ, 'scatter'));
  const placements: Placement[] = [];
  for (let i = 0; i < 8; i++) {
    const x = chunkX * CHUNK_SIZE + 4 + rng() * (CHUNK_SIZE - 8);
    const z = chunkZ * CHUNK_SIZE + 4 + rng() * (CHUNK_SIZE - 8);
    const roll = rng();
    const size = 0.67 + rng() * 0.74;
    const rotation = rng() * Math.PI * 2;
    // Leave room for the landing pad and settlement.
    if (Math.hypot(x, z + 18) < 44) continue;
    let kind: Placement['kind'];
    let resource = false;
    if (roll < 0.12) { kind = 'iron'; resource = true; }
    else if (roll < 0.21) { kind = 'crystal'; resource = true; }
    else if (roll < 0.27 && (planet.kind === 'ice' || planet.kind === 'ocean')) { kind = 'ice'; resource = true; }
    else if (roll < 0.34 && planet.kind !== 'volcanic') { kind = 'fiber'; resource = true; }
    else if (roll < 0.53) kind = rng() < 0.3 ? 'boulder' : 'rock';
    else if (roll < 0.65) kind = 'rock-spire';
    else if (planet.kind === 'ice') kind = rng() < 0.6 ? 'flora-light' : 'bush';
    else if (planet.kind === 'volcanic') kind = rng() < 0.55 ? 'rock-spire' : 'flora-lava';
    else if (planet.kind === 'temperate') kind = rng() < 0.5 ? 'flora-blob' : rng() < 0.5 ? 'flora-float' : 'bush';
    else if (planet.kind === 'ocean') kind = rng() < 0.55 ? 'flora-swirl' : 'flora-float';
    else kind = rng() < 0.55 ? 'flora-spike' : 'flora-small';
    placements.push({ id: `${planet.id}:${chunkX}:${chunkZ}:${i}`, x, z, scale: size, rotation, kind, resource });
  }
  // An accessible set of starter resources, regenerated on every world but harvested per-world.
  if (chunkX >= -1 && chunkX <= 0 && chunkZ >= -1 && chunkZ <= 0) {
    const starters: [ResourceKind, number, number][] = [
      ['iron', -8, 14], ['crystal', 8, 6], ['iron', -22, 10],
      ['fiber', -14, 25], ['crystal', 29, 10], ['ice', 25, -3],
    ];
    for (const [kind, x, z] of starters) {
      if (Math.floor(x / CHUNK_SIZE) === chunkX && Math.floor(z / CHUNK_SIZE) === chunkZ) {
        placements.push({ id: `${planet.id}:starter:${kind}:${x}:${z}`, x, z, scale: kind === 'iron' ? 0.65 : 1.4, rotation: rng() * 6.28, kind, resource: true });
      }
    }
  }
  return placements;
}

export function settlementAt(planet: Planet, chunkX: number, chunkZ: number): boolean {
  if (Math.abs(chunkX) < 2 && Math.abs(chunkZ) < 2) return false;
  return (hashSeed(planet.seed, 'settlement', chunkX, chunkZ) % 100) < 5;
}

export interface SettlementPlan {
  role: 'research' | 'mining' | 'relay';
  buildings: { kind: 'dome' | 'habitat' | 'habitat-long' | 'lab' | 'solar' | 'generator' | 'antenna'; x: number; z: number; rotation: number; height: number }[];
  paths: { fromX: number; fromZ: number; toX: number; toZ: number }[];
}

/** Reproducible little outposts assembled from a common modular sci-fi kit. */
export function generateSettlement(planet: Planet, chunkX: number, chunkZ: number): SettlementPlan | null {
  if (!settlementAt(planet, chunkX, chunkZ)) return null;
  const rng = randomFrom(hashSeed(planet.seed, 'layout', chunkX, chunkZ));
  const centreX = chunkX * CHUNK_SIZE + CHUNK_SIZE / 2;
  const centreZ = chunkZ * CHUNK_SIZE + CHUNK_SIZE / 2;
  const roles = ['research', 'mining', 'relay'] as const;
  const role = roles[Math.floor(rng() * roles.length)];
  const buildings: SettlementPlan['buildings'] = [
    { kind: 'dome', x: centreX, z: centreZ, rotation: rng() * 6.28, height: 4.5 },
    { kind: role === 'research' ? 'lab' : 'habitat-long', x: centreX - 12, z: centreZ - 7, rotation: rng() * 1.2, height: 4.1 },
    { kind: 'solar', x: centreX + 11, z: centreZ + 8, rotation: -0.5 + rng(), height: 1.8 },
    { kind: role === 'relay' ? 'antenna' : 'generator', x: centreX - 7, z: centreZ + 13, rotation: rng() * 6.28, height: role === 'relay' ? 4.8 : 1.6 },
  ];
  if (rng() > 0.42) buildings.push({ kind: role === 'mining' ? 'generator' : 'habitat', x: centreX + 11, z: centreZ - 11, rotation: rng() * 6.28, height: 3.8 });
  return {
    role, buildings,
    paths: buildings.slice(1).map(building => ({ fromX: centreX, fromZ: centreZ, toX: building.x, toZ: building.z })),
  };
}
