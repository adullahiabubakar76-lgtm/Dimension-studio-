import React, { useEffect, useRef, useState } from 'react';
import {
  ArrowRight,
  Download,
  EyeOff,
  FileText,
  RotateCcw,
  Trash2,
} from 'lucide-react';
import { SourceImageItem } from '../../types/studio';
import { formatBytes, loadImageElement } from '../../utils/imageResizer';
import {
  RedactRegion,
  renderBlurredImage,
  sanitizeFileSlug,
  triggerBlobDownload,
} from '../../utils/studioTools';

interface PrivacyBlurToolProps {
  sources: SourceImageItem[];
  activeSource: SourceImageItem | undefined;
  onSelectSource: (id: string) => void;
  onSendToResizer: (url: string, name: string) => void;
  onAddToPdf: (url: string, name: string) => void;
}

export const PrivacyBlurTool: React.FC<PrivacyBlurToolProps> = ({
  sources,
  activeSource,
  onSelectSource,
  onSendToResizer,
  onAddToPdf,
}) => {
  const [regions, setRegions] = useState<RedactRegion[]>([]);
  const [mode, setMode] = useState<'blur' | 'pixelate' | 'blackout'>('blur');
  const [strength, setStrength] = useState<number>(20);
  const [draftRect, setDraftRect] = useState<{ x: number; y: number; w: number; h: number } | null>(null);
  const [result, setResult] = useState<{
    blob: Blob;
    url: string;
    width: number;
    height: number;
  } | null>(null);

  const stageRef = useRef<HTMLDivElement>(null);
  const dragStartRef = useRef<{ x: number; y: number } | null>(null);

  // Reset regions when switching source image
  useEffect(() => {
    setRegions([]);
    setDraftRect(null);
  }, [activeSource?.id]);

  // Render preview live whenever regions or strength change
  useEffect(() => {
    if (!activeSource) return;
    let cancelled = false;
    let prevUrl = '';

    const run = async () => {
      try {
        const img = await loadImageElement(activeSource.url);
        if (cancelled) return;
        const res = await renderBlurredImage(img, regions, strength);
        if (cancelled) {
          URL.revokeObjectURL(res.url);
          return;
        }
        prevUrl = res.url;
        setResult(res);
      } catch {
        // Ignore transient image error
      }
    };

    run();
    return () => {
      cancelled = true;
      if (prevUrl) URL.revokeObjectURL(prevUrl);
    };
  }, [activeSource, regions, strength]);

  const toNormalized = (clientX: number, clientY: number) => {
    if (!stageRef.current) return { x: 0, y: 0 };
    const rect = stageRef.current.getBoundingClientRect();
    return {
      x: Math.max(0, Math.min(1, (clientX - rect.left) / rect.width)),
      y: Math.max(0, Math.min(1, (clientY - rect.top) / rect.height)),
    };
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    e.currentTarget.setPointerCapture(e.pointerId);
    const pt = toNormalized(e.clientX, e.clientY);
    dragStartRef.current = pt;
    setDraftRect({ x: pt.x, y: pt.y, w: 0, h: 0 });
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!dragStartRef.current) return;
    const pt = toNormalized(e.clientX, e.clientY);
    const x = Math.min(dragStartRef.current.x, pt.x);
    const y = Math.min(dragStartRef.current.y, pt.y);
    const w = Math.abs(pt.x - dragStartRef.current.x);
    const h = Math.abs(pt.y - dragStartRef.current.y);
    setDraftRect({ x, y, w, h });
  };

  const handlePointerUp = () => {
    if (draftRect && draftRect.w > 0.02 && draftRect.h > 0.02) {
      setRegions((prev) => [
        ...prev,
        {
          id: `r-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          ...draftRect,
          mode,
        },
      ]);
    }
    dragStartRef.current = null;
    setDraftRect(null);
  };

  const outName = `${sanitizeFileSlug(activeSource?.name || 'image', 'redacted')}-redacted.png`;

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
      <aside className="lg:col-span-4 bg-white border border-[#E4E4E7] rounded-xl p-5 space-y-5">
        <div>
          <h2 className="text-sm font-semibold text-[#18181B] inline-flex items-center gap-1.5">
            <EyeOff className="w-4 h-4 text-[#2563EB]" />
            Privacy Blur &amp; Redact
          </h2>
          <p className="text-xs text-[#71717A] mt-0.5 leading-relaxed">
            Drag rectangles over faces, license plates, ID numbers, or addresses to permanently obscure them before sharing.
          </p>
        </div>

        {sources.length > 0 && (
          <div>
            <label className="block text-xs font-medium text-[#3F3F46] mb-2">
              Select Photo
            </label>
            <div className="grid grid-cols-4 gap-2">
              {sources.map((src) => (
                <button
                  key={src.id}
                  type="button"
                  onClick={() => onSelectSource(src.id)}
                  className={`aspect-square rounded-lg overflow-hidden border cursor-pointer ${
                    src.id === activeSource?.id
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
            Mask Style
          </label>
          <div className="grid grid-cols-3 gap-1 p-1 bg-[#F4F4F5] rounded-lg">
            {(
              [
                { id: 'blur', label: 'Blur' },
                { id: 'pixelate', label: 'Pixelate' },
                { id: 'blackout', label: 'Blackout' },
              ] as const
            ).map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => setMode(opt.id)}
                className={`py-2 min-h-[36px] text-xs font-medium rounded-md cursor-pointer ${
                  mode === opt.id
                    ? 'bg-white text-[#18181B] shadow-xs'
                    : 'text-[#52525B]'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>

        {mode !== 'blackout' && (
          <div>
            <div className="flex justify-between text-xs text-[#3F3F46] mb-1">
              <span>Blur / Mosaic Strength</span>
              <span className="font-mono tabular-nums">{strength}</span>
            </div>
            <input
              type="range"
              min={6}
              max={42}
              value={strength}
              onChange={(e) => setStrength(parseInt(e.target.value, 10))}
              className="w-full accent-[#2563EB] cursor-pointer"
            />
          </div>
        )}

        <div className="pt-2 border-t border-[#F4F4F5] flex items-center gap-2">
          <button
            type="button"
            disabled={regions.length === 0}
            onClick={() => setRegions((prev) => prev.slice(0, -1))}
            className="flex-1 min-h-[40px] px-3 py-2 text-xs font-medium border border-[#E4E4E7] hover:bg-[#F4F4F5] rounded-lg inline-flex items-center justify-center gap-1.5 disabled:opacity-40 cursor-pointer"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            Undo ({regions.length})
          </button>
          <button
            type="button"
            disabled={regions.length === 0}
            onClick={() => setRegions([])}
            className="flex-1 min-h-[40px] px-3 py-2 text-xs font-medium border border-[#E4E4E7] hover:bg-[#FEE2E2] hover:text-[#991B1B] rounded-lg inline-flex items-center justify-center gap-1.5 disabled:opacity-40 cursor-pointer"
          >
            <Trash2 className="w-3.5 h-3.5" />
            Clear All
          </button>
        </div>

        <p className="text-[11px] text-[#71717A] leading-relaxed">
          Regions are permanently baked into the exported PNG pixels—hidden info cannot be recovered or unblurred.
        </p>
      </aside>

      <section className="lg:col-span-8 bg-white border border-[#E4E4E7] rounded-xl overflow-hidden">
        <div className="px-5 sm:px-6 py-4 border-b border-[#E4E4E7] flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="text-sm font-semibold text-[#18181B]">
              Drag Across Image to Mask Areas
            </h3>
            <p className="text-xs text-[#71717A] font-mono tabular-nums mt-0.5">
              {result
                ? `${regions.length} region(s) · ${result.width}×${result.height} px · ${formatBytes(result.blob.size)}`
                : 'Select a photo to begin'}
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
                onClick={() => onAddToPdf(result.url, outName)}
                className="px-3 py-2 min-h-[40px] text-xs font-medium bg-[#F4F4F5] hover:bg-[#E4E4E7] text-[#18181B] rounded-lg inline-flex items-center gap-1.5 cursor-pointer"
              >
                <FileText className="w-3.5 h-3.5" />
                Add to PDF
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

        <div className="checker-grid p-4 sm:p-6 min-h-[420px] flex items-center justify-center">
          {result && (
            <div
              ref={stageRef}
              onPointerDown={handlePointerDown}
              onPointerMove={handlePointerMove}
              onPointerUp={handlePointerUp}
              onPointerCancel={handlePointerUp}
              className="relative inline-block cursor-crosshair select-none touch-none shadow-md border border-[#E4E4E7]"
            >
              <img
                src={result.url}
                alt="Redacted preview"
                referrerPolicy="no-referrer"
                draggable={false}
                className="block max-w-full max-h-[540px] w-auto h-auto pointer-events-none"
              />
              {draftRect && (
                <div
                  style={{
                    left: `${draftRect.x * 100}%`,
                    top: `${draftRect.y * 100}%`,
                    width: `${draftRect.w * 100}%`,
                    height: `${draftRect.h * 100}%`,
                  }}
                  className="absolute border-2 border-[#2563EB] bg-[#2563EB]/20 pointer-events-none"
                />
              )}
            </div>
          )}
        </div>
      </section>
    </div>
  );
};
