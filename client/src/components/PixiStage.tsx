import { Application, extend } from '@pixi/react';
import { BlurFilter, Container, Graphics, Sprite, Text } from 'pixi.js';
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { useMachine } from '@xstate/react';
import { useAgentStore } from '../state/agent-store';
import { useLayoutStore } from '../state/layout-store';
import { useShallow } from 'zustand/react/shallow';
import type { AgentState, AgentSpriteVariant } from '../state/types';
import type { Point } from '../world';
import { WorldManager, ZoneRenderer as WorldZoneRenderer } from '../world';
import ZoneHeatmapOverlay from './ZoneHeatmapOverlay';
import { clampWorldZoom } from '../constants/zoom';
import { formatAgentName, formatToolText } from '../utils/agent-format';
import {
  agentVisualMachine,
  deriveTargetVisualState,
  type AgentVisualState,
} from '../state/agent-visual-machine';

extend({ Container, Graphics, Sprite, Text });

const VISUAL_STATE_LABELS: Record<AgentVisualState, string> = {
  idle: 'IDLE',
  walk: 'WALK',
  working: 'WORKING',
  sleeping: 'SLEEPING',
  done: 'DONE',
};

const VISUAL_STATE_ACCENTS: Record<AgentVisualState, number> = {
  idle: 0x94a3b8,
  walk: 0x22d3ee,
  working: 0xf59e0b,
  sleeping: 0x818cf8,
  done: 0x4ade80,
};

const VISUAL_STATE_EMOJIS: Record<AgentVisualState, string> = {
  idle: '🪑',
  walk: '🚶',
  working: '🛠️',
  sleeping: '😴',
  done: '✅',
};

interface RobotPalette {
  outline: number;
  shell: number;
  shellShadow: number;
  body: number;
  bodyShadow: number;
  visor: number;
  visorGlow: number;
  accent: number;
  joint: number;
  signal: number;
}

interface HumanoidPalette {
  outline: number;
  hair: number;
  skin: number;
  jacket: number;
  jacketShadow: number;
  pants: number;
  pantsShadow: number;
  boots: number;
  accent: number;
  signal: number;
}

interface ClaudePalette {
  outline: number;
  body: number;
  bodyShadow: number;
  eye: number;
  accent: number;
  signal: number;
}

const ROBOT_BASE_PALETTES: ReadonlyArray<RobotPalette> = [
  {
    outline: 0x3c4b5a,
    shell: 0xd8edf5,
    shellShadow: 0xa3c3d1,
    body: 0xb8d9e8,
    bodyShadow: 0x7b9cae,
    visor: 0x0f2e43,
    visorGlow: 0x2ed5ff,
    accent: 0x2ea9cf,
    joint: 0x5f7a89,
    signal: 0x6be7ff,
  },
  {
    outline: 0x6b470f,
    shell: 0xf6cc71,
    shellShadow: 0xd49224,
    body: 0xecb13d,
    bodyShadow: 0xbf7d1a,
    visor: 0x2f2412,
    visorGlow: 0xffe38a,
    accent: 0xed9d19,
    joint: 0x87591b,
    signal: 0xffd469,
  },
  {
    outline: 0x5f6f7a,
    shell: 0xf0f5f8,
    shellShadow: 0xc4d2da,
    body: 0xdeebf1,
    bodyShadow: 0xa6b8c3,
    visor: 0x17364c,
    visorGlow: 0x1fd1ff,
    accent: 0x31b9df,
    joint: 0x7f919b,
    signal: 0x64e9ff,
  },
  {
    outline: 0x7b3443,
    shell: 0xef8b98,
    shellShadow: 0xd05d70,
    body: 0xe46f7c,
    bodyShadow: 0xb34b5d,
    visor: 0x422028,
    visorGlow: 0xffa8bd,
    accent: 0x2dc0e5,
    joint: 0x9b4a5b,
    signal: 0xffcf7b,
  },
];

const CLAUDE_BASE_BODY_COLORS: ReadonlyArray<number> = [
  0xd27656,
  0xde8b63,
  0xc9654f,
  0xcd7a67,
  0xd98658,
  0xbe6a53,
];

function mixColor(base: number, target: number, ratio: number): number {
  const clamped = Math.max(0, Math.min(1, ratio));
  const br = (base >> 16) & 0xff;
  const bg = (base >> 8) & 0xff;
  const bb = base & 0xff;
  const tr = (target >> 16) & 0xff;
  const tg = (target >> 8) & 0xff;
  const tb = target & 0xff;
  const r = Math.round(br + (tr - br) * clamped);
  const g = Math.round(bg + (tg - bg) * clamped);
  const b = Math.round(bb + (tb - bb) * clamped);
  return (r << 16) | (g << 8) | b;
}

function createRobotPalette(
  variantIndex: number,
  visualState: AgentVisualState,
  stateAccent: number,
): RobotPalette {
  const base = ROBOT_BASE_PALETTES[Math.abs(variantIndex) % ROBOT_BASE_PALETTES.length];

  if (visualState === 'sleeping') {
    return {
      outline: mixColor(base.outline, 0x67728b, 0.48),
      shell: mixColor(base.shell, 0x9aa6bd, 0.38),
      shellShadow: mixColor(base.shellShadow, 0x7f8da7, 0.45),
      body: mixColor(base.body, 0x8e9bb2, 0.46),
      bodyShadow: mixColor(base.bodyShadow, 0x6e7b93, 0.46),
      visor: mixColor(base.visor, 0x1a2536, 0.3),
      visorGlow: mixColor(base.visorGlow, 0x9aa9c6, 0.6),
      accent: mixColor(base.accent, 0x8798bb, 0.5),
      joint: mixColor(base.joint, 0x7f90a8, 0.45),
      signal: mixColor(base.signal, 0xa5b4d0, 0.5),
    };
  }

  if (visualState === 'done') {
    const doneTint = 0x41d89a;
    return {
      outline: mixColor(base.outline, 0x2e916f, 0.3),
      shell: mixColor(base.shell, doneTint, 0.14),
      shellShadow: mixColor(base.shellShadow, doneTint, 0.24),
      body: mixColor(base.body, doneTint, 0.2),
      bodyShadow: mixColor(base.bodyShadow, doneTint, 0.28),
      visor: base.visor,
      visorGlow: mixColor(base.visorGlow, 0x90ffd2, 0.28),
      accent: mixColor(base.accent, 0x39e7a2, 0.48),
      joint: mixColor(base.joint, 0x48ad84, 0.32),
      signal: mixColor(base.signal, 0x93ffd6, 0.34),
    };
  }

  const activeBlend = visualState === 'working' ? 0.24 : visualState === 'walk' ? 0.16 : 0.06;
  return {
    outline: mixColor(base.outline, stateAccent, activeBlend * 0.38),
    shell: mixColor(base.shell, 0xffffff, visualState === 'idle' ? 0.04 : 0),
    shellShadow: mixColor(base.shellShadow, stateAccent, activeBlend * 0.25),
    body: mixColor(base.body, stateAccent, activeBlend * 0.22),
    bodyShadow: mixColor(base.bodyShadow, stateAccent, activeBlend * 0.28),
    visor: base.visor,
    visorGlow: mixColor(base.visorGlow, stateAccent, activeBlend * 0.42),
    accent: mixColor(base.accent, stateAccent, activeBlend * 0.68),
    joint: mixColor(base.joint, stateAccent, activeBlend * 0.25),
    signal: mixColor(base.signal, stateAccent, activeBlend * 0.48),
  };
}

