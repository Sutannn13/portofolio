'use client';

import React, { memo, useEffect, useRef } from 'react';

const VERTEX_SHADER = `
attribute vec2 a_pos;
varying vec2 v_uv;
void main() {
  v_uv = a_pos * 0.5 + 0.5;
  gl_Position = vec4(a_pos, 0.0, 1.0);
}
`;

// Fluid multi-curtain Ember Aurora shader tuned to #070707 / #E61416 / #F26B0D / #FFB84D
const FRAGMENT_SHADER = `
precision highp float;

varying vec2 v_uv;
uniform float u_time;
uniform vec2 u_res;

float hash(vec2 p) {
  return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123);
}

float noise(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  vec2 u = f * f * (3.0 - 2.0 * f);
  return mix(
    mix(hash(i + vec2(0.0, 0.0)), hash(i + vec2(1.0, 0.0)), u.x),
    mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), u.x),
    u.y
  );
}

float fbm(vec2 p) {
  float v = 0.0;
  float a = 0.5;
  mat2 rot = mat2(0.80, 0.60, -0.60, 0.80);
  for (int i = 0; i < 4; i++) {
    v += a * noise(p);
    p = rot * p * 2.02 + vec2(1.7, 9.2);
    a *= 0.5;
  }
  return v;
}

// Single northern-lights curtain: sharp luminous bottom fold + shimmering upward vertical rays
vec2 auroraCurtain(vec2 uv, float baseH, float amp, float freq, float speed, float phase) {
  float t = u_time * speed;

  // Fluid folding spline that travels visibly across the footer
  float fold = sin(uv.x * freq + t + phase) * amp
             + sin(uv.x * (freq * 1.9) - t * 0.85 + phase * 1.7) * (amp * 0.48)
             + cos(uv.x * (freq * 0.65) + t * 0.55 - phase) * (amp * 0.35);

  float domainWarp = (fbm(vec2(uv.x * 2.4 + t * 0.34, uv.y * 1.1 - t * 0.18 + phase)) - 0.5) * 0.24;
  float yFold = baseH + fold + domainWarp;
  float d = uv.y - yFold;

  // Sharp glowing fold edge right at d = 0, soft vertical aurora veil trailing upward
  float coreEdge = exp(-abs(d) * 14.0);
  float upwardVeil = exp(-max(d, 0.0) * 3.4) * smoothstep(-0.10, 0.025, d);

  // Shimmering vertical aurora light columns drifting horizontally along the ribbon
  float rayCoord = uv.x * 13.5 + fbm(vec2(uv.x * 3.2 - t * 0.42, phase)) * 2.8 - t * 0.9;
  float rays = 0.45 + 0.55 * pow(0.5 + 0.5 * sin(rayCoord), 2.0);
  float fineRays = 0.55 + 0.45 * noise(vec2(uv.x * 24.0 + t * 1.3, uv.y * 1.4 + phase));

  float veil = upwardVeil * rays * fineRays;
  float edge = coreEdge * (0.65 + 0.55 * rays);
  return vec2(veil, edge);
}

void main() {
  vec2 uv = v_uv;
  float t = u_time;

  // Keep deep dark obsidian sky near the top-left while curves lift gracefully right & left
  float contour = 0.20 + 0.15 * smoothstep(0.45, 1.0, uv.x) + 0.08 * smoothstep(0.30, 0.0, uv.x);

  // Three counter-flowing aurora curtains crossing and folding visibly
  vec2 c1 = auroraCurtain(uv, contour + 0.04, 0.13, 3.6, 1.05, 0.0);
  vec2 c2 = auroraCurtain(uv, contour + 0.16, 0.14, 4.3, -0.82, 2.3);
  vec2 c3 = auroraCurtain(uv, contour + 0.26, 0.11, 2.8, 0.68, 4.7);

  // Traveling ignition pulses gliding across the aurora bands so the orange visibly "nyala"
  float pulseA = exp(-pow((uv.x - (0.5 + 0.44 * sin(t * 0.72))) * 2.8, 2.0));
  float pulseB = exp(-pow((uv.x - (0.5 + 0.42 * cos(t * 0.54 + 1.1))) * 3.0, 2.0));
  float ignite = 0.78 + 0.48 * pulseA + 0.36 * pulseB;

  // Exact ember palette matching the footer (zero yellow-green shift at peak glow)
  vec3 obsidian    = vec3(0.0275, 0.0275, 0.0275); // #070707
  vec3 deepCrimson = vec3(0.76, 0.05, 0.04);       // deep ember shadow
  vec3 crimson     = vec3(0.92, 0.08, 0.08);       // #E61416
  vec3 vermilion   = vec3(0.96, 0.38, 0.05);       // #F26B0D
  vec3 emberGlow   = vec3(1.00, 0.48, 0.16);       // rich incandescent orange
  vec3 solarCore   = vec3(1.00, 0.66, 0.40);       // warm peach-orange crest

  // Dynamic glowing molten floor under the curtains
  float floorWave = 0.46 + 0.14 * sin(uv.x * 3.0 + t * 0.9) + 0.08 * cos(uv.x * 5.2 - t * 0.6);
  float basePool = smoothstep(0.56, 0.0, uv.y) * floorWave;

  vec3 col = obsidian;
  col += deepCrimson * (basePool * 0.95 + c3.x * 0.60);
  col += crimson * (c2.x * 0.88 * ignite + c2.y * 0.56);
  col += vermilion * (c1.x * 1.05 * ignite + basePool * 0.78 + c3.y * 0.48);

  // Bright luminous aurora crests where folds peak & curtains cross
  float crest = (c1.y * 0.92 + c2.y * 0.68 + c1.x * c2.x * 1.35) * ignite;
  col += emberGlow * crest * 0.42 + solarCore * smoothstep(0.85, 2.1, crest) * 0.34;

  // Smooth fade into pure #070707 at top so FAQ -> Footer has zero hard edge
  float topMask = smoothstep(0.98, 0.58, uv.y);
  col = mix(obsidian, col, topMask);

  // Filmic soft shoulder keeps bright amber rich and glowing rather than clipped white
  col = col / (vec3(1.0) + col * 0.22);

  // Subtle dither prevents gradient banding
  float dither = (hash(gl_FragCoord.xy + fract(t)) - 0.5) / 255.0;
  col = clamp(col + dither, 0.0, 1.0);

  gl_FragColor = vec4(col, 1.0);
}
`;

