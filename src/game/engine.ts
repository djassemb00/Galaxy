import * as THREE from 'three';
import { AssetLibrary, type ModelId, type ModelInstance } from './assets';
import { BIOMES, CHUNK_SIZE, generateSettlement, heightAt, scatterChunk, type DecorationKind, type ResourceKind } from './procedural';
import { HOME_SYSTEM, PHENOMENA, WARP_RANGE_LY, hashSeed, randomFrom, resolvePlanet, warpFuelCost, type Planet } from './galaxy';
import { HOME_SHELTER_POSITION, ITEM_LABELS, RESOURCE_COLORS, RECIPES, SHELTER_RADIUS, advanceSurvival, craft, newGame, useItem, writeSave, type CrewId, type GameSave, type Recipe, type SuitColor, type SuitFinish } from './state';
import { createAnomaly, createLandingPad, createResourceMarker, createSky, createTerrain, surfaceHeight } from './scene';

export type TravelMode = 'foot' | 'ship' | 'rover';
type TargetKind = ResourceKind | 'ship' | 'rover' | 'anomaly' | 'habitat' | 'generator' | 'creature';

interface Target {
  id: string;
  kind: TargetKind;
  label: string;
  x: number;
  z: number;
  range: number;
  color: string;
  object?: THREE.Object3D;
}

interface Chunk {
  group: THREE.Group;
  terrain: THREE.Mesh;
  ids: string[];
  disposables: (THREE.BufferGeometry | THREE.Material)[];
}

interface Anchor { object: THREE.Object3D; x: number; z: number; elevation: number }
interface Wildlife { anchor: Anchor; mixer: THREE.AnimationMixer | null; centreX: number; centreZ: number; phase: number; flying: boolean; target: Target }

export interface Telemetry {
  mode: TravelMode;
  x: number;
  z: number;
  altitude: number;
  heading: number;
  speed: number;
  time: string;
  stats: GameSave['stats'];
  fuel: number;
  target: (Pick<Target, 'id' | 'kind' | 'label' | 'color'> & { distance: number; canInteract: boolean }) | null;
  radar: { id: string; x: number; z: number; color: string; kind: TargetKind }[];
  scanActive: boolean;
  planetName: string;
  sheltered: boolean;
}

export interface EngineCallbacks {
  onTelemetry: (telemetry: Telemetry) => void;
  onSave: (save: GameSave) => void;
  onToast: (text: string, tone?: 'normal' | 'warning' | 'success') => void;
  onSound: (kind: 'scan' | 'pickup' | 'craft' | 'warp' | 'ui' | 'error') => void;
  onProgress: (loaded: number, total: number) => void;
  onReady: () => void;
  onShortcut: (panel: 'map' | 'inventory' | 'crew' | 'help') => void;
}

const MODEL_FOR_DECORATION: Record<DecorationKind, ModelId> = {
  rock: 'rock', boulder: 'boulder', 'rock-spire': 'rock-spire',
  'flora-spike': 'flora-spike', 'flora-blob': 'flora-blob',
  'flora-lava': 'flora-lava', 'flora-swirl': 'flora-swirl', 'flora-float': 'flora-float',
  'flora-light': 'flora-light', 'flora-small': 'flora-small', bush: 'bush',
};
const HEIGHT_FOR_DECORATION: Record<DecorationKind, number> = {
  rock: 1.7, boulder: 4.3, 'rock-spire': 2.8, 'flora-spike': 3.6,
  'flora-blob': 5.5, 'flora-lava': 4.2, 'flora-swirl': 4.6,
  'flora-float': 4, 'flora-light': 3.4, 'flora-small': 1.6, bush: 1.7,
};
const RESOURCE_MODEL: Record<ResourceKind, ModelId> = { iron: 'rock-spire', crystal: 'crystal', ice: 'crystal', fiber: 'flora-small' };
const RESOURCE_HEIGHT: Record<ResourceKind, number> = { iron: 1.35, crystal: 1.25, ice: 1.25, fiber: 1.5 };

export class GameEngine {
  save: GameSave;
  planet: Planet;
  ready = false;

  private readonly canvas: HTMLCanvasElement;
  private readonly callbacks: EngineCallbacks;
  private readonly assets = new AssetLibrary();
  private readonly renderer: THREE.WebGLRenderer;
  private readonly scene = new THREE.Scene();
  private readonly camera = new THREE.PerspectiveCamera(67, 1, 0.1, 1800);
  private readonly world = new THREE.Group();
  private readonly sunLight = new THREE.DirectionalLight('#ffe2be', 2.65);
  private readonly fillLight = new THREE.HemisphereLight('#d7eef2', '#685247', 1.95);
  private sky: THREE.Group | null = null;
  private readonly chunks = new Map<string, Chunk>();
  private readonly targets = new Map<string, Target>();
  private readonly anchors: Anchor[] = [];
  private readonly wildlife: Wildlife[] = [];
  private readonly worldDisposables: (THREE.BufferGeometry | THREE.Material)[] = [];
  private readonly keys = new Set<string>();
  private avatar: THREE.Group | null = null;
  private avatarMixer: THREE.AnimationMixer | null = null;
  private avatarClips: THREE.AnimationClip[] = [];
  private currentAction: THREE.AnimationAction | null = null;
  private currentAnimation = '';
  private ship: THREE.Group | null = null;
  private rover: THREE.Group | null = null;
  private shipAltitude = 1.25;
  private originX = 0;
  private originZ = 0;
  private mode: TravelMode = 'foot';
  private yaw = 0.04;
  private pitch = 0.12;
  private jumpHeight = 0;
  private verticalVelocity = 0;
  private mobileX = 0;
  private mobileY = 0;
  private mobileVertical = 0;
  private pointer: { id: number; x: number; y: number } | null = null;
  private paused = false;
  private disposed = false;
  private frame = 0;
  private lastFrame = 0;
  private elapsed = 0;
  private lastTelemetry = 0;
  private lastPersist = 0;
  private scanUntil = 0;
  private pulse: THREE.Mesh | null = null;
  private pulseStart = 0;
  private currentChunk = '';
  private resizeObserver: ResizeObserver;