function createHumanoidPalette(
  variantIndex: number,
  visualState: AgentVisualState,
  stateAccent: number,
): HumanoidPalette {
  const base = ROBOT_BASE_PALETTES[Math.abs(variantIndex) % ROBOT_BASE_PALETTES.length];

  if (visualState === 'sleeping') {
    return {
      outline: mixColor(base.outline, 0x59647a, 0.5),
      hair: mixColor(0x6b4d35, 0x818ca4, 0.5),
      skin: mixColor(0xe9bf98, 0x98a6be, 0.48),
      jacket: mixColor(base.accent, 0x6d7f9e, 0.62),
      jacketShadow: mixColor(base.accent, 0x55617d, 0.72),
      pants: mixColor(0x334155, 0x73839e, 0.5),
      pantsShadow: mixColor(0x1f2937, 0x62718b, 0.5),
      boots: mixColor(0x111827, 0x4b5568, 0.55),
      accent: mixColor(stateAccent, 0x8da2c9, 0.64),
      signal: mixColor(base.signal, 0x9cb0d2, 0.58),
    };
  }

  if (visualState === 'done') {
    const doneTint = 0x4ade80;
    return {
      outline: mixColor(base.outline, 0x2f8f62, 0.32),
      hair: mixColor(0x6d4e35, doneTint, 0.2),
      skin: mixColor(0xeec7a3, 0xc7f7dc, 0.2),
      jacket: mixColor(base.accent, doneTint, 0.5),
      jacketShadow: mixColor(base.accent, 0x2ea66c, 0.66),
      pants: mixColor(0x334155, 0x2f845b, 0.35),
      pantsShadow: mixColor(0x1f2937, 0x236246, 0.32),
      boots: mixColor(0x111827, 0x174534, 0.36),
      accent: mixColor(stateAccent, doneTint, 0.52),
      signal: mixColor(base.signal, 0x9bf8c9, 0.4),
    };
  }

  const activeBlend = visualState === 'working' ? 0.28 : visualState === 'walk' ? 0.2 : 0.1;
  return {
    outline: mixColor(base.outline, stateAccent, activeBlend * 0.36),
    hair: mixColor(0x5f442f, base.outline, 0.16),
    skin: mixColor(0xedc39d, base.shell, 0.12),
    jacket: mixColor(base.accent, stateAccent, activeBlend * 0.62),
    jacketShadow: mixColor(base.accent, 0x0f172a, 0.4),
    pants: mixColor(0x334155, stateAccent, activeBlend * 0.28),
    pantsShadow: mixColor(0x1f2937, stateAccent, activeBlend * 0.2),
    boots: mixColor(0x0f172a, stateAccent, activeBlend * 0.12),
    accent: mixColor(stateAccent, 0xffffff, visualState === 'idle' ? 0.08 : 0.02),
    signal: mixColor(base.signal, stateAccent, activeBlend * 0.42),
  };
}

function createClaudePalette(
  variantIndex: number,
  visualState: AgentVisualState,
  stateAccent: number,
): ClaudePalette {
  const baseBody = CLAUDE_BASE_BODY_COLORS[Math.abs(variantIndex) % CLAUDE_BASE_BODY_COLORS.length];
  const outlineBase = 0xf3f4f6;

  if (visualState === 'sleeping') {
    return {
      outline: mixColor(outlineBase, 0xcbd5e1, 0.35),
      body: mixColor(baseBody, 0x8b9ab6, 0.52),
      bodyShadow: mixColor(baseBody, 0x677794, 0.6),
      eye: mixColor(0x020617, 0x334155, 0.6),
      accent: mixColor(stateAccent, 0x9fb3d8, 0.5),
      signal: mixColor(stateAccent, 0x8ba2c7, 0.55),
    };
  }

  if (visualState === 'done') {
    const doneTint = 0x4ade80;
    return {
      outline: mixColor(outlineBase, 0xdcfce7, 0.22),
      body: mixColor(baseBody, doneTint, 0.32),
      bodyShadow: mixColor(baseBody, 0x2f8f67, 0.5),
      eye: 0x052e16,
      accent: mixColor(stateAccent, doneTint, 0.5),
      signal: mixColor(stateAccent, 0x86efac, 0.4),
    };
  }

  const activeBlend = visualState === 'working' ? 0.28 : visualState === 'walk' ? 0.2 : 0.1;
  return {
    outline: mixColor(outlineBase, stateAccent, activeBlend * 0.1),
    body: mixColor(baseBody, stateAccent, activeBlend * 0.22),
    bodyShadow: mixColor(baseBody, 0x6b4c3f, 0.35),
    eye: 0x020617,
    accent: mixColor(stateAccent, 0xffffff, 0.06),
    signal: mixColor(stateAccent, 0xfff7ed, 0.26),
  };
}

type PixelRect = readonly [number, number, number, number];

function drawPixelRects(
  graphics: Graphics,
  color: number,
  rects: ReadonlyArray<PixelRect>,
  pixelSize: number,
  originX: number,
  originY: number,
  alpha = 1,
): void {
  if (rects.length === 0) return;
  graphics.setFillStyle({ color, alpha });
  for (const [x, y, w, h] of rects) {
    graphics.rect(originX + x * pixelSize, originY + y * pixelSize, w * pixelSize, h * pixelSize);
  }
  graphics.fill();
}

