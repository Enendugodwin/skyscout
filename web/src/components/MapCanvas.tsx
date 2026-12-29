import { useEffect, useMemo, useRef, useState } from 'react';
import { Hotspot } from '../lib';

export interface Dot { x: number; y: number; color: string }
export interface SightLine { x1: number; y1: number; x2: number; y2: number; color: string }
export interface CanvasMarker { x: number; y: number; color: string; ring?: boolean; size?: number }

interface Props {
  imgUrl: string;
  mapName: string;
  heatPoints?: { x: number; y: number }[];
  dots?: Dot[];
  lines?: SightLine[];
  markers?: CanvasMarker[];
  showHeat?: boolean;
  showDots?: boolean;
  hotspots?: Hotspot[];
  activeHotspot?: number | null;
  onHotspotClick?: (id: number | null) => void;
  onHotspotHover?: (id: number | null) => void;
  dim?: boolean;
}

const SIZE = 1024;
const GRID = 128;

function buildHeat(points: { x: number; y: number }[]): Float32Array {
  const cell = SIZE / GRID;
  const grid = new Float32Array(GRID * GRID);
  for (const p of points) {
    const gx = Math.min(GRID - 1, Math.max(0, Math.floor(p.x / cell)));
    const gy = Math.min(GRID - 1, Math.max(0, Math.floor(p.y / cell)));
    grid[gy * GRID + gx] += 1;
  }
  const sigma = 2.0;
  const rad = Math.ceil(sigma * 2.6);
  const kernel = new Float32Array(rad * 2 + 1);
  let ksum = 0;
  for (let i = -rad; i <= rad; i++) {
    const w = Math.exp(-(i * i) / (2 * sigma * sigma));
    kernel[i + rad] = w; ksum += w;
  }
  for (let i = 0; i < kernel.length; i++) kernel[i] /= ksum;
  // separable blur
  const tmp = new Float32Array(GRID * GRID);
  for (let y = 0; y < GRID; y++) {
    for (let x = 0; x < GRID; x++) {
      let acc = 0;
      for (let k = -rad; k <= rad; k++) {
        const xx = x + k;
        if (xx >= 0 && xx < GRID) acc += grid[y * GRID + xx] * kernel[k + rad];
      }
      tmp[y * GRID + x] = acc;
    }
  }
  const out = new Float32Array(GRID * GRID);
  for (let y = 0; y < GRID; y++) {
    for (let x = 0; x < GRID; x++) {
      let acc = 0;
      for (let k = -rad; k <= rad; k++) {
        const yy = y + k;
        if (yy >= 0 && yy < GRID) acc += tmp[yy * GRID + x] * kernel[k + rad];
      }
      out[y * GRID + x] = acc;
    }
  }
  return out;
}

const RAMP: [number, [number, number, number]][] = [
  [0.0, [62, 230, 176]],
  [0.26, [76, 201, 255]],
  [0.5, [255, 209, 102]],
  [0.76, [255, 138, 76]],
  [1.0, [255, 70, 85]],
];

function rampColor(t: number): [number, number, number, number] {
  if (t <= 0.02) return [0, 0, 0, 0];
  const v = Math.min(1, Math.max(0, Math.pow(t, 0.62)));
  let a = RAMP[0]; let b = RAMP[RAMP.length - 1];
  for (let i = 0; i < RAMP.length - 1; i++) {
    if (v >= RAMP[i][0] && v <= RAMP[i + 1][0]) { a = RAMP[i]; b = RAMP[i + 1]; break; }
  }
  const span = Math.max(1e-6, b[0] - a[0]);
  const f = (v - a[0]) / span;
  const r = Math.round(a[1][0] + (b[1][0] - a[1][0]) * f);
  const g = Math.round(a[1][1] + (b[1][1] - a[1][1]) * f);
  const bl = Math.round(a[1][2] + (b[1][2] - a[1][2]) * f);
  const alpha = Math.round(Math.min(255, 255 * (0.25 + 0.75 * v)));
  return [r, g, bl, alpha];
}

