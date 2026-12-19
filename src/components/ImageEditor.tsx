import { createPortal } from 'react-dom';
import { useEffect, useMemo, useRef, useState, type PointerEvent as RPointerEvent } from 'react';
import { Crop, Loader2, RotateCcw, RotateCw, Scaling, SlidersHorizontal, Undo2, X } from 'lucide-react';
import { Button, useUi } from './ui';
import { cn, errMsg } from '../lib/util';
import { filterCss, loadCanvas, NO_ADJUST, renderEdit, rotateCanvas, type Adjust } from '../lib/image';

type Rect = { x: number; y: number; w: number; h: number }; // fractions of the (rotated) source
type Corner = 'nw' | 'ne' | 'sw' | 'se';
const FULL: Rect = { x: 0, y: 0, w: 1, h: 1 };
const MIN = 0.06;
const ASPECTS = [{ label: 'Free', r: 0 }, { label: 'Square', r: 1 }, { label: '4:3', r: 4 / 3 }, { label: '3:4', r: 3 / 4 }, { label: '16:9', r: 16 / 9 }];
const PRESETS: { label: string; a: Adjust }[] = [
  { label: 'Original', a: NO_ADJUST },
  { label: 'Vivid', a: { brightness: 1.05, contrast: 1.15, saturate: 1.4, sepia: 0 } },
  { label: 'Bright', a: { brightness: 1.2, contrast: 1.05, saturate: 1.05, sepia: 0 } },
  { label: 'Warm', a: { brightness: 1.05, contrast: 1, saturate: 1.15, sepia: 0.3 } },
  { label: 'Mono', a: { brightness: 1, contrast: 1.1, saturate: 0, sepia: 0 } },
  { label: 'Vintage', a: { brightness: 1, contrast: 0.9, saturate: 0.8, sepia: 0.6 } },
];
const SIZES = [{ label: 'Small', px: 800 }, { label: 'Medium', px: 1200 }, { label: 'Large', px: 1600 }, { label: 'Max', px: 2400 }];