function drawRobotSprite(
  graphics: Graphics,
  palette: RobotPalette,
  visualState: AgentVisualState,
  motionWave: number,
  workWave: number,
): void {
  graphics.clear();
  const pixelSize = 2;
  const originX = -16;
  const originY = -24;
  const walkStep = visualState === 'walk' ? (motionWave > 0 ? 1 : -1) : 0;
  const armWave = visualState === 'working' ? (workWave > 0 ? 1 : 0) : visualState === 'walk' ? (motionWave > 0 ? 1 : -1) : 0;
  const armShift = Math.max(-1, Math.min(1, armWave));
  const leftArmY = 8 + armShift;
  const rightArmY = 8 - armShift;
  const leftLegY = 14 + (walkStep > 0 ? 1 : 0);
  const rightLegY = 14 + (walkStep < 0 ? 1 : 0);
  const leftFootY = leftLegY + 4;
  const rightFootY = rightLegY + 4;

  const outlineRects: PixelRect[] = [
    [3, 0, 10, 6],
    [7, 6, 2, 1],
    [4, 7, 8, 7],
    [1, leftArmY, 3, 6],
    [12, rightArmY, 3, 6],
    [5, leftLegY, 2, 4],
    [9, rightLegY, 2, 4],
    [4, leftFootY, 4, 1],
    [8, rightFootY, 4, 1],
  ];

  const shellRects: PixelRect[] = [
    [4, 1, 8, 4],
    [5, 8, 6, 5],
    [2, leftArmY + 1, 1, 3],
    [13, rightArmY + 1, 1, 3],
    [5, leftLegY, 2, 3],
    [9, rightLegY, 2, 3],
  ];

  const shellShadowRects: PixelRect[] = [
    [4, 4, 8, 1],
    [5, 12, 6, 1],
    [5, leftLegY + 2, 2, 1],
    [9, rightLegY + 2, 2, 1],
  ];

  const bodyRects: PixelRect[] = [
    [6, 9, 4, 2],
    [6, 11, 4, 1],
  ];

  const bodyShadowRects: PixelRect[] = [
    [6, 10, 4, 1],
    [2, leftArmY + 3, 1, 1],
    [13, rightArmY + 3, 1, 1],
  ];

  const jointRects: PixelRect[] = [
    [3, leftArmY + 1, 1, 1],
    [12, rightArmY + 1, 1, 1],
    [5, leftLegY, 1, 1],
    [10, rightLegY, 1, 1],
  ];

  const accentRects: PixelRect[] = [
    [2, 1, 1, 2],
    [13, 1, 1, 2],
    [6, 9, 1, 2],
    [8, 9, 1, 2],
    [10, 9, 1, 2],
    [5, leftLegY + 1, 1, 2],
    [10, rightLegY + 1, 1, 2],
  ];

  drawPixelRects(graphics, palette.outline, outlineRects, pixelSize, originX, originY);
  drawPixelRects(graphics, palette.shell, shellRects, pixelSize, originX, originY);
  drawPixelRects(graphics, palette.shellShadow, shellShadowRects, pixelSize, originX, originY);
  drawPixelRects(graphics, palette.body, bodyRects, pixelSize, originX, originY);
  drawPixelRects(graphics, palette.bodyShadow, bodyShadowRects, pixelSize, originX, originY);
  drawPixelRects(graphics, palette.joint, jointRects, pixelSize, originX, originY);
  drawPixelRects(graphics, palette.visor, [[5, 2, 6, 2]], pixelSize, originX, originY);
  drawPixelRects(graphics, palette.accent, accentRects, pixelSize, originX, originY);
  drawPixelRects(graphics, palette.signal, [[6, 11, 4, 1]], pixelSize, originX, originY, 0.88);

  if (visualState === 'sleeping') {
    drawPixelRects(graphics, palette.visorGlow, [[6, 3, 4, 1]], pixelSize, originX, originY, 0.72);
  } else {
    drawPixelRects(
      graphics,
      palette.visorGlow,
      [
        [6, 3, 1, 1],
        [8, 3, 1, 1],
        [10, 3, 1, 1],
      ],
      pixelSize,
      originX,
      originY,
      0.95,
    );
  }

  if (visualState === 'walk') {
    drawPixelRects(
      graphics,
      palette.signal,
      [
        [4, leftFootY, 4, 1],
        [8, rightFootY, 4, 1],
      ],
      pixelSize,
      originX,
      originY,
      0.55,
    );
  }

  if (visualState === 'working') {
    const toolY = 7 + (workWave > 0 ? 1 : 0);
    drawPixelRects(graphics, palette.signal, [[15, toolY, 1, 6]], pixelSize, originX, originY, 0.95);
    drawPixelRects(graphics, palette.accent, [[16, toolY + 1, 1, 2]], pixelSize, originX, originY, 0.95);
  }

  if (visualState === 'done') {
    graphics.setFillStyle({ color: 0x22c55e, alpha: 0.92 });
    graphics.roundRect(originX + 14 * pixelSize, originY - 2, 10, 10, 3);
    graphics.fill();
    graphics.setStrokeStyle({ color: 0xffffff, width: 2, alpha: 1 });
    graphics.moveTo(originX + 15 * pixelSize, originY + 3);
    graphics.lineTo(originX + 16 * pixelSize, originY + 5);
    graphics.lineTo(originX + 19 * pixelSize, originY + 2);
    graphics.stroke();
  }
}

