// Three different physical scales are intentionally kept separate: light-years for
// galactic positions, AU for orbits and kilometres for radii, metres for a landing.
// Nothing in the WebGL scene is ever positioned at astronomical coordinates.
export const GALAXY_RADIUS_LY = 50_000;
export const LIGHT_YEAR_KM = 9.4607e12;
export const AU_KM = 149_597_870.7;
export const EARTH_RADIUS_KM = 6_371;
export const GALAXY_SEED = 240719;
export const SECTOR_SIZE_LY = 64;
export const WARP_RANGE_LY = 120; // fictional range of one jump, not a physical speed limit
const HOME_OFFSET_LY = 26_000; // position of the home system relative to the galactic centre

export type PlanetKind = 'desert' | 'temperate' | 'ice' | 'volcanic' | 'ocean' | 'gas' | 'neptunian';
export type StarClass = 'M' | 'K' | 'G' | 'F' | 'A' | 'B' | 'O';
export type Phenomenon = 'nebula' | 'asteroids' | 'flare' | 'aurora' | 'pulsar' | 'blackhole';

export interface Planet {
  id: string;
  name: string;
  kind: PlanetKind;
  radiusKm: number;
  orbitAU: number;
  temperatureC: number;
  gravityG: number;
  atmosphere: string;
  seed: number;
  landable: boolean;
}

export interface StarSystem {
  id: string;
  name: string;
  // Relative to the solar neighbourhood, in light-years (not scene units).
  xLy: number;
  zLy: number;
  class: StarClass;
  luminositySolar: number;
  massSolar: number;
  temperatureK: number;
  phenomenon: Phenomenon;
  planets: Planet[];
}

export const PLANET_LABELS: Record<PlanetKind, string> = {
  desert: 'صحراوي', temperate: 'معتدل', ice: 'جليدي', volcanic: 'بركاني',
  ocean: 'محيطي', gas: 'عملاق غازي', neptunian: 'نبتوني',
};

export const PHENOMENA: Record<Phenomenon, { label: string; description: string }> = {
  nebula: { label: 'سديم غازي', description: 'سحابة من الغاز والغبار بين النجوم؛ قد تُحجب فيها الرؤية.' },
  asteroids: { label: 'حزام كويكبات', description: 'حطام صخري يدور حول النجم ويحتوي على معادن قيّمة.' },
  flare: { label: 'توهّج نجمي', description: 'انبعاث طاقة من سطح النجم يرفع شدة الإشعاع مؤقتًا.' },
  aurora: { label: 'شفق قطبي', description: 'تفاعل الجسيمات المشحونة مع الغلاف الجوي والمجال المغناطيسي.' },
  pulsar: { label: 'نجم نابض', description: 'نجم نيوتروني دوّار يطلق حزمًا منتظمة من الإشعاع.' },
  blackhole: { label: 'ثقب أسود قريب', description: 'منطقة تتأثر فيها المادة المجاورة بجاذبية شديدة.' },
};

export const STAR_COLORS: Record<StarClass, string> = {
  M: '#ff8c72', K: '#ffc68e', G: '#ffebba', F: '#eff5ff',
  A: '#c8dcff', B: '#a7caff', O: '#8baaff',
};

export const STAR_LABELS: Record<StarClass, string> = {
  M: 'قزم أحمر', K: 'قزم برتقالي', G: 'نجم أصفر', F: 'نجم أبيض مصفر',
  A: 'نجم أبيض', B: 'نجم أزرق', O: 'نجم أزرق فائق',
};

export function hashSeed(...parts: (string | number)[]): number {
  let hash = 2166136261;
  for (const part of parts) {
    for (const char of String(part)) {
      hash ^= char.charCodeAt(0);
      hash = Math.imul(hash, 16777619);
    }
    hash ^= 124;
    hash = Math.imul(hash, 16777619);
  }
  return hash >>> 0;
}

export function randomFrom(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state += 0x6D2B79F5;
    let value = state;
    value = Math.imul(value ^ (value >>> 15), value | 1);
    value ^= value + Math.imul(value ^ (value >>> 7), value | 61);
    return ((value ^ (value >>> 14)) >>> 0) / 4294967296;
  };
}

const syllables = ['أوريون', 'إيلارا', 'سيريوس', 'فيغا', 'نيريس', 'ألتير', 'تاليا', 'سولار', 'كاسيوبيا', 'ليارا', 'أثير', 'أركاديا', 'أندارا', 'ميريديان'];
const phenomenonOrder: Phenomenon[] = ['nebula', 'asteroids', 'flare', 'aurora', 'pulsar', 'blackhole'];

function starClass(r: number): StarClass {
  // Approximate visual mix, not a scientific stellar population synthesis.
  if (r < 0.69) return 'M';
  if (r < 0.84) return 'K';
  if (r < 0.94) return 'G';
  if (r < 0.977) return 'F';
  if (r < 0.993) return 'A';
  if (r < 0.999) return 'B';
  return 'O';
}

