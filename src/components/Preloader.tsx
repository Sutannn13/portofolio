'use client';

import React, { useEffect, useRef, useState } from 'react';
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

const GITHUB_SVG = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24"><path d="M12 0c-6.626 0-12 5.373-12 12 0 5.302 3.438 9.8 8.207 11.387.599.111.793-.261.793-.577v-2.234c-3.338.726-4.033-1.416-4.033-1.416-.546-1.387-1.333-1.756-1.333-1.756-1.089-.745.083-.729.083-.729 1.205.084 1.839 1.237 1.839 1.237 1.07 1.834 2.807 1.304 3.492.997.107-.775.418-1.305.762-1.604-2.665-.305-5.467-1.334-5.467-5.931 0-1.311.469-2.381 1.236-3.221-.124-.303-.535-1.524.117-3.176 0 0 1.008-.322 3.301 1.23.957-.266 1.983-.399 3.003-.404 1.02.005 2.047.138 3.006.404 2.291-1.552 3.297-1.23 3.297-1.23.653 1.653.242 2.874.118 3.176.77.84 1.235 1.911 1.235 3.221 0 4.609-2.807 5.624-5.479 5.921.43.372.823 1.102.823 2.222v3.293c0 .319.192.694.801.576 4.765-1.589 8.199-6.086 8.199-11.386 0-6.627-5.373-12-12-12z"/></svg>`;

interface PreloaderProps {
  onComplete?: () => void;
}

// Survives client-side navigation, resets on a full reload.
let hasPlayedOnce = false;

