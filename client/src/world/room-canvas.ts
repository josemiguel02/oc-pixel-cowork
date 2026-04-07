import { Texture } from 'pixi.js';
import type { ZoneLayout } from './world-types';

function hexToRgba(color: number, alpha = 1): string {
  const r = (color >> 16) & 0xff;
  const g = (color >> 8) & 0xff;
  const b = color & 0xff;
  return `rgba(${r}, ${g}, ${b}, ${alpha})`;
}

function roundedRectPath(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  radius: number,
): void {
  const r = Math.max(0, Math.min(radius, w / 2, h / 2));
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.lineTo(x + w - r, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + r);
  ctx.lineTo(x + w, y + h - r);
  ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  ctx.lineTo(x + r, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - r);
  ctx.lineTo(x, y + r);
  ctx.quadraticCurveTo(x, y, x + r, y);
  ctx.closePath();
}

function createCanvasTexture(
  logicalWidth: number,
  logicalHeight: number,
  resolution: number,
  painter: (ctx: CanvasRenderingContext2D, w: number, h: number) => void,
): Texture {
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, logicalWidth * resolution);
  canvas.height = Math.max(1, logicalHeight * resolution);

  const context = canvas.getContext('2d');
  if (!context) {
    return Texture.EMPTY;
  }

  context.clearRect(0, 0, canvas.width, canvas.height);
  context.scale(resolution, resolution);
  context.imageSmoothingEnabled = false;
  painter(context, logicalWidth, logicalHeight);

  return Texture.from(
    {
      resource: canvas,
      resolution,
      scaleMode: 'nearest',
    },
    true,
  );
}

function drawWorldBackground(ctx: CanvasRenderingContext2D, w: number, h: number): void {
  const gradient = ctx.createLinearGradient(0, 0, 0, h);
  gradient.addColorStop(0, '#030516');
  gradient.addColorStop(0.45, '#060826');
  gradient.addColorStop(1, '#020411');
  ctx.fillStyle = gradient;
  ctx.fillRect(0, 0, w, h);

  const radial = ctx.createRadialGradient(w * 0.52, h * 0.5, 10, w * 0.52, h * 0.5, Math.max(w, h) * 0.62);
  radial.addColorStop(0, 'rgba(67, 44, 180, 0.17)');
  radial.addColorStop(0.45, 'rgba(24, 42, 130, 0.09)');
  radial.addColorStop(1, 'rgba(5, 8, 24, 0)');
  ctx.fillStyle = radial;
  ctx.fillRect(0, 0, w, h);

  ctx.strokeStyle = 'rgba(86, 120, 255, 0.08)';
  ctx.lineWidth = 1;
  for (let y = 0; y < h; y += 34) {
    ctx.beginPath();
    ctx.moveTo(0, y + 0.5);
    ctx.lineTo(w, y + 0.5);
    ctx.stroke();
  }

  ctx.strokeStyle = 'rgba(132, 95, 255, 0.08)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(w * 0.2, h * 0.98);
  ctx.lineTo(w * 0.31, h * 0.22);
  ctx.lineTo(w * 0.83, h * 0.18);
  ctx.lineTo(w * 0.87, h * 0.58);
  ctx.lineTo(w * 0.78, h * 0.95);
  ctx.stroke();
}

function drawRoomPattern(ctx: CanvasRenderingContext2D, w: number, h: number): void {
  ctx.strokeStyle = 'rgba(106, 133, 255, 0.12)';
  ctx.lineWidth = 1;
  for (let y = 34; y < h - 12; y += 22) {
    ctx.beginPath();
    ctx.moveTo(8, y + 0.5);
    ctx.lineTo(w - 8, y + 0.5);
    ctx.stroke();
  }

  ctx.fillStyle = 'rgba(121, 168, 255, 0.45)';
  for (let x = 22; x < w - 16; x += 54) {
    for (let y = 44; y < h - 20; y += 86) {
      ctx.fillRect(x, y, 2, 10);
    }
  }
}

function drawPanel(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, topColor: string): void {
  ctx.fillStyle = 'rgba(2, 20, 38, 0.82)';
  ctx.fillRect(x, y, w, h);
  ctx.strokeStyle = 'rgba(0, 214, 255, 0.72)';
  ctx.strokeRect(x + 0.5, y + 0.5, w - 1, h - 1);
  ctx.fillStyle = topColor;
  ctx.fillRect(x, y, w, 4);
}

