import * as THREE from 'three';
import { type Planet } from './galaxy';
import { BIOMES, CHUNK_SIZE, noise2D, heightAt, type ResourceKind } from './procedural';
import { RESOURCE_COLORS } from './state';

export const groundMaterial = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.97, metalness: 0.02 });
const unitCircle = new THREE.CircleGeometry(1, 48);
const unitRing = new THREE.RingGeometry(0.88, 1.03, 64);
const markerSphere = new THREE.SphereGeometry(0.095, 8, 8);
const markerBeam = new THREE.CylinderGeometry(0.012, 0.07, 2.1, 6);
const markerMaterials = new Map<ResourceKind, { ring: THREE.MeshBasicMaterial; light: THREE.MeshBasicMaterial; beam: THREE.MeshBasicMaterial }>();

export function surfaceHeight(x: number, z: number, planet: Planet): number {
  return planet.kind === 'ocean' ? Math.max(-1.8, heightAt(x, z, planet)) : heightAt(x, z, planet);
}

export function createTerrain(planet: Planet, cx: number, cz: number): THREE.Mesh {
  const divisions = 20;
  const positions: number[] = [];
  const normals: number[] = [];
  const colors: number[] = [];
  const indices: number[] = [];
  const [dark, mid, pale] = BIOMES[planet.kind].ground.map(hex => new THREE.Color(hex));
  const color = new THREE.Color();
  for (let z = 0; z <= divisions; z++) {
    for (let x = 0; x <= divisions; x++) {
      const px = x / divisions * CHUNK_SIZE;
      const pz = z / divisions * CHUNK_SIZE;
      const gx = cx * CHUNK_SIZE + px;
      const gz = cz * CHUNK_SIZE + pz;
      const h = heightAt(gx, gz, planet);
      positions.push(px, h, pz);
      const dhx = heightAt(gx - 0.8, gz, planet) - heightAt(gx + 0.8, gz, planet);
      const dhz = heightAt(gx, gz - 0.8, planet) - heightAt(gx, gz + 0.8, planet);
      const normal = new THREE.Vector3(dhx, 1.6, dhz).normalize();
      normals.push(normal.x, normal.y, normal.z);
      const grain = noise2D(gx / 16, gz / 16, planet.seed + 304) * 0.16;
      const t = THREE.MathUtils.clamp(0.44 + h * 0.021 + grain, 0, 1);
      color.copy(t < 0.53 ? dark : mid).lerp(t < 0.53 ? mid : pale, t < 0.53 ? t / 0.53 : (t - 0.53) / 0.47);
      if (normal.y < 0.79) color.lerp(dark, (0.79 - normal.y) * 1.35);
      colors.push(color.r, color.g, color.b);
    }
  }
  for (let z = 0; z < divisions; z++) {
    for (let x = 0; x < divisions; x++) {
      const i = z * (divisions + 1) + x;
      indices.push(i, i + divisions + 1, i + 1, i + 1, i + divisions + 1, i + divisions + 2);
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  geometry.setIndex(indices);
  geometry.computeBoundingSphere();
  const mesh = new THREE.Mesh(geometry, groundMaterial);
  mesh.receiveShadow = true;
  mesh.name = 'Procedural terrain';
  return mesh;
}

function glowTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 256;
  const context = canvas.getContext('2d')!;
  const gradient = context.createRadialGradient(128, 128, 4, 128, 128, 128);
  gradient.addColorStop(0, 'rgba(255,250,230,1)');
  gradient.addColorStop(0.12, 'rgba(255,209,153,.88)');
  gradient.addColorStop(0.36, 'rgba(249,170,116,.25)');
  gradient.addColorStop(1, 'rgba(249,170,116,0)');
  context.fillStyle = gradient;
  context.fillRect(0, 0, 256, 256);
  return new THREE.CanvasTexture(canvas);
}

function planetTexture(seed: number): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512; canvas.height = 256;
  const context = canvas.getContext('2d')!;
  const image = context.createImageData(512, 256);
  for (let y = 0; y < 256; y++) {
    const band = Math.sin(y * 0.105 + Math.sin(y * 0.023) * 2.2) * 0.5 + Math.sin(y * 0.27) * 0.18;
    for (let x = 0; x < 512; x++) {
      const noise = noise2D(x / 28, y / 18, seed) * 17;
      const i = (y * 512 + x) * 4;
      image.data[i] = 94 + band * 34 + noise;
      image.data[i + 1] = 121 + band * 21 + noise * 0.8;
      image.data[i + 2] = 139 + band * 32 + noise;
      image.data[i + 3] = 255;
    }
  }
  context.putImageData(image, 0, 0);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

export function createSky(planet: Planet): THREE.Group {
  const theme = BIOMES[planet.kind];
  const sky = new THREE.Group();
  const sphere = new THREE.Mesh(new THREE.SphereGeometry(940, 32, 20), new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    uniforms: {
      topColor: { value: new THREE.Color(theme.skyTop) },
      horizonColor: { value: new THREE.Color(theme.skyHorizon) },
      bottomColor: { value: new THREE.Color(theme.fog) },
      sunColor: { value: new THREE.Color(theme.sun) },
    },
    vertexShader: `varying vec3 vDirection;
      void main() { vDirection = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
    fragmentShader: `uniform vec3 topColor; uniform vec3 horizonColor; uniform vec3 bottomColor; uniform vec3 sunColor;
      varying vec3 vDirection;
      void main() {
        vec3 dir = normalize(vDirection);
        vec3 col = mix(horizonColor, topColor, smoothstep(-0.04, 0.76, dir.y));
        col = mix(bottomColor, col, smoothstep(-0.35, -0.015, dir.y));
        float glow = pow(max(dot(dir, normalize(vec3(-0.58, 0.34, -0.74))), 0.0), 14.0);
        col += sunColor * glow * 0.32;
        gl_FragColor = vec4(col, 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  }));
  sphere.frustumCulled = false;
  sky.add(sphere);

  const positions: number[] = [];
  const starColors: number[] = [];
  for (let i = 0; i < 420; i++) {
    const y = (Math.random() * 1.8 - 0.15);
    const angle = Math.random() * Math.PI * 2;
    const radius = Math.sqrt(Math.max(0, 1 - y * y)) * 820;
    positions.push(Math.cos(angle) * radius, y * 820, Math.sin(angle) * radius);
    const value = 0.55 + Math.random() * 0.45;
    starColors.push(value * 0.72, value * 0.87, value);
  }
  const starsGeometry = new THREE.BufferGeometry();
  starsGeometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  starsGeometry.setAttribute('color', new THREE.Float32BufferAttribute(starColors, 3));
  const stars = new THREE.Points(starsGeometry, new THREE.PointsMaterial({
    size: 1.8, sizeAttenuation: false, vertexColors: true, transparent: true, opacity: 0.64,
    depthWrite: false, fog: false,
  }));
  sky.add(stars);

  const planetMesh = new THREE.Mesh(
    new THREE.SphereGeometry(115, 44, 32),
    new THREE.MeshBasicMaterial({ map: planetTexture(planet.seed), fog: false, color: '#c1d5e0' }),
  );
  planetMesh.position.set(-270, 118, -670);
  planetMesh.rotation.z = 0.25;
  sky.add(planetMesh);
  const ring = new THREE.Mesh(new THREE.RingGeometry(136, 216, 96), new THREE.MeshBasicMaterial({
    color: '#e4c4a2', side: THREE.DoubleSide, transparent: true, opacity: 0.48,
    depthWrite: false, fog: false,
  }));
  ring.position.copy(planetMesh.position);
  ring.rotation.set(1.17, -0.17, -0.13);
  sky.add(ring);

  const sun = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTexture(), transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, fog: false }));
  sun.position.set(-480, 272, -640);
  sun.scale.set(260, 260, 1);
  sky.add(sun);

  // A broad, low-detail silhouette seals the gap between streamed terrain and the sky.
  const mountainPositions: number[] = [];
  const mountainIndices: number[] = [];
  const steps = 96;
  for (let i = 0; i <= steps; i++) {
    const a = (i / steps) * Math.PI * 2;
    const r = 210;
    const h = 6 + Math.abs(noise2D(i / 6, 1, planet.seed)) * 22 + Math.abs(noise2D(i / 2, 3, planet.seed + 2)) * 7;
    mountainPositions.push(Math.sin(a) * r, -26, Math.cos(a) * r);
    mountainPositions.push(Math.sin(a) * r, h, Math.cos(a) * r);
    if (i < steps) {
      const v = i * 2;
      mountainIndices.push(v, v + 1, v + 2, v + 1, v + 3, v + 2);
    }
  }
  const mountainGeometry = new THREE.BufferGeometry();
  mountainGeometry.setAttribute('position', new THREE.Float32BufferAttribute(mountainPositions, 3));
  mountainGeometry.setIndex(mountainIndices);
  mountainGeometry.computeVertexNormals();
  const mountains = new THREE.Mesh(mountainGeometry, new THREE.MeshBasicMaterial({ color: theme.ground[0], side: THREE.DoubleSide, fog: true }));
  sky.add(mountains);
  return sky;
}

