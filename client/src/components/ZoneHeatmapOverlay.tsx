import { useEffect, useRef } from 'react';
import type { AgentState, ZoneId } from '../state/types';
import { ZONE_ORDER, type ZoneLayoutMap } from '../world';

interface ZoneHeatmapOverlayProps {
  zoneLayouts: ZoneLayoutMap;
  agents: AgentState[];
  zoom: number;
  offsetX?: number;
  offsetY?: number;
}

interface ZoneHeatState {
  heat: number;
  pulse: number;
}

type ZoneHeatStateMap = Record<ZoneId, ZoneHeatState>;

function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value));
}

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * clamp(t, 0, 1);
}

function createInitialHeatState(): ZoneHeatStateMap {
  return {
    search: { heat: 0, pulse: Math.random() * Math.PI * 2 },
    terminal: { heat: 0, pulse: Math.random() * Math.PI * 2 },
    web: { heat: 0, pulse: Math.random() * Math.PI * 2 },
    files: { heat: 0, pulse: Math.random() * Math.PI * 2 },
    thinking: { heat: 0, pulse: Math.random() * Math.PI * 2 },
    messaging: { heat: 0, pulse: Math.random() * Math.PI * 2 },
    spawn: { heat: 0, pulse: Math.random() * Math.PI * 2 },
    idle: { heat: 0, pulse: Math.random() * Math.PI * 2 },
    tasks: { heat: 0, pulse: Math.random() * Math.PI * 2 },
  };
}

function getTargetHeat(zoneAgents: AgentState[], now: number): number {
  if (zoneAgents.length === 0) return 0;

  let workingCount = 0;
  let recencyScore = 0;

  for (const agent of zoneAgents) {
    if (agent.currentTool || !agent.isIdle || agent.phase === 'running') {
      workingCount += 1;
    }

    const age = now - agent.lastActivityAt;
    if (age < 120_000) {
      recencyScore += 1 - age / 120_000;
    }
  }

  const density = clamp(zoneAgents.length / 6, 0, 1);
  const workRatio = workingCount / zoneAgents.length;
  const recencyRatio = recencyScore / zoneAgents.length;

  return clamp(density * 0.22 + workRatio * 0.45 + recencyRatio * 0.33, 0, 1);
}

function drawZoneHeat(
  canvas: HTMLCanvasElement,
  state: ZoneHeatState,
  dpr: number,
): void {
  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  const cssW = Math.max(1, Math.round(canvas.width / dpr));
  const cssH = Math.max(1, Math.round(canvas.height / dpr));

  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.imageSmoothingEnabled = false;
  ctx.clearRect(0, 0, cssW, cssH);

  if (state.heat < 0.01) return;

  const pulse = Math.sin(state.pulse) * 0.14 + 0.86;
  const alpha = state.heat * 0.19 * pulse;
  const r = Math.round(lerp(30, 255, state.heat));
  const g = Math.round(lerp(100, state.heat < 0.5 ? 175 : 80, state.heat));
  const b = Math.round(lerp(230, 30, state.heat));

  const cx = cssW / 2;
  const cy = cssH / 2;
  const radius = Math.max(cssW, cssH) * 0.7;
  const gradient = ctx.createRadialGradient(cx, cy, 0, cx, cy, radius);
  gradient.addColorStop(0, `rgba(${r}, ${g}, ${b}, ${alpha})`);
  gradient.addColorStop(0.58, `rgba(${r}, ${g}, ${b}, ${alpha * 0.5})`);
  gradient.addColorStop(1, `rgba(${r}, ${g}, ${b}, 0)`);

  ctx.fillStyle = gradient;
  ctx.fillRect(0, 0, cssW, cssH);

  if (state.heat > 0.3) {
    const edgeAlpha = (state.heat - 0.3) * 0.4 * pulse;
    ctx.strokeStyle = `rgba(${r}, ${g}, ${b}, ${edgeAlpha})`;
    ctx.lineWidth = 1 + state.heat * 3;
    ctx.strokeRect(1, 1, cssW - 2, cssH - 2);
  }
}

export default function ZoneHeatmapOverlay({
  zoneLayouts,
  agents,
  zoom,
  offsetX = 0,
  offsetY = 0,
}: ZoneHeatmapOverlayProps) {
  const canvasesRef = useRef<Partial<Record<ZoneId, HTMLCanvasElement>>>({});
  const heatStateRef = useRef<ZoneHeatStateMap>(createInitialHeatState());
  const agentsRef = useRef<AgentState[]>(agents);

  agentsRef.current = agents;

  useEffect(() => {
    const dpr = Math.max(1, Math.round(window.devicePixelRatio || 1));

    for (const zone of ZONE_ORDER) {
      const canvas = canvasesRef.current[zone];
      const layout = zoneLayouts[zone];
      if (!canvas || !layout) continue;

      const left = Math.round(layout.x * zoom + offsetX);
      const top = Math.round(layout.y * zoom + offsetY);
      const cssW = Math.max(1, Math.round(layout.w * zoom));
      const cssH = Math.max(1, Math.round(layout.h * zoom));
      const pixelW = Math.max(1, Math.round(cssW * dpr));
      const pixelH = Math.max(1, Math.round(cssH * dpr));

      canvas.style.left = `${left}px`;
      canvas.style.top = `${top}px`;
      canvas.style.width = `${cssW}px`;
      canvas.style.height = `${cssH}px`;

      if (canvas.width !== pixelW) canvas.width = pixelW;
      if (canvas.height !== pixelH) canvas.height = pixelH;
    }
  }, [zoneLayouts, zoom, offsetX, offsetY]);

  useEffect(() => {
    let rafId = 0;
    let lastFrame = performance.now();

    const loop = (nowMs: number) => {
      const dt = Math.max(0.016, (nowMs - lastFrame) / 1000);
      lastFrame = nowMs;
      const now = Date.now();
      const dpr = Math.max(1, Math.round(window.devicePixelRatio || 1));
      const grouped = new Map<ZoneId, AgentState[]>();

      for (const zone of ZONE_ORDER) {
        grouped.set(zone, []);
      }

      for (const agent of agentsRef.current) {
        grouped.get(agent.currentZone)?.push(agent);
      }

      for (const zone of ZONE_ORDER) {
        const state = heatStateRef.current[zone];
        const zoneAgents = grouped.get(zone) ?? [];
        const targetHeat = getTargetHeat(zoneAgents, now);

        state.heat += (targetHeat - state.heat) * Math.min(1, 2.5 * dt);
        state.pulse += dt * (0.8 + state.heat * 2.6);

        const canvas = canvasesRef.current[zone];
        if (!canvas) continue;
        drawZoneHeat(canvas, state, dpr);
      }

      rafId = window.requestAnimationFrame(loop);
    };

    rafId = window.requestAnimationFrame(loop);
    return () => window.cancelAnimationFrame(rafId);
  }, []);

  return (
    <div id="zone-heatmap" className="pointer-events-none absolute inset-0 z-[5]">
      {ZONE_ORDER.map((zone) => (
        <canvas
          key={zone}
          ref={(node) => {
            if (node) {
              canvasesRef.current[zone] = node;
            } else {
              delete canvasesRef.current[zone];
            }
          }}
          data-zone={zone}
          className="pointer-events-none absolute rounded-md"
        />
      ))}
    </div>
  );
}
