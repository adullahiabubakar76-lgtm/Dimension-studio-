import React, { useEffect, useState } from 'react';
import { Download, LayoutGrid } from 'lucide-react';
import { SourceImageItem } from '../../types/studio';
import { formatBytes, loadImageElement } from '../../utils/imageResizer';
import {
  downloadGridSlicesZip,
  GridSliceResult,
  sliceImageGrid,
  triggerBlobDownload,
} from '../../utils/studioTools';

interface GridSplitterToolProps {
  sources: SourceImageItem[];
  activeSource: SourceImageItem | undefined;
  onSelectSource: (id: string) => void;
}

const SPLIT_PRESETS: { id: string; label: string; cols: number; rows: number; hint: string }[] = [
  { id: 'c2', label: 'Carousel ×2', cols: 2, rows: 1, hint: 'Seamless 2-slide swipe' },
  { id: 'c3', label: 'Carousel ×3', cols: 3, rows: 1, hint: 'Wide panorama swipe' },
  { id: 'c4', label: 'Carousel ×4', cols: 4, rows: 1, hint: '4-part story strip' },
  { id: 'c5', label: 'Carousel ×5', cols: 5, rows: 1, hint: '5-slide panoramic carousel' },
  { id: 'g2x2', label: '2×2 Grid', cols: 2, rows: 2, hint: '4 square/tile cuts' },
  { id: 'g3x2', label: '3×2 Grid', cols: 3, rows: 2, hint: '6 profile grid tiles' },
  { id: 'g3x3', label: '3×3 Grid', cols: 3, rows: 3, hint: '9-tile Instagram wall' },
];