function drawZoneDecorations(ctx: CanvasRenderingContext2D, layout: ZoneLayout): void {
  const w = Math.round(layout.w);
  const h = Math.round(layout.h);

  switch (layout.id) {
    case 'search': {
      drawPanel(ctx, 22, 54, Math.round(w * 0.2), Math.round(h * 0.18), '#ff3dad');
      drawPanel(ctx, 22 + Math.round(w * 0.25), 54, Math.round(w * 0.2), Math.round(h * 0.18), '#1ad2ff');
      ctx.fillStyle = 'rgba(193, 91, 255, 0.95)';
      ctx.fillRect(22, Math.round(h * 0.42), Math.round(w * 0.55), 5);
      break;
    }
    case 'terminal': {
      const rackW = Math.max(24, Math.round(w * 0.1));
      const rackH = Math.max(52, Math.round(h * 0.24));
      for (let i = 0; i < 3; i += 1) {
        const x = 20 + i * (rackW + 16);
        ctx.fillStyle = 'rgba(28, 34, 60, 0.95)';
        ctx.fillRect(x, 56, rackW, rackH);
        ctx.fillStyle = '#20f58e';
        ctx.fillRect(x + 4, 62, rackW - 8, 6);
        ctx.fillRect(x + 6, 76, 5, 8);
        ctx.fillRect(x + 6, 90, 5, 8);
        ctx.fillRect(x + 6, 104, 5, 8);
      }
      break;
    }
    case 'web': {
      drawPanel(ctx, 26, 54, Math.round(w * 0.34), Math.round(h * 0.2), '#11d6ff');
      ctx.fillStyle = 'rgba(178, 84, 255, 0.95)';
      ctx.fillRect(40, 82, Math.round(w * 0.26), Math.round(h * 0.1));
      ctx.fillStyle = '#ff3db2';
      ctx.fillRect(Math.round(w * 0.48), Math.round(h * 0.33), Math.round(w * 0.17), 6);
      break;
    }
    case 'files': {
      const barW = Math.max(20, Math.round(w * 0.07));
      for (let i = 0; i < 4; i += 1) {
        const x = 18 + i * (barW + 10);
        ctx.fillStyle = 'rgba(28, 34, 60, 0.95)';
        ctx.fillRect(x, 58, barW, Math.round(h * 0.2));
        ctx.fillStyle = '#48bcff';
        ctx.fillRect(x, 58, barW, 3);
      }
      drawPanel(ctx, Math.round(w * 0.35), Math.round(h * 0.56), Math.round(w * 0.18), Math.round(h * 0.14), '#2df7c0');
      break;
    }
    case 'thinking': {
      drawPanel(ctx, 24, 58, Math.round(w * 0.25), Math.round(h * 0.2), '#b05cff');
      drawPanel(ctx, 24 + Math.round(w * 0.3), 58, Math.round(w * 0.25), Math.round(h * 0.2), '#1ad4ff');
      ctx.fillStyle = '#ff37af';
      ctx.fillRect(24, Math.round(h * 0.86), Math.round(w * 0.47), 6);
      ctx.fillStyle = 'rgba(165, 167, 228, 0.55)';
      ctx.fillRect(Math.round(w * 0.58), Math.round(h * 0.56), Math.round(w * 0.18), 5);
      break;
    }
    case 'messaging': {
      drawPanel(ctx, 24, 58, Math.round(w * 0.22), Math.round(h * 0.18), '#ffe512');
      drawPanel(ctx, 24, Math.round(h * 0.5), Math.round(w * 0.24), Math.round(h * 0.14), '#ff3db2');
      ctx.fillStyle = '#06ffa9';
      ctx.fillRect(Math.round(w * 0.39), Math.round(h * 0.41), Math.round(w * 0.16), 6);
      break;
    }
    case 'spawn': {
      const cx = Math.round(w * 0.5);
      const cy = Math.round(h * 0.56);
      const size = Math.max(52, Math.round(Math.min(w, h) * 0.33));
      for (let i = 0; i < 4; i += 1) {
        const inset = i * 12;
        ctx.strokeStyle = i % 2 === 0 ? '#9d4bff' : '#08d7ff';
        ctx.lineWidth = 2;
        ctx.strokeRect(cx - size / 2 + inset, cy - size / 2 + inset, size - inset * 2, size - inset * 2);
      }
      ctx.fillStyle = '#32ffc7';
      ctx.fillRect(cx - 6, cy - 6, 12, 12);
      break;
    }
    case 'idle': {
      ctx.strokeStyle = 'rgba(183, 198, 227, 0.4)';
      ctx.lineWidth = 2;
      ctx.strokeRect(18.5, 16.5, w - 37, h - 33);
      ctx.fillStyle = 'rgba(183, 198, 227, 0.12)';
      ctx.fillRect(18, 16, w - 36, 22);
      break;
    }
    case 'tasks': {
      const bw = Math.round(w * 0.5);
      const bh = Math.round(h * 0.34);
      drawPanel(ctx, 20, 54, bw, bh, '#1ad4ff');
      ctx.fillStyle = '#ff2fa8';
      ctx.fillRect(28, 64, Math.round(bw * 0.24), 10);
      ctx.fillStyle = '#ffe10f';
      ctx.fillRect(28 + Math.round(bw * 0.28), 64, Math.round(bw * 0.24), 10);
      ctx.fillStyle = '#15e8ff';
      ctx.fillRect(28 + Math.round(bw * 0.56), 64, Math.round(bw * 0.24), 10);
      for (let row = 0; row < 3; row += 1) {
        const y = 80 + row * 18;
        ctx.fillStyle = 'rgba(173, 177, 238, 0.35)';
        ctx.fillRect(28, y, Math.round(bw * 0.2), 10);
        ctx.fillRect(28 + Math.round(bw * 0.28), y, Math.round(bw * 0.2), 10);
        ctx.fillRect(28 + Math.round(bw * 0.56), y, Math.round(bw * 0.24), 10);
      }
      break;
    }
    default:
      break;
  }
}

