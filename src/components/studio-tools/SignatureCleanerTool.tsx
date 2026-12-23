import React, { useEffect, useRef, useState } from 'react';
import { ArrowRight, Check, Download, FileText, PenLine, Upload } from 'lucide-react';
import { SourceImageItem } from '../../types/studio';
import { formatBytes, loadImageElement } from '../../utils/imageResizer';
import {
  convertHeicFileIfNeeded,
  renderCleanedSignature,
  sanitizeFileSlug,
  SignatureInkColor,
  triggerBlobDownload,
} from '../../utils/studioTools';

interface SignatureCleanerToolProps {
  sources: SourceImageItem[];
  activeSource: SourceImageItem | undefined;
  onSelectSource: (id: string) => void;
  onUploadFiles: (files: FileList | File[]) => void;
  onSendToResizer: (url: string, name: string) => void;
  onAddToPdf: (url: string, name: string) => void;
}

const KB_PRESETS: { label: string; value: number | null }[] = [
  { label: 'Full PNG', value: null },
  { label: '≤ 20 KB', value: 20 },
  { label: '≤ 50 KB', value: 50 },
  { label: '≤ 100 KB', value: 100 },
];

export const SignatureCleanerTool: React.FC<SignatureCleanerToolProps> = ({
  sources,
  activeSource,
  onSelectSource,
  onSendToResizer,
  onAddToPdf,
}) => {
  const [localSigUrl, setLocalSigUrl] = useState<string | null>(null);
  const [localSigName, setLocalSigName] = useState<string>('signature.jpg');
  const [threshold, setThreshold] = useState<number>(48);
  const [strength, setStrength] = useState<number>(62);
  const [inkColor, setInkColor] = useState<SignatureInkColor>('navy');
  const [transparent, setTransparent] = useState<boolean>(true);
  const [cropTight, setCropTight] = useState<boolean>(true);
  const [maxKb, setMaxKb] = useState<number | null>(null);
  const [result, setResult] = useState<{
    blob: Blob;
    url: string;
    width: number;
    height: number;
    format: 'image/png' | 'image/jpeg';
  } | null>(null);
  const [busy, setBusy] = useState(false);

  const fileRef = useRef<HTMLInputElement>(null);
  const localUrlRef = useRef<string | null>(null);

  const effectiveUrl = localSigUrl || activeSource?.url || '';
  const effectiveName = localSigUrl ? localSigName : activeSource?.name || 'signature';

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
        const outputFormat: 'image/png' | 'image/jpeg' =
          maxKb !== null && !transparent ? 'image/jpeg' : transparent ? 'image/png' : 'image/jpeg';

        const cleaned = await renderCleanedSignature(img, {
          threshold,
          strength,
          inkColor,
          transparent,
          cropTight,
          maxKb,
          outputFormat,
        });
        if (cancelled) {
          URL.revokeObjectURL(cleaned.url);
          return;
        }
        prevUrl = cleaned.url;
        setResult(cleaned);
      } catch {
        // Ignore transient image error
      } finally {
        if (!cancelled) setBusy(false);
      }
    };

    run();
    return () => {
      cancelled = true;
      if (prevUrl) URL.revokeObjectURL(prevUrl);
    };
  }, [effectiveUrl, threshold, strength, inkColor, transparent, cropTight, maxKb]);

  const handleUploadSignature = async (file: File) => {
    const ready = await convertHeicFileIfNeeded(file);
    if (localUrlRef.current) URL.revokeObjectURL(localUrlRef.current);
    const url = URL.createObjectURL(ready);
    localUrlRef.current = url;
    setLocalSigUrl(url);
    setLocalSigName(ready.name);
  };

  const ext = result?.format === 'image/png' ? 'png' : 'jpg';
  const outName = `${sanitizeFileSlug(effectiveName, 'signature')}-clean.${ext}`;

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
      <input
        ref={fileRef}
        type="file"
        accept="image/*,.heic,.heif"
        className="hidden"
        onChange={(e) => {
          const f = e.target.files?.[0];
          if (f) void handleUploadSignature(f);
          e.target.value = '';
        }}
      />

      <aside className="lg:col-span-4 bg-white border border-[#E4E4E7] rounded-xl p-5 space-y-5">
        <div>
          <h2 className="text-sm font-semibold text-[#18181B] inline-flex items-center gap-1.5">
            <PenLine className="w-4 h-4 text-[#2563EB]" />
            Signature Cleaner &amp; KB Resizer
          </h2>
          <p className="text-xs text-[#71717A] mt-0.5 leading-relaxed">
            Remove gray paper shadows, make signatures transparent PNG or crisp white JPG, and hit exact portal KB limits.
          </p>
        </div>

        <button
          type="button"
          onClick={() => fileRef.current?.click()}
          className="w-full min-h-[42px] px-3 py-2 text-xs font-medium bg-[#18181B] hover:bg-[#27272A] text-white rounded-lg inline-flex items-center justify-center gap-1.5 cursor-pointer"
        >
          <Upload className="w-3.5 h-3.5" />
          Upload Signature Photo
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
                    setLocalSigUrl(null);
                    onSelectSource(src.id);
                  }}
                  className={`aspect-square rounded-lg overflow-hidden border cursor-pointer ${
                    !localSigUrl && src.id === activeSource?.id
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
            Ink Color
          </label>
          <div className="grid grid-cols-3 gap-1 p-1 bg-[#F4F4F5] rounded-lg">
            {(
              [
                { id: 'navy', label: 'Navy' },
                { id: 'black', label: 'Black' },
                { id: 'original', label: 'Original' },
              ] as const
            ).map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => setInkColor(opt.id)}
                className={`py-2 min-h-[36px] text-xs font-medium rounded-md cursor-pointer ${
                  inkColor === opt.id
                    ? 'bg-white text-[#18181B] shadow-xs'
                    : 'text-[#52525B] hover:text-[#18181B]'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>

        <div>
          <label className="block text-xs font-medium text-[#3F3F46] mb-2">
            Portal File Size Limit
          </label>
          <div className="grid grid-cols-2 gap-1.5">
            {KB_PRESETS.map((preset) => (
              <button
                key={preset.label}
                type="button"
                onClick={() => {
                  setMaxKb(preset.value);
                  if (preset.value !== null) setTransparent(false);
                }}
                className={`px-2.5 py-2 min-h-[38px] text-xs font-medium rounded-lg border cursor-pointer ${
                  maxKb === preset.value
                    ? 'border-[#2563EB] bg-[#2563EB]/5 text-[#18181B]'
                    : 'border-[#E4E4E7] text-[#52525B] hover:border-[#A1A1AA]'
                }`}
              >
                {preset.label}
              </button>
            ))}
          </div>
        </div>

        <div className="space-y-3">
          <div>
            <div className="flex justify-between text-xs text-[#3F3F46] mb-1">
              <span>Paper Cleanup Threshold</span>
              <span className="font-mono tabular-nums">{threshold}</span>
            </div>
            <input
              type="range"
              min={10}
              max={92}
              value={threshold}
              onChange={(e) => setThreshold(parseInt(e.target.value, 10))}
              className="w-full accent-[#2563EB] cursor-pointer"
            />
          </div>

          <div>
            <div className="flex justify-between text-xs text-[#3F3F46] mb-1">
              <span>Ink Darkness Boost</span>
              <span className="font-mono tabular-nums">{strength}</span>
            </div>
            <input
              type="range"
              min={10}
              max={95}
              value={strength}
              onChange={(e) => setStrength(parseInt(e.target.value, 10))}
              className="w-full accent-[#2563EB] cursor-pointer"
            />
          </div>
        </div>

        <div className="pt-2 border-t border-[#F4F4F5] space-y-2.5">
          {[
            {
              label: 'Transparent PNG Background',
              checked: transparent,
              toggle: () => {
                setTransparent((v) => {
                  const next = !v;
                  if (next) setMaxKb(null);
                  return next;
                });
              },
            },
            {
              label: 'Auto-Crop Excess Margins',
              checked: cropTight,
              toggle: () => setCropTight((v) => !v),
            },
          ].map((opt) => (
            <button
              key={opt.label}
              type="button"
              onClick={opt.toggle}
              className="flex items-center gap-2.5 text-xs font-medium text-[#3F3F46] w-full text-left cursor-pointer min-h-[36px]"
            >
              <span
                className={`w-4 h-4 rounded border flex items-center justify-center shrink-0 ${
                  opt.checked
                    ? 'bg-[#2563EB] border-[#2563EB] text-white'
                    : 'border-[#D4D4D8]'
                }`}
              >
                {opt.checked && <Check className="w-3 h-3 stroke-[2.5]" />}
              </span>
              {opt.label}
            </button>
          ))}
        </div>
      </aside>

      <section className="lg:col-span-8 bg-white border border-[#E4E4E7] rounded-xl overflow-hidden">
        <div className="px-5 sm:px-6 py-4 border-b border-[#E4E4E7] flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="text-sm font-semibold text-[#18181B]">
              Cleaned Signature Preview
            </h3>
            <p className="text-xs text-[#71717A] font-mono tabular-nums mt-0.5">
              {result
                ? `${result.width}×${result.height} px · ${ext.toUpperCase()} · ${formatBytes(result.blob.size)}${
                    maxKb ? ` (target ≤ ${maxKb} KB)` : ''
                  }`
                : busy
                  ? 'Cleaning paper background...'
                  : 'Upload a photo of your signature on white paper'}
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
        <div className="checker-grid p-6 min-h-[420px] flex items-center justify-center">
          {result && (
            <img
              src={result.url}
              alt="Cleaned signature preview"
              referrerPolicy="no-referrer"
              className="max-w-full max-h-[460px] object-contain border border-[#E4E4E7]/80 shadow-xs"
            />
          )}
        </div>
      </section>
    </div>
  );
};