function drawHumanoidSprite(
  graphics: Graphics,
  palette: HumanoidPalette,
  visualState: AgentVisualState,
  motionWave: number,
  workWave: number,
): void {
  graphics.clear();
  const pixelSize = 2;
  const originX = -16;
  const originY = -24;
  const walkStep = visualState === 'walk' ? (motionWave > 0 ? 1 : -1) : 0;
  const armWave =
    visualState === 'working'
      ? (workWave > 0 ? 1 : 0)
      : visualState === 'walk'
        ? (motionWave > 0 ? 1 : -1)
        : 0;
  const armShift = Math.max(-1, Math.min(1, armWave));
  const leftArmY = 8 + armShift;
  const rightArmY = 8 - armShift;
  const leftLegY = 14 + (walkStep > 0 ? 1 : 0);
  const rightLegY = 14 + (walkStep < 0 ? 1 : 0);
  const leftFootY = leftLegY + 4;
  const rightFootY = rightLegY + 4;

  const outlineRects: PixelRect[] = [
    [5, 0, 6, 1],
    [4, 1, 8, 1],
    [4, 2, 1, 5],
    [11, 2, 1, 5],
    [5, 7, 6, 1],
    [4, 8, 8, 1],
    [3, leftArmY, 2, 6],
    [11, rightArmY, 2, 6],
    [5, leftLegY, 2, 4],
    [9, rightLegY, 2, 4],
    [4, leftFootY, 4, 1],
    [8, rightFootY, 4, 1],
  ];

  const skinRects: PixelRect[] = [
    [5, 1, 6, 2],
    [5, 3, 6, 4],
    [6, 7, 1, 1],
    [9, 7, 1, 1],
    [4, leftArmY + 1, 1, 4],
    [12, rightArmY + 1, 1, 4],
  ];

  const hairRects: PixelRect[] = [
    [5, 1, 6, 1],
    [5, 2, 1, 1],
    [10, 2, 1, 1],
  ];

  const jacketRects: PixelRect[] = [
    [5, 8, 6, 6],
    [4, leftArmY + 1, 1, 3],
    [12, rightArmY + 1, 1, 3],
    [5, leftLegY, 2, 2],
    [9, rightLegY, 2, 2],
  ];

  const jacketShadowRects: PixelRect[] = [
    [5, 11, 6, 3],
    [6, 9, 1, 3],
    [9, 9, 1, 3],
    [5, leftLegY + 1, 2, 1],
    [9, rightLegY + 1, 2, 1],
  ];

  const pantsRects: PixelRect[] = [
    [5, leftLegY, 2, 3],
    [9, rightLegY, 2, 3],
  ];

  const pantsShadowRects: PixelRect[] = [
    [5, leftLegY + 2, 2, 1],
    [9, rightLegY + 2, 2, 1],
  ];

  const accentRects: PixelRect[] = [
    [6, 9, 1, 4],
    [9, 9, 1, 4],
    [7, 10, 2, 1],
  ];

  drawPixelRects(graphics, palette.outline, outlineRects, pixelSize, originX, originY);
  drawPixelRects(graphics, palette.skin, skinRects, pixelSize, originX, originY);
  drawPixelRects(graphics, palette.hair, hairRects, pixelSize, originX, originY);
  drawPixelRects(graphics, palette.jacket, jacketRects, pixelSize, originX, originY);
  drawPixelRects(graphics, palette.jacketShadow, jacketShadowRects, pixelSize, originX, originY);
  drawPixelRects(graphics, palette.pants, pantsRects, pixelSize, originX, originY);
  drawPixelRects(graphics, palette.pantsShadow, pantsShadowRects, pixelSize, originX, originY);
  drawPixelRects(graphics, palette.boots, [[4, leftFootY, 4, 1], [8, rightFootY, 4, 1]], pixelSize, originX, originY);
  drawPixelRects(graphics, palette.accent, accentRects, pixelSize, originX, originY, 0.92);

  if (visualState === 'sleeping') {
    drawPixelRects(graphics, palette.signal, [[7, 4, 2, 1]], pixelSize, originX, originY, 0.62);
  } else {
    drawPixelRects(graphics, palette.signal, [[7, 4, 2, 1]], pixelSize, originX, originY, 0.9);
    drawPixelRects(graphics, palette.signal, [[7, 12, 2, 1]], pixelSize, originX, originY, 0.86);
  }

  if (visualState === 'walk') {
    drawPixelRects(graphics, palette.signal, [[4, leftFootY, 4, 1], [8, rightFootY, 4, 1]], pixelSize, originX, originY, 0.38);
  }

  if (visualState === 'working') {
    const toolY = 8 + (workWave > 0 ? 1 : 0);
    drawPixelRects(graphics, palette.signal, [[14, toolY, 1, 5]], pixelSize, originX, originY, 0.95);
    drawPixelRects(graphics, palette.accent, [[15, toolY + 1, 1, 2]], pixelSize, originX, originY, 0.95);
  }

  if (visualState === 'done') {
    graphics.setFillStyle({ color: 0x22c55e, alpha: 0.9 });
    graphics.roundRect(originX + 14 * pixelSize, originY + 1, 10, 10, 3);
    graphics.fill();
    graphics.setStrokeStyle({ color: 0xffffff, width: 2, alpha: 1 });
    graphics.moveTo(originX + 15 * pixelSize, originY + 6);
    graphics.lineTo(originX + 16 * pixelSize, originY + 8);
    graphics.lineTo(originX + 19 * pixelSize, originY + 4);
    graphics.stroke();
  }
}

function drawClaudeSprite(
  graphics: Graphics,
  palette: ClaudePalette,
  visualState: AgentVisualState,
  motionWave: number,
  workWave: number,
): void {
  graphics.clear();
  const pixelSize = 2;
  const originX = -20;
  const originY = -24;
  const walkStep = visualState === 'walk' ? (motionWave > 0 ? 1 : -1) : 0;
  const leftLegTop = 14 + (walkStep > 0 ? 1 : 0);
  const rightLegTop = 14 + (walkStep < 0 ? 1 : 0);

  const outlineRects: PixelRect[] = [
    [2, 0, 16, 14],
    [0, 4, 2, 6],
    [18, 4, 2, 6],
    [3, leftLegTop, 5, 5],
    [12, rightLegTop, 5, 5],
  ];

  const bodyRects: PixelRect[] = [
    [3, 1, 14, 12],
    [1, 5, 1, 4],
    [18, 5, 1, 4],
    [4, leftLegTop + 1, 3, 3],
    [13, rightLegTop + 1, 3, 3],
  ];

  const shadowRects: PixelRect[] = [
    [3, 9, 14, 4],
    [1, 7, 1, 2],
    [18, 7, 1, 2],
    [4, leftLegTop + 2, 3, 2],
    [13, rightLegTop + 2, 3, 2],
  ];

  const leftEyeRects: PixelRect[] = [
    [5, 5, 1, 1],
    [6, 5, 1, 1],
    [7, 6, 1, 1],
    [6, 7, 1, 1],
    [5, 7, 1, 1],
  ];

  const rightEyeRects: PixelRect[] = [
    [14, 5, 1, 1],
    [13, 5, 1, 1],
    [12, 6, 1, 1],
    [13, 7, 1, 1],
    [14, 7, 1, 1],
  ];

  drawPixelRects(graphics, palette.outline, outlineRects, pixelSize, originX, originY);
  drawPixelRects(graphics, palette.body, bodyRects, pixelSize, originX, originY);
  drawPixelRects(graphics, palette.bodyShadow, shadowRects, pixelSize, originX, originY);
  drawPixelRects(graphics, palette.eye, leftEyeRects, pixelSize, originX, originY);
  drawPixelRects(graphics, palette.eye, rightEyeRects, pixelSize, originX, originY);

  if (visualState === 'sleeping') {
    drawPixelRects(graphics, palette.signal, [[8, 10, 4, 1]], pixelSize, originX, originY, 0.45);
  }

  if (visualState === 'walk') {
    drawPixelRects(
      graphics,
      palette.signal,
      [
        [4, leftLegTop + 4, 3, 1],
        [13, rightLegTop + 4, 3, 1],
      ],
      pixelSize,
      originX,
      originY,
      0.45,
    );
  }

  if (visualState === 'working') {
    const toolY = 8 + (workWave > 0 ? 1 : 0);
    drawPixelRects(graphics, palette.signal, [[20, toolY, 1, 5]], pixelSize, originX, originY, 0.95);
    drawPixelRects(graphics, palette.accent, [[21, toolY + 1, 1, 2]], pixelSize, originX, originY, 0.95);
  }

  if (visualState === 'done') {
    graphics.setFillStyle({ color: 0x22c55e, alpha: 0.9 });
    graphics.roundRect(originX + 20 * pixelSize, originY + 2, 10, 10, 3);
    graphics.fill();
    graphics.setStrokeStyle({ color: 0xffffff, width: 2, alpha: 1 });
    graphics.moveTo(originX + 21 * pixelSize, originY + 7);
    graphics.lineTo(originX + 22 * pixelSize, originY + 9);
    graphics.lineTo(originX + 25 * pixelSize, originY + 5);
    graphics.stroke();
  }
}