export function createWorldBackgroundTexture(
  worldWidth: number,
  worldHeight: number,
  resolution: number,
): Texture {
  const width = Math.max(1, Math.round(worldWidth));
  const height = Math.max(1, Math.round(worldHeight));

  return createCanvasTexture(width, height, resolution, (ctx, w, h) => {
    drawWorldBackground(ctx, w, h);
  });
}

export function createRoomTexture(layout: ZoneLayout, resolution: number): Texture {
  const roomW = Math.max(1, Math.round(layout.w));
  const roomH = Math.max(1, Math.round(layout.h));

  return createCanvasTexture(roomW, roomH, resolution, (ctx, w, h) => {
    roundedRectPath(ctx, 0, 0, w, h, 12);
    ctx.fillStyle = hexToRgba(layout.fill, 0.96);
    ctx.fill();

    ctx.save();
    roundedRectPath(ctx, 1, 1, w - 2, h - 2, 11);
    ctx.clip();

    const roomGradient = ctx.createLinearGradient(0, 0, 0, h);
    roomGradient.addColorStop(0, 'rgba(12, 18, 52, 0.92)');
    roomGradient.addColorStop(0.5, 'rgba(9, 12, 38, 0.94)');
    roomGradient.addColorStop(1, 'rgba(4, 8, 27, 0.98)');
    ctx.fillStyle = roomGradient;
    ctx.fillRect(0, 0, w, h);

    drawRoomPattern(ctx, w, h);
    drawZoneDecorations(ctx, layout);
    ctx.restore();

    ctx.lineWidth = 1;
    ctx.strokeStyle = hexToRgba(layout.accent, 0.52);
    roundedRectPath(ctx, 0.5, 0.5, w - 1, h - 1, 12);
    ctx.stroke();

    ctx.strokeStyle = 'rgba(255, 58, 181, 0.92)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(14, 34);
    ctx.lineTo(w - 14, 34);
    ctx.stroke();

    ctx.strokeStyle = 'rgba(7, 220, 255, 0.85)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(14, h - 14);
    ctx.lineTo(w - 14, h - 14);
    ctx.stroke();
  });
}