function heatCanvas(points: { x: number; y: number }[]): HTMLCanvasElement | null {
  if (!points.length) return null;
  const grid = buildHeat(points);
  let max = 0;
  for (let i = 0; i < grid.length; i++) if (grid[i] > max) max = grid[i];
  if (max <= 0) return null;
  const off = document.createElement('canvas');
  off.width = GRID; off.height = GRID;
  const octx = off.getContext('2d')!;
  const img = octx.createImageData(GRID, GRID);
  for (let i = 0; i < grid.length; i++) {
    const [r, g, b, a] = rampColor(grid[i] / max);
    img.data[i * 4] = r; img.data[i * 4 + 1] = g; img.data[i * 4 + 2] = b; img.data[i * 4 + 3] = a;
  }
  octx.putImageData(img, 0, 0);
  return off;
}

export default function MapCanvas({
  imgUrl, mapName, heatPoints, dots, lines, markers, showHeat = true, showDots = false,
  hotspots, activeHotspot, onHotspotClick, onHotspotHover, dim = false,
}: Props) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [img, setImg] = useState<HTMLImageElement | null>(null);
  const [imgErr, setImgErr] = useState(false);

  useEffect(() => {
    let alive = true;
    setImg(null); setImgErr(false);
    const im = new Image();
    im.onload = () => { if (alive) setImg(im); };
    im.onerror = () => { if (alive) setImgErr(true); };
    im.src = imgUrl;
    return () => { alive = false; };
  }, [imgUrl]);

  const off = useMemo(() => (showHeat && heatPoints?.length ? heatCanvas(heatPoints) : null), [heatPoints, showHeat]);

  // Keep hotspot labels apart: simple iterative repulsion in canvas pixels so
  // adjacent clusters never stack their pins on top of each other.
  const pinPositions = useMemo(() => {
    if (!hotspots?.length) return [] as { id: number; x: number; y: number }[];
    const MIN_DIST = 84;
    const pts = hotspots.map((h) => ({ id: h.id, x: h.x, y: h.y }));
    for (let iter = 0; iter < 60; iter++) {
      let moved = false;
      for (let i = 0; i < pts.length; i++) {
        for (let j = i + 1; j < pts.length; j++) {
          let dx = pts[j].x - pts[i].x;
          let dy = pts[j].y - pts[i].y;
          let d = Math.hypot(dx, dy);
          if (d < MIN_DIST) {
            if (d < 0.01) { dx = 0; dy = 1; d = 1; }
            const push = (MIN_DIST - d) / 2 + 0.5;
            const ux = dx / d; const uy = dy / d;
            pts[j].x += ux * push; pts[j].y += uy * push;
            pts[i].x -= ux * push; pts[i].y -= uy * push;
            moved = true;
          }
        }
      }
      if (!moved) break;
    }
    return pts.map((p) => ({
      ...p,
      x: Math.min(SIZE - 40, Math.max(40, p.x)),
      y: Math.min(SIZE - 40, Math.max(40, p.y)),
    }));
  }, [hotspots]);

  useEffect(() => {
    const cv = canvasRef.current;
    if (!cv) return;
    const ctx = cv.getContext('2d');
    if (!ctx) return;
    ctx.clearRect(0, 0, SIZE, SIZE);
    // backdrop
    ctx.fillStyle = '#0b0e12';
    ctx.fillRect(0, 0, SIZE, SIZE);
    if (img) {
      ctx.save();
      ctx.globalAlpha = 0.92;
      ctx.drawImage(img, 0, 0, SIZE, SIZE);
      ctx.restore();
    } else if (imgErr) {
      ctx.strokeStyle = 'rgba(148,163,184,.25)';
      ctx.strokeRect(24, 24, SIZE - 48, SIZE - 48);
    }
    // tint the map so overlays pop
    ctx.fillStyle = dim ? 'rgba(8,10,13,0.74)' : 'rgba(8,10,13,0.56)';
    ctx.fillRect(0, 0, SIZE, SIZE);
    // subtle grid
    ctx.strokeStyle = 'rgba(236,232,225,0.06)';
    ctx.lineWidth = 1;
    for (let i = 1; i < 8; i++) {
      const p = (SIZE / 8) * i;
      ctx.beginPath(); ctx.moveTo(p, 0); ctx.lineTo(p, SIZE); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(0, p); ctx.lineTo(SIZE, p); ctx.stroke();
    }
    // heat overlay
    if (off) {
      ctx.save();
      ctx.imageSmoothingEnabled = true;
      ctx.globalCompositeOperation = 'screen';
      ctx.globalAlpha = 0.96;
      ctx.drawImage(off, 0, 0, SIZE, SIZE);
      ctx.restore();
    }
    // sight lines (operator)
    if (lines?.length) {
      ctx.save();
      ctx.lineWidth = 2.8;
      for (const l of lines) {
        ctx.strokeStyle = l.color;
        ctx.globalAlpha = 0.72;
        ctx.beginPath(); ctx.moveTo(l.x1, l.y1); ctx.lineTo(l.x2, l.y2); ctx.stroke();
        // victim marker — small x
        ctx.globalAlpha = 0.9;
        ctx.strokeStyle = l.color;
        ctx.lineWidth = 3.4;
        ctx.beginPath(); ctx.moveTo(l.x2 - 7, l.y2 - 7); ctx.lineTo(l.x2 + 7, l.y2 + 7); ctx.moveTo(l.x2 + 7, l.y2 - 7); ctx.lineTo(l.x2 - 7, l.y2 + 7); ctx.stroke();
      }
      ctx.restore();
    }
    // scatter dots
    if (showDots && dots?.length) {
      ctx.save();
      for (const d of dots) {
        ctx.globalAlpha = 0.7;
        ctx.fillStyle = d.color;
        ctx.beginPath(); ctx.arc(d.x, d.y, 5.5, 0, Math.PI * 2); ctx.fill();
        ctx.globalAlpha = 0.9;
        ctx.strokeStyle = 'rgba(7,13,25,0.9)';
        ctx.lineWidth = 1.4;
        ctx.stroke();
      }
      ctx.restore();
    }
    // markers (operator kills)
    if (markers?.length) {
      ctx.save();
      for (const m of markers) {
        const r = m.size ?? 15;
        // soft halo so the marker reads over the grey minimap
        ctx.globalAlpha = 0.28;
        ctx.fillStyle = m.color;
        ctx.beginPath(); ctx.arc(m.x, m.y, r + 9, 0, Math.PI * 2); ctx.fill();
        ctx.globalAlpha = 0.98;
        ctx.fillStyle = 'rgba(10,12,15,0.94)';
        ctx.beginPath(); ctx.arc(m.x, m.y, r, 0, Math.PI * 2); ctx.fill();
        ctx.strokeStyle = m.color;
        ctx.lineWidth = 4;
        ctx.beginPath(); ctx.arc(m.x, m.y, r, 0, Math.PI * 2); ctx.stroke();
        ctx.fillStyle = m.color;
        ctx.beginPath(); ctx.arc(m.x, m.y, r * 0.4, 0, Math.PI * 2); ctx.fill();
      }
      ctx.restore();
    }
    // soft fade-in whenever the density layer is recomputed by a filter change
    if (off && typeof cv.animate === 'function' && !window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      cv.animate([{ opacity: 0.55 }, { opacity: 1 }], { duration: 280, easing: 'ease-out' });
    }
  }, [img, imgErr, off, dots, lines, markers, showDots, dim]);

  return (
    <div className="map-shell">
      <canvas ref={canvasRef} width={SIZE} height={SIZE} className="map-canvas" aria-label={`${mapName} scouting map`} />
      {hotspots?.map((h, i) => {
        const active = activeHotspot === h.id;
        const pos = pinPositions[i] || h;
        return (
          <button
            key={h.id}
            type="button"
            className={`hotpin${active ? ' active' : ''}`}
            style={{ left: `${(pos.x / SIZE) * 100}%`, top: `${(pos.y / SIZE) * 100}%` }}
            onClick={() => onHotspotClick?.(active ? null : h.id)}
            onMouseEnter={() => onHotspotHover?.(h.id)}
            onMouseLeave={() => onHotspotHover?.(null)}
            onFocus={() => onHotspotHover?.(h.id)}
            onBlur={() => onHotspotHover?.(null)}
            title={`#${h.id} ${h.callout} — ${Math.round(h.share * 100)}% (${h.count} casts)`}
          >
            <span className="hotpin-num">{h.id}</span>
            <span className="hotpin-pct">{Math.round(h.share * 100)}%</span>
          </button>
        );
      })}
      <div className="map-caption">
        <span>{mapName}</span>
        {hotspots?.length ? <span className="map-caption-hint">Hover a pin to preview · click to lock · Tab + Enter works too</span> : null}
      </div>
    </div>
  );
}
