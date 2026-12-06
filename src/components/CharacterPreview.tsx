import { useEffect, useRef, useState } from 'react';
import { RotateCcw, RotateCw, UserRound } from 'lucide-react';
import * as THREE from 'three';
import type { ModelInstance } from '../game/assets';
import type { CrewId, SuitColor, SuitFinish } from '../game/state';

type Props = {
  crew: CrewId;
  color: SuitColor;
  finish: SuitFinish;
  createModel: (crew: CrewId, color: SuitColor, finish: SuitFinish) => ModelInstance | null;
};

type Preview = {
  renderer: THREE.WebGLRenderer;
  scene: THREE.Scene;
  camera: THREE.PerspectiveCamera;
  stage: THREE.Group;
  instance: ModelInstance | null;
  mixer: THREE.AnimationMixer | null;
};

function removeModel(preview: Preview): void {
  preview.mixer?.stopAllAction();
  preview.mixer = null;
  if (!preview.instance) return;
  // Model geometry is shared with the game. Only the cloned suit materials belong to this preview.
  const materials = new Set<THREE.Material>();
  preview.instance.object.traverse(object => {
    if (object instanceof THREE.Mesh) {
      const list = Array.isArray(object.material) ? object.material : [object.material];
      list.forEach(material => materials.add(material));
    }
  });
  materials.forEach(material => material.dispose());
  preview.stage.remove(preview.instance.object);
  preview.instance = null;
}

export function CharacterPreview({ crew, color, finish, createModel }: Props) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const previewRef = useRef<Preview | null>(null);
  const dragRef = useRef<{ id: number; x: number } | null>(null);
  const [unavailable, setUnavailable] = useState(false);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({ canvas, alpha: true, antialias: false, powerPreference: 'low-power' });
    } catch {
      setUnavailable(true);
      return;
    }
    const onContextLost = (event: Event) => { event.preventDefault(); setUnavailable(true); };
    const onContextRestored = () => setUnavailable(false);
    canvas.addEventListener('webglcontextlost', onContextLost);
    canvas.addEventListener('webglcontextrestored', onContextRestored);
    const mobile = matchMedia('(pointer: coarse)').matches;
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, mobile ? 1 : 1.5));
    renderer.setClearColor('#000000', 0);
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.45;

    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(38, 1, 0.1, 30);
    camera.position.set(0, 1.15, 4.6);
    camera.lookAt(0, 1.13, 0);
    const stage = new THREE.Group();
    stage.rotation.y = -0.22;
    scene.add(stage);
    scene.add(new THREE.HemisphereLight('#f2fbef', '#647783', 2.6));
    const key = new THREE.DirectionalLight('#fff3dc', 3.1);
    key.position.set(-2.8, 4.5, 4);
    scene.add(key);
    const rim = new THREE.DirectionalLight('#9ce8dd', 2.1);
    rim.position.set(3, 3, -3);
    scene.add(rim);

    const preview: Preview = { renderer, scene, camera, stage, instance: null, mixer: null };
    previewRef.current = preview;
    const resize = () => {
      const { width, height } = canvas.getBoundingClientRect();
      if (!width || !height) return;
      renderer.setSize(width, height, false);
      camera.aspect = width / height;
      camera.updateProjectionMatrix();
    };
    const observer = new ResizeObserver(resize);
    observer.observe(canvas);
    resize();

    let frame = 0;
    let last = 0;
    const interval = mobile ? 50 : 33; // One extra WebGL context: cap the preview at 20/30 FPS.
    const animate = (now: number) => {
      frame = requestAnimationFrame(animate);
      if (document.hidden || now - last < interval) return;
      const delta = Math.min((now - (last || now)) / 1000, 0.08);
      last = now;
      preview.mixer?.update(delta);
      renderer.render(scene, camera);
    };
    frame = requestAnimationFrame(animate);
    return () => {
      cancelAnimationFrame(frame);
      observer.disconnect();
      canvas.removeEventListener('webglcontextlost', onContextLost);
      canvas.removeEventListener('webglcontextrestored', onContextRestored);
      removeModel(preview);
      previewRef.current = null;
      renderer.dispose();
      renderer.forceContextLoss();
    };
  }, []);

  useEffect(() => {
    const preview = previewRef.current;
    if (!preview) return;
    removeModel(preview);
    try {
      const instance = createModel(crew, color, finish);
      if (!instance) { setUnavailable(true); return; }
      preview.instance = instance;
      preview.stage.add(instance.object);
      const idle = instance.clips.find(clip => clip.name === 'Idle');
      if (idle) {
        preview.mixer = new THREE.AnimationMixer(instance.animationRoot);
        preview.mixer.clipAction(idle).play();
      }
      setUnavailable(false);
    } catch {
      setUnavailable(true);
    }
  }, [crew, color, finish, createModel]);

  function rotate(direction: number) {
    if (previewRef.current) previewRef.current.stage.rotation.y += direction * Math.PI / 4;
  }

  return (
    <div className="character-preview">
      <canvas
        ref={canvasRef} className="character-preview-canvas" role="img"
        aria-label="معاينة ثلاثية الأبعاد للمستكشف؛ اسحب الصورة لتدويرها"
        onPointerDown={event => { event.currentTarget.setPointerCapture(event.pointerId); dragRef.current = { id: event.pointerId, x: event.clientX }; }}
        onPointerMove={event => {
          if (dragRef.current?.id !== event.pointerId || !previewRef.current) return;
          previewRef.current.stage.rotation.y += (event.clientX - dragRef.current.x) * 0.012;
          dragRef.current.x = event.clientX;
        }}
        onPointerUp={event => { if (dragRef.current?.id === event.pointerId) dragRef.current = null; }}
        onPointerCancel={event => { if (dragRef.current?.id === event.pointerId) dragRef.current = null; }}
      />
      {unavailable && <div className="character-preview-fallback"><UserRound size={47} /><span>المعاينة ثلاثية الأبعاد غير متاحة على هذا الجهاز</span></div>}
      <div className="character-preview-controls">
        <button type="button" onClick={() => rotate(-1)} aria-label="تدوير الشخصية يسارًا"><RotateCcw size={16} /></button>
        <span>اسحب لتدوير الشخصية</span>
        <button type="button" onClick={() => rotate(1)} aria-label="تدوير الشخصية يمينًا"><RotateCw size={16} /></button>
      </div>
    </div>
  );
}