export function createLandingPad(): THREE.Group {
  const group = new THREE.Group();
  const disc = new THREE.Mesh(unitCircle, new THREE.MeshStandardMaterial({ color: '#26343a', metalness: 0.62, roughness: 0.65, side: THREE.DoubleSide }));
  disc.rotation.x = -Math.PI / 2;
  disc.scale.setScalar(7.2);
  disc.position.y = 0.08;
  disc.receiveShadow = true;
  group.add(disc);
  for (const [radius, color, opacity] of [[7.35, '#91e7dd', 0.82], [5.7, '#667d7e', 0.55]] as const) {
    const circle = new THREE.Mesh(unitRing, new THREE.MeshBasicMaterial({ color, side: THREE.DoubleSide, transparent: true, opacity, depthWrite: false }));
    circle.rotation.x = -Math.PI / 2;
    circle.scale.setScalar(radius);
    circle.position.y = 0.12;
    group.add(circle);
  }
  for (let i = 0; i < 8; i++) {
    const a = i * Math.PI / 4;
    const strip = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.05, 1.3), new THREE.MeshBasicMaterial({ color: '#edbd90' }));
    strip.position.set(Math.sin(a) * 6.55, 0.14, Math.cos(a) * 6.55);
    strip.rotation.y = a;
    group.add(strip);
  }
  return group;
}

