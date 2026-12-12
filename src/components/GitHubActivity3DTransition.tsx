'use client';

import React, { useEffect, useRef } from 'react';
import * as THREE from 'three';
import { TextGeometry } from 'three/examples/jsm/geometries/TextGeometry.js';
import gsap from 'gsap';
import { getCachedHostGrotesk3DFont } from '@/lib/hostGrotesk3dFont';
import {
  createEmberParticles,
  createObsidianFloorMaterial,
  createStudioHorizonMaterial,
} from '@/lib/preloaderShaders';

export interface GitHubActivity3DTransitionProps {
  /** Fired once the opaque obsidian curtain covers viewport; resolves after /activity route commits. */
  onCovered: () => Promise<void> | void;
  /** Fired at the start of the Act 3 cross-dissolve (~3.16s) so /activity reveals in lockstep. */
  onHandoff: () => void;
  /** Fired at ~4.15s when the transition completes and WebGL is ready to unmount. */
  onComplete: () => void;
  /** Optional 55 trailing real GitHub contribution intensity levels (0..4) driving the 5x11 monolith grid. */
  contributionTiers?: readonly number[];
}

const LINE_TOP = 'MY GITHUB';
const LINE_BOTTOM = 'ACTIVITY';
const TRANSITION_DURATION = 4.15;

const MATRIX_ROWS = 5;
const MATRIX_COLS = 11;
const MATRIX_TIERS: readonly number[] = [
  0, 1, 2, 1, 0, 3, 2, 1, 0, 2, 1,
  1, 3, 2, 0, 2, 4, 3, 2, 1, 3, 2,
  2, 4, 3, 2, 3, 4, 4, 3, 2, 4, 3,
  1, 2, 4, 3, 2, 3, 2, 4, 3, 2, 1,
  0, 1, 2, 1, 1, 2, 1, 2, 1, 1, 0,
];

function easeOutExpo(t: number): number {
  return t >= 1 ? 1 : 1 - Math.pow(2, -10 * t);
}

function easeInOutCubic(t: number): number {
  return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
}

function createStudioEnvironment(renderer: THREE.WebGLRenderer): THREE.WebGLRenderTarget {
  const pmrem = new THREE.PMREMGenerator(renderer);
  pmrem.compileEquirectangularShader();

  const envScene = new THREE.Scene();
  envScene.background = new THREE.Color(0x040404);

  const panelGeo = new THREE.PlaneGeometry(1, 1);
  const addSoftbox = (
    color: number,
    intensity: number,
    pos: [number, number, number],
    rot: [number, number, number],
    scale: [number, number]
  ) => {
    const mat = new THREE.MeshBasicMaterial({
      color: new THREE.Color(color).multiplyScalar(intensity),
      side: THREE.DoubleSide,
    });
    const mesh = new THREE.Mesh(panelGeo, mat);
    mesh.position.set(...pos);
    mesh.rotation.set(...rot);
    mesh.scale.set(scale[0], scale[1], 1);
    envScene.add(mesh);
    return mat;
  };

  const mats = [
    addSoftbox(0xffffff, 4.0, [0, 9.5, 4], [Math.PI / 2, 0, 0], [16, 3.2]),
    addSoftbox(0xd6e4f7, 2.0, [-10, 4, 5], [0, Math.PI / 2.3, 0], [7, 5]),
    addSoftbox(0xf0640d, 3.8, [10, 2.5, -1], [0, -Math.PI / 2.1, 0], [7, 3.6]),
    addSoftbox(0xe61416, 1.9, [0, -4, -9], [Math.PI / 6, 0, 0], [11, 2.2]),
  ];

  const envRT = pmrem.fromScene(envScene, 0.035);
  panelGeo.dispose();
  mats.forEach((m) => m.dispose());
  pmrem.dispose();
  return envRT;
}