function compactText(value: string, maxLength: number): string {
  if (value.length <= maxLength) return value;
  return `${value.slice(0, Math.max(0, maxLength - 3))}...`;
}

function truncateBubbleText(text: string, maxLength: number): string {
  if (text.length <= maxLength) return text;
  return `${text.slice(0, Math.max(0, maxLength - 1)).trimEnd()}…`;
}

function pickSpriteMessage(agent: AgentState): string {
  const formatted = formatToolText({
    toolName: agent.currentTool,
    activity: agent.currentActivity,
    maxLength: 120,
  });
  return truncateBubbleText(formatted, 110);
}

function useAnimatedPoint(target: Point, speed: number): Point {
  const [point, setPoint] = useState<Point>(target);
  const targetRef = useRef(target);

  useEffect(() => {
    targetRef.current = target;
  }, [target]);

  useEffect(() => {
    let raf = 0;
    const tick = () => {
      setPoint((current) => {
        const nextTarget = targetRef.current;
        const factor = Math.max(0.06, Math.min(0.3, 0.12 * speed));
        const x = current.x + (nextTarget.x - current.x) * factor;
        const y = current.y + (nextTarget.y - current.y) * factor;
        return { x, y };
      });
      raf = window.requestAnimationFrame(tick);
    };
    raf = window.requestAnimationFrame(tick);
    return () => window.cancelAnimationFrame(raf);
  }, [speed]);

  return point;
}

interface PanOffset {
  x: number;
  y: number;
}

function computeAxisPanBounds(
  viewportSize: number,
  scaledWorldSize: number,
  overscroll: number,
): { min: number; max: number } {
  const centered = (viewportSize - scaledWorldSize) / 2;

  // When the world is smaller than the viewport (zoomed out), allow free travel
  // across the canvas instead of locking the world near center.
  if (scaledWorldSize <= viewportSize) {
    const freeTravel = (viewportSize - scaledWorldSize) / 2;
    const relaxedOverscroll = Math.max(24, Math.min(120, viewportSize * 0.12));
    return {
      min: -(freeTravel + relaxedOverscroll),
      max: freeTravel + relaxedOverscroll,
    };
  }

  const minOffset = viewportSize - scaledWorldSize - overscroll;
  const maxOffset = overscroll;
  let minPan = minOffset - centered;
  let maxPan = maxOffset - centered;
  if (minPan > maxPan) {
    [minPan, maxPan] = [maxPan, minPan];
  }
  return { min: minPan, max: maxPan };
}

function clampPanOffset(
  offset: PanOffset,
  options: { viewportWidth: number; viewportHeight: number; worldWidth: number; worldHeight: number; zoom: number },
): PanOffset {
  const scaledWidth = options.worldWidth * options.zoom;
  const scaledHeight = options.worldHeight * options.zoom;
  const overscrollX = Math.max(84, Math.min(260, options.viewportWidth * 0.24));
  const overscrollY = Math.max(72, Math.min(220, options.viewportHeight * 0.24));
  const xBounds = computeAxisPanBounds(options.viewportWidth, scaledWidth, overscrollX);
  const yBounds = computeAxisPanBounds(options.viewportHeight, scaledHeight, overscrollY);
  return {
    x: Math.max(xBounds.min, Math.min(xBounds.max, offset.x)),
    y: Math.max(yBounds.min, Math.min(yBounds.max, offset.y)),
  };
}

function computeFitZoom(
  viewport: { width: number; height: number },
  world: { width: number; height: number },
): number {
  const fitScale = Math.min(
    viewport.width / Math.max(1, world.width),
    viewport.height / Math.max(1, world.height),
  );
  return Number(clampWorldZoom(fitScale).toFixed(2));
}