export function createResourceMarker(kind: ResourceKind): THREE.Group {
  const group = new THREE.Group();
  let materials = markerMaterials.get(kind);
  if (!materials) {
    const color = RESOURCE_COLORS[kind];
    materials = {
      ring: new THREE.MeshBasicMaterial({ color, side: THREE.DoubleSide, transparent: true, opacity: 0.85, depthWrite: false }),
      light: new THREE.MeshBasicMaterial({ color }),
      beam: new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.25, depthWrite: false }),
    };
    markerMaterials.set(kind, materials);
  }
  const ring = new THREE.Mesh(unitRing, materials.ring);
  ring.rotation.x = -Math.PI / 2;
  ring.scale.setScalar(1.12);
  ring.position.y = 0.075;
  group.add(ring);
  const light = new THREE.Mesh(markerSphere, materials.light);
  light.position.y = 2.3;
  group.add(light);
  const beam = new THREE.Mesh(markerBeam, materials.beam);
  beam.position.y = 1.14;
  group.add(beam);
  return group;
}

export function createAnomaly(): THREE.Group {
  const group = new THREE.Group();
  const material = new THREE.MeshBasicMaterial({ color: '#99e8e2', transparent: true, opacity: 0.75, side: THREE.DoubleSide });
  for (let i = 0; i < 3; i++) {
    const ring = new THREE.Mesh(new THREE.TorusGeometry(2.1 + i * 0.55, 0.024, 5, 64), material);
    ring.position.y = 1.9 + i * 0.55;
    ring.rotation.x = Math.PI / 2 + i * 0.4;
    group.add(ring);
  }
  const core = new THREE.Mesh(new THREE.OctahedronGeometry(0.72, 0), new THREE.MeshStandardMaterial({ color: '#6cbbb7', emissive: '#43cbc4', emissiveIntensity: 2.1, metalness: 0.7, roughness: 0.2 }));
  core.position.y = 2.2;
  core.name = 'anomaly-core';
  group.add(core);
  return group;
}
