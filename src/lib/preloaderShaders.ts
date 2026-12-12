import * as THREE from 'three';

// Lean procedural GLSL shaders (zero texture fetches, zero multi-pass FBOs) for locked 60fps WebGL rendering.

export function createStudioHorizonMaterial(): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    transparent: false,
    depthWrite: false,
    depthTest: false,
    uniforms: {
      uGlow: { value: 0.48 },
      uTime: { value: 0.0 },
      uAccentX: { value: 0.0 },
    },
    vertexShader: /* glsl */ `
      varying vec2 vUv;
      void main() {
        vUv = uv;
        gl_Position = vec4(position.xy, 0.9999, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uGlow;
      uniform float uTime;
      uniform float uAccentX;
      varying vec2 vUv;

      void main() {
        // Subtle Horological Obsidian Studio atmosphere: replaces pure-black upper void with warm horizon depth.
        float yFromHorizon = vUv.y - 0.36;
        float horizonBand = exp(-pow(yFromHorizon / 0.24, 2.0));
        float upperMist = exp(-pow((vUv.y - 0.54) / 0.34, 2.0)) * 0.36;
        float radialX = exp(-pow((vUv.x - (0.5 + uAccentX * 0.18)) / 0.48, 2.0));
        float breathe = 0.94 + 0.06 * sin(uTime * 0.85);

        vec3 zenith = vec3(0.016, 0.016, 0.020);
        vec3 slateMist = vec3(0.035, 0.038, 0.048);
        vec3 deepCrimson = vec3(0.185, 0.032, 0.012);
        vec3 warmEmber = vec3(0.460, 0.165, 0.026);

        vec3 col = zenith
          + slateMist * upperMist
          + deepCrimson * horizonBand * (0.45 + 0.55 * radialX) * uGlow * breathe
          + warmEmber * pow(horizonBand, 2.2) * radialX * uGlow * 0.36 * breathe;

        // Subtle vignette framing around corners so central 3D sculpture holds optical command.
        vec2 centered = vUv * 2.0 - 1.0;
        float vignette = 1.0 - smoothstep(0.65, 1.48, length(centered * vec2(0.82, 1.0)));
        col *= mix(0.68, 1.0, vignette);

        // Screen-space micro-dither eliminates 8-bit gradient banding on dark displays.
        float dither = (fract(sin(dot(gl_FragCoord.xy, vec2(12.9898, 78.233))) * 43758.5453) - 0.5) * 0.0035;
        gl_FragColor = vec4(max(vec3(0.0), col + dither), 1.0);
      }
    `,
  });
}