function AgentSprite({
  agent,
  target,
  scale,
  showLabels,
  speed,
  spriteVariant,
}: {
  agent: AgentState;
  target: Point;
  scale: number;
  showLabels: boolean;
  speed: number;
  spriteVariant: AgentSpriteVariant;
}) {
  const point = useAnimatedPoint(target, speed);
  const [machineState, sendVisualEvent] = useMachine(agentVisualMachine);

  const now = Date.now();
  const distanceToTarget = Math.hypot(target.x - point.x, target.y - point.y);
  const targetVisualState = deriveTargetVisualState({
    isDone: agent.isDone,
    distance: distanceToTarget,
    isIdle: agent.isIdle,
    idleMs: Math.max(0, now - agent.lastActivityAt),
    hasTool: Boolean(agent.currentTool),
    phase: agent.phase,
  });
  const visualState = machineState.value as AgentVisualState;
  const motionWave = Math.sin((now + (agent.colorIndex ?? 0) * 240) / 130);
  const breatheWave = Math.sin((now + (agent.colorIndex ?? 0) * 200) / 480);
  const sleepWave = Math.sin((now + (agent.colorIndex ?? 0) * 200) / 700);
  const workWave = Math.sin((now + (agent.colorIndex ?? 0) * 260) / 110);
  const label = compactText(
    formatAgentName({
      agentName: agent.agentName,
      sessionId: agent.sessionId,
      agentId: agent.id,
      maxLength: 18,
    }),
    18,
  );
  const detail = pickSpriteMessage(agent);
  const stateAccent = VISUAL_STATE_ACCENTS[visualState];
  const robotPalette = createRobotPalette(agent.colorIndex ?? 0, visualState, stateAccent);
  const humanoidPalette = createHumanoidPalette(agent.colorIndex ?? 0, visualState, stateAccent);
  const claudePalette = createClaudePalette(agent.colorIndex ?? 0, visualState, stateAccent);
  const xDrift = visualState === 'walk' ? motionWave * 1.8 : 0;
  const yBob =
    visualState === 'walk'
      ? Math.abs(motionWave) * -1.2
      : visualState === 'working'
        ? breatheWave * 0.8
        : visualState === 'sleeping'
          ? sleepWave * 0.5
          : visualState === 'idle'
            ? breatheWave * 0.6
            : 0;
  const [stateChangedAt, setStateChangedAt] = useState(() => now);
  const previousStateRef = useRef<AgentVisualState>(visualState);
  const bubbleBlurFilter = useMemo(() => {
    const filter = new BlurFilter();
    filter.strength = 1.8;
    filter.quality = 1;
    filter.repeatEdgePixels = true;
    return filter;
  }, []);

  useEffect(() => {
    if (visualState === targetVisualState) return;
    sendVisualEvent({ type: 'SYNC', next: targetVisualState });
  }, [sendVisualEvent, visualState, targetVisualState]);

  useEffect(() => {
    if (previousStateRef.current === visualState) return;
    previousStateRef.current = visualState;
    setStateChangedAt(Date.now());
  }, [visualState]);

  const transitionAlpha = Math.max(0, 1 - (now - stateChangedAt) / 420);
  const shouldShowDetail =
    showLabels &&
    Boolean(detail) &&
    visualState !== 'idle' &&
    visualState !== 'sleeping' &&
    now - agent.lastActivityAt <= 45_000;
  const detailLines = shouldShowDetail ? detail.split('\n') : [];
  const longestDetailLine = detailLines.reduce((maxLength, line) => Math.max(maxLength, line.length), 0);
  const plateWidth = Math.max(
    110,
    Math.min(
      244,
      Math.max(52 + label.length * 5.2, shouldShowDetail ? 40 + longestDetailLine * 4.6 : 0),
    ),
  );
  const plateHeight = shouldShowDetail ? Math.max(44, 32 + detailLines.length * 11) : 18;
  const plateCorner = shouldShowDetail ? 10 : 8;
  const pointerHalfWidth = shouldShowDetail ? 6 : 5;
  const pointerDepth = shouldShowDetail ? 7 : 5;
  const plateBottomY = -30;
  const plateTopY = plateBottomY - plateHeight;
  const labelY = shouldShowDetail ? plateTopY + 11 : plateTopY + plateHeight / 2;
  const detailY = plateTopY + 30;

  return (
    <pixiContainer x={Math.round(point.x + xDrift)} y={Math.round(point.y + yBob)} scale={scale} roundPixels>
      <pixiGraphics
        draw={(graphics) => {
          graphics.clear();
          graphics.setFillStyle({ color: 0x111827, alpha: 0.42 });
          graphics.roundRect(-13, 10, 26, 6, 3);
          graphics.fill();
        }}
      />

      <pixiGraphics
        draw={(graphics) => {
          graphics.clear();
          graphics.setFillStyle({ color: stateAccent, alpha: 0.16 });
          graphics.roundRect(-18, -18, 36, 36, 10);
          graphics.fill();
        }}
      />

      {transitionAlpha > 0 ? (
        <pixiGraphics
          draw={(graphics) => {
            graphics.clear();
            graphics.setStrokeStyle({
              color: stateAccent,
              width: 2,
              alpha: 0.45 * transitionAlpha,
            });
            graphics.roundRect(-16, -16, 32, 32, 8);
            graphics.stroke();
          }}
        />
      ) : null}

      <pixiGraphics
        draw={(graphics) => {
          if (spriteVariant === 'humanoid') {
            drawHumanoidSprite(graphics, humanoidPalette, visualState, motionWave, workWave);
            return;
          }
          if (spriteVariant === 'claude') {
            drawClaudeSprite(graphics, claudePalette, visualState, motionWave, workWave);
            return;
          }
          drawRobotSprite(graphics, robotPalette, visualState, motionWave, workWave);
        }}
      />

      <pixiText
        text={`${VISUAL_STATE_EMOJIS[visualState]} ${VISUAL_STATE_LABELS[visualState]}`}
        anchor={0.5}
        y={22}
        style={{
          fill: stateAccent,
          fontSize: 7,
          fontWeight: '700',
          letterSpacing: 0.6,
          fontFamily: 'Space Grotesk, Apple Color Emoji, Segoe UI Emoji, Noto Color Emoji, sans-serif',
        }}
      />

      <pixiGraphics
        filters={[bubbleBlurFilter]}
        draw={(graphics) => {
          graphics.clear();
          graphics.setFillStyle({ color: 0x67e8f9, alpha: shouldShowDetail ? 0.14 : 0.1 });
          graphics.roundRect(-plateWidth / 2 - 1.5, plateTopY - 1, plateWidth + 3, plateHeight + 2, plateCorner + 2);
          graphics.moveTo(-pointerHalfWidth - 1.5, plateBottomY);
          graphics.lineTo(0, plateBottomY + pointerDepth + 2);
          graphics.lineTo(pointerHalfWidth + 1.5, plateBottomY);
          graphics.closePath();
          graphics.fill();
        }}
      />

      <pixiGraphics
        draw={(graphics) => {
          graphics.clear();
          graphics.setFillStyle({ color: 0x020617, alpha: 0.76 });
          graphics.roundRect(-plateWidth / 2, plateTopY, plateWidth, plateHeight, plateCorner);
          graphics.moveTo(-pointerHalfWidth, plateBottomY);
          graphics.lineTo(0, plateBottomY + pointerDepth);
          graphics.lineTo(pointerHalfWidth, plateBottomY);
          graphics.closePath();
          graphics.fill();
          graphics.setFillStyle({ color: 0x93c5fd, alpha: shouldShowDetail ? 0.11 : 0.08 });
          graphics.roundRect(-plateWidth / 2 + 1, plateTopY + 1, plateWidth - 2, Math.max(3, plateHeight * 0.32), Math.max(3, plateCorner - 3));
          graphics.fill();
          graphics.setStrokeStyle({ color: stateAccent, width: 1, alpha: 0.28 });
          graphics.roundRect(-plateWidth / 2, plateTopY, plateWidth, plateHeight, plateCorner);
          graphics.moveTo(-pointerHalfWidth, plateBottomY);
          graphics.lineTo(0, plateBottomY + pointerDepth);
          graphics.lineTo(pointerHalfWidth, plateBottomY);
          graphics.closePath();
          graphics.stroke();
        }}
      />

      <pixiText
        text={label}
        anchor={0.5}
        y={labelY}
        style={{
          fill: 0xe5eefc,
          fontSize: 10,
          fontWeight: '700',
          dropShadow: true,
          fontFamily: 'Space Grotesk, Apple Color Emoji, Segoe UI Emoji, Noto Color Emoji, sans-serif',
        }}
      />

      {shouldShowDetail ? (
        <pixiText
          text={detail}
          anchor={0.5}
          y={detailY}
          style={{
            fill: 0xcbd5e1,
            fontSize: 8,
            fontWeight: '600',
            letterSpacing: 0.2,
            lineHeight: 10,
            wordWrap: true,
            wordWrapWidth: Math.max(96, plateWidth - 16),
            breakWords: true,
            fontFamily: 'IBM Plex Mono, monospace',
          }}
        />
      ) : null}

      {visualState === 'sleeping' ? (
        <pixiText
          text="Zz"
          x={14}
          y={-30 + sleepWave * 3}
          alpha={0.85}
          style={{
            fill: 0xc4b5fd,
            fontSize: 8,
            fontWeight: '700',
          }}
        />
      ) : null}

    </pixiContainer>
  );
}