export default function GitHubActivity3DTransition({
  onCovered,
  onHandoff,
  onComplete,
  contributionTiers,
}: GitHubActivity3DTransitionProps) {
  const rootRef = useRef<HTMLDivElement | null>(null);
  const veilRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const captionRef = useRef<HTMLDivElement | null>(null);

  const onCoveredRef = useRef(onCovered);
  const onHandoffRef = useRef(onHandoff);
  const onCompleteRef = useRef(onComplete);
  const tiersRef = useRef(contributionTiers);

  useEffect(() => {
    onCoveredRef.current = onCovered;
    onHandoffRef.current = onHandoff;
    onCompleteRef.current = onComplete;
  }, [onCovered, onHandoff, onComplete]);

  useEffect(() => {
    const canvas = canvasRef.current;
    const root = rootRef.current;
    const veil = veilRef.current;
    if (!canvas || !root || !veil) {
      void onCoveredRef.current();
      onHandoffRef.current();
      onCompleteRef.current();
      return;
    }

    let cancelled = false;
    let cleanupWebGL: (() => void) | null = null;
    let coverTween: gsap.core.Tween | null = null;

    const waitFrames = (count: number) =>
      new Promise<void>((resolve) => {
        let left = count;
        const step = () => {
          if (cancelled || left <= 0) {
            resolve();
            return;
          }
          left -= 1;
          window.requestAnimationFrame(step);
        };
        window.requestAnimationFrame(step);
      });

    const runFallback = () => {
      if (cancelled) return;
      const fbTl = gsap.timeline({
        onComplete: () => {
          if (!cancelled) onCompleteRef.current();
        },
      });
      fbTl
        .call(() => onHandoffRef.current(), [], 0.12)
        .to(root, { opacity: 0, duration: 0.36, ease: 'power2.inOut' }, 0.14);
      cleanupWebGL = () => fbTl.kill();
    };

    const bootWebGLScene = () => {
      if (cancelled) return;

      let renderer: THREE.WebGLRenderer;
      try {
        renderer = new THREE.WebGLRenderer({
          canvas,
          antialias: true,
          alpha: false,
          powerPreference: 'high-performance',
        });
      } catch {
        runFallback();
        return;
      }

      const geometries: THREE.BufferGeometry[] = [];
      const materials: THREE.Material[] = [];
      const trackGeo = <T extends THREE.BufferGeometry>(g: T): T => {
        geometries.push(g);
        return g;
      };
      const trackMat = <T extends THREE.Material>(m: T): T => {
        materials.push(m);
        return m;
      };

      const getViewportScale = (w: number, h: number) => {
        const aspect = w / Math.max(1, h);
        if (aspect < 1) return Math.min(3.4, 1.55 / aspect);
        if (aspect < 1.48) return 1.48 / aspect;
        return 1;
      };

      const initW = window.innerWidth;
      const initH = Math.max(1, window.innerHeight);
      let vpScale = getViewportScale(initW, initH);

      const cpuCores = typeof navigator !== 'undefined' ? navigator.hardwareConcurrency || 8 : 8;
      const isLowPower = initW < 768 || cpuCores <= 4;
      // Cap DPR at 1.25 on desktop / 1.0 on low-power devices so fragment fill stays comfortably under 16.6ms.
      const initialDpr = Math.min(window.devicePixelRatio || 1, isLowPower ? 1.0 : 1.25);

      renderer.setPixelRatio(initialDpr);
      renderer.setSize(initW, initH, false);
      renderer.setClearColor(0x050505, 1.0);
      renderer.toneMapping = THREE.ACESFilmicToneMapping;
      renderer.toneMappingExposure = 1.24;
      renderer.shadowMap.enabled = false;

      const scene = new THREE.Scene();
      const fog = new THREE.FogExp2(0x050505, 0.04 / Math.sqrt(vpScale));
      scene.fog = fog;

      // Shared Horological Obsidian Studio horizon backdrop.
      const horizonGeo = trackGeo(new THREE.PlaneGeometry(2, 2));
      const horizonMat = trackMat(createStudioHorizonMaterial());
      const horizonMesh = new THREE.Mesh(horizonGeo, horizonMat);
      horizonMesh.frustumCulled = false;
      horizonMesh.renderOrder = -10;
      scene.add(horizonMesh);

      const envRT = createStudioEnvironment(renderer);
      scene.environment = envRT.texture;

      const camera = new THREE.PerspectiveCamera(38, initW / initH, 0.1, 100);

      // Studio lighting rig matched to Welcome Intro.
      scene.add(new THREE.AmbientLight(0xffffff, 0.32));

      const keyLight = new THREE.DirectionalLight(0xfff8f2, 2.9);
      keyLight.position.set(2.8, 9.2, 7.6);
      scene.add(keyLight);

      const steelFill = new THREE.DirectionalLight(0xc2d6f0, 1.18);
      steelFill.position.set(-7, 4.5, 5);
      scene.add(steelFill);

      const crimsonKicker = new THREE.DirectionalLight(0xe61416, 2.05);
      crimsonKicker.position.set(4.5, -2.5, -6);
      scene.add(crimsonKicker);

      const emberLight = new THREE.PointLight(0xf0640d, 14.5, 9.8, 1.8);
      emberLight.position.set(-4.2, 1.6, 2.2);
      scene.add(emberLight);

      // Brushed obsidian studio deck beneath Act 1 pillars; hides once lowered in Act 2 to save fragment fill.
      const floorGeo = trackGeo(new THREE.PlaneGeometry(54, 54));
      const floorMat = trackMat(createObsidianFloorMaterial(false));
      const floorMesh = new THREE.Mesh(floorGeo, floorMat);
      floorMesh.rotation.x = -Math.PI / 2;
      floorMesh.position.y = -0.36;
      floorMesh.renderOrder = 1;
      scene.add(floorMesh);

      const particles = createEmberParticles(isLowPower ? 36 : 84);
      trackGeo(particles.geometry);
      trackMat(particles.material);
      particles.material.uniforms.uPixelRatio.value = initialDpr;
      particles.points.renderOrder = 6;
      scene.add(particles.points);

      // Shared PBR metallic studio materials.
      const matPlatinumFront = trackMat(
        new THREE.MeshStandardMaterial({
          color: 0xf4f4f4,
          metalness: 0.32,
          roughness: 0.16,
          envMapIntensity: 1.4,
        })
      );
      const matGunmetalSide = trackMat(
        new THREE.MeshStandardMaterial({
          color: 0x1d1b1a,
          metalness: 0.94,
          roughness: 0.18,
          envMapIntensity: 1.7,
        })
      );
      const matEmberFront = trackMat(
        new THREE.MeshStandardMaterial({
          color: 0xf0640d,
          emissive: 0x5c1800,
          emissiveIntensity: 0.5,
          metalness: 0.5,
          roughness: 0.18,
          envMapIntensity: 1.5,
        })
      );
      const matEmberSide = trackMat(
        new THREE.MeshStandardMaterial({
          color: 0x6b2005,
          emissive: 0x2a0900,
          emissiveIntensity: 0.35,
          metalness: 0.9,
          roughness: 0.18,
          envMapIntensity: 1.55,
        })
      );
      const matRingSteel = trackMat(
        new THREE.MeshStandardMaterial({
          color: 0x262426,
          metalness: 0.96,
          roughness: 0.15,
          envMapIntensity: 1.8,
        })
      );
      const matRingEmber = trackMat(
        new THREE.MeshStandardMaterial({
          color: 0xf0640d,
          emissive: 0xd94b04,
          emissiveIntensity: 0.85,
          metalness: 0.78,
          roughness: 0.16,
          envMapIntensity: 1.6,
        })
      );

      // Two instanced PBR buckets (obsidian base tiers 0-1, molten ember tiers 2-4) with per-instance color.
      const pillarMaterials = [
        trackMat(
          new THREE.MeshStandardMaterial({
            color: 0xffffff,
            metalness: 0.86,
            roughness: 0.24,
            envMapIntensity: 1.35,
          })
        ),
        trackMat(
          new THREE.MeshStandardMaterial({
            color: 0xffffff,
            emissive: 0x8a2803,
            emissiveIntensity: 0.68,
            metalness: 0.56,
            roughness: 0.18,
            envMapIntensity: 1.58,
          })
        ),
      ];

      const tierInstanceColors = [
        new THREE.Color(0x1b1b22),
        new THREE.Color(0x5c3018),
        new THREE.Color(0x9e3b0b),
        new THREE.Color(0xe35a0b),
        new THREE.Color(0xff842b),
      ];

      // --- SCULPTURE 1: Volumetric 5x11 Live Contribution Monolith Matrix ---
      const rawTiers = tiersRef.current;
      const hasLiveTiers =
        Array.isArray(rawTiers) &&
        rawTiers.length === MATRIX_ROWS * MATRIX_COLS &&
        rawTiers.some((v) => v > 0);
      const resolvedTiers = hasLiveTiers
        ? rawTiers.map((v) => Math.min(4, Math.max(0, Math.round(v))))
        : MATRIX_TIERS;

      const matrixGroup = new THREE.Group();
      scene.add(matrixGroup);

      const sqShape = new THREE.Shape();
      const s = 0.15;
      const r = 0.032;
      sqShape.moveTo(-s + r, -s);
      sqShape.lineTo(s - r, -s);
      sqShape.quadraticCurveTo(s, -s, s, -s + r);
      sqShape.lineTo(s, s - r);
      sqShape.quadraticCurveTo(s, s, s - r, s);
      sqShape.lineTo(-s + r, s);
      sqShape.quadraticCurveTo(-s, s, -s, s - r);
      sqShape.lineTo(-s, -s + r);
      sqShape.quadraticCurveTo(-s, -s, -s + r, -s);

      const pillarGeo = trackGeo(
        new THREE.ExtrudeGeometry(sqShape, {
          depth: 1,
          bevelEnabled: true,
          bevelThickness: 0.025,
          bevelSize: 0.02,
          bevelSegments: 1,
          curveSegments: 2,
        })
      );
      pillarGeo.rotateX(-Math.PI / 2);

      interface PillarSpec {
        bucket: number;
        instanceIndex: number;
        baseX: number;
        baseZ: number;
        outX: number;
        outY: number;
        outZ: number;
        targetH: number;
        waveRatio: number;
        rotZEnd: number;
      }

      const bucketCounts = [0, 0];
      for (let i = 0; i < MATRIX_ROWS * MATRIX_COLS; i++) {
        const tier = resolvedTiers[i] ?? 0;
        bucketCounts[tier >= 2 ? 1 : 0]++;
      }

      const instancedPillars = bucketCounts.map((count, bucket) => {
        const im = new THREE.InstancedMesh(pillarGeo, pillarMaterials[bucket], Math.max(1, count));
        im.count = count;
        im.visible = count > 0;
        im.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
        im.frustumCulled = false;
        matrixGroup.add(im);
        return im;
      });

      const bucketCursors = [0, 0];
      const pillars: PillarSpec[] = [];
      const spacing = 0.44;
      const halfCols = (MATRIX_COLS - 1) / 2;
      const halfRows = (MATRIX_ROWS - 1) / 2;

      for (let row = 0; row < MATRIX_ROWS; row++) {
        for (let col = 0; col < MATRIX_COLS; col++) {
          const idx = row * MATRIX_COLS + col;
          const tier = resolvedTiers[idx] ?? 0;
          const bucket = tier >= 2 ? 1 : 0;
          const instanceIndex = bucketCursors[bucket]++;
          instancedPillars[bucket].setColorAt(instanceIndex, tierInstanceColors[tier]);

          const baseX = (col - halfCols) * spacing;
          const baseZ = (row - halfRows) * spacing;
          const targetH = 0.24 + tier * 0.27 + (tier === 0 ? (idx % 3) * 0.024 : 0);
          const dirX = baseX === 0 ? (col % 2 === 0 ? 1 : -1) : Math.sign(baseX);
          const waveRatio = (col + row) / (MATRIX_COLS + MATRIX_ROWS - 2);

          pillars.push({
            bucket,
            instanceIndex,
            baseX,
            baseZ,
            outX: baseX * 1.55 + dirX * 1.35,
            outY: (row - halfRows) * 0.6,
            outZ: -2.65 - (tier % 3) * 0.45,
            targetH,
            waveRatio,
            rotZEnd: (waveRatio - 0.5) * 0.4,
          });
        }
      }

      for (let b = 0; b < instancedPillars.length; b++) {
        if (instancedPillars[b].instanceColor) {
          instancedPillars[b].instanceColor!.needsUpdate = true;
        }
      }

      // Single scalar-driven matrix update replaces 165 individual GSAP pillar tweens for locked 60fps JS frames.
      const pillarState = {
        rise: 0,
        part: 0,
      };
      let lastRise = -1;
      let lastPart = -1;
      const dummyObj = new THREE.Object3D();

      const syncInstancedPillars = () => {
        if (
          Math.abs(pillarState.rise - lastRise) < 0.0002 &&
          Math.abs(pillarState.part - lastPart) < 0.0002
        ) {
          return;
        }
        lastRise = pillarState.rise;
        lastPart = pillarState.part;

        for (let i = 0; i < pillars.length; i++) {
          const p = pillars[i];
          const riseLocal = THREE.MathUtils.clamp((pillarState.rise - p.waveRatio * 0.52) / 0.48, 0, 1);
          const riseEased = easeOutExpo(riseLocal);

          const partLocal = THREE.MathUtils.clamp((pillarState.part - p.waveRatio * 0.24) / 0.76, 0, 1);
          const partEased = easeInOutCubic(partLocal);

          const px = p.baseX + (p.outX - p.baseX) * partEased;
          const py = -0.35 + (p.outY + 0.35) * partEased;
          const pz = p.baseZ + (p.outZ - p.baseZ) * partEased;

          const rx = (Math.PI / 2) * partEased;
          const rz = p.rotZEnd * partEased;

          const sx = 1 + (0.62 - 1) * partEased;
          const baseScaleY = Math.max(0.001, p.targetH * riseEased);
          const sy = baseScaleY * (1 - 0.55 * partEased);

          dummyObj.position.set(px, py, pz);
          dummyObj.rotation.set(rx, 0, rz);
          dummyObj.scale.set(sx, sy, sx);
          dummyObj.updateMatrix();
          instancedPillars[p.bucket].setMatrixAt(p.instanceIndex, dummyObj.matrix);
        }

        for (let b = 0; b < instancedPillars.length; b++) {
          if (bucketCounts[b] > 0) {
            instancedPillars[b].instanceMatrix.needsUpdate = true;
          }
        }
      };
      syncInstancedPillars();

      // --- SCULPTURE 2: Dual Precision-Machined Architectural Astrolabe Rings ---
      const outerRingGroup = new THREE.Group();
      const innerRingGroup = new THREE.Group();
      scene.add(outerRingGroup);
      scene.add(innerRingGroup);

      const outerTorusGeo = trackGeo(new THREE.TorusGeometry(2.85, 0.034, 10, 52));
      const outerArcGeo = trackGeo(new THREE.TorusGeometry(2.85, 0.044, 10, 30, Math.PI * 0.36));
      outerRingGroup.add(
        new THREE.Mesh(outerTorusGeo, matRingSteel),
        new THREE.Mesh(outerArcGeo, matRingEmber)
      );
      outerRingGroup.scale.setScalar(0.35);
      outerRingGroup.rotation.set(Math.PI / 2.2, -0.45, 0.2);

      const innerTorusGeo = trackGeo(new THREE.TorusGeometry(2.1, 0.022, 10, 44));
      const innerArcGeo = trackGeo(new THREE.TorusGeometry(2.1, 0.032, 10, 24, Math.PI * 0.28));
      innerRingGroup.add(
        new THREE.Mesh(innerTorusGeo, matRingSteel),
        new THREE.Mesh(innerArcGeo, matRingEmber)
      );
      innerRingGroup.scale.setScalar(0.25);
      innerRingGroup.rotation.set(-Math.PI / 2.6, 0.6, -0.5);

      // --- SCULPTURE 3: Two-Tier Extruded 3D "MY GITHUB" / "ACTIVITY" Typography ---
      const font = getCachedHostGrotesk3DFont();

      const titleGroup = new THREE.Group();
      titleGroup.visible = false;
      scene.add(titleGroup);

      interface LetterRig {
        group: THREE.Group;
        homeX: number;
        homeY: number;
      }

      const build3DLine = (
        text: string,
        size: number,
        depth: number,
        bevelT: number,
        bevelS: number,
        letterGap: number,
        yOffset: number,
        frontMat: THREE.Material,
        sideMat: THREE.Material
      ): LetterRig[] => {
        const chars = Array.from(text);
        const items: Array<{ geo: THREE.BufferGeometry | null; w: number }> = [];
        const charGeoCache = new Map<string, { geo: THREE.BufferGeometry; w: number }>();

        for (const ch of chars) {
          if (ch === ' ') {
            items.push({ geo: null, w: size * 0.34 });
            continue;
          }
          let cached = charGeoCache.get(ch);
          if (!cached) {
            const g = trackGeo(
              new TextGeometry(ch, {
                font,
                size,
                depth,
                curveSegments: isLowPower ? 2 : 3,
                bevelEnabled: true,
                bevelThickness: bevelT,
                bevelSize: bevelS,
                bevelSegments: 1,
              })
            );
            g.computeBoundingBox();
            const bb = g.boundingBox!;
            const w = bb.max.x - bb.min.x;
            const h = bb.max.y - bb.min.y;
            g.translate(-bb.min.x - w / 2, -bb.min.y - h / 2, -depth / 2);
            cached = { geo: g, w };
            charGeoCache.set(ch, cached);
          }
          items.push({ geo: cached.geo, w: cached.w });
        }

        const totalW =
          items.reduce((acc, it) => acc + it.w, 0) + letterGap * Math.max(0, items.length - 1);
        let cursorX = -totalW / 2;
        const rigs: LetterRig[] = [];

        for (const it of items) {
          const cx = cursorX + it.w / 2;
          cursorX += it.w + letterGap;
          if (!it.geo) continue;

          const holder = new THREE.Group();
          holder.position.set(cx, yOffset, -1.65);
          holder.rotation.set(0.32, -0.58, 0);
          holder.scale.setScalar(0.001);
          holder.add(new THREE.Mesh(it.geo, [frontMat, sideMat]));
          titleGroup.add(holder);

          rigs.push({ group: holder, homeX: cx, homeY: yOffset });
        }
        return rigs;
      };

      const topRigs = build3DLine(
        LINE_TOP,
        0.72,
        0.26,
        0.028,
        0.017,
        0.068,
        0.56,
        matPlatinumFront,
        matGunmetalSide
      );
      const bottomRigs = build3DLine(
        LINE_BOTTOM,
        0.86,
        0.32,
        0.032,
        0.02,
        0.082,
        -0.46,
        matEmberFront,
        matEmberSide
      );

      const barGeo = trackGeo(new THREE.BoxGeometry(5.1, 0.016, 0.04));
      const barMesh = new THREE.Mesh(barGeo, matRingEmber);
      barMesh.position.set(0, 0.06, -0.15);
      barMesh.scale.x = 0.0001;
      titleGroup.add(barMesh);

      // Continuous C1 Catmull-Rom Steadicam camera path (zero stop/corner hitches between Act 1, Act 2, and Act 3).
      const camPosCurve = new THREE.CatmullRomCurve3(
        [
          new THREE.Vector3(-3.35, 4.2, 7.15),
          new THREE.Vector3(-1.45, 0.62, 6.2),
          new THREE.Vector3(0.45, 0.24, 5.75),
          new THREE.Vector3(1.18, 0.16, 5.42),
          new THREE.Vector3(0.0, 0.06, 2.35),
        ],
        false,
        'centripetal'
      );

      const camLookCurve = new THREE.CatmullRomCurve3(
        [
          new THREE.Vector3(0, 0.14, 0),
          new THREE.Vector3(0, 0.1, 0),
          new THREE.Vector3(0, 0.06, 0),
          new THREE.Vector3(0, 0.06, 0),
          new THREE.Vector3(0, 0.06, -0.6),
        ],
        false,
        'centripetal'
      );

      // Pre-compile all shaders behind the solid #050505 curtain before motion starts.
      titleGroup.visible = true;
      const initPos = camPosCurve.getPoint(0);
      const initLook = camLookCurve.getPoint(0);
      camera.position.copy(initPos);
      camera.lookAt(initLook);
      renderer.compile(scene, camera);
      renderer.render(scene, camera);
      titleGroup.visible = false;

      const camProxy = {
        s: 0,
        fov: 38,
      };

      const fxState = {
        horizonGlow: 0.5,
        floorEmber: 0.56,
        floorPortalGlow: 0.0,
        particleOpacity: 0.0,
        particleWarp: 0.0,
      };

      gsap.set(canvas, { opacity: 1, scale: 1 });
      gsap.set(captionRef.current, { autoAlpha: 0, y: 10 });

      let stopRenderLoop = false;
      let firstFrameRendered = false;

      // --- LOCKED 60FPS 4.15-SECOND UNHURRIED CINEMA TIMELINE (runs after /activity is mounted) ---
      const tl = gsap.timeline({
        paused: true,
        onComplete: () => {
          stopRenderLoop = true;
          onCompleteRef.current();
        },
      });

      // Lift obsidian curtain smoothly right as WebGL frame 1 is live, then remove from compositor layer tree.
      tl.to(
        veil,
        {
          opacity: 0,
          duration: 0.28,
          ease: 'power2.out',
          onComplete: () => {
            veil.style.display = 'none';
          },
        },
        0
      );

      // Continuous uninterrupted Steadicam sweep across all 3 acts with unhurried Act 2 hero dwell.
      tl.to(camProxy, { s: 0.34, duration: 1.36, ease: 'power2.inOut' }, 0.04)
        .to(camProxy, { s: 0.78, duration: 1.66, ease: 'sine.inOut' }, 1.4)
        .to(camProxy, { s: 1.0, fov: 45, duration: 1.05, ease: 'power2.inOut' }, 3.06);

      // ACT 1 (0.06s -> 1.38s): Live 5x11 Contribution Monoliths Wave Up + Dual Astrolabe Unfold
      tl.to(pillarState, { rise: 1, duration: 1.24, ease: 'none' }, 0.06)
        .to(outerRingGroup.scale, { x: 1, y: 1, z: 1, duration: 1.22, ease: 'expo.out' }, 0.05)
        .to(
          outerRingGroup.rotation,
          { x: 0.34, y: 0.52, z: 0.95, duration: 1.32, ease: 'power2.inOut' },
          0.05
        )
        .to(innerRingGroup.scale, { x: 1, y: 1, z: 1, duration: 1.18, ease: 'expo.out' }, 0.1)
        .to(
          innerRingGroup.rotation,
          { x: -0.28, y: -0.65, z: 0.72, duration: 1.32, ease: 'power2.inOut' },
          0.1
        )
        .to(emberLight.position, { x: 4.2, y: 0.95, z: 2.0, duration: 1.28, ease: 'sine.inOut' }, 0.08)
        .to(
          fxState,
          {
            particleOpacity: 0.72,
            horizonGlow: 0.64,
            floorEmber: 0.68,
            duration: 0.96,
            ease: 'sine.out',
          },
          0.08
        );

      // ACT 2 (1.34s -> 3.02s): Pillars Part Radially + Sculpted 3D "MY GITHUB / ACTIVITY" Orbital Showcase
      const revealAt = 1.34;

      tl.call(
        () => {
          titleGroup.visible = true;
        },
        [],
        revealAt
      );

      tl.to(pillarState, { part: 1, duration: 1.14, ease: 'none' }, revealAt - 0.06)
        .to(floorMesh.position, { y: -1.65, duration: 0.88, ease: 'power3.inOut' }, revealAt)
        .to(
          fxState,
          {
            horizonGlow: 0.82,
            floorPortalGlow: 0.42,
            particleOpacity: 0.86,
            duration: 1.05,
            ease: 'sine.inOut',
          },
          revealAt
        )
        // Keep both astrolabe rings behind titleGroup (z <= -1.2) so steel rims frame the 3D typography cleanly.
        .to(outerRingGroup.scale, { x: 1.32, y: 1.32, z: 1.32, duration: 1.48, ease: 'power2.out' }, revealAt)
        .to(outerRingGroup.position, { z: -2.45, duration: 1.36, ease: 'power2.out' }, revealAt)
        .to(
          outerRingGroup.rotation,
          { x: 0.16, y: 0.34, z: 1.55, duration: 1.66, ease: 'sine.inOut' },
          revealAt
        )
        .to(innerRingGroup.scale, { x: 1.24, y: 1.24, z: 1.24, duration: 1.48, ease: 'power2.out' }, revealAt)
        .to(innerRingGroup.position, { z: -2.15, duration: 1.36, ease: 'power2.out' }, revealAt)
        .to(
          innerRingGroup.rotation,
          { x: -0.18, y: -0.38, z: 1.1, duration: 1.66, ease: 'sine.inOut' },
          revealAt
        );

      topRigs.forEach((rig, i) => {
        const tAt = revealAt + 0.08 + i * 0.036;
        tl.to(rig.group.position, { z: 0, duration: 0.62, ease: 'expo.out' }, tAt)
          .to(rig.group.rotation, { x: 0, y: 0, duration: 0.66, ease: 'expo.out' }, tAt)
          .to(rig.group.scale, { x: 1, y: 1, z: 1, duration: 0.54, ease: 'back.out(1.18)' }, tAt);
      });

      tl.to(barMesh.scale, { x: 1, duration: 0.68, ease: 'expo.out' }, revealAt + 0.26);

      bottomRigs.forEach((rig, i) => {
        const tAt = revealAt + 0.28 + i * 0.038;
        tl.to(rig.group.position, { z: 0, duration: 0.66, ease: 'expo.out' }, tAt)
          .to(rig.group.rotation, { x: 0, y: 0, duration: 0.68, ease: 'expo.out' }, tAt)
          .to(rig.group.scale, { x: 1, y: 1, z: 1, duration: 0.56, ease: 'back.out(1.2)' }, tAt);
      });

      tl.to(
        emberLight.position,
        { x: -4.2, y: 0.35, z: 2.15, duration: 1.56, ease: 'sine.inOut' },
        revealAt + 0.14
      ).to(captionRef.current, { autoAlpha: 1, y: 0, duration: 0.4, ease: 'power3.out' }, revealAt + 0.44);

      // ACT 3 (3.02s -> 4.15s): Gentle parting + velvety 1.05s full-frame GPU cross-dissolve into pre-staged /activity
      const exitAt = 3.02;
      const dissolveStartAt = 3.06;
      const handoffAt = 3.12;

      // Part MY GITHUB upward and ACTIVITY downward smoothly while the camera glides forward into /activity.
      topRigs.forEach((rig) => {
        tl.to(
          rig.group.position,
          { y: rig.homeY + 0.36, z: 0.72, duration: 0.94, ease: 'power2.inOut' },
          exitAt
        );
      });
      bottomRigs.forEach((rig) => {
        tl.to(
          rig.group.position,
          { y: rig.homeY - 0.36, z: 0.72, duration: 0.94, ease: 'power2.inOut' },
          exitAt
        );
      });

      tl.to(captionRef.current, { autoAlpha: 0, y: 6, duration: 0.28, ease: 'power2.out' }, exitAt)
        .to(barMesh.scale, { x: 0.0001, duration: 0.52, ease: 'power2.inOut' }, exitAt)
        .to(
          fxState,
          {
            particleWarp: 0.72,
            horizonGlow: 0.28,
            floorEmber: 0.06,
            duration: 0.92,
            ease: 'power2.inOut',
          },
          exitAt
        )
        .to(emberLight, { intensity: 4, duration: 0.78, ease: 'sine.inOut' }, exitAt + 0.02)
        .to(
          canvas,
          {
            opacity: 0,
            scale: 1.055,
            duration: 1.04,
            ease: 'sine.inOut',
            force3D: true,
          },
          dissolveStartAt
        )
        .call(() => onHandoffRef.current(), [], handoffAt)
        .call(
          () => {
            stopRenderLoop = true;
            canvas.style.visibility = 'hidden';
          },
          [],
          TRANSITION_DURATION - 0.04
        )
        .set({}, {}, TRANSITION_DURATION);

      // --- Steadicam 60fps Render Loop ---
      let rafId = 0;
      let startRafId = 0;
      let lastTime = performance.now();
      let elapsed = 0;
      const targetPos = new THREE.Vector3();
      const targetLook = new THREE.Vector3();
      const smoothPos = initPos.clone();
      const smoothLook = initLook.clone();
      let smoothFov = 38;

      const renderFrame = (now: number) => {
        if (stopRenderLoop || cancelled) return;
        const dt = Math.min(Math.max((now - lastTime) / 1000, 0.001), 0.05);
        lastTime = now;
        elapsed += dt;

        syncInstancedPillars();

        // Skip shading the distant obsidian deck once it has dropped below the viewport in Act 2.
        floorMesh.visible = floorMesh.position.y > -1.52;
        if (floorMesh.visible) {
          floorMat.uniforms.uEmberPos.value.copy(emberLight.position);
          floorMat.uniforms.uEmberStrength.value = fxState.floorEmber;
          floorMat.uniforms.uPortalGlow.value = fxState.floorPortalGlow;
        }

        horizonMat.uniforms.uTime.value = elapsed;
        horizonMat.uniforms.uGlow.value = fxState.horizonGlow;
        horizonMat.uniforms.uAccentX.value = THREE.MathUtils.clamp(
          emberLight.position.x / 5.0,
          -1,
          1
        );

        particles.material.uniforms.uTime.value = elapsed;
        particles.material.uniforms.uOpacity.value = fxState.particleOpacity;
        particles.material.uniforms.uWarp.value = fxState.particleWarp;

        const sClamped = THREE.MathUtils.clamp(camProxy.s, 0, 1);
        camPosCurve.getPoint(sClamped, targetPos);
        camLookCurve.getPoint(sClamped, targetLook);

        if (!firstFrameRendered) {
          smoothPos.copy(targetPos);
          smoothLook.copy(targetLook);
          smoothFov = camProxy.fov;
        } else {
          const factor = 1 - Math.exp(-14.0 * dt);
          smoothPos.lerp(targetPos, factor);
          smoothLook.lerp(targetLook, factor);
          smoothFov += (camProxy.fov - smoothFov) * factor;
        }

        const camX = smoothPos.x * Math.min(1.5, 1 + (vpScale - 1) * 0.25);
        const camY =
          smoothLook.y +
          (smoothPos.y - smoothLook.y) * Math.min(1.9, 1 + (vpScale - 1) * 0.4);
        camera.position.set(camX, camY, smoothPos.z * vpScale);
        if (Math.abs(camera.fov - smoothFov) > 0.02) {
          camera.fov = smoothFov;
          camera.updateProjectionMatrix();
        }
        camera.lookAt(smoothLook.x, smoothLook.y, smoothLook.z);

        renderer.render(scene, camera);

        if (!firstFrameRendered) {
          firstFrameRendered = true;
          root.setAttribute('data-gh-3d-started', 'true');
          startRafId = window.requestAnimationFrame(() => {
            if (!stopRenderLoop && !cancelled) {
              lastTime = performance.now();
              tl.play(0);
            }
          });
        }
        rafId = window.requestAnimationFrame(renderFrame);
      };
      rafId = window.requestAnimationFrame(renderFrame);

      const onResize = () => {
        const w = window.innerWidth;
        const h = Math.max(1, window.innerHeight);
        vpScale = getViewportScale(w, h);
        const lowPowerNow = w < 768 || cpuCores <= 4;
        const dpr = Math.min(window.devicePixelRatio || 1, lowPowerNow ? 1.0 : 1.25);
        fog.density = 0.04 / Math.sqrt(vpScale);
        camera.aspect = w / h;
        camera.updateProjectionMatrix();
        renderer.setPixelRatio(dpr);
        renderer.setSize(w, h, false);
        particles.material.uniforms.uPixelRatio.value = dpr;
      };
      window.addEventListener('resize', onResize);

      cleanupWebGL = () => {
        stopRenderLoop = true;
        window.cancelAnimationFrame(rafId);
        window.cancelAnimationFrame(startRafId);
        window.removeEventListener('resize', onResize);
        tl.kill();
        geometries.forEach((g) => g.dispose());
        materials.forEach((m) => m.dispose());
        instancedPillars.forEach((im) => im.dispose());
        envRT.dispose();
        renderer.dispose();
      };
    };

    // Stage A: Fade opaque obsidian veil in (160ms, zero WebGL load) -> commit /activity route off-screen ->
    // wait 2 frames for React hydration -> boot 3D scene completely uninterrupted at locked 60fps.
    gsap.set(root, { opacity: 0 });
    gsap.set(veil, { opacity: 1 });
    coverTween = gsap.to(root, {
      opacity: 1,
      duration: 0.16,
      ease: 'power2.out',
      onComplete: () => {
        if (cancelled) return;
        void Promise.resolve(onCoveredRef.current()).then(async () => {
          if (cancelled) return;
          await waitFrames(2);
          if (cancelled) return;
          bootWebGLScene();
        });
      },
    });

    return () => {
      cancelled = true;
      coverTween?.kill();
      cleanupWebGL?.();
    };
  }, []);

  return (
    <div
      ref={rootRef}
      data-gh-transition="3d"
      aria-hidden="true"
      style={{ opacity: 0 }}
      className="pointer-events-none fixed inset-0 z-[9999] h-[100dvh] select-none overflow-hidden"
    >
      <canvas
        ref={canvasRef}
        className="relative z-10 block h-full w-full will-change-[transform,opacity]"
      />

      {/* Opaque obsidian shutter covers route swap & shader precompile before 3D motion begins */}
      <div
        ref={veilRef}
        className="pointer-events-none absolute inset-0 z-15 bg-[#050505] will-change-[opacity]"
      />

      {/* Restrained single-line signature */}
      <div className="pointer-events-none absolute inset-x-0 bottom-[max(2.5rem,env(safe-area-inset-bottom))] z-20 flex justify-center px-6 sm:bottom-12">
        <div
          ref={captionRef}
          className="font-mono text-xs tracking-[0.2em] text-white/65 opacity-0 sm:text-sm"
        >
          <span className="text-[#F0640D]">github.com/</span>
          <span className="text-white/90">Sutannn13</span>
        </div>
      </div>
    </div>
  );
}
