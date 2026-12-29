import { useEffect, useRef } from 'react';
import { AlertTriangle, Mic, ShieldAlert, Sparkles, Volume2 } from 'lucide-react';
import { type JarvisState, getJarvisStateMeta } from '../lib/jarvisProtocol';

interface VoiceOrbProps {
  state: JarvisState;
  detail?: string;
  onOrbClick?: () => void;
  orbInteractive?: boolean;
  fullscreen?: boolean;
}

interface PaletteConfig {
  primary: [number, number, number];
  secondary: [number, number, number];
  core: [number, number, number];
  ember: [number, number, number];
  speed: number;
  energy: number;
  glow: number;
}

const STATE_PALETTES: Record<JarvisState, PaletteConfig> = {
  idle: {
    primary: [245, 158, 11],
    secondary: [234, 88, 12],
    core: [254, 243, 199],
    ember: [180, 83, 9],
    speed: 0.42,
    energy: 0.34,
    glow: 0.82,
  },
  listening: {
    primary: [251, 191, 36],
    secondary: [249, 115, 22],
    core: [255, 251, 235],
    ember: [234, 88, 12],
    speed: 1.55,
    energy: 1.0,
    glow: 1.08,
  },
  thinking: {
    primary: [252, 211, 77],
    secondary: [217, 119, 6],
    core: [255, 252, 228],
    ember: [180, 83, 9],
    speed: 2.25,
    energy: 0.78,
    glow: 0.98,
  },
  awaiting_approval: {
    primary: [249, 115, 22],
    secondary: [251, 191, 36],
    core: [255, 237, 213],
    ember: [194, 65, 12],
    speed: 0.95,
    energy: 0.68,
    glow: 1.12,
  },
  executing: {
    primary: [251, 146, 60],
    secondary: [245, 158, 11],
    core: [255, 253, 240],
    ember: [194, 65, 12],
    speed: 1.85,
    energy: 0.86,
    glow: 1.04,
  },
  speaking: {
    primary: [253, 224, 71],
    secondary: [251, 146, 60],
    core: [255, 254, 245],
    ember: [217, 119, 6],
    speed: 1.35,
    energy: 0.94,
    glow: 1.06,
  },
  error: {
    primary: [239, 68, 68],
    secondary: [185, 28, 28],
    core: [254, 226, 226],
    ember: [127, 29, 29],
    speed: 0.72,
    energy: 0.56,
    glow: 1.05,
  },
};

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

function rgba(rgb: [number, number, number], alpha: number): string {
  return `rgba(${Math.round(rgb[0])}, ${Math.round(rgb[1])}, ${Math.round(rgb[2])}, ${Math.max(0, Math.min(1, alpha))})`;
}

interface Spark {
  theta: number;
  phi: number;
  r: number;
  speed: number;
  size: number;
  alpha: number;
  warm: boolean;
}

interface NeuralSpoke {
  theta: number;
  phi: number;
  length: number;
  branchOffset: number;
  thickness: number;
  pulsePhase: number;
}

interface LatticeArc {
  rx: number;
  ry: number;
  tiltX: number;
  tiltY: number;
  rotSpeed: number;
  segments: Array<{ start: number; end: number; alpha: number; width: number }>;
  dashed: boolean;
}

interface OuterShard {
  angle: number;
  radius: number;
  arcLen: number;
  speed: number;
  alpha: number;
  width: number;
  layer: number;
}

function hash(n: number): number {
  const s = Math.sin(n * 127.1 + 311.7) * 43758.5453123;
  return s - Math.floor(s);
}

