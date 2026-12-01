import * as THREE from 'three';

/**
 * Custom GLSL shaders for the One-Take Kinetic Forge preloader.
 * All shaders use lean fragment math (no texture lookups, no multi-pass FBOs)
 * to hold 60fps across desktop and mobile WebGL contexts.
 */

export function createObsidianFloorMaterial(enableReflection: boolean): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    transparent: enableReflection,
    depthWrite: true,
    uniforms: {
      uEmberPos: { value: new THREE.Vector3(-3.5, 0.5, 0.2) },
      uEmberStrength: { value: 0.55 },
      uBaseOpacity: { value: enableReflection ? 0.72 : 1.0 },
      uPortalGlow: { value: 0.0 },
    },
    vertexShader: /* glsl */ `
      varying vec3 vWorldPos;
      void main() {
        vec4 worldPosition = modelMatrix * vec4(position, 1.0);
        vWorldPos = worldPosition.xyz;
        gl_Position = projectionMatrix * viewMatrix * worldPosition;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform vec3 uEmberPos;
      uniform float uEmberStrength;
      uniform float uBaseOpacity;
      uniform float uPortalGlow;
      varying vec3 vWorldPos;

      void main() {
        float distFromCenter = length(vWorldPos.xz * vec2(0.72, 0.62));

        // Smooth radial studio pool so the obsidian floor reads like honed dark stone without grazing-angle moire.
        float studioPool = exp(-distFromCenter * distFromCenter * 0.18) * 0.022;
        float brushedSheen = (0.5 + 0.5 * sin(vWorldPos.z * 3.2)) * exp(-distFromCenter * 0.45) * 0.006;

        // Warm ember spill directly beneath the moving coin / light source.
        float coinDist = length(vWorldPos.xz - uEmberPos.xz);
        float coinGlow = exp(-coinDist * coinDist * 0.34) * uEmberStrength;

        // Warm forge spill reaching forward from the depth portal at z = -5.65.
        float portalDist = length((vWorldPos.xz - vec2(0.0, -5.2)) * vec2(0.45, 0.32));
        float portalSpill = exp(-portalDist * portalDist * 0.48) * uPortalGlow;

        vec3 baseCol = vec3(0.011, 0.011, 0.013) + vec3(studioPool + brushedSheen);
        vec3 emberCol = vec3(0.941, 0.392, 0.051);
        vec3 deepRedCol = vec3(0.690, 0.071, 0.020);

        vec3 color = baseCol
          + emberCol * (coinGlow * 0.28 + portalSpill * 0.38)
          + deepRedCol * (portalSpill * 0.20);

        // Distance-based reflection fade: crisp near stage center, dissolving smoothly to solid obsidian at edges.
        float edgeFade = smoothstep(2.0, 9.8, distFromCenter);
        float alpha = mix(uBaseOpacity, 0.99, edgeFade);

        gl_FragColor = vec4(color, alpha);
      }
    `,
  });
}

export function createShockwaveMaterial(): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
    uniforms: {
      uProgress: { value: 0.0 },
      uIntensity: { value: 0.0 },
      uColorCore: { value: new THREE.Color(0xff9c4a) },
      uColorOuter: { value: new THREE.Color(0xf0640d) },
    },
    vertexShader: /* glsl */ `
      varying vec2 vUv;
      void main() {
        vUv = uv * 2.0 - 1.0;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uProgress;
      uniform float uIntensity;
      uniform vec3 uColorCore;
      uniform vec3 uColorOuter;
      varying vec2 vUv;

      void main() {
        float r = length(vUv);
        float ringRadius = mix(0.08, 0.92, uProgress);
        float ringWidth = mix(0.09, 0.028, uProgress);
        float ring = exp(-pow((r - ringRadius) / max(0.001, ringWidth), 2.0));

        // Secondary trailing harmonic ripple for organic energy decay.
        float trailRadius = max(0.0, ringRadius - 0.12);
        float trail = exp(-pow((r - trailRadius) / max(0.001, ringWidth * 1.45), 2.0)) * 0.38;

        float fadeOut = (1.0 - smoothstep(0.62, 1.0, uProgress)) * (1.0 - smoothstep(0.88, 1.0, r));
        float alpha = (ring + trail) * fadeOut * uIntensity;
        if (alpha < 0.002) discard;

        vec3 col = mix(uColorOuter, uColorCore, clamp(ring, 0.0, 1.0));
        gl_FragColor = vec4(col * alpha, alpha);
      }
    `,
  });
}

