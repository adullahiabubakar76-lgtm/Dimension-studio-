import React, { useEffect, useRef, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  Download,
  FileText,
  Plus,
  Trash2,
  Upload,
} from 'lucide-react';
import { SourceImageItem } from '../../types/studio';
import { formatBytes } from '../../utils/imageResizer';
import {
  convertHeicFileIfNeeded,
  generateImagesPdf,
  sanitizeFileSlug,
  triggerBlobDownload,
} from '../../utils/studioTools';

export interface PdfQueueItem {
  id: string;
  name: string;
  url: string;
  isLocalObjectUrl?: boolean;
}

interface ImageToPdfToolProps {
  sources: SourceImageItem[];
  pdfItems: PdfQueueItem[];
  onSetPdfItems: React.Dispatch<React.SetStateAction<PdfQueueItem[]>>;
}

export const ImageToPdfTool: React.FC<ImageToPdfToolProps> = ({
  sources,
  pdfItems,
  onSetPdfItems,
}) => {
  const [pageSize, setPageSize] = useState<'a4' | 'letter' | 'fit'>('a4');
  const [orientation, setOrientation] = useState<'auto' | 'portrait' | 'landscape'>('auto');
  const [marginMm, setMarginMm] = useState<number>(10);
  const [quality, setQuality] = useState<number>(0.85);
  const [title, setTitle] = useState<string>('Dimension Studio Document');
  const [generating, setGenerating] = useState<boolean>(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [lastPdf, setLastPdf] = useState<{
    pageCount: number;
    byteSize: number;
    filename: string;
  } | null>(null);

  const fileRef = useRef<HTMLInputElement>(null);

  // Seed PDF queue with active studio photos on first visit if empty
  useEffect(() => {
    if (pdfItems.length === 0 && sources.length > 0) {
      onSetPdfItems(
        sources.slice(0, 3).map((s) => ({
          id: `seed-${s.id}`,
          name: s.name,
          url: s.url,
        }))
      );
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleUploadPages = async (fileList: FileList) => {
    const rawFiles = Array.from(fileList);
    const added: PdfQueueItem[] = [];
    for (const file of rawFiles) {
      const ready = await convertHeicFileIfNeeded(file);
      if (!ready.type.startsWith('image/')) continue;
      added.push({
        id: `pdf-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        name: ready.name,
        url: URL.createObjectURL(ready),
        isLocalObjectUrl: true,
      });
    }
    if (added.length > 0) {
      onSetPdfItems((prev) => [...prev, ...added]);
    }
  };

  const handleAddFromQueue = (src: SourceImageItem) => {
    onSetPdfItems((prev) => [
      ...prev,
      {
        id: `q-${src.id}-${Date.now()}`,
        name: src.name,
        url: src.url,
      },
    ]);
  };

  const moveItem = (index: number, delta: -1 | 1) => {
    onSetPdfItems((prev) => {
      const target = index + delta;
      if (target < 0 || target >= prev.length) return prev;
      const copy = [...prev];
      const [item] = copy.splice(index, 1);
      copy.splice(target, 0, item);
      return copy;
    });
  };

  const removeItem = (id: string) => {
    onSetPdfItems((prev) => {
      const found = prev.find((i) => i.id === id);
      if (found?.isLocalObjectUrl) URL.revokeObjectURL(found.url);
      return prev.filter((i) => i.id !== id);
    });
  };

  const handleBuildPdf = async () => {
    if (pdfItems.length === 0) return;
    setGenerating(true);
    setErrorMsg(null);
    try {
      const res = await generateImagesPdf(pdfItems, {
        pageSize,
        orientation,
        marginMm,
        quality,
        title,
      });
      const filename = `${sanitizeFileSlug(title, 'documents')}.pdf`;
      triggerBlobDownload(res.blob, filename);
      setTimeout(() => URL.revokeObjectURL(res.url), 1500);
      setLastPdf({
        pageCount: res.pageCount,
        byteSize: res.byteSize,
        filename,
      });
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Could not build PDF.');
    } finally {
      setGenerating(false);
    }
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
      <input
        ref={fileRef}
        type="file"
        accept="image/*,.heic,.heif"
        multiple
        className="hidden"
        onChange={(e) => {
          if (e.target.files && e.target.files.length > 0) {
            void handleUploadPages(e.target.files);
          }
          e.target.value = '';
        }}
      />

      <aside className="lg:col-span-4 bg-white border border-[#E4E4E7] rounded-xl p-5 space-y-5">
        <div>
          <h2 className="text-sm font-semibold text-[#18181B] inline-flex items-center gap-1.5">
            <FileText className="w-4 h-4 text-[#2563EB]" />
            Multi-Photo Image to PDF
          </h2>
          <p className="text-xs text-[#71717A] mt-0.5 leading-relaxed">
            Combine receipts, IDs, scans, or studio photos into a single print-ready PDF directly in your browser.
          </p>
        </div>

        <button
          type="button"
          onClick={() => fileRef.current?.click()}
          className="w-full min-h-[42px] px-3 py-2 text-xs font-medium bg-[#18181B] hover:bg-[#27272A] text-white rounded-lg inline-flex items-center justify-center gap-1.5 cursor-pointer"
        >
          <Upload className="w-3.5 h-3.5" />
          Add Images / Scans (HEIC Supported)
        </button>

        <div>
          <label className="block text-xs font-medium text-[#3F3F46] mb-1.5">
            PDF Title / Filename
          </label>
          <input
            type="text"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="Application Documents"
            className="w-full px-3 py-2 text-xs border border-[#E4E4E7] rounded-lg bg-[#FAFAFA] focus:bg-white focus:outline-none focus:border-[#2563EB]"
          />
        </div>

        <div>
          <label className="block text-xs font-medium text-[#3F3F46] mb-2">
            Page Size
          </label>
          <div className="grid grid-cols-3 gap-1 p-1 bg-[#F4F4F5] rounded-lg">
            {(
              [
                { id: 'a4', label: 'A4' },
                { id: 'letter', label: 'Letter' },
                { id: 'fit', label: 'Fit Image' },
              ] as const
            ).map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => setPageSize(opt.id)}
                className={`py-2 min-h-[36px] text-xs font-medium rounded-md cursor-pointer ${
                  pageSize === opt.id
                    ? 'bg-white text-[#18181B] shadow-xs'
                    : 'text-[#52525B]'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>

        {pageSize !== 'fit' && (
          <div>
            <label className="block text-xs font-medium text-[#3F3F46] mb-2">
              Orientation
            </label>
            <div className="grid grid-cols-3 gap-1 p-1 bg-[#F4F4F5] rounded-lg">
              {(['auto', 'portrait', 'landscape'] as const).map((ori) => (
                <button
                  key={ori}
                  type="button"
                  onClick={() => setOrientation(ori)}
                  className={`py-2 min-h-[36px] text-xs font-medium rounded-md capitalize cursor-pointer ${
                    orientation === ori
                      ? 'bg-white text-[#18181B] shadow-xs'
                      : 'text-[#52525B]'
                  }`}
                >
                  {ori}
                </button>
              ))}
            </div>
          </div>
        )}

        <div className="space-y-3">
          {pageSize !== 'fit' && (
            <div>
              <div className="flex justify-between text-xs text-[#3F3F46] mb-1">
                <span>Page Margin</span>
                <span className="font-mono tabular-nums">{marginMm} mm</span>
              </div>
              <input
                type="range"
                min={0}
                max={25}
                value={marginMm}
                onChange={(e) => setMarginMm(parseInt(e.target.value, 10))}
                className="w-full accent-[#2563EB] cursor-pointer"
              />
            </div>
          )}

          <div>
            <div className="flex justify-between text-xs text-[#3F3F46] mb-1">
              <span>Image Compression Quality</span>
              <span className="font-mono tabular-nums">{Math.round(quality * 100)}%</span>
            </div>
            <input
              type="range"
              min={0.5}
              max={0.95}
              step={0.05}
              value={quality}
              onChange={(e) => setQuality(parseFloat(e.target.value))}
              className="w-full accent-[#2563EB] cursor-pointer"
            />
          </div>
        </div>

        <button
          type="button"
          disabled={generating || pdfItems.length === 0}
          onClick={() => void handleBuildPdf()}
          className="w-full min-h-[44px] px-4 py-2.5 text-xs font-semibold bg-[#2563EB] hover:bg-[#1D4ED8] text-white rounded-lg inline-flex items-center justify-center gap-1.5 disabled:opacity-50 cursor-pointer"
        >
          <Download className="w-4 h-4" />
          {generating
            ? 'Generating PDF...'
            : `Download ${pdfItems.length}-Page PDF`}
        </button>

        {errorMsg && (
          <p className="text-xs text-[#991B1B]">{errorMsg}</p>
        )}
        {lastPdf && (
          <p className="text-xs text-[#166534] font-mono">
            Exported {lastPdf.filename} · {lastPdf.pageCount} page(s) · {formatBytes(lastPdf.byteSize)}
          </p>
        )}
      </aside>

      <section className="lg:col-span-8 bg-white border border-[#E4E4E7] rounded-xl overflow-hidden">
        <div className="px-5 sm:px-6 py-4 border-b border-[#E4E4E7] flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="text-sm font-semibold text-[#18181B]">
              PDF Page Order ({pdfItems.length})
            </h3>
            <p className="text-xs text-[#71717A] mt-0.5">
              Reorder or remove pages before exporting. Outputs from Signature or Privacy Blur can be sent straight here.
            </p>
          </div>
          {pdfItems.length > 0 && (
            <button
              type="button"
              onClick={() => onSetPdfItems([])}
              className="text-xs font-medium text-[#71717A] hover:text-[#991B1B] cursor-pointer"
            >
              Clear All
            </button>
          )}
        </div>

        <div className="p-5 sm:p-6 space-y-5">
          {pdfItems.length === 0 ? (
            <div className="border border-dashed border-[#D4D4D8] rounded-xl p-10 text-center space-y-2">
              <p className="text-sm font-medium text-[#18181B]">No pages added yet</p>
              <p className="text-xs text-[#71717A]">
                Upload images above or click any photo from your Studio Queue below.
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
              {pdfItems.map((item, idx) => (
                <div
                  key={item.id}
                  className="border border-[#E4E4E7] rounded-xl overflow-hidden bg-[#FAFAFA] flex flex-col"
                >
                  <div className="aspect-[4/3] bg-white border-b border-[#E4E4E7] flex items-center justify-center p-2 relative">
                    <span className="absolute top-2 left-2 px-1.5 py-0.5 text-[10px] font-mono font-semibold bg-[#18181B] text-white rounded">
                      P{idx + 1}
                    </span>
                    <img
                      src={item.url}
                      alt={item.name}
                      referrerPolicy="no-referrer"
                      className="max-w-full max-h-full object-contain"
                    />
                  </div>
                  <div className="p-2.5 flex items-center justify-between gap-2">
                    <span className="text-[11px] font-medium text-[#3F3F46] truncate">
                      {item.name}
                    </span>
                    <div className="flex items-center gap-0.5 shrink-0">
                      <button
                        type="button"
                        disabled={idx === 0}
                        onClick={() => moveItem(idx, -1)}
                        aria-label="Move page up"
                        className="p-1.5 rounded hover:bg-[#E4E4E7] disabled:opacity-30 cursor-pointer"
                      >
                        <ArrowUp className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        disabled={idx === pdfItems.length - 1}
                        onClick={() => moveItem(idx, 1)}
                        aria-label="Move page down"
                        className="p-1.5 rounded hover:bg-[#E4E4E7] disabled:opacity-30 cursor-pointer"
                      >
                        <ArrowDown className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => removeItem(item.id)}
                        aria-label="Remove page"
                        className="p-1.5 rounded hover:bg-[#FEE2E2] text-[#991B1B] cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}

          {sources.length > 0 && (
            <div className="pt-4 border-t border-[#F4F4F5]">
              <div className="text-xs font-medium text-[#3F3F46] mb-2">
                Quick-Add From Studio Queue
              </div>
              <div className="flex flex-wrap gap-2">
                {sources.map((src) => (
                  <button
                    key={src.id}
                    type="button"
                    onClick={() => handleAddFromQueue(src)}
                    className="pl-1.5 pr-2.5 py-1 border border-[#E4E4E7] hover:border-[#2563EB] rounded-lg bg-white inline-flex items-center gap-2 text-xs text-[#3F3F46] cursor-pointer"
                  >
                    <img
                      src={src.url}
                      alt={src.name}
                      referrerPolicy="no-referrer"
                      className="w-6 h-6 rounded object-cover"
                    />
                    <span className="max-w-[120px] truncate">{src.name}</span>
                    <Plus className="w-3 h-3 text-[#2563EB]" />
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>
      </section>
    </div>
  );
};
