import * as THREE from 'three';
import { GLTFLoader, type GLTF } from 'three/addons/loaders/GLTFLoader.js';
import { clone as cloneSkeleton } from 'three/addons/utils/SkeletonUtils.js';

export const MODEL_IDS = [
  'explorer-m', 'explorer-f', 'ship', 'rover', 'dome', 'habitat', 'habitat-long',
  'lab', 'solar', 'platform', 'antenna', 'rock', 'boulder', 'rock-spire',
  'flora-spike', 'flora-blob', 'flora-lava', 'flora-swirl', 'flora-float', 'flora-light', 'flora-small', 'bush',
  'creature-small', 'creature-flying', 'creature-alien', 'creature-dino', 'crystal', 'generator',
] as const;

export type ModelId = typeof MODEL_IDS[number];
export interface ModelInstance { object: THREE.Group; animationRoot: THREE.Object3D; clips: THREE.AnimationClip[] }

export class AssetLibrary {
  private assets = new Map<ModelId, GLTF>();
  private boxes = new Map<ModelId, THREE.Box3>();

  async load(onProgress?: (loaded: number, total: number) => void): Promise<void> {
    const loader = new GLTFLoader();
    let loaded = 0;
    await Promise.all(MODEL_IDS.map(async (id) => {
      try {
        const gltf = await loader.loadAsync(`/models/${id}.glb`);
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

  create(id: ModelId, height?: number, tint?: string): ModelInstance {
    const gltf = this.assets.get(id);
    const group = new THREE.Group();
    if (!gltf) {
      const mesh = new THREE.Mesh(
        new THREE.DodecahedronGeometry((height || 2) * 0.4, 0),
        new THREE.MeshStandardMaterial({ color: tint || '#8da6a2', roughness: 0.8 }),
      );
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
      if (tint) {
        const materials = Array.isArray(child.material) ? child.material : [child.material];
        child.material = materials.map((material) => {
          const copy = material.clone();
          if (copy instanceof THREE.MeshStandardMaterial && /accent|lightblue|scifi_light|blue/i.test(copy.name)) {
            copy.color = new THREE.Color(tint);
          }
          return copy;
        });
        if (child.material.length === 1) child.material = child.material[0];
      }
    });
    return { object: group, animationRoot: model, clips: gltf.animations };
  }
}
