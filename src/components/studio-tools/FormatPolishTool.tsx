import React, { useEffect, useRef, useState } from 'react';
import {
  ArrowRight,
  Check,
  Download,
  FlipHorizontal,
  FlipVertical,
  RefreshCw,
  RotateCw,
  Sliders,
  Upload,
} from 'lucide-react';
import { SourceImageItem } from '../../types/studio';
import { formatBytes, loadImageElement } from '../../utils/imageResizer';
import {
  convertHeicFileIfNeeded,
  renderPolishedConvertedImage,
  sanitizeFileSlug,
  triggerBlobDownload,
} from '../../utils/studioTools';

interface FormatPolishToolProps {
  sources: SourceImageItem[];
  activeSource: SourceImageItem | undefined;
  onSelectSource: (id: string) => void;
  onSendToResizer: (url: string, name: string) => void;
}

export const FormatPolishTool: React.FC<FormatPolishToolProps> = ({
  sources,
  activeSource,
  onSelectSource,
  onSendToResizer,
}) => {
  const [localUrl, setLocalUrl] = useState<string | null>(null);
  const [localName, setLocalName] = useState<string>('image.jpg');
  const [rotateDeg, setRotateDeg] = useState<0 | 90 | 180 | 270>(0);
  const [flipH, setFlipH] = useState(false);
  const [flipV, setFlipV] = useState(false);
  const [circleCrop, setCircleCrop] = useState(false);
  const [brightness, setBrightness] = useState(100);
  const [contrast, setContrast] = useState(100);
  const [grayscale, setGrayscale] = useState(false);
  const [format, setFormat] = useState<'image/webp' | 'image/jpeg' | 'image/png'>('image/webp');
  const [quality, setQuality] = useState(0.9);
  const [maxKb, setMaxKb] = useState<number | null>(null);
  const [result, setResult] = useState<{
    blob: Blob;
    url: string;
    width: number;
    height: number;
    format: 'image/webp' | 'image/jpeg' | 'image/png';
  } | null>(null);
  const [convertingHeic, setConvertingHeic] = useState(false);

  const fileRef = useRef<HTMLInputElement>(null);
  const localUrlRef = useRef<string | null>(null);

  const effectiveUrl = localUrl || activeSource?.url || '';
  const effectiveName = localUrl ? localName : activeSource?.name || 'image';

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
      try {
        const img = await loadImageElement(effectiveUrl);
        if (cancelled) return;
        const res = await renderPolishedConvertedImage(img, {
          rotateDeg,
          flipH,
          flipV,
          circleCrop,
          brightness,
          contrast,
          grayscale,
          format,
          quality,
          maxKb,
        });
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
  }, [effectiveUrl, rotateDeg, flipH, flipV, circleCrop, brightness, contrast, grayscale, format, quality, maxKb]);

  const handleUpload = async (file: File) => {
    setConvertingHeic(true);
    try {
      const ready = await convertHeicFileIfNeeded(file);
      if (localUrlRef.current) URL.revokeObjectURL(localUrlRef.current);
      const url = URL.createObjectURL(ready);
      localUrlRef.current = url;
      setLocalUrl(url);
      setLocalName(ready.name);
    } finally {
      setConvertingHeic(false);
    }
  };

  const handleReset = () => {
    setRotateDeg(0);
    setFlipH(false);
    setFlipV(false);
    setCircleCrop(false);
    setBrightness(100);
    setContrast(100);
    setGrayscale(false);
    setMaxKb(null);
  };

  const ext =
    result?.format === 'image/png'
      ? 'png'
      : result?.format === 'image/jpeg'
        ? 'jpg'
        : 'webp';
  const outName = `${sanitizeFileSlug(effectiveName, 'converted')}.${ext}`;

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
      <input
        ref={fileRef}
        type="file"
        accept="image/*,.heic,.heif,.avif,.webp"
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
            <Sliders className="w-4 h-4 text-[#2563EB]" />
            Convert, Rotate &amp; Polish
          </h2>
          <p className="text-xs text-[#71717A] mt-0.5 leading-relaxed">
            Convert iPhone HEIC, WebP, PNG, or JPG locally. Rotate, flip, create circle avatars, and tune lighting in seconds.
          </p>
        </div>

        <button
          type="button"
          onClick={() => fileRef.current?.click()}
          className="w-full min-h-[42px] px-3 py-2 text-xs font-medium bg-[#18181B] hover:bg-[#27272A] text-white rounded-lg inline-flex items-center justify-center gap-1.5 cursor-pointer"
        >
          <Upload className="w-3.5 h-3.5" />
          {convertingHeic ? 'Converting HEIC...' : 'Open HEIC / AVIF / WebP / Photo'}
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

        {/* Quick Transform */}
        <div>
          <label className="block text-xs font-medium text-[#3F3F46] mb-2">
            Rotate &amp; Flip
          </label>
          <div className="grid grid-cols-3 gap-2">
            <button
              type="button"
              onClick={() => setRotateDeg((d) => (((d + 90) % 360) as 0 | 90 | 180 | 270))}
              className="min-h-[40px] px-2 py-2 text-xs font-medium border border-[#E4E4E7] hover:bg-[#F4F4F5] rounded-lg inline-flex items-center justify-center gap-1 cursor-pointer"
            >
              <RotateCw className="w-3.5 h-3.5" />
              {rotateDeg}°
            </button>
            <button
              type="button"
              onClick={() => setFlipH((v) => !v)}
              className={`min-h-[40px] px-2 py-2 text-xs font-medium border rounded-lg inline-flex items-center justify-center gap-1 cursor-pointer ${
                flipH ? 'border-[#2563EB] bg-[#2563EB]/5 text-[#18181B]' : 'border-[#E4E4E7] hover:bg-[#F4F4F5]'
              }`}
            >
              <FlipHorizontal className="w-3.5 h-3.5" />
              Flip H
            </button>
            <button
              type="button"
              onClick={() => setFlipV((v) => !v)}
              className={`min-h-[40px] px-2 py-2 text-xs font-medium border rounded-lg inline-flex items-center justify-center gap-1 cursor-pointer ${
                flipV ? 'border-[#2563EB] bg-[#2563EB]/5 text-[#18181B]' : 'border-[#E4E4E7] hover:bg-[#F4F4F5]'
              }`}
            >
              <FlipVertical className="w-3.5 h-3.5" />
              Flip V
            </button>
          </div>
        </div>

        {/* Output Format */}
        <div>
          <label className="block text-xs font-medium text-[#3F3F46] mb-2">
            Output Format
          </label>
          <div className="grid grid-cols-3 gap-1 p-1 bg-[#F4F4F5] rounded-lg">
            {(
              [
                { id: 'image/webp', label: 'WebP' },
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

        {/* Lighting Sliders */}
        <div className="space-y-3">
          <div>
            <div className="flex justify-between text-xs text-[#3F3F46] mb-1">
              <span>Brightness</span>
              <span className="font-mono tabular-nums">{brightness}%</span>
            </div>
            <input
              type="range"
              min={60}
              max={150}
              value={brightness}
              onChange={(e) => setBrightness(parseInt(e.target.value, 10))}
              className="w-full accent-[#2563EB] cursor-pointer"
            />
          </div>
          <div>
            <div className="flex justify-between text-xs text-[#3F3F46] mb-1">
              <span>Contrast</span>
              <span className="font-mono tabular-nums">{contrast}%</span>
            </div>
            <input
              type="range"
              min={60}
              max={160}
              value={contrast}
              onChange={(e) => setContrast(parseInt(e.target.value, 10))}
              className="w-full accent-[#2563EB] cursor-pointer"
            />
          </div>
          {format !== 'image/png' && (
            <div>
              <div className="flex justify-between text-xs text-[#3F3F46] mb-1">
                <span>Quality</span>
                <span className="font-mono tabular-nums">{Math.round(quality * 100)}%</span>
              </div>
              <input
                type="range"
                min={0.4}
                max={0.98}
                step={0.02}
                value={quality}
                onChange={(e) => setQuality(parseFloat(e.target.value))}
                className="w-full accent-[#2563EB] cursor-pointer"
              />
            </div>
          )}
        </div>

        {/* Toggles */}
        <div className="pt-2 border-t border-[#F4F4F5] space-y-2">
          {[
            {
              label: 'Circle Avatar Crop (PNG / WebP)',
              checked: circleCrop,
              toggle: () => setCircleCrop((v) => !v),
            },
            {
              label: 'Black & White Document Mode',
              checked: grayscale,
              toggle: () => setGrayscale((v) => !v),
            },
          ].map((opt) => (
            <button
              key={opt.label}
              type="button"
              onClick={opt.toggle}
              className="flex items-center gap-2.5 text-xs font-medium text-[#3F3F46] w-full text-left cursor-pointer min-h-[34px]"
            >
              <span
                className={`w-4 h-4 rounded border flex items-center justify-center shrink-0 ${
                  opt.checked ? 'bg-[#2563EB] border-[#2563EB] text-white' : 'border-[#D4D4D8]'
                }`}
              >
                {opt.checked && <Check className="w-3 h-3 stroke-[2.5]" />}
              </span>
              {opt.label}
            </button>
          ))}

          <div className="flex items-center justify-between pt-2">
            <div className="flex flex-wrap gap-1.5">
              {[null, 50, 100, 250].map((kb) => (
                <button
                  key={kb ?? 'auto'}
                  type="button"
                  onClick={() => {
                    setMaxKb(kb);
                    if (kb !== null && format === 'image/png') setFormat('image/jpeg');
                  }}
                  className={`px-2 py-1 text-[11px] font-mono rounded border cursor-pointer ${
                    maxKb === kb
                      ? 'border-[#2563EB] bg-[#2563EB]/5 text-[#18181B]'
                      : 'border-[#E4E4E7] text-[#52525B]'
                  }`}
                >
                  {kb ? `≤${kb}KB` : 'Auto'}
                </button>
              ))}
            </div>
            <button
              type="button"
              onClick={handleReset}
              className="text-[11px] font-medium text-[#71717A] hover:text-[#18181B] inline-flex items-center gap-1 cursor-pointer"
            >
              <RefreshCw className="w-3 h-3" />
              Reset
            </button>
          </div>
        </div>
      </aside>

      <section className="lg:col-span-8 bg-white border border-[#E4E4E7] rounded-xl overflow-hidden">
        <div className="px-5 sm:px-6 py-4 border-b border-[#E4E4E7] flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="text-sm font-semibold text-[#18181B]">
              Converted Output Preview
            </h3>
            <p className="text-xs text-[#71717A] font-mono tabular-nums mt-0.5">
              {result
                ? `${result.width}×${result.height} px · ${ext.toUpperCase()} · ${formatBytes(result.blob.size)}`
                : 'Preparing image...'}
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
                Download {ext.toUpperCase()}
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
        <div className="checker-grid p-6 min-h-[420px] flex items-center justify-center">
          {result && (
            <img
              src={result.url}
              alt="Converted output preview"
              referrerPolicy="no-referrer"
              className="max-w-full max-h-[520px] object-contain shadow-md"
            />
          )}
        </div>
      </section>
    </div>
  );
};