export const GridSplitterTool: React.FC<GridSplitterToolProps> = ({
  sources,
  activeSource,
  onSelectSource,
}) => {
  const [presetId, setPresetId] = useState<string>('g3x3');
  const [format, setFormat] = useState<'image/jpeg' | 'image/png'>('image/jpeg');
  const [slices, setSlices] = useState<GridSliceResult[]>([]);
  const [busy, setBusy] = useState(false);

  const preset = SPLIT_PRESETS.find((p) => p.id === presetId) ?? SPLIT_PRESETS[0];

  useEffect(() => {
    if (!activeSource) return;
    let cancelled = false;
    let created: GridSliceResult[] = [];

    const run = async () => {
      setBusy(true);
      try {
        const img = await loadImageElement(activeSource.url);
        if (cancelled) return;
        const nextSlices = await sliceImageGrid(img, preset.cols, preset.rows, format, 0.92);
        if (cancelled) {
          nextSlices.forEach((s) => URL.revokeObjectURL(s.url));
          return;
        }
        created = nextSlices;
        setSlices(nextSlices);
      } catch {
        // Ignore transient image error
      } finally {
        if (!cancelled) setBusy(false);
      }
    };

    run();
    return () => {
      cancelled = true;
      created.forEach((s) => URL.revokeObjectURL(s.url));
    };
  }, [activeSource, preset.cols, preset.rows, format]);

  const ext: 'jpg' | 'png' = format === 'image/png' ? 'png' : 'jpg';

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
      <aside className="lg:col-span-4 bg-white border border-[#E4E4E7] rounded-xl p-5 space-y-5">
        <div>
          <h2 className="text-sm font-semibold text-[#18181B] inline-flex items-center gap-1.5">
            <LayoutGrid className="w-4 h-4 text-[#2563EB]" />
            Carousel &amp; Grid Splitter
          </h2>
          <p className="text-xs text-[#71717A] mt-0.5 leading-relaxed">
            Slice wide panoramas into seamless Instagram carousel slides or split one shot into a 3×3 profile grid.
          </p>
        </div>

        {sources.length > 0 && (
          <div>
            <label className="block text-xs font-medium text-[#3F3F46] mb-2">
              Select Source Image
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
            Split Layout
          </label>
          <div className="space-y-1.5">
            {SPLIT_PRESETS.map((p) => (
              <button
                key={p.id}
                type="button"
                onClick={() => setPresetId(p.id)}
                className={`w-full px-3 py-2 min-h-[42px] rounded-lg border text-left flex items-center justify-between cursor-pointer ${
                  p.id === presetId
                    ? 'border-[#2563EB] bg-[#2563EB]/5'
                    : 'border-[#E4E4E7] hover:border-[#A1A1AA]'
                }`}
              >
                <div>
                  <div className="text-xs font-semibold text-[#18181B]">{p.label}</div>
                  <div className="text-[11px] text-[#71717A]">{p.hint}</div>
                </div>
                <span className="text-[11px] font-mono text-[#52525B]">
                  {p.cols}×{p.rows}
                </span>
              </button>
            ))}
          </div>
        </div>

        <div>
          <label className="block text-xs font-medium text-[#3F3F46] mb-2">
            Export Format
          </label>
          <div className="grid grid-cols-2 gap-1 p-1 bg-[#F4F4F5] rounded-lg">
            {(
              [
                { id: 'image/jpeg', label: 'JPG' },
                { id: 'image/png', label: 'PNG' },
              ] as const
            ).map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => setFormat(opt.id)}
                className={`py-2 min-h-[36px] text-xs font-medium rounded-md cursor-pointer ${
                  format === opt.id ? 'bg-white text-[#18181B] shadow-xs' : 'text-[#52525B]'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>

        <button
          type="button"
          disabled={slices.length === 0 || busy}
          onClick={() => void downloadGridSlicesZip(slices, activeSource?.name || 'split', ext)}
          className="w-full min-h-[44px] px-4 py-2.5 text-xs font-semibold bg-[#2563EB] hover:bg-[#1D4ED8] text-white rounded-lg inline-flex items-center justify-center gap-1.5 disabled:opacity-50 cursor-pointer"
        >
          <Download className="w-4 h-4" />
          Download All {slices.length} Slices (.zip)
        </button>
      </aside>

      <section className="lg:col-span-8 bg-white border border-[#E4E4E7] rounded-xl overflow-hidden">
        <div className="px-5 sm:px-6 py-4 border-b border-[#E4E4E7] flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="text-sm font-semibold text-[#18181B]">
              {preset.label} Slice Preview
            </h3>
            <p className="text-xs text-[#71717A] font-mono tabular-nums mt-0.5">
              {slices[0]
                ? `${slices.length} tiles · ${slices[0].width}×${slices[0].height} px each · ${ext.toUpperCase()}`
                : 'Slicing image...'}
            </p>
          </div>
        </div>

        <div className="p-5 sm:p-6">
          <div
            className="grid gap-1.5 bg-[#F4F4F5] p-2 rounded-xl border border-[#E4E4E7]"
            style={{ gridTemplateColumns: `repeat(${preset.cols}, minmax(0, 1fr))` }}
          >
            {slices.map((slice) => (
              <button
                key={slice.index}
                type="button"
                onClick={() =>
                  triggerBlobDownload(slice.blob, `part-${String(slice.index).padStart(2, '0')}.${ext}`)
                }
                title={`Click to download tile #${slice.index} (${formatBytes(slice.blob.size)})`}
                className="group relative overflow-hidden bg-white cursor-pointer"
              >
                <img
                  src={slice.url}
                  alt={slice.label}
                  referrerPolicy="no-referrer"
                  className="w-full h-auto block"
                />
                <span className="absolute top-1.5 left-1.5 px-1.5 py-0.5 text-[10px] font-mono font-semibold bg-[#18181B]/80 text-white rounded">
                  #{slice.index}
                </span>
                <span className="absolute inset-0 bg-[#18181B]/45 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center text-white text-[11px] font-medium">
                  Save #{slice.index}
                </span>
              </button>
            ))}
          </div>
          <p className="text-[11px] text-[#71717A] mt-3">
            Click any numbered tile to save it individually, or use the ZIP button for all tiles in exact order.
          </p>
        </div>
      </section>
    </div>
  );
};