/** Builds a dark Cinema 4D-style studio softbox environment texture for crisp metallic PBR reflections. */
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

  // Overhead crisp white key strip, cool steel side fill, and focused ember rim accent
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

  const rootRef = useRef<HTMLDivElement | null>(null);
  const backdropRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const emberBridgeRef = useRef<HTMLDivElement | null>(null);
  const captionOneRef = useRef<HTMLDivElement | null>(null);
  const captionTwoRef = useRef<HTMLDivElement | null>(null);

  const lenis = useLenis();
  const lenisRef = useRef(lenis);
  const completeRef = useRef(onComplete);
  const handoffRef = useRef(skip);
  const unlockedRef = useRef(skip);

  useEffect(() => {
    lenisRef.current = lenis;
    if (lenis && !unlockedRef.current && !hasPlayedOnce) {
      lenis.stop();
    }
  }, [lenis]);

  useEffect(() => {
    completeRef.current = onComplete;
  }, [onComplete]);

  useEffect(() => {
    const dispatchHandoff = () => {
      if (handoffRef.current) return;
      handoffRef.current = true;
      window.dispatchEvent(new CustomEvent('preloader:handoff'));
    };

    const dispatchComplete = () => {
      dispatchHandoff();
      if (unlockedRef.current) return;
      unlockedRef.current = true;
      hasPlayedOnce = true;
      window.dispatchEvent(new CustomEvent('preloader:complete'));
      try {
        completeRef.current?.();
      } catch {
        /* never block scroll unlock */
      }
    };

    if (skip) {
      lenisRef.current?.start();
      const t = window.setTimeout(() => {
        dispatchComplete();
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
          duration: 0.32,
          delay: 0.2,
          ease: 'power2.out',
          onStart: () => {
            dispatchComplete();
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
      return runCalmFallback();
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

    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5));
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

    // Clipping planes: main objects cleanly emerge from y >= 0, mirrored reflection cleanly stays y <= 0
    const clipAbove = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0.002);
    const clipBelow = new THREE.Plane(new THREE.Vector3(0, -1, 0), 0.002);

    // --- Studio Lighting Rig ---
    const ambient = new THREE.AmbientLight(0xffffff, 0.3);
    scene.add(ambient);

    const keyLight = new THREE.SpotLight(0xfff8f2, 58, 32, Math.PI / 4, 0.55, 1.4);
    keyLight.position.set(3.2, 8.5, 7.2);
    scene.add(keyLight);
    scene.add(keyLight.target);

    const rimBackLight = new THREE.DirectionalLight(0xff6b1a, 2.2);
    rimBackLight.position.set(-4, 4.5, -6);
    scene.add(rimBackLight);

    const coolFillLight = new THREE.DirectionalLight(0xc2d4ec, 1.05);
    coolFillLight.position.set(-6, 3.5, 5.5);
    scene.add(coolFillLight);

    // Tight localized ember point light: kisses the rolling coin & sweeps across 3D WELCOME bevels
    const emberLight = new THREE.PointLight(0xf0640d, 10, 7.5, 2);
    emberLight.position.set(-3.5, 1.3, 1.6);
    scene.add(emberLight);

    // --- Pitch-Black Reflective Obsidian Studio Floor (y = 0) ---
    // Low envMapIntensity keeps the floor deep black while letting the mirrored reflection & tight rim glow shine through.
    const floorGeo = trackGeo(new THREE.PlaneGeometry(56, 56));
    const floorMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: 0x020202,
        metalness: 0.12,
        roughness: 0.22,
        envMapIntensity: 0.05,
        transparent: true,
        opacity: 0.76,
      })
    );
    const floorMesh = new THREE.Mesh(floorGeo, floorMat);
    floorMesh.rotation.x = -Math.PI / 2;
    floorMesh.position.y = 0;
    floorMesh.receiveShadow = true;
    scene.add(floorMesh);

    // --- Dual-Layer Stage & Real-Time Floor Reflection Builder ---
    const mainStage = new THREE.Group();
    const reflectStage = new THREE.Group();
    reflectStage.scale.y = -1;
    reflectStage.position.y = -0.006;
    scene.add(mainStage);
    scene.add(reflectStage);

    // Parse bundled Host Grotesk 650 font synchronously (zero network delay)
    const fontLoader = new FontLoader();
    const font = fontLoader.parse(HOST_GROTESK_3D_FONT);

    // --- Shared PBR Studio Materials (separate clip sets for above-floor & reflection) ---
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
          emissiveIntensity: 0.38,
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
    const matsRefl = makeMaterials(clipBelow);

    // --- Build Real 3D Extruded GitHub Octocat Geometry from SVG ---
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

    // Back coin "13" extruded badge geometry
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

    // Shared coin geometries
    const COIN_R = 0.46;
    const COIN_THICK = 0.14;
    const coinDiscGeo = trackGeo(new THREE.CylinderGeometry(COIN_R - 0.02, COIN_R - 0.02, COIN_THICK, 36));
    coinDiscGeo.rotateX(Math.PI / 2);
    const coinRimGeo = trackGeo(new THREE.TorusGeometry(COIN_R - 0.025, 0.042, 14, 44));
    const coinInnerRingGeo = trackGeo(new THREE.TorusGeometry(COIN_R - 0.095, 0.01, 8, 36));

    // --- Helper: Build Synchronized 3D Letter Group for a Word ---
    interface LetterRig {
      main: THREE.Group;
      refl: THREE.Group;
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
      const containerRefl = new THREE.Group();
      const letterGeos: THREE.BufferGeometry[] = [];
      const widths: number[] = [];

      for (let i = 0; i < word.length; i++) {
        const g = trackGeo(
          new TextGeometry(word[i], {
            font,
            size,
            depth,
            curveSegments: 4,
            bevelEnabled: true,
            bevelThickness: bevelT,
            bevelSize: bevelS,
            bevelSegments: 2,
          })
        );
        g.computeBoundingBox();
        const bb = g.boundingBox!;
        const w = bb.max.x - bb.min.x;
        // Center letter on X & Z, rest bottom flush at y = 0
        g.translate(-bb.min.x - w / 2, -bb.min.y, -depth / 2);
        letterGeos.push(g);
        widths.push(w);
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
        const mRefl = isAccent
          ? [matsRefl.emberFront, matsRefl.emberSide]
          : [matsRefl.whiteFront, matsRefl.darkMetallicSide];

        const gMain = new THREE.Group();
        gMain.position.set(centerX, 0, 0);
        const meshMain = new THREE.Mesh(letterGeos[i], mMain);
        meshMain.castShadow = true;
        meshMain.receiveShadow = true;
        gMain.add(meshMain);
        containerMain.add(gMain);

        const gRefl = new THREE.Group();
        gRefl.position.set(centerX, 0, 0);
        const meshRefl = new THREE.Mesh(letterGeos[i], mRefl);
        gRefl.add(meshRefl);
        containerRefl.add(gRefl);

        rigs.push({ main: gMain, refl: gRefl, xPos: centerX, isAccent });
      }

      return { containerMain, containerRefl, rigs, totalWidth };
    };

    // --- ACT 1 & 2 ASSEMBLY: SUTANNN13 + Sculpted 3D GitHub Coin + Ember Rail ---
    const act12Main = new THREE.Group();
    const act12Refl = new THREE.Group();
    mainStage.add(act12Main);
    reflectStage.add(act12Refl);

    const wordmark3D = buildWord3D(WORDMARK, 0.82, 0.22, 0.026, 0.016, 0.075, ACCENT_FROM);
    // Shift wordmark slightly left so [SUTANNN13 + Coin] as a pair is optically centered!
    const coinGap = 0.42;
    const pairShiftX = -(COIN_R + coinGap * 0.5);
    wordmark3D.containerMain.position.x = pairShiftX;
    wordmark3D.containerRefl.position.x = pairShiftX;
    act12Main.add(wordmark3D.containerMain);
    act12Refl.add(wordmark3D.containerRefl);

    const wordLeftX = pairShiftX - wordmark3D.totalWidth / 2;
    const wordRightX = pairShiftX + wordmark3D.totalWidth / 2;
    const coinStartX = wordLeftX + COIN_R * 0.4;
    const coinEndX = wordRightX + coinGap + COIN_R;
    const rollDist = coinEndX - coinStartX;
    // Exact integer number of full 360deg revolutions so the Octocat ALWAYS stops 100% upright!
    const exactTurns = Math.max(2, Math.round(rollDist / (2 * Math.PI * COIN_R)));
    const rollRadians = -exactTurns * Math.PI * 2; // negative Z = clockwise roll to the right

    // Build 3D GitHub Coin (main + mirrored reflection)
    const buildCoin = (mats: ReturnType<typeof makeMaterials>, castShadow: boolean) => {
      const travel = new THREE.Group();
      const bounce = new THREE.Group();
      const roll = new THREE.Group();
      const flip = new THREE.Group();
      travel.add(bounce);
      bounce.add(roll);
      roll.add(flip);

      const disc = new THREE.Mesh(coinDiscGeo, mats.coinBody);
      disc.castShadow = castShadow;
      flip.add(disc);

      const rim = new THREE.Mesh(coinRimGeo, mats.coinRim);
      rim.castShadow = castShadow;
      flip.add(rim);

      const frontInner = new THREE.Mesh(coinInnerRingGeo, mats.darkMetallicSide);
      frontInner.position.z = COIN_THICK / 2 + 0.002;
      flip.add(frontInner);

      const backInner = new THREE.Mesh(coinInnerRingGeo, mats.coinRim);
      backInner.position.z = -COIN_THICK / 2 - 0.002;
      flip.add(backInner);

      // Front Octocat (rotated Math.PI on X to map SVG +Y-down -> Three.js +Y-up with positive normals!)
      const octoMesh = new THREE.Mesh(octoGeo, mats.chromeSilver);
      const octoScale = 0.0225;
      octoMesh.scale.set(octoScale, octoScale, octoScale);
      octoMesh.rotation.x = Math.PI;
      octoMesh.position.z = COIN_THICK / 2 + 0.015;
      flip.add(octoMesh);

      // Rear "13" badge
      const backBadge = new THREE.Mesh(back13Geo, mats.coinRim);
      backBadge.rotation.y = Math.PI;
      backBadge.position.z = -COIN_THICK / 2 - 0.014;
      flip.add(backBadge);

      return { travel, bounce, roll, flip };
    };

    const coinMain = buildCoin(matsMain, true);
    const coinRefl = buildCoin(matsRefl, false);
    act12Main.add(coinMain.travel);
    act12Refl.add(coinRefl.travel);

    // Physical glowing ember floor strip extending under the rolling path
    const railLen = coinEndX + COIN_R - (wordLeftX - 0.08);
    const railGeo = trackGeo(new THREE.BoxGeometry(railLen, 0.012, 0.036));
    railGeo.translate(railLen / 2, 0.006, 0);
    const railMesh = new THREE.Mesh(railGeo, matsMain.emberRail);
    railMesh.position.set(wordLeftX - 0.08, 0.001, 0.24);
    railMesh.scale.x = 0.0001;
    act12Main.add(railMesh);

    // --- ACT 3 ASSEMBLY: Monumental 3D Extruded WELCOME + Sculpted Dark Metallic Arch Ring ---
    const act3Main = new THREE.Group();
    const act3Refl = new THREE.Group();
    act3Main.visible = false;
    act3Refl.visible = false;
    mainStage.add(act3Main);
    reflectStage.add(act3Refl);

    const welcome3D = buildWord3D(WELCOME_WORD, 0.96, 0.34, 0.036, 0.022, 0.09, -1);
    act3Main.add(welcome3D.containerMain);
    act3Refl.add(welcome3D.containerRefl);

    // Sculpted Architectural Obsidian Ring hovering behind WELCOME (catches ember rim light)
    const archGeo = trackGeo(new THREE.TorusGeometry(2.35, 0.065, 16, 56));
    const archAccentGeo = trackGeo(new THREE.TorusGeometry(2.35, 0.072, 14, 36, Math.PI * 0.42));

    const archGroupMain = new THREE.Group();
    archGroupMain.position.set(0, 0.65, -1.65);
    const archMeshMain = new THREE.Mesh(archGeo, matsMain.darkArch);
    archMeshMain.castShadow = true;
    const archGlowMain = new THREE.Mesh(archAccentGeo, matsMain.coinRim);
    archGroupMain.add(archMeshMain, archGlowMain);
    act3Main.add(archGroupMain);

    const archGroupRefl = new THREE.Group();
    archGroupRefl.position.set(0, 0.65, -1.65);
    const archMeshRefl = new THREE.Mesh(archGeo, matsRefl.darkArch);
    const archGlowRefl = new THREE.Mesh(archAccentGeo, matsRefl.coinRim);
    archGroupRefl.add(archMeshRefl, archGlowRefl);
    act3Refl.add(archGroupRefl);

    // --- Synchronized Animation State Proxies (GSAP drives proxies -> render loop applies cleanly) ---
    const camState = {
      x: coinStartX * 0.45,
      y: 1.55,
      z: 6.4,
      lookX: coinStartX * 0.4,
      lookY: 0.72,
      lookZ: 0,
      fov: 38,
    };

    const coinState = {
      x: coinStartX,
      y: 4.5,
      sx: 0.9,
      sy: 1.12,
      rollZ: 0.22,
      flipY: 0,
    };

    const archState = {
      scale: 0.78,
      rotX: 0.42,
      rotY: -0.55,
      rotZ: 0.25,
    };

    // Hide all wordmark & welcome letters below the floor clipping plane initially
    wordmark3D.rigs.forEach((r) => {
      r.main.position.y = -1.25;
      r.refl.position.y = -1.25;
      r.main.rotation.x = -0.5;
      r.refl.rotation.x = -0.5;
    });
    welcome3D.rigs.forEach((r) => {
      r.main.position.y = -1.5;
      r.refl.position.y = -1.5;
      r.main.rotation.x = -0.45;
      r.refl.rotation.x = -0.45;
    });

    gsap.set(captionOneRef.current, { autoAlpha: 0, y: 12 });
    gsap.set(captionTwoRef.current, { autoAlpha: 0, y: 12 });
    gsap.set(emberBridgeRef.current, { opacity: 0, scale: 1.03 });
    gsap.set(canvasRef.current, { opacity: 1, scale: 1, y: 0 });

    // Pre-compile all Three.js shaders (including Act 3 WELCOME) while the #050505 backdrop
    // still covers the viewport so Act 1 & Act 3 have zero shader-compile stutter.
    act3Main.visible = true;
    act3Refl.visible = true;
    renderer.compile(scene, camera);
    act3Main.visible = false;
    act3Refl.visible = false;

    let stopRenderLoop = false;
    let firstFrameRendered = false;
    let unmountTimer: number | undefined;
    let idleHandle: number | undefined;

    // --- 5.26-SECOND CINEMA 4D MASTER TIMELINE (starts cleanly right after first rendered frame) ---
    const tl = gsap.timeline({
      paused: true,
      onComplete: () => {
        stopRenderLoop = true;
        dispatchComplete();
        lenisRef.current?.start();
        if (rootRef.current) {
          rootRef.current.style.visibility = 'hidden';
        }
        // Defer unmount & WebGL resource disposal until Hero's choreographed entrance finishes
        // so renderer.dispose() never competes with the 60fps portrait & typography reveal.
        const scheduleDispose = () => {
          const ric = (window as Window & {
            requestIdleCallback?: (cb: () => void, opts?: { timeout: number }) => number;
          }).requestIdleCallback;
          if (ric) {
            idleHandle = ric(() => setDone(true), { timeout: 600 });
          } else {
            setDone(true);
          }
        };
        unmountTimer = window.setTimeout(scheduleDispose, 1550);
      },
    });

    // ACT 1 (0.00s -> 0.70s): 3D Coin Gravity Drop + Elastic Bounce + Camera Lock-On
    tl.to(
      coinState,
      {
        y: COIN_R,
        duration: 0.68,
        ease: 'bounce.out',
      },
      0.02
    )
      .to(
        coinState,
        {
          rollZ: 0,
          duration: 0.45,
          ease: 'power2.out',
        },
        0.02
      )
      .to(coinState, { sx: 1.14, sy: 0.86, duration: 0.08, ease: 'power2.in' }, 0.23)
      .to(coinState, { sx: 0.96, sy: 1.04, duration: 0.09, ease: 'power2.out' }, 0.31)
      .to(coinState, { sx: 1, sy: 1, duration: 0.12, ease: 'power2.out' }, 0.4)
      .to(
        camState,
        {
          y: 1.32,
          z: 6.7,
          lookY: 0.56,
          duration: 0.7,
          ease: 'power2.out',
        },
        0
      );

    // ACT 2 (0.72s -> 2.60s): Exact-Upright 3D Roll -> SUTANNN13 Extruded Wake + 3D Coin Flip + Upright Hold
    const rollStart = 0.72;
    const rollDur = 0.96;

    tl.to(
      coinState,
      {
        x: coinEndX,
        rollZ: rollRadians,
        duration: rollDur,
        ease: 'power2.inOut',
      },
      rollStart
    )
      // Subtle physical brake settle returning to EXACT rollRadians (0deg upright!)
      .to(
        coinState,
        {
          rollZ: rollRadians - 0.11,
          duration: 0.07,
          ease: 'power1.out',
        },
        rollStart + rollDur - 0.01
      )
      .to(
        coinState,
        {
          rollZ: rollRadians,
          duration: 0.12,
          ease: 'back.out(2.2)',
        },
        rollStart + rollDur + 0.06
      )
      // Camera pans & widens smoothly across the rolling path
      .to(
        camState,
        {
          x: 0.15,
          y: 1.12,
          z: 7.35,
          lookX: 0,
          lookY: 0.48,
          duration: rollDur + 0.16,
          ease: 'power2.inOut',
        },
        rollStart
      )
      // Glowing ember floor strip draws behind the rolling coin
      .to(
        railMesh.scale,
        {
          x: 1,
          duration: rollDur,
          ease: 'power2.inOut',
        },
        rollStart
      )
      // Tracking ember point light glides with the coin
      .to(
        emberLight.position,
        {
          x: coinEndX + 0.4,
          y: 0.9,
          z: 1.5,
          duration: rollDur,
          ease: 'power2.inOut',
        },
        rollStart
      );

    // Wake up each 3D extruded letter of SUTANNN13 right as the rolling coin passes it
    wordmark3D.rigs.forEach((rig) => {
      const worldX = rig.xPos + pairShiftX;
      const ratio = Math.min(0.92, Math.max(0, (worldX - coinStartX) / Math.max(0.1, rollDist)));
      const tAt = rollStart + 0.09 + ratio * (rollDur - 0.18);
      tl.to(
        [rig.main.position, rig.refl.position],
        { y: 0, duration: 0.42, ease: 'back.out(1.28)' },
        tAt
      ).to(
        [rig.main.rotation, rig.refl.rotation],
        { x: 0, duration: 0.4, ease: 'power3.out' },
        tAt
      );
    });

    // Crisp 3D Y-axis Coin Flip (1.84s -> 2.28s) followed by 320ms upright rest beat + HUD handle
    tl.to(
      coinState,
      {
        flipY: Math.PI * 2,
        duration: 0.44,
        ease: 'power2.inOut',
      },
      rollStart + rollDur + 0.16
    ).to(
      captionOneRef.current,
      {
        autoAlpha: 1,
        y: 0,
        duration: 0.34,
        ease: 'power3.out',
      },
      rollStart + rollDur + 0.04
    );

    // ACT 3 (2.60s -> 4.20s): Clean Submerge of SUTANNN13 -> Cinema 4D Orbit around 3D Extruded WELCOME
    const swapAt = 2.6;

    // Sink SUTANNN13, coin, and rail below the obsidian floor cleanly before showing WELCOME
    tl.to(
      captionOneRef.current,
      { autoAlpha: 0, y: -10, duration: 0.22, ease: 'power2.in' },
      swapAt
    )
      .to(
        [act12Main.position, act12Refl.position],
        { y: -1.45, duration: 0.3, ease: 'power3.in' },
        swapAt
      )
      .to(
        railMesh.scale,
        { x: 0.0001, duration: 0.24, ease: 'power2.in' },
        swapAt
      )
      .call(
        () => {
          act12Main.visible = false;
          act12Refl.visible = false;
          act3Main.visible = true;
          act3Refl.visible = true;
        },
        [],
        swapAt + 0.31
      );

    // Sculpted 3D WELCOME letters rise sequentially out of the glossy floor
    const welcomeStart = swapAt + 0.32; // 2.92s
    welcome3D.rigs.forEach((rig, idx) => {
      const tAt = welcomeStart + idx * 0.04;
      tl.to(
        [rig.main.position, rig.refl.position],
        { y: 0, duration: 0.54, ease: 'expo.out' },
        tAt
      ).to(
        [rig.main.rotation, rig.refl.rotation],
        { x: 0, duration: 0.5, ease: 'expo.out' },
        tAt
      );
    });

    // Cinema 4D Orbital Camera Move + Rotating Dark Arch + Sweeping Ember Specular Light!
    tl.to(
      camState,
      {
        x: -2.45,
        y: 1.75,
        z: 7.4,
        lookX: 0,
        lookY: 0.56,
        duration: 0.48,
        ease: 'power3.out',
      },
      swapAt + 0.14
    )
      .to(
        camState,
        {
          x: 2.3,
          y: 1.18,
          z: 6.1,
          lookX: 0,
          lookY: 0.52,
          duration: 0.94,
          ease: 'sine.inOut',
        },
        welcomeStart + 0.32
      )
      .to(
        archState,
        {
          scale: 1,
          rotX: 0.18,
          rotY: 0.45,
          rotZ: 1.1,
          duration: 1.22,
          ease: 'power2.out',
        },
        welcomeStart
      )
      // Ember spotlight sweeps left -> right across the thick metallic bevels of WELCOME!
      .set(emberLight.position, { x: -4.2, y: 1.35, z: 1.65 }, welcomeStart)
      .to(
        emberLight.position,
        {
          x: 4.2,
          y: 1.15,
          z: 1.9,
          duration: 1.18,
          ease: 'sine.inOut',
        },
        welcomeStart + 0.04
      )
      .to(
        captionTwoRef.current,
        {
          autoAlpha: 1,
          y: 0,
          duration: 0.36,
          ease: 'power3.out',
        },
        welcomeStart + 0.26
      );

    // ACT 4 (4.18s -> 5.24s): Continuous Optical Z-Axis Dissolve into Hero Stage
    // Eliminates the dead empty-orange veil pause: as the 3D obsidian studio glides forward
    // and thins, the real Hero stage rises directly behind it in one unbroken breath.
    const exitAt = 4.18;

    tl.to(
      captionTwoRef.current,
      { autoAlpha: 0, y: 8, duration: 0.28, ease: 'power2.out' },
      exitAt
    )
      // Smooth cinema push-in toward WELCOME (restrained FOV shift keeps optical lines natural)
      .to(
        camState,
        {
          x: 0,
          y: 0.62,
          z: 2.35,
          lookX: 0,
          lookY: 0.56,
          fov: 46,
          duration: 0.86,
          ease: 'power2.inOut',
        },
        exitAt
      )
      // Gentle buoyancy lift on WELCOME + arch as the 3D scene exhales
      .to(
        [act3Main.position, act3Refl.position],
        {
          y: 0.12,
          duration: 0.82,
          ease: 'power2.inOut',
        },
        exitAt + 0.04
      )
      // Warm ember specular bloom kisses WELCOME bevels right into Hero's ember horizon
      .to(
        emberLight,
        {
          intensity: 17,
          duration: 0.34,
          ease: 'sine.out',
        },
        exitAt + 0.04
      )
      .to(
        emberLight,
        {
          intensity: 0,
          duration: 0.44,
          ease: 'power2.inOut',
        },
        exitAt + 0.38
      )
      // Begin Hero stage choreography the exact moment the 3D obsidian canvas starts thinning
      .call(
        () => {
          dispatchHandoff();
        },
        [],
        exitAt + 0.14
      )
      // Single GPU-only optical dissolve of the 3D canvas directly into the Hero behind it
      // Shares the subtle upward-forward drift vector with Hero's incoming stage for continuous camera motion
      .to(
        canvasRef.current,
        {
          opacity: 0,
          scale: 1.075,
          y: -14,
          duration: 0.82,
          ease: 'power3.inOut',
          force3D: true,
        },
        exitAt + 0.14
      )
      // Soft atmospheric ember-horizon breath peaking at dissolve midpoint (never hides the Hero)
      .to(
        emberBridgeRef.current,
        {
          opacity: 0.22,
          scale: 1,
          duration: 0.36,
          ease: 'sine.out',
          force3D: true,
        },
        exitAt + 0.22
      )
      .to(
        emberBridgeRef.current,
        {
          opacity: 0,
          duration: 0.46,
          ease: 'power2.out',
          force3D: true,
        },
        exitAt + 0.58
      )
      // Freeze WebGL render loop the exact instant the canvas reaches opacity 0 & unlock scroll
      .call(
        () => {
          stopRenderLoop = true;
          if (canvasRef.current) {
            canvasRef.current.style.visibility = 'hidden';
          }
          dispatchComplete();
          lenisRef.current?.start();
        },
        [],
        exitAt + 0.96
      );

    // --- 60fps Render Loop ---
    let rafId = 0;
    const syncAndRender = () => {
      if (stopRenderLoop) return;
      // Sync coin 4-axis rig (main + mirrored floor reflection)
      coinMain.travel.position.x = coinState.x;
      coinRefl.travel.position.x = coinState.x;

      coinMain.bounce.position.y = coinState.y;
      coinRefl.bounce.position.y = coinState.y;
      coinMain.bounce.scale.set(coinState.sx, coinState.sy, 1);
      coinRefl.bounce.scale.set(coinState.sx, coinState.sy, 1);

      coinMain.roll.rotation.z = coinState.rollZ;
      coinRefl.roll.rotation.z = coinState.rollZ;

      coinMain.flip.rotation.y = coinState.flipY;
      coinRefl.flip.rotation.y = coinState.flipY;

      // Sync sculpted arch ring (main + reflection)
      archGroupMain.scale.setScalar(archState.scale);
      archGroupMain.rotation.set(archState.rotX, archState.rotY, archState.rotZ);
      archGroupRefl.scale.setScalar(archState.scale);
      archGroupRefl.rotation.set(archState.rotX, archState.rotY, archState.rotZ);

      // Sync perspective camera with responsive portrait framing (preserves reflection angle & horizontal margins)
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
        // Canvas now paints opaque #050505; hide static SSR backdrop and begin timeline from exact t=0
        if (backdropRef.current) {
          backdropRef.current.style.display = 'none';
        }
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

    return () => {
      window.cancelAnimationFrame(rafId);
      window.removeEventListener('resize', onResize);
      if (unmountTimer !== undefined) window.clearTimeout(unmountTimer);
      const cic = (window as Window & { cancelIdleCallback?: (id: number) => void }).cancelIdleCallback;
      if (idleHandle !== undefined && cic) cic(idleHandle);
      tl.kill();
      geometries.forEach((g) => g.dispose());
      materials.forEach((m) => m.dispose());
      envRT.dispose();
      renderer.dispose();
      lenisRef.current?.start();
    };
  }, [skip]);

  if (done) return null;

  return (
    <div
      ref={rootRef}
      className="preloader-root fixed inset-0 h-[100dvh] z-[9999] pointer-events-none select-none overflow-hidden"
      aria-hidden="true"
    >
      {/* Solid #050505 SSR/fallback backdrop; removed on first WebGL frame so Act 4 dissolves directly to Hero */}
      <div ref={backdropRef} className="pointer-events-none absolute inset-0 z-0 bg-[#050505]" />

      {/* Real-time Three.js WebGL Physical 3D Studio Canvas */}
      <canvas ref={canvasRef} className="relative z-10 block h-full w-full will-change-[transform,opacity]" />

      {/* Subtle Warm Ember-Horizon Atmospheric Breath bridging obsidian -> ember luminance */}
      <div
        ref={emberBridgeRef}
        className="pointer-events-none absolute inset-0 z-15 opacity-0 will-change-[transform,opacity]"
        style={{
          backgroundImage: `
            radial-gradient(62% 52% at 50% 48%, rgba(240, 100, 13, 0.55) 0%, rgba(176, 18, 5, 0.24) 48%, rgba(24, 13, 8, 0) 80%),
            radial-gradient(50% 44% at 88% 10%, rgba(240, 100, 13, 0.35) 0%, rgba(240, 100, 13, 0) 70%)
          `,
        }}
      />

      {/* Minimal Restraint HUD Captions (no clutter, no fake telemetry) */}
      <div className="pointer-events-none absolute inset-x-0 bottom-10 z-20 flex justify-center px-6 sm:bottom-12">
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
    </div>
  );
}
