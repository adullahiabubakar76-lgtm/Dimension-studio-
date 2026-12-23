import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AppWindow,
  ArrowRight,
  Box,
  Briefcase,
  Check,
  Clock,
  Crosshair,
  Download,
  Eraser,
  EyeOff,
  FileText,
  Grid3X3,
  IdCard,
  LayoutGrid,
  Palette,
  PenLine,
  Sliders,
  Type,
  Upload,
} from 'lucide-react';
import {
  DEFAULT_WATERMARK_CONFIG,
  PASSPORT_PRESETS,
  PRINT_PAPER_PRESETS,
  SourceImageItem,
  StudioToolMode,
  WatermarkConfig,
} from '../types/studio';
import {
  formatBytes,
  loadImageElement,
  renderContactProofSheet,
  renderPassportPrintSheet,
  renderStudioBackdropCleanup,
} from '../utils/imageResizer';
import { SignatureCleanerTool } from './studio-tools/SignatureCleanerTool';
import { ImageToPdfTool, PdfQueueItem } from './studio-tools/ImageToPdfTool';
import { PrivacyBlurTool } from './studio-tools/PrivacyBlurTool';
import { GridSplitterTool } from './studio-tools/GridSplitterTool';
import { FaviconPackTool } from './studio-tools/FaviconPackTool';
import { FormatPolishTool } from './studio-tools/FormatPolishTool';
import { PortalKitTool } from './studio-tools/PortalKitTool';
import { Editor3DTool } from './studio-tools/Editor3DTool';
import { CartoonizerTool } from './studio-tools/CartoonizerTool';
import { AlphabetConverterTool } from './studio-tools/AlphabetConverterTool';

interface StudioLabViewProps {
  sources: SourceImageItem[];
  activeSourceId: string;
  onSelectSource: (id: string) => void;
  onUploadFiles: (files: FileList | File[]) => void;
  onSendToResizer: (imageUrl: string, suggestedName: string) => void;
  onAddSourceToStudio?: (imageUrl: string, suggestedName: string) => Promise<void>;
  initialTool?: StudioToolMode;
  onToolChange?: (tool: StudioToolMode) => void;
}

const TOOL_TABS: {
  id: StudioToolMode;
  label: string;
  Icon: React.ComponentType<{ className?: string }>;
}[] = [
  { id: 'kit', label: 'Portal Kit', Icon: Briefcase },
  { id: 'editor3d', label: '3D Editor', Icon: Box },
  { id: 'cartoon', label: 'Cartoon', Icon: Palette },
  { id: 'alphabet', label: 'Alphabet 2D/3D', Icon: Type },
  { id: 'passport', label: 'Passport & ID', Icon: IdCard },
  { id: 'signature', label: 'Signature', Icon: PenLine },
  { id: 'pdf', label: 'Image to PDF', Icon: FileText },
  { id: 'blur', label: 'Privacy Blur', Icon: EyeOff },
  { id: 'splitter', label: 'Grid Split', Icon: LayoutGrid },
  { id: 'favicon', label: 'Favicon Pack', Icon: AppWindow },
  { id: 'convert', label: 'Convert & Fix', Icon: Sliders },
  { id: 'contact', label: 'Contact Sheet', Icon: Grid3X3 },
  { id: 'cutout', label: 'Backdrop', Icon: Eraser },
];