function createOrbGeometry() {
  const sparks: Spark[] = [];
  for (let i = 0; i < 110; i++) {
    sparks.push({
      theta: hash(i * 1.13) * Math.PI * 2,
      phi: Math.acos(2 * hash(i * 2.37) - 1),
      r: 0.32 + hash(i * 3.91) * 0.68,
      speed: (i % 2 === 0 ? 1 : -1) * (0.06 + hash(i * 4.19) * 0.22),
      size: 0.7 + hash(i * 5.41) * 2.1,
      alpha: 0.28 + hash(i * 6.17) * 0.68,
      warm: i % 3 === 0,
    });
  }

  const spokes: NeuralSpoke[] = [];
  for (let i = 0; i < 18; i++) {
    spokes.push({
      theta: (i / 18) * Math.PI * 2 + (hash(i * 7.3) - 0.5) * 0.22,
      phi: (hash(i * 8.1) - 0.5) * 1.9,
      length: 0.58 + hash(i * 9.7) * 0.4,
      branchOffset: (hash(i * 10.3) - 0.5) * 0.16,
      thickness: 0.8 + hash(i * 11.9) * 1.1,
      pulsePhase: hash(i * 12.1) * Math.PI * 2,
    });
  }

  const latticeArcs: LatticeArc[] = [
    {
      rx: 0.88,
      ry: 0.34,
      tiltX: 0.35,
      tiltY: 0.18,
      rotSpeed: 0.32,
      dashed: false,
      segments: [
        { start: 0, end: 1.4, alpha: 0.85, width: 1.6 },
        { start: 1.75, end: 3.1, alpha: 0.45, width: 1.1 },
        { start: 3.4, end: 5.0, alpha: 0.78, width: 1.8 },
        { start: 5.25, end: 6.1, alpha: 0.4, width: 1.0 },
      ],
    },
    {
      rx: 0.84,
      ry: 0.42,
      tiltX: -0.58,
      tiltY: 0.42,
      rotSpeed: -0.26,
      dashed: true,
      segments: [
        { start: 0.2, end: 2.3, alpha: 0.65, width: 1.3 },
        { start: 2.6, end: 4.9, alpha: 0.72, width: 1.5 },
        { start: 5.2, end: 6.2, alpha: 0.38, width: 1.0 },
      ],
    },
    {
      rx: 0.74,
      ry: 0.74,
      tiltX: 0.88,
      tiltY: -0.35,
      rotSpeed: 0.19,
      dashed: false,
      segments: [
        { start: 0.1, end: 1.2, alpha: 0.9, width: 2.1 },
        { start: 1.6, end: 2.8, alpha: 0.35, width: 1.0 },
        { start: 3.2, end: 4.6, alpha: 0.82, width: 1.8 },
        { start: 5.0, end: 5.95, alpha: 0.5, width: 1.2 },
      ],
    },
    {
      rx: 0.62,
      ry: 0.26,
      tiltX: -0.18,
      tiltY: 0.72,
      rotSpeed: -0.45,
      dashed: false,
      segments: [
        { start: 0, end: 2.2, alpha: 0.88, width: 1.7 },
        { start: 2.6, end: 5.8, alpha: 0.58, width: 1.3 },
      ],
    },
    {
      rx: 0.5,
      ry: 0.48,
      tiltX: 0.45,
      tiltY: 0.92,
      rotSpeed: 0.52,
      dashed: true,
      segments: [
        { start: 0.4, end: 2.9, alpha: 0.72, width: 1.4 },
        { start: 3.4, end: 5.7, alpha: 0.72, width: 1.4 },
      ],
    },
  ];

  const shards: OuterShard[] = [];
  for (let i = 0; i < 64; i++) {
    const layer = i % 3;
    shards.push({
      angle: (i / 64) * Math.PI * 2 + (hash(i * 15.7) - 0.5) * 0.15,
      radius: 0.62 + layer * 0.14 + (hash(i * 16.3) - 0.5) * 0.08,
      arcLen: 0.04 + hash(i * 17.9) * 0.16,
      speed: (layer % 2 === 0 ? 1 : -1) * (0.14 + hash(i * 18.2) * 0.24),
      alpha: 0.22 + hash(i * 19.1) * 0.64,
      width: 0.9 + hash(i * 20.5) * 2.8,
      layer,
    });
  }

  return { sparks, spokes, latticeArcs, shards };
}

