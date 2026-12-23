import React, { useEffect, useRef, useState } from 'react';
import {
  ArrowRight,
  Box,
  Check,
  Download,
  FileText,
  Palette,
  Upload,
} from 'lucide-react';
import { SourceImageItem } from '../../types/studio';
import { formatBytes, loadImageElement } from '../../utils/imageResizer';
import {
  CARTOON_STYLES,
  CartoonStyleId,
  renderCartoonImage,
} from '../../utils/cartoonizer';
import {
  convertHeicFileIfNeeded,
  sanitizeFileSlug,
  triggerBlobDownload,
} from '../../utils/studioTools';

interface CartoonizerToolProps {
  sources: SourceImageItem[];
  activeSource: SourceImageItem | undefined;
  onSelectSource: (id: string) => void;
  onSendToResizer: (url: string, name: string) => void;
  onAddToPdf: (url: string, name: string) => void;
  onSendTo3D: (url: string, name: string) => void;
}

export const CartoonizerTool: React.FC<CartoonizerToolProps> = ({
  sources,
  activeSource,
  onSelectSource,
  onSendToResizer,
  onAddToPdf,
  onSendTo3D,
}) => {
  const [localUrl, setLocalUrl] = useState<string | null>(null);
  const [localName, setLocalName] = useState<string>('photo.jpg');
  const [style, setStyle] = useState<CartoonStyleId>('classic-cel');
  const [edgeStrength, setEdgeStrength] = useState<number>(62);
  const [colorLevels, setColorLevels] = useState<number>(6);
  const [smoothness, setSmoothness] = useState<number>(2);
  const [vibrancy, setVibrancy] = useState<number>(135);
  const [halftone, setHalftone] = useState<boolean>(false);
  const [splitPct, setSplitPct] = useState<number>(50);
  const [busy, setBusy] = useState<boolean>(false);
  const [result, setResult] = useState<{
    blob: Blob;
    url: string;
    width: number;
    height: number;
  } | null>(null);

  const fileRef = useRef<HTMLInputElement>(null);
  const localUrlRef = useRef<string | null>(null);
  const compareRef = useRef<HTMLDivElement>(null);
  const draggingSplitRef = useRef<boolean>(false);

  const effectiveUrl = localUrl || activeSource?.url || '';
  const effectiveName = localUrl ? localName : activeSource?.name || 'picture';

  useEffect(() => {
    return () => {
      if (localUrlRef.current) URL.revokeObjectURL(localUrlRef.current);
    };
  }, []);

  useEffect(() => {
    if (!effectiveUrl) return;
    let cancelled = false;
    let prevUrl = '';

    const run = async () => {
      setBusy(true);
      try {
        const img = await loadImageElement(effectiveUrl);
        if (cancelled) return;
        const out = await renderCartoonImage(img, {
          style,
          edgeStrength,
          colorLevels,
          smoothness,
          vibrancy,
          halftone,
        });
        if (cancelled) {
          URL.revokeObjectURL(out.url);
          return;
        }
        prevUrl = out.url;
        setResult(out);
      } catch {
        // Ignore transient image load errors
      } finally {
        if (!cancelled) setBusy(false);
      }
    };

    const timer = window.setTimeout(run, 80);
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
      if (prevUrl) URL.revokeObjectURL(prevUrl);
    };
  }, [effectiveUrl, style, edgeStrength, colorLevels, smoothness, vibrancy, halftone]);

  const applyStylePreset = (styleId: CartoonStyleId) => {
    setStyle(styleId);
    const spec = CARTOON_STYLES.find((s) => s.id === styleId);
    if (!spec) return;
    if (spec.defaults.edgeStrength !== undefined) setEdgeStrength(spec.defaults.edgeStrength);
    if (spec.defaults.colorLevels !== undefined) setColorLevels(spec.defaults.colorLevels);
    if (spec.defaults.smoothness !== undefined) setSmoothness(spec.defaults.smoothness);
    if (spec.defaults.vibrancy !== undefined) setVibrancy(spec.defaults.vibrancy);
    if (spec.defaults.halftone !== undefined) setHalftone(spec.defaults.halftone);
  };

  const handleUpload = async (file: File) => {
    const ready = await convertHeicFileIfNeeded(file);
    if (localUrlRef.current) URL.revokeObjectURL(localUrlRef.current);
    const url = URL.createObjectURL(ready);
    localUrlRef.current = url;
    setLocalUrl(url);
    setLocalName(ready.name);
  };

  const updateSplit = (clientX: number) => {
    if (!compareRef.current) return;
    const rect = compareRef.current.getBoundingClientRect();
    const pct = ((clientX - rect.left) / Math.max(1, rect.width)) * 100;
    setSplitPct(Math.max(4, Math.min(96, pct)));
  };

  const outName = `${sanitizeFileSlug(effectiveName, 'cartoon')}-${style}.png`;

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
      <input
        ref={fileRef}
        type="file"
        accept="image/*,.heic,.heif"
        className="hidden"
        onChange={(e) => {
          const f = e.target.files?.[0];
          if (f) void handleUpload(f);
          e.target.value = '';
        }}
      />

      <aside className="lg:col-span-4 bg-white border border-[#E4E4E7] rounded-xl p-5 space-y-5">
        <div>
          <h2 className="text-sm font-semibold text-[#18181B] inline-flex items-center gap-1.5">
            <Palette className="w-4 h-4 text-[#2563EB]" />
            Pictures to Cartoon Converter
          </h2>
          <p className="text-xs text-[#71717A] mt-0.5 leading-relaxed">
            Turn portraits, pets, products, or travel photos into crisp cel-shaded cartoons, comics, or sketches locally in your browser.
          </p>
        </div>

        <button
          type="button"
          onClick={() => fileRef.current?.click()}
          className="w-full min-h-[42px] px-3 py-2 text-xs font-medium bg-[#18181B] hover:bg-[#27272A] text-white rounded-lg inline-flex items-center justify-center gap-1.5 cursor-pointer"
        >
          <Upload className="w-3.5 h-3.5" />
          Upload Photo (HEIC Supported)
        </button>

        {sources.length > 0 && (
          <div>
            <label className="block text-xs font-medium text-[#3F3F46] mb-2">
              Or Pick From Queue
            </label>
            <div className="grid grid-cols-4 gap-2">
              {sources.slice(0, 8).map((src) => (
                <button
                  key={src.id}
                  type="button"
                  onClick={() => {
                    setLocalUrl(null);
                    onSelectSource(src.id);
                  }}
                  className={`aspect-square rounded-lg overflow-hidden border cursor-pointer ${
                    !localUrl && src.id === activeSource?.id
                      ? 'border-[#2563EB] ring-2 ring-[#2563EB]/20'
                      : 'border-[#E4E4E7]'
                  }`}
                >
                  <img
                    src={src.url}
                    alt={src.name}
                    referrerPolicy="no-referrer"
                    className="w-full h-full object-cover"
                  />
                </button>
              ))}
            </div>
          </div>
        )}

        <div>
          <label className="block text-xs font-medium text-[#3F3F46] mb-2">
            Cartoon Style
          </label>
          <div className="grid grid-cols-2 gap-1.5">
            {CARTOON_STYLES.map((s) => (
              <button
                key={s.id}
                type="button"
                onClick={() => applyStylePreset(s.id)}
                className={`px-2.5 py-2 rounded-lg border text-left transition-colors cursor-pointer ${
                  style === s.id
                    ? 'border-[#2563EB] bg-[#2563EB]/5'
                    : 'border-[#E4E4E7] hover:border-[#A1A1AA]'
                }`}
              >
                <div className="text-xs font-semibold text-[#18181B]">{s.label}</div>
                <div className="text-[10px] text-[#71717A] leading-tight mt-0.5">{s.hint}</div>
              </button>
            ))}
          </div>
        </div>

        <div className="space-y-3">
          <div>
            <div className="flex justify-between text-xs text-[#3F3F46] mb-1">
              <span>Ink Outline Strength</span>
              <span className="font-mono tabular-nums">{edgeStrength}%</span>
            </div>
            <input
              type="range"
              min={0}
              max={100}
              value={edgeStrength}
              onChange={(e) => setEdgeStrength(parseInt(e.target.value, 10))}
              className="w-full accent-[#2563EB] cursor-pointer"
            />
          </div>

          {style !== 'pencil-sketch' && (
            <>
              <div>
                <div className="flex justify-between text-xs text-[#3F3F46] mb-1">
                  <span>Color Shading Bands</span>
                  <span className="font-mono tabular-nums">{colorLevels}</span>
                </div>
                <input
                  type="range"
                  min={2}
                  max={12}
                  value={colorLevels}
                  onChange={(e) => setColorLevels(parseInt(e.target.value, 10))}
                  className="w-full accent-[#2563EB] cursor-pointer"
                />
              </div>

              <div>
                <div className="flex justify-between text-xs text-[#3F3F46] mb-1">
                  <span>Color Vibrancy</span>
                  <span className="font-mono tabular-nums">{vibrancy}%</span>
                </div>
                <input
                  type="range"
                  min={60}
                  max={200}
                  value={vibrancy}
                  onChange={(e) => setVibrancy(parseInt(e.target.value, 10))}
                  className="w-full accent-[#2563EB] cursor-pointer"
                />
              </div>
            </>
          )}

          <div>
            <div className="flex justify-between text-xs text-[#3F3F46] mb-1">
              <span>Brush Smoothness</span>
              <span className="font-mono tabular-nums">{smoothness}×</span>
            </div>
            <input
              type="range"
              min={1}
              max={4}
              value={smoothness}
              onChange={(e) => setSmoothness(parseInt(e.target.value, 10))}
              className="w-full accent-[#2563EB] cursor-pointer"
            />
          </div>

          {style !== 'pencil-sketch' && (
            <button
              type="button"
              onClick={() => setHalftone((v) => !v)}
              className="flex items-center gap-2.5 text-xs font-medium text-[#3F3F46] w-full text-left cursor-pointer min-h-[34px] pt-1"
            >
              <span
                className={`w-4 h-4 rounded border flex items-center justify-center shrink-0 ${
                  halftone ? 'bg-[#2563EB] border-[#2563EB] text-white' : 'border-[#D4D4D8]'
                }`}
              >
                {halftone && <Check className="w-3 h-3 stroke-[2.5]" />}
              </span>
              Comic Halftone Dots
            </button>
          )}
        </div>
      </aside>

      <section className="lg:col-span-8 bg-white border border-[#E4E4E7] rounded-xl overflow-hidden">
        <div className="px-5 sm:px-6 py-4 border-b border-[#E4E4E7] flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="text-sm font-semibold text-[#18181B]">
              Before / After Cartoon Comparison
            </h3>
            <p className="text-xs text-[#71717A] font-mono tabular-nums mt-0.5">
              {busy
                ? 'Stylizing artwork...'
                : result
                  ? `${result.width}×${result.height} px · PNG · ${formatBytes(result.blob.size)}`
                  : 'Upload or select a photo'}
            </p>
          </div>
          {result && (
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => triggerBlobDownload(result.blob, outName)}
                className="px-3.5 py-2 min-h-[40px] text-xs font-medium bg-[#2563EB] hover:bg-[#1D4ED8] text-white rounded-lg inline-flex items-center gap-1.5 cursor-pointer"
              >
                <Download className="w-3.5 h-3.5" />
                Download PNG
              </button>
              <button
                type="button"
                onClick={() => onSendTo3D(result.url, outName)}
                className="px-3 py-2 min-h-[40px] text-xs font-medium bg-[#F4F4F5] hover:bg-[#E4E4E7] text-[#18181B] rounded-lg inline-flex items-center gap-1.5 cursor-pointer"
              >
                <Box className="w-3.5 h-3.5" />
                3D Frame
              </button>
              <button
                type="button"
                onClick={() => onAddToPdf(result.url, outName)}
                className="px-3 py-2 min-h-[40px] text-xs font-medium bg-[#F4F4F5] hover:bg-[#E4E4E7] text-[#18181B] rounded-lg inline-flex items-center gap-1.5 cursor-pointer"
              >
                <FileText className="w-3.5 h-3.5" />
                PDF
              </button>
              <button
                type="button"
                onClick={() => onSendToResizer(result.url, outName)}
                className="px-3 py-2 min-h-[40px] text-xs font-medium bg-[#F4F4F5] hover:bg-[#E4E4E7] text-[#18181B] rounded-lg inline-flex items-center gap-1.5 cursor-pointer"
              >
                Resizer
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </div>
          )}
        </div>

        <div className="checker-grid p-4 sm:p-6 min-h-[440px] flex flex-col items-center justify-center gap-3">
          {effectiveUrl && result ? (
            <>
              <div
                ref={compareRef}
                onPointerDown={(e) => {
                  draggingSplitRef.current = true;
                  e.currentTarget.setPointerCapture(e.pointerId);
                  updateSplit(e.clientX);
                }}
                onPointerMove={(e) => {
                  if (draggingSplitRef.current) updateSplit(e.clientX);
                }}
                onPointerUp={() => {
                  draggingSplitRef.current = false;
                }}
                onPointerCancel={() => {
                  draggingSplitRef.current = false;
                }}
                className="relative inline-block overflow-hidden rounded-lg border border-[#E4E4E7] shadow-md select-none touch-none cursor-ew-resize max-w-full"
              >
                {/* Full cartoon result underneath */}
                <img
                  src={result.url}
                  alt="Cartoonized output"
                  referrerPolicy="no-referrer"
                  draggable={false}
                  className="block max-w-full max-h-[540px] w-auto h-auto pointer-events-none"
                />

                {/* Original clipped on left side */}
                <div
                  style={{ width: `${splitPct}%` }}
                  className="absolute inset-y-0 left-0 overflow-hidden pointer-events-none"
                >
                  <img
                    src={effectiveUrl}
                    alt="Original photo"
                    referrerPolicy="no-referrer"
                    draggable={false}
                    style={{
                      width: compareRef.current ? `${compareRef.current.clientWidth}px` : '100%',
                      maxWidth: 'none',
                      height: '100%',
                    }}
                    className="object-cover"
                  />
                </div>

                {/* Split divider handle */}
                <div
                  style={{ left: `${splitPct}%` }}
                  className="absolute inset-y-0 w-0.5 bg-white shadow pointer-events-none"
                >
                  <div className="w-7 h-7 -ml-3.5 rounded-full bg-white border border-[#D4D4D8] shadow flex items-center justify-center absolute top-1/2 -translate-y-1/2 text-[10px] font-bold text-[#18181B]">
                    ⇄
                  </div>
                </div>

                <span className="absolute top-2.5 left-2.5 px-2 py-0.5 text-[10px] font-semibold bg-[#18181B]/75 text-white rounded pointer-events-none">
                  Original
                </span>
                <span className="absolute top-2.5 right-2.5 px-2 py-0.5 text-[10px] font-semibold bg-[#2563EB]/90 text-white rounded pointer-events-none">
                  Cartoon
                </span>
              </div>
              <p className="text-[11px] text-[#71717A]">
                Drag the slider left or right to compare original vs. cartoonized artwork.
              </p>
            </>
          ) : (
            <p className="text-xs text-[#71717A]">Select a photo to preview cartoon conversion.</p>
          )}
        </div>
      </section>
    </div>
  );
};