export const StudioLabView: React.FC<StudioLabViewProps> = ({
  sources,
  activeSourceId,
  onSelectSource,
  onUploadFiles,
  onSendToResizer,
  onAddSourceToStudio,
  initialTool = 'kit',
  onToolChange,
}) => {
  const [tool, setTool] = useState<StudioToolMode>(initialTool);
  const [pdfItems, setPdfItems] = useState<PdfQueueItem[]>([]);
  const chainedUrlsRef = useRef<string[]>([]);

  useEffect(() => {
    setTool(initialTool);
  }, [initialTool]);

  useEffect(() => {
    return () => {
      chainedUrlsRef.current.forEach((u) => URL.revokeObjectURL(u));
    };
  }, []);

  const switchTool = (next: StudioToolMode) => {
    setTool(next);
    onToolChange?.(next);
  };

  // Copies a generated blob URL into an independent URL so it survives unmounting source tools
  const handleAddOutputToPdf = async (imageUrl: string, name: string) => {
    try {
      const resp = await fetch(imageUrl);
      const blob = await resp.blob();
      const stableUrl = URL.createObjectURL(blob);
      chainedUrlsRef.current.push(stableUrl);
      setPdfItems((prev) => [
        ...prev,
        {
          id: `chain-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          name,
          url: stableUrl,
          isLocalObjectUrl: true,
        },
      ]);
      switchTool('pdf');
    } catch {
      setPdfItems((prev) => [
        ...prev,
        {
          id: `chain-${Date.now()}`,
          name,
          url: imageUrl,
        },
      ]);
      switchTool('pdf');
    }
  };

  // Chains a stylized cartoon output directly into the 3D Photo Editor
  const handleSendOutputTo3D = async (imageUrl: string, name: string) => {
    try {
      if (onAddSourceToStudio) {
        await onAddSourceToStudio(imageUrl, name);
      }
      switchTool('editor3d');
    } catch {
      switchTool('editor3d');
    }
  };

  const activeSource = useMemo(
    () => sources.find((s) => s.id === activeSourceId) ?? sources[0],
    [sources, activeSourceId]
  );

  // Passport / ID Sheet state
  const [passportId, setPassportId] = useState<string>(PASSPORT_PRESETS[0].id);
  const [paperId, setPaperId] = useState<string>(PRINT_PAPER_PRESETS[0].id);
  const [idZoom, setIdZoom] = useState<number>(1.0);
  const [idFocal, setIdFocal] = useState<{ x: number; y: number }>({ x: 0.5, y: 0.4 });
  const [showCutMarks, setShowCutMarks] = useState<boolean>(true);
  const [idBackdrop, setIdBackdrop] = useState<string>('#FFFFFF');
  const [sheetResult, setSheetResult] = useState<{
    url: string;
    blob: Blob;
    count: number;
    cols: number;
    rows: number;
  } | null>(null);

  // Contact Proof Sheet state
  const [sheetTitle, setSheetTitle] = useState<string>('Client Proof Sheet');
  const [sheetCols, setSheetCols] = useState<number>(3);
  const [showFilenames, setShowFilenames] = useState<boolean>(true);
  const [showDimensions, setShowDimensions] = useState<boolean>(true);
  const [useContactWatermark, setUseContactWatermark] = useState<boolean>(true);
  const [contactWatermarkText, setContactWatermarkText] = useState<string>('© Studio Proof');
  const [contactResult, setContactResult] = useState<{
    url: string;
    blob: Blob;
    width: number;
    height: number;
  } | null>(null);

  // Studio Backdrop Cutout state
  const [tolerance, setTolerance] = useState<number>(20);
  const [feather, setFeather] = useState<number>(8);
  const [cutoutBackdrop, setCutoutBackdrop] = useState<'white' | 'gray' | 'transparent' | 'dark'>('white');
  const [cutoutResult, setCutoutResult] = useState<{ url: string; blob: Blob } | null>(null);

  const fileInputRef = useRef<HTMLInputElement>(null);
  const idCropRef = useRef<HTMLDivElement>(null);
  const isDraggingIdFocal = useRef<boolean>(false);

  const passportPreset = useMemo(
    () => PASSPORT_PRESETS.find((p) => p.id === passportId) ?? PASSPORT_PRESETS[0],
    [passportId]
  );

  const paperPreset = useMemo(
    () => PRINT_PAPER_PRESETS.find((p) => p.id === paperId) ?? PRINT_PAPER_PRESETS[0],
    [paperId]
  );

  // Auto-generate Passport Print Sheet
  useEffect(() => {
    if (tool !== 'passport' || !activeSource) return;
    let cancelled = false;
    let prevUrl = '';

    const buildSheet = async () => {
      try {
        const img = await loadImageElement(activeSource.url);
        if (cancelled) return;
        const result = await renderPassportPrintSheet(
          img,
          idFocal,
          idZoom,
          passportPreset,
          paperPreset,
          {
            showCutMarks,
            backdropColor: idBackdrop,
          }
        );
        if (cancelled) {
          URL.revokeObjectURL(result.url);
          return;
        }
        prevUrl = result.url;
        setSheetResult(result);
      } catch {
        // Ignore transient image load errors
      }
    };

    buildSheet();
    return () => {
      cancelled = true;
      if (prevUrl) URL.revokeObjectURL(prevUrl);
    };
  }, [tool, activeSource, idFocal, idZoom, passportPreset, paperPreset, showCutMarks, idBackdrop]);

  // Auto-generate Contact Proof Sheet
  useEffect(() => {
    if (tool !== 'contact' || sources.length === 0) return;
    let cancelled = false;
    let prevUrl = '';

    const watermarkCfg: WatermarkConfig = {
      ...DEFAULT_WATERMARK_CONFIG,
      mode: useContactWatermark ? 'tiled' : 'none',
      text: contactWatermarkText,
      opacity: 0.28,
    };

    const buildContact = async () => {
      try {
        const result = await renderContactProofSheet(sources, {
          title: sheetTitle,
          columns: sheetCols,
          showFilenames,
          showDimensions,
          watermark: watermarkCfg,
        });
        if (cancelled) {
          URL.revokeObjectURL(result.url);
          return;
        }
        prevUrl = result.url;
        setContactResult(result);
      } catch {
        // Ignore errors
      }
    };

    buildContact();
    return () => {
      cancelled = true;
      if (prevUrl) URL.revokeObjectURL(prevUrl);
    };
  }, [
    tool,
    sources,
    sheetTitle,
    sheetCols,
    showFilenames,
    showDimensions,
    useContactWatermark,
    contactWatermarkText,
  ]);

  // Auto-generate Local Studio Backdrop Cleanup
  useEffect(() => {
    if (tool !== 'cutout' || !activeSource) return;
    let cancelled = false;
    let prevUrl = '';

    const runCleanup = async () => {
      try {
        const img = await loadImageElement(activeSource.url);
        if (cancelled) return;
        const res = await renderStudioBackdropCleanup(img, {
          tolerance,
          feather,
          backdrop: cutoutBackdrop,
        });
        if (cancelled) {
          URL.revokeObjectURL(res.url);
          return;
        }
        prevUrl = res.url;
        setCutoutResult(res);
      } catch {
        // Ignore errors
      }
    };

    runCleanup();
    return () => {
      cancelled = true;
      if (prevUrl) URL.revokeObjectURL(prevUrl);
    };
  }, [tool, activeSource, tolerance, feather, cutoutBackdrop]);

  const handleIdFocalMove = (clientX: number, clientY: number) => {
    if (!idCropRef.current) return;
    const rect = idCropRef.current.getBoundingClientRect();
    setIdFocal({
      x: Math.max(0, Math.min(1, (clientX - rect.left) / rect.width)),
      y: Math.max(0, Math.min(1, (clientY - rect.top) / rect.height)),
    });
  };

  const handleDownloadBlob = (url: string, filename: string) => {
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
  };

  return (
    <div className="max-w-[1440px] mx-auto px-4 sm:px-6 py-5 sm:py-8 space-y-6">
      <input
        ref={fileInputRef}
        type="file"
        accept="image/*,.heic,.heif"
        multiple
        className="hidden"
        onChange={(e) => {
          if (e.target.files && e.target.files.length > 0) {
            onUploadFiles(e.target.files);
            e.target.value = '';
          }
        }}
      />

      {/* Studio Lab Tool Switcher */}
      <div className="bg-white border border-[#E4E4E7] rounded-xl p-3 sm:p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div className="flex items-center gap-1 p-1 bg-[#F4F4F5] rounded-lg overflow-x-auto max-w-full">
          {TOOL_TABS.map(({ id, label, Icon }) => (
            <button
              key={id}
              type="button"
              onClick={() => switchTool(id)}
              className={`px-3 py-2 min-h-[40px] text-xs font-medium rounded-md transition-colors inline-flex items-center justify-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer ${
                tool === id
                  ? 'bg-white text-[#18181B] shadow-xs'
                  : 'text-[#52525B] hover:text-[#18181B]'
              }`}
            >
              <Icon className="w-3.5 h-3.5 text-[#2563EB] shrink-0" />
              {label}
              {id === 'pdf' && pdfItems.length > 0 && (
                <span className="ml-0.5 text-[10px] font-mono text-[#71717A]">
                  ({pdfItems.length})
                </span>
              )}
            </button>
          ))}
        </div>

        <button
          type="button"
          onClick={() => fileInputRef.current?.click()}
          className="px-3.5 py-2 min-h-[40px] text-xs font-medium bg-[#18181B] text-white rounded-lg hover:bg-[#27272A] transition-colors inline-flex items-center justify-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
        >
          <Upload className="w-3.5 h-3.5" />
          Upload Photos
        </button>
      </div>

      {/* TOOL: ONE-CLICK PORTAL SUBMISSION KIT */}
      {tool === 'kit' && (
        <PortalKitTool
          sources={sources}
          activeSource={activeSource}
          onSelectSource={onSelectSource}
        />
      )}

      {/* TOOL: 3D PHOTO EDITOR */}
      {tool === 'editor3d' && (
        <Editor3DTool
          sources={sources}
          activeSource={activeSource}
          onSelectSource={onSelectSource}
          onSendToResizer={onSendToResizer}
          onAddToPdf={handleAddOutputToPdf}
        />
      )}

      {/* TOOL: PICTURES TO CARTOON CONVERTER */}
      {tool === 'cartoon' && (
        <CartoonizerTool
          sources={sources}
          activeSource={activeSource}
          onSelectSource={onSelectSource}
          onSendToResizer={onSendToResizer}
          onAddToPdf={handleAddOutputToPdf}
          onSendTo3D={handleSendOutputTo3D}
        />
      )}

      {/* TOOL: ALPHABET TO 2D & 3D CONVERTER */}
      {tool === 'alphabet' && (
        <AlphabetConverterTool
          onSendToResizer={onSendToResizer}
          onAddToPdf={handleAddOutputToPdf}
        />
      )}

      {/* TOOL: SIGNATURE CLEANER & KB RESIZER */}
      {tool === 'signature' && (
        <SignatureCleanerTool
          sources={sources}
          activeSource={activeSource}
          onSelectSource={onSelectSource}
          onUploadFiles={onUploadFiles}
          onSendToResizer={onSendToResizer}
          onAddToPdf={handleAddOutputToPdf}
        />
      )}

      {/* TOOL: MULTI-PHOTO IMAGE TO PDF */}
      {tool === 'pdf' && (
        <ImageToPdfTool
          sources={sources}
          pdfItems={pdfItems}
          onSetPdfItems={setPdfItems}
        />
      )}

      {/* TOOL: PRIVACY BLUR & REDACT */}
      {tool === 'blur' && (
        <PrivacyBlurTool
          sources={sources}
          activeSource={activeSource}
          onSelectSource={onSelectSource}
          onSendToResizer={onSendToResizer}
          onAddToPdf={handleAddOutputToPdf}
        />
      )}

      {/* TOOL: CAROUSEL & GRID SPLITTER */}
      {tool === 'splitter' && (
        <GridSplitterTool
          sources={sources}
          activeSource={activeSource}
          onSelectSource={onSelectSource}
        />
      )}

      {/* TOOL: FAVICON & WEB APP ICON PACK */}
      {tool === 'favicon' && (
        <FaviconPackTool
          sources={sources}
          activeSource={activeSource}
          onSelectSource={onSelectSource}
        />
      )}

      {/* TOOL: FORMAT CONVERTER + ROTATE / FLIP / AVATAR / POLISH */}
      {tool === 'convert' && (
        <FormatPolishTool
          sources={sources}
          activeSource={activeSource}
          onSelectSource={onSelectSource}
          onSendToResizer={onSendToResizer}
        />
      )}

      {/* TOOL 1: PASSPORT & ID PRINT SHEET BUILDER */}
      {tool === 'passport' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
          <aside className="lg:col-span-4 bg-white border border-[#E4E4E7] rounded-xl p-5 space-y-5">
            <div>
              <h2 className="text-sm font-semibold text-[#18181B]">
                Passport &amp; ID Print Sheet
              </h2>
              <p className="text-xs text-[#71717A] mt-0.5">
                Format official biometric dimensions and tile onto a 300 DPI lab print sheet.
              </p>
            </div>

            {/* Source Photo Picker */}
            <div>
              <label className="block text-xs font-medium text-[#3F3F46] mb-2">
                Select Subject Photo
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

            {/* Official ID Size */}
            <div>
              <label className="block text-xs font-medium text-[#3F3F46] mb-2">
                Official ID Standard
              </label>
              <div className="space-y-1.5">
                {PASSPORT_PRESETS.map((preset) => (
                  <button
                    key={preset.id}
                    type="button"
                    onClick={() => setPassportId(preset.id)}
                    className={`w-full px-3 py-2 rounded-lg border text-left flex items-center justify-between transition-colors cursor-pointer ${
                      passportId === preset.id
                        ? 'border-[#2563EB] bg-[#2563EB]/5'
                        : 'border-[#E4E4E7] hover:border-[#A1A1AA]'
                    }`}
                  >
                    <div>
                      <div className="text-xs font-semibold text-[#18181B]">
                        {preset.label}
                      </div>
                      <div className="text-[11px] text-[#71717A]">
                        {preset.region} · {preset.physicalLabel}
                      </div>
                    </div>
                    <span className="text-[11px] font-mono tabular-nums text-[#52525B]">
                      {preset.widthPx}×{preset.heightPx}
                    </span>
                  </button>
                ))}
              </div>
            </div>

            {/* Print Sheet Paper */}
            <div>
              <label className="block text-xs font-medium text-[#3F3F46] mb-2">
                Print Lab Paper Size
              </label>
              <select
                value={paperId}
                onChange={(e) => setPaperId(e.target.value)}
                className="w-full px-3 py-2 text-xs border border-[#E4E4E7] rounded-lg bg-[#FAFAFA] focus:bg-white focus:outline-none focus:border-[#2563EB]"
              >
                {PRINT_PAPER_PRESETS.map((paper) => (
                  <option key={paper.id} value={paper.id}>
                    {paper.label} ({paper.widthPx}×{paper.heightPx} px)
                  </option>
                ))}
              </select>
            </div>

            {/* Head Framing & Zoom */}
            {activeSource && (
              <div className="space-y-2.5">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-medium text-[#3F3F46] inline-flex items-center gap-1.5">
                    <Crosshair className="w-3.5 h-3.5 text-[#2563EB]" />
                    Head / Face Center
                  </span>
                  <span className="text-[11px] font-mono tabular-nums text-[#71717A]">
                    Zoom {idZoom.toFixed(2)}×
                  </span>
                </div>
                <div
                  ref={idCropRef}
                  onPointerDown={(e) => {
                    isDraggingIdFocal.current = true;
                    e.currentTarget.setPointerCapture(e.pointerId);
                    handleIdFocalMove(e.clientX, e.clientY);
                  }}
                  onPointerMove={(e) => {
                    if (isDraggingIdFocal.current) {
                      handleIdFocalMove(e.clientX, e.clientY);
                    }
                  }}
                  onPointerUp={() => {
                    isDraggingIdFocal.current = false;
                  }}
                  onPointerCancel={() => {
                    isDraggingIdFocal.current = false;
                  }}
                  className="relative rounded-lg overflow-hidden border border-[#E4E4E7] bg-[#F4F4F5] cursor-crosshair select-none touch-none"
                >
                  <img
                    src={activeSource.url}
                    alt="ID framing anchor"
                    referrerPolicy="no-referrer"
                    draggable={false}
                    className="w-full max-h-40 object-contain mx-auto block pointer-events-none"
                  />
                  <div
                    style={{ left: `${idFocal.x * 100}%`, top: `${idFocal.y * 100}%` }}
                    className="absolute -translate-x-1/2 -translate-y-1/2 pointer-events-none"
                  >
                    <div className="w-6 h-6 rounded-full border-2 border-white shadow bg-[#2563EB]/40 flex items-center justify-center">
                      <div className="w-1.5 h-1.5 rounded-full bg-white" />
                    </div>
                  </div>
                </div>
                <input
                  type="range"
                  min={1}
                  max={2.5}
                  step={0.05}
                  value={idZoom}
                  onChange={(e) => setIdZoom(parseFloat(e.target.value))}
                  aria-label="ID crop zoom"
                  className="w-full accent-[#2563EB] cursor-pointer"
                />
              </div>
            )}

            {/* Cut Marks & Sheet Backdrop */}
            <div className="pt-2 border-t border-[#F4F4F5] flex items-center justify-between">
              <button
                type="button"
                onClick={() => setShowCutMarks((v) => !v)}
                className="inline-flex items-center gap-2 text-xs font-medium text-[#3F3F46] cursor-pointer"
              >
                <span
                  className={`w-4 h-4 rounded border flex items-center justify-center ${
                    showCutMarks
                      ? 'bg-[#2563EB] border-[#2563EB] text-white'
                      : 'border-[#D4D4D8]'
                  }`}
                >
                  {showCutMarks && <Check className="w-3 h-3 stroke-[2.5]" />}
                </span>
                Print Trim Cut Marks
              </button>

              <div className="flex items-center gap-1.5">
                {['#FFFFFF', '#F4F4F5', '#EFF6FF'].map((col) => (
                  <button
                    key={col}
                    type="button"
                    onClick={() => setIdBackdrop(col)}
                    title="Tile matte color"
                    style={{ backgroundColor: col }}
                    className={`w-5 h-5 rounded-full border cursor-pointer ${
                      idBackdrop === col ? 'border-[#2563EB] ring-2 ring-[#2563EB]/30' : 'border-[#D4D4D8]'
                    }`}
                  />
                ))}
              </div>
            </div>
          </aside>

          <section className="lg:col-span-8 bg-white border border-[#E4E4E7] rounded-xl overflow-hidden">
            <div className="px-6 py-4 border-b border-[#E4E4E7] flex flex-wrap items-center justify-between gap-4">
              <div>
                <h3 className="text-sm font-semibold text-[#18181B]">
                  {paperPreset.label}
                </h3>
                <p className="text-xs text-[#71717A] font-mono tabular-nums mt-0.5">
                  {sheetResult
                    ? `${sheetResult.count} photos (${sheetResult.cols}×${sheetResult.rows}) · ${paperPreset.widthPx}×${paperPreset.heightPx} px · ${formatBytes(sheetResult.blob.size)}`
                    : 'Preparing 300 DPI print sheet...'}
                </p>
              </div>
              {sheetResult && (
                <button
                  type="button"
                  onClick={() =>
                    handleDownloadBlob(
                      sheetResult.url,
                      `passport-sheet-${passportPreset.id}-${paperPreset.id}.jpg`
                    )
                  }
                  className="px-4 py-2 text-xs font-medium bg-[#2563EB] text-white rounded-lg hover:bg-[#1D4ED8] transition-colors inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <Download className="w-3.5 h-3.5" />
                  Download Print Sheet
                </button>
              )}
            </div>
            <div className="checker-grid p-6 min-h-[460px] flex items-center justify-center">
              {sheetResult && (
                <img
                  src={sheetResult.url}
                  alt="300 DPI Passport Print Sheet"
                  referrerPolicy="no-referrer"
                  className="max-w-full max-h-[540px] object-contain shadow-md border border-[#E4E4E7]"
                />
              )}
            </div>
          </section>
        </div>
      )}

      {/* TOOL 2: CLIENT CONTACT PROOF SHEET */}
      {tool === 'contact' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
          <aside className="lg:col-span-4 bg-white border border-[#E4E4E7] rounded-xl p-5 space-y-5">
            <div>
              <h2 className="text-sm font-semibold text-[#18181B]">
                Client Contact Proof Sheet
              </h2>
              <p className="text-xs text-[#71717A] mt-0.5">
                Compile all {sources.length} photos in your queue into a numbered printable proof sheet.
              </p>
            </div>

            <div>
              <label className="block text-xs font-medium text-[#3F3F46] mb-1.5">
                Sheet Header Title
              </label>
              <input
                type="text"
                value={sheetTitle}
                onChange={(e) => setSheetTitle(e.target.value)}
                placeholder="Client Proof Sheet"
                className="w-full px-3 py-2 text-xs border border-[#E4E4E7] rounded-lg bg-[#FAFAFA] focus:bg-white focus:outline-none focus:border-[#2563EB]"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-[#3F3F46] mb-2">
                Grid Columns
              </label>
              <div className="grid grid-cols-4 gap-1 p-1 bg-[#F4F4F5] rounded-lg">
                {[2, 3, 4, 5].map((cols) => (
                  <button
                    key={cols}
                    type="button"
                    onClick={() => setSheetCols(cols)}
                    className={`py-1.5 text-xs font-mono font-medium rounded-md cursor-pointer ${
                      sheetCols === cols
                        ? 'bg-white text-[#18181B] shadow-xs'
                        : 'text-[#52525B]'
                    }`}
                  >
                    {cols} col
                  </button>
                ))}
              </div>
            </div>

            <div className="space-y-2.5 pt-2 border-t border-[#F4F4F5]">
              {[
                {
                  label: 'Show Index & Filenames',
                  checked: showFilenames,
                  toggle: () => setShowFilenames((v) => !v),
                },
                {
                  label: 'Show Source Dimensions',
                  checked: showDimensions,
                  toggle: () => setShowDimensions((v) => !v),
                },
                {
                  label: 'Stamp Proof Watermark',
                  checked: useContactWatermark,
                  toggle: () => setUseContactWatermark((v) => !v),
                },
              ].map((opt) => (
                <button
                  key={opt.label}
                  type="button"
                  onClick={opt.toggle}
                  className="flex items-center gap-2.5 text-xs font-medium text-[#3F3F46] w-full text-left cursor-pointer"
                >
                  <span
                    className={`w-4 h-4 rounded border flex items-center justify-center ${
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

              {useContactWatermark && (
                <input
                  type="text"
                  value={contactWatermarkText}
                  onChange={(e) => setContactWatermarkText(e.target.value)}
                  placeholder="© Studio Proof"
                  className="w-full px-2.5 py-1.5 text-xs border border-[#E4E4E7] rounded-lg bg-[#FAFAFA] focus:bg-white focus:outline-none focus:border-[#2563EB]"
                />
              )}
            </div>
          </aside>

          <section className="lg:col-span-8 bg-white border border-[#E4E4E7] rounded-xl overflow-hidden">
            <div className="px-6 py-4 border-b border-[#E4E4E7] flex flex-wrap items-center justify-between gap-4">
              <div>
                <h3 className="text-sm font-semibold text-[#18181B]">
                  {sheetTitle || 'Client Contact Proof Sheet'}
                </h3>
                <p className="text-xs text-[#71717A] font-mono tabular-nums mt-0.5">
                  {contactResult
                    ? `${sources.length} frames · ${contactResult.width}×${contactResult.height} px · ${formatBytes(contactResult.blob.size)}`
                    : 'Generating proof grid...'}
                </p>
              </div>
              {contactResult && (
                <button
                  type="button"
                  onClick={() =>
                    handleDownloadBlob(contactResult.url, 'studio-contact-proof-sheet.jpg')
                  }
                  className="px-4 py-2 text-xs font-medium bg-[#2563EB] text-white rounded-lg hover:bg-[#1D4ED8] transition-colors inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <Download className="w-3.5 h-3.5" />
                  Download Contact Sheet
                </button>
              )}
            </div>
            <div className="checker-grid p-6 min-h-[460px] flex items-center justify-center">
              {contactResult && (
                <img
                  src={contactResult.url}
                  alt="Client Contact Proof Sheet"
                  referrerPolicy="no-referrer"
                  className="max-w-full max-h-[580px] object-contain shadow-md border border-[#E4E4E7]"
                />
              )}
            </div>
          </section>
        </div>
      )}

      {/* TOOL 3: STUDIO BACKDROP CLEANUP & CUTOUT */}
      {tool === 'cutout' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
          <aside className="lg:col-span-4 bg-white border border-[#E4E4E7] rounded-xl p-5 space-y-5">
            <div>
              <h2 className="text-sm font-semibold text-[#18181B]">
                Studio Backdrop Cutout
              </h2>
              <p className="text-xs text-[#71717A] mt-0.5">
                Cleanly isolate studio subjects onto pure white, neutral gray, or transparent PNG—then auto-resize across marketplaces.
              </p>
            </div>

            <div>
              <label className="block text-xs font-medium text-[#3F3F46] mb-2">
                Source Photo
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

            <div>
              <label className="block text-xs font-medium text-[#3F3F46] mb-2">
                Replacement Backdrop
              </label>
              <div className="grid grid-cols-4 gap-1 p-1 bg-[#F4F4F5] rounded-lg">
                {(['white', 'gray', 'dark', 'transparent'] as const).map((bg) => (
                  <button
                    key={bg}
                    type="button"
                    onClick={() => setCutoutBackdrop(bg)}
                    className={`py-1.5 text-xs font-medium rounded-md capitalize cursor-pointer ${
                      cutoutBackdrop === bg
                        ? 'bg-white text-[#18181B] shadow-xs'
                        : 'text-[#52525B]'
                    }`}
                  >
                    {bg === 'transparent' ? 'Alpha' : bg}
                  </button>
                ))}
              </div>
            </div>

            <div className="space-y-3">
              <div>
                <div className="flex justify-between text-xs text-[#3F3F46] mb-1">
                  <span>Backdrop Color Tolerance</span>
                  <span className="font-mono tabular-nums">{tolerance}</span>
                </div>
                <input
                  type="range"
                  min={4}
                  max={65}
                  value={tolerance}
                  onChange={(e) => setTolerance(parseInt(e.target.value, 10))}
                  className="w-full accent-[#2563EB] cursor-pointer"
                />
              </div>

              <div>
                <div className="flex justify-between text-xs text-[#3F3F46] mb-1">
                  <span>Edge Feather</span>
                  <span className="font-mono tabular-nums">{feather} px</span>
                </div>
                <input
                  type="range"
                  min={1}
                  max={25}
                  value={feather}
                  onChange={(e) => setFeather(parseInt(e.target.value, 10))}
                  className="w-full accent-[#2563EB] cursor-pointer"
                />
              </div>
            </div>

            <div className="pt-3 border-t border-[#F4F4F5] space-y-2">
              <button
                type="button"
                disabled
                className="w-full min-h-[42px] py-2.5 px-4 text-xs font-medium bg-[#F4F4F5] text-[#71717A] border border-[#E4E4E7] rounded-lg cursor-not-allowed inline-flex items-center justify-center gap-2"
              >
                <Clock className="w-3.5 h-3.5 text-[#A1A1AA]" />
                AI Precision Cutout · Coming Soon
              </button>
              <p className="text-[11px] text-[#71717A] leading-relaxed">
                Planned for our upcoming Pro Studio release. The instant backdrop cleanup controls above work free anytime.
              </p>
            </div>
          </aside>

          <section className="lg:col-span-8 bg-white border border-[#E4E4E7] rounded-xl overflow-hidden">
            <div className="px-6 py-4 border-b border-[#E4E4E7] flex flex-wrap items-center justify-between gap-4">
              <div>
                <h3 className="text-sm font-semibold text-[#18181B]">
                  Processed Studio Cutout
                </h3>
                <p className="text-xs text-[#71717A] font-mono tabular-nums mt-0.5">
                  {cutoutResult
                    ? `PNG · ${formatBytes(cutoutResult.blob.size)}`
                    : 'Processing backdrop...'}
                </p>
              </div>
              {cutoutResult && (
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() =>
                      handleDownloadBlob(
                        cutoutResult.url,
                        `cutout-${activeSource?.name.replace(/\.[^/.]+$/, '') || 'studio'}.png`
                      )
                    }
                    className="px-3.5 py-2 text-xs font-medium bg-[#F4F4F5] hover:bg-[#E4E4E7] text-[#18181B] rounded-lg inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    <Download className="w-3.5 h-3.5" />
                    Download PNG
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      onSendToResizer(
                        cutoutResult.url,
                        `cutout-${activeSource?.name.replace(/\.[^/.]+$/, '') || 'studio'}.png`
                      )
                    }
                    className="px-4 py-2 text-xs font-medium bg-[#2563EB] hover:bg-[#1D4ED8] text-white rounded-lg inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    Auto-Resize Cutout
                    <ArrowRight className="w-3.5 h-3.5" />
                  </button>
                </div>
              )}
            </div>
            <div className="checker-grid p-6 min-h-[460px] flex items-center justify-center">
              {cutoutResult && (
                <img
                  src={cutoutResult.url}
                  alt="Studio Backdrop Cutout"
                  referrerPolicy="no-referrer"
                  className="max-w-full max-h-[540px] object-contain shadow-md"
                />
              )}
            </div>
          </section>
        </div>
      )}
    </div>
  );
};
