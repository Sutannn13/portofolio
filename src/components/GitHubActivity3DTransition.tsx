'use client';

import React, { useEffect, useRef } from 'react';
import * as THREE from 'three';
import { FontLoader } from 'three/examples/jsm/loaders/FontLoader.js';
import { TextGeometry } from 'three/examples/jsm/geometries/TextGeometry.js';
import gsap from 'gsap';
import { HOST_GROTESK_3D_FONT } from '@/lib/hostGrotesk3dFont';

export interface GitHubActivity3DTransitionProps {
  /** Fired once the opaque 3D studio covers the viewport so route navigation happens invisibly behind WebGL. */
  onCovered: () => void;
  /** Fired at the start of the Act 3 optical dissolve (~3.15s) so /activity reveals in lockstep. */
  onHandoff: () => void;
  /** Fired at ~4.00s when the transition completes and WebGL is ready to unmount. */
  onComplete: () => void;
}

const LINE_TOP = 'MY GITHUB';
const LINE_BOTTOM = 'ACTIVITY';

// Deterministic sculptural height/tier matrix (5 rows x 11 cols = 55 contribution monoliths)
const MATRIX_ROWS = 5;
const MATRIX_COLS = 11;
const MATRIX_TIERS: readonly number[] = [
  0, 1, 2, 1, 0, 3, 2, 1, 0, 2, 1,
  1, 3, 2, 0, 2, 4, 3, 2, 1, 3, 2,
  2, 4, 3, 2, 3, 4, 4, 3, 2, 4, 3,
  1, 2, 4, 3, 2, 3, 2, 4, 3, 2, 1,
  0, 1, 2, 1, 1, 2, 1, 2, 1, 1, 0,
];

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
}: GitHubActivity3DTransitionProps) {
  const rootRef = useRef<HTMLDivElement | null>(null);
  const backdropRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const emberBridgeRef = useRef<HTMLDivElement | null>(null);
  const captionRef = useRef<HTMLDivElement | null>(null);

  const onCoveredRef = useRef(onCovered);
  const onHandoffRef = useRef(onHandoff);
  const onCompleteRef = useRef(onComplete);

  useEffect(() => {
    onCoveredRef.current = onCovered;
    onHandoffRef.current = onHandoff;
    onCompleteRef.current = onComplete;
  }, [onCovered, onHandoff, onComplete]);

  useEffect(() => {
    const canvas = canvasRef.current;
    const root = rootRef.current;
    if (!canvas || !root) {
      onCoveredRef.current();
      onHandoffRef.current();
      onCompleteRef.current();
      return;
    }

    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({
        canvas,
        antialias: true,
        alpha: false,
        powerPreference: 'high-performance',
      });
    } catch {
      // Graceful non-WebGL fallback
      const fbTl = gsap.timeline({
        onComplete: () => onCompleteRef.current(),
      });
      fbTl
        .fromTo(root, { opacity: 0 }, { opacity: 1, duration: 0.25, ease: 'power2.out' })
        .call(() => onCoveredRef.current(), [], 0.28)
        .call(() => onHandoffRef.current(), [], 0.65)
        .to(root, { opacity: 0, duration: 0.4, ease: 'power2.inOut' }, 0.65);
      return () => {
        fbTl.kill();
      };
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

    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5));
    renderer.setSize(initW, initH, false);
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.22;
    renderer.shadowMap.enabled = false;

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0x050505);
    const fog = new THREE.FogExp2(0x050505, 0.042 / Math.sqrt(vpScale));
    scene.fog = fog;

    const envRT = createStudioEnvironment(renderer);
    scene.environment = envRT.texture;

    const camera = new THREE.PerspectiveCamera(38, initW / initH, 0.1, 100);

    // --- Studio Lighting Rig ---
    scene.add(new THREE.AmbientLight(0xffffff, 0.28));

    const keyLight = new THREE.SpotLight(0xfff9f3, 62, 36, Math.PI / 3.8, 0.52, 1.35);
    keyLight.position.set(2.5, 9.2, 7.6);
    scene.add(keyLight);
    scene.add(keyLight.target);

    const steelFill = new THREE.DirectionalLight(0xc2d6f0, 1.15);
    steelFill.position.set(-7, 4.5, 5);
    scene.add(steelFill);

    const crimsonKicker = new THREE.DirectionalLight(0xe61416, 2.0);
    crimsonKicker.position.set(4.5, -2.5, -6);
    scene.add(crimsonKicker);

    const emberLight = new THREE.PointLight(0xf0640d, 14, 9.5, 1.85);
    emberLight.position.set(-4.2, 1.6, 2.2);
    scene.add(emberLight);

    // --- Shared PBR Metallic Studio Materials ---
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

    const pillarMaterials = [
      trackMat(
        new THREE.MeshStandardMaterial({
          color: 0x141417,
          metalness: 0.86,
          roughness: 0.28,
          envMapIntensity: 1.2,
        })
      ),
      trackMat(
        new THREE.MeshStandardMaterial({
          color: 0x241914,
          metalness: 0.84,
          roughness: 0.22,
          envMapIntensity: 1.4,
        })
      ),
      trackMat(
        new THREE.MeshStandardMaterial({
          color: 0x7c2d08,
          emissive: 0x3b1202,
          emissiveIntensity: 0.45,
          metalness: 0.72,
          roughness: 0.2,
          envMapIntensity: 1.5,
        })
      ),
      trackMat(
        new THREE.MeshStandardMaterial({
          color: 0xd44f08,
          emissive: 0x6b1d02,
          emissiveIntensity: 0.65,
          metalness: 0.58,
          roughness: 0.18,
          envMapIntensity: 1.55,
        })
      ),
      trackMat(
        new THREE.MeshStandardMaterial({
          color: 0xf16b0d,
          emissive: 0xc23e04,
          emissiveIntensity: 0.95,
          metalness: 0.46,
          roughness: 0.16,
          envMapIntensity: 1.65,
        })
      ),
    ];

    // --- SCULPTURE 1: Volumetric 5x11 Beveled 3D Contribution Monolith Matrix ---
    const matrixGroup = new THREE.Group();
    scene.add(matrixGroup);

    // Beveled rounded-square pillar extruded vertically (unit height 1, centered on X/Z, base at Y=0)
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

    interface PillarRig {
      tier: number;
      instanceIndex: number;
      pos: { x: number; y: number; z: number };
      rot: { x: number; y: number; z: number };
      scale: { x: number; y: number; z: number };
      outX: number;
      outY: number;
      outZ: number;
      targetH: number;
      waveRatio: number;
    }

    const tierCounts = [0, 0, 0, 0, 0];
    for (let i = 0; i < MATRIX_ROWS * MATRIX_COLS; i++) {
      const tier = MATRIX_TIERS[i] ?? 1;
      tierCounts[tier]++;
    }
    const instancedPillars = tierCounts.map((count, tier) => {
      const im = new THREE.InstancedMesh(pillarGeo, pillarMaterials[tier], Math.max(1, count));
      im.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      im.frustumCulled = false;
      matrixGroup.add(im);
      return im;
    });

    const tierCursors = [0, 0, 0, 0, 0];
    const pillars: PillarRig[] = [];
    const spacing = 0.44;
    const halfCols = (MATRIX_COLS - 1) / 2;
    const halfRows = (MATRIX_ROWS - 1) / 2;

    for (let row = 0; row < MATRIX_ROWS; row++) {
      for (let col = 0; col < MATRIX_COLS; col++) {
        const idx = row * MATRIX_COLS + col;
        const tier = MATRIX_TIERS[idx] ?? 1;
        const instanceIndex = tierCursors[tier]++;
        const baseX = (col - halfCols) * spacing;
        const baseZ = (row - halfRows) * spacing;
        const targetH = 0.24 + tier * 0.27;

        // Radial framing coordinates for Act 2 backdrop constellation (clear center window for 3D title)
        const dirX = baseX === 0 ? (col % 2 === 0 ? 1 : -1) : Math.sign(baseX);
        const outX = baseX * 1.55 + dirX * 1.35;
        const outY = (row - halfRows) * 0.62;
        const outZ = -2.65 - (tier % 3) * 0.45;
        const waveRatio = (col + row) / (MATRIX_COLS + MATRIX_ROWS - 2);

        pillars.push({
          tier,
          instanceIndex,
          pos: { x: baseX, y: -0.35, z: baseZ },
          rot: { x: 0, y: 0, z: 0 },
          scale: { x: 1, y: 0.001, z: 1 },
          outX,
          outY,
          outZ,
          targetH,
          waveRatio,
        });
      }
    }

    const dummyObj = new THREE.Object3D();
    const syncInstancedPillars = () => {
      for (let i = 0; i < pillars.length; i++) {
        const p = pillars[i];
        dummyObj.position.set(p.pos.x, p.pos.y, p.pos.z);
        dummyObj.rotation.set(p.rot.x, p.rot.y, p.rot.z);
        dummyObj.scale.set(p.scale.x, p.scale.y, p.scale.z);
        dummyObj.updateMatrix();
        instancedPillars[p.tier].setMatrixAt(p.instanceIndex, dummyObj.matrix);
      }
      for (let t = 0; t < instancedPillars.length; t++) {
        instancedPillars[t].instanceMatrix.needsUpdate = true;
      }
    };
    syncInstancedPillars();

    // --- SCULPTURE 2: Dual Precision-Machined Architectural Astrolabe Rings ---
    const outerRingGroup = new THREE.Group();
    const innerRingGroup = new THREE.Group();
    scene.add(outerRingGroup);
    scene.add(innerRingGroup);

    const outerTorusGeo = trackGeo(new THREE.TorusGeometry(2.85, 0.034, 10, 56));
    const outerArcGeo = trackGeo(new THREE.TorusGeometry(2.85, 0.044, 10, 32, Math.PI * 0.36));
    outerRingGroup.add(
      new THREE.Mesh(outerTorusGeo, matRingSteel),
      new THREE.Mesh(outerArcGeo, matRingEmber)
    );
    outerRingGroup.scale.setScalar(0.35);
    outerRingGroup.rotation.set(Math.PI / 2.2, -0.45, 0.2);

    const innerTorusGeo = trackGeo(new THREE.TorusGeometry(2.1, 0.022, 10, 48));
    const innerArcGeo = trackGeo(new THREE.TorusGeometry(2.1, 0.032, 10, 26, Math.PI * 0.28));
    innerRingGroup.add(
      new THREE.Mesh(innerTorusGeo, matRingSteel),
      new THREE.Mesh(innerArcGeo, matRingEmber)
    );
    innerRingGroup.scale.setScalar(0.25);
    innerRingGroup.rotation.set(-Math.PI / 2.6, 0.6, -0.5);

    // --- SCULPTURE 3: Two-Tier Extruded 3D "MY GITHUB" / "ACTIVITY" Typography ---
    const fontLoader = new FontLoader();
    const font = fontLoader.parse(HOST_GROTESK_3D_FONT);

    const titleGroup = new THREE.Group();
    titleGroup.visible = false;
    scene.add(titleGroup);

    interface LetterRig {
      group: THREE.Group;
      homeX: number;
      homeY: number;
      order: number;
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
      sideMat: THREE.Material,
      orderStart: number
    ): LetterRig[] => {
      const chars = Array.from(text);
      const items: Array<{ geo: THREE.BufferGeometry | null; w: number; ch: string }> = [];

      for (const ch of chars) {
        if (ch === ' ') {
          items.push({ geo: null, w: size * 0.34, ch });
          continue;
        }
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
        const h = bb.max.y - bb.min.y;
        g.translate(-bb.min.x - w / 2, -bb.min.y - h / 2, -depth / 2);
        items.push({ geo: g, w, ch });
      }

      const totalW =
        items.reduce((acc, it) => acc + it.w, 0) + letterGap * Math.max(0, items.length - 1);
      let cursorX = -totalW / 2;
      const rigs: LetterRig[] = [];
      let order = orderStart;

      for (const it of items) {
        const cx = cursorX + it.w / 2;
        cursorX += it.w + letterGap;
        if (!it.geo) continue;

        const holder = new THREE.Group();
        holder.position.set(cx, yOffset, -1.65);
        holder.rotation.set(0.32, -0.58, 0);
        holder.scale.setScalar(0.001);

        const mesh = new THREE.Mesh(it.geo, [frontMat, sideMat]);
        holder.add(mesh);
        titleGroup.add(holder);

        rigs.push({ group: holder, homeX: cx, homeY: yOffset, order: order++ });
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
      matGunmetalSide,
      0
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
      matEmberSide,
      topRigs.length
    );

    // Subtle horizontal chrome hairline divider separating MY GITHUB and ACTIVITY in 3D space
    const barGeo = trackGeo(new THREE.BoxGeometry(5.1, 0.016, 0.04));
    const barMesh = new THREE.Mesh(barGeo, matRingEmber);
    barMesh.position.set(0, 0.06, -0.15);
    barMesh.scale.x = 0.0001;
    titleGroup.add(barMesh);

    // Pre-compile all shaders while static #050505 backdrop covers viewport (zero frame-1 stutter)
    titleGroup.visible = true;
    renderer.compile(scene, camera);
    titleGroup.visible = false;

    // --- Camera State Proxy ---
    const camState = {
      x: -3.6,
      y: 4.5,
      z: 7.4,
      lookX: 0,
      lookY: 0.15,
      lookZ: 0,
      fov: 38,
    };

    gsap.set(root, { opacity: 0 });
    gsap.set(canvas, { opacity: 1, scale: 1, y: 0 });
    gsap.set(emberBridgeRef.current, { opacity: 0, scale: 1.03 });
    gsap.set(captionRef.current, { autoAlpha: 0, y: 12 });

    let stopRenderLoop = false;
    let firstFrameRendered = false;

    // --- EXACT 4.00-SECOND THREE.JS MASTER TIMELINE ---
    const tl = gsap.timeline({
      paused: true,
      onComplete: () => {
        stopRenderLoop = true;
        onCompleteRef.current();
      },
    });

    // 0.00s -> 0.24s: Rapid obsidian studio shutter-in so current page fades into the 3D void
    tl.to(root, { opacity: 1, duration: 0.24, ease: 'power2.out' }, 0);

    // Fire invisible route navigation once opaque 3D canvas fully covers the screen
    tl.call(() => onCoveredRef.current(), [], 0.28);

    // ACT 1 (0.04s -> 1.32s): 3D Contribution Matrix Kinetic Wave + Astrolabe Unfold
    pillars.forEach((p) => {
      const tAt = 0.08 + p.waveRatio * 0.62;
      tl.to(
        p.scale,
        {
          y: p.targetH,
          duration: 0.56,
          ease: 'expo.out',
        },
        tAt
      );
    });

    tl.to(
      outerRingGroup.scale,
      { x: 1, y: 1, z: 1, duration: 1.1, ease: 'expo.out' },
      0.06
    )
      .to(
        outerRingGroup.rotation,
        { x: 0.34, y: 0.52, z: 0.95, duration: 1.3, ease: 'power2.inOut' },
        0.06
      )
      .to(
        innerRingGroup.scale,
        { x: 1, y: 1, z: 1, duration: 1.05, ease: 'expo.out' },
        0.14
      )
      .to(
        innerRingGroup.rotation,
        { x: -0.28, y: -0.65, z: 0.72, duration: 1.3, ease: 'power2.inOut' },
        0.14
      )
      // Crane sweep down from isometric top-angle into hero front horizon
      .to(
        camState,
        {
          x: -1.75,
          y: 0.65,
          z: 6.45,
          lookX: 0,
          lookY: 0.1,
          duration: 1.35,
          ease: 'power3.inOut',
        },
        0.1
      )
      .to(
        emberLight.position,
        { x: 4.4, y: 0.9, z: 2.0, duration: 1.25, ease: 'sine.inOut' },
        0.1
      );

    // ACT 2 (1.30s -> 3.05s): Contribution Pillars Part Radially -> Sculpted 3D "MY GITHUB / ACTIVITY"
    const revealAt = 1.32;

    tl.call(
      () => {
        titleGroup.visible = true;
      },
      [],
      revealAt
    );

    pillars.forEach((p) => {
      const tAt = revealAt - 0.08 + p.waveRatio * 0.26;
      tl.to(
        p.pos,
        {
          x: p.outX,
          y: p.outY,
          z: p.outZ,
          duration: 0.88,
          ease: 'power3.inOut',
        },
        tAt
      )
        .to(
          p.rot,
          {
            x: Math.PI / 2,
            z: (p.waveRatio - 0.5) * 0.4,
            duration: 0.85,
            ease: 'power2.inOut',
          },
          tAt
        )
        .to(
          p.scale,
          {
            x: 0.62,
            y: p.targetH * 0.45,
            z: 0.62,
            duration: 0.85,
            ease: 'power2.inOut',
          },
          tAt
        );
    });

    // Expand orbital rings into an architectural halo framing the 3D title
    tl.to(
      outerRingGroup.scale,
      { x: 1.32, y: 1.32, z: 1.32, duration: 1.45, ease: 'power2.out' },
      revealAt
    )
      .to(
        outerRingGroup.position,
        { z: -1.85, duration: 1.35, ease: 'power2.out' },
        revealAt
      )
      .to(
        outerRingGroup.rotation,
        { x: 0.14, y: 1.15, z: 1.55, duration: 1.65, ease: 'sine.inOut' },
        revealAt
      )
      .to(
        innerRingGroup.scale,
        { x: 1.24, y: 1.24, z: 1.24, duration: 1.45, ease: 'power2.out' },
        revealAt
      )
      .to(
        innerRingGroup.position,
        { z: -1.55, duration: 1.35, ease: 'power2.out' },
        revealAt
      )
      .to(
        innerRingGroup.rotation,
        { x: -0.18, y: -1.35, z: 1.1, duration: 1.65, ease: 'sine.inOut' },
        revealAt
      );

    // Sculpted 3D "MY GITHUB" swings cleanly into place
    topRigs.forEach((rig, i) => {
      const tAt = revealAt + 0.08 + i * 0.036;
      tl.to(
        rig.group.position,
        { z: 0, duration: 0.62, ease: 'expo.out' },
        tAt
      )
        .to(
          rig.group.rotation,
          { x: 0, y: 0, duration: 0.66, ease: 'expo.out' },
          tAt
        )
        .to(
          rig.group.scale,
          { x: 1, y: 1, z: 1, duration: 0.52, ease: 'back.out(1.25)' },
          tAt
        );
    });

    // Hairline ember rail draws across center between MY GITHUB and ACTIVITY
    tl.to(
      barMesh.scale,
      { x: 1, duration: 0.68, ease: 'expo.out' },
      revealAt + 0.24
    );

    // Sculpted molten-ember 3D "ACTIVITY" swings in right beneath
    bottomRigs.forEach((rig, i) => {
      const tAt = revealAt + 0.26 + i * 0.038;
      tl.to(
        rig.group.position,
        { z: 0, duration: 0.66, ease: 'expo.out' },
        tAt
      )
        .to(
          rig.group.rotation,
          { x: 0, y: 0, duration: 0.68, ease: 'expo.out' },
          tAt
        )
        .to(
          rig.group.scale,
          { x: 1, y: 1, z: 1, duration: 0.56, ease: 'back.out(1.28)' },
          tAt
        );
    });

    // Cinema 4D orbital hero glide + specular ember sweep across thick beveled letters
    tl.to(
      camState,
      {
        x: 1.55,
        y: 0.22,
        z: 5.75,
        lookX: 0,
        lookY: 0.06,
        duration: 1.55,
        ease: 'sine.inOut',
      },
      revealAt + 0.14
    )
      .to(
        emberLight.position,
        { x: -4.4, y: 0.3, z: 2.15, duration: 1.48, ease: 'sine.inOut' },
        revealAt + 0.16
      )
      .to(
        captionRef.current,
        { autoAlpha: 1, y: 0, duration: 0.36, ease: 'power3.out' },
        revealAt + 0.44
      );

    // ACT 3 (3.06s -> 4.00s): Continuous Optical Z-Axis Push-Through into /activity
    const exitAt = 3.06;

    tl.to(
      captionRef.current,
      { autoAlpha: 0, y: 8, duration: 0.24, ease: 'power2.out' },
      exitAt
    )
      .to(
        camState,
        {
          x: 0,
          y: 0.08,
          z: 2.15,
          lookX: 0,
          lookY: 0.06,
          fov: 45,
          duration: 0.84,
          ease: 'power2.inOut',
        },
        exitAt
      )
      .to(
        emberLight,
        { intensity: 21, duration: 0.3, ease: 'sine.out' },
        exitAt + 0.04
      )
      .to(
        emberLight,
        { intensity: 0, duration: 0.42, ease: 'power2.inOut' },
        exitAt + 0.34
      )
      .call(() => onHandoffRef.current(), [], exitAt + 0.12)
      .to(
        canvas,
        {
          opacity: 0,
          scale: 1.07,
          y: -12,
          duration: 0.82,
          ease: 'power3.inOut',
          force3D: true,
        },
        exitAt + 0.12
      )
      .to(
        emberBridgeRef.current,
        { opacity: 0.18, scale: 1, duration: 0.32, ease: 'sine.out', force3D: true },
        exitAt + 0.2
      )
      .to(
        emberBridgeRef.current,
        { opacity: 0, duration: 0.42, ease: 'power2.out', force3D: true },
        exitAt + 0.52
      );

    // --- 60fps Render Loop ---
    let rafId = 0;
    const renderFrame = () => {
      if (stopRenderLoop) return;
      syncInstancedPillars();
      const camX = camState.x * Math.min(1.5, 1 + (vpScale - 1) * 0.25);
      const camY =
        camState.lookY +
        (camState.y - camState.lookY) * Math.min(1.9, 1 + (vpScale - 1) * 0.4);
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
        root.setAttribute('data-gh-3d-started', 'true');
        tl.play(0);
      }
      rafId = window.requestAnimationFrame(renderFrame);
    };
    renderFrame();

    const onResize = () => {
      const w = window.innerWidth;
      const h = Math.max(1, window.innerHeight);
      vpScale = getViewportScale(w, h);
      fog.density = 0.042 / Math.sqrt(vpScale);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h, false);
    };
    window.addEventListener('resize', onResize);

    return () => {
      stopRenderLoop = true;
      window.cancelAnimationFrame(rafId);
      window.removeEventListener('resize', onResize);
      tl.kill();
      geometries.forEach((g) => g.dispose());
      materials.forEach((m) => m.dispose());
      instancedPillars.forEach((im) => im.dispose());
      envRT.dispose();
      renderer.dispose();
    };
  }, []);

  return (
    <div
      ref={rootRef}
      data-gh-transition="3d"
      aria-hidden="true"
      className="pointer-events-none fixed inset-0 z-[9999] h-[100dvh] select-none overflow-hidden"
    >
      <div ref={backdropRef} className="pointer-events-none absolute inset-0 z-0 bg-[#050505]" />

      <canvas
        ref={canvasRef}
        className="relative z-10 block h-full w-full will-change-[transform,opacity]"
      />

      <div
        ref={emberBridgeRef}
        className="pointer-events-none absolute inset-0 z-15 opacity-0 will-change-[transform,opacity]"
        style={{
          backgroundImage:
            'radial-gradient(58% 50% at 50% 48%, rgba(240, 100, 13, 0.5) 0%, rgba(230, 20, 22, 0.18) 50%, rgba(7, 7, 7, 0) 80%)',
        }}
      />

      {/* Restrained single-line signature — zero AI-slop telemetry slashes */}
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