type WorldSnapshot = ReturnType<WorldManager['computeSnapshot']>;

function OfficeScene({
  world,
  agents,
  showLabels,
  animationSpeed,
  spriteVariant,
}: {
  world: WorldSnapshot;
  agents: AgentState[];
  showLabels: boolean;
  animationSpeed: number;
  spriteVariant: AgentSpriteVariant;
}) {

  return (
    <pixiContainer>
      <WorldZoneRenderer
        worldWidth={world.worldWidth}
        worldHeight={world.worldHeight}
        zoneLayouts={world.zoneLayouts}
        zoneCounts={world.zoneCounts}
      />

      {agents.map((agent) => {
        const slot = world.slotMap.get(agent.id);
        const target = slot?.point ?? { x: world.worldWidth / 2, y: world.worldHeight / 2 };

        return (
          <AgentSprite
            key={agent.id}
            agent={agent}
            target={target}
            scale={slot?.scale ?? 1}
            showLabels={showLabels}
            speed={animationSpeed}
            spriteVariant={spriteVariant}
          />
        );
      })}
    </pixiContainer>
  );
}

export default function PixiStage() {
  const settings = useAgentStore((state) => state.settings);
  const layoutVersion = useLayoutStore((state) => state.layoutVersion);
  const fitRequestId = useLayoutStore((state) => state.fitRequestId);
  const agents = useAgentStore(useShallow((state) => Object.values(state.agents)));
  const worldManager = useMemo(() => new WorldManager(), []);
  const wrapperRef = useRef<HTMLDivElement | null>(null);
  const [size, setSize] = useState({ width: 800, height: 420 });
  const [isMeasured, setIsMeasured] = useState(false);
  const [panOffset, setPanOffset] = useState<PanOffset>({ x: 0, y: 0 });
  const [isDragging, setIsDragging] = useState(false);
  const panOffsetRef = useRef<PanOffset>({ x: 0, y: 0 });
  const previousSizeRef = useRef(size);
  const measureFrameRef = useRef<number | null>(null);
  const scheduleMeasureRef = useRef<(() => void) | null>(null);

  const world = useMemo(
    () => worldManager.computeSnapshot(size.width, size.height, agents),
    [agents, size.height, size.width, worldManager],
  );
  const renderZoom = Number(settings.zoom.toFixed(3));

  useEffect(() => {
    panOffsetRef.current = panOffset;
  }, [panOffset]);

  const worldOffset = useMemo(() => {
    const scaledWidth = world.worldWidth * renderZoom;
    const scaledHeight = world.worldHeight * renderZoom;
    const clampedPan = clampPanOffset(panOffset, {
      viewportWidth: size.width,
      viewportHeight: size.height,
      worldWidth: world.worldWidth,
      worldHeight: world.worldHeight,
      zoom: renderZoom,
    });
    return {
      x: Math.round((size.width - scaledWidth) / 2 + clampedPan.x),
      y: Math.round((size.height - scaledHeight) / 2 + clampedPan.y),
    };
  }, [panOffset, renderZoom, size.height, size.width, world.worldHeight, world.worldWidth]);

  useLayoutEffect(() => {
    const element = wrapperRef.current;
    if (!element) return;

    const applyMeasure = () => {
      const rect = element.getBoundingClientRect();
      const nextSize = {
        width: Math.max(320, Math.floor(rect.width)),
        height: Math.max(180, Math.floor(rect.height)),
      };
      setSize((current) =>
        current.width === nextSize.width && current.height === nextSize.height ? current : nextSize,
      );
      setIsMeasured(true);
    };

    const scheduleMeasure = () => {
      if (measureFrameRef.current !== null) {
        window.cancelAnimationFrame(measureFrameRef.current);
      }
      measureFrameRef.current = window.requestAnimationFrame(() => {
        measureFrameRef.current = window.requestAnimationFrame(applyMeasure);
      });
    };
    scheduleMeasureRef.current = scheduleMeasure;

    scheduleMeasure();
    const observer = new ResizeObserver(scheduleMeasure);
    observer.observe(element);
    window.addEventListener('resize', scheduleMeasure);
    return () => {
      observer.disconnect();
      scheduleMeasureRef.current = null;
      if (measureFrameRef.current !== null) {
        window.cancelAnimationFrame(measureFrameRef.current);
        measureFrameRef.current = null;
      }
      window.removeEventListener('resize', scheduleMeasure);
    };
  }, []);

  useLayoutEffect(() => {
    scheduleMeasureRef.current?.();
  }, [layoutVersion]);

  useEffect(() => {
    const previous = previousSizeRef.current;
    const widthDelta = Math.abs(size.width - previous.width);
    const heightDelta = Math.abs(size.height - previous.height);
    if (!isDragging && (widthDelta > 20 || heightDelta > 20)) {
      setPanOffset((current) => {
        if (Math.abs(current.x) < 0.5 && Math.abs(current.y) < 0.5) return current;
        return { x: 0, y: 0 };
      });
    }
    previousSizeRef.current = size;
  }, [isDragging, size]);

  useEffect(() => {
    if (fitRequestId === 0) return;
    const nextZoom = computeFitZoom(
      { width: size.width, height: size.height },
      { width: world.worldWidth, height: world.worldHeight },
    );
    useAgentStore.getState().setSettings({ zoom: nextZoom });
    setPanOffset({ x: 0, y: 0 });
  }, [fitRequestId, size.height, size.width, world.worldHeight, world.worldWidth]);

  useEffect(() => {
    const element = wrapperRef.current;
    if (!element) return;

    const onWheel = (event: WheelEvent) => {
      // Prioritize zoom behavior on the canvas for trackpad and mouse wheel.
      if (Math.abs(event.deltaX) > Math.abs(event.deltaY)) return;
      if (event.deltaY === 0) return;

      event.preventDefault();
      const currentZoom = useAgentStore.getState().settings.zoom;
      const factor = Math.exp(-event.deltaY * 0.0014);
      const nextZoom = Number(clampWorldZoom(currentZoom * factor).toFixed(2));

      if (nextZoom !== currentZoom) {
        useAgentStore.getState().setSettings({ zoom: nextZoom });
      }
    };

    element.addEventListener('wheel', onWheel, { passive: false });
    return () => element.removeEventListener('wheel', onWheel);
  }, []);

  useEffect(() => {
    setPanOffset((current) => {
      const clamped = clampPanOffset(current, {
        viewportWidth: size.width,
        viewportHeight: size.height,
        worldWidth: world.worldWidth,
        worldHeight: world.worldHeight,
        zoom: renderZoom,
      });
      if (Math.abs(clamped.x - current.x) < 0.5 && Math.abs(clamped.y - current.y) < 0.5) {
        return current;
      }
      return clamped;
    });
  }, [renderZoom, size.height, size.width, world.worldHeight, world.worldWidth]);

  useEffect(() => {
    const element = wrapperRef.current;
    if (!element) return;

    const dragState = {
      active: false,
      pointerId: -1,
      startX: 0,
      startY: 0,
      startPanX: 0,
      startPanY: 0,
    };

    const stopDragging = (event?: PointerEvent) => {
      if (!dragState.active) return;
      dragState.active = false;
      setIsDragging(false);
      const pointerId = event?.pointerId ?? dragState.pointerId;
      if (pointerId >= 0 && element.hasPointerCapture?.(pointerId)) {
        element.releasePointerCapture(pointerId);
      }
    };

    const onPointerDown = (event: PointerEvent) => {
      if (event.pointerType !== 'touch' && event.button !== 0) return;
      dragState.active = true;
      dragState.pointerId = event.pointerId;
      dragState.startX = event.clientX;
      dragState.startY = event.clientY;
      dragState.startPanX = panOffsetRef.current.x;
      dragState.startPanY = panOffsetRef.current.y;
      setIsDragging(true);
      element.setPointerCapture?.(event.pointerId);
      event.preventDefault();
    };

    const onPointerMove = (event: PointerEvent) => {
      if (!dragState.active) return;
      const next = {
        x: dragState.startPanX + (event.clientX - dragState.startX),
        y: dragState.startPanY + (event.clientY - dragState.startY),
      };
      setPanOffset(
        clampPanOffset(next, {
          viewportWidth: size.width,
          viewportHeight: size.height,
          worldWidth: world.worldWidth,
          worldHeight: world.worldHeight,
          zoom: renderZoom,
        }),
      );
    };

    element.addEventListener('pointerdown', onPointerDown);
    element.addEventListener('pointermove', onPointerMove);
    element.addEventListener('pointerup', stopDragging);
    element.addEventListener('pointercancel', stopDragging);
    window.addEventListener('pointerup', stopDragging);

    return () => {
      element.removeEventListener('pointerdown', onPointerDown);
      element.removeEventListener('pointermove', onPointerMove);
      element.removeEventListener('pointerup', stopDragging);
      element.removeEventListener('pointercancel', stopDragging);
      window.removeEventListener('pointerup', stopDragging);
    };
  }, [renderZoom, size.height, size.width, world.worldHeight, world.worldWidth]);

  const background = useMemo(() => 0x000000, []);

  return (
    <div
      id="canvas-container"
      ref={wrapperRef}
      className={`pixi-crisp-canvas relative h-full min-h-[320px] w-full overflow-hidden rounded-2xl border border-slate-800/95 bg-transparent select-none shadow-[inset_0_0_0_1px_rgba(30,41,59,0.85),0_25px_70px_rgba(2,6,23,0.72)] ${
        isDragging ? 'cursor-grabbing' : 'cursor-grab'
      }`}
      style={{ touchAction: 'none' }}
    >
      <div id="app" className="absolute inset-0">
        {isMeasured ? (
          <Application
            width={size.width}
            height={size.height}
            background={background}
            backgroundAlpha={0}
            antialias
            resolution={typeof window !== 'undefined' ? Math.max(1, Math.round(window.devicePixelRatio || 1)) : 1}
            autoDensity
            roundPixels
          >
            <pixiContainer x={worldOffset.x} y={worldOffset.y} scale={renderZoom} roundPixels>
              <OfficeScene
                world={world}
                agents={agents}
                showLabels={settings.showLabels}
                animationSpeed={settings.animationSpeed}
                spriteVariant={settings.spriteVariant}
              />
            </pixiContainer>
          </Application>
        ) : null}
      </div>

      {isMeasured ? (
          <ZoneHeatmapOverlay
            zoneLayouts={world.zoneLayouts}
            agents={agents}
            zoom={renderZoom}
            offsetX={worldOffset.x}
            offsetY={worldOffset.y}
          />
      ) : null}
    </div>
  );
}
