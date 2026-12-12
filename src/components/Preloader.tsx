'use client';

import React, { useCallback, useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { TextGeometry } from 'three/examples/jsm/geometries/TextGeometry.js';
import { SVGLoader } from 'three/examples/jsm/loaders/SVGLoader.js';
import gsap from 'gsap';
import { useLenis } from 'lenis/react';
import { getCachedHostGrotesk3DFont } from '@/lib/hostGrotesk3dFont';
import {
  createContactGlowMaterial,
  createEmberParticles,
  createEmberRailMaterial,
  createObsidianFloorMaterial,
  createOpticalIrisMaterial,
  createPortalHaloMaterial,
  createShockwaveMaterial,
  createStudioHorizonMaterial,
} from '@/lib/preloaderShaders';

const WORDMARK = 'SUTANNN13';
const ACCENT_FROM = 7;
const WELCOME_WORD = 'WELCOME';
const INTRO_DURATION = 6.85;

const GITHUB_SVG = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24"><path d="M12 0c-6.626 0-12 5.373-12 12 0 5.302 3.438 9.8 8.207 11.387.599.111.793-.261.793-.577v-2.234c-3.338.726-4.033-1.416-4.033-1.416-.546-1.387-1.333-1.756-1.333-1.756-1.089-.745.083-.729.083-.729 1.205.084 1.839 1.237 1.839 1.237 1.07 1.834 2.807 1.304 3.492.997.107-.775.418-1.305.762-1.604-2.665-.305-5.467-1.334-5.467-5.931 0-1.311.469-2.381 1.236-3.221-.124-.303-.535-1.524.117-3.176 0 0 1.008-.322 3.301 1.23.957-.266 1.983-.399 3.003-.404 1.02.005 2.047.138 3.006.404 2.291-1.552 3.297-1.23 3.297-1.23.653 1.653.242 2.874.118 3.176.77.84 1.235 1.911 1.235 3.221 0 4.609-2.807 5.624-5.479 5.921.43.372.823 1.102.823 2.222v3.293c0 .319.192.694.801.576 4.765-1.589 8.199-6.086 8.199-11.386 0-6.627-5.373-12-12-12z"/></svg>`;

export type PreloaderHandoffMode = 'portal' | 'quick' | 'reduced';

interface PreloaderProps {
  onComplete?: () => void;
}

// Resets on full browser reload so the 3D welcome replays, while skipping on client-side route return.
let hasPlayedOnce = false;

// Fritsch-Carlson monotonic cubic Hermite evaluator so camera progress u(t) has continuous positive velocity with zero dead stops.
function createMonotonicEvaluator(times: readonly number[], values: readonly number[]) {
  const n = times.length;
  const h: number[] = new Array(n - 1);
  const d: number[] = new Array(n - 1);
  for (let i = 0; i < n - 1; i++) {
    h[i] = Math.max(1e-6, times[i + 1] - times[i]);
    d[i] = (values[i + 1] - values[i]) / h[i];
  }

  const m: number[] = new Array(n);
  m[0] = d[0];
  m[n - 1] = d[n - 2];
  for (let i = 1; i < n - 1; i++) {
    if (d[i - 1] * d[i] <= 0) {
      m[i] = 0;
    } else {
      const w1 = 2 * h[i] + h[i - 1];
      const w2 = h[i] + 2 * h[i - 1];
      m[i] = (w1 + w2) / (w1 / d[i - 1] + w2 / d[i]);
    }
  }

  for (let i = 0; i < n - 1; i++) {
    if (Math.abs(d[i]) < 1e-8) {
      m[i] = 0;
      m[i + 1] = 0;
    } else {
      const alpha = m[i] / d[i];
      const beta = m[i + 1] / d[i];
      const mag = Math.hypot(alpha, beta);
      if (mag > 3) {
        const tau = 3 / mag;
        m[i] = tau * alpha * d[i];
        m[i + 1] = tau * beta * d[i];
      }
    }
  }

  return (t: number): number => {
    if (t <= times[0]) return values[0];
    if (t >= times[n - 1]) return values[n - 1];
    let idx = 0;
    for (let i = 0; i < n - 2; i++) {
      if (t >= times[i + 1]) idx = i + 1;
      else break;
    }
    const segH = h[idx];
    const s = (t - times[idx]) / segH;
    const s2 = s * s;
    const s3 = s2 * s;
    return (
      (2 * s3 - 3 * s2 + 1) * values[idx] +
      (s3 - 2 * s2 + s) * segH * m[idx] +
      (-2 * s3 + 3 * s2) * values[idx + 1] +
      (s3 - s2) * segH * m[idx + 1]
    );
  };
}

function createStudioEnvironment(renderer: THREE.WebGLRenderer): THREE.WebGLRenderTarget {
  const pmrem = new THREE.PMREMGenerator(renderer);
  const envScene = new THREE.Scene();
  envScene.background = new THREE.Color(0x040405);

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
    addSoftbox(0xffffff, 4.3, [0, 9.6, 3.4], [Math.PI / 2, 0, 0], [17, 3.4]),
    addSoftbox(0xd4e4f8, 2.2, [-9.6, 4.8, 4.6], [0, Math.PI / 2.35, 0], [6.8, 5.0]),
    addSoftbox(0xf0640d, 4.2, [9.4, 3.2, -1.0], [0, -Math.PI / 2.15, 0], [7.0, 4.0]),
    addSoftbox(0xff8438, 1.95, [0, 3.8, -12.2], [0, 0, 0], [11.5, 2.4]),
    addSoftbox(0xe2e8f0, 1.35, [0, 1.4, 11.2], [0, Math.PI, 0], [12.0, 1.4]),
    addSoftbox(0xb01205, 1.5, [0, -4.4, -8.4], [Math.PI / 5, 0, 0], [10.2, 2.0]),
  ];

  const envRT = pmrem.fromScene(envScene, 0.036);
  panelGeo.dispose();
  mats.forEach((m) => m.dispose());
  pmrem.dispose();
  return envRT;
}