export function createObsidianFloorMaterial(enableReflection: boolean): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    uniforms: {
      uEmberPos: { value: new THREE.Vector3(-3.5, 0.5, 0.2) },
      uEmberStrength: { value: 0.55 },
      uBaseOpacity: { value: enableReflection ? 0.68 : 0.94 },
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

      float hash12(vec2 p) {
        vec3 p3 = fract(vec3(p.xyx) * 0.1031);
        p3 += dot(p3, p3.yzx + 33.33);
        return fract((p3.x + p3.y) * p3.z);
      }

      void main() {
        float distFromCenter = length(vWorldPos.xz * vec2(0.70, 0.58));

        // Micro-brushed anisotropic obsidian grain (subtle horizontal CNC sheen, zero periodic banding).
        float brushRow = floor(vWorldPos.z * 58.0);
        float brushGrain = (hash12(vec2(brushRow, floor(vWorldPos.x * 3.5))) - 0.5) * 0.0065;
        float brushMask = 1.0 - smoothstep(1.2, 8.5, distFromCenter);

        // Anisotropic studio key-light pool without periodic sine-wave banding.
        float studioPool = exp(-distFromCenter * distFromCenter * 0.14) * 0.028;
        float coolRim = exp(-pow(length(vWorldPos.xz - vec2(-2.8, 1.6)) * 0.42, 2.0)) * 0.015;

        // Warm ember spill coupled to the live 3D coin coordinates.
        vec2 coinDelta = (vWorldPos.xz - uEmberPos.xz) * vec2(0.92, 0.68);
        float coinGlow = exp(-dot(coinDelta, coinDelta) * 0.42) * uEmberStrength;

        // Anamorphic floor corridor stretching forward from the depth portal at z = -5.65.
        vec2 portalDelta = (vWorldPos.xz - vec2(0.0, -4.85)) * vec2(0.56, 0.24);
        float portalSpill = exp(-dot(portalDelta, portalDelta) * 0.52) * uPortalGlow;

        vec3 baseCol = vec3(0.011, 0.011, 0.014)
          + vec3(studioPool + brushGrain * brushMask)
          + vec3(0.76, 0.84, 0.96) * coolRim;
        vec3 emberCol = vec3(0.941, 0.392, 0.051);
        vec3 deepRedCol = vec3(0.690, 0.071, 0.020);

        vec3 color = baseCol
          + emberCol * (coinGlow * 0.28 + portalSpill * 0.38)
          + deepRedCol * (portalSpill * 0.24);

        // Screen-space micro-dither prevents 8-bit dark gradient banding on wide monitors.
        float dither = (fract(sin(dot(gl_FragCoord.xy, vec2(12.9898, 78.233))) * 43758.5453) - 0.5) * 0.003;
        color = max(vec3(0.0), color + dither);

        // Crisp mirror window near stage center, feathering gently into the studio cyclorama horizon at far distance.
        float edgeFade = smoothstep(1.85, 9.2, distFromCenter);
        float farCoveFade = 1.0 - smoothstep(10.5, 25.5, distFromCenter);
        float alpha = mix(uBaseOpacity, 0.96, edgeFade) * farCoveFade;
        if (alpha < 0.004) discard;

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
      uColorCore: { value: new THREE.Color(0xffb06b) },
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
        float ringRadius = mix(0.06, 0.94, uProgress);
        float filamentW = mix(0.055, 0.018, uProgress);
        float filament = exp(-pow((r - ringRadius) / max(0.001, filamentW), 2.0));

        float wakeRadius = max(0.0, ringRadius - 0.10);
        float wake = exp(-pow((r - wakeRadius) / max(0.001, filamentW * 2.4), 2.0)) * 0.34;

        float fadeOut = (1.0 - smoothstep(0.56, 1.0, uProgress)) * (1.0 - smoothstep(0.86, 1.0, r));
        float alpha = (filament + wake) * fadeOut * uIntensity;
        if (alpha < 0.002) discard;

        vec3 col = mix(uColorOuter, uColorCore, clamp(filament * 0.9, 0.0, 1.0));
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
        float shadow = exp(-r * r * 5.6) * uStrength;
        float rimGlow = exp(-pow((r - 0.38) / 0.20, 2.0)) * uEmber;

        vec3 col = mix(vec3(0.0), vec3(0.941, 0.392, 0.051), clamp(rimGlow * 1.55, 0.0, 1.0));
        float alpha = clamp(shadow * 0.76 + rimGlow * 0.32, 0.0, 0.92);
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
        float visibleMask = 1.0 - smoothstep(head - 0.012, head + 0.006, vUv.x);
        float tipBoost = exp(-pow((vUv.x - head) / 0.042, 2.0));
        float tailGrad = smoothstep(0.0, 0.12, vUv.x) * (0.38 + 0.62 * smoothstep(max(0.0, head - 0.58), head, vUv.x));

        // Dual-width profile: crisp etched filament inside a soft recessed floor glow.
        float vCore = exp(-pow((vUv.y - 0.5) / 0.095, 2.0));
        float vHalo = exp(-pow((vUv.y - 0.5) / 0.31, 2.0));
        float vProfile = vCore * 0.72 + vHalo * 0.48;

        float intensity = (tailGrad * visibleMask * 0.78 + tipBoost * 1.48) * vProfile * uFade;
        if (intensity < 0.003) discard;

        vec3 baseEmber = vec3(0.941, 0.392, 0.051);
        vec3 hotCore = vec3(1.0, 0.86, 0.66);
        vec3 col = mix(baseEmber, hotCore, clamp(tipBoost * 0.8 + vCore * 0.32, 0.0, 1.0));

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

        float caustic = 0.90 + 0.10 * sin(angle * 4.0 + uTime * 1.85) * cos(angle * 3.0 - uTime * 1.35);
        float fineRays = 0.96 + 0.04 * sin(angle * 12.0 - uTime * 0.9);

        float corona = exp(-pow((r - 0.54) / 0.125, 2.0)) * caustic * fineRays;
        float ambientHalo = exp(-r * r * 2.35) * 0.52;
        float coreFlood = exp(-r * r * 1.12) * uCoreBloom;

        // Matches Hero stage gradient (#F0640D -> #B01205 -> #050505) for seamless spatial continuity.
        vec3 heroEmber = vec3(0.941, 0.392, 0.051);
        vec3 heroCrimson = vec3(0.690, 0.071, 0.020);
        vec3 hotGold = vec3(1.0, 0.84, 0.64);

        vec3 col = heroCrimson * ambientHalo * 0.84
          + heroEmber * (corona * 0.92 + coreFlood * 1.05)
          + hotGold * (corona * corona * 0.28 + coreFlood * 0.26);

        float radialEdge = 1.0 - smoothstep(0.74, 1.0, r);
        float alpha = clamp((corona * 0.72 + ambientHalo * 0.40 + coreFlood * 0.90) * uIntensity * radialEdge, 0.0, 1.0);
        if (alpha < 0.002) discard;

        gl_FragColor = vec4(col * uIntensity * radialEdge, alpha);
      }
    `,
  });
}

// Hardware-accelerated premultiplied alpha cutout that punches the circular Hero portal directly in WebGL,
// avoiding per-frame CSS mask-image string rasterization on the full-screen canvas.
export function createOpticalIrisMaterial(): THREE.ShaderMaterial {
  const mat = new THREE.ShaderMaterial({
    transparent: true,
    depthTest: false,
    depthWrite: false,
    blending: THREE.CustomBlending,
    blendEquation: THREE.AddEquation,
    blendSrc: THREE.OneFactor,
    blendDst: THREE.OneMinusSrcAlphaFactor,
    blendEquationAlpha: THREE.AddEquation,
    blendSrcAlpha: THREE.ZeroFactor,
    blendDstAlpha: THREE.OneMinusSrcAlphaFactor,
    uniforms: {
      uProgress: { value: 0.0 },
      uAspect: { value: 1.6 },
      uCenter: { value: new THREE.Vector2(0.0, 0.0) },
    },
    vertexShader: /* glsl */ `
      varying vec2 vNdc;
      void main() {
        vNdc = position.xy;
        gl_Position = vec4(position.xy, 0.0, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uProgress;
      uniform float uAspect;
      uniform vec2 uCenter;
      varying vec2 vNdc;

      void main() {
        vec2 p = vNdc - uCenter;
        p.x *= uAspect;
        float dist = length(p);

        // Single linear-to-smooth mapping (avoid double-easing against GSAP timelines so aperture opens steadily).
        float t = clamp(uProgress, 0.0, 1.0);
        float maxRadius = length(vec2(uAspect, 1.0)) * 1.48;
        float radius = t * maxRadius;
        float feather = mix(0.32, 0.72, t);

        // Soft wide optical aperture paired with a full-frame dissolve so corners and center melt evenly.
        float radialHole = 1.0 - smoothstep(max(0.0, radius - feather), radius + feather * 0.55, dist);
        float globalMelt = smoothstep(0.28, 0.94, t);
        float holeMask = max(radialHole, globalMelt);

        // Subtle warm optical rim without washing out the underlying viewport.
        float lipWidth = max(0.08, feather * 0.48);
        float lip = exp(-pow((dist - radius) / lipWidth, 2.0));
        float envelope = sin(t * 3.14159265) * (1.0 - smoothstep(0.55, 0.88, t));
        vec3 lipColor = mix(vec3(0.941, 0.392, 0.051), vec3(1.0, 0.78, 0.54), lip * 0.45);
        vec3 rimLight = lipColor * lip * envelope * 0.22 * (1.0 - holeMask * 0.8);

        gl_FragColor = vec4(rimLight, clamp(holeMask, 0.0, 1.0));
      }
    `,
  });
  return mat;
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

  let s = 1337;
  const rand = () => {
    s = (s * 16807) % 2147483647;
    return (s - 1) / 2147483646;
  };

  for (let i = 0; i < count; i++) {
    positions[i * 3] = (rand() - 0.5) * 14.5;
    positions[i * 3 + 1] = 0.08 + rand() * 4.4;
    positions[i * 3 + 2] = 3.2 - rand() * 13.5;

    scales[i] = 0.55 + rand() * 1.35;
    seeds[i] = rand() * Math.PI * 2;
    tones[i] = rand();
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
      varying vec2 vDir;
      varying float vWarp;

      void main() {
        vTone = aTone;
        vWarp = uWarp;
        vec3 p = position;

        p.y += mod(uTime * (0.12 + aScale * 0.07) + aSeed, 4.2) * 0.24;
        p.x += sin(uTime * 0.78 + aSeed) * 0.15;
        p.z += uWarp * (2.8 + aScale * 2.4);

        vec4 mvPosition = modelViewMatrix * vec4(p, 1.0);
        float dist = max(0.8, -mvPosition.z);

        float nearFade = smoothstep(0.9, 2.2, dist);
        float farFade = 1.0 - smoothstep(10.5, 16.5, dist);
        float twinkle = 0.72 + 0.28 * sin(uTime * 2.2 + aSeed * 3.0);
        vAlpha = nearFade * farFade * twinkle;

        vec4 clipPos = projectionMatrix * mvPosition;
        vec2 ndc = clipPos.xy / max(0.001, clipPos.w);
        float ndcLen = length(ndc);
        // gl_PointCoord Y points downward while NDC Y points upward, so invert Y for radial alignment.
        vDir = ndcLen > 0.001 ? normalize(vec2(ndc.x, -ndc.y)) : vec2(0.0, -1.0);

        gl_PointSize = clamp((15.5 * aScale * uPixelRatio * (1.0 + uWarp * 0.72)) / dist, 1.5, 24.0);
        gl_Position = clipPos;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uOpacity;
      varying float vTone;
      varying float vAlpha;
      varying vec2 vDir;
      varying float vWarp;

      void main() {
        vec2 c = gl_PointCoord * 2.0 - 1.0;

        // Compress perpendicular axis during portal fly-through so motes streak radially from aperture center.
        vec2 perp = vec2(-vDir.y, vDir.x);
        float along = dot(c, vDir) / (1.0 + vWarp * 0.85);
        float across = dot(c, perp) * (1.0 + vWarp * 0.95);
        float r2 = along * along + across * across;
        if (r2 > 1.0) discard;

        float soft = exp(-r2 * 4.4);
        vec3 silver = vec3(0.89, 0.92, 0.97);
        vec3 ember = vec3(0.98, 0.46, 0.11);
        vec3 col = mix(silver, ember, smoothstep(0.28, 0.78, vTone));

        float alpha = soft * vAlpha * uOpacity * mix(0.42, 0.90, vTone);
        if (alpha < 0.004) discard;
        gl_FragColor = vec4(col * alpha, alpha);
      }
    `,
  });

  const points = new THREE.Points(geometry, material);
  points.frustumCulled = false;
  return { geometry, material, points };
}