/** Full-screen photo editor: crop (free / fixed ratio), rotate, colour, output size. Returns a JPEG. */
export function ImageEditor({ source, onDone, onCancel }: { source: Blob; onDone: (r: { blob: Blob; width: number; height: number }) => void; onCancel: () => void }) {
  const { toast } = useUi();
  const [src, setSrc] = useState<HTMLCanvasElement | null>(null);
  const [url, setUrl] = useState('');
  const [crop, setCrop] = useState<Rect>(FULL);
  const [aspect, setAspect] = useState(0);
  const [adj, setAdj] = useState<Adjust>(NO_ADJUST);
  const [maxSide, setMaxSide] = useState(1600);
  const [tab, setTab] = useState<'crop' | 'adjust' | 'size'>('crop');
  const [busy, setBusy] = useState(true);
  const wrap = useRef<HTMLDivElement>(null);
  const drag = useRef<{ mode: 'move' | Corner; x: number; y: number; c0: Rect; bw: number; bh: number } | null>(null);

  // Decode once; re-render the preview whenever the source canvas changes (rotation).
  useEffect(() => { loadCanvas(source).then(setSrc).catch((e) => { toast(errMsg(e), 'error'); onCancel(); }); }, [source]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    if (!src) return;
    let u = '';
    setBusy(true);
    src.toBlob((b) => { if (b) { u = URL.createObjectURL(b); setUrl(u); } setBusy(false); }, 'image/jpeg', 0.9);
    return () => { if (u) URL.revokeObjectURL(u); };
  }, [src]);
  useEffect(() => {
    // Capture phase + stop: Escape closes only the editor, not a modal underneath it.
    const k = (e: KeyboardEvent) => { if (e.key === 'Escape') { e.stopImmediatePropagation(); onCancel(); } };
    window.addEventListener('keydown', k, true);
    const overflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => { window.removeEventListener('keydown', k, true); document.body.style.overflow = overflow; };
  }, [onCancel]);

  /** Aspect ratio in fraction space (crop w/h are fractions of different pixel lengths). */
  const fr = (r: number, c = src) => (c && r ? (r * c.height) / c.width : 0);
  const fit = (r: number, c = src): Rect => {
    const f = fr(r, c);
    if (!f) return FULL;
    let w = 1, h = 1 / f;
    if (h > 1) { h = 1; w = f; }
    return { x: (1 - w) / 2, y: (1 - h) / 2, w, h };
  };

  function down(mode: 'move' | Corner) {
    return (e: RPointerEvent) => {
      e.preventDefault(); e.stopPropagation();
      (e.currentTarget as Element).setPointerCapture(e.pointerId);
      const b = wrap.current!.getBoundingClientRect();
      drag.current = { mode, x: e.clientX, y: e.clientY, c0: crop, bw: b.width, bh: b.height };
    };
  }
  function move(e: RPointerEvent) {
    const d = drag.current;
    if (!d) return;
    const dx = (e.clientX - d.x) / d.bw, dy = (e.clientY - d.y) / d.bh, c = d.c0;
    if (d.mode === 'move') return setCrop({ ...c, x: Math.min(Math.max(0, c.x + dx), 1 - c.w), y: Math.min(Math.max(0, c.y + dy), 1 - c.h) });
    const east = d.mode.includes('e'), south = d.mode.includes('s');
    const ax = east ? c.x : c.x + c.w, ay = south ? c.y : c.y + c.h; // fixed opposite corner
    const px = Math.min(1, Math.max(0, (east ? c.x + c.w : c.x) + dx)), py = Math.min(1, Math.max(0, (south ? c.y + c.h : c.y) + dy));
    let w = Math.max(MIN, Math.abs(px - ax)), h = Math.max(MIN, Math.abs(py - ay));
    const f = fr(aspect);
    if (f) {
      if (w / f > h) h = w / f; else w = h * f;
      const maxW = east ? 1 - ax : ax, maxH = south ? 1 - ay : ay;
      if (w > maxW) { w = maxW; h = w / f; }
      if (h > maxH) { h = maxH; w = h * f; }
    } else { w = Math.min(w, east ? 1 - ax : ax); h = Math.min(h, south ? 1 - ay : ay); }
    setCrop({ x: east ? ax : ax - w, y: south ? ay : ay - h, w, h });
  }

  function rotate(dir: 1 | -1) {
    if (!src) return;
    const next = rotateCanvas(src, dir);
    setSrc(next);
    setCrop(fit(aspect, next));
  }

  async function done() {
    if (!src) return;
    setBusy(true);
    try { onDone(await renderEdit(src, crop, adj, maxSide)); }
    catch (e) { toast(errMsg(e), 'error'); setBusy(false); }
  }

  const out = useMemo(() => {
    if (!src) return null;
    const w = crop.w * src.width, h = crop.h * src.height, s = Math.min(1, maxSide / Math.max(w, h));
    return `${Math.round(w * s)} × ${Math.round(h * s)} px`;
  }, [src, crop, maxSide]);

  const pct = (v: number) => `${v * 100}%`;
  const slider = (key: keyof Adjust, label: string, min: number, max: number) => (
    <label className="block">
      <div className="mb-1 flex justify-between text-xs font-semibold text-white/80"><span>{label}</span><span>{Math.round(adj[key] * 100)}%</span></div>
      <input type="range" min={min} max={max} step={0.01} value={adj[key]} onChange={(e) => setAdj({ ...adj, [key]: Number(e.target.value) })} className="w-full accent-accent-400" aria-label={label} />
    </label>
  );

  return createPortal(
    <div className="fixed inset-0 z-[70] flex flex-col bg-slate-950 text-white" role="dialog" aria-modal="true" aria-label="Edit photo">
      <div className="safe-top flex shrink-0 items-center justify-between gap-2 border-b border-white/10 px-3 py-2">
        <button onClick={onCancel} className="rounded-lg px-3 py-2 text-sm font-semibold text-white/80 hover:bg-white/10" aria-label="Cancel editing"><X className="h-5 w-5" /></button>
        <h2 className="text-sm font-bold sm:text-base">Edit photo</h2>
        <Button size="sm" variant="accent" onClick={done} loading={busy && !!src} disabled={!src}>Done</Button>
      </div>

      <div className="relative flex min-h-0 flex-1 items-center justify-center overflow-hidden p-4 sm:p-6">
        {!url ? <Loader2 className="h-8 w-8 animate-spin text-white/70" /> : (
          <div ref={wrap} className="relative max-h-full max-w-full touch-none select-none" onPointerMove={move} onPointerUp={() => (drag.current = null)} onPointerCancel={() => (drag.current = null)}>
            <img src={url} alt="" draggable={false} className="block max-h-[calc(100dvh-17rem)] max-w-full object-contain sm:max-h-[calc(100dvh-15rem)]" style={{ filter: filterCss(adj) }} />
            {tab === 'crop' ? (
              <div className="absolute border-2 border-white shadow-[0_0_0_9999px_rgba(2,6,23,0.6)]" style={{ left: pct(crop.x), top: pct(crop.y), width: pct(crop.w), height: pct(crop.h) }}
                onPointerDown={down('move')}>
                <div className="pointer-events-none absolute inset-0 grid grid-cols-3 grid-rows-3">{Array.from({ length: 9 }, (_, i) => <div key={i} className="border border-white/25" />)}</div>
                {(['nw', 'ne', 'sw', 'se'] as Corner[]).map((k) => (
                  <span key={k} onPointerDown={down(k)} aria-hidden
                    className={cn('absolute h-7 w-7 rounded-full border-2 border-white bg-brand-500 shadow', k.includes('n') ? '-top-3.5' : '-bottom-3.5', k.includes('w') ? '-left-3.5' : '-right-3.5',
                      k === 'nw' || k === 'se' ? 'cursor-nwse-resize' : 'cursor-nesw-resize')} />
                ))}
              </div>
            ) : <div className="pointer-events-none absolute border-2 border-dashed border-white/60 shadow-[0_0_0_9999px_rgba(2,6,23,0.6)]" style={{ left: pct(crop.x), top: pct(crop.y), width: pct(crop.w), height: pct(crop.h) }} />}
          </div>
        )}
      </div>

      <div className="safe-bottom shrink-0 border-t border-white/10 bg-slate-900">
        <div className="mx-auto max-w-xl px-4 pt-3 pb-2">
          {tab === 'crop' && (
            <div className="space-y-3">
              <div className="scrollbar-none -mx-1 flex gap-1.5 overflow-x-auto px-1">
                {ASPECTS.map((a) => (
                  <button key={a.label} onClick={() => { setAspect(a.r); setCrop(fit(a.r)); }}
                    className={cn('shrink-0 rounded-full px-3.5 py-1.5 text-xs font-semibold transition', aspect === a.r ? 'bg-white text-slate-900' : 'bg-white/10 text-white/85 hover:bg-white/20')}>{a.label}</button>
                ))}
              </div>
              <div className="flex items-center justify-center gap-2">
                <button onClick={() => rotate(-1)} className="flex items-center gap-1.5 rounded-xl bg-white/10 px-3 py-2 text-xs font-semibold hover:bg-white/20"><RotateCcw className="h-4 w-4" />Left</button>
                <button onClick={() => rotate(1)} className="flex items-center gap-1.5 rounded-xl bg-white/10 px-3 py-2 text-xs font-semibold hover:bg-white/20"><RotateCw className="h-4 w-4" />Right</button>
                <button onClick={() => { setAspect(0); setCrop(FULL); }} className="flex items-center gap-1.5 rounded-xl bg-white/10 px-3 py-2 text-xs font-semibold hover:bg-white/20"><Undo2 className="h-4 w-4" />Reset</button>
              </div>
            </div>
          )}
          {tab === 'adjust' && (
            <div className="space-y-3">
              <div className="scrollbar-none -mx-1 flex gap-2 overflow-x-auto px-1 pb-1">
                {PRESETS.map((p) => (
                  <button key={p.label} onClick={() => setAdj(p.a)} className="shrink-0 text-center">
                    <span className={cn('block h-12 w-12 overflow-hidden rounded-xl border-2', filterCss(p.a) === filterCss(adj) ? 'border-accent-400' : 'border-transparent')}>
                      {url && <img src={url} alt="" className="h-full w-full object-cover" style={{ filter: filterCss(p.a) }} />}
                    </span>
                    <span className="mt-1 block text-[11px] font-medium text-white/80">{p.label}</span>
                  </button>
                ))}
              </div>
              <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3">
                {slider('brightness', 'Brightness', 0.5, 1.5)}
                {slider('contrast', 'Contrast', 0.5, 1.5)}
                {slider('saturate', 'Colour', 0, 2)}
              </div>
            </div>
          )}
          {tab === 'size' && (
            <div className="space-y-2">
              <div className="grid grid-cols-4 gap-1.5">
                {SIZES.map((s) => (
                  <button key={s.px} onClick={() => setMaxSide(s.px)} className={cn('rounded-xl px-2 py-2 text-xs font-semibold transition', maxSide === s.px ? 'bg-white text-slate-900' : 'bg-white/10 text-white/85 hover:bg-white/20')}>
                    {s.label}<span className="block text-[10px] font-medium opacity-70">{s.px}px</span>
                  </button>
                ))}
              </div>
              <p className="text-center text-xs text-white/60">Saved size: {out}. Smaller photos sync faster on slow networks.</p>
            </div>
          )}
        </div>
        <div className="grid grid-cols-3 border-t border-white/10">
          {([['crop', 'Crop', Crop], ['adjust', 'Colour', SlidersHorizontal], ['size', 'Resize', Scaling]] as const).map(([k, label, I]) => (
            <button key={k} onClick={() => setTab(k)} className={cn('flex flex-col items-center gap-0.5 py-2.5 text-[11px] font-semibold transition', tab === k ? 'text-accent-400' : 'text-white/60 hover:text-white')}>
              <I className="h-5 w-5" />{label}
            </button>
          ))}
        </div>
      </div>
    </div>,
    document.body,
  );
}