export default function Preloader({ onComplete }: PreloaderProps) {
  const [skip] = useState(() => hasPlayedOnce);
  const [done, setDone] = useState(skip);
  const [showControls, setShowControls] = useState(false);

  const rootRef = useRef<HTMLDivElement | null>(null);
  const backdropRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const emberVeilRef = useRef<HTMLDivElement | null>(null);
  const captionOneRef = useRef<HTMLDivElement | null>(null);
  const captionTwoRef = useRef<HTMLDivElement | null>(null);
  const progressTrackRef = useRef<HTMLDivElement | null>(null);
  const progressFillRef = useRef<HTMLDivElement | null>(null);
  const skipBtnRef = useRef<HTMLButtonElement | null>(null);

  const lenis = useLenis();
  const lenisRef = useRef(lenis);
  const completeRef = useRef(onComplete);
  const handoffRef = useRef(skip);
  const unlockedRef = useRef(skip);
  const skipActionRef = useRef<(() => void) | null>(null);

  useEffect(() => {
    lenisRef.current = lenis;
    if (lenis && !unlockedRef.current && !hasPlayedOnce) {
      lenis.stop();
    }
  }, [lenis]);

  useEffect(() => {
    completeRef.current = onComplete;
  }, [onComplete]);

  const handleSkipClick = useCallback(() => {
    skipActionRef.current?.();
  }, []);

  useEffect(() => {
    const dispatchHandoff = (mode: PreloaderHandoffMode) => {
      if (handoffRef.current) return;
      handoffRef.current = true;
      window.dispatchEvent(new CustomEvent('preloader:handoff', { detail: { mode } }));
    };

    const dispatchComplete = (mode: PreloaderHandoffMode) => {
      dispatchHandoff(mode);
      if (unlockedRef.current) return;
      unlockedRef.current = true;
      hasPlayedOnce = true;
      window.dispatchEvent(new CustomEvent('preloader:complete', { detail: { mode } }));
      try {
        completeRef.current?.();
      } catch {
        // Keep scroll unlock resilient if an external callback throws.
      }
    };

    if (skip) {
      lenisRef.current?.start();
      const t = window.setTimeout(() => {
        dispatchComplete('quick');
        setDone(true);
      }, 0);
      return () => window.clearTimeout(t);
    }

    lenisRef.current?.stop();

    const prefersReducedMotion =
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    const runCalmFallback = () => {
      const ctx = gsap.context(() => {
        gsap.to(rootRef.current, {
          opacity: 0,
          duration: 0.28,
          delay: 0.12,
          ease: 'power2.out',
          onStart: () => {
            dispatchComplete('reduced');
            lenisRef.current?.start();
          },
          onComplete: () => setDone(true),
        });
      }, rootRef);
      return () => {
        ctx.revert();
        lenisRef.current?.start();
      };
    };

    if (prefersReducedMotion || !canvasRef.current) {
      return runCalmFallback();
    }

    let disposed = false;
    let skipped = false;
    let stopRenderLoop = false;
    let unmountTimer: number | undefined;
    let idleHandle: number | undefined;
    let initRafId = 0;
    let bootTimerId: number | undefined;
    let cleanupScene: (() => void) | null = null;
    let activeTimeline: gsap.core.Timeline | null = null;

    const scheduleDeferredDispose = (delayMs: number) => {
      if (unmountTimer !== undefined) window.clearTimeout(unmountTimer);
      unmountTimer = window.setTimeout(() => {
        const ric = (window as Window & {
          requestIdleCallback?: (cb: () => void, opts?: { timeout: number }) => number;
        }).requestIdleCallback;
        if (ric) {
          idleHandle = ric(() => setDone(true), { timeout: 600 });
        } else {
          setDone(true);
        }
      }, delayMs);
    };

    const triggerSkip = () => {
      if (skipped || unlockedRef.current) return;
      skipped = true;
      stopRenderLoop = true;
      window.cancelAnimationFrame(initRafId);
      if (bootTimerId !== undefined) window.clearTimeout(bootTimerId);
      setShowControls(false);
      activeTimeline?.kill();
      if (backdropRef.current) {
        backdropRef.current.style.display = 'none';
      }
      dispatchComplete('quick');
      lenisRef.current?.start();
      gsap.to(rootRef.current, {
        opacity: 0,
        duration: 0.24,
        ease: 'power2.out',
        force3D: true,
        onComplete: () => {
          if (rootRef.current) {
            rootRef.current.style.visibility = 'hidden';
          }
          scheduleDeferredDispose(650);
        },
      });
    };
    skipActionRef.current = triggerSkip;

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        triggerSkip();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    setShowControls(true);

    const bootWebGLScene = () => {
      if (disposed || skipped || !canvasRef.current) return;

      let renderer: THREE.WebGLRenderer;
      try {
        renderer = new THREE.WebGLRenderer({
          canvas: canvasRef.current,
          antialias: true,
          alpha: true,
          premultipliedAlpha: true,
          powerPreference: 'high-performance',
        });
      } catch {
        setShowControls(false);
        runCalmFallback();
        return;
      }

      const geometries: THREE.BufferGeometry[] = [];
      const materials: THREE.Material[] = [];
      const instancedMeshes: THREE.InstancedMesh[] = [];
      const trackGeo = <T extends THREE.BufferGeometry>(g: T): T => {
        geometries.push(g);
        return g;
      };
      const trackMat = <T extends THREE.Material>(m: T): T => {
        materials.push(m);
        return m;
      };
      const trackInstanced = <T extends THREE.InstancedMesh>(im: T): T => {
        instancedMeshes.push(im);
        return im;
      };

      const getViewportScale = (w: number, h: number) => {
        const aspect = w / Math.max(1, h);
        if (aspect < 1) return Math.min(4.1, 1.68 / aspect);
        if (aspect < 1.56) return 1.58 / aspect;
        return 1;
      };

      const initW = window.innerWidth;
      const initH = Math.max(1, window.innerHeight);
      let vpScale = getViewportScale(initW, initH);

      const cpuCores = typeof navigator !== 'undefined' ? navigator.hardwareConcurrency || 8 : 8;
      const isLowPower = initW < 768 || cpuCores <= 4;
      const enableReflection = !isLowPower;
      const pixelRatio = Math.min(window.devicePixelRatio || 1, isLowPower ? 1.25 : 1.5);

      renderer.setPixelRatio(pixelRatio);
      renderer.setSize(initW, initH, false);
      renderer.setClearColor(0x050505, 1.0);
      renderer.toneMapping = THREE.ACESFilmicToneMapping;
      renderer.toneMappingExposure = 1.24;
      renderer.shadowMap.enabled = false;
      renderer.localClippingEnabled = true;

      const scene = new THREE.Scene();
      const fog = new THREE.Fog(0x050505, 12.5 * vpScale, 12.5 * vpScale + 24);
      scene.fog = fog;

      // Subtle Horological Obsidian Studio horizon backdrop (replaces flat black upper void).
      const horizonGeo = trackGeo(new THREE.PlaneGeometry(2, 2));
      const horizonMat = trackMat(createStudioHorizonMaterial());
      const horizonMesh = new THREE.Mesh(horizonGeo, horizonMat);
      horizonMesh.frustumCulled = false;
      horizonMesh.renderOrder = -10;
      scene.add(horizonMesh);

      const envRT = createStudioEnvironment(renderer);
      scene.environment = envRT.texture;

      const camera = new THREE.PerspectiveCamera(38, initW / initH, 0.1, 120);

      const clipAbove = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0.002);
      const clipBelow = new THREE.Plane(new THREE.Vector3(0, -1, 0), 0.002);

      const ambient = new THREE.AmbientLight(0xffffff, 0.32);
      scene.add(ambient);

      const keyLight = new THREE.DirectionalLight(0xfff8f2, 2.85);
      keyLight.position.set(3.6, 8.9, 7.6);
      scene.add(keyLight);

      const rimBackLight = new THREE.DirectionalLight(0xff6b1a, 2.55);
      rimBackLight.position.set(-4.4, 4.8, -7.2);
      scene.add(rimBackLight);

      const coolFillLight = new THREE.DirectionalLight(0xc6d8f0, 1.22);
      coolFillLight.position.set(-6.6, 3.8, 5.6);
      scene.add(coolFillLight);

      const emberLight = new THREE.PointLight(0xf0640d, 11.5, 10.0, 1.75);
      emberLight.position.set(-3.4, 0.95, 1.25);
      scene.add(emberLight);

      const sweepLight = new THREE.PointLight(0xff9448, 0, 12.5, 1.55);
      sweepLight.position.set(-4.8, 1.45, -3.1);
      scene.add(sweepLight);

      const floorGeo = trackGeo(new THREE.PlaneGeometry(76, 76));
      const floorMat = trackMat(createObsidianFloorMaterial(enableReflection));
      const floorMesh = new THREE.Mesh(floorGeo, floorMat);
      floorMesh.rotation.x = -Math.PI / 2;
      floorMesh.position.y = 0;
      floorMesh.renderOrder = 1;
      scene.add(floorMesh);

      const mainStage = new THREE.Group();
      const reflectStage = new THREE.Group();
      reflectStage.scale.y = -1;
      reflectStage.position.y = -0.004;
      reflectStage.visible = enableReflection;
      scene.add(mainStage);
      if (enableReflection) {
        scene.add(reflectStage);
      }

      const font = getCachedHostGrotesk3DFont();

      // Clearcoat physical materials on desktop give machined dual-layer specular sheen; StandardMaterial keeps mobile fast.
      const makeMaterials = (clipPlane: THREE.Plane, isReflectionPass: boolean) => {
        const useClearcoat = !isLowPower && !isReflectionPass;
        const whiteFront = trackMat(
          useClearcoat
            ? new THREE.MeshPhysicalMaterial({
                color: 0xf5f5f7,
                metalness: 0.30,
                roughness: 0.17,
                clearcoat: 0.62,
                clearcoatRoughness: 0.12,
                envMapIntensity: 1.48,
                clippingPlanes: [clipPlane],
              })
            : new THREE.MeshStandardMaterial({
                color: 0xf4f4f6,
                metalness: 0.34,
                roughness: 0.16,
                envMapIntensity: 1.42,
                clippingPlanes: [clipPlane],
              })
        );
        const darkMetallicSide = trackMat(
          new THREE.MeshStandardMaterial({
            color: 0x1b1918,
            metalness: 0.94,
            roughness: 0.16,
            envMapIntensity: 1.76,
            clippingPlanes: [clipPlane],
          })
        );
        const emberFront = trackMat(
          useClearcoat
            ? new THREE.MeshPhysicalMaterial({
                color: 0xf0640d,
                emissive: 0x5c1a00,
                emissiveIntensity: 0.46,
                metalness: 0.52,
                roughness: 0.17,
                clearcoat: 0.68,
                clearcoatRoughness: 0.11,
                envMapIntensity: 1.56,
                clippingPlanes: [clipPlane],
              })
            : new THREE.MeshStandardMaterial({
                color: 0xf0640d,
                emissive: 0x5c1a00,
                emissiveIntensity: 0.46,
                metalness: 0.54,
                roughness: 0.18,
                envMapIntensity: 1.5,
                clippingPlanes: [clipPlane],
              })
        );
        const emberSide = trackMat(
          new THREE.MeshStandardMaterial({
            color: 0x6f2304,
            emissive: 0x2b0a00,
            emissiveIntensity: 0.36,
            metalness: 0.92,
            roughness: 0.16,
            envMapIntensity: 1.58,
            clippingPlanes: [clipPlane],
          })
        );
        const coinBody = trackMat(
          useClearcoat
            ? new THREE.MeshPhysicalMaterial({
                color: 0x101013,
                metalness: 0.92,
                roughness: 0.16,
                clearcoat: 0.55,
                clearcoatRoughness: 0.14,
                envMapIntensity: 1.68,
                clippingPlanes: [clipPlane],
              })
            : new THREE.MeshStandardMaterial({
                color: 0x111113,
                metalness: 0.92,
                roughness: 0.18,
                envMapIntensity: 1.62,
                clippingPlanes: [clipPlane],
              })
        );
        const coinRim = trackMat(
          useClearcoat
            ? new THREE.MeshPhysicalMaterial({
                color: 0xf0640d,
                emissive: 0x521500,
                emissiveIntensity: 0.45,
                metalness: 0.88,
                roughness: 0.14,
                clearcoat: 0.65,
                clearcoatRoughness: 0.10,
                envMapIntensity: 1.78,
                clippingPlanes: [clipPlane],
              })
            : new THREE.MeshStandardMaterial({
                color: 0xf0640d,
                emissive: 0x521500,
                emissiveIntensity: 0.46,
                metalness: 0.88,
                roughness: 0.15,
                envMapIntensity: 1.72,
                clippingPlanes: [clipPlane],
              })
        );
        const chromeSilver = trackMat(
          new THREE.MeshStandardMaterial({
            color: 0xfafafa,
            metalness: 0.86,
            roughness: 0.10,
            envMapIntensity: 1.68,
            clippingPlanes: [clipPlane],
          })
        );
        const darkArch = trackMat(
          useClearcoat
            ? new THREE.MeshPhysicalMaterial({
                color: 0x141213,
                metalness: 0.95,
                roughness: 0.14,
                clearcoat: 0.6,
                clearcoatRoughness: 0.12,
                envMapIntensity: 1.85,
                clippingPlanes: [clipPlane],
              })
            : new THREE.MeshStandardMaterial({
                color: 0x141213,
                metalness: 0.95,
                roughness: 0.15,
                envMapIntensity: 1.8,
                clippingPlanes: [clipPlane],
              })
        );
        const calibrationRing = trackMat(
          new THREE.MeshStandardMaterial({
            color: 0xd8d8de,
            metalness: 0.88,
            roughness: 0.15,
            envMapIntensity: 1.58,
            clippingPlanes: [clipPlane],
          })
        );
        return {
          whiteFront,
          darkMetallicSide,
          emberFront,
          emberSide,
          coinBody,
          coinRim,
          chromeSilver,
          darkArch,
          calibrationRing,
        };
      };

      const matsMain = makeMaterials(clipAbove, false);
      const matsRefl = enableReflection ? makeMaterials(clipBelow, true) : null;

      const svgLoader = new SVGLoader();
      const parsedSvg = svgLoader.parse(GITHUB_SVG);
      const octoShapes: THREE.Shape[] = [];
      parsedSvg.paths.forEach((p) => {
        octoShapes.push(...p.toShapes());
      });
      const octoGeo = trackGeo(
        new THREE.ExtrudeGeometry(octoShapes, {
          depth: 0.92,
          bevelEnabled: true,
          bevelThickness: 0.16,
          bevelSize: 0.1,
          bevelSegments: isLowPower ? 1 : 2,
          curveSegments: isLowPower ? 4 : 6,
        })
      );
      octoGeo.computeBoundingBox();
      if (octoGeo.boundingBox) {
        const cx = (octoGeo.boundingBox.min.x + octoGeo.boundingBox.max.x) / 2;
        const cy = (octoGeo.boundingBox.min.y + octoGeo.boundingBox.max.y) / 2;
        octoGeo.translate(-cx, -cy, -0.46);
      }

      const back13Geo = trackGeo(
        new TextGeometry('13', {
          font,
          size: 0.28,
          depth: 0.036,
          curveSegments: isLowPower ? 4 : 6,
          bevelEnabled: true,
          bevelThickness: 0.009,
          bevelSize: 0.007,
          bevelSegments: isLowPower ? 1 : 2,
        })
      );
      back13Geo.center();

      const COIN_R = 0.45;
      const COIN_THICK = 0.145;
      const coinDiscGeo = trackGeo(
        new THREE.CylinderGeometry(COIN_R - 0.02, COIN_R - 0.02, COIN_THICK, isLowPower ? 32 : 52)
      );
      coinDiscGeo.rotateX(Math.PI / 2);
      const coinRimGeo = trackGeo(
        new THREE.TorusGeometry(COIN_R - 0.022, 0.044, isLowPower ? 14 : 22, isLowPower ? 40 : 60)
      );
      const coinNotchGeo = trackGeo(new THREE.BoxGeometry(0.028, 0.058, 0.056));
      const coinInnerRingGeo = trackGeo(
        new THREE.TorusGeometry(COIN_R - 0.095, 0.011, 10, isLowPower ? 32 : 48)
      );

      interface LetterRig {
        main: THREE.Group;
        refl: THREE.Group | null;
        xPos: number;
        isAccent: boolean;
      }

      const textCurveSegs = isLowPower ? 3 : 5;
      const textBevelSegs = isLowPower ? 1 : 2;

      const buildWord3D = (
        word: string,
        size: number,
        depth: number,
        bevelT: number,
        bevelS: number,
        letterSpacing: number,
        accentFromIndex: number
      ) => {
        const containerMain = new THREE.Group();
        const containerRefl = enableReflection ? new THREE.Group() : null;
        const letterGeos: THREE.BufferGeometry[] = [];
        const widths: number[] = [];
        const letterGeoCache = new Map<string, { geo: THREE.BufferGeometry; width: number }>();

        for (let i = 0; i < word.length; i++) {
          const ch = word[i];
          let cached = letterGeoCache.get(ch);
          if (!cached) {
            const g = trackGeo(
              new TextGeometry(ch, {
                font,
                size,
                depth,
                curveSegments: textCurveSegs,
                bevelEnabled: true,
                bevelThickness: bevelT,
                bevelSize: bevelS,
                bevelSegments: textBevelSegs,
              })
            );
            g.computeBoundingBox();
            const bb = g.boundingBox!;
            const w = bb.max.x - bb.min.x;
            g.translate(-bb.min.x - w / 2, -bb.min.y, -depth / 2);
            cached = { geo: g, width: w };
            letterGeoCache.set(ch, cached);
          }
          letterGeos.push(cached.geo);
          widths.push(cached.width);
        }

        const totalWidth =
          widths.reduce((acc, w) => acc + w, 0) + letterSpacing * Math.max(0, word.length - 1);
        let cursorX = -totalWidth / 2;
        const rigs: LetterRig[] = [];

        for (let i = 0; i < word.length; i++) {
          const w = widths[i];
          const centerX = cursorX + w / 2;
          cursorX += w + letterSpacing;

          const isAccent = accentFromIndex >= 0 && i >= accentFromIndex;
          const mMain = isAccent
            ? [matsMain.emberFront, matsMain.emberSide]
            : [matsMain.whiteFront, matsMain.darkMetallicSide];

          const gMain = new THREE.Group();
          gMain.position.set(centerX, 0, 0);
          gMain.add(new THREE.Mesh(letterGeos[i], mMain));
          containerMain.add(gMain);

          let gRefl: THREE.Group | null = null;
          if (enableReflection && matsRefl && containerRefl) {
            const mRefl = isAccent
              ? [matsRefl.emberFront, matsRefl.emberSide]
              : [matsRefl.whiteFront, matsRefl.darkMetallicSide];
            gRefl = new THREE.Group();
            gRefl.position.set(centerX, 0, 0);
            gRefl.add(new THREE.Mesh(letterGeos[i], mRefl));
            containerRefl.add(gRefl);
          }

          rigs.push({ main: gMain, refl: gRefl, xPos: centerX, isAccent });
        }

        return { containerMain, containerRefl, rigs, totalWidth };
      };

      const fgMain = new THREE.Group();
      const fgRefl = enableReflection ? new THREE.Group() : null;
      mainStage.add(fgMain);
      if (fgRefl) reflectStage.add(fgRefl);

      const wordmark3D = buildWord3D(WORDMARK, 0.8, 0.22, 0.028, 0.017, 0.078, ACCENT_FROM);
      const coinGap = 0.48;
      const pairShiftX = -(COIN_R + coinGap * 0.5);
      wordmark3D.containerMain.position.x = pairShiftX;
      fgMain.add(wordmark3D.containerMain);
      if (wordmark3D.containerRefl && fgRefl) {
        wordmark3D.containerRefl.position.x = pairShiftX;
        fgRefl.add(wordmark3D.containerRefl);
      }

      const wordLeftX = pairShiftX - wordmark3D.totalWidth / 2;
      const wordRightX = pairShiftX + wordmark3D.totalWidth / 2;
      const coinStrikeX = wordLeftX + COIN_R * 0.22;
      const coinEntryX = coinStrikeX - 0.62;
      const coinEndX = wordRightX + coinGap + COIN_R;
      const totalRollSpan = coinEndX - coinEntryX;
      // Back-solve wheel starting phase so outer machined rim lands symmetrically aligned at coinEndX.
      const uprightRollPhase = totalRollSpan / COIN_R;

      const buildCoin = (mats: ReturnType<typeof makeMaterials>) => {
        const travel = new THREE.Group();
        const bounce = new THREE.Group();
        const roll = new THREE.Group();
        const flip = new THREE.Group();
        const coreGroup = new THREE.Group();
        const emblemGimbal = new THREE.Group();
        travel.add(bounce);
        bounce.add(roll);
        roll.add(flip);
        flip.add(coreGroup);
        coreGroup.add(emblemGimbal);

        const rimGroup = new THREE.Group();
        const rimMesh = new THREE.Mesh(coinRimGeo, mats.coinRim);
        rimGroup.add(rimMesh);
        // Four subtle caliper notches around the outer rim make physical rolling readable while the Octocat stays upright.
        for (let i = 0; i < 4; i++) {
          const angle = (i * Math.PI) / 2;
          const notch = new THREE.Mesh(coinNotchGeo, mats.chromeSilver);
          notch.position.set(
            Math.cos(angle) * (COIN_R - 0.014),
            Math.sin(angle) * (COIN_R - 0.014),
            0
          );
          notch.rotation.z = angle;
          rimGroup.add(notch);
        }
        flip.add(rimGroup);

        coreGroup.add(new THREE.Mesh(coinDiscGeo, mats.coinBody));

        const frontInner = new THREE.Mesh(coinInnerRingGeo, mats.darkMetallicSide);
        frontInner.position.z = COIN_THICK / 2 + 0.002;
        coreGroup.add(frontInner);

        const backInner = new THREE.Mesh(coinInnerRingGeo, mats.coinRim);
        backInner.position.z = -COIN_THICK / 2 - 0.002;
        coreGroup.add(backInner);

        const octoMesh = new THREE.Mesh(octoGeo, mats.chromeSilver);
        const octoScale = 0.022;
        octoMesh.scale.set(octoScale, octoScale, octoScale);
        octoMesh.rotation.x = Math.PI;
        octoMesh.position.z = COIN_THICK / 2 + 0.015;
        emblemGimbal.add(octoMesh);

        const backBadge = new THREE.Mesh(back13Geo, mats.coinRim);
        backBadge.rotation.y = Math.PI;
        backBadge.position.z = -COIN_THICK / 2 - 0.014;
        emblemGimbal.add(backBadge);

        return { travel, bounce, roll, flip, coreGroup, emblemGimbal, rimMesh: rimGroup };
      };

      const coinMain = buildCoin(matsMain);
      mainStage.add(coinMain.travel);
      const coinRefl = enableReflection && matsRefl ? buildCoin(matsRefl) : null;
      if (coinRefl) reflectStage.add(coinRefl.travel);

      const COIN_LANE_Z = 0.44;

      const contactGeo = trackGeo(new THREE.PlaneGeometry(1.75, 1.75));
      const contactMat = trackMat(createContactGlowMaterial());
      const contactMesh = new THREE.Mesh(contactGeo, contactMat);
      contactMesh.rotation.x = -Math.PI / 2;
      contactMesh.position.set(coinStrikeX, 0.003, COIN_LANE_Z);
      contactMesh.renderOrder = 2;
      scene.add(contactMesh);

      const shockGeo = trackGeo(new THREE.PlaneGeometry(5.4, 5.4));
      const shockMat = trackMat(createShockwaveMaterial());
      const shockMesh = new THREE.Mesh(shockGeo, shockMat);
      shockMesh.rotation.x = -Math.PI / 2;
      shockMesh.position.set(coinStrikeX, 0.004, COIN_LANE_Z);
      shockMesh.renderOrder = 3;
      scene.add(shockMesh);

      const railOriginX = wordLeftX - 0.16;
      const railLen = coinEndX + COIN_R * 0.65 - railOriginX;
      const railGeo = trackGeo(new THREE.PlaneGeometry(railLen, 0.2));
      const railMat = trackMat(createEmberRailMaterial());
      const railMesh = new THREE.Mesh(railGeo, railMat);
      railMesh.rotation.x = -Math.PI / 2;
      railMesh.position.set(railOriginX + railLen / 2, 0.005, COIN_LANE_Z);
      railMesh.renderOrder = 4;
      scene.add(railMesh);

      const WELCOME_Z = -4.55;
      const PORTAL_Z = -5.65;
      const PORTAL_Y = 0.66;
      const PORTAL_RADIUS = 2.48;
      const COIN_TO_PORTAL_SCALE = COIN_R / PORTAL_RADIUS;

      const archGeo = trackGeo(
        new THREE.TorusGeometry(PORTAL_RADIUS, 0.064, isLowPower ? 16 : 24, isLowPower ? 56 : 88)
      );
      const archEmberArcGeo = trackGeo(
        new THREE.TorusGeometry(
          PORTAL_RADIUS,
          0.074,
          isLowPower ? 14 : 20,
          isLowPower ? 36 : 56,
          Math.PI * 0.52
        )
      );
      const archChromeArcGeo = trackGeo(
        new THREE.TorusGeometry(
          PORTAL_RADIUS,
          0.070,
          isLowPower ? 12 : 16,
          isLowPower ? 24 : 40,
          Math.PI * 0.24
        )
      );
      const midGimbalGeo = trackGeo(
        new THREE.TorusGeometry(PORTAL_RADIUS - 0.19, 0.024, 12, isLowPower ? 56 : 84)
      );
      const tickGeo = trackGeo(new THREE.BoxGeometry(0.014, 0.072, 0.018));
      const TICK_COUNT = 36;

      // Three-ring horological portal aperture with instanced radial degree indices (1 draw call for all 36 ticks).
      const buildPortalRig = (mats: ReturnType<typeof makeMaterials>) => {
        const root = new THREE.Group();
        root.position.set(0, PORTAL_Y, PORTAL_Z);
        root.visible = false;

        const outerGroup = new THREE.Group();
        outerGroup.add(new THREE.Mesh(archGeo, mats.darkArch));

        const emberArcA = new THREE.Mesh(archEmberArcGeo, mats.coinRim);
        const emberArcB = new THREE.Mesh(archEmberArcGeo, mats.coinRim);
        emberArcB.rotation.z = Math.PI;
        outerGroup.add(emberArcA, emberArcB);

        const chromeArcA = new THREE.Mesh(archChromeArcGeo, mats.chromeSilver);
        chromeArcA.rotation.z = Math.PI * 0.62;
        const chromeArcB = new THREE.Mesh(archChromeArcGeo, mats.chromeSilver);
        chromeArcB.rotation.z = Math.PI * 1.62;
        outerGroup.add(chromeArcA, chromeArcB);

        const midGimbal = new THREE.Mesh(midGimbalGeo, mats.calibrationRing);

        const ticksGroup = new THREE.Group();
        const ticksInst = trackInstanced(new THREE.InstancedMesh(tickGeo, mats.calibrationRing, TICK_COUNT));
        const dummy = new THREE.Object3D();
        const tickRadius = PORTAL_RADIUS - 0.31;
        for (let i = 0; i < TICK_COUNT; i++) {
          const angle = (i / TICK_COUNT) * Math.PI * 2;
          dummy.position.set(Math.cos(angle) * tickRadius, Math.sin(angle) * tickRadius, 0);
          dummy.rotation.set(0, 0, angle - Math.PI / 2);
          const isMajor = i % 3 === 0;
          dummy.scale.set(isMajor ? 1.35 : 0.85, isMajor ? 1.25 : 0.68, 1);
          dummy.updateMatrix();
          ticksInst.setMatrixAt(i, dummy.matrix);
        }
        ticksInst.instanceMatrix.needsUpdate = true;
        ticksGroup.add(ticksInst);

        root.add(outerGroup, midGimbal, ticksGroup);
        return { root, outerGroup, midGimbal, ticksGroup };
      };

      const portalMain = buildPortalRig(matsMain);
      mainStage.add(portalMain.root);
      const portalRefl = enableReflection && matsRefl ? buildPortalRig(matsRefl) : null;
      if (portalRefl) reflectStage.add(portalRefl.root);

      // Vertical 3D energy ripple triggered at the exact moment the flying coin blossoms into the Portal Ring.
      const portalBurstGeo = trackGeo(new THREE.PlaneGeometry(6.8, 6.8));
      const portalBurstMat = trackMat(createShockwaveMaterial());
      const portalBurstMesh = new THREE.Mesh(portalBurstGeo, portalBurstMat);
      portalBurstMesh.position.set(0, PORTAL_Y, PORTAL_Z + 0.04);
      portalBurstMesh.renderOrder = 5;
      scene.add(portalBurstMesh);

      const welcome3D = buildWord3D(WELCOME_WORD, 0.96, 0.36, 0.038, 0.024, 0.092, -1);
      welcome3D.containerMain.position.set(0, 0, WELCOME_Z);
      welcome3D.containerMain.visible = false;
      mainStage.add(welcome3D.containerMain);
      if (welcome3D.containerRefl) {
        welcome3D.containerRefl.position.set(0, 0, WELCOME_Z);
        welcome3D.containerRefl.visible = false;
        reflectStage.add(welcome3D.containerRefl);
      }

      const haloGeo = trackGeo(new THREE.PlaneGeometry(13.4, 13.4));
      const haloMat = trackMat(createPortalHaloMaterial());
      const haloMesh = new THREE.Mesh(haloGeo, haloMat);
      haloMesh.position.set(0, PORTAL_Y, PORTAL_Z - 0.62);
      haloMesh.renderOrder = 5;
      scene.add(haloMesh);

      const particles = createEmberParticles(isLowPower ? 56 : 150);
      trackGeo(particles.geometry);
      trackMat(particles.material);
      particles.material.uniforms.uPixelRatio.value = pixelRatio;
      particles.points.renderOrder = 6;
      scene.add(particles.points);

      // Screen-space premultiplied alpha optical iris quad rendered last inside WebGL.
      const irisGeo = trackGeo(new THREE.PlaneGeometry(2, 2));
      const irisMat = trackMat(createOpticalIrisMaterial());
      irisMat.uniforms.uAspect.value = initW / initH;
      const irisMesh = new THREE.Mesh(irisGeo, irisMat);
      irisMesh.frustumCulled = false;
      irisMesh.renderOrder = 999;
      irisMesh.visible = false;
      scene.add(irisMesh);

      // Seven-knot centripetal Catmull-Rom camera rail with generous showcase pullback at knots 2 and 4.
      const camPosCurve = new THREE.CatmullRomCurve3(
        [
          new THREE.Vector3(coinStrikeX + 1.25, 1.44, 5.55),
          new THREE.Vector3(-0.32, 1.18, 8.15),
          new THREE.Vector3(0.0, 1.18, 8.85),
          new THREE.Vector3(0.34, 1.42, 5.85),
          new THREE.Vector3(0.0, 1.02, 3.65),
          new THREE.Vector3(0.0, 0.76, -1.65),
          new THREE.Vector3(0.0, 0.66, -6.25),
        ],
        false,
        'centripetal'
      );

      const camLookCurve = new THREE.CatmullRomCurve3(
        [
          new THREE.Vector3(coinStrikeX + 0.48, 0.54, 0.14),
          new THREE.Vector3(-0.12, 0.48, 0.04),
          new THREE.Vector3(0.0, 0.44, -0.08),
          new THREE.Vector3(0.05, 0.70, PORTAL_Z * 0.62),
          new THREE.Vector3(0.0, 0.62, PORTAL_Z),
          new THREE.Vector3(0.0, 0.60, PORTAL_Z - 1.85),
          new THREE.Vector3(0.0, 0.56, PORTAL_Z - 5.4),
        ],
        false,
        'centripetal'
      );

      // Monotonic C1 velocity profile mapped onto the 7 spline knots for unhurried 6.85s cinema pacing.
      const evaluateCameraS = createMonotonicEvaluator(
        [0.0, 1.10, 2.28, 2.95, 3.92, 5.15, 5.86, 6.74, 6.85],
        [0.0, 0.167, 0.318, 0.352, 0.648, 0.686, 0.845, 1.0, 1.0]
      );

      // C1-tangent 3D Cubic Bezier launch curve so lift-off from the obsidian floor has zero upward velocity corner.
      const coinArcCurve = new THREE.CubicBezierCurve3(
        new THREE.Vector3(coinEndX, COIN_R, 0),
        new THREE.Vector3(coinEndX + 0.18, COIN_R + 0.24, -1.15),
        new THREE.Vector3(0.28, PORTAL_Y + 0.84, PORTAL_Z * 0.62),
        new THREE.Vector3(0, PORTAL_Y, PORTAL_Z)
      );
      coinArcCurve.arcLengthDivisions = 200;
      coinArcCurve.updateArcLengths();

      const setInitialStageTransforms = () => {
        wordmark3D.rigs.forEach((r) => {
          r.main.position.set(r.xPos, -1.18, 0);
          r.main.rotation.set(-0.32, -0.18, 0);
          if (r.refl) {
            r.refl.position.set(r.xPos, -1.18, 0);
            r.refl.rotation.set(-0.32, -0.18, 0);
          }
        });
        welcome3D.rigs.forEach((r) => {
          r.main.position.set(r.xPos, -1.38, 0);
          r.main.rotation.set(-0.28, 0, 0);
          if (r.refl) {
            r.refl.position.set(r.xPos, -1.38, 0);
            r.refl.rotation.set(-0.28, 0, 0);
          }
        });
      };
      setInitialStageTransforms();

      gsap.set(captionOneRef.current, { autoAlpha: 0, y: 10 });
      gsap.set(captionTwoRef.current, { autoAlpha: 0, y: 10 });
      gsap.set(canvasRef.current, { opacity: 1, scale: 1, y: 0 });
      if (emberVeilRef.current) {
        gsap.set(emberVeilRef.current, { opacity: 0, scale: 0.78, force3D: true });
      }
      if (progressFillRef.current) {
        progressFillRef.current.style.transform = 'scaleX(0)';
      }

      // Warm up all ANGLE/WebGL pipeline state objects (TextGeometry, InstancedMesh, Points, CustomBlending) behind backdrop
      // so later visibility changes at 0.52s, 4.42s, and 7.26s incur zero mid-animation shader/PSO link stalls.
      portalMain.root.visible = true;
      if (portalRefl) portalRefl.root.visible = true;
      welcome3D.containerMain.visible = true;
      if (welcome3D.containerRefl) welcome3D.containerRefl.visible = true;
      irisMesh.visible = true;
      shockMat.uniforms.uIntensity.value = 0.01;
      portalBurstMat.uniforms.uIntensity.value = 0.01;
      railMat.uniforms.uProgress.value = 0.1;
      railMat.uniforms.uFade.value = 0.01;
      haloMat.uniforms.uIntensity.value = 0.01;
      particles.material.uniforms.uOpacity.value = 0.01;
      irisMat.uniforms.uProgress.value = 0.01;

      const initCamPos = camPosCurve.getPoint(0);
      const initCamLook = camLookCurve.getPoint(0);
      camera.position.copy(initCamPos);
      camera.lookAt(initCamLook);
      renderer.compile(scene, camera);
      renderer.render(scene, camera);

      portalMain.root.visible = false;
      if (portalRefl) portalRefl.root.visible = false;
      welcome3D.containerMain.visible = false;
      if (welcome3D.containerRefl) welcome3D.containerRefl.visible = false;
      irisMesh.visible = false;
      shockMat.uniforms.uIntensity.value = 0;
      portalBurstMat.uniforms.uIntensity.value = 0;
      railMat.uniforms.uProgress.value = 0;
      railMat.uniforms.uFade.value = 0;
      haloMat.uniforms.uIntensity.value = 0;
      particles.material.uniforms.uOpacity.value = 0;
      irisMat.uniforms.uProgress.value = 0;

      const camCtrl = {
        fov: 38,
        zScaleBlend: 0,
        breathWeight: 1,
      };

      const coinState = {
        mode: 0,
        x: coinEntryX,
        y: 3.72,
        z: COIN_LANE_Z,
        arcT: 0,
        sx: 0.96,
        sy: 1.04,
        tiltZ: 0.12,
        flipY: 0,
        coreScale: 1,
        rimScale: 1,
        visible: 1,
      };

      const portalState = {
        scale: COIN_TO_PORTAL_SCALE,
        rotX: 0,
        rotY: 0,
        rotZ: 0,
        gimbalRotX: 0.52,
        gimbalRotY: -0.38,
        gimbalRotZ: -0.25,
        ticksRotZ: 0,
        haloIntensity: 0,
        coreBloom: 0,
        floorSpill: 0,
      };

      const fxState = {
        shockProgress: 0,
        shockIntensity: 0,
        burstProgress: 0,
        burstIntensity: 0,
        railProgress: 0,
        railFade: 0,
        particleOpacity: 0,
        particleWarp: 0,
        horizonGlow: 0.48,
      };

      const irisState = {
        progress: 0,
      };

      const pointerTarget = { x: 0, y: 0 };
      const pointerSmooth = { x: 0, y: 0 };
      const allowPointerParallax =
        typeof window !== 'undefined' &&
        window.matchMedia('(hover: hover) and (pointer: fine)').matches;

      const onPointerMove = (e: PointerEvent) => {
        if (!allowPointerParallax) return;
        pointerTarget.x = (e.clientX / Math.max(1, window.innerWidth)) * 2 - 1;
        pointerTarget.y = (e.clientY / Math.max(1, window.innerHeight)) * 2 - 1;
      };
      if (allowPointerParallax) {
        window.addEventListener('pointermove', onPointerMove, { passive: true });
      }

      let firstFrameRendered = false;

      const tl = gsap.timeline({
        paused: true,
        onComplete: () => {
          if (skipped) return;
          stopRenderLoop = true;
          setShowControls(false);
          dispatchComplete('portal');
          lenisRef.current?.start();
          if (rootRef.current) {
            rootRef.current.style.visibility = 'hidden';
          }
          scheduleDeferredDispose(1000);
        },
      });
      activeTimeline = tl;

      // Act 1 & 2 (0.00s -> 2.95s): Weighted ballistic strike -> unhurried zero-slip roll beside SUTANNN13 -> 360 glint.
      const tImpact = 0.44;
      const rollFinish = 2.28;

      tl.to(fxState, { particleOpacity: 0.86, horizonGlow: 0.62, duration: 0.68, ease: 'power2.out' }, 0.04)
        .fromTo(
          coinState,
          { x: coinEntryX },
          { x: coinStrikeX, duration: tImpact, ease: 'none' },
          0
        )
        .to(
          coinState,
          { x: coinEndX, duration: rollFinish - tImpact, ease: 'sine.inOut' },
          tImpact
        )
        .to(coinState, { y: COIN_R, duration: tImpact, ease: 'power2.in' }, 0)
        .to(coinState, { tiltZ: 0, duration: 0.52, ease: 'power2.out' }, 0)
        .call(
          () => {
            shockMesh.position.set(coinState.x, 0.004, COIN_LANE_Z);
          },
          [],
          tImpact
        )
        .set(fxState, { shockProgress: 0, shockIntensity: 1.55 }, tImpact)
        .to(fxState, { shockProgress: 1, duration: 0.92, ease: 'expo.out' }, tImpact)
        .to(fxState, { shockIntensity: 0, duration: 0.86, ease: 'power2.out' }, tImpact + 0.04)
        .to(coinState, { sx: 1.07, sy: 0.93, duration: 0.04, ease: 'power2.out' }, tImpact)
        .to(coinState, { sx: 0.98, sy: 1.02, duration: 0.07, ease: 'sine.out' }, tImpact + 0.04)
        .to(coinState, { sx: 1, sy: 1, duration: 0.1, ease: 'sine.out' }, tImpact + 0.11)
        .to(coinState, { y: COIN_R + 0.30, duration: 0.13, ease: 'power2.out' }, tImpact)
        .to(coinState, { y: COIN_R, duration: 0.13, ease: 'power2.in' }, tImpact + 0.13)
        .to(coinState, { y: COIN_R + 0.045, duration: 0.055, ease: 'power2.out' }, tImpact + 0.26)
        .to(coinState, { y: COIN_R, duration: 0.055, ease: 'power2.in' }, tImpact + 0.315)
        .to(fxState, { railFade: 1, duration: 0.16, ease: 'power2.out' }, tImpact)
        .to(fxState, { railProgress: 1, duration: rollFinish - tImpact, ease: 'sine.inOut' }, tImpact)
        .to(
          emberLight.position,
          { x: coinEndX + 0.38, y: 0.88, z: 1.32, duration: rollFinish - tImpact, ease: 'sine.inOut' },
          tImpact
        )
        .to(coinState, { z: 0, duration: 0.3, ease: 'sine.inOut' }, rollFinish - 0.28)
        .to(coinState, { flipY: Math.PI * 2, duration: 0.56, ease: 'expo.out' }, rollFinish - 0.10)
        .to(
          captionOneRef.current,
          { autoAlpha: 1, y: 0, duration: 0.36, ease: 'expo.out' },
          rollFinish - 0.18
        );

      // Invert sine.inOut so each monolith emerges right as the rolling coin passes beneath it.
      const activeRollSpan = Math.max(0.1, coinEndX - coinStrikeX);
      wordmark3D.rigs.forEach((rig) => {
        const worldX = rig.xPos + pairShiftX;
        const ratio = THREE.MathUtils.clamp((worldX - coinStrikeX) / activeRollSpan, 0.01, 0.96);
        const normTime = Math.acos(1 - 2 * ratio) / Math.PI;
        const tAt = tImpact + normTime * (rollFinish - tImpact) - 0.09;
        const posTargets = rig.refl ? [rig.main.position, rig.refl.position] : [rig.main.position];
        const rotTargets = rig.refl ? [rig.main.rotation, rig.refl.rotation] : [rig.main.rotation];
        tl.to(posTargets, { y: 0, duration: 0.58, ease: 'expo.out' }, Math.max(tImpact, tAt)).to(
          rotTargets,
          { x: 0, y: 0, z: 0, duration: 0.54, ease: 'expo.out' },
          Math.max(tImpact, tAt)
        );
      });

      // Act 3 (2.95s -> 5.15s): C1 Cubic Bezier flight -> coplanar Portal blossom -> horological gimbal + WELCOME.
      const launchAt = 2.95;
      const arcDur = 0.82;
      const morphAt = launchAt + arcDur; // 3.77s

      tl.to(captionOneRef.current, { autoAlpha: 0, y: -8, duration: 0.26, ease: 'power2.inOut' }, launchAt)
        .to(fxState, { railFade: 0, duration: 0.4, ease: 'power2.inOut' }, launchAt + 0.02)
        .set(coinState, { mode: 1 }, launchAt)
        .to(coinState, { arcT: 1, duration: arcDur, ease: 'power2.inOut' }, launchAt)
        .to(coinState, { flipY: Math.PI * 6, duration: arcDur, ease: 'power2.inOut' }, launchAt)
        .to(
          emberLight.position,
          { x: 0, y: 1.05, z: PORTAL_Z + 1.45, duration: 0.78, ease: 'power2.inOut' },
          launchAt
        );

      wordmark3D.rigs.forEach((rig, idx) => {
        const worldX = rig.xPos + pairShiftX;
        const side = worldX < 0 ? -1 : 1;
        const distFromMid = Math.abs(worldX);
        const tPart = launchAt + 0.04 + Math.min(0.18, idx * 0.016);
        const posTargets = rig.refl ? [rig.main.position, rig.refl.position] : [rig.main.position];
        const rotTargets = rig.refl ? [rig.main.rotation, rig.refl.rotation] : [rig.main.rotation];
        tl.to(
          posTargets,
          {
            x: rig.xPos + side * (3.15 + distFromMid * 0.55),
            y: -1.24,
            z: 0.65,
            duration: 0.66,
            ease: 'power3.inOut',
          },
          tPart
        ).to(
          rotTargets,
          { y: side * 0.42, x: 0.16, duration: 0.62, ease: 'power3.inOut' },
          tPart
        );
      });

      tl.call(
        () => {
          fgMain.visible = false;
          if (fgRefl) fgRefl.visible = false;
        },
        [],
        launchAt + 0.88
      );

      tl.call(
        () => {
          portalMain.root.visible = true;
          if (portalRefl) portalRefl.root.visible = true;
          welcome3D.containerMain.visible = true;
          if (welcome3D.containerRefl) welcome3D.containerRefl.visible = true;
        },
        [],
        morphAt - 0.02
      )
        .set(fxState, { burstProgress: 0, burstIntensity: 1.38 }, morphAt - 0.02)
        .to(fxState, { burstProgress: 1, duration: 0.82, ease: 'expo.out' }, morphAt - 0.02)
        .to(fxState, { burstIntensity: 0, duration: 0.76, ease: 'power2.out' }, morphAt + 0.03)
        .to(fxState, { horizonGlow: 0.92, duration: 0.72, ease: 'power2.out' }, morphAt)
        .to(coinState, { coreScale: 0.001, rimScale: 1.52, duration: 0.16, ease: 'power2.in' }, morphAt - 0.02)
        .set(coinState, { visible: 0 }, morphAt + 0.14)
        .to(
          portalState,
          {
            scale: 1.0,
            rotZ: 0.88,
            gimbalRotX: 0.08,
            gimbalRotY: -0.06,
            gimbalRotZ: -0.78,
            ticksRotZ: 0.46,
            haloIntensity: 0.94,
            floorSpill: 0.92,
            duration: 0.88,
            ease: 'expo.out',
          },
          morphAt - 0.02
        )
        .to(
          portalState,
          {
            rotZ: 1.98,
            gimbalRotX: 0,
            gimbalRotY: 0,
            gimbalRotZ: -1.86,
            ticksRotZ: 1.12,
            duration: 2.25,
            ease: 'sine.inOut',
          },
          morphAt + 0.12
        )
        .to(sweepLight, { intensity: 17, duration: 0.2, ease: 'power2.out' }, morphAt + 0.06)
        .fromTo(
          sweepLight.position,
          { x: -5.4, y: 1.48, z: WELCOME_Z + 1.95 },
          { x: 5.4, y: 1.16, z: WELCOME_Z + 2.05, duration: 0.98, ease: 'sine.inOut' },
          morphAt + 0.06
        )
        .to(sweepLight, { intensity: 4, duration: 0.42, ease: 'sine.out' }, morphAt + 0.85)
        .to(
          captionTwoRef.current,
          { autoAlpha: 1, y: 0, duration: 0.36, ease: 'expo.out' },
          morphAt + 0.18
        );

      const welcomeMid = (WELCOME_WORD.length - 1) / 2;
      welcome3D.rigs.forEach((rig, idx) => {
        const distCenter = Math.abs(idx - welcomeMid);
        const tAt = morphAt + 0.05 + distCenter * 0.044;
        const posTargets = rig.refl ? [rig.main.position, rig.refl.position] : [rig.main.position];
        const rotTargets = rig.refl ? [rig.main.rotation, rig.refl.rotation] : [rig.main.rotation];
        tl.to(posTargets, { y: 0, duration: 0.64, ease: 'expo.out' }, tAt).to(
          rotTargets,
          { x: 0, duration: 0.6, ease: 'expo.out' },
          tAt
        );
      });

      // Act 4 (5.15s -> 6.85s): Part WELCOME cleanly -> glide through horological bezel -> 1.12s cinema cross-dissolve.
      const exitAt = 5.15;
      const dissolveStartAt = 5.52;
      const handoffAt = 5.56;

      tl.to(captionTwoRef.current, { autoAlpha: 0, y: 8, duration: 0.32, ease: 'power2.inOut' }, exitAt)
        .to(progressTrackRef.current, { autoAlpha: 0, duration: 0.32, ease: 'power2.out' }, exitAt)
        .call(
          () => {
            setShowControls(false);
          },
          [],
          exitAt
        )
        .to(camCtrl, { fov: 46, zScaleBlend: 1, breathWeight: 0, duration: 1.52, ease: 'power2.inOut' }, exitAt)
        // Keep coreBloom off and taper halo/floor spill down so the camera never hits a flat blinding orange wall.
        .to(
          portalState,
          {
            scale: 2.65,
            haloIntensity: 0.32,
            coreBloom: 0.0,
            floorSpill: 0.38,
            duration: 1.44,
            ease: 'power2.inOut',
          },
          exitAt + 0.02
        )
        .to(fxState, { particleWarp: 0.52, horizonGlow: 0.38, duration: 1.38, ease: 'power2.inOut' }, exitAt + 0.02)
        .to(emberLight, { intensity: 7, duration: 1.05, ease: 'sine.inOut' }, exitAt + 0.05)
        .to(
          emberLight.position,
          { x: 0, y: 0.78, z: WELCOME_Z + 0.65, duration: 0.84, ease: 'power2.inOut' },
          exitAt + 0.04
        );

      // Clear all 7 WELCOME letters completely out of the central aperture BEFORE the cross-dissolve begins.
      welcome3D.rigs.forEach((rig) => {
        const side = rig.xPos < -0.05 ? -1 : rig.xPos > 0.05 ? 1 : 0;
        const posTargets = rig.refl ? [rig.main.position, rig.refl.position] : [rig.main.position];
        const rotTargets = rig.refl ? [rig.main.rotation, rig.refl.rotation] : [rig.main.rotation];
        if (side === 0) {
          tl.to(
            posTargets,
            { y: 2.85, z: 1.45, duration: 0.78, ease: 'power3.inOut' },
            exitAt
          ).to(rotTargets, { x: -0.34, duration: 0.78, ease: 'power2.inOut' }, exitAt);
        } else {
          tl.to(
            posTargets,
            {
              x: rig.xPos + side * 2.55,
              y: 0.14,
              z: 1.25,
              duration: 0.82,
              ease: 'power3.inOut',
            },
            exitAt + 0.02
          ).to(rotTargets, { y: -side * 0.28, duration: 0.82, ease: 'power2.inOut' }, exitAt + 0.02);
        }
      });

      // Paired GPU optical aperture + full-canvas compositor dissolve (1.12s, single smooth ease, zero pinhole dot).
      tl.call(
        () => {
          irisMesh.visible = true;
        },
        [],
        dissolveStartAt
      )
        .to(
          irisState,
          {
            progress: 1,
            duration: 1.12,
            ease: 'power2.out',
          },
          dissolveStartAt
        )
        .to(
          canvasRef.current,
          {
            opacity: 0,
            scale: 1.045,
            duration: 1.1,
            ease: 'sine.inOut',
            force3D: true,
          },
          dissolveStartAt + 0.04
        )
        .call(
          () => {
            dispatchHandoff('portal');
          },
          [],
          handoffAt
        )
        .call(
          () => {
            stopRenderLoop = true;
            if (canvasRef.current) {
              canvasRef.current.style.visibility = 'hidden';
            }
          },
          [],
          6.72
        )
        .call(
          () => {
            dispatchComplete('portal');
            lenisRef.current?.start();
          },
          [],
          INTRO_DURATION
        );

      const targetPos = new THREE.Vector3();
      const targetLook = new THREE.Vector3();
      const smoothPos = camPosCurve.getPoint(0).clone();
      const smoothLook = camLookCurve.getPoint(0).clone();
      const prevSmoothPos = smoothPos.clone();
      const arcPoint = new THREE.Vector3();
      const projectedLook = new THREE.Vector3();

      let smoothRoll = 0;
      let smoothFov = 38;
      let lastTime = performance.now();
      let elapsed = 0;
      let rafId = 0;

      const syncAndRender = (now: number) => {
        if (stopRenderLoop || disposed) return;

        const dt = Math.min(0.05, Math.max(0.001, (now - lastTime) / 1000));
        lastTime = now;

        elapsed += dt;
        const timelineTime = firstFrameRendered ? tl.time() : 0;

        if (progressFillRef.current) {
          const p = THREE.MathUtils.clamp(timelineTime / INTRO_DURATION, 0, 1);
          progressFillRef.current.style.transform = `scaleX(${p.toFixed(4)})`;
        }

        // 1. Gimbal-stabilized coin kinematics: outer anodized rim rolls cleanly while Octocat medallion stays upright.
        let coinWorldX = coinState.x;
        let coinWorldY = coinState.y;
        let coinWorldZ = coinState.z;
        let coinPitchX = 0;
        let coinRollZ = coinState.tiltZ + uprightRollPhase - (coinState.x - coinEntryX) / COIN_R;
        let emblemCounterZ = -coinRollZ;

        if (coinState.mode > 0.5) {
          const clampedArc = THREE.MathUtils.clamp(coinState.arcT, 0, 1);
          coinArcCurve.getPointAt(clampedArc, arcPoint);
          coinWorldX = arcPoint.x;
          coinWorldY = arcPoint.y;
          coinWorldZ = arcPoint.z;
          coinPitchX = Math.sin(clampedArc * Math.PI) * 0.24;
          coinRollZ = -clampedArc * Math.PI * 2;
          emblemCounterZ = -coinRollZ;
        }

        const showCoin = coinState.visible > 0.5;
        coinMain.travel.visible = showCoin;
        if (showCoin) {
          coinMain.travel.position.set(coinWorldX, 0, coinWorldZ);
          coinMain.bounce.position.y = coinWorldY;
          coinMain.bounce.scale.set(coinState.sx, coinState.sy, 1);
          coinMain.roll.rotation.set(coinPitchX, 0, coinRollZ);
          coinMain.flip.rotation.y = coinState.flipY;
          coinMain.emblemGimbal.rotation.z = emblemCounterZ;
          coinMain.coreGroup.scale.setScalar(coinState.coreScale);
          coinMain.rimMesh.scale.setScalar(coinState.rimScale);
        }

        if (coinRefl) {
          coinRefl.travel.visible = showCoin;
          if (showCoin) {
            coinRefl.travel.position.set(coinWorldX, 0, coinWorldZ);
            coinRefl.bounce.position.y = coinWorldY;
            coinRefl.bounce.scale.set(coinState.sx, coinState.sy, 1);
            coinRefl.roll.rotation.set(coinPitchX, 0, coinRollZ);
            coinRefl.flip.rotation.y = coinState.flipY;
            coinRefl.emblemGimbal.rotation.z = emblemCounterZ;
            coinRefl.coreGroup.scale.setScalar(coinState.coreScale);
            coinRefl.rimMesh.scale.setScalar(coinState.rimScale);
          }
        }

        // Studio horizon glow tracks coin x-coordinate and blossoms into the depth portal.
        horizonMat.uniforms.uTime.value = elapsed;
        horizonMat.uniforms.uGlow.value = fxState.horizonGlow;
        horizonMat.uniforms.uAccentX.value = showCoin
          ? THREE.MathUtils.clamp(coinWorldX / 5.0, -1, 1)
          : 0;

        // 2. Real-time contact shadow and floor spill coupled to coin altitude.
        const altitude = Math.max(0, coinWorldY - COIN_R);
        const contactProximity = showCoin ? Math.exp(-altitude * 1.48) : 0;
        contactMesh.position.set(coinWorldX, 0.003, coinWorldZ);
        contactMesh.scale.setScalar(0.82 + altitude * 0.34);
        contactMat.uniforms.uStrength.value = contactProximity * 0.92;
        contactMat.uniforms.uEmber.value = contactProximity * 0.72;

        floorMat.uniforms.uEmberPos.value.set(coinWorldX, coinWorldY, coinWorldZ);
        floorMat.uniforms.uEmberStrength.value = showCoin ? 0.34 + contactProximity * 0.74 : 0.14;
        floorMat.uniforms.uPortalGlow.value = portalState.floorSpill;

        // 3. Shockwaves, molten rail, 3-axis portal rig, halo, and GPU particles.
        shockMat.uniforms.uProgress.value = fxState.shockProgress;
        shockMat.uniforms.uIntensity.value = fxState.shockIntensity;
        portalBurstMat.uniforms.uProgress.value = fxState.burstProgress;
        portalBurstMat.uniforms.uIntensity.value = fxState.burstIntensity;

        railMat.uniforms.uProgress.value = fxState.railProgress;
        railMat.uniforms.uFade.value = fxState.railFade;

        portalMain.root.scale.setScalar(portalState.scale);
        portalMain.outerGroup.rotation.set(portalState.rotX, portalState.rotY, portalState.rotZ);
        portalMain.midGimbal.rotation.set(
          portalState.gimbalRotX,
          portalState.gimbalRotY,
          portalState.gimbalRotZ
        );
        portalMain.ticksGroup.rotation.set(0, 0, portalState.ticksRotZ);
        if (portalRefl) {
          portalRefl.root.scale.setScalar(portalState.scale);
          portalRefl.outerGroup.rotation.set(portalState.rotX, portalState.rotY, portalState.rotZ);
          portalRefl.midGimbal.rotation.set(
            portalState.gimbalRotX,
            portalState.gimbalRotY,
            portalState.gimbalRotZ
          );
          portalRefl.ticksGroup.rotation.set(0, 0, portalState.ticksRotZ);
        }

        haloMat.uniforms.uIntensity.value = portalState.haloIntensity;
        haloMat.uniforms.uCoreBloom.value = portalState.coreBloom;
        haloMat.uniforms.uTime.value = elapsed;

        particles.material.uniforms.uTime.value = elapsed;
        particles.material.uniforms.uOpacity.value = fxState.particleOpacity;
        particles.material.uniforms.uWarp.value = fxState.particleWarp;

        // 4. Continuous spline camera with exponential Steadicam damping, subtle banking, and pointer depth.
        const sClamped = THREE.MathUtils.clamp(evaluateCameraS(timelineTime), 0, 1);
        camPosCurve.getPoint(sClamped, targetPos);
        camLookCurve.getPoint(sClamped, targetLook);

        const ptrAlpha = 1 - Math.exp(-5.5 * dt);
        pointerSmooth.x += (pointerTarget.x - pointerSmooth.x) * ptrAlpha;
        pointerSmooth.y += (pointerTarget.y - pointerSmooth.y) * ptrAlpha;

        const ptrWeight = camCtrl.breathWeight * (allowPointerParallax ? 1 : 0);
        const breathX = Math.sin(elapsed * 1.15) * 0.014 * camCtrl.breathWeight;
        const breathY = Math.cos(elapsed * 0.88) * 0.011 * camCtrl.breathWeight;

        targetPos.x += pointerSmooth.x * 0.15 * ptrWeight + breathX;
        targetPos.y += -pointerSmooth.y * 0.085 * ptrWeight + breathY;

        if (!firstFrameRendered) {
          smoothPos.copy(targetPos);
          smoothLook.copy(targetLook);
          prevSmoothPos.copy(smoothPos);
          smoothFov = camCtrl.fov;
        } else {
          const posLambda = THREE.MathUtils.lerp(11.5, 19.0, camCtrl.zScaleBlend);
          const lookLambda = THREE.MathUtils.lerp(13.0, 21.0, camCtrl.zScaleBlend);
          const posFactor = 1 - Math.exp(-posLambda * dt);
          const lookFactor = 1 - Math.exp(-lookLambda * dt);

          prevSmoothPos.copy(smoothPos);
          smoothPos.lerp(targetPos, posFactor);
          smoothLook.lerp(targetLook, lookFactor);
          smoothFov += (camCtrl.fov - smoothFov) * (1 - Math.exp(-14.0 * dt));
        }

        const velX = (smoothPos.x - prevSmoothPos.x) / dt;
        const targetRoll = THREE.MathUtils.clamp(-velX * 0.015, -0.044, 0.044) * camCtrl.breathWeight;
        smoothRoll += (targetRoll - smoothRoll) * (1 - Math.exp(-8.5 * dt));

        const effectiveVpScale = THREE.MathUtils.lerp(vpScale, 1.0, camCtrl.zScaleBlend);
        const camX = smoothPos.x * Math.min(1.45, 1 + (effectiveVpScale - 1) * 0.24);
        const camY =
          smoothLook.y +
          (smoothPos.y - smoothLook.y) * Math.min(1.9, 1 + (effectiveVpScale - 1) * 0.38);
        const camZ = smoothLook.z + (smoothPos.z - smoothLook.z) * effectiveVpScale;

        camera.position.set(camX, camY, camZ);
        camera.up.set(Math.sin(smoothRoll), Math.cos(smoothRoll), 0);

        if (Math.abs(camera.fov - smoothFov) > 0.01) {
          camera.fov = smoothFov;
          camera.updateProjectionMatrix();
        }
        camera.lookAt(smoothLook.x, smoothLook.y, smoothLook.z);

        // Lock optical iris cutout to the live forward gaze NDC so the aperture opens straight out of the 3D Portal.
        if (irisMesh.visible) {
          camera.updateMatrixWorld();
          projectedLook.copy(smoothLook).project(camera);
          const centerBlend = 1 - THREE.MathUtils.smoothstep(irisState.progress, 0.25, 0.85);
          irisMat.uniforms.uCenter.value.set(
            THREE.MathUtils.clamp(projectedLook.x * centerBlend, -0.25, 0.25),
            THREE.MathUtils.clamp(projectedLook.y * centerBlend, -0.25, 0.25)
          );
          irisMat.uniforms.uProgress.value = irisState.progress;
        }

        renderer.render(scene, camera);

        if (!firstFrameRendered) {
          firstFrameRendered = true;
          if (backdropRef.current) {
            gsap.to(backdropRef.current, {
              opacity: 0,
              duration: 0.22,
              ease: 'power2.out',
              onComplete: () => {
                if (backdropRef.current) {
                  backdropRef.current.style.display = 'none';
                }
              },
            });
          }
          window.dispatchEvent(new CustomEvent('preloader:ready'));
          window.requestAnimationFrame(() => {
            if (!disposed && !skipped) {
              lastTime = performance.now();
              tl.play(0);
            }
          });
        }
        rafId = window.requestAnimationFrame(syncAndRender);
      };

      rafId = window.requestAnimationFrame(syncAndRender);

      const onResize = () => {
        const w = window.innerWidth;
        const h = Math.max(1, window.innerHeight);
        vpScale = getViewportScale(w, h);
        fog.near = 12.5 * vpScale;
        fog.far = 12.5 * vpScale + 24;
        camera.aspect = w / h;
        camera.updateProjectionMatrix();
        irisMat.uniforms.uAspect.value = w / h;
        renderer.setSize(w, h, false);
      };
      window.addEventListener('resize', onResize);

      cleanupScene = () => {
        window.cancelAnimationFrame(rafId);
        window.removeEventListener('resize', onResize);
        if (allowPointerParallax) {
          window.removeEventListener('pointermove', onPointerMove);
        }
        tl.kill();
        instancedMeshes.forEach((im) => im.dispose());
        geometries.forEach((g) => g.dispose());
        materials.forEach((m) => m.dispose());
        envRT.dispose();
        renderer.dispose();
      };
    };

    initRafId = window.requestAnimationFrame(() => {
      bootTimerId = window.setTimeout(bootWebGLScene, 0);
    });

    return () => {
      disposed = true;
      stopRenderLoop = true;
      skipActionRef.current = null;
      window.cancelAnimationFrame(initRafId);
      if (bootTimerId !== undefined) window.clearTimeout(bootTimerId);
      window.removeEventListener('keydown', onKeyDown);
      if (unmountTimer !== undefined) window.clearTimeout(unmountTimer);
      const cic = (window as Window & { cancelIdleCallback?: (id: number) => void }).cancelIdleCallback;
      if (idleHandle !== undefined && cic) cic(idleHandle);
      cleanupScene?.();
      lenisRef.current?.start();
    };
  }, [skip]);

  if (done) return null;

  return (
    <div
      ref={rootRef}
      className="preloader-root fixed inset-0 z-[9999] h-[100dvh] select-none overflow-hidden pointer-events-none"
    >
      <div
        ref={backdropRef}
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 z-[12] bg-[#050505] will-change-[opacity]"
      />

      <canvas
        ref={canvasRef}
        aria-hidden="true"
        className="relative z-10 block h-full w-full"
      />

      <div
        ref={emberVeilRef}
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 z-[15] opacity-0 will-change-[transform,opacity]"
        style={{
          background:
            'radial-gradient(50% 50% at 50% 50%, rgba(240,100,13,0.58) 0%, rgba(176,18,5,0.30) 44%, rgba(24,13,8,0) 74%)',
        }}
      />

      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 bottom-24 z-20 flex items-end justify-center px-6 sm:bottom-12"
      >
        <div
          ref={captionOneRef}
          data-pl-caption="one"
          className="absolute text-xs font-medium tracking-[0.06em] text-white/85 opacity-0 sm:text-sm"
        >
          <span className="text-[#F0640D]">github.com/</span>
          <span className="text-[#F4F4F5]">Sutannn13</span>
        </div>
        <div
          ref={captionTwoRef}
          data-pl-caption="two"
          className="absolute text-xs font-medium tracking-[0.08em] text-[#D4D4D8] opacity-0 sm:text-sm"
        >
          Sutan Arlie Johan · Portfolio 2026
        </div>
      </div>

      {/* GPU-only 1.5px progress filament anchored to the viewport bottom edge */}
      <div
        ref={progressTrackRef}
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 bottom-0 z-25 h-[1.5px] bg-white/[0.07]"
      >
        <div
          ref={progressFillRef}
          className="h-full w-full origin-left scale-x-0 bg-[#F0640D] will-change-transform"
        />
      </div>

      {showControls && (
        <div className="pointer-events-auto absolute right-5 bottom-5 z-30 sm:right-8 sm:bottom-8">
          <button
            ref={skipBtnRef}
            type="button"
            onClick={handleSkipClick}
            aria-label="Skip intro"
            className="inline-flex min-h-11 min-w-11 cursor-pointer items-center gap-2 rounded-lg border border-white/[0.14] bg-[#070707]/65 px-3.5 font-mono text-[11px] uppercase tracking-[0.12em] text-[#D4D4D8] backdrop-blur-md transition-[border-color,color,background-color,transform] duration-200 hover:border-[#F0640D] hover:bg-[#101014]/85 hover:text-white active:scale-[0.97] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#F0640D] focus-visible:ring-offset-2 focus-visible:ring-offset-[#050505]"
          >
            <span>Skip</span>
            <span aria-hidden="true" className="hidden h-2.5 w-px bg-white/20 sm:inline-block" />
            <kbd className="hidden text-[10px] tracking-[0.08em] text-[#A1A1AA] sm:inline">
              Esc
            </kbd>
          </button>
        </div>
      )}
    </div>
  );
}
