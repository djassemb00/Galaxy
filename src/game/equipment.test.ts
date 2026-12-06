import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { attachPack, disposeExplorerAppearance } from './equipment';
import { SUIT_COLORS, SUIT_FINISHES } from './state';

function character(): { root: THREE.Group; chest: THREE.Bone } {
  const root = new THREE.Group();
  const chest = new THREE.Bone();
  chest.name = 'Chest';
  chest.position.y = 1.3;
  root.add(chest);
  return { root, chest };
}

describe('animated explorer gear', () => {
  it('keeps old silhouettes unchanged and does not create a pack without a rig', () => {
    const { root, chest } = character();
    expect(attachPack(root, 'none', 'copper', 'graphite')).toBeNull();
    expect(chest.children).toHaveLength(0);
    expect(attachPack(new THREE.Group(), 'survey', 'copper', 'graphite')).toBeNull();
  });

  it('attaches two different cosmetic packs to the animated chest bone', () => {
    const { root, chest } = character();
    const field = attachPack(root, 'field', 'copper', 'graphite')!;
    expect(field.parent).toBe(chest);
    expect(field.getObjectByName('pack-shell')).toBeDefined();
    expect(field.getObjectByName('pack-strap-left')).toBeDefined();
    expect(field.getObjectByName('pack-antenna')).toBeUndefined();
    disposeExplorerAppearance(root);

    const other = character();
    const survey = attachPack(other.root, 'survey', 'violet', 'arctic')!;
    expect(survey.getObjectByName('pack-tank-left')).toBeDefined();
    expect(survey.getObjectByName('pack-tank-right')).toBeDefined();
    expect(survey.getObjectByName('pack-antenna')).toBeDefined();
    const shell = survey.getObjectByName('pack-shell') as THREE.Mesh<THREE.BoxGeometry, THREE.MeshStandardMaterial>;
    const lamp = survey.getObjectByName('pack-lamp') as THREE.Mesh<THREE.BoxGeometry, THREE.MeshStandardMaterial>;
    expect(shell.material.color.getHexString()).toBe(new THREE.Color(SUIT_FINISHES.arctic.primary).getHexString());
    expect(lamp.material.emissive.getHexString()).toBe(new THREE.Color(SUIT_COLORS.violet.hex).getHexString());
    const initial = shell.getWorldPosition(new THREE.Vector3()).clone();
    other.chest.position.x += 0.5;
    other.root.updateMatrixWorld(true);
    expect(shell.getWorldPosition(new THREE.Vector3()).x).toBeCloseTo(initial.x + 0.5);
    disposeExplorerAppearance(other.root);
  });

  it('releases generated geometry but never disposes shared character mesh geometry', () => {
    const { root } = character();
    const original = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.3, 0.3), new THREE.MeshStandardMaterial());
    root.add(original);
    const pack = attachPack(root, 'survey', 'amber', 'dune')!;
    let originalDisposals = 0, gearDisposals = 0;
    original.geometry.addEventListener('dispose', () => originalDisposals++);
    pack.traverse(object => {
      if (object instanceof THREE.Mesh) object.geometry.addEventListener('dispose', () => gearDisposals++);
    });
    disposeExplorerAppearance(root);
    expect(originalDisposals).toBe(0);
    expect(gearDisposals).toBe(pack.children.length);
    original.geometry.dispose();
  });
});