export function createContactGlowMaterial(): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.NormalBlending,
    uniforms: {
      uStrength: { value: 0.0 },
      uEmber: { value: 0.0 },
    },
    vertexShader: /* glsl */ `
      varying vec2 vUv;
      void main() {
        vUv = uv * 2.0 - 1.0;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uStrength;
      uniform float uEmber;
      varying vec2 vUv;

      void main() {
        float r = length(vUv);
        float shadow = exp(-r * r * 5.2) * uStrength;
        float rimGlow = exp(-pow((r - 0.42) / 0.22, 2.0)) * uEmber;

        vec3 col = mix(vec3(0.0), vec3(0.941, 0.392, 0.051), clamp(rimGlow * 1.6, 0.0, 1.0));
        float alpha = clamp(shadow * 0.72 + rimGlow * 0.35, 0.0, 0.9);
        if (alpha < 0.003) discard;

        gl_FragColor = vec4(col, alpha);
      }
    `,
  });
}

export function createEmberRailMaterial(): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    uniforms: {
      uProgress: { value: 0.0 },
      uFade: { value: 1.0 },
    },
    vertexShader: /* glsl */ `
      varying vec2 vUv;
      void main() {
        vUv = uv;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uProgress;
      uniform float uFade;
      varying vec2 vUv;

      void main() {
        float head = uProgress;
        float visibleMask = 1.0 - smoothstep(head - 0.015, head + 0.008, vUv.x);
        float tipBoost = exp(-pow((vUv.x - head) / 0.055, 2.0));
        float tailGrad = smoothstep(0.0, 0.14, vUv.x) * (0.42 + 0.58 * smoothstep(max(0.0, head - 0.55), head, vUv.x));

        // Soft vertical profile so the rail glows like molten light recessed into obsidian.
        float vProfile = exp(-pow((vUv.y - 0.5) / 0.26, 2.0));

        float intensity = (tailGrad * visibleMask * 0.78 + tipBoost * 1.45) * vProfile * uFade;
        if (intensity < 0.004) discard;

        vec3 baseEmber = vec3(0.941, 0.392, 0.051);
        vec3 hotCore = vec3(1.0, 0.84, 0.62);
        vec3 col = mix(baseEmber, hotCore, clamp(tipBoost * 0.85, 0.0, 1.0));

        gl_FragColor = vec4(col * intensity, clamp(intensity, 0.0, 1.0));
      }
    `,
  });
}

export function createPortalHaloMaterial(): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
    uniforms: {
      uIntensity: { value: 0.0 },
      uCoreBloom: { value: 0.0 },
      uTime: { value: 0.0 },
    },
    vertexShader: /* glsl */ `
      varying vec2 vUv;
      void main() {
        vUv = uv * 2.0 - 1.0;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uIntensity;
      uniform float uCoreBloom;
      uniform float uTime;
      varying vec2 vUv;

      void main() {
        float r = length(vUv);
        float angle = atan(vUv.y, vUv.x);

        // Subtle organic plasma shimmer along the aperture corona.
        float shimmer = 0.92 + 0.08 * sin(angle * 3.0 + uTime * 2.4) * cos(angle * 2.0 - uTime * 1.7);

        // Ring corona hugging the portal rim + warm Hero-matching radial flood during Act 4 fly-through.
        float corona = exp(-pow((r - 0.56) / 0.14, 2.0)) * shimmer;
        float ambientHalo = exp(-r * r * 2.4) * 0.55;
        float coreFlood = exp(-r * r * 1.05) * uCoreBloom;

        // Hero radial palette: #F0640D ember -> #B01205 crimson -> #180D08 obsidian base.
        vec3 heroEmber = vec3(0.941, 0.392, 0.051);
        vec3 heroCrimson = vec3(0.690, 0.071, 0.020);
        vec3 hotWhite = vec3(1.0, 0.82, 0.62);

        vec3 col = heroCrimson * ambientHalo * 0.85
          + heroEmber * (corona * 0.95 + coreFlood * 1.1)
          + hotWhite * (corona * corona * 0.25 + coreFlood * 0.28);

        float radialEdge = 1.0 - smoothstep(0.75, 1.0, r);
        float alpha = clamp((corona * 0.72 + ambientHalo * 0.42 + coreFlood * 0.92) * uIntensity * radialEdge, 0.0, 1.0);
        if (alpha < 0.002) discard;

        gl_FragColor = vec4(col * uIntensity * radialEdge, alpha);
      }
    `,
  });
}

