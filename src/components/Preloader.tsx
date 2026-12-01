'use client';

import React, { useCallback, useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { FontLoader } from 'three/examples/jsm/loaders/FontLoader.js';
import { TextGeometry } from 'three/examples/jsm/geometries/TextGeometry.js';
import { SVGLoader } from 'three/examples/jsm/loaders/SVGLoader.js';
import gsap from 'gsap';
import { useLenis } from 'lenis/react';
import { HOST_GROTESK_3D_FONT } from '@/lib/hostGrotesk3dFont';
import {
  createContactGlowMaterial,
  createEmberParticles,
  createEmberRailMaterial,
  createObsidianFloorMaterial,
  createPortalHaloMaterial,
  createShockwaveMaterial,
} from '@/lib/preloaderShaders';

const WORDMARK = 'SUTANNN13';
const ACCENT_FROM = 7;
const WELCOME_WORD = 'WELCOME';

const GITHUB_SVG = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24"><path d="M12 0c-6.626 0-12 5.373-12 12 0 5.302 3.438 9.8 8.207 11.387.599.111.793-.261.793-.577v-2.234c-3.338.726-4.033-1.416-4.033-1.416-.546-1.387-1.333-1.756-1.333-1.756-1.089-.745.083-.729.083-.729 1.205.084 1.839 1.237 1.839 1.237 1.07 1.834 2.807 1.304 3.492.997.107-.775.418-1.305.762-1.604-2.665-.305-5.467-1.334-5.467-5.931 0-1.311.469-2.381 1.236-3.221-.124-.303-.535-1.524.117-3.176 0 0 1.008-.322 3.301 1.23.957-.266 1.983-.399 3.003-.404 1.02.005 2.047.138 3.006.404 2.291-1.552 3.297-1.23 3.297-1.23.653 1.653.242 2.874.118 3.176.77.84 1.235 1.911 1.235 3.221 0 4.609-2.807 5.624-5.479 5.921.43.372.823 1.102.823 2.222v3.293c0 .319.192.694.801.576 4.765-1.589 8.199-6.086 8.199-11.386 0-6.627-5.373-12-12-12z"/></svg>`;

export type PreloaderHandoffMode = 'portal' | 'quick' | 'reduced';

interface PreloaderProps {
  onComplete?: () => void;
}

// In-memory only: resets on every full browser refresh (F5/reload) so the 3D welcome plays again,
// while skipping cleanly during client-side route navigation (e.g. returning from /activity).
let hasPlayedOnce = false;

/** Builds a dark studio softbox environment texture for specular metallic bevel reflections. */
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
    addSoftbox(0xffffff, 4.1, [0, 9.4, 3.2], [Math.PI / 2, 0, 0], [16, 3.2]),
    addSoftbox(0xd6e4f7, 2.0, [-9.5, 4.6, 4.4], [0, Math.PI / 2.35, 0], [6.5, 4.8]),
    addSoftbox(0xf0640d, 4.0, [9.2, 3.0, -1.2], [0, -Math.PI / 2.15, 0], [6.8, 3.8]),
    addSoftbox(0xff7728, 1.8, [0, 3.6, -12], [0, 0, 0], [11, 2.2]),
    addSoftbox(0xb01205, 1.5, [0, -4.5, -8.5], [Math.PI / 5, 0, 0], [10, 2.0]),
  ];

  const envRT = pmrem.fromScene(envScene, 0.032);
  panelGeo.dispose();
  mats.forEach((m) => m.dispose());
  pmrem.dispose();
  return envRT;
}

