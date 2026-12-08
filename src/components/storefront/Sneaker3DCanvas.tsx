import React, { useEffect, useMemo, useRef, useState } from "react";
import { Canvas, useThree } from "@react-three/fiber";
import { ContactShadows, Environment, Lightformer, OrbitControls, useGLTF } from "@react-three/drei";
import * as THREE from "three";
import type { ProductModelData, ProductModelPreset } from "../../wix/storefront/product-models";

export type Viewer3DErrorStage = "load" | "chunk" | "timeout" | "context_lost" | "render";

export interface Sneaker3DCanvasProps {
  model: ProductModelData;
  selectedChoiceId: string | null;
  partColors?: Record<string, string> | null;
  onLoaded?: (info: {
    meshCount: number;
    loadMs: number;
    partAreas: Record<string, number>;
  }) => void;
  onInteract?: () => void;
  onError: (error: Error, stage: Viewer3DErrorStage) => void;
}

function resolvePreset(
  model: ProductModelData,
  selectedChoiceId: string | null,
): ProductModelPreset | null {
  if (!model.presets.length) return null;
  if (selectedChoiceId) {
    const exact = model.presets.find((p) => p.choiceId === selectedChoiceId);
    if (exact) return exact;
  }
  if (model.madeFromColor) {
    const base = model.presets.find((p) => p.color === model.madeFromColor);
    if (base) return base;
  }
  return model.presets[0] ?? null;
}

function tintMaterial(material: THREE.Material, hex: string) {
  const mat = material as THREE.MeshStandardMaterial;
  if (mat && "color" in mat && mat.color instanceof THREE.Color) {
    mat.color.set(hex);
    mat.needsUpdate = true;
  }
}

function computeMeshArea(mesh: THREE.Mesh): number {
  const geom = mesh.geometry;
  const pos = geom?.attributes?.position;
  if (!pos) return 0;
  const idx = geom.index;
  const a = new THREE.Vector3();
  const b = new THREE.Vector3();
  const c = new THREE.Vector3();
  const ab = new THREE.Vector3();
  const ac = new THREE.Vector3();
  const cross = new THREE.Vector3();
  let area = 0;
  const triCount = idx ? Math.floor(idx.count / 3) : Math.floor(pos.count / 3);
  for (let i = 0; i < triCount; i++) {
    const i0 = idx ? idx.getX(i * 3) : i * 3;
    const i1 = idx ? idx.getX(i * 3 + 1) : i * 3 + 1;
    const i2 = idx ? idx.getX(i * 3 + 2) : i * 3 + 2;
    a.fromBufferAttribute(pos, i0).applyMatrix4(mesh.matrixWorld);
    b.fromBufferAttribute(pos, i1).applyMatrix4(mesh.matrixWorld);
    c.fromBufferAttribute(pos, i2).applyMatrix4(mesh.matrixWorld);
    ab.subVectors(b, a);
    ac.subVectors(c, a);
    cross.crossVectors(ab, ac);
    area += 0.5 * cross.length();
  }
  return area;
}

interface SneakerMeshProps {
  model: ProductModelData;
  preset: ProductModelPreset | null;
  partColors?: Record<string, string> | null;
  onReady: (info: {
    meshCount: number;
    targetY: number;
    partAreas: Record<string, number>;
  }) => void;
}