function compileShader(gl: WebGLRenderingContext, type: number, source: string): WebGLShader | null {
  const shader = gl.createShader(type);
  if (!shader) return null;
  gl.shaderSource(shader, source);
  gl.compileShader(shader);
  if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
    gl.deleteShader(shader);
    return null;
  }
  return shader;
}

function drawCanvas2DFallback(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  t: number
) {
  ctx.fillStyle = '#070707';
  ctx.fillRect(0, 0, w, h);

  // Layered flowing aurora ribbons in 2D canvas if WebGL is unavailable
  ctx.save();
  ctx.globalCompositeOperation = 'screen';

  const ribbons = [
    { x: 0.25 + 0.35 * Math.sin(t * 0.85), y: 0.78 + 0.08 * Math.cos(t * 0.7), rx: 0.55, c0: 'rgba(242,107,13,0.95)', c1: 'rgba(230,20,22,0.32)' },
    { x: 0.75 + 0.30 * Math.cos(t * 0.72), y: 0.68 + 0.10 * Math.sin(t * 0.9), rx: 0.52, c0: 'rgba(255,168,58,0.75)', c1: 'rgba(242,107,13,0.28)' },
    { x: 0.50 + 0.38 * Math.sin(t * 0.62 + 2.0), y: 0.85 + 0.07 * Math.cos(t * 0.8), rx: 0.48, c0: 'rgba(230,20,22,0.85)', c1: 'rgba(242,107,13,0.22)' },
  ];

  ribbons.forEach((r) => {
    const cx = w * r.x;
    const cy = h * r.y;
    const rad = Math.max(w * r.rx, h * 0.65);
    const g = ctx.createRadialGradient(cx, cy, 0, cx, cy, rad);
    g.addColorStop(0, r.c0);
    g.addColorStop(0.45, r.c1);
    g.addColorStop(1, 'rgba(7,7,7,0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, h);
  });
  ctx.restore();

  const fade = ctx.createLinearGradient(0, 0, 0, h * 0.48);
  fade.addColorStop(0, '#070707');
  fade.addColorStop(1, 'rgba(7,7,7,0)');
  ctx.fillStyle = fade;
  ctx.fillRect(0, 0, w, h * 0.48);
}

const FooterAurora = memo(function FooterAurora() {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    const prefersReduced =
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    let rafId = 0;
    let isVisible = true;
    let disposed = false;

    const setBufferSize = () => {
      const rect = canvas.getBoundingClientRect();
      const targetW = Math.max(360, Math.min(1120, Math.round(rect.width * 0.72)));
      const targetH = Math.max(200, Math.min(640, Math.round(rect.height * 0.72)));
      if (canvas.width !== targetW || canvas.height !== targetH) {
        canvas.width = targetW;
        canvas.height = targetH;
      }
    };
    setBufferSize();

    const gl = canvas.getContext('webgl', {
      alpha: false,
      antialias: false,
      depth: false,
      stencil: false,
      powerPreference: 'high-performance',
    });

    let program: WebGLProgram | null = null;
    let timeLoc: WebGLUniformLocation | null = null;
    let resLoc: WebGLUniformLocation | null = null;
    let buffer: WebGLBuffer | null = null;
    let ctx2d: CanvasRenderingContext2D | null = null;

    if (gl) {
      const vs = compileShader(gl, gl.VERTEX_SHADER, VERTEX_SHADER);
      const fs = compileShader(gl, gl.FRAGMENT_SHADER, FRAGMENT_SHADER);
      if (vs && fs) {
        program = gl.createProgram();
        if (program) {
          gl.attachShader(program, vs);
          gl.attachShader(program, fs);
          gl.linkProgram(program);
          if (gl.getProgramParameter(program, gl.LINK_STATUS)) {
            gl.useProgram(program);
            buffer = gl.createBuffer();
            gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
            gl.bufferData(
              gl.ARRAY_BUFFER,
              new Float32Array([-1, -1, 1, -1, -1, 1, -1, 1, 1, -1, 1, 1]),
              gl.STATIC_DRAW
            );
            const posLoc = gl.getAttribLocation(program, 'a_pos');
            gl.enableVertexAttribArray(posLoc);
            gl.vertexAttribPointer(posLoc, 2, gl.FLOAT, false, 0, 0);
            timeLoc = gl.getUniformLocation(program, 'u_time');
            resLoc = gl.getUniformLocation(program, 'u_res');
          } else {
            gl.deleteProgram(program);
            program = null;
          }
        }
        gl.deleteShader(vs);
        gl.deleteShader(fs);
      }
    }

    if (!program) {
      ctx2d = canvas.getContext('2d');
    }

    const startTime = performance.now();

    const drawFrame = (now: number) => {
      if (disposed) return;
      const elapsed = prefersReduced ? 2.4 : (now - startTime) * 0.001;

      if (gl && program) {
        gl.viewport(0, 0, canvas.width, canvas.height);
        if (timeLoc) gl.uniform1f(timeLoc, elapsed);
        if (resLoc) gl.uniform2f(resLoc, canvas.width, canvas.height);
        gl.drawArrays(gl.TRIANGLES, 0, 6);
      } else if (ctx2d) {
        drawCanvas2DFallback(ctx2d, canvas.width, canvas.height, elapsed);
      }

      if (!prefersReduced && isVisible) {
        rafId = requestAnimationFrame(drawFrame);
      }
    };

    const observer =
      typeof IntersectionObserver !== 'undefined'
        ? new IntersectionObserver(
            ([entry]) => {
              const nextVisible = Boolean(entry?.isIntersecting);
              if (nextVisible !== isVisible) {
                isVisible = nextVisible;
                if (isVisible && !prefersReduced && !disposed) {
                  cancelAnimationFrame(rafId);
                  rafId = requestAnimationFrame(drawFrame);
                } else if (!isVisible) {
                  cancelAnimationFrame(rafId);
                }
              }
            },
            { rootMargin: '420px 0px' }
          )
        : null;
    observer?.observe(canvas);

    const resizeObserver =
      typeof ResizeObserver !== 'undefined'
        ? new ResizeObserver(() => {
            setBufferSize();
            if (prefersReduced) drawFrame(performance.now());
          })
        : null;
    resizeObserver?.observe(canvas);

    drawFrame(performance.now());

    return () => {
      disposed = true;
      cancelAnimationFrame(rafId);
      observer?.disconnect();
      resizeObserver?.disconnect();
      if (gl) {
        if (buffer) gl.deleteBuffer(buffer);
        if (program) gl.deleteProgram(program);
      }
    };
  }, []);

  return (
    <div aria-hidden="true" className="pointer-events-none absolute inset-0 z-0 overflow-hidden">
      <div
        className="absolute inset-0"
        style={{
          background:
            'radial-gradient(120% 78% at 76% 100%, rgba(242,107,13,0.78) 0%, rgba(230,20,22,0.34) 42%, rgba(7,7,7,1) 78%)',
        }}
      />
      <canvas ref={canvasRef} className="absolute inset-0 h-full w-full" />
    </div>
  );
});

export default FooterAurora;