const starMass: Record<StarClass, [number, number]> = {
  M: [0.12, 0.55], K: [0.6, 0.85], G: [0.86, 1.04], F: [1.05, 1.4],
  A: [1.4, 2.1], B: [2.1, 8], O: [8, 20],
};
const starTemperature: Record<StarClass, [number, number]> = {
  M: [2500, 3900], K: [3900, 5200], G: [5200, 6000], F: [6000, 7500],
  A: [7500, 10000], B: [10000, 30000], O: [30000, 50000],
};

export function equilibriumTemperatureC(luminositySolar: number, orbitAU: number): number {
  return 278 * Math.pow(luminositySolar, 0.25) / Math.sqrt(orbitAU) - 273.15;
}

export function orbitPeriodYears(orbitAU: number, massSolar: number): number {
  return Math.sqrt(Math.pow(orbitAU, 3) / massSolar);
}

export function distanceLy(a: StarSystem, b: StarSystem): number {
  return Math.hypot(a.xLy - b.xLy, a.zLy - b.zLy);
}

function makePlanet(seed: number, index: number, previousOrbit: number, luminositySolar: number, rng: () => number, systemId: string): Planet {
  const orbitAU = Number((previousOrbit + 0.35 + rng() * (index > 2 ? 1.65 : 0.85)).toFixed(2));
  const equilibrium = equilibriumTemperatureC(luminositySolar, orbitAU);
  const random = rng();
  let kind: PlanetKind;
  if (index >= 2 && random < 0.23) kind = rng() < 0.55 ? 'gas' : 'neptunian';
  else if (equilibrium < -65) kind = 'ice';
  else if (equilibrium > 120) kind = random < 0.5 ? 'volcanic' : 'desert';
  else if (equilibrium > 20) kind = random < 0.22 ? 'volcanic' : 'desert';
  else kind = random < 0.22 ? 'ocean' : random < 0.64 ? 'temperate' : 'ice';

  const gas = kind === 'gas' || kind === 'neptunian';
  const radiusKm = Math.round(gas ? (kind === 'gas' ? 32_000 : 17_000) + rng() * (kind === 'gas' ? 39_000 : 12_000) : 2_500 + rng() * 7_300);
  const atmosphere = gas ? 'غلاف كثيف بلا سطح صلب' : kind === 'temperate' || kind === 'ocean' ? 'غلاف جوي قابل للتنفس' : 'غلاف رقيق — يلزم الأكسجين';
  return {
    id: `${systemId}-p${index + 1}`, name: `${syllables[hashSeed(seed, systemId, index) % syllables.length]}-${index + 1}`,
    kind, radiusKm, orbitAU,
    // A greenhouse/geothermal gameplay approximation, not an observed value.
    temperatureC: Math.round(equilibrium + (gas ? 0 : kind === 'volcanic' ? 110 : 25)),
    gravityG: Number((gas ? 1.8 + rng() * 1.5 : 0.35 + radiusKm / 14_000 + rng() * 0.25).toFixed(2)),
    atmosphere, seed: hashSeed(seed, systemId, index), landable: !gas,
  };
}

export const HOME_SYSTEM: StarSystem = {
  id: 'helios', name: 'هليوس', xLy: 0, zLy: 0, class: 'G',
  luminositySolar: 1.25, massSolar: 1.04, temperatureK: 5840, phenomenon: 'asteroids',
  planets: [
    { id: 'auro-7', name: 'أورو-7', kind: 'desert', radiusKm: 6180, orbitAU: 1.24, temperatureC: 18, gravityG: 0.84, atmosphere: 'غلاف رقيق — يلزم الأكسجين', seed: hashSeed(GALAXY_SEED, 'auro-7'), landable: true },
    { id: 'talya-2', name: 'تاليا-2', kind: 'temperate', radiusKm: 7050, orbitAU: 1.54, temperatureC: 12, gravityG: 0.97, atmosphere: 'غلاف جوي قابل للتنفس', seed: hashSeed(GALAXY_SEED, 'talya-2'), landable: true },
    { id: 'neris-4', name: 'نيريس-4', kind: 'ice', radiusKm: 5120, orbitAU: 3.16, temperatureC: -64, gravityG: 0.68, atmosphere: 'غلاف رقيق — يلزم الأكسجين', seed: hashSeed(GALAXY_SEED, 'neris-4'), landable: true },
    { id: 'zeph-5', name: 'زيف-5', kind: 'gas', radiusKm: 58_400, orbitAU: 5.21, temperatureC: -118, gravityG: 2.3, atmosphere: 'غلاف كثيف بلا سطح صلب', seed: hashSeed(GALAXY_SEED, 'zeph-5'), landable: false },
  ],
};

