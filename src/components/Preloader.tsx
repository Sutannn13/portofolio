'use client';

import React, { useCallback, useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { FontLoader } from 'three/examples/jsm/loaders/FontLoader.js';
import { TextGeometry } from 'three/examples/jsm/geometries/TextGeometry.js';
import { SVGLoader } from 'three/examples/jsm/loaders/SVGLoader.js';
import gsap from 'gsap';
import { useLenis } from 'lenis/react';
import { HOST_GROTESK_3D_FONT } from '@/lib/hostGrotesk3dFont';

const WORDMARK = 'SUTANNN13';
const ACCENT_FROM = 7;
const WELCOME_WORD = 'WELCOME';
const PRELOADER_SESSION_KEY = 'sutan_intro_seen_v1';

const GITHUB_SVG = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24"><path d="M12 0c-6.626 0-12 5.373-12 12 0 5.302 3.438 9.8 8.207 11.387.599.111.793-.261.793-.577v-2.234c-3.338.726-4.033-1.416-4.033-1.416-.546-1.387-1.333-1.756-1.333-1.756-1.089-.745.083-.729.083-.729 1.205.084 1.839 1.237 1.839 1.237 1.07 1.834 2.807 1.304 3.492.997.107-.775.418-1.305.762-1.604-2.665-.305-5.467-1.334-5.467-5.931 0-1.311.469-2.381 1.236-3.221-.124-.303-.535-1.524.117-3.176 0 0 1.008-.322 3.301 1.23.957-.266 1.983-.399 3.003-.404 1.02.005 2.047.138 3.006.404 2.291-1.552 3.297-1.23 3.297-1.23.653 1.653.242 2.874.118 3.176.77.84 1.235 1.911 1.235 3.221 0 4.609-2.807 5.624-5.479 5.921.43.372.823 1.102.823 2.222v3.293c0 .319.192.694.801.576 4.765-1.589 8.199-6.086 8.199-11.386 0-6.627-5.373-12-12-12z"/></svg>`;

export type PreloaderHandoffMode = 'portal' | 'quick' | 'reduced';

interface PreloaderProps {
  onComplete?: () => void;
}

// Survives client-side navigation; tab reloads are handled via sessionStorage.
let hasPlayedOnce = false;

function readSessionSeen(): boolean {
  try {
    return typeof window !== 'undefined' && window.sessionStorage.getItem(PRELOADER_SESSION_KEY) === '1';
  } catch {
    return false;
  }
}

function markSessionSeen(): void {
  hasPlayedOnce = true;
  try {
    if (typeof window !== 'undefined') {
      window.sessionStorage.setItem(PRELOADER_SESSION_KEY, '1');
    }
  } catch {
    /* ignore restricted storage environments */
  }
}

/** Builds a dark Cinema 4D-style studio softbox environment texture for crisp metallic PBR reflections. */
function createStudioEnvironment(renderer: THREE.WebGLRenderer): THREE.WebGLRenderTarget {
  const pmrem = new THREE.PMREMGenerator(renderer);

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
    addSoftbox(0xffffff, 3.8, [0, 9, 3], [Math.PI / 2, 0, 0], [14, 3]),
    addSoftbox(0xdbe7f5, 1.8, [-9, 4.5, 4], [0, Math.PI / 2.4, 0], [6, 4.5]),
    addSoftbox(0xf0640d, 3.6, [9, 3.2, -1], [0, -Math.PI / 2.2, 0], [6, 3.5]),
    addSoftbox(0xff6a1a, 1.4, [0, 3.5, -11], [0, 0, 0], [9, 1.8]),
  ];

  const envRT = pmrem.fromScene(envScene, 0.035);
  panelGeo.dispose();
  mats.forEach((m) => m.dispose());
  pmrem.dispose();
  return envRT;
}