function SneakerMesh({ model, preset, partColors, onReady }: SneakerMeshProps) {
  // useDraco=false, useMeshopt=true uses three-stdlib's local MeshoptDecoder with zero CDN calls.
  const { scene } = useGLTF(model.modelUrl, false, true);
  const invalidate = useThree((state) => state.invalidate);

  const { object, clonedMaterials, meshCount, targetY, partAreas } = useMemo(() => {
    const cloned = scene.clone(true);
    const mats: THREE.Material[] = [];
    let meshes = 0;

    cloned.traverse((child) => {
      const mesh = child as THREE.Mesh;
      if (!mesh.isMesh) return;
      meshes += 1;
      mesh.castShadow = false;
      mesh.receiveShadow = false;
      if (Array.isArray(mesh.material)) {
        mesh.material = mesh.material.map((m) => {
          const copy = m.clone();
          mats.push(copy);
          return copy;
        });
      } else if (mesh.material) {
        const copy = mesh.material.clone();
        mats.push(copy);
        mesh.material = copy;
      }
    });

    // Reset transforms, apply catalog Y rotation, normalize to 2.1 units, and stand on y = 0.
    cloned.position.set(0, 0, 0);
    cloned.rotation.set(0, (model.rotateYDegrees * Math.PI) / 180, 0);
    cloned.scale.set(1, 1, 1);
    cloned.updateMatrixWorld(true);

    const rawBox = new THREE.Box3().setFromObject(cloned);
    const rawSize = rawBox.getSize(new THREE.Vector3());
    const maxDim = Math.max(rawSize.x, rawSize.y, rawSize.z) || 1;
    const scale = 2.1 / maxDim;

    cloned.scale.setScalar(scale);
    cloned.updateMatrixWorld(true);

    const scaledBox = new THREE.Box3().setFromObject(cloned);
    const center = scaledBox.getCenter(new THREE.Vector3());
    const scaledSize = scaledBox.getSize(new THREE.Vector3());

    cloned.position.set(-center.x, -scaledBox.min.y, -center.z);
    cloned.updateMatrixWorld(true);

    const areas: Record<string, number> = {};
    cloned.traverse((child) => {
      const mesh = child as THREE.Mesh;
      if (!mesh.isMesh || !mesh.name) return;
      areas[mesh.name] = (areas[mesh.name] ?? 0) + computeMeshArea(mesh);
    });

    return {
      object: cloned,
      clonedMaterials: mats,
      meshCount: meshes,
      targetY: scaledSize.y * 0.45,
      partAreas: areas,
    };
  }, [scene, model.rotateYDegrees]);

  useEffect(() => {
    return () => {
      for (const m of clonedMaterials) {
        m.dispose();
      }
    };
  }, [clonedMaterials]);

  const partZoneByNode = useMemo(() => {
    const map = new Map<string, string>();
    for (const part of model.parts) {
      map.set(part.node, part.zone);
    }
    return map;
  }, [model.parts]);

  useEffect(() => {
    if (!preset && !partColors) return;
    object.traverse((child) => {
      const mesh = child as THREE.Mesh;
      if (!mesh.isMesh) return;
      const zone = partZoneByNode.get(mesh.name);
      const overrideHex = partColors?.[mesh.name];
      const hex = overrideHex || (zone ? preset?.zones?.[zone] : undefined);
      if (!hex) return;
      if (Array.isArray(mesh.material)) {
        for (const m of mesh.material) tintMaterial(m, hex);
      } else if (mesh.material) {
        tintMaterial(mesh.material, hex);
      }
    });
    invalidate();
  }, [object, partZoneByNode, preset, partColors, invalidate]);

  const notifiedRef = useRef(false);
  useEffect(() => {
    invalidate();
    if (notifiedRef.current) return;
    notifiedRef.current = true;
    onReady({ meshCount, targetY, partAreas });
  }, [meshCount, targetY, partAreas, onReady, invalidate]);

  return <primitive object={object} />;
}

const StudioLighting = React.memo(function StudioLighting() {
  return (
    <>
      <ambientLight intensity={0.65} />
      <hemisphereLight args={["#ffffff", "#e8dfd8", 0.65]} />
      <directionalLight position={[4, 6, 4]} intensity={1.35} />
      <directionalLight position={[-4, 3, -3]} intensity={0.55} />

      {/* Procedural local reflections — zero external HDR CDN fetches */}
      <Environment resolution={128}>
        <Lightformer
          form="rect"
          intensity={1.6}
          color="#ffffff"
          scale={[8, 4, 1]}
          position={[0, 5, 2]}
          rotation={[Math.PI / 2.4, 0, 0]}
        />
        <Lightformer
          form="rect"
          intensity={1.1}
          color="#fff6ef"
          scale={[6, 4, 1]}
          position={[5, 2, 0]}
          rotation={[0, -Math.PI / 2, 0]}
        />
        <Lightformer
          form="rect"
          intensity={0.9}
          color="#f3f4f6"
          scale={[6, 4, 1]}
          position={[-5, 2, -1]}
          rotation={[0, Math.PI / 2, 0]}
        />
      </Environment>
    </>
  );
});

/**
 * Interactive React Three Fiber sneaker canvas.
 * Imported lazily on the client only when 3D view is activated.
 */