export function VoiceOrb({
  state,
  detail,
  onOrbClick,
  orbInteractive = false,
  fullscreen = false,
}: VoiceOrbProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const stateRef = useRef<JarvisState>(state);
  const meta = getJarvisStateMeta(state);

  useEffect(() => {
    stateRef.current = state;
  }, [state]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const motionQuery = window.matchMedia('(prefers-reduced-motion: reduce)');
    let prefersReduced = motionQuery.matches;
    const onMotionChange = (e: MediaQueryListEvent) => {
      prefersReduced = e.matches;
      drawFrame(0);
    };
    motionQuery.addEventListener('change', onMotionChange);

    const geom = createOrbGeometry();
    const cur = {
      primary: [...STATE_PALETTES[stateRef.current].primary] as [number, number, number],
      secondary: [...STATE_PALETTES[stateRef.current].secondary] as [number, number, number],
      core: [...STATE_PALETTES[stateRef.current].core] as [number, number, number],
      ember: [...STATE_PALETTES[stateRef.current].ember] as [number, number, number],
      speed: STATE_PALETTES[stateRef.current].speed,
      energy: STATE_PALETTES[stateRef.current].energy,
      glow: STATE_PALETTES[stateRef.current].glow,
    };

    let width = 360;
    let height = 360;
    const resize = () => {
      const rect = canvas.getBoundingClientRect();
      width = Math.max(180, Math.round(rect.width));
      height = Math.max(180, Math.round(rect.height));
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.round(width * dpr);
      canvas.height = Math.round(height * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };
    resize();

    const observer = new ResizeObserver(resize);
    observer.observe(canvas);

    let rafId = 0;
    let lastTime = performance.now();
    let phase = 0;

    function projectPoint(x: number, y: number, z: number, rotY: number, rotX: number) {
      const cy = Math.cos(rotY);
      const sy = Math.sin(rotY);
      const x1 = x * cy - z * sy;
      const z1 = x * sy + z * cy;
      const cx = Math.cos(rotX);
      const sx = Math.sin(rotX);
      const y2 = y * cx - z1 * sx;
      const z2 = y * sx + z1 * cx;
      const perspective = 2.6 / (2.6 - z2 * 0.65);
      return { sx: x1 * perspective, sy: y2 * perspective, sz: z2, scale: perspective };
    }

    function drawFrame(dt: number) {
      if (!ctx) return;
      const activeState = stateRef.current;
      const target = STATE_PALETTES[activeState];
      const blend = prefersReduced ? 1 : Math.min(1, dt * 4.5);

      for (let i = 0; i < 3; i++) {
        cur.primary[i] = lerp(cur.primary[i], target.primary[i], blend);
        cur.secondary[i] = lerp(cur.secondary[i], target.secondary[i], blend);
        cur.core[i] = lerp(cur.core[i], target.core[i], blend);
        cur.ember[i] = lerp(cur.ember[i], target.ember[i], blend);
      }
      cur.speed = lerp(cur.speed, target.speed, blend);
      cur.energy = lerp(cur.energy, target.energy, blend);
      cur.glow = lerp(cur.glow, target.glow, blend);

      if (!prefersReduced) {
        phase += dt * cur.speed;
      }

      const cx = width / 2;
      const cy = height / 2;
      const r = Math.min(width, height) * 0.44;
      const speechMod =
        activeState === 'speaking' && !prefersReduced
          ? 1 + Math.sin(phase * 7.5) * 0.032 + Math.sin(phase * 11.2) * 0.015
          : 1;
      const breathe = (prefersReduced ? 1 : 1 + Math.sin(phase * 1.4) * 0.022) * speechMod;

      ctx.clearRect(0, 0, width, height);

      ctx.save();
      const outerBloom = ctx.createRadialGradient(cx, cy, r * 0.06, cx, cy, r * 1.24);
      outerBloom.addColorStop(0, rgba(cur.core, 0.34 * cur.glow));
      outerBloom.addColorStop(0.22, rgba(cur.primary, 0.24 * cur.glow));
      outerBloom.addColorStop(0.52, rgba(cur.secondary, 0.12 * cur.glow));
      outerBloom.addColorStop(0.78, rgba(cur.ember, 0.045 * cur.glow));
      outerBloom.addColorStop(1, 'rgba(6, 4, 2, 0)');
      ctx.fillStyle = outerBloom;
      ctx.beginPath();
      ctx.arc(cx, cy, r * 1.24, 0, Math.PI * 2);
      ctx.fill();

      ctx.globalCompositeOperation = 'lighter';

      const globalRotY = phase * 0.34;
      const globalRotX = Math.sin(phase * 0.21) * 0.24 + 0.16;

      // 1. Neural filaments
      for (let i = 0; i < geom.spokes.length; i++) {
        const sp = geom.spokes[i];
        const pulse = prefersReduced
          ? 0.72
          : 0.42 + 0.58 * Math.abs(Math.sin(phase * 2.2 + sp.pulsePhase));
        const len = r * (sp.length * (0.94 + cur.energy * 0.14 * pulse));

        const sinP = Math.cos(sp.phi);
        const startX = Math.cos(sp.theta) * sinP * 0.16;
        const startY = Math.sin(sp.phi) * 0.16;
        const startZ = Math.sin(sp.theta) * sinP * 0.16;
        const endX = Math.cos(sp.theta + sp.branchOffset) * sinP * (len / r);
        const endY = Math.sin(sp.phi + sp.branchOffset * 0.5) * (len / r);
        const endZ = Math.sin(sp.theta + sp.branchOffset) * sinP * (len / r);

        const p0 = projectPoint(startX, startY, startZ, globalRotY, globalRotX);
        const p1 = projectPoint(endX, endY, endZ, globalRotY, globalRotX);

        const lineGrad = ctx.createLinearGradient(
          cx + p0.sx * r,
          cy + p0.sy * r,
          cx + p1.sx * r,
          cy + p1.sy * r
        );
        lineGrad.addColorStop(0, rgba(cur.core, 0.72 * pulse * cur.glow));
        lineGrad.addColorStop(0.45, rgba(cur.primary, 0.44 * pulse * cur.glow));
        lineGrad.addColorStop(1, rgba(cur.secondary, 0.04));

        ctx.strokeStyle = lineGrad;
        ctx.lineWidth = sp.thickness * (0.85 + cur.energy * 0.35);
        ctx.beginPath();
        ctx.moveTo(cx + p0.sx * r, cy + p0.sy * r);
        ctx.lineTo(cx + p1.sx * r, cy + p1.sy * r);
        ctx.stroke();

        ctx.fillStyle = rgba(cur.core, 0.65 * pulse * cur.glow);
        ctx.beginPath();
        ctx.arc(cx + p1.sx * r, cy + p1.sy * r, 1.15 + pulse * 1.1, 0, Math.PI * 2);
        ctx.fill();
      }

      // 2. Fragmented outer shard rings
      for (let i = 0; i < geom.shards.length; i++) {
        const sh = geom.shards[i];
        const a = sh.angle + phase * sh.speed;
        const rr = r * sh.radius * breathe;
        ctx.strokeStyle = rgba(
          sh.layer === 0 ? cur.core : sh.layer === 1 ? cur.primary : cur.secondary,
          sh.alpha * 0.62 * cur.glow
        );
        ctx.lineWidth = sh.width;
        ctx.beginPath();
        ctx.arc(cx, cy, rr, a, a + sh.arcLen);
        ctx.stroke();
      }

      // 3. Outer precision tick dial (responds strongly to listening & speaking)
      const dialR = r * 0.99;
      ctx.save();
      ctx.translate(cx, cy);
      ctx.rotate(phase * 0.14);
      const tickCount = 96;
      for (let i = 0; i < tickCount; i++) {
        const a = (i / tickCount) * Math.PI * 2;
        const isMajor = i % 8 === 0;
        const isMed = i % 4 === 0;
        const wave = prefersReduced
          ? 0
          : activeState === 'speaking'
            ? Math.abs(Math.sin(phase * 6.5 + i * 0.65) * Math.cos(phase * 3.1 + i * 0.25)) *
              (r * 0.115)
            : Math.abs(Math.sin(phase * 4.2 + i * 0.45)) * cur.energy * (r * 0.085);
        const innerTick = dialR - (isMajor ? 10 : isMed ? 5.5 : 3);
        const outerTick = dialR + (isMajor ? 6 : isMed ? 2 : 0) + wave;

        ctx.strokeStyle = rgba(
          isMajor ? cur.core : cur.primary,
          (isMajor ? 0.85 : isMed ? 0.46 : 0.22) * cur.glow
        );
        ctx.lineWidth = isMajor ? 1.5 : 0.95;
        ctx.beginPath();
        ctx.moveTo(Math.cos(a) * innerTick, Math.sin(a) * innerTick);
        ctx.lineTo(Math.cos(a) * outerTick, Math.sin(a) * outerTick);
        ctx.stroke();
      }
      ctx.restore();

      // 4. 3D-projected tilted neural lattice ellipses
      for (let i = 0; i < geom.latticeArcs.length; i++) {
        const arc = geom.latticeArcs[i];
        const rot = phase * arc.rotSpeed;
        ctx.save();
        if (arc.dashed || activeState === 'thinking') {
          ctx.setLineDash([5, 7, 2, 7]);
        }
        for (const seg of arc.segments) {
          ctx.beginPath();
          const steps = 28;
          for (let s = 0; s <= steps; s++) {
            const t = seg.start + ((seg.end - seg.start) * s) / steps;
            const lx = Math.cos(t) * arc.rx * breathe;
            const ly = Math.sin(t) * arc.ry * breathe;
            const lz = Math.sin(t + rot) * 0.22;
            const p = projectPoint(
              lx,
              ly,
              lz,
              rot + arc.tiltY,
              arc.tiltX + Math.sin(phase * 0.3 + i) * 0.12
            );
            const px = cx + p.sx * r;
            const py = cy + p.sy * r;
            if (s === 0) ctx.moveTo(px, py);
            else ctx.lineTo(px, py);
          }
          ctx.strokeStyle = rgba(
            i % 2 === 0 ? cur.primary : cur.secondary,
            seg.alpha * 0.72 * cur.glow
          );
          ctx.lineWidth = seg.width;
          ctx.stroke();
        }
        ctx.setLineDash([]);
        ctx.restore();
      }

      // 5. Drifting 3D sparks
      for (let i = 0; i < geom.sparks.length; i++) {
        const sp = geom.sparks[i];
        const t = sp.theta + phase * sp.speed;
        const sinP = Math.sin(sp.phi);
        const x = Math.cos(t) * sinP * sp.r;
        const y = Math.cos(sp.phi) * sp.r;
        const z = Math.sin(t) * sinP * sp.r;
        const p = projectPoint(x, y, z, globalRotY * 0.65, globalRotX * 0.7);
        const depthFade = 0.35 + 0.65 * ((p.sz + 1) / 2);
        const twinkle = prefersReduced ? 0.8 : 0.62 + 0.38 * Math.sin(phase * 3.4 + i);
        const px = cx + p.sx * r * breathe;
        const py = cy + p.sy * r * breathe;
        const size = sp.size * p.scale * (0.85 + cur.energy * 0.28);

        ctx.fillStyle = rgba(
          sp.warm ? cur.core : i % 2 === 0 ? cur.primary : cur.secondary,
          sp.alpha * depthFade * twinkle * cur.glow
        );
        ctx.beginPath();
        ctx.arc(px, py, size, 0, Math.PI * 2);
        ctx.fill();
      }

      // 6. Blazing aperture core
      const coreOuter = r * 0.28 * breathe;
      const coreInner = r * 0.145 * breathe;

      const coreHalo = ctx.createRadialGradient(cx, cy, coreInner * 0.4, cx, cy, coreOuter * 1.48);
      coreHalo.addColorStop(0, rgba(cur.core, 0.92 * cur.glow));
      coreHalo.addColorStop(0.32, rgba(cur.primary, 0.74 * cur.glow));
      coreHalo.addColorStop(0.68, rgba(cur.secondary, 0.3 * cur.glow));
      coreHalo.addColorStop(1, 'rgba(0, 0, 0, 0)');
      ctx.fillStyle = coreHalo;
      ctx.beginPath();
      ctx.arc(cx, cy, coreOuter * 1.48, 0, Math.PI * 2);
      ctx.fill();

      ctx.globalCompositeOperation = 'source-over';
      const eyeGrad = ctx.createRadialGradient(cx, cy, 0, cx, cy, coreInner * 0.95);
      eyeGrad.addColorStop(0, 'rgba(10, 5, 1, 0.72)');
      eyeGrad.addColorStop(0.65, rgba(cur.ember, 0.48));
      eyeGrad.addColorStop(1, rgba(cur.core, 0.88));
      ctx.fillStyle = eyeGrad;
      ctx.beginPath();
      ctx.arc(cx, cy, coreInner * 0.95, 0, Math.PI * 2);
      ctx.fill();

      ctx.globalCompositeOperation = 'lighter';
      ctx.save();
      ctx.translate(cx, cy);
      ctx.rotate(-phase * 0.95);
      ctx.strokeStyle = rgba(cur.core, 0.95);
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.arc(0, 0, coreInner * 1.02, 0, Math.PI * 2);
      ctx.stroke();

      ctx.strokeStyle = rgba(cur.primary, 0.85);
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.arc(0, 0, coreInner * 1.28, 0.2, 2.2);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(0, 0, coreInner * 1.28, 3.1, 5.4);
      ctx.stroke();

      ctx.strokeStyle = rgba(cur.secondary, 0.72);
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.arc(0, 0, coreOuter, -0.6, 1.35);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(0, 0, coreOuter, 2.2, 4.1);
      ctx.stroke();

      // State-specific outer signature rings
      if (activeState === 'thinking') {
        ctx.strokeStyle = rgba(cur.core, 0.82);
        ctx.lineWidth = 2.6;
        ctx.beginPath();
        ctx.arc(0, 0, r * 1.04, phase * 1.4, phase * 1.4 + 1.2);
        ctx.stroke();
        ctx.beginPath();
        ctx.arc(0, 0, r * 1.04, phase * 1.4 + Math.PI, phase * 1.4 + Math.PI + 1.2);
        ctx.stroke();
      } else if (activeState === 'executing') {
        ctx.strokeStyle = rgba(cur.primary, 0.88);
        ctx.lineWidth = 2.8;
        ctx.beginPath();
        ctx.arc(0, 0, r * 1.05, phase * 2.2, phase * 2.2 + 2.4);
        ctx.stroke();
      } else if (activeState === 'awaiting_approval') {
        const pulse = prefersReduced ? 0.85 : 0.4 + Math.abs(Math.sin(phase * 4.5)) * 0.55;
        ctx.strokeStyle = rgba(cur.primary, pulse);
        ctx.lineWidth = 3.4;
        ctx.beginPath();
        ctx.arc(0, 0, r * 1.05, 0, Math.PI * 2);
        ctx.stroke();
      } else if (activeState === 'speaking') {
        for (let w = 0; w < 2; w++) {
          const prog = prefersReduced ? 0.5 : (phase * 0.9 + w * 0.5) % 1;
          ctx.strokeStyle = rgba(cur.core, (1 - prog) * 0.5);
          ctx.lineWidth = 1.6;
          ctx.beginPath();
          ctx.arc(0, 0, r * (0.98 + prog * 0.2), 0, Math.PI * 2);
          ctx.stroke();
        }
      } else if (activeState === 'error') {
        const pulse = prefersReduced ? 0.85 : 0.45 + Math.abs(Math.sin(phase * 6)) * 0.5;
        ctx.strokeStyle = rgba(cur.primary, pulse);
        ctx.lineWidth = 3.2;
        ctx.beginPath();
        ctx.arc(0, 0, r * 1.05, 0, Math.PI * 2);
        ctx.stroke();
      }
      ctx.restore();
      ctx.restore();
    }

    drawFrame(0);

    const tick = (now: number) => {
      if (document.hidden) {
        lastTime = now;
        rafId = requestAnimationFrame(tick);
        return;
      }
      const dt = Math.min(0.05, Math.max(0.001, (now - lastTime) / 1000));
      lastTime = now;
      drawFrame(dt);
      rafId = requestAnimationFrame(tick);
    };

    const onVisibility = () => {
      if (!document.hidden) {
        lastTime = performance.now();
        drawFrame(0);
      }
    };
    document.addEventListener('visibilitychange', onVisibility);
    rafId = requestAnimationFrame(tick);

    return () => {
      cancelAnimationFrame(rafId);
      observer.disconnect();
      motionQuery.removeEventListener('change', onMotionChange);
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, []);

  const renderCenterGlyph = () => {
    switch (state) {
      case 'listening':
        return <Mic className="w-7 h-7 text-[#FEF3C7] drop-shadow-[0_0_12px_rgba(251,191,36,0.9)]" />;
      case 'thinking':
        return <Sparkles className="w-6 h-6 text-[#FEF3C7] drop-shadow-[0_0_12px_rgba(252,211,77,0.9)]" />;
      case 'awaiting_approval':
        return <ShieldAlert className="w-7 h-7 text-[#FEF3C7] drop-shadow-[0_0_12px_rgba(249,115,22,0.95)]" />;
      case 'speaking':
        return <Volume2 className="w-6 h-6 text-[#FEF3C7] drop-shadow-[0_0_12px_rgba(253,224,71,0.9)]" />;
      case 'error':
        return <AlertTriangle className="w-7 h-7 text-[#FEE2E2] drop-shadow-[0_0_12px_rgba(239,68,68,0.95)]" />;
      default:
        return null;
    }
  };

  return (
    <div className="flex flex-col items-center gap-2.5 shrink-0">
      <button
        type="button"
        onClick={onOrbClick}
        disabled={!orbInteractive}
        aria-label={meta.ariaLabel}
        aria-pressed={state === 'listening'}
        data-state={state}
        data-testid="voice-orb-button"
        className={`group relative flex items-center justify-center rounded-full transition-transform duration-300 ${
          orbInteractive
            ? 'cursor-pointer hover:scale-[1.02] active:scale-[0.98]'
            : 'cursor-default'
        } ${
          fullscreen
            ? 'w-[min(86vw,80svh)] h-[min(86vw,80svh)] max-w-[920px] max-h-[920px]'
            : 'w-[240px] h-[240px] sm:w-[290px] sm:h-[290px] lg:w-[min(350px,38svh)] lg:h-[min(350px,38svh)]'
        }`}
      >
        <canvas
          ref={canvasRef}
          data-testid="voice-orb-canvas"
          data-orb-state={state}
          className="w-full h-full pointer-events-none select-none"
        />
        <span
          className="pointer-events-none absolute inset-0 flex items-center justify-center"
          aria-hidden="true"
        >
          {renderCenterGlyph()}
        </span>
      </button>

      {!fullscreen && (
        <div className="text-center space-y-0.5 max-w-[460px] px-2">
          <p
            className="font-display font-semibold tracking-tight text-balance"
            style={{
              color:
                state === 'error'
                  ? '#FCA5A5'
                  : state === 'awaiting_approval'
                    ? '#FBBF24'
                    : '#FEF7EB',
              fontSize: 'max(20px, calc(22 * var(--u)))',
            }}
          >
            {meta.headline}
          </p>
          <p className="text-[#B8A58C] hud-text-xs truncate">
            {detail || meta.subline}
          </p>
        </div>
      )}
    </div>
  );
}