export default function Preloader({ onComplete }: PreloaderProps) {
  const [skip] = useState(() => hasPlayedOnce);
  const [done, setDone] = useState(skip);
  const [showSkipControl, setShowSkipControl] = useState(false);

  const rootRef = useRef<HTMLDivElement | null>(null);
  const backdropRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const captionOneRef = useRef<HTMLDivElement | null>(null);
  const captionTwoRef = useRef<HTMLDivElement | null>(null);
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
      markSessionSeen();
      window.dispatchEvent(new CustomEvent('preloader:complete', { detail: { mode } }));
      try {
        completeRef.current?.();
      } catch {
        /* never block scroll unlock */
      }
    };

    // Returning via client-side navigation: restore Hero instantly with zero overlay delay.
    if (skip) {
      lenisRef.current?.start();
      const t = window.setTimeout(() => {
        dispatchComplete('quick');
        setDone(true);
      }, 0);
      return () => window.clearTimeout(t);
    }

    // Same-tab full reload after already watching the 3D intro: skip 3D and play short Hero entrance.
    if (readSessionSeen()) {
      lenisRef.current?.start();
      if (rootRef.current) {
        rootRef.current.style.visibility = 'hidden';
      }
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

    // Paint the Skip intro control on frame 1 before WebGL compiles shaders.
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
      setShowSkipControl(false);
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
    setShowSkipControl(true);

    const bootWebGLScene = () => {
      if (disposed || skipped || !canvasRef.current) return;

      // --- THREE.JS PHYSICAL STUDIO 3D SCENE ---
      let renderer: THREE.WebGLRenderer;
      try {
        renderer = new THREE.WebGLRenderer({
          canvas: canvasRef.current,
          antialias: true,
          alpha: false,
          powerPreference: 'high-performance',
        });
      } catch {
        setShowSkipControl(false);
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
      if (aspect < 1) return Math.min(3.8, 1.62 / aspect);
      if (aspect < 1.48) return 1.48 / aspect;
      return 1;
    };

    const initW = window.innerWidth;
    const initH = window.innerHeight;
    let vpScale = getViewportScale(initW, initH);

    // Adaptive fidelity: cap DPR and skip mirrored reflection pass on mobile (<768px) or <=4 CPU cores.
    const cpuCores = typeof navigator !== 'undefined' ? navigator.hardwareConcurrency || 8 : 8;
    const isLowPower = initW < 768 || cpuCores <= 4;
    const enableReflection = !isLowPower;

    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, isLowPower ? 1.25 : 1.5));
    renderer.setSize(initW, initH, false);
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.18;
    renderer.shadowMap.enabled = false;
    renderer.localClippingEnabled = true;

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0x050505);
    const fog = new THREE.Fog(0x050505, 8.2 * vpScale, 8.2 * vpScale + 15);
    scene.fog = fog;

    const envRT = createStudioEnvironment(renderer);
    scene.environment = envRT.texture;

    const camera = new THREE.PerspectiveCamera(38, initW / Math.max(1, initH), 0.1, 100);

    const clipAbove = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0.002);
    const clipBelow = new THREE.Plane(new THREE.Vector3(0, -1, 0), 0.002);

    // --- Studio Lighting Rig (Directional + Point only -> single lean PBR shader branch) ---
    const ambient = new THREE.AmbientLight(0xffffff, 0.34);
    scene.add(ambient);

    const keyLight = new THREE.DirectionalLight(0xfff8f2, 2.6);
    keyLight.position.set(3.2, 8.5, 7.2);
    scene.add(keyLight);

    const rimBackLight = new THREE.DirectionalLight(0xff6b1a, 2.35);
    rimBackLight.position.set(-4, 4.5, -6);
    scene.add(rimBackLight);

    const coolFillLight = new THREE.DirectionalLight(0xc2d4ec, 1.1);
    coolFillLight.position.set(-6, 3.5, 5.5);
    scene.add(coolFillLight);

    const emberLight = new THREE.PointLight(0xf0640d, 10, 8.2, 2);
    emberLight.position.set(-3.5, 1.3, 1.6);
    scene.add(emberLight);

    // --- Pitch-Black Reflective Obsidian Studio Floor (y = 0) ---
    const floorGeo = trackGeo(new THREE.PlaneGeometry(56, 56));
    const floorMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: 0x020202,
        metalness: 0.12,
        roughness: 0.22,
        envMapIntensity: 0.05,
        transparent: enableReflection,
        opacity: enableReflection ? 0.76 : 1,
      })
    );
    const floorMesh = new THREE.Mesh(floorGeo, floorMat);
    floorMesh.rotation.x = -Math.PI / 2;
    floorMesh.position.y = 0;
    scene.add(floorMesh);

    const mainStage = new THREE.Group();
    const reflectStage = new THREE.Group();
    reflectStage.scale.y = -1;
    reflectStage.position.y = -0.006;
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
          color: 0xf4f4f4,
          metalness: 0.3,
          roughness: 0.18,
          envMapIntensity: 1.35,
          clippingPlanes: [clipPlane],
        })
      );
      const darkMetallicSide = trackMat(
        new THREE.MeshStandardMaterial({
          color: 0x201d1b,
          metalness: 0.94,
          roughness: 0.18,
          envMapIntensity: 1.65,
          clippingPlanes: [clipPlane],
        })
      );
      const emberFront = trackMat(
        new THREE.MeshStandardMaterial({
          color: 0xf0640d,
          emissive: 0x591800,
          emissiveIntensity: 0.45,
          metalness: 0.52,
          roughness: 0.2,
          envMapIntensity: 1.45,
          clippingPlanes: [clipPlane],
        })
      );
      const emberSide = trackMat(
        new THREE.MeshStandardMaterial({
          color: 0x6b2204,
          emissive: 0x260800,
          emissiveIntensity: 0.35,
          metalness: 0.9,
          roughness: 0.18,
          envMapIntensity: 1.5,
          clippingPlanes: [clipPlane],
        })
      );
      const coinBody = trackMat(
        new THREE.MeshStandardMaterial({
          color: 0x121212,
          metalness: 0.9,
          roughness: 0.2,
          envMapIntensity: 1.55,
          clippingPlanes: [clipPlane],
        })
      );
      const coinRim = trackMat(
        new THREE.MeshStandardMaterial({
          color: 0xf0640d,
          emissive: 0x451200,
          emissiveIntensity: 0.42,
          metalness: 0.88,
          roughness: 0.16,
          envMapIntensity: 1.6,
          clippingPlanes: [clipPlane],
        })
      );
      const chromeSilver = trackMat(
        new THREE.MeshStandardMaterial({
          color: 0xfafafa,
          metalness: 0.78,
          roughness: 0.12,
          envMapIntensity: 1.5,
          clippingPlanes: [clipPlane],
        })
      );
      const darkArch = trackMat(
        new THREE.MeshStandardMaterial({
          color: 0x151312,
          metalness: 0.95,
          roughness: 0.16,
          envMapIntensity: 1.7,
          clippingPlanes: [clipPlane],
        })
      );
      const emberRail = trackMat(
        new THREE.MeshStandardMaterial({
          color: 0xf0640d,
          emissive: 0xf0640d,
          emissiveIntensity: 1.5,
          roughness: 0.3,
          metalness: 0.5,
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
        emberRail,
      };
    };

    const matsMain = makeMaterials(clipAbove);
    const matsRefl = enableReflection ? makeMaterials(clipBelow) : null;

    // --- Build 3D Extruded GitHub Octocat Geometry from SVG ---
    const svgLoader = new SVGLoader();
    const parsedSvg = svgLoader.parse(GITHUB_SVG);
    const octoShapes: THREE.Shape[] = [];
    parsedSvg.paths.forEach((p) => {
      octoShapes.push(...p.toShapes());
    });
    const octoGeo = trackGeo(
      new THREE.ExtrudeGeometry(octoShapes, {
        depth: 0.9,
        bevelEnabled: true,
        bevelThickness: 0.16,
        bevelSize: 0.1,
        bevelSegments: 1,
        curveSegments: 4,
      })
    );
    octoGeo.computeBoundingBox();
    if (octoGeo.boundingBox) {
      const cx = (octoGeo.boundingBox.min.x + octoGeo.boundingBox.max.x) / 2;
      const cy = (octoGeo.boundingBox.min.y + octoGeo.boundingBox.max.y) / 2;
      octoGeo.translate(-cx, -cy, -0.45);
    }

    const back13Geo = trackGeo(
      new TextGeometry('13', {
        font,
        size: 0.28,
        depth: 0.032,
        curveSegments: 4,
        bevelEnabled: true,
        bevelThickness: 0.008,
        bevelSize: 0.006,
        bevelSegments: 1,
      })
    );
    back13Geo.center();

    const COIN_R = 0.46;
    const COIN_THICK = 0.14;
    const coinDiscGeo = trackGeo(new THREE.CylinderGeometry(COIN_R - 0.02, COIN_R - 0.02, COIN_THICK, 32));
    coinDiscGeo.rotateX(Math.PI / 2);
    const coinRimGeo = trackGeo(new THREE.TorusGeometry(COIN_R - 0.025, 0.042, 12, 40));
    const coinInnerRingGeo = trackGeo(new THREE.TorusGeometry(COIN_R - 0.095, 0.01, 8, 32));

    interface LetterRig {
      main: THREE.Group;
      refl: THREE.Group | null;
      xPos: number;
      isAccent: boolean;
    }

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
              curveSegments: 3,
              bevelEnabled: true,
              bevelThickness: bevelT,
              bevelSize: bevelS,
              bevelSegments: 1,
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

    // --- ACT 1 & 2 ASSEMBLY: SUTANNN13 + Sculpted 3D GitHub Coin + Ember Rail ---
    const act12Main = new THREE.Group();
    const act12Refl = enableReflection ? new THREE.Group() : null;
    mainStage.add(act12Main);
    if (act12Refl) reflectStage.add(act12Refl);

    const wordmark3D = buildWord3D(WORDMARK, 0.82, 0.22, 0.026, 0.016, 0.075, ACCENT_FROM);
    const coinGap = 0.42;
    const pairShiftX = -(COIN_R + coinGap * 0.5);
    wordmark3D.containerMain.position.x = pairShiftX;
    act12Main.add(wordmark3D.containerMain);
    if (wordmark3D.containerRefl && act12Refl) {
      wordmark3D.containerRefl.position.x = pairShiftX;
      act12Refl.add(wordmark3D.containerRefl);
    }

    const wordLeftX = pairShiftX - wordmark3D.totalWidth / 2;
    const wordRightX = pairShiftX + wordmark3D.totalWidth / 2;
    const coinStartX = wordLeftX + COIN_R * 0.4;
    const coinEndX = wordRightX + coinGap + COIN_R;
    const rollDist = coinEndX - coinStartX;
    const exactTurns = Math.max(2, Math.round(rollDist / (2 * Math.PI * COIN_R)));
    const rollRadians = -exactTurns * Math.PI * 2;

    const buildCoin = (mats: ReturnType<typeof makeMaterials>) => {
      const travel = new THREE.Group();
      const bounce = new THREE.Group();
      const roll = new THREE.Group();
      const flip = new THREE.Group();
      travel.add(bounce);
      bounce.add(roll);
      roll.add(flip);

      flip.add(new THREE.Mesh(coinDiscGeo, mats.coinBody));
      flip.add(new THREE.Mesh(coinRimGeo, mats.coinRim));

      const frontInner = new THREE.Mesh(coinInnerRingGeo, mats.darkMetallicSide);
      frontInner.position.z = COIN_THICK / 2 + 0.002;
      flip.add(frontInner);

      const backInner = new THREE.Mesh(coinInnerRingGeo, mats.coinRim);
      backInner.position.z = -COIN_THICK / 2 - 0.002;
      flip.add(backInner);

      const octoMesh = new THREE.Mesh(octoGeo, mats.chromeSilver);
      const octoScale = 0.0225;
      octoMesh.scale.set(octoScale, octoScale, octoScale);
      octoMesh.rotation.x = Math.PI;
      octoMesh.position.z = COIN_THICK / 2 + 0.015;
      flip.add(octoMesh);

      const backBadge = new THREE.Mesh(back13Geo, mats.coinRim);
      backBadge.rotation.y = Math.PI;
      backBadge.position.z = -COIN_THICK / 2 - 0.014;
      flip.add(backBadge);

      return { travel, bounce, roll, flip };
    };

    const coinMain = buildCoin(matsMain);
    act12Main.add(coinMain.travel);
    const coinRefl = enableReflection && matsRefl && act12Refl ? buildCoin(matsRefl) : null;
    if (coinRefl && act12Refl) act12Refl.add(coinRefl.travel);

    const railLen = coinEndX + COIN_R - (wordLeftX - 0.08);
    const railGeo = trackGeo(new THREE.BoxGeometry(railLen, 0.012, 0.036));
    railGeo.translate(railLen / 2, 0.006, 0);
    const railMesh = new THREE.Mesh(railGeo, matsMain.emberRail);
    railMesh.position.set(wordLeftX - 0.08, 0.001, 0.24);
    railMesh.scale.x = 0.0001;
    act12Main.add(railMesh);

    // --- ACT 3 & 4 ASSEMBLY: Monumental 3D WELCOME + Sculpted Obsidian-Ember Portal Ring ---
    const act3Main = new THREE.Group();
    const act3Refl = enableReflection ? new THREE.Group() : null;
    act3Main.visible = false;
    if (act3Refl) act3Refl.visible = false;
    mainStage.add(act3Main);
    if (act3Refl) reflectStage.add(act3Refl);

    const welcome3D = buildWord3D(WELCOME_WORD, 0.96, 0.34, 0.036, 0.022, 0.09, -1);
    act3Main.add(welcome3D.containerMain);
    if (welcome3D.containerRefl && act3Refl) act3Refl.add(welcome3D.containerRefl);

    const archGeo = trackGeo(new THREE.TorusGeometry(2.35, 0.068, 16, 56));
    const archAccentGeo = trackGeo(new THREE.TorusGeometry(2.35, 0.075, 14, 36, Math.PI * 0.48));

    const archGroupMain = new THREE.Group();
    archGroupMain.position.set(0, 0.62, -1.35);
    archGroupMain.add(new THREE.Mesh(archGeo, matsMain.darkArch), new THREE.Mesh(archAccentGeo, matsMain.coinRim));
    act3Main.add(archGroupMain);

    let archGroupRefl: THREE.Group | null = null;
    if (enableReflection && matsRefl && act3Refl) {
      archGroupRefl = new THREE.Group();
      archGroupRefl.position.set(0, 0.62, -1.35);
      archGroupRefl.add(new THREE.Mesh(archGeo, matsRefl.darkArch), new THREE.Mesh(archAccentGeo, matsRefl.coinRim));
      act3Refl.add(archGroupRefl);
    }

    // --- Synchronized Animation State Proxies ---
    const camState = {
      x: coinStartX * 0.45,
      y: 1.52,
      z: 6.35,
      lookX: coinStartX * 0.4,
      lookY: 0.7,
      lookZ: 0,
      fov: 38,
    };

    const coinState = {
      x: coinStartX,
      y: 4.2,
      sx: 0.9,
      sy: 1.12,
      rollZ: 0.2,
      flipY: 0,
    };

    const archState = {
      scale: 0.8,
      rotX: 0.36,
      rotY: -0.45,
      rotZ: 0.2,
    };

    wordmark3D.rigs.forEach((r) => {
      r.main.position.y = -1.25;
      r.main.rotation.x = -0.5;
      if (r.refl) {
        r.refl.position.y = -1.25;
        r.refl.rotation.x = -0.5;
      }
    });
    welcome3D.rigs.forEach((r) => {
      r.main.position.y = -1.5;
      r.main.rotation.x = -0.45;
      if (r.refl) {
        r.refl.position.y = -1.5;
        r.refl.rotation.x = -0.45;
      }
    });

    gsap.set(captionOneRef.current, { autoAlpha: 0, y: 10 });
    gsap.set(captionTwoRef.current, { autoAlpha: 0, y: 10 });
    gsap.set(canvasRef.current, { opacity: 1, scale: 1, y: 0 });

    // Pre-compile shaders while static #050505 backdrop still masks the canvas.
    act3Main.visible = true;
    if (act3Refl) act3Refl.visible = true;
    renderer.compile(scene, camera);
    act3Main.visible = false;
    if (act3Refl) act3Refl.visible = false;

    let firstFrameRendered = false;

    // --- 3.78-SECOND SNAPPY CINEMA 4D PORTAL FLY-THROUGH TIMELINE ---
    const tl = gsap.timeline({
      paused: true,
      onComplete: () => {
        if (skipped) return;
        stopRenderLoop = true;
        setShowSkipControl(false);
        dispatchComplete('portal');
        lenisRef.current?.start();
        if (rootRef.current) {
          rootRef.current.style.visibility = 'hidden';
        }
        // Defer WebGL disposal until Hero typography finishes settling so 60fps stays uninterrupted.
        scheduleDeferredDispose(1200);
      },
    });
    activeTimeline = tl;

    // ACT 1 (0.00s -> 0.55s): 3D Coin Drop + Weighted Bounce
    tl.to(coinState, { y: COIN_R, duration: 0.52, ease: 'bounce.out' }, 0.02)
      .to(coinState, { rollZ: 0, duration: 0.36, ease: 'power2.out' }, 0.02)
      .to(coinState, { sx: 1.14, sy: 0.86, duration: 0.06, ease: 'power2.in' }, 0.17)
      .to(coinState, { sx: 0.96, sy: 1.04, duration: 0.07, ease: 'power2.out' }, 0.23)
      .to(coinState, { sx: 1, sy: 1, duration: 0.1, ease: 'power2.out' }, 0.3)
      .to(
        camState,
        { y: 1.32, z: 6.65, lookY: 0.54, duration: 0.54, ease: 'power2.out' },
        0
      );

    // ACT 2 (0.55s -> 1.75s): Upright Roll + SUTANNN13 Wake + 3D Coin Flip
    const rollStart = 0.55;
    const rollDur = 0.74;

    tl.to(
      coinState,
      { x: coinEndX, rollZ: rollRadians, duration: rollDur, ease: 'power2.inOut' },
      rollStart
    )
      .to(
        coinState,
        { rollZ: rollRadians - 0.1, duration: 0.055, ease: 'power1.out' },
        rollStart + rollDur - 0.01
      )
      .to(
        coinState,
        { rollZ: rollRadians, duration: 0.1, ease: 'back.out(2.2)' },
        rollStart + rollDur + 0.045
      )
      .to(
        camState,
        {
          x: 0.15,
          y: 1.12,
          z: 7.25,
          lookX: 0,
          lookY: 0.48,
          duration: rollDur + 0.12,
          ease: 'power2.inOut',
        },
        rollStart
      )
      .to(railMesh.scale, { x: 1, duration: rollDur, ease: 'power2.inOut' }, rollStart)
      .to(
        emberLight.position,
        { x: coinEndX + 0.4, y: 0.9, z: 1.5, duration: rollDur, ease: 'power2.inOut' },
        rollStart
      );

    wordmark3D.rigs.forEach((rig) => {
      const worldX = rig.xPos + pairShiftX;
      const ratio = Math.min(0.92, Math.max(0, (worldX - coinStartX) / Math.max(0.1, rollDist)));
      const tAt = rollStart + 0.06 + ratio * (rollDur - 0.14);
      const posTargets = rig.refl ? [rig.main.position, rig.refl.position] : [rig.main.position];
      const rotTargets = rig.refl ? [rig.main.rotation, rig.refl.rotation] : [rig.main.rotation];
      tl.to(posTargets, { y: 0, duration: 0.34, ease: 'back.out(1.22)' }, tAt).to(
        rotTargets,
        { x: 0, duration: 0.32, ease: 'power3.out' },
        tAt
      );
    });

    tl.to(
      coinState,
      { flipY: Math.PI * 2, duration: 0.36, ease: 'power2.inOut' },
      rollStart + rollDur + 0.08
    ).to(
      captionOneRef.current,
      { autoAlpha: 1, y: 0, duration: 0.28, ease: 'power3.out' },
      rollStart + rollDur - 0.02
    );

    // ACT 3 (1.85s -> 2.74s): Clean Submerge -> 3D Extruded WELCOME + Portal Ring Alignment
    const swapAt = 1.85;
    const act12PosTargets = act12Refl ? [act12Main.position, act12Refl.position] : [act12Main.position];

    tl.to(captionOneRef.current, { autoAlpha: 0, y: -8, duration: 0.18, ease: 'power2.in' }, swapAt)
      .to(act12PosTargets, { y: -1.45, duration: 0.22, ease: 'power3.in' }, swapAt)
      .to(railMesh.scale, { x: 0.0001, duration: 0.18, ease: 'power2.in' }, swapAt)
      .call(
        () => {
          act12Main.visible = false;
          if (act12Refl) act12Refl.visible = false;
          act3Main.visible = true;
          if (act3Refl) act3Refl.visible = true;
        },
        [],
        swapAt + 0.23
      );

    const welcomeStart = swapAt + 0.24; // 2.09s
    welcome3D.rigs.forEach((rig, idx) => {
      const tAt = welcomeStart + idx * 0.028;
      const posTargets = rig.refl ? [rig.main.position, rig.refl.position] : [rig.main.position];
      const rotTargets = rig.refl ? [rig.main.rotation, rig.refl.rotation] : [rig.main.rotation];
      tl.to(posTargets, { y: 0, duration: 0.4, ease: 'expo.out' }, tAt).to(
        rotTargets,
        { x: 0, duration: 0.38, ease: 'expo.out' },
        tAt
      );
    });

    // Sweep camera into exact Z-axis center alignment with WELCOME & the obsidian-ember portal ring.
    tl.to(
      camState,
      { x: -1.85, y: 1.56, z: 6.85, lookX: 0, lookY: 0.56, duration: 0.34, ease: 'power3.out' },
      swapAt + 0.1
    )
      .to(
        camState,
        { x: 0, y: 0.78, z: 5.75, lookX: 0, lookY: 0.54, duration: 0.46, ease: 'sine.inOut' },
        welcomeStart + 0.2
      )
      .to(
        archState,
        { scale: 1.02, rotX: 0.08, rotY: 0.08, rotZ: 0.85, duration: 0.66, ease: 'power2.out' },
        welcomeStart
      )
      .set(emberLight.position, { x: -4.0, y: 1.35, z: 1.65 }, welcomeStart)
      .to(
        emberLight.position,
        { x: 3.8, y: 1.15, z: 1.85, duration: 0.64, ease: 'sine.inOut' },
        welcomeStart + 0.02
      )
      .to(
        captionTwoRef.current,
        { autoAlpha: 1, y: 0, duration: 0.26, ease: 'power3.out' },
        welcomeStart + 0.18
      );

    // ACT 4 (2.74s -> 3.78s): Continuous Z-Axis Portal Fly-Through into Hero Stage
    // Single-layer dissolve ONLY in the final 0.36s; Hero rises along the same forward Z vector.
    const exitAt = 2.74;
    const act3PosTargets = act3Refl ? [act3Main.position, act3Refl.position] : [act3Main.position];

    tl.to(
      captionTwoRef.current,
      { autoAlpha: 0, y: 8, duration: 0.2, ease: 'power2.out' },
      exitAt
    )
      .call(
        () => {
          setShowSkipControl(false);
        },
        [],
        exitAt
      )
      // Camera accelerates forward straight through WELCOME & the obsidian-ember arch ring.
      .to(
        camState,
        {
          x: 0,
          y: 0.56,
          z: -0.65,
          lookX: 0,
          lookY: 0.54,
          lookZ: -4.5,
          fov: 62,
          duration: 0.86,
          ease: 'power3.in',
        },
        exitAt
      )
      // Portal ring expands outward around the lens like a physical aperture.
      .to(
        archState,
        {
          scale: 2.35,
          rotX: 0,
          rotY: 0,
          rotZ: 1.35,
          duration: 0.82,
          ease: 'power3.in',
        },
        exitAt + 0.06
      )
      .to(
        act3PosTargets,
        { y: 0.06, duration: 0.72, ease: 'power2.in' },
        exitAt + 0.04
      )
      // Warm ember specular bloom inside the portal bevels primes the eye for Hero's ember gradient.
      .to(
        emberLight,
        { intensity: 22, duration: 0.44, ease: 'sine.out' },
        exitAt + 0.08
      )
      .to(
        emberLight.position,
        { x: 0, y: 0.8, z: -0.8, duration: 0.54, ease: 'power2.inOut' },
        exitAt + 0.06
      )
      // Signal Hero stage to arrive forward along the same Z vector right before the single-layer dissolve.
      .call(
        () => {
          dispatchHandoff('portal');
        },
        [],
        exitAt + 0.62 // 3.36s
      )
      // Single-layer GPU dissolve in the final 0.36s (zero stacked scrim or orange veil haze).
      .to(
        canvasRef.current,
        {
          opacity: 0,
          scale: 1.12,
          duration: 0.36,
          ease: 'power2.inOut',
          force3D: true,
        },
        exitAt + 0.66 // 3.40s -> 3.76s
      )
      // Freeze WebGL render loop the exact instant canvas reaches opacity 0 & unlock scroll.
      .call(
        () => {
          stopRenderLoop = true;
          if (canvasRef.current) {
            canvasRef.current.style.visibility = 'hidden';
          }
          dispatchComplete('portal');
          lenisRef.current?.start();
        },
        [],
        exitAt + 1.04 // 3.78s
      );

      // --- 60fps Render Loop ---
      let rafId = 0;
      const syncAndRender = () => {
        if (stopRenderLoop || disposed) return;
        coinMain.travel.position.x = coinState.x;
        coinMain.bounce.position.y = coinState.y;
        coinMain.bounce.scale.set(coinState.sx, coinState.sy, 1);
        coinMain.roll.rotation.z = coinState.rollZ;
        coinMain.flip.rotation.y = coinState.flipY;

        if (coinRefl) {
          coinRefl.travel.position.x = coinState.x;
          coinRefl.bounce.position.y = coinState.y;
          coinRefl.bounce.scale.set(coinState.sx, coinState.sy, 1);
          coinRefl.roll.rotation.z = coinState.rollZ;
          coinRefl.flip.rotation.y = coinState.flipY;
        }

        archGroupMain.scale.setScalar(archState.scale);
        archGroupMain.rotation.set(archState.rotX, archState.rotY, archState.rotZ);
        if (archGroupRefl) {
          archGroupRefl.scale.setScalar(archState.scale);
          archGroupRefl.rotation.set(archState.rotX, archState.rotY, archState.rotZ);
        }

        const camX = camState.x * Math.min(1.6, 1 + (vpScale - 1) * 0.28);
        const camY = camState.lookY + (camState.y - camState.lookY) * Math.min(2.1, 1 + (vpScale - 1) * 0.45);
        camera.position.set(camX, camY, camState.z * vpScale);
        if (Math.abs(camera.fov - camState.fov) > 0.05) {
          camera.fov = camState.fov;
          camera.updateProjectionMatrix();
        }
        camera.lookAt(camState.lookX, camState.lookY, camState.lookZ);

        renderer.render(scene, camera);
        if (!firstFrameRendered) {
          firstFrameRendered = true;
          if (backdropRef.current) {
            backdropRef.current.style.display = 'none';
          }
          window.dispatchEvent(new CustomEvent('preloader:ready'));
          tl.play(0);
        }
        rafId = window.requestAnimationFrame(syncAndRender);
      };
      syncAndRender();

      const onResize = () => {
        const w = window.innerWidth;
        const h = Math.max(1, window.innerHeight);
        vpScale = getViewportScale(w, h);
        fog.near = 8.2 * vpScale;
        fog.far = 8.2 * vpScale + 15;
        camera.aspect = w / h;
        camera.updateProjectionMatrix();
        renderer.setSize(w, h, false);
      };
      window.addEventListener('resize', onResize);

      cleanupScene = () => {
        window.cancelAnimationFrame(rafId);
        window.removeEventListener('resize', onResize);
        tl.kill();
        geometries.forEach((g) => g.dispose());
        materials.forEach((m) => m.dispose());
        envRT.dispose();
        renderer.dispose();
      };
    };

    // Let React commit and paint frame 1 (including the Skip intro button) before WebGL compiles shaders.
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
      className="preloader-root fixed inset-0 h-[100dvh] z-[9999] pointer-events-none select-none overflow-hidden"
    >
      {/* Solid #050505 SSR/fallback backdrop; removed on first WebGL frame so Act 4 dissolves straight into Hero */}
      <div ref={backdropRef} aria-hidden="true" className="pointer-events-none absolute inset-0 z-0 bg-[#050505]" />

      {/* Real-time Three.js WebGL Physical 3D Studio Canvas */}
      <canvas
        ref={canvasRef}
        aria-hidden="true"
        className="relative z-10 block h-full w-full will-change-[transform,opacity]"
      />

      {/* Minimal Restraint HUD Captions */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 bottom-16 z-20 flex justify-center px-6 sm:bottom-12"
      >
        <div
          ref={captionOneRef}
          data-pl-caption="one"
          className="absolute font-mono text-xs tracking-[0.2em] text-white/65 opacity-0 sm:text-sm"
        >
          <span className="text-[#F0640D]">github.com/</span>
          <span className="text-white/90">Sutannn13</span>
        </div>
        <div
          ref={captionTwoRef}
          data-pl-caption="two"
          className="absolute font-mono text-[11px] uppercase tracking-[0.28em] text-white/60 opacity-0 sm:text-xs"
        >
          Sutan Arlie Johan / Portfolio 2026
        </div>
      </div>

      {/* Minimal Keyboard-Accessible Skip Intro Control */}
      {showSkipControl && (
        <button
          ref={skipBtnRef}
          type="button"
          onClick={handleSkipClick}
          className="pointer-events-auto absolute bottom-5 right-5 z-30 inline-flex min-h-11 cursor-pointer items-center gap-2 rounded-xl border border-white/15 bg-[#0a0a0c]/80 px-4 text-xs font-medium tracking-[0.04em] text-white/85 backdrop-blur-md transition-colors hover:border-[#F0640D] hover:bg-[#16161A] hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#F0640D] focus-visible:ring-offset-2 focus-visible:ring-offset-[#050505] sm:bottom-8 sm:right-8 sm:min-h-10"
        >
          <span>Skip intro</span>
          <kbd className="hidden rounded border border-white/20 bg-white/[0.06] px-1.5 py-0.5 font-mono text-[10px] text-white/65 sm:inline">
            Esc
          </kbd>
        </button>
      )}
    </div>
  );
}