  constructor(canvas: HTMLCanvasElement, save: GameSave, callbacks: EngineCallbacks) {
    this.canvas = canvas;
    this.save = save;
    this.callbacks = callbacks;
    const savedPlanet = resolvePlanet(save.planetId, save.seed)?.planet;
    this.planet = savedPlanet?.landable ? savedPlanet : HOME_SYSTEM.planets[0];
    if (this.planet.id !== save.planetId) {
      this.save.planetId = this.planet.id;
      this.save.position = { x: 0, z: 18 };
    }
    const mobile = matchMedia('(pointer: coarse)').matches || window.innerWidth < 760;
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: !mobile, powerPreference: 'high-performance' });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, mobile ? 1.3 : 1.8));
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.27;
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.sunLight.position.set(-80, 140, -95);
    this.sunLight.castShadow = true;
    this.sunLight.shadow.mapSize.set(mobile ? 512 : 1024, mobile ? 512 : 1024);
    this.sunLight.shadow.camera.left = -75;
    this.sunLight.shadow.camera.right = 75;
    this.sunLight.shadow.camera.top = 75;
    this.sunLight.shadow.camera.bottom = -75;
    this.sunLight.shadow.camera.near = 0.5;
    this.sunLight.shadow.camera.far = 360;
    this.sunLight.shadow.bias = -0.00045;
    this.sunLight.target.position.set(0, 0, 0);
    this.scene.add(this.world, this.sunLight, this.sunLight.target, this.fillLight);
    this.resizeObserver = new ResizeObserver(this.resize);
    this.resizeObserver.observe(canvas);
    this.resize();
    canvas.addEventListener('pointerdown', this.onPointerDown);
    canvas.addEventListener('pointermove', this.onPointerMove);
    canvas.addEventListener('pointerup', this.onPointerUp);
    canvas.addEventListener('pointercancel', this.onPointerUp);
    window.addEventListener('keydown', this.onKeyDown);
    window.addEventListener('keyup', this.onKeyUp);
    window.addEventListener('pagehide', this.persist);
    document.addEventListener('visibilitychange', this.onVisibility);
    this.applyTheme();
    this.camera.position.set(0, 6, 28);
    this.camera.lookAt(0, 1, 0);
    this.frame = requestAnimationFrame(this.tick);
  }

  async initialize(): Promise<void> {
    await this.assets.load(this.callbacks.onProgress);
    if (this.disposed) return;
    this.ready = true;
    this.rebuildWorld();
    this.callbacks.onReady();
  }

  private resize = (): void => {
    const width = this.canvas.clientWidth || window.innerWidth;
    const height = this.canvas.clientHeight || window.innerHeight;
    this.camera.aspect = width / Math.max(height, 1);
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(width, height, false);
  };

  private onVisibility = (): void => {
    if (document.hidden) this.persist();
    this.lastFrame = performance.now();
  };

  private persist = (): void => { writeSave(this.save); };

  private onPointerDown = (event: PointerEvent): void => {
    if (this.paused || event.button !== 0) return;
    this.pointer = { id: event.pointerId, x: event.clientX, y: event.clientY };
    this.canvas.setPointerCapture(event.pointerId);
  };

  private onPointerMove = (event: PointerEvent): void => {
    if (!this.pointer || event.pointerId !== this.pointer.id || this.paused) return;
    this.yaw -= (event.clientX - this.pointer.x) * 0.004;
    this.pitch = THREE.MathUtils.clamp(this.pitch + (event.clientY - this.pointer.y) * 0.003, -0.3, 0.7);
    this.pointer.x = event.clientX;
    this.pointer.y = event.clientY;
  };

  private onPointerUp = (event: PointerEvent): void => {
    if (this.pointer?.id === event.pointerId) this.pointer = null;
  };

  private onKeyDown = (event: KeyboardEvent): void => {
    const target = event.target as HTMLElement | null;
    if (target?.closest('input, textarea, select, [contenteditable="true"]')) return;
    if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(event.code)) event.preventDefault();
    if (event.repeat) { this.keys.add(event.code); return; }
    if (!this.paused) {
      if (event.code === 'KeyE') this.interact();
      if (event.code === 'KeyQ') this.scan();
      if (event.code === 'KeyF') this.board();
      if (event.code === 'Digit1') this.use('oxygen');
      if (event.code === 'Digit2') this.use('battery');
      if (event.code === 'Digit3') this.use('medkit');
      if (event.code === 'Digit4') this.use('ration');
    }
    if (event.code === 'KeyM') this.callbacks.onShortcut('map');
    if (event.code === 'KeyI' || event.code === 'KeyC') this.callbacks.onShortcut('inventory');
    if (event.code === 'KeyP') this.callbacks.onShortcut('crew');
    if (event.code === 'KeyH') this.callbacks.onShortcut('help');
    this.keys.add(event.code);
  };

  private onKeyUp = (event: KeyboardEvent): void => { this.keys.delete(event.code); };

  private applyTheme(): void {
    if (this.sky) {
      this.scene.remove(this.sky);
      this.sky.traverse((object) => {
        if (!(object instanceof THREE.Mesh || object instanceof THREE.Points || object instanceof THREE.Sprite)) return;
        object.geometry?.dispose();
        const disposeMaterial = (item: THREE.Material) => {
          (item as THREE.Material & { map?: THREE.Texture | null }).map?.dispose();
          item.dispose();
        };
        const material = object.material;
        if (Array.isArray(material)) material.forEach(disposeMaterial);
        else disposeMaterial(material);
      });
    }
    const theme = BIOMES[this.planet.kind];
    this.scene.background = new THREE.Color(theme.skyTop);
    this.scene.fog = new THREE.FogExp2(theme.fog, this.planet.kind === 'ice' ? 0.006 : 0.0045);
    this.sunLight.color.set(theme.sun);
    this.fillLight.color.set(theme.skyHorizon);
    this.fillLight.groundColor.set(theme.ground[0]);
    this.sky = createSky(this.planet);
    this.scene.add(this.sky);
  }

  private clearWorld(): void {
    for (const chunk of this.chunks.values()) {
      chunk.terrain.geometry.dispose();
      chunk.disposables.forEach(resource => resource.dispose());
    }
    this.chunks.clear();
    this.worldDisposables.forEach(resource => resource.dispose());
    this.worldDisposables.length = 0;
    if (this.pulse) {
      this.pulse.geometry.dispose();
      (this.pulse.material as THREE.Material).dispose();
    }
    this.targets.clear();
    this.anchors.length = 0;
    for (const creature of this.wildlife) creature.mixer?.stopAllAction();
    this.wildlife.length = 0;
    this.removeAvatar();
    this.ship = null;
    this.rover = null;
    this.currentChunk = '';
    this.world.clear();
    this.pulse = null;
  }

  private rebuildWorld(): void {
    this.clearWorld();
    this.originX = Math.round(this.save.position.x / CHUNK_SIZE) * CHUNK_SIZE;
    this.originZ = Math.round(this.save.position.z / CHUNK_SIZE) * CHUNK_SIZE;
    this.shipAltitude = 1.25;
    this.jumpHeight = 0;
    this.verticalVelocity = 0;
    this.mode = 'foot';
    this.applyTheme();
    this.createHomeBase();
    this.createGroundDetails();
    this.createVehicles();
    this.createAvatar();
    this.createWildlife();
    for (const structure of this.save.structures.filter(item => item.planetId === this.planet.id)) {
      this.addBuilding(structure.kind, structure.x, structure.z, structure.rotation, structure.id);
    }
    this.updateChunks(true);
    this.emitTelemetry(true);
  }

  private anchor(object: THREE.Object3D, x: number, z: number, elevation = 0): Anchor {
    const record = { object, x, z, elevation };
    this.anchors.push(record);
    object.position.set(x - this.originX, surfaceHeight(x, z, this.planet) + elevation, z - this.originZ);
    this.world.add(object);
    return record;
  }

  private createHomeBase(): void {
    const home = [
      ['dome', HOME_SHELTER_POSITION.x, HOME_SHELTER_POSITION.z, 5.7, 0.3],
      ['habitat-long', -29, -51, 4.8, -0.55],
      ['platform', -17, -59, 4.9, -0.2],
      ['lab', -4, -45, 4.8, 0.5],
      ['solar', 4, -30, 1.9, -0.4],
      ['solar', 7, -32, 1.9, -0.4],
      ['antenna', -34, -36, 5.1, 0.2],
      ['generator', -7, -28, 1.5, 0.2],
    ] as const;
    for (const [id, x, z, size, rotation] of home) {
      const object = this.assets.create(id, size).object;
      object.rotation.y = rotation;
      this.anchor(object, x, z);
    }
    const generator = this.targets.get('base:generator');
    if (!generator) this.targets.set('base:generator', { id: 'base:generator', kind: 'generator', label: 'مولّد القاعدة', x: -7, z: -28, range: 5, color: '#84e3da' });
    const domeTarget: Target = { id: 'base:habitat', kind: 'habitat', label: 'محطة الأكسجين', ...HOME_SHELTER_POSITION, range: SHELTER_RADIUS, color: '#a4dccd' };
    this.targets.set(domeTarget.id, domeTarget);
    const glow = new THREE.PointLight('#81e7df', 20, 35, 2);
    this.anchor(glow, -7, -30, 3.5);

    const anomaly = createAnomaly();
    const anomalyResources = new Set<THREE.BufferGeometry | THREE.Material>();
    anomaly.traverse(object => {
      if (object instanceof THREE.Mesh) { anomalyResources.add(object.geometry); anomalyResources.add(object.material); }
    });
    this.worldDisposables.push(...anomalyResources);
    this.anchor(anomaly, 54, -76);
    this.targets.set('anomaly', { id: 'anomaly', kind: 'anomaly', label: 'إشارة غير معروفة', x: 54, z: -76, range: 7, color: '#93e8de', object: anomaly });
  }

  private createGroundDetails(): void {
    // Instancing gives the landing zone texture and scale without hundreds of draw calls.
    const rng = randomFrom(hashSeed(this.planet.seed, 'landing-pebbles'));
    const group = new THREE.Group();
    const stone = new THREE.InstancedMesh(
      new THREE.IcosahedronGeometry(1, 0),
      new THREE.MeshStandardMaterial({ color: '#90716a', roughness: 1, flatShading: true }),
      195,
    );
    const grass = new THREE.InstancedMesh(
      new THREE.ConeGeometry(0.09, 1, 3),
      new THREE.MeshStandardMaterial({ color: this.planet.kind === 'ice' ? '#a8bec3' : this.planet.kind === 'temperate' ? '#77967e' : '#a47e66', roughness: 1, side: THREE.DoubleSide }),
      130,
    );
    const dummy = new THREE.Object3D();
    for (const [mesh, count, vegetation] of [[stone, 195, false], [grass, 130, true]] as const) {
      for (let i = 0; i < count; i++) {
        const x = (rng() - 0.5) * 125;
        const z = (rng() - 0.5) * 125;
        const distanceToShip = Math.hypot(x - this.save.shipPosition.x, z - this.save.shipPosition.z);
        const size = vegetation ? 0.26 + rng() * 0.68 : 0.1 + Math.pow(rng(), 2) * 0.52;
        dummy.position.set(x, heightAt(x, z, this.planet) + (vegetation ? size * 0.5 : size * 0.2), z);
        if (distanceToShip < 7.5 || Math.hypot(x - HOME_SHELTER_POSITION.x, z - HOME_SHELTER_POSITION.z) < 5) dummy.position.y = -40;
        dummy.rotation.set(rng() * 0.18, rng() * Math.PI * 2, rng() * 0.15);
        dummy.scale.set(vegetation ? size : size * (0.9 + rng()), vegetation ? size : size * (0.22 + rng() * 0.4), vegetation ? size : size * (0.8 + rng()));
        dummy.updateMatrix();
        mesh.setMatrixAt(i, dummy.matrix);
        if (!vegetation) mesh.setColorAt(i, new THREE.Color().setHSL(0.055 + rng() * 0.04, 0.16, 0.39 + rng() * 0.25));
      }
      mesh.instanceMatrix.needsUpdate = true;
      mesh.receiveShadow = true;
      group.add(mesh);
    }
    this.worldDisposables.push(stone.geometry, stone.material, grass.geometry, grass.material);
    this.anchor(group, 0, 0, -heightAt(0, 0, this.planet));
    const foreground: [ModelId, number, number, number][] = [
      ['boulder', 38, 30, 3.8], ['rock', -34, 31, 2.4],
      ['rock-spire', 32, 18, 2.7], ['rock', 37, -38, 2.2],
    ];
    if (this.planet.kind === 'temperate' || this.planet.kind === 'ocean') {
      const tree = this.planet.kind === 'ocean' ? 'flora-swirl' : 'flora-blob';
      foreground.push(
        [tree, -38, 14, 7.3], [tree, 32, 32, 6.9], [tree, -40, -30, 6.2],
        ['flora-float', 37, -21, 5.8], ['flora-light', -31, -9, 3.4],
        ['bush', 22, 27, 2.2], ['bush', -28, 37, 2.1],
      );
    } else if (this.planet.kind === 'volcanic') {
      foreground.push(['flora-lava', -39, 14, 5.5], ['flora-lava', 34, -20, 5], ['rock-spire', -32, -10, 4.1]);
    } else if (this.planet.kind === 'ice') {
      foreground.push(['flora-light', -37, 13, 5.5], ['flora-spike', 33, -25, 5.2], ['crystal', -29, -9, 3.3]);
    } else {
      foreground.push(['flora-spike', -36, 12, 3.7], ['flora-light', -28, -7, 3.2]);
    }
    for (const [id, x, z, height] of foreground) this.anchor(this.assets.create(id, height).object, x, z);
  }

  private createVehicles(): void {
    const pad = createLandingPad();
    pad.traverse(object => {
      if (object instanceof THREE.Mesh) {
        this.worldDisposables.push(object.material);
        if (object.geometry.type === 'BoxGeometry') this.worldDisposables.push(object.geometry);
      }
    });
    this.anchor(pad, this.save.shipPosition.x, this.save.shipPosition.z, 0.09);
    this.ship = this.assets.create('ship', 3.9).object;
    this.ship.rotation.y = -0.25;
    this.anchor(this.ship, this.save.shipPosition.x, this.save.shipPosition.z, this.shipAltitude);
    this.targets.set('ship', { id: 'ship', kind: 'ship', label: 'مركبة سترايكر', x: this.save.shipPosition.x, z: this.save.shipPosition.z, range: 9, color: '#f4bc89' });
    // A small emissive thruster makes the ship readable in dusk lighting.
    const thruster = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.33, 0.4, 12), new THREE.MeshBasicMaterial({ color: '#76e3e6' }));
    thruster.rotation.x = Math.PI / 2;
    thruster.position.set(0, 1.07, -3.9);
    this.worldDisposables.push(thruster.geometry, thruster.material);
    this.ship.add(thruster);
    this.rover = this.assets.create('rover', 2.1).object;
    this.rover.rotation.y = 0.48;
    this.anchor(this.rover, this.save.roverPosition.x, this.save.roverPosition.z, 0.25);
    this.targets.set('rover', { id: 'rover', kind: 'rover', label: 'عربة الاستكشاف', x: this.save.roverPosition.x, z: this.save.roverPosition.z, range: 6, color: '#cfdbad' });
  }

  private removeAvatar(): void {
    this.avatarMixer?.stopAllAction();
    if (this.avatar) {
      const materials = new Set<THREE.Material>();
      this.avatar.traverse(object => {
        if (object instanceof THREE.Mesh) {
          const list = Array.isArray(object.material) ? object.material : [object.material];
          list.forEach(material => materials.add(material));
        }
      });
      materials.forEach(material => material.dispose());
      this.world.remove(this.avatar);
    }
    this.avatar = null;
    this.avatarMixer = null;
  }

  private createAvatar(): void {
    this.removeAvatar();
    const model = this.assets.create(this.save.crew, 2.25, { color: this.save.suitColor, finish: this.save.suitFinish });
    this.avatar = model.object;
    this.avatar.rotation.y = Math.PI;
    this.avatarClips = model.clips;
    this.avatarMixer = model.clips.length ? new THREE.AnimationMixer(model.animationRoot) : null;
    this.currentAction = null;
    this.currentAnimation = '';
    this.setAvatarAnimation('Idle');
    this.world.add(this.avatar);
    this.updateAvatarPosition();
  }

  private setAvatarAnimation(name: string): void {
    if (!this.avatarMixer || name === this.currentAnimation) return;
    const clip = this.avatarClips.find(item => item.name.toLowerCase() === name.toLowerCase()) || this.avatarClips.find(item => item.name === 'Idle');
    if (!clip) return;
    const next = this.avatarMixer.clipAction(clip);
    if (this.currentAction && this.currentAction !== next) this.currentAction.fadeOut(0.18);
    if (this.currentAction !== next) next.reset().fadeIn(0.18).play();
    this.currentAction = next;
    this.currentAnimation = name;
  }

  private createWildlife(): void {
    const specs: [ModelId, number, number, number, boolean, string][] = [
      ['creature-alien', -38, -8, 2.6, false, 'كائن بري محلي'],
      ['creature-small', 31, -51, 1.9, true, 'طائر السهول'],
      ['creature-flying', -52, -67, 2.1, true, 'كائن عائم'],
      ['creature-dino', 49, -45, 2.5, false, 'زاحف بري'],
    ];
    specs.forEach(([id, x, z, height, flying, label], index) => {
      const instance = this.assets.create(id, height);
      const anchor = this.anchor(instance.object, x, z, flying ? 3.3 : 0);
      const mixer = instance.clips.length ? new THREE.AnimationMixer(instance.animationRoot) : null;
      const animation = instance.clips.find(clip => clip.name === (flying ? 'Flying_Idle' : 'Walk')) || instance.clips[0];
      if (animation && mixer) mixer.clipAction(animation).play();
      const target: Target = { id: `creature:${index}`, kind: 'creature', label, x, z, range: 5.5, color: '#a8d8ad', object: instance.object };
      this.targets.set(target.id, target);
      this.wildlife.push({ anchor, mixer, centreX: x, centreZ: z, phase: index * 2.2, flying, target });
    });
  }

  private addBuilding(kind: 'habitat' | 'generator', x: number, z: number, rotation: number, id: string): void {
    const model = this.assets.create(kind, kind === 'habitat' ? 4.2 : 2.2).object;
    model.rotation.y = rotation;
    this.anchor(model, x, z);
    this.targets.set(id, { id, kind, label: kind === 'habitat' ? 'مأوى ميداني' : 'مولّد ميداني', x, z, range: kind === 'habitat' ? SHELTER_RADIUS : 6, color: '#97e3d7', object: model });
  }

  private updateChunks(force = false): void {
    const cx = Math.floor(this.save.position.x / CHUNK_SIZE);
    const cz = Math.floor(this.save.position.z / CHUNK_SIZE);
    const current = `${cx},${cz}`;
    if (!force && current === this.currentChunk) return;
    this.currentChunk = current;
    const needed = new Set<string>();
    for (let dz = -2; dz <= 2; dz++) {
      for (let dx = -2; dx <= 2; dx++) {
        const x = cx + dx, z = cz + dz;
        const key = `${x},${z}`;
        needed.add(key);
        if (!this.chunks.has(key)) this.buildChunk(x, z, key);
      }
    }
    for (const [key, chunk] of this.chunks) {
      if (needed.has(key)) continue;
      for (const id of chunk.ids) this.targets.delete(id);
      chunk.terrain.geometry.dispose();
      chunk.disposables.forEach(resource => resource.dispose());
      this.world.remove(chunk.group);
      this.chunks.delete(key);
    }
  }

  private buildChunk(cx: number, cz: number, key: string): void {
    const group = new THREE.Group();
    const disposables: (THREE.BufferGeometry | THREE.Material)[] = [];
    group.position.set(cx * CHUNK_SIZE - this.originX, 0, cz * CHUNK_SIZE - this.originZ);
    const terrain = createTerrain(this.planet, cx, cz);
    group.add(terrain);
    if (this.planet.kind === 'ocean') {
      const water = new THREE.Mesh(
        new THREE.PlaneGeometry(CHUNK_SIZE, CHUNK_SIZE),
        new THREE.MeshStandardMaterial({ color: BIOMES.ocean.water, transparent: true, opacity: 0.76, roughness: 0.24, metalness: 0.2, depthWrite: false, side: THREE.DoubleSide }),
      );
      water.rotation.x = -Math.PI / 2;
      water.position.set(CHUNK_SIZE / 2, -2, CHUNK_SIZE / 2);
      disposables.push(water.geometry, water.material);
      group.add(water);
    }
    const ids: string[] = [];
    for (const placement of scatterChunk(this.planet, cx, cz)) {
      if (placement.resource && this.save.harvested.includes(placement.id)) continue;
      const x = placement.x - cx * CHUNK_SIZE;
      const z = placement.z - cz * CHUNK_SIZE;
      if (placement.resource) {
        const kind = placement.kind as ResourceKind;
        const model = this.assets.create(RESOURCE_MODEL[kind], RESOURCE_HEIGHT[kind] * placement.scale).object;
        model.rotation.y = placement.rotation;
        model.add(createResourceMarker(kind));
        model.position.set(x, surfaceHeight(placement.x, placement.z, this.planet), z);
        group.add(model);
        const target: Target = { id: placement.id, kind, label: ITEM_LABELS[kind], x: placement.x, z: placement.z, range: 4.7, color: RESOURCE_COLORS[kind], object: model };
        this.targets.set(target.id, target);
        ids.push(target.id);
      } else {
        const kind = placement.kind as DecorationKind;
        const object = this.assets.create(MODEL_FOR_DECORATION[kind], HEIGHT_FOR_DECORATION[kind] * placement.scale).object;
        object.rotation.y = placement.rotation;
        object.position.set(x, surfaceHeight(placement.x, placement.z, this.planet) - 0.08, z);
        group.add(object);
      }
    }
    const settlement = generateSettlement(this.planet, cx, cz);
    if (settlement) {
      const roadMaterial = new THREE.MeshStandardMaterial({ color: '#536165', roughness: 0.89, metalness: 0.17 });
      disposables.push(roadMaterial);
      for (const path of settlement.paths) {
        const length = Math.hypot(path.toX - path.fromX, path.toZ - path.fromZ);
        const road = new THREE.Mesh(new THREE.BoxGeometry(1.65, 0.08, length), roadMaterial);
        const midX = (path.fromX + path.toX) / 2;
        const midZ = (path.fromZ + path.toZ) / 2;
        road.position.set(midX - cx * CHUNK_SIZE, surfaceHeight(midX, midZ, this.planet) + 0.06, midZ - cz * CHUNK_SIZE);
        road.rotation.y = Math.atan2(path.toX - path.fromX, path.toZ - path.fromZ);
        disposables.push(road.geometry);
        group.add(road);
      }
      settlement.buildings.forEach((building, index) => {
        const object = this.assets.create(building.kind, building.height).object;
        object.position.set(building.x - cx * CHUNK_SIZE, surfaceHeight(building.x, building.z, this.planet), building.z - cz * CHUNK_SIZE);
        object.rotation.y = building.rotation;
        group.add(object);
        // Settlements are useful waypoints, not just scenery. Chunk targets unload with their buildings.
        const kind = building.kind === 'dome' || building.kind === 'habitat' || building.kind === 'habitat-long' ? 'habitat'
          : building.kind === 'generator' ? 'generator' : null;
        if (kind) {
          const id = `${this.planet.id}:settlement:${cx}:${cz}:${index}`;
          this.targets.set(id, { id, kind, label: kind === 'habitat' ? 'مأوى المستوطنة' : 'مولّد المستوطنة',
            x: building.x, z: building.z, range: kind === 'habitat' ? SHELTER_RADIUS : 6, color: '#97e3d7', object });
          ids.push(id);
        }
      });
    }
    this.world.add(group);
    this.chunks.set(key, { group, terrain, ids, disposables });
  }

  private rebaseIfNeeded(): void {
    if (Math.hypot(this.save.position.x - this.originX, this.save.position.z - this.originZ) < 105) return;
    this.originX = Math.round(this.save.position.x / CHUNK_SIZE) * CHUNK_SIZE;
    this.originZ = Math.round(this.save.position.z / CHUNK_SIZE) * CHUNK_SIZE;
    for (const [key, chunk] of this.chunks) {
      const [cx, cz] = key.split(',').map(Number);
      chunk.group.position.set(cx * CHUNK_SIZE - this.originX, 0, cz * CHUNK_SIZE - this.originZ);
    }
    this.updateAnchors();
  }

  private updateAnchors(): void {
    for (const anchor of this.anchors) {
      anchor.object.position.set(anchor.x - this.originX, surfaceHeight(anchor.x, anchor.z, this.planet) + anchor.elevation, anchor.z - this.originZ);
    }
  }

  private updateAvatarPosition(): void {
    if (!this.avatar) return;
    this.avatar.position.set(
      this.save.position.x - this.originX,
      surfaceHeight(this.save.position.x, this.save.position.z, this.planet) + this.jumpHeight,
      this.save.position.z - this.originZ,
    );
    this.avatar.visible = this.mode === 'foot';
  }

  private updateCamera(dt: number): void {
    const x = this.save.position.x - this.originX;
    const z = this.save.position.z - this.originZ;
    const ground = surfaceHeight(this.save.position.x, this.save.position.z, this.planet);
    const base = this.mode === 'ship' ? ground + this.shipAltitude + 1.8 : ground + (this.mode === 'rover' ? 1.75 : 1.65) + this.jumpHeight;
    const distance = this.mode === 'ship' ? 13 : this.mode === 'rover' ? 9 : 7.8;
    const offset = new THREE.Vector3(Math.sin(this.yaw) * distance, 2.1 + Math.sin(this.pitch) * distance, Math.cos(this.yaw) * distance);
    const destination = new THREE.Vector3(x + offset.x, base + offset.y, z + offset.z);
    const cameraGround = surfaceHeight(destination.x + this.originX, destination.z + this.originZ, this.planet) + 1.1;
    destination.y = Math.max(destination.y, cameraGround);
    this.camera.position.lerp(destination, 1 - Math.exp(-dt * 7.5));
    this.camera.lookAt(x, base + 1.3, z);
    if (this.sky) this.sky.position.copy(this.camera.position);
    this.sunLight.position.set(x - 80, 140, z - 95);
    this.sunLight.target.position.set(x, 0, z);
  }

  private tick = (now: number): void => {
    if (this.disposed) return;
    this.frame = requestAnimationFrame(this.tick);
    const dt = Math.min((now - (this.lastFrame || now)) / 1000, 0.05);
    this.lastFrame = now;
    // Freeze the world while a panel is open; the live character preview has its own small renderer.
    if (this.paused) return;
    if (this.ready) this.update(dt);
    this.renderer.render(this.scene, this.camera);
  };

  private inShelter(): boolean {
    const { x, z } = this.save.position;
    for (const target of this.targets.values()) {
      if (target.kind === 'habitat' && Math.hypot(x - target.x, z - target.z) <= SHELTER_RADIUS) return true;
    }
    return false;
  }

  private update(dt: number): void {
    this.elapsed += dt;
    const forward = Number(this.keys.has('KeyW') || this.keys.has('ArrowUp')) - Number(this.keys.has('KeyS') || this.keys.has('ArrowDown')) - this.mobileY;
    const strafe = Number(this.keys.has('KeyD') || this.keys.has('ArrowRight')) - Number(this.keys.has('KeyA') || this.keys.has('ArrowLeft')) + this.mobileX;
    const length = Math.hypot(forward, strafe);
    const moving = length > 0.08 && (this.mode !== 'ship' || this.save.shipFuel > 0);
    const sprint = this.keys.has('ShiftLeft') || this.keys.has('ShiftRight');
    const velocity = this.mode === 'ship' ? (sprint ? 39 : 25) : this.mode === 'rover' ? (sprint ? 21 : 13) : sprint && this.save.stats.energy > 5 ? 8.5 : 4.8;
    let speed = 0;
    if (moving) {
      const f = forward / Math.max(1, length);
      const s = strafe / Math.max(1, length);
      const dx = -Math.sin(this.yaw) * f + Math.cos(this.yaw) * s;
      const dz = -Math.cos(this.yaw) * f - Math.sin(this.yaw) * s;
      this.save.position.x += dx * velocity * dt;
      this.save.position.z += dz * velocity * dt;
      speed = velocity * Math.min(1, length);
      if (this.mode === 'foot') {
        const heading = Math.atan2(dx, dz);
        if (this.avatar) {
          let difference = heading - this.avatar.rotation.y;
          difference = Math.atan2(Math.sin(difference), Math.cos(difference));
          this.avatar.rotation.y += difference * Math.min(1, dt * 12);
        }
      } else if (this.mode === 'ship') {
        if (this.ship) this.ship.rotation.y = Math.atan2(dx, dz);
        this.save.shipPosition = { ...this.save.position };
        this.save.shipFuel = Math.max(0, this.save.shipFuel - dt * (sprint ? 0.48 : 0.27));
      } else {
        if (this.rover) this.rover.rotation.y = Math.atan2(dx, dz);
        this.save.roverPosition = { ...this.save.position };
      }
    }
    if (this.mode === 'ship') {
      const verticalInput = this.mobileVertical + Number(this.keys.has('Space') || this.keys.has('KeyR')) - Number(this.keys.has('ControlLeft') || this.keys.has('KeyV'));
      const vertical = this.save.shipFuel > 0 ? verticalInput : Math.min(0, verticalInput);
      this.shipAltitude = THREE.MathUtils.clamp(this.shipAltitude + vertical * 11 * dt, 1.25, 100);
      if (Math.abs(vertical) > 0.05) this.save.shipFuel = Math.max(0, this.save.shipFuel - dt * 0.22);
    } else if (this.mode === 'foot') {
      if ((this.keys.has('Space')) && this.jumpHeight <= 0.01 && this.verticalVelocity <= 0) this.verticalVelocity = 7.2;
      if (this.jumpHeight > 0 || this.verticalVelocity > 0) {
        this.verticalVelocity -= 18 * dt;
        this.jumpHeight = Math.max(0, this.jumpHeight + this.verticalVelocity * dt);
        if (this.jumpHeight === 0) this.verticalVelocity = 0;
      }
      const sprinting = sprint && moving && this.save.stats.energy > 5;
      this.setAvatarAnimation(this.jumpHeight > 0.08 ? 'Jump' : moving ? sprinting ? 'Run' : 'Walk' : 'Idle');
      this.save.stats = advanceSurvival(this.save.stats, this.planet, dt, sprinting, this.inShelter());
      if (this.save.stats.health === 0) this.respawn();
    }
    if (this.ship) {
      const shipTarget = this.targets.get('ship');
      if (shipTarget) { shipTarget.x = this.save.shipPosition.x; shipTarget.z = this.save.shipPosition.z; }
      const shipAnchor = this.anchors.find(anchor => anchor.object === this.ship);
      if (shipAnchor) {
        shipAnchor.x = this.save.shipPosition.x;
        shipAnchor.z = this.save.shipPosition.z;
        shipAnchor.elevation = this.shipAltitude + Math.sin(this.elapsed * 1.7) * 0.08;
      }
    }
    if (this.rover) {
      const roverTarget = this.targets.get('rover');
      if (roverTarget) { roverTarget.x = this.save.roverPosition.x; roverTarget.z = this.save.roverPosition.z; }
      const roverAnchor = this.anchors.find(anchor => anchor.object === this.rover);
      if (roverAnchor) { roverAnchor.x = this.save.roverPosition.x; roverAnchor.z = this.save.roverPosition.z; }
    }
    for (const creature of this.wildlife) {
      const a = this.elapsed * (creature.flying ? 0.27 : 0.14) + creature.phase;
      creature.anchor.x = creature.centreX + Math.cos(a) * (creature.flying ? 5 : 2.4);
      creature.anchor.z = creature.centreZ + Math.sin(a) * (creature.flying ? 5 : 2.4);
      creature.anchor.elevation = creature.flying ? 3.5 + Math.sin(a * 3) * 0.35 : 0;
      creature.anchor.object.rotation.y = -a;
      creature.target.x = creature.anchor.x;
      creature.target.z = creature.anchor.z;
      creature.mixer?.update(dt);
    }
    this.avatarMixer?.update(dt);
    this.rebaseIfNeeded();
    this.updateAnchors();
    this.updateAvatarPosition();
    this.updateChunks();
    this.updateCamera(dt);
    this.animatePulse(nowSeconds());
    if (this.elapsed - this.lastTelemetry > 0.18) {
      this.lastTelemetry = this.elapsed;
      this.emitTelemetry(speed);
    }
    if (this.elapsed - this.lastPersist > 8) {
      this.lastPersist = this.elapsed;
      this.persist();
    }
  }

  private animatePulse(now: number): void {
    if (!this.pulse) return;
    const progress = (now - this.pulseStart) / 1.6;
    if (progress > 1) {
      this.world.remove(this.pulse);
      this.pulse.geometry.dispose();
      (this.pulse.material as THREE.Material).dispose();
      this.pulse = null;
      return;
    }
    this.pulse.scale.setScalar(1 + progress * 38);
    const material = this.pulse.material as THREE.MeshBasicMaterial;
    material.opacity = (1 - progress) * 0.85;
    this.pulse.position.set(this.save.position.x - this.originX, surfaceHeight(this.save.position.x, this.save.position.z, this.planet) + 0.15, this.save.position.z - this.originZ);
  }

  private respawn(): void {
    this.save.position = { x: 0, z: 18 };
    this.save.stats = { health: 80, oxygen: 75, food: 70, energy: 100 };
    this.mode = 'foot';
    this.callbacks.onToast('أعادتك محطة الإنقاذ إلى نقطة الهبوط.', 'warning');
    this.changed();
  }

  private nearestTarget(): { target: Target; distance: number } | null {
    if (this.mode !== 'foot') return null;
    let best: { target: Target; distance: number } | null = null;
    for (const target of this.targets.values()) {
      const distance = Math.hypot(target.x - this.save.position.x, target.z - this.save.position.z);
      if (distance < 19 && (!best || distance < best.distance)) best = { target, distance };
    }
    return best;
  }

  private emitTelemetry(speedOrForce: number | boolean = 0): void {
    if (this.disposed) return;
    const nearest = this.nearestTarget();
    const x = this.save.position.x, z = this.save.position.z;
    const radar = [...this.targets.values()].filter(target => Math.hypot(target.x - x, target.z - z) < 72).slice(0, 45).map(target => ({
      id: target.id, x: target.x - x, z: target.z - z, color: target.color, kind: target.kind,
    }));
    const minutes = 38 + Math.floor(this.elapsed * 0.6);
    this.callbacks.onTelemetry({
      mode: this.mode, x, z, altitude: this.mode === 'ship' ? this.shipAltitude : surfaceHeight(x, z, this.planet),
      heading: ((Math.round(this.yaw * 180 / Math.PI) % 360) + 360) % 360,
      speed: typeof speedOrForce === 'number' ? speedOrForce : 0,
      time: `${String(18 + Math.floor(minutes / 60)).padStart(2, '0')}:${String(minutes % 60).padStart(2, '0')}`,
      stats: { ...this.save.stats }, fuel: this.save.shipFuel,
      target: nearest ? { id: nearest.target.id, kind: nearest.target.kind, label: nearest.target.label,
        color: nearest.target.color, distance: nearest.distance, canInteract: nearest.distance <= nearest.target.range } : null,
      radar, scanActive: nowSeconds() < this.scanUntil, planetName: this.planet.name,
      sheltered: this.inShelter(),
    });
  }

  getSnapshot(): GameSave {
    return { ...this.save, position: { ...this.save.position }, shipPosition: { ...this.save.shipPosition },
      roverPosition: { ...this.save.roverPosition }, inventory: { ...this.save.inventory },
      stats: { ...this.save.stats }, progress: { ...this.save.progress } };
  }

  private changed(): void {
    this.callbacks.onSave(this.getSnapshot());
    this.persist();
    this.emitTelemetry(true);
  }

  setPaused(value: boolean): void {
    this.paused = value;
    if (value) { this.keys.clear(); this.mobileX = 0; this.mobileY = 0; this.mobileVertical = 0; }
  }

  setMobileInput(x: number, y: number): void { this.mobileX = THREE.MathUtils.clamp(x, -1, 1); this.mobileY = THREE.MathUtils.clamp(y, -1, 1); }
  setVerticalInput(value: number): void { this.mobileVertical = THREE.MathUtils.clamp(value, -1, 1); }
  jump(): void { if (this.mode === 'foot' && this.jumpHeight < 0.01) this.verticalVelocity = 7.2; }

  interact(): void {
    if (!this.ready || this.paused) return;
    if (this.mode !== 'foot') { this.board(); return; }
    const near = this.nearestTarget();
    if (!near) { this.callbacks.onToast('لا يوجد شيء قريب للتفاعل معه.'); return; }
    const { target, distance } = near;
    if (distance > target.range) { this.callbacks.onToast(`اقترب من ${target.label} (${Math.ceil(distance)} م).`); return; }
    if (target.kind === 'ship' || target.kind === 'rover') { this.board(target.kind); return; }
    if (target.kind === 'habitat') {
      this.save.stats.oxygen = Math.min(100, this.save.stats.oxygen + 30);
      this.save.stats.food = Math.min(100, this.save.stats.food + 10);
      this.callbacks.onToast('أُعيد تعبئة الأكسجين في المأوى.', 'success');
    } else if (target.kind === 'generator') {
      this.save.stats.energy = Math.min(100, this.save.stats.energy + 50);
      this.callbacks.onToast('تم شحن طاقة البدلة.', 'success');
    } else if (target.kind === 'anomaly' || target.kind === 'creature') {
      const label = target.kind === 'anomaly' ? PHENOMENA[resolvePlanet(this.planet.id, this.save.seed)?.system.phenomenon || 'asteroids'].label : target.label;
      if (!this.save.discoveries.includes(target.id + this.planet.id)) {
        this.save.discoveries.push(target.id + this.planet.id);
        this.save.progress.scans++;
      }
      this.callbacks.onToast(`اكتشاف جديد: ${label}`, 'success');
    } else {
      const kind = target.kind as ResourceKind;
      const quantity = kind === 'iron' ? 2 : 1;
      this.save.inventory[kind] += quantity;
      this.save.harvested.push(target.id);
      this.save.progress.gathered += quantity;
      target.object?.parent?.remove(target.object);
      this.targets.delete(target.id);
      this.callbacks.onToast(`+${quantity} ${ITEM_LABELS[kind]}`, 'success');
    }
    this.callbacks.onSound(target.kind === 'anomaly' || target.kind === 'creature' ? 'scan' : 'pickup');
    this.changed();
  }

  scan(): void {
    if (!this.ready || this.paused) return;
    if (this.save.stats.energy < 14) { this.callbacks.onToast('طاقة الماسح منخفضة. استعمل بطارية.', 'warning'); return; }
    this.save.stats.energy -= 14;
    this.callbacks.onSound('scan');
    this.scanUntil = nowSeconds() + 5;
    if (this.pulse) {
      this.pulse.parent?.remove(this.pulse);
      this.pulse.geometry.dispose();
      (this.pulse.material as THREE.Material).dispose();
    }
    const ring = new THREE.Mesh(new THREE.RingGeometry(0.9, 1.05, 64), new THREE.MeshBasicMaterial({ color: '#92e8df', transparent: true, opacity: 0.85, side: THREE.DoubleSide, depthWrite: false }));
    ring.rotation.x = -Math.PI / 2;
    this.world.add(ring);
    this.pulse = ring;
    this.pulseStart = nowSeconds();
    const discoveryId = `${this.planet.id}:scan`;
    if (!this.save.discoveries.includes(discoveryId)) {
      this.save.discoveries.push(discoveryId);
      this.save.progress.scans++;
      const system = resolvePlanet(this.planet.id, this.save.seed)?.system;
      this.callbacks.onToast(`تم رصد ${system ? PHENOMENA[system.phenomenon].label : 'ظاهرة جديدة'} بالقرب منك.`, 'success');
    } else this.callbacks.onToast('اكتمل المسح. تم تحديد الموارد المحيطة.', 'success');
    this.changed();
  }

  board(preferred: 'ship' | 'rover' | null = null): void {
    if (!this.ready || this.paused) return;
    if (this.mode === 'ship') {
      if (this.shipAltitude > 3.5) { this.callbacks.onToast('اخفض المركبة قبل المغادرة.', 'warning'); return; }
      this.mode = 'foot';
      this.save.position = { x: this.save.shipPosition.x + 4, z: this.save.shipPosition.z + 2 };
      this.callbacks.onToast('غادرت المركبة.');
    } else if (this.mode === 'rover') {
      this.mode = 'foot';
      this.save.position = { x: this.save.roverPosition.x + 2, z: this.save.roverPosition.z + 2 };
      this.callbacks.onToast('غادرت العربة.');
    } else {
      const shipDistance = Math.hypot(this.save.shipPosition.x - this.save.position.x, this.save.shipPosition.z - this.save.position.z);
      const roverDistance = Math.hypot(this.save.roverPosition.x - this.save.position.x, this.save.roverPosition.z - this.save.position.z);
      if (shipDistance <= 9 && preferred !== 'rover') {
        this.mode = 'ship';
        this.save.position = { ...this.save.shipPosition };
        this.callbacks.onToast('المركبة جاهزة. تحرك وارفعها بزر المسافة.', 'success');
      } else if (roverDistance <= 6 && preferred !== 'ship') {
        this.mode = 'rover';
        this.save.position = { ...this.save.roverPosition };
        this.callbacks.onToast('أصبحت تقود عربة الاستكشاف.', 'success');
      } else { this.callbacks.onToast('اقترب من المركبة أو العربة أولًا.'); return; }
    }
    this.updateAvatarPosition();
    this.callbacks.onSound('ui');
    this.changed();
  }

  use(item: 'oxygen' | 'battery' | 'medkit' | 'fuel' | 'ration'): void {
    if (!this.ready) return;
    const updated = useItem(this.save, item);
    if (!updated) { this.callbacks.onToast(`لا تملك ${ITEM_LABELS[item]}.`, 'warning'); return; }
    this.save = updated;
    this.callbacks.onSound('ui');
    this.callbacks.onToast(`استعملت ${ITEM_LABELS[item]}.`, 'success');
    this.changed();
  }

  make(recipe: Recipe): boolean {
    if (!this.ready) return false;
    const x = this.save.position.x - Math.sin(this.yaw) * 9;
    const z = this.save.position.z - Math.cos(this.yaw) * 9;
    const updated = craft(this.save, recipe, { x, z }, -this.yaw);
    if (!updated) { this.callbacks.onToast('الموارد غير كافية لصناعة هذا العنصر.', 'warning'); return false; }
    this.save = updated;
    if (recipe.structure) this.addBuilding(recipe.structure, x, z, -this.yaw, updated.structures.at(-1)!.id);
    this.callbacks.onSound('craft');
    this.callbacks.onToast(`اكتملت صناعة ${recipe.label}.`, 'success');
    this.changed();
    return true;
  }

  makeById(id: string): boolean {
    const recipe = RECIPES.find(item => item.id === id);
    return recipe ? this.make(recipe) : false;
  }

  setCrew(crew: CrewId): void {
    if (this.save.crew === crew) return;
    this.save.crew = crew;
    this.createAvatar();
    this.changed();
  }

  setSuitColor(color: SuitColor): void {
    if (this.save.suitColor === color) return;
    this.save.suitColor = color;
    this.createAvatar();
    this.changed();
  }

  setSuitFinish(finish: SuitFinish): void {
    if (this.save.suitFinish === finish) return;
    this.save.suitFinish = finish;
    this.createAvatar();
    this.changed();
  }

  /** Clone the same rig and paint used in the world; the caller owns its cloned materials. */
  createCharacterPreview(crew: CrewId, color: SuitColor, finish: SuitFinish): ModelInstance | null {
    return this.ready && !this.disposed ? this.assets.create(crew, 2.25, { color, finish }) : null;
  }

  travel(planetId: string): boolean {
    if (!this.ready) return false;
    const found = resolvePlanet(planetId, this.save.seed);
    if (!found) return false;
    if (!found.planet.landable) { this.callbacks.onToast('لا يمكن الهبوط على كوكب بلا سطح صلب.', 'warning'); return false; }
    if (planetId === this.planet.id) { this.callbacks.onToast('أنت بالفعل على هذا الكوكب.'); return false; }
    const currentSystem = resolvePlanet(this.planet.id, this.save.seed)?.system || HOME_SYSTEM;
    const fuelCost = warpFuelCost(currentSystem, found.system);
    if (fuelCost === null) { this.callbacks.onToast(`الوجهة خارج مدى القفز (${WARP_RANGE_LY} سنة ضوئية). انتقل إلى نظام أقرب.`, 'warning'); return false; }
    if (this.save.shipFuel < fuelCost) { this.callbacks.onToast('وقود المركبة غير كافٍ. اصنع خلية وقود.', 'warning'); return false; }
    this.save.shipFuel -= fuelCost;
    this.save.planetId = planetId;
    this.save.position = { x: 0, z: 18 };
    this.save.shipPosition = { x: 8, z: -13 };
    this.save.roverPosition = { x: -22, z: -18 };
    this.save.stats.oxygen = Math.max(this.save.stats.oxygen, 65);
    this.save.progress.warps++;
    if (!this.save.discoveries.includes(planetId)) this.save.discoveries.push(planetId);
    this.planet = found.planet;
    this.callbacks.onSound('warp');
    this.rebuildWorld();
    this.callbacks.onToast(`هبطت على ${found.planet.name}. اكتُشف عالم جديد!`, 'success');
    this.changed();
    return true;
  }

  reset(): void {
    this.save = newGame();
    this.planet = HOME_SYSTEM.planets[0];
    if (this.ready) this.rebuildWorld();
    this.changed();
  }

  dispose(): void {
    this.disposed = true;
    cancelAnimationFrame(this.frame);
    this.persist();
    this.resizeObserver.disconnect();
    this.canvas.removeEventListener('pointerdown', this.onPointerDown);
    this.canvas.removeEventListener('pointermove', this.onPointerMove);
    this.canvas.removeEventListener('pointerup', this.onPointerUp);
    this.canvas.removeEventListener('pointercancel', this.onPointerUp);
    window.removeEventListener('keydown', this.onKeyDown);
    window.removeEventListener('keyup', this.onKeyUp);
    window.removeEventListener('pagehide', this.persist);
    document.removeEventListener('visibilitychange', this.onVisibility);
    this.clearWorld();
    this.renderer.dispose();
  }
}

function nowSeconds(): number { return performance.now() / 1000; }
