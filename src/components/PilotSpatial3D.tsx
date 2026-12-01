import React, { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { ChevronDown, ChevronUp, RotateCw } from 'lucide-react';
import {
  afterDrawFence,
  createStudioEnvironment,
  detectSoftwareGl,
  disposeObjectHierarchy,
  scratchColor,
  scratchDummy,
} from '../three/webglUtils';
import type { RootCauseCluster } from '../types';

interface DistrictMetric {
  district: string;
  total: number;
  repeatPct: number;
}

interface PilotSpatial3DProps {
  clusters: RootCauseCluster[];
  selectedDistrict: string;
  onSelectDistrict?: (district: string) => void;
  onSelectCluster?: (clusterId: string) => void;
  heightClass?: string;
}

const DISTRICT_COORDS: Record<string, [number, number]> = {
  Sehore: [-2.1, 0.9],
  'Bhopal Rural': [0.1, -1.85],
  Vidisha: [2.15, -0.75],
  Raisen: [1.65, 1.45],
};

export const PilotSpatial3D: React.FC<PilotSpatial3DProps> = ({
  clusters,
  selectedDistrict,
  onSelectDistrict,
  onSelectCluster,
  heightClass = 'h-[360px] md:h-[420px]',
}) => {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const [autoRotate, setAutoRotate] = useState(true);
  const [dockCollapsed, setDockCollapsed] = useState(false);
  const [hoverInfo, setHoverInfo] = useState<string>(
    'Drag to orbit · Click any district pillar or cluster node to inspect',
  );
  const [contextLost, setContextLost] = useState(false);

  const autoRotateRef = useRef(autoRotate);
  const selectedDistrictRef = useRef(selectedDistrict);
  const districtVisualsRef = useRef<
    Map<
      string,
      {
        barMat: THREE.MeshPhysicalMaterial;
        haloMat: THREE.MeshBasicMaterial;
        tubeMat: THREE.MeshBasicMaterial;
        colorHex: number;
      }
    >
  >(new Map());
  const onSelectDistrictRef = useRef(onSelectDistrict);
  const onSelectClusterRef = useRef(onSelectCluster);
  const resetCamRef = useRef<(() => void) | null>(null);

  useEffect(() => {
    autoRotateRef.current = autoRotate;
  }, [autoRotate]);

  useEffect(() => {
    selectedDistrictRef.current = selectedDistrict;
    districtVisualsRef.current.forEach((v, district) => {
      const isSelected = selectedDistrict === district;
      v.barMat.emissiveIntensity = isSelected ? 0.85 : 0.35;
      v.haloMat.color.setHex(isSelected ? 0xffffff : v.colorHex);
      v.tubeMat.opacity = isSelected ? 0.85 : 0.4;
    });
  }, [selectedDistrict]);

  useEffect(() => {
    onSelectDistrictRef.current = onSelectDistrict;
    onSelectClusterRef.current = onSelectCluster;
  }, [onSelectDistrict, onSelectCluster]);

  const districtMetrics: DistrictMetric[] = ['Sehore', 'Vidisha', 'Raisen', 'Bhopal Rural'].map(
    (d) => {
      const matched = clusters.filter((c) => c.primary_district === d);
      const total = matched.reduce((acc, c) => acc + c.grievance_count, 0);
      const avgRepeat =
        matched.length > 0
          ? matched.reduce((acc, c) => acc + c.repeat_rate_pct, 0) / matched.length
          : 42;
      return { district: d, total: Math.max(total, 4), repeatPct: Math.round(avgRepeat) };
    },
  );

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const prefersReducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const isSoftwareGl = detectSoftwareGl();

    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({
        antialias: !isSoftwareGl,
        alpha: true,
        powerPreference: 'high-performance',
      });
    } catch {
      setContextLost(true);
      return;
    }

    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.12;
    renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2));
    renderer.shadowMap.enabled = !isSoftwareGl;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.setSize(container.clientWidth, container.clientHeight);
    renderer.domElement.style.width = '100%';
    renderer.domElement.style.height = '100%';
    renderer.domElement.style.display = 'block';
    container.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    scene.fog = new THREE.FogExp2(0x061411, 0.045);
    const envTex = createStudioEnvironment(renderer, scene);

    const camera = new THREE.PerspectiveCamera(
      42,
      Math.max(container.clientWidth, 1) / Math.max(container.clientHeight, 1),
      0.1,
      80,
    );
    camera.position.set(0, 3.6, 6.2);

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = !isSoftwareGl;
    controls.dampingFactor = 0.06;
    controls.enablePan = false;
    controls.minDistance = 3.5;
    controls.maxDistance = 10.5;
    controls.maxPolarAngle = Math.PI / 2.15;
    controls.autoRotate = !isSoftwareGl && autoRotateRef.current;
    controls.autoRotateSpeed = 0.85;

    resetCamRef.current = () => {
      camera.position.set(0, 3.6, 6.2);
      controls.target.set(0, 0.2, 0);
      controls.update();
    };

    // Forest-emerald & saffron-gold studio lighting
    const hemi = new THREE.HemisphereLight(0x6ee7b7, 0x061e19, 0.8);
    scene.add(hemi);

    const keyLight = new THREE.DirectionalLight(0xfff8eb, 1.35);
    keyLight.position.set(5, 7, 5);
    if (!isSoftwareGl) {
      keyLight.castShadow = true;
      keyLight.shadow.mapSize.set(1024, 1024);
      keyLight.shadow.bias = -0.0005;
    }
    scene.add(keyLight);

    const emeraldLight = new THREE.PointLight(0x10b981, 15, 20, 1.6);
    emeraldLight.position.set(-4, 3, 2);
    scene.add(emeraldLight);

    const saffronLight = new THREE.PointLight(0xe69f4c, 13, 20, 1.6);
    saffronLight.position.set(4, 2.2, -3);
    scene.add(saffronLight);

    // Grounded Circular Topology Base
    const baseDisc = new THREE.Mesh(
      new THREE.CylinderGeometry(3.4, 3.55, 0.08, 64),
      new THREE.MeshStandardMaterial({ color: 0x091d18, metalness: 0.72, roughness: 0.34 }),
    );
    baseDisc.position.y = -0.65;
    baseDisc.receiveShadow = !isSoftwareGl;
    scene.add(baseDisc);

    [1.3, 2.35, 3.35].forEach((r, idx) => {
      const ring = new THREE.Mesh(
        new THREE.RingGeometry(r - 0.015, r, 64),
        new THREE.MeshBasicMaterial({
          color: idx === 2 ? 0x34d399 : 0x14b8a6,
          transparent: true,
          opacity: idx === 2 ? 0.42 : 0.2,
          side: THREE.DoubleSide,
        }),
      );
      ring.rotation.x = -Math.PI / 2;
      ring.position.y = -0.605;
      scene.add(ring);
    });

    // Central CM Helpline 181 Civic Core
    const coreGroup = new THREE.Group();
    coreGroup.position.set(0, 0.45, 0);
    scene.add(coreGroup);

    const coreCrystal = new THREE.Mesh(
      new THREE.OctahedronGeometry(0.58, 0),
      new THREE.MeshPhysicalMaterial({
        color: 0x34d399,
        iridescence: 0.85,
        clearcoat: 1.0,
        roughness: 0.1,
        metalness: 0.18,
        transmission: isSoftwareGl ? 0 : 0.68,
        transparent: true,
        opacity: isSoftwareGl ? 0.6 : 1.0,
      }),
    );
    coreGroup.add(coreCrystal);

    const coreRingA = new THREE.Mesh(
      new THREE.TorusGeometry(0.86, 0.03, 16, 64),
      new THREE.MeshPhysicalMaterial({
        color: 0x16332c,
        metalness: 0.9,
        roughness: 0.22,
      }),
    );
    coreRingA.rotation.x = Math.PI / 3;
    coreGroup.add(coreRingA);

    const coreRingB = new THREE.Mesh(
      new THREE.TorusGeometry(1.04, 0.02, 16, 64),
      new THREE.MeshStandardMaterial({
        color: 0xe69f4c,
        emissive: 0xe69f4c,
        emissiveIntensity: 0.95,
      }),
    );
    coreRingB.rotation.y = Math.PI / 4;
    coreGroup.add(coreRingB);

    const interactives: THREE.Object3D[] = [];
    const plinthMat = new THREE.MeshPhysicalMaterial({
      color: 0x132b25,
      metalness: 0.85,
      roughness: 0.28,
    });

    districtVisualsRef.current.clear();

    districtMetrics.forEach((dm) => {
      const coords = DISTRICT_COORDS[dm.district];
      if (!coords) return;
      const [dx, dz] = coords;
      const isSelected = selectedDistrictRef.current === dm.district;
      const height = 0.55 + (dm.repeatPct / 100) * 1.35;
      const colorHex =
        dm.repeatPct >= 52 ? 0xf87171 : dm.repeatPct >= 42 ? 0xe69f4c : 0x34d399;

      const towerGroup = new THREE.Group();
      towerGroup.position.set(dx, -0.6, dz);

      const plinth = new THREE.Mesh(new THREE.CylinderGeometry(0.36, 0.42, 0.14, 24), plinthMat);
      plinth.position.y = 0.07;
      towerGroup.add(plinth);

      const barMat = new THREE.MeshPhysicalMaterial({
        color: colorHex,
        emissive: colorHex,
        emissiveIntensity: isSelected ? 0.85 : 0.35,
        metalness: 0.25,
        roughness: 0.2,
        clearcoat: 1.0,
      });
      const bar = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.26, height, 24), barMat);
      bar.position.y = 0.14 + height / 2;
      bar.castShadow = !isSoftwareGl;
      bar.userData = {
        type: 'district',
        district: dm.district,
        label: `${dm.district} Pilot · ${dm.repeatPct}% repeat rate (${dm.total} linked grievances)`,
      };
      interactives.push(bar);
      towerGroup.add(bar);

      const haloMat = new THREE.MeshBasicMaterial({ color: isSelected ? 0xffffff : colorHex });
      const halo = new THREE.Mesh(new THREE.TorusGeometry(0.32, 0.018, 12, 36), haloMat);
      halo.rotation.x = Math.PI / 2;
      halo.position.y = 0.18 + height;
      towerGroup.add(halo);

      scene.add(towerGroup);

      const curve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(0, 0.1, 0),
        new THREE.Vector3(dx * 0.5, 0.45, dz * 0.5),
        new THREE.Vector3(dx, -0.45, dz),
      ]);
      const tubeGeo = new THREE.TubeGeometry(curve, 24, 0.018, 8, false);
      const tubeMat = new THREE.MeshBasicMaterial({
        color: colorHex,
        transparent: true,
        opacity: isSelected ? 0.85 : 0.4,
      });
      scene.add(new THREE.Mesh(tubeGeo, tubeMat));

      districtVisualsRef.current.set(dm.district, { barMat, haloMat, tubeMat, colorHex });
    });

    // Orbiting Root-Cause Cluster Nodes
    const clusterNodes: Array<{ mesh: THREE.Mesh; radius: number; phase: number; speed: number }> = [];
    clusters.slice(0, 5).forEach((c, idx) => {
      const hex =
        c.severity === 'critical' ? 0xf87171 : c.severity === 'elevated' ? 0xe69f4c : 0x34d399;
      const node = new THREE.Mesh(
        new THREE.IcosahedronGeometry(0.16, 0),
        new THREE.MeshPhysicalMaterial({
          color: hex,
          emissive: hex,
          emissiveIntensity: 0.6,
          metalness: 0.35,
          roughness: 0.18,
          clearcoat: 1.0,
        }),
      );
      node.userData = {
        type: 'cluster',
        clusterId: c.id,
        label: `${c.id}: ${c.title} (${c.repeat_rate_pct}% repeat)`,
      };
      interactives.push(node);
      scene.add(node);
      clusterNodes.push({
        mesh: node,
        radius: 1.55 + (idx % 2) * 0.45,
        phase: (idx / Math.max(clusters.slice(0, 5).length, 1)) * Math.PI * 2,
        speed: 0.25 + idx * 0.045,
      });
    });

    // 110 Instanced Ambient Particles (Zero GC)
    const particleCount = 110;
    const pGeo = new THREE.OctahedronGeometry(0.025, 0);
    const pMat = new THREE.MeshBasicMaterial({ color: 0xffffff });
    const particles = new THREE.InstancedMesh(pGeo, pMat, particleCount);
    particles.frustumCulled = false;

    const palette = [0x10b981, 0x2dd4bf, 0x34d399, 0xe69f4c, 0x6ee7b7];
    const seeds = Array.from({ length: particleCount }, (_, i) => ({
      x: (Math.random() - 0.5) * 8.5,
      y: Math.random() * 3.2 - 0.3,
      z: (Math.random() - 0.5) * 8.5,
      phase: Math.random() * Math.PI * 2,
      speed: 0.28 + Math.random() * 0.35,
      scale: 0.5 + Math.random() * 0.95,
      hex: palette[i % palette.length],
    }));

    seeds.forEach((s, i) => {
      scratchColor.setHex(s.hex);
      particles.setColorAt(i, scratchColor);
    });
    if (particles.instanceColor) particles.instanceColor.needsUpdate = true;
    particles.computeBoundingSphere();
    scene.add(particles);

    if (!isSoftwareGl) renderer.compile(scene, camera);

    const raycaster = new THREE.Raycaster();
    const pointer = new THREE.Vector2();
    let lastMove = 0;

    const handlePointerMove = (e: PointerEvent) => {
      const now = Date.now();
      if (now - lastMove < 45) return;
      lastMove = now;
      const rect = renderer.domElement.getBoundingClientRect();
      pointer.x = ((e.clientX - rect.left) / Math.max(rect.width, 1)) * 2 - 1;
      pointer.y = -((e.clientY - rect.top) / Math.max(rect.height, 1)) * 2 + 1;
      raycaster.setFromCamera(pointer, camera);
      const hits = raycaster.intersectObjects(interactives, false);
      if (hits.length > 0 && hits[0].object.userData.label) {
        setHoverInfo(String(hits[0].object.userData.label));
        renderer.domElement.style.cursor = 'pointer';
      } else {
        renderer.domElement.style.cursor = 'grab';
      }
    };

    const handlePointerDown = (e: PointerEvent) => {
      const rect = renderer.domElement.getBoundingClientRect();
      pointer.x = ((e.clientX - rect.left) / Math.max(rect.width, 1)) * 2 - 1;
      pointer.y = -((e.clientY - rect.top) / Math.max(rect.height, 1)) * 2 + 1;
      raycaster.setFromCamera(pointer, camera);
      const hits = raycaster.intersectObjects(interactives, false);
      if (hits.length > 0) {
        const data = hits[0].object.userData;
        if (data.type === 'district' && data.district && onSelectDistrictRef.current) {
          onSelectDistrictRef.current(String(data.district));
        } else if (data.type === 'cluster' && data.clusterId && onSelectClusterRef.current) {
          onSelectClusterRef.current(String(data.clusterId));
        }
      }
    };

    renderer.domElement.addEventListener('pointermove', handlePointerMove);
    renderer.domElement.addEventListener('pointerdown', handlePointerDown);

    const handleResize = () => {
      if (!container) return;
      const w = Math.max(container.clientWidth, 1);
      const h = Math.max(container.clientHeight, 1);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
    };
    window.addEventListener('resize', handleResize);
    const resizeObserver = new ResizeObserver(handleResize);
    resizeObserver.observe(container);

    const onContextLost = (ev: Event) => {
      ev.preventDefault();
      setContextLost(true);
    };
    const onContextRestored = () => setContextLost(false);
    renderer.domElement.addEventListener('webglcontextlost', onContextLost);
    renderer.domElement.addEventListener('webglcontextrestored', onContextRestored);

    const clock = new THREE.Clock();
    let frameId = 0;
    let disposed = false;

    const tick = () => {
      if (disposed) return;
      const delta = Math.min(clock.getDelta(), 0.05);
      const elapsed = clock.getElapsedTime();
      const mScale = prefersReducedMotion ? 0.1 : 1;

      coreCrystal.rotation.y += delta * 0.4 * mScale;
      coreRingA.rotation.z += delta * 0.3 * mScale;
      coreRingB.rotation.x -= delta * 0.24 * mScale;

      clusterNodes.forEach((cn) => {
        const angle = elapsed * cn.speed * mScale + cn.phase;
        cn.mesh.position.set(
          Math.cos(angle) * cn.radius,
          0.95 + Math.sin(angle * 2) * 0.16,
          Math.sin(angle) * cn.radius,
        );
        cn.mesh.rotation.y += delta * 0.7 * mScale;
      });

      for (let i = 0; i < particleCount; i += 1) {
        const s = seeds[i];
        scratchDummy.position.set(s.x, s.y + Math.sin(elapsed * s.speed + s.phase) * 0.22 * mScale, s.z);
        scratchDummy.rotation.set(elapsed * 0.28 + s.phase, elapsed * 0.2, 0);
        scratchDummy.scale.setScalar(s.scale);
        scratchDummy.updateMatrix();
        particles.setMatrixAt(i, scratchDummy.matrix);
      }
      particles.instanceMatrix.needsUpdate = true;

      controls.autoRotate = !isSoftwareGl && autoRotateRef.current;
      controls.update();
      renderer.render(scene, camera);

      if (isSoftwareGl) {
        afterDrawFence(renderer, tick, (id) => {
          frameId = id;
        });
      } else {
        frameId = requestAnimationFrame(tick);
      }
    };

    if (prefersReducedMotion) {
      renderer.render(scene, camera);
    } else {
      tick();
    }

    return () => {
      disposed = true;
      cancelAnimationFrame(frameId);
      clearTimeout(frameId);
      resizeObserver.disconnect();
      window.removeEventListener('resize', handleResize);
      renderer.domElement.removeEventListener('pointermove', handlePointerMove);
      renderer.domElement.removeEventListener('pointerdown', handlePointerDown);
      renderer.domElement.removeEventListener('webglcontextlost', onContextLost);
      renderer.domElement.removeEventListener('webglcontextrestored', onContextRestored);
      controls.dispose();
      districtVisualsRef.current.clear();
      disposeObjectHierarchy(scene);
      envTex.dispose();
      renderer.dispose();
      if (renderer.domElement.parentNode === container) {
        container.removeChild(renderer.domElement);
      }
    };
  }, [clusters.length]);

  return (
    <div
      role="region"
      aria-label="3D spatial visualization of 4 pilot districts and active root-cause clusters"
      className={`relative ${heightClass} w-full overflow-hidden rounded-2xl border border-emerald-950/20 dark:border-emerald-200/15 bg-[#061411]`}
    >
      <div ref={mountRef} className="h-full w-full" />

      {contextLost && (
        <div className="absolute inset-0 flex items-center justify-center bg-[#061411] text-xs text-slate-300">
          3D Spatial Network paused. Hardware acceleration unavailable.
        </div>
      )}

      {/* Top-Left Minimal Spec Readout (no backdrop-blur over WebGL) */}
      <div className="pointer-events-none absolute left-4 top-4 max-w-[calc(100%-2rem)] rounded-xl border border-emerald-200/15 bg-[#081c17]/92 px-3.5 py-2">
        <div className="text-[11px] font-medium text-emerald-300">
          3D Pilot Topology · 4 Districts &amp; Active Clusters
        </div>
        <div className="mt-0.5 truncate font-mono text-[11px] text-slate-200 tabular-nums">{hoverInfo}</div>
      </div>

      {/* Collapsible Bottom Control Dock */}
      <div
        className={`absolute bottom-3.5 left-1/2 z-20 -translate-x-1/2 transition-transform duration-200 ${
          dockCollapsed ? 'translate-y-[calc(100%+18px)]' : 'translate-y-0'
        }`}
      >
        <div className="flex items-center gap-2 rounded-xl border border-emerald-200/15 bg-[#081c17]/95 px-3 py-2 shadow-xl">
          <button
            type="button"
            aria-pressed={autoRotate}
            onClick={() => setAutoRotate((v) => !v)}
            className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1 text-xs font-medium whitespace-nowrap shrink-0 ${
              autoRotate
                ? 'border-emerald-400/50 bg-emerald-500/20 text-emerald-200'
                : 'border-white/10 text-slate-300 hover:text-white'
            }`}
          >
            <RotateCw className="h-3 w-3" aria-hidden="true" />
            <span>{autoRotate ? 'Auto-Orbit On' : 'Orbit Paused'}</span>
          </button>

          <button
            type="button"
            onClick={() => resetCamRef.current?.()}
            className="rounded-lg border border-white/10 px-2.5 py-1 text-xs font-medium text-slate-200 hover:border-white/25 hover:text-white whitespace-nowrap shrink-0"
          >
            Reset View
          </button>

          {selectedDistrict !== 'ALL' && onSelectDistrict && (
            <button
              type="button"
              onClick={() => onSelectDistrict('ALL')}
              className="rounded-lg bg-[#1F7A4D] px-2.5 py-1 text-xs font-medium text-white hover:bg-[#19663F] whitespace-nowrap shrink-0"
            >
              All Districts
            </button>
          )}

          <button
            type="button"
            onClick={() => setDockCollapsed(true)}
            aria-label="Hide 3D controls"
            className="rounded-lg p-1 text-slate-400 hover:text-white"
          >
            <ChevronDown className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>

      {dockCollapsed && (
        <button
          type="button"
          onClick={() => setDockCollapsed(false)}
          className="absolute bottom-3.5 left-1/2 z-20 -translate-x-1/2 inline-flex items-center gap-1 rounded-full border border-emerald-200/20 bg-[#081c17]/95 px-3 py-1 text-xs font-medium text-slate-200 hover:border-emerald-400/50"
        >
          <ChevronUp className="h-3.5 w-3.5" />
          <span>Controls</span>
        </button>
      )}
    </div>
  );
};
