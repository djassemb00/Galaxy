import * as THREE from 'three';
import { SUIT_COLORS, SUIT_FINISHES, type PackStyle, type SuitColor, type SuitFinish } from './state';

/** Attach visual-only field gear to the animated Chest bone shared by both bundled rigs.
 * Coordinates are in the original GLB's metres, before AssetLibrary normalises its height. */
export function attachPack(root: THREE.Object3D, style: PackStyle, color: SuitColor, finish: SuitFinish): THREE.Group | null {
  if (style === 'none') return null;
  const chest = root.getObjectByName('Chest');
  if (!(chest instanceof THREE.Bone)) return null;

  const pack = new THREE.Group();
  pack.name = `pack-${style}`;
  chest.add(pack);
  const palette = SUIT_FINISHES[finish];
  const casing = new THREE.MeshStandardMaterial({ color: palette.primary, metalness: 0.28, roughness: 0.62 });
  const dark = new THREE.MeshStandardMaterial({ color: palette.dark, metalness: 0.25, roughness: 0.75 });
  const trim = new THREE.MeshStandardMaterial({ color: palette.trim, metalness: 0.48, roughness: 0.46 });
  const light = new THREE.MeshStandardMaterial({ color: SUIT_COLORS[color].hex, emissive: SUIT_COLORS[color].hex, emissiveIntensity: 0.42, roughness: 0.4 });

  function box(name: string, width: number, height: number, depth: number, x: number, y: number, z: number, material: THREE.Material): THREE.Mesh {
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(width, height, depth), material);
    mesh.name = name;
    mesh.position.set(x, y, z);
    mesh.castShadow = name === 'pack-shell';
    mesh.userData.appearanceGeometry = true; // GLB geometry is shared; only these meshes may be disposed.
    pack.add(mesh);
    return mesh;
  }

  // Two front straps make the gear readable without rotating the character.
  const left = box('pack-strap-left', 0.055, 0.36, 0.035, -0.155, -0.08, 0.19, dark);
  const right = box('pack-strap-right', 0.055, 0.36, 0.035, 0.155, -0.08, 0.19, dark);
  left.rotation.z = -0.13;
  right.rotation.z = 0.13;
  box('pack-chest-clasp', 0.17, 0.055, 0.035, 0, -0.14, 0.215, trim);
  box('pack-chest-light', 0.075, 0.02, 0.039, 0, -0.14, 0.236, light);

  const height = style === 'survey' ? 0.48 : 0.4;
  box('pack-shell', style === 'survey' ? 0.40 : 0.36, height, 0.18, 0, -0.09, -0.255, casing);
  box('pack-rim', 0.30, height - 0.09, 0.022, 0, -0.09, -0.357, dark);
  box('pack-panel', 0.22, 0.16, 0.026, 0, -0.055, -0.375, casing);
  box('pack-lamp', 0.20, 0.022, 0.032, 0, -0.11, -0.393, light);
  box('pack-flap', 0.33, 0.07, 0.20, 0, 0.10, -0.26, trim);

  if (style === 'survey') {
    for (const x of [-0.23, 0.23]) {
      const tank = new THREE.Mesh(new THREE.CylinderGeometry(0.052, 0.052, 0.37, 8), trim);
      tank.name = x < 0 ? 'pack-tank-left' : 'pack-tank-right';
      tank.position.set(x, -0.105, -0.285);
      tank.userData.appearanceGeometry = true;
      pack.add(tank);
      box(`pack-tank-band-${x}`, 0.115, 0.055, 0.11, x, -0.075, -0.285, dark);
    }
    const aerial = new THREE.Mesh(new THREE.CylinderGeometry(0.009, 0.012, 0.33, 6), dark);
    aerial.name = 'pack-antenna';
    aerial.position.set(0.15, 0.315, -0.32);
    aerial.userData.appearanceGeometry = true;
    pack.add(aerial);
    const signal = new THREE.Mesh(new THREE.SphereGeometry(0.038, 8, 6), light);
    signal.name = 'pack-signal';
    signal.position.set(0.15, 0.49, -0.32);
    signal.userData.appearanceGeometry = true;
    pack.add(signal);
  }
  return pack;
}

/** Explorer instances own recoloured materials and generated gear, but share GLB geometry. */
export function disposeExplorerAppearance(root: THREE.Object3D): void {
  const materials = new Set<THREE.Material>();
  root.traverse(child => {
    if (!(child instanceof THREE.Mesh)) return;
    if (child.userData.appearanceGeometry === true) child.geometry.dispose();
    const list = Array.isArray(child.material) ? child.material : [child.material];
    list.forEach(material => materials.add(material));
  });
  materials.forEach(material => material.dispose());
}
