import * as THREE from 'three';
import { GLTFLoader, type GLTF } from 'three/addons/loaders/GLTFLoader.js';
import { clone as cloneSkeleton } from 'three/addons/utils/SkeletonUtils.js';
import { suitMaterialColor } from './appearance';
import { assetUrl } from './asset-url';
import { attachPack } from './equipment';
import { SUIT_COLORS, type PackStyle, type SuitColor, type SuitFinish } from './state';

export const MODEL_IDS = [
  'explorer-m', 'explorer-f', 'ship', 'rover', 'dome', 'habitat', 'habitat-long',
  'lab', 'solar', 'platform', 'antenna', 'rock', 'boulder', 'rock-spire',
  'flora-spike', 'flora-blob', 'flora-lava', 'flora-swirl', 'flora-float', 'flora-light', 'flora-small', 'bush',
  'creature-small', 'creature-flying', 'creature-alien', 'creature-dino', 'crystal', 'generator',
] as const;

export type ModelId = typeof MODEL_IDS[number];
// Placeholders may be reused by the world and the character preview.
const placeholderGeometry = new THREE.DodecahedronGeometry(0.4, 0);
export interface ModelInstance { object: THREE.Group; animationRoot: THREE.Object3D; clips: THREE.AnimationClip[] }

export class AssetLibrary {
  private assets = new Map<ModelId, GLTF>();
  private boxes = new Map<ModelId, THREE.Box3>();

  async load(onProgress?: (loaded: number, total: number) => void): Promise<void> {
    const loader = new GLTFLoader();
    let loaded = 0;
    await Promise.all(MODEL_IDS.map(async (id) => {
      try {
        const gltf = await loader.loadAsync(assetUrl(`/models/${id}.glb`));
        this.assets.set(id, gltf);
        // Cache the bind-pose box; instances share geometry and textures.
        this.boxes.set(id, new THREE.Box3().setFromObject(gltf.scene));
      } catch (error) {
        console.warn(`Could not load ${id}.glb; using a placeholder`, error);
      } finally {
        onProgress?.(++loaded, MODEL_IDS.length);
      }
    }));
  }

  create(id: ModelId, height?: number, appearance?: { color: SuitColor; finish: SuitFinish; pack: PackStyle }): ModelInstance {
    const gltf = this.assets.get(id);
    const group = new THREE.Group();
    if (!gltf) {
      const mesh = new THREE.Mesh(
        placeholderGeometry,
        new THREE.MeshStandardMaterial({ color: appearance ? SUIT_COLORS[appearance.color].hex : '#8da6a2', roughness: 0.8 }),
      );
      mesh.scale.setScalar(height || 2);
      mesh.position.y = (height || 2) * 0.42;
      group.add(mesh);
      return { object: group, animationRoot: mesh, clips: [] };
    }
    const model = cloneSkeleton(gltf.scene);
    const box = this.boxes.get(id)!;
    const size = box.getSize(new THREE.Vector3());
    const centre = box.getCenter(new THREE.Vector3());
    const scale = height ? height / Math.max(size.y, 0.01) : 1;
    model.scale.setScalar(scale);
    model.position.set(-centre.x * scale, -box.min.y * scale, -centre.z * scale);
    group.add(model);
    model.traverse((child) => {
      if (!(child instanceof THREE.Mesh)) return;
      child.castShadow = true;
      child.receiveShadow = true;
      if (appearance && (id === 'explorer-m' || id === 'explorer-f')) {
        const materials = Array.isArray(child.material) ? child.material : [child.material];
        const painted = materials.map(material => {
          const copy = material.clone(); // Do not recolour shared GLB materials (or another character).
          if (copy instanceof THREE.MeshStandardMaterial) {
            const color = suitMaterialColor(id, copy.name, appearance.color, appearance.finish);
            if (color) copy.color.set(color);
          }
          return copy;
        });
        child.material = painted.length === 1 ? painted[0] : painted;
      }
    });
    if (appearance && (id === 'explorer-m' || id === 'explorer-f')) {
      attachPack(model, appearance.pack, appearance.color, appearance.finish);
    }
    return { object: group, animationRoot: model, clips: gltf.animations };
  }
}