export function createEmberParticles(count: number): {
  geometry: THREE.BufferGeometry;
  material: THREE.ShaderMaterial;
  points: THREE.Points;
} {
  const geometry = new THREE.BufferGeometry();
  const positions = new Float32Array(count * 3);
  const scales = new Float32Array(count);
  const seeds = new Float32Array(count);
  const tones = new Float32Array(count);

  // Deterministic pseudo-random distribution so every visit has balanced composition.
  let s = 1337;
  const rand = () => {
    s = (s * 16807) % 2147483647;
    return (s - 1) / 2147483646;
  };

  for (let i = 0; i < count; i++) {
    const spreadX = (rand() - 0.5) * 14.5;
    const spreadY = 0.08 + rand() * 4.4;
    const spreadZ = 3.2 - rand() * 13.5;

    positions[i * 3] = spreadX;
    positions[i * 3 + 1] = spreadY;
    positions[i * 3 + 2] = spreadZ;

    scales[i] = 0.55 + rand() * 1.35;
    seeds[i] = rand() * Math.PI * 2;
    tones[i] = rand(); // 0 -> warm silver mote, 1 -> glowing ember spark
  }

  geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geometry.setAttribute('aScale', new THREE.BufferAttribute(scales, 1));
  geometry.setAttribute('aSeed', new THREE.BufferAttribute(seeds, 1));
  geometry.setAttribute('aTone', new THREE.BufferAttribute(tones, 1));

  const material = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    uniforms: {
      uTime: { value: 0.0 },
      uPixelRatio: { value: 1.5 },
      uWarp: { value: 0.0 },
      uOpacity: { value: 0.0 },
    },
    vertexShader: /* glsl */ `
      attribute float aScale;
      attribute float aSeed;
      attribute float aTone;
      uniform float uTime;
      uniform float uPixelRatio;
      uniform float uWarp;
      varying float vTone;
      varying float vAlpha;

      void main() {
        vTone = aTone;
        vec3 p = position;

        // Gentle upward thermal drift with curl-like horizontal sway.
        p.y += mod(uTime * (0.14 + aScale * 0.08) + aSeed, 4.2) * 0.24;
        p.x += sin(uTime * 0.9 + aSeed) * 0.16;

        // Forward warp rush during the portal fly-through.
        p.z += uWarp * (2.6 + aScale * 2.2);

        vec4 mvPosition = modelViewMatrix * vec4(p, 1.0);
        float dist = max(0.8, -mvPosition.z);

        // Soft fade near camera lens and far fog edge.
        float nearFade = smoothstep(0.9, 2.2, dist);
        float farFade = 1.0 - smoothstep(10.5, 16.5, dist);
        float twinkle = 0.65 + 0.35 * sin(uTime * 2.6 + aSeed * 3.0);
        vAlpha = nearFade * farFade * twinkle;

        gl_PointSize = clamp((16.0 * aScale * uPixelRatio * (1.0 + uWarp * 0.55)) / dist, 1.5, 22.0);
        gl_Position = projectionMatrix * mvPosition;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uOpacity;
      varying float vTone;
      varying float vAlpha;

      void main() {
        vec2 c = gl_PointCoord * 2.0 - 1.0;
        float r2 = dot(c, c);
        if (r2 > 1.0) discard;

        float soft = exp(-r2 * 4.2);
        vec3 silver = vec3(0.88, 0.91, 0.96);
        vec3 ember = vec3(0.98, 0.45, 0.10);
        vec3 col = mix(silver, ember, smoothstep(0.28, 0.78, vTone));

        float alpha = soft * vAlpha * uOpacity * mix(0.45, 0.92, vTone);
        if (alpha < 0.004) discard;
        gl_FragColor = vec4(col * alpha, alpha);
      }
    `,
  });

  const points = new THREE.Points(geometry, material);
  points.frustumCulled = false;
  return { geometry, material, points };
}