export function Sneaker3DCanvas({
  model,
  selectedChoiceId,
  partColors = null,
  onLoaded,
  onInteract,
  onError,
}: Sneaker3DCanvasProps) {
  const startedAtRef = useRef<number>(typeof performance !== "undefined" ? performance.now() : 0);
  const onLoadedRef = useRef(onLoaded);
  const onInteractRef = useRef(onInteract);
  const onErrorRef = useRef(onError);
  const unmountedRef = useRef(false);
  const readyRef = useRef(false);
  const canvasElRef = useRef<HTMLCanvasElement | null>(null);
  const lostHandlerRef = useRef<((e: Event) => void) | null>(null);

  onLoadedRef.current = onLoaded;
  onInteractRef.current = onInteract;
  onErrorRef.current = onError;

  useEffect(() => {
    unmountedRef.current = false;
    return () => {
      unmountedRef.current = true;
      if (canvasElRef.current && lostHandlerRef.current) {
        canvasElRef.current.removeEventListener("webglcontextlost", lostHandlerRef.current);
      }
      // Clear failed/incomplete GLTF promise from cache so retrying re-fetches cleanly.
      if (!readyRef.current) {
        useGLTF.clear(model.modelUrl);
      }
    };
  }, [model.modelUrl]);

  const [targetY, setTargetY] = useState(0.42);
  const [ready, setReady] = useState(false);
  const [autoRotate, setAutoRotate] = useState(true);

  const activePreset = useMemo(
    () => resolvePreset(model, selectedChoiceId),
    [model, selectedChoiceId],
  );

  const handleReady = React.useCallback(
    ({
      meshCount,
      targetY: nextTargetY,
      partAreas,
    }: {
      meshCount: number;
      targetY: number;
      partAreas: Record<string, number>;
    }) => {
      readyRef.current = true;
      setTargetY(nextTargetY);
      setReady(true);
      const now = typeof performance !== "undefined" ? performance.now() : 0;
      const loadMs = Math.max(0, Math.round(now - startedAtRef.current));
      onLoadedRef.current?.({ meshCount, loadMs, partAreas });
    },
    [],
  );

  const handleOrbitStart = React.useCallback(() => {
    setAutoRotate(false);
    onInteractRef.current?.();
  }, []);

  return (
    <div
      className={`pdp-stage-3d-canvas ${ready ? "pdp-stage-3d-canvas--ready" : ""}`}
      data-testid="sneaker-3d-canvas"
    >
      <Canvas
        frameloop={ready && autoRotate ? "always" : "demand"}
        dpr={[1, 1.5]}
        camera={{ fov: 34, near: 0.1, far: 50, position: [2.4, 1.5, 4.1] }}
        gl={{ antialias: true, alpha: true, powerPreference: "high-performance" }}
        onCreated={({ gl, invalidate }) => {
          gl.toneMapping = THREE.ACESFilmicToneMapping;
          gl.toneMappingExposure = 1.0;
          const handleLost = (e: Event) => {
            e.preventDefault();
            // R3F calls gl.forceContextLoss() on unmount; only treat mid-session losses as errors.
            if (unmountedRef.current) return;
            onErrorRef.current(new Error("WebGL context lost"), "context_lost");
          };
          canvasElRef.current = gl.domElement;
          lostHandlerRef.current = handleLost;
          gl.domElement.addEventListener("webglcontextlost", handleLost, { once: true });
          invalidate();
        }}
      >
        <StudioLighting />

        <React.Suspense fallback={null}>
          <SneakerMesh
            model={model}
            preset={activePreset}
            partColors={partColors}
            onReady={handleReady}
          />
        </React.Suspense>

        {ready && (
          <ContactShadows
            frames={1}
            resolution={256}
            position={[0, 0.002, 0]}
            opacity={0.26}
            scale={4.2}
            blur={2.4}
            far={2}
          />
        )}

        <OrbitControls
          makeDefault
          target={[0, targetY, 0]}
          autoRotate={ready && autoRotate}
          autoRotateSpeed={0.75}
          enablePan={false}
          enableDamping
          dampingFactor={0.08}
          minDistance={2.2}
          maxDistance={6.2}
          minPolarAngle={0.18}
          maxPolarAngle={Math.PI * 0.48}
          onStart={handleOrbitStart}
        />
      </Canvas>
    </div>
  );
}

export default Sneaker3DCanvas;