export default function Preloader({ onComplete }: PreloaderProps) {
  const [skip] = useState(() => hasPlayedOnce);
  const [done, setDone] = useState(skip);
  const [showControls, setShowControls] = useState(false);
  const [isPaused, setIsPaused] = useState(false);

  const rootRef = useRef<HTMLDivElement | null>(null);
  const backdropRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const irisRingRef = useRef<HTMLDivElement | null>(null);
  const emberVeilRef = useRef<HTMLDivElement | null>(null);
  const captionOneRef = useRef<HTMLDivElement | null>(null);
  const captionTwoRef = useRef<HTMLDivElement | null>(null);
  const skipBtnRef = useRef<HTMLButtonElement | null>(null);

  const lenis = useLenis();
  const lenisRef = useRef(lenis);
  const completeRef = useRef(onComplete);
  const handoffRef = useRef(skip);
  const unlockedRef = useRef(skip);
  const skipActionRef = useRef<(() => void) | null>(null);
  const togglePauseRef = useRef<(() => void) | null>(null);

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

  const handlePauseToggle = useCallback(() => {
    togglePauseRef.current?.();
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
        /* never block scroll unlock */
      }
    };

    // Returning via client-side navigation: restore Hero immediately.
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
    let paused = false;
    let stopRenderLoop = false;
    let unmountTimer: number | undefined;
    let pauseKeepAliveId: number | undefined;
    let idleHandle: number | undefined;
    let initRafId = 0;
    let bootTimerId: number | undefined;
    let cleanupScene: (() => void) | null = null;
    let activeTimeline: gsap.core.Timeline | null = null;

    const clearPauseKeepAlive = () => {
      if (pauseKeepAliveId !== undefined) {
        window.clearInterval(pauseKeepAliveId);
        pauseKeepAliveId = undefined;
      }
    };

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

    const togglePause = () => {
      if (skipped || unlockedRef.current || !activeTimeline) return;
      paused = !paused;
      setIsPaused(paused);
      if (paused) {
        activeTimeline.pause();
        // Keep Hero's 12s safety fallback from prematurely firing while user intentionally inspects a paused frame.
        clearPauseKeepAlive();
        pauseKeepAliveId = window.setInterval(() => {
          if (paused && !disposed && !skipped && !handoffRef.current) {
            window.dispatchEvent(new CustomEvent('preloader:ready'));
          }
        }, 6000);
      } else {
        clearPauseKeepAlive();
        window.dispatchEvent(new CustomEvent('preloader:ready'));
        activeTimeline.resume();
      }
    };
    togglePauseRef.current = togglePause;

    const triggerSkip = () => {
      if (skipped || unlockedRef.current) return;
      skipped = true;
      paused = false;
      stopRenderLoop = true;
      clearPauseKeepAlive();
      window.cancelAnimationFrame(initRafId);
      if (bootTimerId !== undefined) window.clearTimeout(bootTimerId);
      setShowControls(false);
      setIsPaused(false);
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
      } else if (e.code === 'Space' && document.activeElement !== skipBtnRef.current) {
        // Avoid double-triggering if the Pause button itself is focused (native button click handles Space).
        const activeTag = document.activeElement?.tagName;
        if (activeTag !== 'BUTTON') {
          e.preventDefault();
          togglePause();
        }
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
          alpha: false,
          powerPreference: 'high-performance',
        });
      } catch {
        setShowControls(false);
        runCalmFallback();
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
        if (aspect < 1) return Math.min(3.85, 1.76 / aspect);
        if (aspect < 1.48) return 1.52 / aspect;
        return 1;
      };

      const initW = window.innerWidth;
      const initH = window.innerHeight;
      let vpScale = getViewportScale(initW, initH);

      const cpuCores = typeof navigator !== 'undefined' ? navigator.hardwareConcurrency || 8 : 8;
      const isLowPower = initW < 768 || cpuCores <= 4;
      const enableReflection = !isLowPower;
      const pixelRatio = Math.min(window.devicePixelRatio || 1, isLowPower ? 1.25 : 1.5);

      renderer.setPixelRatio(pixelRatio);
      renderer.setSize(initW, initH, false);
      renderer.toneMapping = THREE.ACESFilmicToneMapping;
      renderer.toneMappingExposure = 1.2;
      renderer.shadowMap.enabled = false;
      renderer.localClippingEnabled = true;

      const scene = new THREE.Scene();
      scene.background = new THREE.Color(0x050505);
      const fog = new THREE.Fog(0x050505, 9.5 * vpScale, 9.5 * vpScale + 18);
      scene.fog = fog;

      const envRT = createStudioEnvironment(renderer);
      scene.environment = envRT.texture;

      const camera = new THREE.PerspectiveCamera(38, initW / Math.max(1, initH), 0.1, 120);

      const clipAbove = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0.002);
      const clipBelow = new THREE.Plane(new THREE.Vector3(0, -1, 0), 0.002);

      // Studio Lighting Rig
      const ambient = new THREE.AmbientLight(0xffffff, 0.34);
      scene.add(ambient);

      const keyLight = new THREE.DirectionalLight(0xfff8f2, 2.75);
      keyLight.position.set(3.4, 8.8, 7.4);
      scene.add(keyLight);

      const rimBackLight = new THREE.DirectionalLight(0xff6b1a, 2.45);
      rimBackLight.position.set(-4.2, 4.6, -7.2);
      scene.add(rimBackLight);

      const coolFillLight = new THREE.DirectionalLight(0xc2d4ec, 1.15);
      coolFillLight.position.set(-6.5, 3.6, 5.5);
      scene.add(coolFillLight);

      const emberLight = new THREE.PointLight(0xf0640d, 11, 10.5, 1.85);
      emberLight.position.set(-3.4, 1.25, 1.45);
      scene.add(emberLight);

      const sweepLight = new THREE.PointLight(0xff8c3a, 0, 12, 1.6);
      sweepLight.position.set(-4.5, 1.5, -3.2);
      scene.add(sweepLight);

      // Reflective Honed Obsidian Floor (custom shader with distance reflection fade & ember spill)
      const floorGeo = trackGeo(new THREE.PlaneGeometry(76, 76));
      const floorMat = trackMat(createObsidianFloorMaterial(enableReflection));
      floorMat.depthWrite = !enableReflection;
      const floorMesh = new THREE.Mesh(floorGeo, floorMat);
      floorMesh.rotation.x = -Math.PI / 2;
      floorMesh.position.y = 0;
      floorMesh.renderOrder = 1;
      scene.add(floorMesh);

      const mainStage = new THREE.Group();
      const reflectStage = new THREE.Group();
      reflectStage.scale.y = -1;
      reflectStage.position.y = -0.005;
      reflectStage.visible = enableReflection;
      scene.add(mainStage);
      if (enableReflection) {
        scene.add(reflectStage);
      }

      const fontLoader = new FontLoader();
      const font = fontLoader.parse(HOST_GROTESK_3D_FONT);

      const makeMaterials = (clipPlane: THREE.Plane) => {
        const whiteFront = trackMat(
          new THREE.MeshStandardMaterial({
            color: 0xf4f4f5,
            metalness: 0.34,
            roughness: 0.16,
            envMapIntensity: 1.42,
            clippingPlanes: [clipPlane],
          })
        );
        const darkMetallicSide = trackMat(
          new THREE.MeshStandardMaterial({
            color: 0x1f1c1a,
            metalness: 0.94,
            roughness: 0.17,
            envMapIntensity: 1.72,
            clippingPlanes: [clipPlane],
          })
        );
        const emberFront = trackMat(
          new THREE.MeshStandardMaterial({
            color: 0xf0640d,
            emissive: 0x5c1a00,
            emissiveIntensity: 0.48,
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
            roughness: 0.17,
            envMapIntensity: 1.55,
            clippingPlanes: [clipPlane],
          })
        );
        const coinBody = trackMat(
          new THREE.MeshStandardMaterial({
            color: 0x111113,
            metalness: 0.92,
            roughness: 0.18,
            envMapIntensity: 1.62,
            clippingPlanes: [clipPlane],
          })
        );
        const coinRim = trackMat(
          new THREE.MeshStandardMaterial({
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
            metalness: 0.82,
            roughness: 0.11,
            envMapIntensity: 1.6,
            clippingPlanes: [clipPlane],
          })
        );
        const darkArch = trackMat(
          new THREE.MeshStandardMaterial({
            color: 0x141212,
            metalness: 0.95,
            roughness: 0.15,
            envMapIntensity: 1.8,
            clippingPlanes: [clipPlane],
          })
        );
        const calibrationRing = trackMat(
          new THREE.MeshStandardMaterial({
            color: 0xd4d4d8,
            metalness: 0.88,
            roughness: 0.16,
            envMapIntensity: 1.55,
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

      const matsMain = makeMaterials(clipAbove);
      const matsRefl = enableReflection ? makeMaterials(clipBelow) : null;

      // Extruded 3D GitHub Octocat Emblem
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
        new THREE.CylinderGeometry(COIN_R - 0.02, COIN_R - 0.02, COIN_THICK, isLowPower ? 32 : 48)
      );
      coinDiscGeo.rotateX(Math.PI / 2);
      const coinRimGeo = trackGeo(
        new THREE.TorusGeometry(COIN_R - 0.022, 0.044, isLowPower ? 14 : 20, isLowPower ? 40 : 56)
      );
      const coinInnerRingGeo = trackGeo(
        new THREE.TorusGeometry(COIN_R - 0.095, 0.011, 10, isLowPower ? 32 : 44)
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

      // --- FOREGROUND STAGE (z = 0): SUTANNN13 + Sculpted GitHub Coin + Shader Rail & Shockwave ---
      const fgMain = new THREE.Group();
      const fgRefl = enableReflection ? new THREE.Group() : null;
      mainStage.add(fgMain);
      if (fgRefl) reflectStage.add(fgRefl);

      const wordmark3D = buildWord3D(WORDMARK, 0.8, 0.22, 0.028, 0.017, 0.078, ACCENT_FROM);
      const coinGap = 0.42;
      const pairShiftX = -(COIN_R + coinGap * 0.5);
      wordmark3D.containerMain.position.x = pairShiftX;
      fgMain.add(wordmark3D.containerMain);
      if (wordmark3D.containerRefl && fgRefl) {
        wordmark3D.containerRefl.position.x = pairShiftX;
        fgRefl.add(wordmark3D.containerRefl);
      }

      const wordLeftX = pairShiftX - wordmark3D.totalWidth / 2;
      const wordRightX = pairShiftX + wordmark3D.totalWidth / 2;
      const coinStartX = wordLeftX + COIN_R * 0.35;
      const coinEndX = wordRightX + coinGap + COIN_R;
      const rollDist = coinEndX - coinStartX;

      const buildCoin = (mats: ReturnType<typeof makeMaterials>) => {
        const travel = new THREE.Group();
        const bounce = new THREE.Group();
        const roll = new THREE.Group();
        const flip = new THREE.Group();
        const coreGroup = new THREE.Group();
        travel.add(bounce);
        bounce.add(roll);
        roll.add(flip);
        flip.add(coreGroup);

        const rimMesh = new THREE.Mesh(coinRimGeo, mats.coinRim);
        flip.add(rimMesh);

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
        coreGroup.add(octoMesh);

        const backBadge = new THREE.Mesh(back13Geo, mats.coinRim);
        backBadge.rotation.y = Math.PI;
        backBadge.position.z = -COIN_THICK / 2 - 0.014;
        coreGroup.add(backBadge);

        return { travel, bounce, roll, flip, coreGroup, rimMesh };
      };

      const coinMain = buildCoin(matsMain);
      mainStage.add(coinMain.travel);
      const coinRefl = enableReflection && matsRefl ? buildCoin(matsRefl) : null;
      if (coinRefl) reflectStage.add(coinRefl.travel);

      const COIN_LANE_Z = 0.28;

      // Floor contact shadow + ember glow coupled dynamically to coin height
      const contactGeo = trackGeo(new THREE.PlaneGeometry(1.75, 1.75));
      const contactMat = trackMat(createContactGlowMaterial());
      const contactMesh = new THREE.Mesh(contactGeo, contactMat);
      contactMesh.rotation.x = -Math.PI / 2;
      contactMesh.position.set(coinStartX, 0.003, COIN_LANE_Z);
      contactMesh.renderOrder = 2;
      scene.add(contactMesh);

      // Impact shockwave ring triggered at coin strike
      const shockGeo = trackGeo(new THREE.PlaneGeometry(5.2, 5.2));
      const shockMat = trackMat(createShockwaveMaterial());
      const shockMesh = new THREE.Mesh(shockGeo, shockMat);
      shockMesh.rotation.x = -Math.PI / 2;
      shockMesh.position.set(coinStartX, 0.004, COIN_LANE_Z);
      shockMesh.renderOrder = 3;
      scene.add(shockMesh);

      // Molten ember energy groove traced beneath the rolling coin
      const railLen = coinEndX + COIN_R - (wordLeftX - 0.12);
      const railGeo = trackGeo(new THREE.PlaneGeometry(railLen, 0.18));
      const railMat = trackMat(createEmberRailMaterial());
      const railMesh = new THREE.Mesh(railGeo, railMat);
      railMesh.rotation.x = -Math.PI / 2;
      railMesh.position.set(wordLeftX - 0.12 + railLen / 2, 0.005, COIN_LANE_Z);
      railMesh.renderOrder = 4;
      scene.add(railMesh);

      // --- DEPTH STAGE (z = -4.55 WELCOME framed in front of z = -5.65 Portal Ring) ---
      const WELCOME_Z = -4.55;
      const PORTAL_Z = -5.65;
      const PORTAL_Y = 0.66;
      const PORTAL_RADIUS = 2.45;
      const COIN_TO_PORTAL_SCALE = COIN_R / PORTAL_RADIUS; // ~0.1837 -> exact geometric match at handoff

      const archGeo = trackGeo(
        new THREE.TorusGeometry(PORTAL_RADIUS, 0.068, isLowPower ? 16 : 24, isLowPower ? 56 : 80)
      );
      const archEmberArcGeo = trackGeo(
        new THREE.TorusGeometry(
          PORTAL_RADIUS,
          0.077,
          isLowPower ? 14 : 20,
          isLowPower ? 40 : 60,
          Math.PI * 0.58
        )
      );
      const archChromeArcGeo = trackGeo(
        new THREE.TorusGeometry(
          PORTAL_RADIUS,
          0.072,
          isLowPower ? 12 : 16,
          isLowPower ? 28 : 42,
          Math.PI * 0.28
        )
      );
      const archInnerHairGeo = trackGeo(
        new THREE.TorusGeometry(PORTAL_RADIUS - 0.24, 0.017, 10, isLowPower ? 56 : 80)
      );

      const buildPortalRig = (mats: ReturnType<typeof makeMaterials>) => {
        const root = new THREE.Group();
        root.position.set(0, PORTAL_Y, PORTAL_Z);
        root.visible = false;

        const outerGroup = new THREE.Group();
        outerGroup.add(new THREE.Mesh(archGeo, mats.darkArch));
        outerGroup.add(new THREE.Mesh(archEmberArcGeo, mats.coinRim));

        const chromeArc = new THREE.Mesh(archChromeArcGeo, mats.chromeSilver);
        chromeArc.rotation.z = Math.PI * 1.1;
        outerGroup.add(chromeArc);

        const innerRing = new THREE.Mesh(archInnerHairGeo, mats.calibrationRing);
        root.add(outerGroup, innerRing);
        return { root, outerGroup, innerRing };
      };

      const portalMain = buildPortalRig(matsMain);
      mainStage.add(portalMain.root);
      const portalRefl = enableReflection && matsRefl ? buildPortalRig(matsRefl) : null;
      if (portalRefl) reflectStage.add(portalRefl.root);

      // Monumental 3D WELCOME recessed at z = -4.55, rising as the portal opens behind it
      const welcome3D = buildWord3D(WELCOME_WORD, 0.96, 0.36, 0.038, 0.024, 0.092, -1);
      welcome3D.containerMain.position.set(0, 0, WELCOME_Z);
      welcome3D.containerMain.visible = false;
      mainStage.add(welcome3D.containerMain);
      if (welcome3D.containerRefl) {
        welcome3D.containerRefl.position.set(0, 0, WELCOME_Z);
        welcome3D.containerRefl.visible = false;
        reflectStage.add(welcome3D.containerRefl);
      }

      // Volumetric Ember Portal Halo behind the Portal Ring (matches Hero's radial ember palette)
      const haloGeo = trackGeo(new THREE.PlaneGeometry(13.2, 13.2));
      const haloMat = trackMat(createPortalHaloMaterial());
      const haloMesh = new THREE.Mesh(haloGeo, haloMat);
      haloMesh.position.set(0, PORTAL_Y, PORTAL_Z - 0.65);
      haloMesh.renderOrder = 5;
      scene.add(haloMesh);

      // Atmospheric ember & silver dust motes with forward warp-stretch uniform
      const particles = createEmberParticles(isLowPower ? 75 : 155);
      trackGeo(particles.geometry);
      trackMat(particles.material);
      particles.material.uniforms.uPixelRatio.value = pixelRatio;
      particles.points.renderOrder = 6;
      scene.add(particles.points);

      // --- CONTINUOUS ONE-TAKE SPLINE CAMERA & COIN ARC CURVES ---
      const camPosCurve = new THREE.CatmullRomCurve3(
        [
          new THREE.Vector3(coinStartX + 1.05, 1.38, 5.15), // 0.00: Balanced 3/4 framing of coin strike + shockwave
          new THREE.Vector3(-0.22, 1.15, 7.65), // 0.22: Sweeping low along SUTANNN13
          new THREE.Vector3(0.18, 1.18, 7.95), // 0.42: Full SUTANNN13 + Coin framed with generous desktop & mobile margins
          new THREE.Vector3(0.42, 1.38, 4.95), // 0.58: Banking crane dive following coin arc
          new THREE.Vector3(0.0, 0.96, 2.25), // 0.75: Full obsidian-ember Portal Ring framing WELCOME dead-center
          new THREE.Vector3(0.0, 0.72, -2.65), // 0.89: Accelerating through WELCOME into expanding aperture
          new THREE.Vector3(0.0, 0.58, -6.95), // 1.00: Plunging past Portal Ring into Hero light
        ],
        false,
        'centripetal'
      );

      const camLookCurve = new THREE.CatmullRomCurve3(
        [
          new THREE.Vector3(coinStartX + 0.55, 0.58, 0.18),
          new THREE.Vector3(-0.08, 0.52, 0.06),
          new THREE.Vector3(0.0, 0.55, -0.15),
          new THREE.Vector3(0.04, 0.72, PORTAL_Z * 0.65),
          new THREE.Vector3(0.0, 0.66, PORTAL_Z),
          new THREE.Vector3(0.0, 0.6, PORTAL_Z - 1.8),
          new THREE.Vector3(0.0, 0.56, PORTAL_Z - 5.2),
        ],
        false,
        'centripetal'
      );

      // Smooth parabolic 3D flight path from coin landing spot straight into Portal center
      const coinArcCurve = new THREE.QuadraticBezierCurve3(
        new THREE.Vector3(coinEndX, COIN_R, 0),
        new THREE.Vector3(coinEndX * 0.34, 2.48, PORTAL_Z * 0.48),
        new THREE.Vector3(0, PORTAL_Y, PORTAL_Z)
      );

      // Initial hidden / recessed transforms
      wordmark3D.rigs.forEach((r) => {
        r.main.position.y = -1.28;
        r.main.rotation.set(-0.46, 0, -0.06);
        if (r.refl) {
          r.refl.position.y = -1.28;
          r.refl.rotation.set(-0.46, 0, -0.06);
        }
      });
      welcome3D.rigs.forEach((r) => {
        r.main.position.y = -1.48;
        r.main.rotation.set(-0.38, 0, 0);
        if (r.refl) {
          r.refl.position.y = -1.48;
          r.refl.rotation.set(-0.38, 0, 0);
        }
      });

      gsap.set(captionOneRef.current, { autoAlpha: 0, y: 10 });
      gsap.set(captionTwoRef.current, { autoAlpha: 0, y: 10 });
      gsap.set(canvasRef.current, { opacity: 1, scale: 1, y: 0 });
      if (irisRingRef.current) {
        gsap.set(irisRingRef.current, { opacity: 0, scale: 0.08, force3D: true });
      }
      if (emberVeilRef.current) {
        gsap.set(emberVeilRef.current, { opacity: 0, scale: 0.72, force3D: true });
      }

      // Pre-compile all shaders while static #050505 backdrop masks the canvas
      portalMain.root.visible = true;
      if (portalRefl) portalRefl.root.visible = true;
      welcome3D.containerMain.visible = true;
      if (welcome3D.containerRefl) welcome3D.containerRefl.visible = true;
      renderer.compile(scene, camera);
      portalMain.root.visible = false;
      if (portalRefl) portalRefl.root.visible = false;
      welcome3D.containerMain.visible = false;
      if (welcome3D.containerRefl) welcome3D.containerRefl.visible = false;

      // Synchronized Animation State Proxies
      const camCtrl = {
        u: 0,
        fov: 38,
        zScaleBlend: 0,
        breathWeight: 1,
      };

      const coinState = {
        mode: 0, // 0 = floor kinematics, 1 = 3D flight arc to portal
        x: coinStartX,
        y: 4.35,
        z: COIN_LANE_Z,
        arcT: 0,
        sx: 0.9,
        sy: 1.12,
        tiltZ: 0.16,
        pitchX: 0,
        flipY: 0,
        coreScale: 1,
        rimScale: 1,
        visible: 1,
      };

      const portalState = {
        scale: COIN_TO_PORTAL_SCALE,
        rotX: 0.24,
        rotY: -0.28,
        rotZ: 0.15,
        innerRotZ: 0,
        haloIntensity: 0,
        coreBloom: 0,
        floorSpill: 0,
      };

      const fxState = {
        shockProgress: 0,
        shockIntensity: 0,
        railProgress: 0,
        railFade: 0,
        particleOpacity: 0,
        particleWarp: 0,
      };

      const irisState = {
        progress: 0, // 0 = closed WebGL frame, 1 = full center-out circular portal open into Hero
      };

      const applyCanvasIrisMask = (p: number) => {
        const el = canvasRef.current;
        if (!el) return;
        if (p <= 0.002) {
          el.style.maskImage = 'none';
          el.style.webkitMaskImage = 'none';
          return;
        }
        const inner = (p * 128).toFixed(2);
        const mid = Math.min(155, p * 128 + 11).toFixed(2);
        const outer = Math.min(168, p * 128 + 25).toFixed(2);
        const mask = `radial-gradient(circle at 50% 50%, transparent ${inner}%, rgba(0,0,0,0.45) ${mid}%, #000 ${outer}%)`;
        el.style.maskImage = mask;
        el.style.webkitMaskImage = mask;
      };

      // Subtle pointer parallax on fine-pointer desktop only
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

      // --- 8.00-SECOND ONE-TAKE KINETIC FORGE + DIRECTIONAL HERO PORTAL IRIS TIMELINE ---
      const tl = gsap.timeline({
        paused: true,
        onComplete: () => {
          if (skipped) return;
          stopRenderLoop = true;
          clearPauseKeepAlive();
          setShowControls(false);
          setIsPaused(false);
          dispatchComplete('portal');
          lenisRef.current?.start();
          if (rootRef.current) {
            rootRef.current.style.visibility = 'hidden';
          }
          scheduleDeferredDispose(1200);
        },
      });
      activeTimeline = tl;

      // PHASE 1 (0.00s -> 1.15s): Weighted Coin Drop + Floor Impact Shockwave + Settle
      tl.to(fxState, { particleOpacity: 0.85, duration: 0.9, ease: 'power2.out' }, 0.06)
        .to(coinState, { y: COIN_R, duration: 0.98, ease: 'bounce.out' }, 0.04)
        .to(coinState, { tiltZ: 0, duration: 0.65, ease: 'power2.out' }, 0.04)
        .to(coinState, { sx: 1.16, sy: 0.84, duration: 0.08, ease: 'power2.in' }, 0.34)
        .to(coinState, { sx: 0.95, sy: 1.05, duration: 0.11, ease: 'power2.out' }, 0.42)
        .to(coinState, { sx: 1, sy: 1, duration: 0.15, ease: 'power2.out' }, 0.53)
        // Impact shockwave bursts cleanly on first obsidian strike
        .set(fxState, { shockProgress: 0, shockIntensity: 1.5 }, 0.38)
        .to(fxState, { shockProgress: 1, duration: 1.25, ease: 'power3.out' }, 0.38)
        .to(fxState, { shockIntensity: 0, duration: 1.15, ease: 'power2.out' }, 0.46)
        // Continuous camera spline segment 1
        .to(camCtrl, { u: 0.14, duration: 1.15, ease: 'power2.out' }, 0);

      // PHASE 2 (1.15s -> 3.50s): True-Kinematics Roll + Organic SUTANNN13 Wave + Heroic Coin Showcase
      const rollStart = 1.15;
      const rollDur = 1.65;

      tl.to(
        coinState,
        { x: coinEndX, duration: rollDur, ease: 'power2.inOut' },
        rollStart
      )
        // Glide coin smoothly back to z=0 once clear of 13 so it lands coplanar beside SUTANNN13
        .to(
          coinState,
          { z: 0, duration: 0.38, ease: 'power2.out' },
          rollStart + rollDur - 0.28
        )
        .to(
          fxState,
          { railFade: 1, duration: 0.22, ease: 'power2.out' },
          rollStart
        )
        .to(
          fxState,
          { railProgress: 1, duration: rollDur, ease: 'power2.inOut' },
          rollStart
        )
        .to(
          camCtrl,
          { u: 0.42, duration: rollDur + 0.32, ease: 'sine.inOut' },
          rollStart
        )
        .to(
          emberLight.position,
          { x: coinEndX + 0.4, y: 0.94, z: 1.4, duration: rollDur, ease: 'power2.inOut' },
          rollStart
        )
        // Leisurely 360-degree heroic glint spin + identity caption so full wordmark breathes
        .to(
          coinState,
          { flipY: Math.PI * 2, duration: 0.68, ease: 'power2.inOut' },
          rollStart + rollDur - 0.06
        )
        .to(
          captionOneRef.current,
          { autoAlpha: 1, y: 0, duration: 0.44, ease: 'power3.out' },
          rollStart + rollDur - 0.16
        );

      wordmark3D.rigs.forEach((rig) => {
        const worldX = rig.xPos + pairShiftX;
        const ratio = Math.min(0.94, Math.max(0, (worldX - coinStartX) / Math.max(0.1, rollDist)));
        const tAt = rollStart + 0.08 + ratio * (rollDur - 0.22);
        const posTargets = rig.refl ? [rig.main.position, rig.refl.position] : [rig.main.position];
        const rotTargets = rig.refl ? [rig.main.rotation, rig.refl.rotation] : [rig.main.rotation];
        tl.to(posTargets, { y: 0, duration: 0.62, ease: 'back.out(1.26)' }, tAt).to(
          rotTargets,
          { x: 0, z: 0, duration: 0.56, ease: 'power3.out' },
          tAt
        );
      });

      // PHASE 3 (3.55s -> 6.35s): Coin-to-Portal Metamorphosis + Corridor Parting + Monumental WELCOME Hold
      const launchAt = 3.55;
      const arcDur = 1.08;
      const morphAt = launchAt + arcDur - 0.08; // 4.55s: coin reaches exact Portal center

      tl.to(captionOneRef.current, { autoAlpha: 0, y: -8, duration: 0.34, ease: 'power2.in' }, launchAt + 0.06)
        .to(fxState, { railFade: 0, duration: 0.52, ease: 'power2.inOut' }, launchAt + 0.05)
        // Coin launches onto 3D Bezier arc straight into depth center (zero hard cut)
        .set(coinState, { mode: 1 }, launchAt)
        .to(coinState, { arcT: 1, duration: arcDur, ease: 'power2.inOut' }, launchAt)
        .to(
          coinState,
          { flipY: Math.PI * 6, pitchX: 0.28, duration: arcDur, ease: 'power2.inOut' },
          launchAt
        )
        // Camera cranes continuously along the spline following the coin into the depth chamber
        .to(camCtrl, { u: 0.72, duration: 1.65, ease: 'power2.inOut' }, launchAt - 0.05)
        // Slow-glide cinematic showcase so WELCOME + rotating portal ring breathe cleanly
        .to(camCtrl, { u: 0.78, duration: 1.2, ease: 'sine.inOut' }, launchAt + 1.6)
        .to(
          emberLight.position,
          { x: 0, y: 1.05, z: PORTAL_Z + 1.4, duration: 1.2, ease: 'power2.inOut' },
          launchAt
        );

      // Foreground SUTANNN13 parts left & right around the advancing lens, then tucks beneath the obsidian seam
      wordmark3D.rigs.forEach((rig, idx) => {
        const worldX = rig.xPos + pairShiftX;
        const side = worldX < 0 ? -1 : 1;
        const distFromMid = Math.abs(worldX);
        const tPart = launchAt + 0.12 + Math.min(0.28, idx * 0.024);
        const posTargets = rig.refl ? [rig.main.position, rig.refl.position] : [rig.main.position];
        const rotTargets = rig.refl ? [rig.main.rotation, rig.refl.rotation] : [rig.main.rotation];
        tl.to(
          posTargets,
          {
            x: rig.xPos + side * (3.25 + distFromMid * 0.58),
            y: -1.18,
            z: 0.75,
            duration: 0.96,
            ease: 'power2.in',
          },
          tPart
        ).to(
          rotTargets,
          { y: side * 0.45, x: 0.18, duration: 0.88, ease: 'power2.in' },
          tPart
        );
      });

      tl.call(
        () => {
          fgMain.visible = false;
          if (fgRefl) fgRefl.visible = false;
        },
        [],
        launchAt + 1.38
      );

      // Exact geometric handoff: Coin rim expands seamlessly into the obsidian-ember Portal Aperture
      tl.call(
        () => {
          portalMain.root.visible = true;
          if (portalRefl) portalRefl.root.visible = true;
          welcome3D.containerMain.visible = true;
          if (welcome3D.containerRefl) welcome3D.containerRefl.visible = true;
        },
        [],
        morphAt
      )
        .to(coinState, { coreScale: 0.001, rimScale: 1.42, duration: 0.24, ease: 'power2.in' }, morphAt)
        .set(coinState, { visible: 0 }, morphAt + 0.22)
        .to(
          portalState,
          {
            scale: 1.0,
            rotX: 0.04,
            rotY: 0.04,
            rotZ: 0.92,
            innerRotZ: -0.82,
            haloIntensity: 0.88,
            floorSpill: 0.86,
            duration: 1.2,
            ease: 'expo.out',
          },
          morphAt
        )
        // Continuous slow counter-rotation during the WELCOME showcase hold
        .to(
          portalState,
          {
            rotZ: 1.18,
            innerRotZ: -1.12,
            duration: 0.75,
            ease: 'sine.inOut',
          },
          morphAt + 1.15
        )
        // Specular ember light sweep across WELCOME bevels
        .set(sweepLight, { intensity: 16 }, morphAt + 0.14)
        .fromTo(
          sweepLight.position,
          { x: -5.2, y: 1.48, z: WELCOME_Z + 1.9 },
          { x: 5.2, y: 1.15, z: WELCOME_Z + 2.0, duration: 1.32, ease: 'sine.inOut' },
          morphAt + 0.14
        )
        .to(
          captionTwoRef.current,
          { autoAlpha: 1, y: 0, duration: 0.42, ease: 'power3.out' },
          morphAt + 0.34
        );

      // Center-out monumental wave reveal for WELCOME inside the opening aperture
      const welcomeMid = (WELCOME_WORD.length - 1) / 2;
      welcome3D.rigs.forEach((rig, idx) => {
        const distCenter = Math.abs(idx - welcomeMid);
        const tAt = morphAt + 0.12 + distCenter * 0.068;
        const posTargets = rig.refl ? [rig.main.position, rig.refl.position] : [rig.main.position];
        const rotTargets = rig.refl ? [rig.main.rotation, rig.refl.rotation] : [rig.main.rotation];
        tl.to(posTargets, { y: 0, duration: 0.82, ease: 'expo.out' }, tAt).to(
          rotTargets,
          { x: 0, duration: 0.76, ease: 'expo.out' },
          tAt
        );
      });

      // PHASE 4 (6.35s -> 8.00s): Directional Portal Fly-Through + Expanding Radial Iris into Hero Section
      const exitAt = 6.35;
      const handoffAt = 7.36; // Hero rises immediately; TechText begins at 7.36 + 0.42 = 7.78s

      tl.to(captionTwoRef.current, { autoAlpha: 0, y: 8, duration: 0.28, ease: 'power2.out' }, exitAt)
        .call(
          () => {
            setShowControls(false);
          },
          [],
          exitAt
        )
        // Camera accelerates straight through WELCOME and the expanding obsidian-ember Portal Ring
        .to(camCtrl, { u: 1.0, duration: 1.4, ease: 'power3.in' }, exitAt)
        .to(camCtrl, { fov: 68, zScaleBlend: 1, breathWeight: 0, duration: 1.36, ease: 'power3.in' }, exitAt)
        .to(
          portalState,
          {
            scale: 3.05,
            rotX: 0,
            rotY: 0,
            rotZ: 1.95,
            innerRotZ: -1.9,
            haloIntensity: 1.35,
            coreBloom: 1.0,
            floorSpill: 1.3,
            duration: 1.32,
            ease: 'power3.in',
          },
          exitAt + 0.04
        )
        .to(fxState, { particleWarp: 1.0, duration: 1.28, ease: 'power3.in' }, exitAt + 0.05)
        .to(emberLight, { intensity: 25, duration: 0.72, ease: 'sine.out' }, exitAt + 0.1)
        .to(
          emberLight.position,
          { x: 0, y: 0.78, z: WELCOME_Z + 0.6, duration: 0.84, ease: 'power2.inOut' },
          exitAt + 0.08
        );

      // Gentle lateral parting of WELCOME so the lens glides smoothly between the letters into the portal core
      welcome3D.rigs.forEach((rig) => {
        const side = rig.xPos < -0.05 ? -1 : rig.xPos > 0.05 ? 1 : 0;
        const posTargets = rig.refl ? [rig.main.position, rig.refl.position] : [rig.main.position];
        tl.to(
          posTargets,
          {
            x: rig.xPos + side * 1.18,
            y: side === 0 ? 0.52 : 0.08,
            duration: 1.0,
            ease: 'power3.in',
          },
          exitAt + 0.14
        );
      });

      // Directional Hero Arrival: center-out circular portal iris + expanding ember light crest
      tl.call(
        () => {
          dispatchHandoff('portal');
        },
        [],
        handoffAt // 7.36s
      )
        // Warm radial ember bridge blooms from portal center right as Hero arrives behind it
        .to(
          emberVeilRef.current,
          {
            opacity: 0.52,
            scale: 1.15,
            duration: 0.24,
            ease: 'power2.out',
            force3D: true,
          },
          handoffAt - 0.14 // 7.22s
        )
        .to(
          emberVeilRef.current,
          {
            opacity: 0,
            scale: 1.85,
            duration: 0.44,
            ease: 'power2.inOut',
            force3D: true,
          },
          handoffAt + 0.12 // 7.48s -> 7.92s
        )
        // Feathered radial iris opens out of the 3D portal throat, revealing Hero portrait & stage directly inside
        .to(
          irisState,
          {
            progress: 1,
            duration: 0.44,
            ease: 'power3.inOut',
            onUpdate: () => applyCanvasIrisMask(irisState.progress),
          },
          handoffAt // 7.36s -> 7.80s
        )
        .to(
          canvasRef.current,
          {
            scale: 1.09,
            opacity: 0,
            duration: 0.42,
            ease: 'power2.inOut',
            force3D: true,
          },
          handoffAt + 0.04 // 7.40s -> 7.82s
        )
        // Luminous ember aperture ring rides the opening iris perimeter straight out past the screen edge
        .to(
          irisRingRef.current,
          {
            opacity: 0.92,
            scale: 0.65,
            duration: 0.16,
            ease: 'power2.out',
            force3D: true,
          },
          handoffAt // 7.36s -> 7.52s
        )
        .to(
          irisRingRef.current,
          {
            opacity: 0,
            scale: 3.1,
            duration: 0.48,
            ease: 'power3.out',
            force3D: true,
          },
          handoffAt + 0.16 // 7.52s -> 8.00s
        )
        // Stop WebGL right at 7.78s (exact moment Hero TechText wakes up) so GPU stays 100% free for Hero
        .call(
          () => {
            stopRenderLoop = true;
            if (canvasRef.current) {
              canvasRef.current.style.visibility = 'hidden';
            }
          },
          [],
          handoffAt + 0.42 // 7.78s
        )
        .call(
          () => {
            dispatchComplete('portal');
            lenisRef.current?.start();
          },
          [],
          8.0 // 8.00s exact completion
        );

      // --- 60FPS DAMPED RENDER LOOP ---
      const targetPos = new THREE.Vector3();
      const targetLook = new THREE.Vector3();
      const smoothPos = camPosCurve.getPoint(0).clone();
      const smoothLook = camLookCurve.getPoint(0).clone();
      const prevSmoothPos = smoothPos.clone();
      const arcPoint = new THREE.Vector3();

      let smoothRoll = 0;
      let lastTime = performance.now();
      let elapsed = 0;
      let rafId = 0;

      const syncAndRender = (now: number) => {
        if (stopRenderLoop || disposed) return;

        const dt = Math.min(0.05, Math.max(0.001, (now - lastTime) / 1000));
        lastTime = now;

        if (paused) {
          rafId = window.requestAnimationFrame(syncAndRender);
          return;
        }

        elapsed += dt;

        // 1. Coin kinematics: floor contact uses true rolling circumference (zero slip); flight uses Bezier arc
        let coinWorldX = coinState.x;
        let coinWorldY = coinState.y;
        let coinWorldZ = coinState.z;
        let coinRollZ = coinState.tiltZ - (coinState.x - coinStartX) / COIN_R;

        if (coinState.mode > 0.5) {
          coinArcCurve.getPoint(THREE.MathUtils.clamp(coinState.arcT, 0, 1), arcPoint);
          coinWorldX = arcPoint.x;
          coinWorldY = arcPoint.y;
          coinWorldZ = arcPoint.z;
          coinRollZ = -rollDist / COIN_R - coinState.arcT * Math.PI * 1.35;
        }

        const showCoin = coinState.visible > 0.5;
        coinMain.travel.visible = showCoin;
        if (showCoin) {
          coinMain.travel.position.set(coinWorldX, 0, coinWorldZ);
          coinMain.bounce.position.y = coinWorldY;
          coinMain.bounce.scale.set(coinState.sx, coinState.sy, 1);
          coinMain.roll.rotation.set(coinState.pitchX, 0, coinRollZ);
          coinMain.flip.rotation.y = coinState.flipY;
          coinMain.coreGroup.scale.setScalar(coinState.coreScale);
          coinMain.rimMesh.scale.setScalar(coinState.rimScale);
        }

        if (coinRefl) {
          coinRefl.travel.visible = showCoin;
          if (showCoin) {
            coinRefl.travel.position.set(coinWorldX, 0, coinWorldZ);
            coinRefl.bounce.position.y = coinWorldY;
            coinRefl.bounce.scale.set(coinState.sx, coinState.sy, 1);
            coinRefl.roll.rotation.set(coinState.pitchX, 0, coinRollZ);
            coinRefl.flip.rotation.y = coinState.flipY;
            coinRefl.coreGroup.scale.setScalar(coinState.coreScale);
            coinRefl.rimMesh.scale.setScalar(coinState.rimScale);
          }
        }

        // 2. Dynamic floor contact shadow + ember spill coupled to real-time coin altitude
        const altitude = Math.max(0, coinWorldY - COIN_R);
        const contactProximity = showCoin ? Math.exp(-altitude * 1.45) : 0;
        contactMesh.position.set(coinWorldX, 0.003, coinWorldZ);
        contactMesh.scale.setScalar(0.82 + altitude * 0.36);
        contactMat.uniforms.uStrength.value = contactProximity * 0.92;
        contactMat.uniforms.uEmber.value = contactProximity * 0.72;

        floorMat.uniforms.uEmberPos.value.set(coinWorldX, coinWorldY, coinWorldZ);
        floorMat.uniforms.uEmberStrength.value = showCoin ? 0.35 + contactProximity * 0.75 : 0.15;
        floorMat.uniforms.uPortalGlow.value = portalState.floorSpill;

        // 3. Shockwave, ember rail, portal halo, and GPU particles
        shockMat.uniforms.uProgress.value = fxState.shockProgress;
        shockMat.uniforms.uIntensity.value = fxState.shockIntensity;

        railMat.uniforms.uProgress.value = fxState.railProgress;
        railMat.uniforms.uFade.value = fxState.railFade;

        portalMain.root.scale.setScalar(portalState.scale);
        portalMain.outerGroup.rotation.set(portalState.rotX, portalState.rotY, portalState.rotZ);
        portalMain.innerRing.rotation.set(portalState.rotX * 0.5, portalState.rotY * 0.5, portalState.innerRotZ);
        if (portalRefl) {
          portalRefl.root.scale.setScalar(portalState.scale);
          portalRefl.outerGroup.rotation.set(portalState.rotX, portalState.rotY, portalState.rotZ);
          portalRefl.innerRing.rotation.set(portalState.rotX * 0.5, portalState.rotY * 0.5, portalState.innerRotZ);
        }

        haloMat.uniforms.uIntensity.value = portalState.haloIntensity;
        haloMat.uniforms.uCoreBloom.value = portalState.coreBloom;
        haloMat.uniforms.uTime.value = elapsed;

        particles.material.uniforms.uTime.value = elapsed;
        particles.material.uniforms.uOpacity.value = fxState.particleOpacity;
        particles.material.uniforms.uWarp.value = fxState.particleWarp;

        // 4. Continuous One-Take Spline Camera + Damping + Steadicam Banking + Subtle Pointer Depth
        const uClamped = THREE.MathUtils.clamp(camCtrl.u, 0, 1);
        camPosCurve.getPoint(uClamped, targetPos);
        camLookCurve.getPoint(uClamped, targetLook);

        const ptrAlpha = 1 - Math.exp(-5.0 * dt);
        pointerSmooth.x += (pointerTarget.x - pointerSmooth.x) * ptrAlpha;
        pointerSmooth.y += (pointerTarget.y - pointerSmooth.y) * ptrAlpha;

        const ptrWeight = camCtrl.breathWeight * (allowPointerParallax ? 1 : 0);
        const breathX = Math.sin(elapsed * 1.25) * 0.016 * camCtrl.breathWeight;
        const breathY = Math.cos(elapsed * 0.95) * 0.012 * camCtrl.breathWeight;

        targetPos.x += pointerSmooth.x * 0.16 * ptrWeight + breathX;
        targetPos.y += -pointerSmooth.y * 0.09 * ptrWeight + breathY;

        if (!firstFrameRendered) {
          smoothPos.copy(targetPos);
          smoothLook.copy(targetLook);
          prevSmoothPos.copy(smoothPos);
        } else {
          const posLambda = THREE.MathUtils.lerp(10.5, 18.0, camCtrl.zScaleBlend);
          const lookLambda = THREE.MathUtils.lerp(12.0, 20.0, camCtrl.zScaleBlend);
          const posFactor = 1 - Math.exp(-posLambda * dt);
          const lookFactor = 1 - Math.exp(-lookLambda * dt);

          prevSmoothPos.copy(smoothPos);
          smoothPos.lerp(targetPos, posFactor);
          smoothLook.lerp(targetLook, lookFactor);
        }

        const velX = (smoothPos.x - prevSmoothPos.x) / dt;
        const targetRoll = THREE.MathUtils.clamp(-velX * 0.016, -0.048, 0.048) * camCtrl.breathWeight;
        smoothRoll += (targetRoll - smoothRoll) * (1 - Math.exp(-8.0 * dt));

        // Responsive depth scaling relative to lookZ so mobile frames cleanly AND still plunges through the portal
        const effectiveVpScale = THREE.MathUtils.lerp(vpScale, 1.0, camCtrl.zScaleBlend);
        const camX = smoothPos.x * Math.min(1.45, 1 + (effectiveVpScale - 1) * 0.24);
        const camY =
          smoothLook.y +
          (smoothPos.y - smoothLook.y) * Math.min(1.9, 1 + (effectiveVpScale - 1) * 0.38);
        const camZ = smoothLook.z + (smoothPos.z - smoothLook.z) * effectiveVpScale;

        camera.position.set(camX, camY, camZ);
        camera.up.set(Math.sin(smoothRoll), Math.cos(smoothRoll), 0);

        if (Math.abs(camera.fov - camCtrl.fov) > 0.05) {
          camera.fov = camCtrl.fov;
          camera.updateProjectionMatrix();
        }
        camera.lookAt(smoothLook.x, smoothLook.y, smoothLook.z);

        renderer.render(scene, camera);

        if (!firstFrameRendered) {
          firstFrameRendered = true;
          if (backdropRef.current) {
            backdropRef.current.style.display = 'none';
          }
          window.dispatchEvent(new CustomEvent('preloader:ready'));
          // Start timeline on the very next clean frame so shader-compile time never jumps t=0.
          window.requestAnimationFrame(() => {
            if (!disposed && !skipped && !paused) {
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
        fog.near = 9.5 * vpScale;
        fog.far = 9.5 * vpScale + 18;
        camera.aspect = w / h;
        camera.updateProjectionMatrix();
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
        geometries.forEach((g) => g.dispose());
        materials.forEach((m) => m.dispose());
        envRT.dispose();
        renderer.dispose();
      };
    };

    // Paint frame 1 (including Pause and Skip controls) before WebGL compiles shaders.
    initRafId = window.requestAnimationFrame(() => {
      bootTimerId = window.setTimeout(bootWebGLScene, 0);
    });

    return () => {
      disposed = true;
      stopRenderLoop = true;
      clearPauseKeepAlive();
      skipActionRef.current = null;
      togglePauseRef.current = null;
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
      className="preloader-root fixed inset-0 h-[100dvh] z-[9999] pointer-events-none select-none overflow-hidden"
    >
      <div ref={backdropRef} aria-hidden="true" className="pointer-events-none absolute inset-0 z-0 bg-[#050505]" />

      <canvas
        ref={canvasRef}
        aria-hidden="true"
        className="relative z-10 block h-full w-full will-change-[transform,opacity]"
      />

      {/* Directional Hero Bridge: radial ember bloom synced to Hero's gradient during portal exit */}
      <div
        ref={emberVeilRef}
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 z-[15] opacity-0 will-change-[transform,opacity]"
        style={{
          background:
            'radial-gradient(52% 52% at 50% 50%, rgba(240,100,13,0.72) 0%, rgba(176,18,5,0.42) 44%, rgba(24,13,8,0) 76%)',
        }}
      />

      {/* Directional Portal Iris Ring: rides the opening circular cutout from center into Hero */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 z-[18] flex items-center justify-center overflow-hidden"
      >
        <div
          ref={irisRingRef}
          className="h-[68vmin] w-[68vmin] rounded-full border-2 border-[#F0640D] opacity-0 will-change-[transform,opacity]"
          style={{
            boxShadow:
              '0 0 36px rgba(240,100,13,0.58), inset 0 0 28px rgba(255,152,72,0.34)',
          }}
        />
      </div>

      {/* Restrained Identity Captions in Host Grotesk (high-contrast on #050505, clear of mobile controls) */}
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

      {/* Keyboard-Accessible Intro Controls: Pause/Resume (>5s motion rule) + Skip Intro */}
      {showControls && (
        <div className="pointer-events-auto absolute bottom-5 right-5 z-30 flex items-center gap-2.5 sm:bottom-8 sm:right-8">
          <button
            type="button"
            onClick={handlePauseToggle}
            aria-pressed={isPaused}
            aria-label={isPaused ? 'Resume intro animation' : 'Pause intro animation'}
            className="inline-flex min-h-11 min-w-11 cursor-pointer items-center justify-center gap-1.5 rounded-xl border border-white/40 bg-[#0a0a0c]/88 px-3.5 text-xs font-medium tracking-[0.03em] text-[#F2F2F4] backdrop-blur-md transition-[background-color,border-color,color,transform] duration-200 hover:border-[#F0640D] hover:bg-[#16161C] hover:text-white active:scale-[0.97] active:bg-[#1F1F26] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#F0640D] focus-visible:ring-offset-2 focus-visible:ring-offset-[#050505]"
          >
            <span>{isPaused ? 'Resume' : 'Pause'}</span>
          </button>

          <button
            ref={skipBtnRef}
            type="button"
            onClick={handleSkipClick}
            className="inline-flex min-h-11 min-w-11 cursor-pointer items-center gap-2 rounded-xl border border-white/40 bg-[#0a0a0c]/88 px-4 text-xs font-medium tracking-[0.03em] text-[#F2F2F4] backdrop-blur-md transition-[background-color,border-color,color,transform] duration-200 hover:border-[#F0640D] hover:bg-[#16161C] hover:text-white active:scale-[0.97] active:bg-[#1F1F26] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#F0640D] focus-visible:ring-offset-2 focus-visible:ring-offset-[#050505]"
          >
            <span>Skip intro</span>
            <kbd className="hidden rounded border border-white/35 bg-white/[0.08] px-1.5 py-0.5 text-[11px] font-medium text-[#D4D4D8] sm:inline">
              Esc
            </kbd>
          </button>
        </div>
      )}
    </div>
  );
}