/** Generate a 64 ly neighbourhood tile on demand; no full galaxy is held in memory. */
export function generateSector(seed: number, sectorX: number, sectorZ: number): StarSystem[] {
  if (!Number.isInteger(sectorX) || !Number.isInteger(sectorZ)) throw new Error('Sector coordinates must be integers');
  const rng = randomFrom(hashSeed(seed, sectorX, sectorZ));
  const result: StarSystem[] = [];
  if (sectorX === 0 && sectorZ === 0) result.push(HOME_SYSTEM);
  const count = 2 + Math.floor(rng() * 3);
  for (let slot = 0; slot < count; slot++) {
    const xLy = sectorX * SECTOR_SIZE_LY + (rng() - 0.5) * 60;
    const zLy = sectorZ * SECTOR_SIZE_LY + (rng() - 0.5) * 60;
    // Home is ~26,000 ly from the galactic centre, within a 50,000 ly disc.
    if (Math.hypot(HOME_OFFSET_LY + xLy, zLy) > GALAXY_RADIUS_LY) continue;
    const id = `s${sectorX}_${sectorZ}_${slot}`;
    const classification = starClass(rng());
    const [lowMass, highMass] = starMass[classification];
    const massSolar = Number((lowMass + rng() * (highMass - lowMass)).toFixed(2));
    const luminositySolar = Number(Math.pow(massSolar, massSolar < 0.43 ? 2.3 : 3.5).toFixed(3));
    const [lowTemp, highTemp] = starTemperature[classification];
    const planets: Planet[] = [];
    let lastOrbit = 0.12 + rng() * 0.3;
    const planetCount = 2 + Math.floor(rng() * 5);
    for (let index = 0; index < planetCount; index++) {
      const planet = makePlanet(seed, index, lastOrbit, luminositySolar, rng, id);
      planets.push(planet);
      lastOrbit = planet.orbitAU;
    }
    result.push({
      id, name: `${syllables[hashSeed(seed, id) % syllables.length]} ${String(slot + 1).padStart(2, '0')}`,
      xLy: Number(xLy.toFixed(2)), zLy: Number(zLy.toFixed(2)), class: classification,
      luminositySolar, massSolar,
      temperatureK: Math.round(lowTemp + rng() * (highTemp - lowTemp)),
      phenomenon: phenomenonOrder[Math.floor(rng() * phenomenonOrder.length)], planets,
    });
  }
  return result;
}

/** Chart nine nearby sectors without storing a whole galaxy in memory. */
export function chartSystems(seed: number, centerX: number, centerZ: number): StarSystem[] {
  if (!Number.isInteger(centerX) || !Number.isInteger(centerZ)) throw new Error('Sector coordinates must be integers');
  const systems: StarSystem[] = [];
  for (let z = centerZ - 1; z <= centerZ + 1; z++) {
    for (let x = centerX - 1; x <= centerX + 1; x++) systems.push(...generateSector(seed, x, z));
  }
  const centreX = centerX * SECTOR_SIZE_LY, centreZ = centerZ * SECTOR_SIZE_LY;
  return systems.sort((a, b) => Math.hypot(a.xLy - centreX, a.zLy - centreZ) - Math.hypot(b.xLy - centreX, b.zLy - centreZ));
}

export function generateNeighborhood(seed = GALAXY_SEED): StarSystem[] {
  return chartSystems(seed, 0, 0);
}

/** Decode bounded sector coordinates from an ID; resolvePlanet checks that it exists. */
export function sectorForSystem(systemId: string): { x: number; z: number } | null {
  if (systemId === HOME_SYSTEM.id) return { x: 0, z: 0 };
  const match = /^s(-?\d{1,4})_(-?\d{1,4})_[0-3]$/.exec(systemId);
  if (!match) return null;
  const x = Number(match[1]), z = Number(match[2]);
  return Math.abs(x) <= 1200 && Math.abs(z) <= 800 ? { x, z } : null;
}

export function resolvePlanet(id: string, seed = GALAXY_SEED): { planet: Planet; system: StarSystem } | undefined {
  const home = HOME_SYSTEM.planets.find(planet => planet.id === id);
  if (home) return { planet: home, system: HOME_SYSTEM };
  const match = /^(s-?\d{1,4}_-?\d{1,4}_[0-3])-p[1-6]$/.exec(id);
  if (!match) return undefined;
  const sector = sectorForSystem(match[1]);
  if (!sector) return undefined;
  const system = generateSector(seed, sector.x, sector.z).find(item => item.id === match[1]);
  const planet = system?.planets.find(item => item.id === id);
  return system && planet ? { planet, system } : undefined;
}

/** Jump limits and fuel costs are gameplay rules; distances are in light-years. */
export function warpFuelCost(from: StarSystem, to: StarSystem): number | null {
  if (from.id === to.id) return 8;
  const distance = distanceLy(from, to);
  return distance <= WARP_RANGE_LY ? 15 + Math.ceil(distance / 6) : null;
}

export function findPlanet(systems: StarSystem[], id: string): { planet: Planet; system: StarSystem } | undefined {
  for (const system of systems) {
    const planet = system.planets.find(item => item.id === id);
    if (planet) return { planet, system };
  }
  return undefined;
}
